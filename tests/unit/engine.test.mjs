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
  getTrainingWheelsMilestone,
  resolveClauseRegister,
  getRegisterContext,
  recordAttempt,
  armWarmupIfNeeded,
  getWarmupRemaining,
  classifyError,
  MAX_WORD_RESPONSE_MS,
  MAX_CLAUSE_RESPONSE_MS
} = fsrsMod;
const { mergeLexiconPacks, getWordsForPackScope, validateLexiconSemantics } = semMod;
const { buildClauseFromWords, buildWeaverPuzzle, buildSwitchyardPuzzle, SWITCHYARD_FAMILIES, formatHelperClauseEnglish } = gramMod;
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

test('v0.5.11 version & multi-pack catalog integrity', () => {
  assert.equal(versionMod.APP_VERSION, '0.5.11');
  assert.ok(installedPacks.length >= 4, 'Expected at least 4 dictionary packs (Freq 1, N5, Freq 2, Glue)');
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

test('v0.5.10 Helper Chain English inflection & conversation coherence across 60 verbs', () => {
  const verbs = allPacksDict.filter(w => ['ichidan', 'godan'].includes(w.pos) && w.kana !== 'ある' && w.kana !== 'いる').slice(0, 60);
  const forms = ['negative', 'past', 'te_iru', 'tai', 'potential', 'conditional', 'te_miru'];
  for (const v of verbs) {
    for (const f of forms) {
      const en = formatHelperClauseEnglish(v, f);
      assert.ok(!/\bI if I\b/i.test(en), `Double pronoun leak: ${en}`);
      assert.ok(!/(?:takeing|makeing|comeing|writeing|leaveing|wakeing|giveing|useing)/i.test(en), `Silent-e -ing leak: ${en}`);
      assert.ok(!/\bI did\b/i.test(en), `Clunky "I did" past leak: ${en}`);
      assert.ok(!/homeing|uping|outing/i.test(en), `Phrasal -ing leak: ${en}`);
    }
  }
  const takeW = allPacksDict.find(w => w.kanji === '取る' && w.kana === 'とる');
  const retW = allPacksDict.find(w => w.kanji === '帰る' && w.kana === 'かえる');
  const deruW = allPacksDict.find(w => w.kanji === '出る' && w.kana === 'でる');
  assert.equal(formatHelperClauseEnglish(takeW, 'te_iru'), 'I am taking right now.');
  assert.equal(formatHelperClauseEnglish(retW, 'conditional'), 'If I return home…');
  assert.equal(formatHelperClauseEnglish(retW, 'past'), 'I returned home.');

  for (let i = 0; i < 40; i++) {
    const cl = buildClauseFromWords([deruW, retW, takeW], [deruW, retW, takeW], allPacksDict);
    if (cl.kind === 'helper') {
      assert.ok(!/\bI if I\b|takeing|return homeing/i.test(cl.english), `Bad helper English: ${cl.english}`);
      if (cl.fullJp.endsWith('たら')) {
        assert.ok(!/たら\s*よ/.test(cl.exchange?.plain?.bJp || ''), `Ungrammatical たらよ: ${cl.exchange?.plain?.bJp}`);
      }
      if (cl.fullJp.endsWith('ない')) {
        assert.ok(!/今 する の/.test(cl.exchange?.plain?.aJp || ''), `Generic する opener leaked on negative: ${cl.exchange?.plain?.aJp}`);
      }
    }
  }
});

test('v0.5.11 3-way register, milestones on real backup & Switchyard Questions family', () => {
  const state = loadFreshBackupState();
  const dict = getWordsForPackScope(allPacksDict, state.settings.activePacks, 'all');

  // Real backup has 105 graduated, hideRomaji=false, register='plain' -> triggers drop_romaji first
  const m1 = getTrainingWheelsMilestone(state, dict);
  assert.equal(m1?.id, 'drop_romaji');

  // Dropping Romaji at 105 words leaves breathing room (no back-to-back Polite nag before 110)
  state.settings.hideRomaji = true;
  state.settings.inputMode = 'kana';
  state.settings.romajiNudgeDismissed = true;
  assert.equal(getTrainingWheelsMilestone(state, dict), null);

  // Reaching 110+ mastered words unlocks Register Expansion (Mixed Mode)
  let added = 0;
  for (const w of dict) {
    if (added >= 6) break;
    if (!state.progress[w.id]?.graduated) {
      state.progress[w.id] = {
        id: w.id,
        graduated: true,
        firstSeen: Date.now(),
        axes: {
          sound: { s: 2.5, d: 4, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 },
          meaning: { s: 2.5, d: 4, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 },
          kanji: { s: 2.5, d: 4, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 },
          grammar: { s: 1.5, d: 4, reps: 1, lapses: 0, last: Date.now(), avgMs: 6000 }
        }
      };
      added += 1;
    }
  }
  const m2 = getTrainingWheelsMilestone(state, dict);
  assert.equal(m2?.id, 'expand_register');
  assert.match(m2.kicker, /Register Expansion/i);

  // Switching to Mixed clears milestones completely & alternates Plain / Polite with context cues
  state.settings.register = 'mixed';
  assert.equal(getTrainingWheelsMilestone(state, dict), null);
  assert.equal(resolveClauseRegister('plain', 1), 'plain');
  assert.equal(resolveClauseRegister('mixed', 0), 'plain');
  assert.equal(resolveClauseRegister('mixed', 1), 'polite');
  assert.equal(resolveClauseRegister('polite', 0), 'polite');
  assert.equal(getRegisterContext('plain').isPolite, false);
  assert.equal(getRegisterContext('polite').isPolite, true);

  // Sync Code hydration preserves 'mixed' and sanitizes invalid register values to 'plain'
  const rtMixed = store.importSyncCode(store.exportSyncCode(state));
  assert.equal(rtMixed.settings.register, 'mixed');
  const rtInvalid = store.importSyncCode(store.exportSyncCode({
    ...state,
    settings: { ...state.settings, register: 'bogus' }
  }));
  assert.equal(rtInvalid.settings.register, 'plain');

  // Switchyard 7th family `questions` across Plain & Polite
  assert.ok(SWITCHYARD_FAMILIES.some(f => f.id === 'questions'));
  const bench = allPacksDict.slice(0, 24);
  for (let i = 0; i < 24; i++) {
    const puz = buildSwitchyardPuzzle(bench, allPacksDict, { polite: i % 2 === 1, family: 'questions' });
    assert.equal(puz.family, 'questions');
    assert.ok(puz.beforeJp !== puz.afterJp && puz.faultIndex >= 0 && puz.faultIndex < puz.tokens.length);
    assert.ok(puz.choices.some(c => c.surface === puz.answer.surface));
  }
});

test('v0.5.10 Joinery Glue pack (60 words): Ko-So-A-Do, 5 W\'s, Connectors & cross-pack linking', () => {
  const glueWords = getWordsForPackScope(allPacksDict, ['joinery-glue'], 'joinery-glue');
  assert.equal(glueWords.length, 60, `Expected 60 Joinery Glue words, got ${glueWords.length}`);

  // Verify previously missing Ko-So-A-Do, 5 W's & Connectors are present
  const requiredKana = ['この', 'その', 'あの', 'どの', 'こんな', 'そんな', 'あんな', 'どんな', 'こう', 'そう', 'ああ', 'どう', 'こっち', 'どっち', 'なんで', 'どなた', 'いかが', 'どのぐらい', 'でも', 'だから', 'それから', 'やっぱり', 'もちろん'];
  const glueKanaSet = new Set(glueWords.map(w => w.kana));
  for (const k of requiredKana) {
    assert.ok(glueKanaSet.has(k), `Missing ${k} in Joinery Glue`);
  }

  // Verify canonical cross-pack linking (これ & どこ share FSRS record with Freq 1)
  const kore = allPacksDict.find(w => w.kana === 'これ' && w.kanji === 'これ');
  const doko = allPacksDict.find(w => w.kana === 'どこ' && w.kanji === 'どこ');
  assert.ok(kore.packs.includes('freq-1') && kore.packs.includes('joinery-glue'));
  assert.ok(doko.packs.includes('freq-1') && doko.packs.includes('joinery-glue'));

  // Verify solo Joinery Glue bench never crashes Clause Weaver or Switchyard
  const soloBench = glueWords.slice(0, 12);
  for (let i = 0; i < 15; i++) {
    const wp = buildWeaverPuzzle(soloBench, allPacksDict);
    assert.ok(wp?.english && wp.expectedSequence.length >= 3);
    const sp = buildSwitchyardPuzzle(soloBench, allPacksDict, { polite: i % 2 === 1, family: 'questions' });
    assert.ok(sp && sp.beforeJp !== sp.afterJp);
  }
});
