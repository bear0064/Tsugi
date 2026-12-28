import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { appImportURL, readAppJSON } from '../helpers/paths.mjs';

// Minimal browser-API shims so browser ES modules import cleanly in Node
if (typeof globalThis.window === 'undefined') {
  globalThis.window = globalThis;
}
if (typeof globalThis.localStorage === 'undefined') {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  };
}
if (typeof globalThis.speechSynthesis === 'undefined') {
  globalThis.speechSynthesis = {
    cancel() {},
    speak() {},
    getVoices() { return []; }
  };
}

const versionMod = await import(appImportURL('engine', 'version.js'));
const storeMod = await import(appImportURL('engine', 'store.js'));
const fsrsMod = await import(appImportURL('engine', 'fsrs.js'));
const semMod = await import(appImportURL('engine', 'semantics.js'));
const gramMod = await import(appImportURL('engine', 'grammar.js'));
const pulseMod = await import(appImportURL('modes', 'focus-pulse.js'));

const { store } = storeMod;
const {
  getRustyWords,
  getGrammarPatternHealth,
  getBenchGraduationBlocker,
  getProgressDiagnostics,
  getSmartModeRoute,
  recordAttempt,
  armWarmupIfNeeded,
  getWarmupRemaining,
  classifyError,
  MAX_WORD_RESPONSE_MS,
  MAX_CLAUSE_RESPONSE_MS
} = fsrsMod;
const { mergeLexiconPacks, getWordsForPackScope, validateLexiconSemantics } = semMod;
const { buildWeaverPuzzle, buildSwitchyardPuzzle, SWITCHYARD_FAMILIES } = gramMod;
const { selectPulseWord } = pulseMod;

const packsManifest = readAppJSON('data', 'packs.json');
const installedPacks = packsManifest.packs
  .filter(p => p && p.enabled !== false && p.path)
  .map(p => {
    const cleanRel = p.path.replace(/^\.\//, '').split('/');
    const raw = readAppJSON(...cleanRel);
    return { ...p, words: Array.isArray(raw) ? raw : (raw.words || []) };
  });

const merged = mergeLexiconPacks(installedPacks, []);
const allPacksDict = merged.words;

const fixturePath = path.resolve('tests/fixtures/backup-0.5.6.json');
const fixtureRawText = fs.readFileSync(fixturePath, 'utf8');
const fixtureJson = JSON.parse(fixtureRawText);

function loadFreshBackupState() {
  return store.importJSON(fixtureRawText);
}

test('v0.5.8 version & multi-pack catalog integrity', () => {
  assert.equal(versionMod.APP_VERSION, '0.5.8');
  assert.ok(installedPacks.length >= 3, 'Expected at least 3 dictionary packs');
  assert.ok(allPacksDict.length >= 1100, `Expected >= 1100 unique words, got ${allPacksDict.length}`);
  const val = validateLexiconSemantics(allPacksDict);
  assert.equal(val.ok, true, `Schema v2 defects: ${(val.issues || []).slice(0, 3).join('; ')}`);
});

test('real backup hydration auto-clamps all legacy multi-minute avgMs outliers', () => {
  assert.ok(fixtureJson.progress.w_049.axes.grammar.avgMs > 1_000_000);
  assert.ok(fixtureJson.progress.w_019.axes.grammar.avgMs > 500_000);
  assert.ok(fixtureJson.progress.w_002.axes.sound.avgMs > 100_000);

  const hydrated = loadFreshBackupState();
  for (const [wid, rec] of Object.entries(hydrated.progress)) {
    for (const ax of ['sound', 'meaning', 'kanji']) {
      assert.ok(
        rec.axes[ax].avgMs <= MAX_WORD_RESPONSE_MS,
        `${wid}.${ax}.avgMs exceeded cap: ${rec.axes[ax].avgMs}`
      );
    }
    assert.ok(
      rec.axes.grammar.avgMs <= MAX_CLAUSE_RESPONSE_MS,
      `${wid}.grammar.avgMs exceeded cap: ${rec.axes.grammar.avgMs}`
    );
  }
});

test('Rusty triage outcome: sound-only rusty words auto-switch to Ear and actually heal', () => {
  const state = loadFreshBackupState();
  const dict = getWordsForPackScope(allPacksDict, state.settings.activePacks, 'all');
  const now = fixtureJson.updatedAt;

  const rustyBefore = getRustyWords(state, dict, now);
  assert.equal(rustyBefore.length, 2, 'Expected 2 rusty words (w_036, w_039) in real backup');
  assert.equal(rustyBefore[0].word.id, 'w_036');
  assert.equal(rustyBefore[0].rustyAxis, 'sound', 'w_036 is decaying on sound, not meaning');

  const route = getSmartModeRoute(state, dict, now);
  assert.equal(route.reason, 'rusty');
  assert.equal(route.mode, 'pulse');
  assert.equal(route.submode?.pulsePoolScope, 'rusty');
  assert.equal(route.submode?.pulseEarMode, true);
  assert.ok(route.pill && route.pill.includes('Ear'));

  const picked = selectPulseWord(state, dict, 'rusty', now, () => 0.05);
  assert.equal(picked.effectiveScope, 'rusty');
  assert.equal(picked.rustyAxis, 'sound');

  const autoEar = picked.rustyAxis === 'sound';
  recordAttempt(state, dict, picked.word.id, autoEar ? 'sound' : 'meaning', {
    correct: true,
    responseMs: 1900,
    earMode: autoEar,
    now
  });

  const rustyAfter = getRustyWords(state, dict, now);
  assert.equal(rustyAfter.length, 1, 'Expected healed sound-rusty word to leave Rusty queue');
  assert.notEqual(rustyAfter[0].word.id, picked.word.id);

  const picked2 = selectPulseWord(state, dict, 'rusty', now, () => 0.05);
  recordAttempt(state, dict, picked2.word.id, picked2.rustyAxis === 'sound' ? 'sound' : 'meaning', {
    correct: true,
    responseMs: 1900,
    earMode: picked2.rustyAxis === 'sound',
    now
  });
  assert.equal(getRustyWords(state, dict, now).length, 0);
});

test('Pattern-based Grammar health prevents 0-grammar nouns from hijacking Sound graduation blockers', () => {
  const state = loadFreshBackupState();
  const dict = getWordsForPackScope(allPacksDict, state.settings.activePacks, 'all');
  const now = fixtureJson.updatedAt;

  for (const r of getRustyWords(state, dict, now)) {
    recordAttempt(state, dict, r.word.id, 'sound', { correct: true, responseMs: 1800, earMode: true, now });
  }

  const patHealth = getGrammarPatternHealth(state);
  assert.ok(patHealth && patHealth.tracked === 18);
  assert.ok(patHealth.pct >= 55, `Expected pattern grammar health >= 55%, got ${patHealth.pct}%`);

  const diag = getProgressDiagnostics(state, dict, now);
  assert.equal(diag.axisBalance.grammar, patHealth.pct, 'Diagnostics Grammar should use grammarPatterns');
  assert.ok(diag.axisBalance.sound < diag.axisBalance.grammar, 'Sound (58%) should be lower than Pattern Grammar (63%)');

  const blocker = getBenchGraduationBlocker(state, dict);
  assert.ok(blocker && blocker.axis === 'sound' && blocker.count >= 3, `Expected sound graduation blocker, got ${JSON.stringify(blocker)}`);

  const route = getSmartModeRoute(state, dict, now);
  assert.equal(route.mode, 'pulse');
  assert.equal(route.reason, 'grad_blocker_sound');
  assert.equal(route.submode?.pulseEarMode, true);
  assert.ok(route.pill && route.pill.includes('Sound'));
});

test('Stability-weighted Bench Pulse strongly prefers low-stability bench words & dampens repeats', () => {
  const state = loadFreshBackupState();
  const dict = getWordsForPackScope(allPacksDict, state.settings.activePacks, 'all');
  const now = fixtureJson.updatedAt;

  const counts = {};
  const draws = 300;
  for (let i = 0; i < draws; i++) {
    const pick = selectPulseWord(state, dict, 'bench', now, () => (i + 0.5) / draws, { earMode: true });
    counts[pick.word.id] = (counts[pick.word.id] || 0) + 1;
  }
  assert.ok(
    (counts.w_082 || 0) > (counts.w_081 || 0) * 1.6,
    `Expected low-stability w_082 (${counts.w_082}) to outdraw high-stability w_081 (${counts.w_081})`
  );
});

test('18h post-freeze warm-up buffer & Slip vs. Gap error taxonomy', () => {
  const state = loadFreshBackupState();
  const futureNow = fixtureJson.updatedAt + 24 * 3600000;
  const armed = armWarmupIfNeeded(state, futureNow);
  assert.equal(armed, 5);
  assert.equal(getWarmupRemaining(state), 5);

  const stableAxis = { s: 4.0, d: 4.0, reps: 6, lapses: 0, last: futureNow, avgMs: 2000 };
  assert.equal(classifyError(stableAxis, { responseMs: 700 }), 'slip');
  assert.equal(classifyError(stableAxis, { responseMs: 3800 }), 'gap');
  assert.equal(classifyError(stableAxis, { responseMs: 700, timeout: true }), 'gap');
});

test('120x Clause Weaver & 60x Switchyard fuzz invariants stay clean across all packs', () => {
  const badPromptRe = /(?:\s\/\s|\((?:things|my|weather|to touch|weight|polite|intrans\.)\)|\bthe Japan\b|\b(?:a|an) (?:glasses(?!\s+case)|clothes|shoes|chopsticks|vegetables|earphones|water|coffee|bread|ramen|rice(?!\s+ball|bowl|\s+bowl)|money|time|Japanese|English)\b|\b(?:buy|hold) (?:time|money|word|name|Japanese|English|sun|moon|train|airplane)\b)/i;
  for (let i = 0; i < 120; i++) {
    const start = (i * 11) % Math.max(1, allPacksDict.length - 12);
    const bench = allPacksDict.slice(start, start + 12);
    const puz = buildWeaverPuzzle(bench, allPacksDict);
    assert.ok(puz?.english && !badPromptRe.test(puz.english), `Coherence leak: ${puz?.english}`);
  }

  const fams = SWITCHYARD_FAMILIES.map(f => f.id).filter(id => id !== 'all');
  for (let i = 0; i < 60; i++) {
    const fam = fams[i % fams.length];
    const start = (i * 13) % Math.max(1, allPacksDict.length - 12);
    const bench = allPacksDict.slice(start, start + 12);
    const puz = buildSwitchyardPuzzle(bench, allPacksDict, { polite: i % 2 === 1, family: fam });
    assert.ok(puz && puz.faultIndex >= 0 && puz.faultIndex < puz.tokens.length && puz.beforeJp !== puz.afterJp, `Invalid Switchyard puzzle for ${fam}`);
  }
});
