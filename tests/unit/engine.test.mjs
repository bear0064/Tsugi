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
const snapMod = await import(appImportURL('modes', 'snap-run.js'));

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
  recordEarPractice,
  armWarmupIfNeeded,
  getWarmupRemaining,
  classifyError,
  MAX_WORD_RESPONSE_MS,
  MAX_CLAUSE_RESPONSE_MS,
  refillActiveBucket,
  getWordPosLabel,
  getWordDistractorFamily,
  shouldShowKanji,
  isWordIntroduced,
  markWordIntroduced,
  createWordRecord,
  getKosoadoJoinery,
  renderKosoadoJoineryHTML
} = fsrsMod;
const { mergeLexiconPacks, getWordsForPackScope, validateLexiconSemantics } = semMod;
const { buildClauseFromWords, buildWeaverPuzzle, buildSwitchyardPuzzle, SWITCHYARD_FAMILIES, formatHelperClauseEnglish } = gramMod;
const { selectPulseWord, pickPulseDistractors } = pulseMod;
const { pickSamePosDistractors, selectChargeQueue } = snapMod;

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

test('v0.5.16 version & multi-pack catalog integrity', () => {
  assert.equal(versionMod.APP_VERSION, '0.5.16');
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

  const addGraduated = (n) => {
    let added = 0;
    for (const w of dict) {
      if (added >= n) break;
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
  };

  // Reaching 111 mastered words with romajiDroppedAtGraduated=105 still waits (+15 breathing room)
  state.settings.romajiDroppedAtGraduated = 105;
  addGraduated(6);
  assert.equal(getTrainingWheelsMilestone(state, dict), null);

  // Crossing 105 + 15 = 120 mastered words unlocks Register Expansion (Mixed Mode)
  addGraduated(9);
  const m2 = getTrainingWheelsMilestone(state, dict);
  assert.equal(m2?.id, 'expand_register');
  assert.match(m2.kicker, /Register Expansion/i);

  // Particle & Weaver puzzles carry Everyday politeExplanation bridges
  const wpSample = buildWeaverPuzzle(dict.slice(0, 12), allPacksDict);
  assert.ok(wpSample?.politeExplanation, 'Expected politeExplanation on Weaver puzzle');

  // Switching to Mixed clears milestones completely & alternates Plain / Polite with context cues
  state.settings.register = 'mixed';
  assert.equal(getTrainingWheelsMilestone(state, dict), null);
  assert.equal(resolveClauseRegister('plain', 1), 'plain');
  assert.equal(resolveClauseRegister('mixed', 0), 'plain');
  assert.equal(resolveClauseRegister('mixed', 1), 'polite');
  assert.equal(resolveClauseRegister('polite', 0), 'polite');
  assert.equal(getRegisterContext('plain').isPolite, false);
  assert.match(getRegisterContext('plain').badge, /タメ口.*Casual/);
  assert.equal(getRegisterContext('polite').isPolite, true);
  assert.match(getRegisterContext('polite').badge, /丁寧.*Everyday/);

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

test('v0.5.12 Ear Sound->Script distractors, FSRS safeguard, standalone Ear stats & Lab Listen hydration', () => {
  const kaeru = allPacksDict.find(w => w.kanji === '帰る' && w.kana === 'かえる');
  const hana = allPacksDict.find(w => w.kanji === '花' && w.kana === 'はな');
  const choco = allPacksDict.find(w => w.kana === 'チョコ');
  const glueWords = getWordsForPackScope(allPacksDict, ['joinery-glue'], 'joinery-glue');
  assert.ok(kaeru && hana && choco, 'Expected 帰る, 花, and チョコ in catalog');

  // 1. Homophone-free & uniform-script distractors across 30 draws + solo Glue tiny-pack fallback
  for (let i = 0; i < 30; i++) {
    const dKaeru = pickPulseDistractors(kaeru, allPacksDict, 3, { earScriptQuiz: true, useKanji: true, fallbackDictionary: allPacksDict });
    assert.equal(dKaeru.length, 3);
    assert.ok(dKaeru.every(d => d.kana !== kaeru.kana && d.id !== kaeru.id), 'Homophone leaked into 帰る Ear distractors');

    const dHana = pickPulseDistractors(hana, allPacksDict, 3, { earScriptQuiz: true, useKanji: true, fallbackDictionary: allPacksDict });
    assert.equal(dHana.length, 3);
    assert.ok(dHana.every(d => d.kana !== hana.kana), 'Homophone 鼻 leaked into 花 Ear distractors');

    const dChoco = pickPulseDistractors(choco, allPacksDict, 3, { earScriptQuiz: true, useKanji: false, fallbackDictionary: allPacksDict });
    assert.equal(dChoco.length, 3);
    assert.ok(dChoco.every(d => d.script === 'katakana' && d.kana !== choco.kana), 'Non-katakana distractor leaked on チョコ');

    const dTiny = pickPulseDistractors(choco, glueWords, 3, { earScriptQuiz: true, useKanji: false, fallbackDictionary: allPacksDict });
    assert.equal(dTiny.length, 3, 'Tiny-pack fallback failed to return 3 distractors');
  }

  // 2. Ear+Quiz FSRS safeguard: Sound->Script skips false meaning credit & cross-credits kanji when kanji shown
  const state = loadFreshBackupState();
  const dict = getWordsForPackScope(allPacksDict, state.settings.activePacks, 'all');
  const freshKatakana = dict.find(w => w.script === 'katakana' && !state.progress[w.id]) || choco;
  const freshKanji = dict.find(w => w.script === 'kanji' && !state.progress[w.id]) || kaeru;

  recordAttempt(state, dict, freshKatakana.id, 'sound', { correct: true, responseMs: 1700, earMode: true, earScriptQuiz: true, earScriptKanji: false });
  assert.equal(state.progress[freshKatakana.id].axes.sound.reps, 1);
  assert.equal(state.progress[freshKatakana.id].axes.meaning.reps, 0, 'Ear+Quiz must not falsely cross-credit meaning');

  recordAttempt(state, dict, freshKanji.id, 'sound', { correct: true, responseMs: 1700, earMode: true, earScriptQuiz: true, earScriptKanji: true });
  assert.equal(state.progress[freshKanji.id].axes.kanji.reps, 1, 'Ear+Quiz kanji tap should cross-credit kanji');
  assert.equal(state.progress[freshKanji.id].axes.meaning.reps, 0);

  // Ear+Recall continues to cross-credit meaning
  recordAttempt(state, dict, freshKatakana.id, 'sound', { correct: true, responseMs: 1700, earMode: true, earScriptQuiz: false });
  assert.equal(state.progress[freshKatakana.id].axes.meaning.reps, 1);

  // 3. Standalone recordEarPractice() & labSubmode:'listen' hydration
  const repsBefore = state.earStats?.reps || 0;
  recordEarPractice(state, { correct: true, responseMs: 5200, isClause: true, consumeWarmup: true });
  assert.equal(state.earStats.reps, repsBefore + 1);

  const rtListen = store.importSyncCode(store.exportSyncCode({
    ...state,
    settings: { ...state.settings, labSubmode: 'listen' }
  }));
  assert.equal(rtListen.settings.labSubmode, 'listen');
  const rtBad = store.importSyncCode(store.exportSyncCode({
    ...state,
    settings: { ...state.settings, labSubmode: 'invalid_lab' }
  }));
  assert.equal(rtBad.settings.labSubmode, 'shift');
});

test('v0.5.14 Glue 3-slot cap, family distractors, live polite Weaver, spoiler-free Beat 2 & snapMeaningInput', () => {
  // 1. Glue 3-slot cap in All scope
  const st = store.importSyncCode(store.exportSyncCode(loadFreshBackupState()));
  st.settings.activePacks = ['freq-1', 'jlpt-n5', 'joinery-glue'];
  st.settings.activePackScope = 'all';
  st.activeIds = [];
  refillActiveBucket(st, allPacksDict, 'all');
  const activeWords = st.activeIds.map(id => allPacksDict.find(w => w.id === id)).filter(Boolean);
  const glueOnly = activeWords.filter(w => w.packs?.includes('joinery-glue') && w.packs.every(p => p === 'joinery-glue'));
  assert.equal(activeWords.length, 12);
  assert.ok(glueOnly.length <= 3, `Expected <=3 Glue-only words in All scope, got ${glueOnly.length}`);

  // 2. Family-matched Glue distractors & POS labels
  const ano = allPacksDict.find(w => w.kana === 'あの');
  const donna = allPacksDict.find(w => w.kana === 'どんな');
  assert.equal(getWordPosLabel(ano), 'pointer (+ noun)');
  assert.equal(getWordPosLabel(donna), 'pointer (+ noun)');
  assert.equal(getWordDistractorFamily(ano), 'kosoado_kono');
  const anoDs = pickSamePosDistractors(ano, allPacksDict, 3, allPacksDict);
  assert.equal(anoDs.length, 3);
  assert.ok(anoDs.every(d => ['この', 'その', 'どの'].includes(d.kana)), `Unexpected あの distractors: ${anoDs.map(d => d.kana)}`);

  // 3. Live polite Weaver puzzle & spoiler-free Beat 2 prompts + Everyday copula note
  const samplePool = allPacksDict.slice(0, 40);
  for (let i = 0; i < 20; i++) {
    const wp = buildWeaverPuzzle(samplePool, allPacksDict, { polite: true });
    assert.equal(wp.register, 'polite');
    assert.ok(wp.expectedSequence.every(s => wp.wordTiles.some(w => (w.buildSurface || w.kanji) === s) || wp.particles.includes(s)));
  }
  for (let i = 0; i < 60; i++) {
    const cl = buildClauseFromWords(samplePool.slice(0, 3), samplePool, allPacksDict);
    if (cl.kind === 'particle') {
      assert.ok(!new RegExp(`(^|\\s)${cl.answer}(\\s|$)`).test(cl.prompt), `Beat 2 spoiler in prompt: ${cl.prompt}`);
      if (cl.answer === 'だ') {
        assert.ok(!/だ\.$/.test(cl.politeExplanation), `Everyday copula note still ends in だ.: ${cl.politeExplanation}`);
      }
    }
  }

  // 4. snapMeaningInput hydration
  const rtRec = store.importSyncCode(store.exportSyncCode({
    ...st,
    settings: { ...st.settings, snapMeaningInput: 'recall' }
  }));
  assert.equal(rtRec.settings.snapMeaningInput, 'recall');
  const rtBad = store.importSyncCode(store.exportSyncCode({
    ...st,
    settings: { ...st.settings, snapMeaningInput: 'invalid' }
  }));
  assert.equal(rtBad.settings.snapMeaningInput, 'quiz');
});


test('v0.5.15 Cold-start Seed Card, tightened ladder Kanji gate, Pulse guard & Glue grammar fixes', () => {
  // 1. Zero-credit Seed introduction & tightened ladder Kanji floor
  const st = store.importSyncCode(store.exportSyncCode(loadFreshBackupState()));
  const kanjiW = allPacksDict.find(w => w.script === 'kanji' && !st.progress[w.id]);
  assert.ok(kanjiW, 'Expected an unseen kanji word');
  assert.equal(isWordIntroduced(st.progress[kanjiW.id]), false);
  markWordIntroduced(st, kanjiW.id);
  assert.equal(isWordIntroduced(st.progress[kanjiW.id]), true);
  assert.ok(Object.values(st.progress[kanjiW.id].axes).every(a => a.reps === 0 && a.lapses === 0), 'Seed must log zero FSRS reps/lapses');

  const oneRepRec = {
    axes: {
      sound: { reps: 1, s: 0.9, lapses: 0 },
      meaning: { reps: 1, s: 0.9, lapses: 0 },
      kanji: { reps: 0, s: 0.45, lapses: 0 },
      grammar: { reps: 0, s: 0.45, lapses: 0 }
    }
  };
  const twoRepRec = {
    axes: {
      sound: { reps: 2, s: 1.4, lapses: 0 },
      meaning: { reps: 2, s: 1.4, lapses: 0 },
      kanji: { reps: 0, s: 0.45, lapses: 0 },
      grammar: { reps: 0, s: 0.45, lapses: 0 }
    }
  };
  assert.equal(shouldShowKanji(kanjiW, oneRepRec, 'ladder'), false, '1+1 rep word must stay in kana in ladder mode');
  assert.equal(shouldShowKanji(kanjiW, twoRepRec, 'ladder'), true, '2+2 rep stabilized word unlocks kanji in ladder mode');

  // 2. Focus Pulse avoids unintroduced 0-rep bench words when introduced words exist
  const fpState = store.importSyncCode(store.exportSyncCode(st));
  fpState.activeIds = allPacksDict.slice(0, 12).map(w => w.id);
  const introIds = new Set(fpState.activeIds.slice(0, 5));
  for (const id of fpState.activeIds) {
    fpState.progress[id] = createWordRecord(id);
    if (introIds.has(id)) fpState.progress[id].introduced = true;
  }
  for (let i = 0; i < 40; i++) {
    const picked = selectPulseWord(fpState, allPacksDict, 'bench', Date.now(), () => (i + 0.5) / 40, { earMode: false });
    assert.ok(introIds.has(picked.word.id), `Pulse served unintroduced word ${picked.word.id}`);
  }

  // 3. どんな + 好き polite ですか？, [subject] label & preference-noun filter (no パスポート)
  const donna = allPacksDict.find(w => w.kana === 'どんな');
  const passport = allPacksDict.find(w => w.kana === 'パスポート');
  const flower = allPacksDict.find(w => w.kana === 'はな' && w.kanji === '花');
  const suki = allPacksDict.find(w => w.kana === 'すき');
  assert.ok(donna && passport && flower && suki);
  for (let i = 0; i < 25; i++) {
    const cl = buildClauseFromWords([donna], [donna, passport, flower, suki], allPacksDict);
    if (cl.kind === 'particle' && cl.tokens.some(t => t.surface === 'どんな')) {
      assert.ok(cl.politeJp.endsWith('ですか？'), `Missing polite ですか？: ${cl.politeJp}`);
      assert.ok(cl.fullJp.endsWith('？') && !cl.fullJp.includes('だ'), `Bad casual question: ${cl.fullJp}`);
      assert.ok(!cl.fullJp.includes('パスポート'), `Non-preference noun leaked into 好き: ${cl.fullJp}`);
      assert.ok(cl.politeCars.some(c => /\[subject\]/.test(c.gloss)) && !cl.politeCars.some(c => /\[target\]/.test(c.gloss)));
      assert.ok(!cl.exchange?.polite?.bJp?.endsWith('？？') && !cl.exchange?.polite?.bJp?.endsWith('よ。'), `Bad B-line ending: ${cl.exchange?.polite?.bJp}`);
    }
  }

  // 4. こんな + が A+B dialogue uses natural backward-spotlight opener (どんな…がですか？)
  const konna = allPacksDict.find(w => w.kana === 'こんな');
  const cheese = allPacksDict.find(w => w.kana === 'チーズ') || allPacksDict.find(w => w.kana === 'ほん');
  const takai = allPacksDict.find(w => w.kana === 'たかい');
  assert.ok(konna && cheese && takai);
  for (let i = 0; i < 20; i++) {
    const cl = buildClauseFromWords([konna], [konna, cheese, takai], allPacksDict);
    if (cl.kind === 'particle' && cl.tokens.some(t => t.surface === 'こんな')) {
      assert.ok(cl.exchange?.polite?.aJp?.includes('どんな'), `Expected どんな spotlight opener, got: ${cl.exchange?.polite?.aJp}`);
      assert.ok(!cl.exchange?.polite?.aJp?.includes('はどうですか'), `Old topic opener leaked: ${cl.exchange?.polite?.aJp}`);
    }
  }
});


test('v0.5.16 Ko-So-A-Do Joinery, Charge Rail spacing guard, conditional polite close & 今 gloss', () => {
  // 1. All 28 ko-so-a-do pointers map cleanly & render compass HTML
  const glueWords = getWordsForPackScope(allPacksDict, ['joinery-glue'], 'joinery-glue');
  const kosoado = glueWords.filter(w => Array.isArray(w.tags) && w.tags.includes('kosoado'));
  assert.equal(kosoado.length, 28, `Expected 28 kosoado words, got ${kosoado.length}`);
  for (const w of kosoado) {
    const info = getKosoadoJoinery(w);
    assert.ok(info && info.prefix && info.tail, `Missing kosoado joinery for ${w.kana}`);
  }
  const kocchi = kosoado.find(w => w.kana === 'こっち');
  const kocchiHtml = renderKosoadoJoineryHTML(kocchi);
  assert.ok(kocchiHtml.includes('near me') && kocchiHtml.includes('〜っち') && kocchiHtml.includes('ks-zone is-active'));

  // 2. Charge Rail spacing guard prevents back-to-back same-family siblings
  const acchi = kosoado.find(w => w.kana === 'あっち');
  const konna = kosoado.find(w => w.kana === 'こんな');
  const donna = kosoado.find(w => w.kana === 'どんな');
  const railPool = [kocchi, acchi, konna, donna, ...allPacksDict.slice(0, 8)];
  for (let i = 0; i < 40; i++) {
    const q = selectChargeQueue(railPool, [acchi.id, kocchi.id]);
    assert.equal(q.length, 3);
    const fams = q.map(getWordDistractorFamily).filter(Boolean);
    assert.equal(new Set(fams).size, fams.length, `Same-family sibling collision in Charge Rail: ${q.map(x => x.kana)}`);
  }

  // 3. Conditional (〜たら) Everyday A+B closes politely with どうですか？
  const asobu = allPacksDict.find(w => w.kana === 'あそぶ');
  assert.ok(asobu);
  for (let i = 0; i < 80; i++) {
    const cl = buildClauseFromWords([asobu], [asobu, ...allPacksDict.slice(0, 8)], allPacksDict);
    if (cl.kind === 'helper' && cl.fullJp.endsWith('たら')) {
      assert.ok(cl.exchange?.polite?.bJp?.endsWith('どうですか？'), `Conditional polite B-line must end in どうですか？: ${cl.exchange?.polite?.bJp}`);
      assert.ok(cl.exchange?.plain?.bJp?.endsWith('どう？'), `Conditional casual B-line must end in どう？: ${cl.exchange?.plain?.bJp}`);
      assert.ok(!cl.exchange?.polite?.aJp?.includes('いつ休みますか'), `Mismatched conditional opener leaked: ${cl.exchange?.polite?.aJp}`);
    }
  }

  // 4. 今 + non-past uses near-future English & matched 今 opener
  const ima = allPacksDict.find(w => w.kana === 'いま');
  const tsukau = allPacksDict.find(w => w.kana === 'つかう');
  const passport = allPacksDict.find(w => w.kana === 'パスポート');
  assert.ok(ima && tsukau && passport);
  for (let i = 0; i < 40; i++) {
    const cl = buildClauseFromWords([ima, tsukau, passport], [ima, tsukau, passport], allPacksDict);
    if (cl.kind === 'particle' && cl.tokens.some(t => t.surface === '今')) {
      assert.ok(!/^Right now,\s+I\s+/i.test(cl.english), `Clunky habitual 今 gloss leaked: ${cl.english}`);
      assert.ok(!cl.exchange?.polite?.aJp?.includes('これから'), `Clashing これから opener leaked on 今 clause: ${cl.exchange?.polite?.aJp}`);
    }
  }
});
