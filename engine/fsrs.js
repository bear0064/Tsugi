import { ACTIVE_BUCKET_SIZE, APP_VERSION } from './version.js';
import { getWordsForPackScope, getWordRankInScope, getWordBandInScope, getWordBadgeInScope } from './semantics.js';

const DAY_MS = 86400000;
const AXES = ['sound', 'meaning', 'kanji', 'grammar'];
const WORD_PACE_AXES = ['sound', 'meaning', 'kanji'];
export const MAX_WORD_RESPONSE_MS = 15000;
export const MAX_CLAUSE_RESPONSE_MS = 35000;
export const RUSTY_THRESHOLD = 0.88;
export const WARMUP_GAP_MS = 18 * 3600000;
export const WARMUP_REPS_COUNT = 5;

export function createEmptyAxis() {
  return { s: 0.45, d: 5.0, reps: 0, lapses: 0, last: 0, avgMs: 0 };
}

export function createWordRecord(wordId) {
  return {
    id: wordId,
    axes: {
      sound: createEmptyAxis(),
      meaning: createEmptyAxis(),
      kanji: createEmptyAxis(),
      grammar: createEmptyAxis()
    },
    graduated: false,
    introduced: false,
    firstSeen: Date.now()
  };
}

export function isWordIntroduced(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.introduced || record.graduated) return true;
  const axes = record.axes || {};
  return AXES.some(ax => (axes[ax]?.reps || 0) > 0 || (axes[ax]?.lapses || 0) > 0);
}

export function markWordIntroduced(state, wordId) {
  if (!state || !wordId) return null;
  if (!state.progress || typeof state.progress !== 'object') state.progress = {};
  if (!state.progress[wordId]) {
    state.progress[wordId] = createWordRecord(wordId);
  }
  state.progress[wordId].introduced = true;
  return state.progress[wordId];
}

export function sanitizeAxisAvgMs(axis, maxResponseMs = MAX_WORD_RESPONSE_MS) {
  if (!axis || typeof axis !== 'object') return axis;
  const raw = Number(axis.avgMs) || 0;
  if (raw > maxResponseMs) {
    axis.avgMs = maxResponseMs;
  } else if (raw < 0 || !Number.isFinite(raw)) {
    axis.avgMs = 0;
  }
  return axis;
}

export function sanitizeStateLatencies(state) {
  if (!state || typeof state !== 'object') return state;
  if (state.progress && typeof state.progress === 'object') {
    for (const rec of Object.values(state.progress)) {
      if (!rec?.axes) continue;
      for (const ax of AXES) {
        const cap = ax === 'grammar' ? MAX_CLAUSE_RESPONSE_MS : MAX_WORD_RESPONSE_MS;
        sanitizeAxisAvgMs(rec.axes[ax], cap);
      }
    }
  }
  if (state.grammarPatterns && typeof state.grammarPatterns === 'object') {
    for (const pat of Object.values(state.grammarPatterns)) {
      sanitizeAxisAvgMs(pat, MAX_CLAUSE_RESPONSE_MS);
    }
  }
  if (state.earStats && typeof state.earStats === 'object') {
    sanitizeAxisAvgMs(state.earStats, MAX_WORD_RESPONSE_MS);
  }
  return state;
}

export function retrievability(axis, now = Date.now()) {
  if (!axis || !axis.last || axis.reps === 0) return 0;
  const elapsedDays = Math.max(0, (now - axis.last) / DAY_MS);
  const s = Math.max(0.15, axis.s || 0.45);
  return Math.pow(1 + (19 / 81) * (elapsedDays / s), -0.5);
}

export function inferGrade({ correct, responseMs = 2600, mistakes = 0, peeked = false }) {
  if (!correct) return 1;
  if (peeked || mistakes >= 2 || responseMs > 6500) return 2;
  if (mistakes === 0 && responseMs < 2400) return 4;
  return 3;
}

/**
 * Lightweight Slip vs. Gap error taxonomy (v0.5.7):
 * Fast accidental taps (< 1.1s) on already-stable words are tagged as 'slip'
 * (attentional noise) rather than a conceptual/schema 'gap'.
 */
export function classifyError(axisRecord, telemetry = {}) {
  if (telemetry.errorType === 'slip' || telemetry.errorType === 'gap') {
    return telemetry.errorType;
  }
  if (telemetry.timeout || telemetry.revealed) return 'gap';
  const ms = Number(telemetry.responseMs) || 0;
  const knownWord = (axisRecord?.reps || 0) >= 2 && (axisRecord?.s || 0) >= 1.5;
  if (knownWord && ms > 0 && ms < 1100) return 'slip';
  return 'gap';
}

export function getWarmupRemaining(state) {
  return Math.max(0, Number(state?.warmupRepsRemaining) || 0);
}

export function armWarmupIfNeeded(state, now = Date.now()) {
  if (!state || typeof state !== 'object') return 0;
  const totalReps = Object.values(state.progress || {}).reduce((sum, rec) =>
    sum + AXES.reduce((s2, ax) => s2 + (rec?.axes?.[ax]?.reps || 0), 0), 0);
  if (totalReps < 10) return getWarmupRemaining(state);

  const lastTs = Number(state.lastActiveAt || state.updatedAt || 0);
  if (lastTs > 0 && (now - lastTs) >= WARMUP_GAP_MS && getWarmupRemaining(state) === 0) {
    state.warmupRepsRemaining = WARMUP_REPS_COUNT;
  }
  return getWarmupRemaining(state);
}

export function updateAxis(axis, grade, responseMs = 2500, now = Date.now(), maxResponseMs = MAX_WORD_RESPONSE_MS, opts = {}) {
  const a = axis ? { ...axis } : createEmptyAxis();
  const r = a.reps > 0 ? retrievability(a, now) : 0.85;
  const fuzz = 0.94 + Math.random() * 0.12;
  const isWarmup = Boolean(opts?.warmup);
  const isSlip = opts?.errorType === 'slip';

  if (grade === 1) {
    a.lapses += 1;
    if (isWarmup) {
      a.s = Math.max(0.35, Math.min(a.s * 0.65, 1.1)) * fuzz;
      a.d = Math.min(9.8, a.d + 0.35);
    } else if (isSlip) {
      a.s = Math.max(0.35, Math.min(a.s * 0.6, 1.0)) * fuzz;
      a.d = Math.min(9.8, a.d + 0.35);
    } else {
      a.s = Math.max(0.25, Math.min(a.s * 0.4, 0.75)) * fuzz;
      a.d = Math.min(9.8, a.d + 0.85);
    }
  } else {
    a.reps += 1;
    const mult = grade === 4 ? 2.25 : grade === 3 ? 1.72 : 1.22;
    const recallBonus = 1 + (1 - r) * 0.55;
    const base = a.reps === 1
      ? (grade === 4 ? 1.2 : grade === 3 ? 0.9 : 0.55)
      : a.s * mult * recallBonus;
    a.s = Math.min(180, Math.max(0.4, base * fuzz));
    const dShift = grade === 4 ? -0.45 : grade === 3 ? -0.1 : 0.35;
    a.d = Math.max(1.2, Math.min(9.5, a.d + dShift));
  }

  a.last = now;
  if (responseMs > 0) {
    const cappedMs = Math.min(Math.round(responseMs), maxResponseMs);
    const prevAvg = a.avgMs ? Math.min(a.avgMs, maxResponseMs) : 0;
    a.avgMs = prevAvg ? Math.round(prevAvg * 0.7 + cappedMs * 0.3) : cappedMs;
  }
  return a;
}

export function getWordMasteryPips(record, word, scriptMode = 'ladder') {
  if (!record) return 0;
  const soundOk = record.axes.sound.reps >= 1 && record.axes.sound.s >= 0.9;
  const meaningOk = record.axes.meaning.reps >= 1 && record.axes.meaning.s >= 0.9;
  const needsKanji = word.script === 'kanji' && scriptMode !== 'kana';
  const grammarOrKanjiOk = needsKanji
    ? (record.axes.kanji.reps >= 1 && record.axes.kanji.s >= 0.9) || (record.axes.grammar.reps >= 1 && record.axes.grammar.s >= 0.9)
    : (record.axes.grammar.reps >= 1 && record.axes.grammar.s >= 0.9) || (record.axes.meaning.reps >= 2);
  return (soundOk ? 1 : 0) + (meaningOk ? 1 : 0) + (grammarOrKanjiOk ? 1 : 0);
}

export function shouldShowKanji(word, record, scriptMode = 'ladder') {
  if (word.script !== 'kanji') return false;
  if (scriptMode === 'kana') return false;
  if (scriptMode === 'kanji') return true;
  const sReps = record?.axes?.sound?.reps || 0;
  const mReps = record?.axes?.meaning?.reps || 0;
  const sStab = record?.axes?.sound?.s || 0;
  const mStab = record?.axes?.meaning?.s || 0;
  return sReps >= 2 && mReps >= 2 && sStab >= 1.1 && mStab >= 1.1;
}

export function weakestAxis(word, record, scriptMode = 'ladder') {
  if (!record) return 'sound';
  const includeKanji = word.script === 'kanji' && scriptMode !== 'kana';
  const candidates = includeKanji ? ['sound', 'meaning', 'kanji'] : ['sound', 'meaning'];
  let best = candidates[0];
  let bestScore = Infinity;
  for (const ax of candidates) {
    const a = record.axes[ax];
    const score = a.reps === 0 ? -1 : a.s - a.lapses * 0.4;
    if (score < bestScore) {
      bestScore = score;
      best = ax;
    }
  }
  return best;
}

export function recordEarPractice(state, telemetry = {}, now = Date.now()) {
  if (!state || typeof state !== 'object') return null;
  const prevEar = state.earStats && typeof state.earStats === 'object'
    ? state.earStats
    : createEmptyAxis();
  const grade = inferGrade(telemetry);
  const inWarmup = getWarmupRemaining(state) > 0;
  const errorType = grade === 1 ? classifyError(prevEar, telemetry) : null;
  const capMs = telemetry.isClause ? MAX_CLAUSE_RESPONSE_MS : MAX_WORD_RESPONSE_MS;
  state.earStats = updateAxis(prevEar, grade, telemetry.responseMs || 2500, now, capMs, {
    warmup: inWarmup,
    errorType
  });
  if (telemetry.consumeWarmup && inWarmup) {
    state.warmupRepsRemaining = Math.max(0, getWarmupRemaining(state) - 1);
  }
  state.lastActiveAt = now;
  return state.earStats;
}

export function recordGrammarPattern(state, lessonNum, telemetry = {}, now = Date.now()) {
  const num = Number(lessonNum);
  if (!state || !Number.isFinite(num) || num <= 0) return null;
  if (!state.grammarPatterns || typeof state.grammarPatterns !== 'object') {
    state.grammarPatterns = {};
  }
  const key = String(num);
  const prev = state.grammarPatterns[key] || createEmptyAxis();
  const grade = inferGrade(telemetry);
  const inWarmup = getWarmupRemaining(state) > 0;
  const next = updateAxis(prev, grade, telemetry.responseMs || 4500, now, MAX_CLAUSE_RESPONSE_MS, {
    warmup: inWarmup
  });
  state.grammarPatterns[key] = next;
  return next;
}

export function recordAttempt(state, dictionary, wordId, axis, telemetry = {}) {
  const now = telemetry.now || Date.now();
  const word = dictionary.find(w => w.id === wordId);
  if (!word) return { graduated: false, unlockedWord: null, grade: 3, errorType: null, warmupUsed: false };

  if (!state.progress[wordId]) {
    state.progress[wordId] = createWordRecord(wordId);
  }
  const rec = state.progress[wordId];
  rec.introduced = true;
  const grade = inferGrade(telemetry);
  const capMs = axis === 'grammar' ? MAX_CLAUSE_RESPONSE_MS : MAX_WORD_RESPONSE_MS;
  const inWarmup = getWarmupRemaining(state) > 0;
  const errorType = grade === 1 ? classifyError(rec.axes[axis], telemetry) : null;

  rec.axes[axis] = updateAxis(rec.axes[axis], grade, telemetry.responseMs || 2500, now, capMs, {
    warmup: inWarmup,
    errorType
  });

  if (grade === 1) {
    if (!state.errorTelemetry || typeof state.errorTelemetry !== 'object') {
      state.errorTelemetry = { slips: 0, gaps: 0 };
    }
    if (errorType === 'slip') state.errorTelemetry.slips = (state.errorTelemetry.slips || 0) + 1;
    else state.errorTelemetry.gaps = (state.errorTelemetry.gaps || 0) + 1;
  }

  if (inWarmup) {
    state.warmupRepsRemaining = Math.max(0, getWarmupRemaining(state) - 1);
  }
  state.lastActiveAt = now;

  if (axis === 'sound' && telemetry.earMode) {
    const prevEar = state.earStats && typeof state.earStats === 'object'
      ? state.earStats
      : createEmptyAxis();
    state.earStats = updateAxis(prevEar, grade, telemetry.responseMs || 2500, now, MAX_WORD_RESPONSE_MS, {
      warmup: inWarmup,
      errorType
    });
  }

  if (grade >= 2 && axis === 'kanji') {
    const crossGrade = Math.min(grade, 3);
    rec.axes.meaning = updateAxis(rec.axes.meaning, crossGrade, telemetry.responseMs || 2500, now);
  } else if (grade >= 2 && axis === 'sound' && telemetry.earMode) {
    const crossGrade = Math.min(grade, 3);
    if (telemetry.earScriptQuiz) {
      // Sound -> Japanese Script quiz proves audio-to-orthography, not English meaning.
      if (telemetry.earScriptKanji && word.script === 'kanji') {
        rec.axes.kanji = updateAxis(rec.axes.kanji, crossGrade, telemetry.responseMs || 2500, now);
      }
    } else {
      rec.axes.meaning = updateAxis(rec.axes.meaning, crossGrade, telemetry.responseMs || 2500, now);
    }
  }

  if (grade === 1) {
    if (!inWarmup && errorType !== 'slip' && !state.recentMisses.includes(wordId)) {
      state.recentMisses.unshift(wordId);
      state.recentMisses = state.recentMisses.slice(0, 12);
    }
  } else if (grade >= 3) {
    state.recentMisses = state.recentMisses.filter(id => id !== wordId);
  }

  let graduated = false;
  let unlockedWord = null;

  const scriptMode = state.settings?.scriptMode || 'ladder';
  const pips = getWordMasteryPips(rec, word, scriptMode);
  const kanjiMet = scriptMode === 'kana' || word.script !== 'kanji' || (rec.axes.kanji.reps >= 1 && rec.axes.kanji.s >= 1.1);
  const minRepsMet = rec.axes.sound.reps >= 2 && rec.axes.meaning.reps >= 2 && kanjiMet;
  const stableEnough = rec.axes.sound.s >= 1.5 && rec.axes.meaning.s >= 1.5;

  if (!rec.graduated && pips >= 3 && minRepsMet && stableEnough) {
    rec.graduated = true;
    graduated = true;
    state.activeIds = state.activeIds.filter(id => id !== wordId);
    unlockedWord = refillActiveBucket(state, dictionary);
  }

  return { graduated, unlockedWord, grade, errorType, warmupUsed: inWarmup };
}

export function getEffectivePackScope(state) {
  const activePacks = Array.isArray(state?.settings?.activePacks) && state.settings.activePacks.length
    ? state.settings.activePacks
    : ['freq-1'];
  const rawScope = state?.settings?.activePackScope || 'all';
  if (rawScope === 'all') {
    return activePacks.length === 1 ? activePacks[0] : 'all';
  }
  return activePacks.includes(rawScope) ? rawScope : (activePacks.length === 1 ? activePacks[0] : 'all');
}

export function refillActiveBucket(state, dictionary, scopeOverride = null) {
  const scope = scopeOverride || getEffectivePackScope(state);
  const activePacks = state?.settings?.activePacks || ['freq-1'];
  const scoped = getWordsForPackScope(dictionary, activePacks, scope);
  const byRank = scoped.length ? scoped : [...dictionary].sort((a, b) => a.rank - b.rank);
  const scopedIdSet = new Set(byRank.map(w => w.id));

  const allIdSet = new Set(dictionary.map(w => w.id));
  state.activeIds = (state.activeIds || []).filter(id => allIdSet.has(id));

  const activeSet = new Set(state.activeIds);
  const graduatedSet = new Set(
    Object.values(state.progress || {}).filter(r => r.graduated).map(r => r.id)
  );
  let lastUnlocked = null;
  const katakanaLane = !!state.settings?.katakanaLane;
  const capGlueInAll = scope === 'all' && activePacks.length > 1;
  const isGlueOnlyWord = (w) => {
    if (!w) return false;
    if (Array.isArray(w.packs) && w.packs.length) {
      return w.packs.includes('joinery-glue') && w.packs.every(p => p === 'joinery-glue');
    }
    return w.pack === 'joinery-glue';
  };

  while (state.activeIds.length < ACTIVE_BUCKET_SIZE) {
    const activeWords = state.activeIds.map(id => dictionary.find(w => w.id === id)).filter(Boolean);
    const activeKataCount = activeWords.filter(w => w.script === 'katakana').length;
    const activeGlueCount = capGlueInAll ? activeWords.filter(isGlueOnlyWord).length : 0;

    let candidate = null;
    if (katakanaLane && activeKataCount < 3) {
      candidate = byRank.find(w => w.script === 'katakana' && !activeSet.has(w.id) && !graduatedSet.has(w.id));
    }
    if (!candidate && capGlueInAll && activeGlueCount >= 3) {
      candidate = byRank.find(w => !isGlueOnlyWord(w) && !activeSet.has(w.id) && !graduatedSet.has(w.id));
    }
    if (!candidate) {
      candidate = byRank.find(w => !activeSet.has(w.id) && !graduatedSet.has(w.id));
    }
    if (!candidate) break;

    state.activeIds.push(candidate.id);
    activeSet.add(candidate.id);
    if (!state.progress[candidate.id]) {
      state.progress[candidate.id] = createWordRecord(candidate.id);
    }
    lastUnlocked = candidate;
  }

  if (!state.packBenches || typeof state.packBenches !== 'object') {
    state.packBenches = {};
  }
  if (state.activeIds.every(id => scopedIdSet.has(id))) {
    state.packBenches[scope] = [...state.activeIds];
  }
  return lastUnlocked;
}

export function switchPackScope(state, dictionary, nextScope) {
  if (!state.packBenches || typeof state.packBenches !== 'object') {
    state.packBenches = {};
  }
  const prevScope = getEffectivePackScope(state);
  const activePacks = Array.isArray(state?.settings?.activePacks) && state.settings.activePacks.length
    ? state.settings.activePacks
    : ['freq-1'];
  const validNext = (nextScope === 'all' || activePacks.includes(nextScope))
    ? nextScope
    : (activePacks.length === 1 ? activePacks[0] : 'all');

  if (Array.isArray(state.activeIds) && state.activeIds.length) {
    state.packBenches[prevScope] = [...state.activeIds];
  }
  state.settings.activePackScope = validNext;

  const effNext = getEffectivePackScope(state);
  const scopedWords = getWordsForPackScope(dictionary, activePacks, effNext);
  const scopedIds = new Set(scopedWords.map(w => w.id));
  const graduatedSet = new Set(Object.values(state.progress || {}).filter(r => r.graduated).map(r => r.id));

  const savedBench = Array.isArray(state.packBenches[effNext]) ? state.packBenches[effNext] : [];
  const restored = savedBench.filter(id => scopedIds.has(id) && !graduatedSet.has(id)).slice(0, ACTIVE_BUCKET_SIZE);
  if (!restored.length && effNext === 'all') {
    state.activeIds = (state.activeIds || []).filter(id => scopedIds.has(id) && !graduatedSet.has(id)).slice(0, ACTIVE_BUCKET_SIZE);
  } else {
    state.activeIds = restored;
  }
  refillActiveBucket(state, dictionary, effNext);
  return effNext;
}

/**
 * v0.5.8: Returns graduated words in the current pack scope whose retrievability has
 * dipped below RUSTY_THRESHOLD (0.88), ordered most-decayed first, and tags
 * `rustyAxis` ('sound' | 'meaning') so Focus Pulse auto-matches Ear vs. Text.
 */
export function getRustyWords(state, dictionary, now = Date.now(), scopeOverride = null) {
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return [];
  const scope = scopeOverride || getEffectivePackScope(state);
  const activePacks = state?.settings?.activePacks || ['freq-1'];
  const scopedIds = new Set(getWordsForPackScope(dictionary, activePacks, scope).map(w => w.id));
  const byId = new Map(dictionary.map(w => [w.id, w]));

  return Object.values(state.progress || {})
    .filter(r => r?.graduated && byId.has(r.id) && (!scopedIds.size || scopedIds.has(r.id)))
    .map(r => {
      const rMean = retrievability(r.axes?.meaning, now) || 1;
      const rSound = retrievability(r.axes?.sound, now) || 1;
      const minR = Math.min(rMean, rSound);
      let rustyAxis = 'meaning';
      if (rSound < RUSTY_THRESHOLD && rMean >= RUSTY_THRESHOLD) rustyAxis = 'sound';
      else if (rMean < RUSTY_THRESHOLD && rSound >= RUSTY_THRESHOLD) rustyAxis = 'meaning';
      else rustyAxis = rSound <= rMean ? 'sound' : 'meaning';
      return { word: byId.get(r.id), minR, rMean, rSound, rustyAxis, record: r };
    })
    .filter(item => item.minR < RUSTY_THRESHOLD)
    .sort((a, b) => a.minR - b.minR);
}

/**
 * v0.5.8: Pattern-based Grammar health derived from `state.grammarPatterns`
 * once >= 3 patterns are tracked, preventing freshly rotated 0-grammar nouns on
 * Active 12 from dragging Grammar artificially to 0%.
 */
export function getGrammarPatternHealth(state) {
  const entries = Object.entries(state?.grammarPatterns || {})
    .filter(([, p]) => p && ((p.reps || 0) > 0 || (p.lapses || 0) > 0));
  if (entries.length < 3) return null;

  const sum = entries.reduce((acc, [, p]) => {
    const pct = (p.reps || 0) > 0 ? Math.min(100, Math.round(((p.s || 0) / 1.8) * 100)) : 0;
    return acc + pct;
  }, 0);

  const weakPatterns = entries
    .filter(([, p]) => ((p.reps || 0) > 0 && (p.s || 0) < 1.0) || (p.lapses || 0) >= 2 || ((p.reps || 0) === 0 && (p.lapses || 0) > 0))
    .map(([lesson, p]) => ({ lesson: Number(lesson), s: p.s || 0, reps: p.reps || 0, lapses: p.lapses || 0 }))
    .sort((a, b) => a.s - b.s);

  return {
    pct: Math.round(sum / entries.length),
    tracked: entries.length,
    weakCount: weakPatterns.length,
    weakPatterns
  };
}

/**
 * v0.5.8: Detects when >= 3 Active 12 words are blocked from graduating solely
 * by a single core axis (sound, kanji, or meaning).
 */
export function getBenchGraduationBlocker(state, dictionary) {
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return null;
  const scriptMode = state.settings?.scriptMode || 'ladder';
  const activeWords = (state.activeIds || [])
    .map(id => dictionary.find(w => w.id === id))
    .filter(Boolean);
  if (!activeWords.length) return null;

  const soleBlockers = { sound: 0, meaning: 0, kanji: 0 };
  const totalMissing = { sound: 0, meaning: 0, kanji: 0 };

  for (const w of activeWords) {
    const rec = state.progress?.[w.id];
    if (rec?.graduated) continue;
    const needSound = !rec || (rec.axes?.sound?.reps || 0) < 2 || (rec.axes?.sound?.s || 0) < 1.5;
    const needMeaning = !rec || (rec.axes?.meaning?.reps || 0) < 2 || (rec.axes?.meaning?.s || 0) < 1.5;
    const needKanji = scriptMode !== 'kana' && w.script === 'kanji' &&
      (!rec || (rec.axes?.kanji?.reps || 0) < 1 || (rec.axes?.kanji?.s || 0) < 1.1);

    if (needSound) totalMissing.sound += 1;
    if (needMeaning) totalMissing.meaning += 1;
    if (needKanji) totalMissing.kanji += 1;

    const missingList = [
      needSound ? 'sound' : null,
      needMeaning ? 'meaning' : null,
      needKanji ? 'kanji' : null
    ].filter(Boolean);
    if (missingList.length === 1) {
      soleBlockers[missingList[0]] += 1;
    }
  }

  const ranked = ['sound', 'kanji', 'meaning']
    .map(axis => ({ axis, sole: soleBlockers[axis], missing: totalMissing[axis] }))
    .sort((a, b) => (b.sole - a.sole) || (b.missing - a.missing));

  const top = ranked[0];
  if (!top || top.sole < 3) return null;
  return { axis: top.axis, count: top.sole, totalMissing: top.missing, soleBlockers };
}

export function buildSessionPool(state, dictionary, desiredCount = 12) {
  const now = Date.now();
  const byId = new Map(dictionary.map(w => [w.id, w]));
  const rustyGraduated = getRustyWords(state, dictionary, now)
    .slice(0, 2)
    .map(item => item.word);

  const activeWords = state.activeIds.map(id => byId.get(id)).filter(Boolean);
  const combined = [...activeWords];
  for (const rw of rustyGraduated) {
    if (!combined.some(w => w.id === rw.id)) combined.push(rw);
  }
  return combined.slice(0, Math.max(desiredCount, activeWords.length));
}

export function getFrequencyCoverage(state, dictionary, scopeOverride = null) {
  const scope = scopeOverride || getEffectivePackScope(state);
  const activePacks = state?.settings?.activePacks || ['freq-1'];
  const scoped = getWordsForPackScope(dictionary, activePacks, scope);
  const total = scoped.length || 1;
  const scopedSet = new Set(scoped.map(w => w.id));

  let graduated = 0;
  let touched = 0;
  for (const w of scoped) {
    const r = state.progress?.[w.id];
    if (r?.graduated) graduated += 1;
    if (r && AXES.some(ax => (r.axes?.[ax]?.reps || 0) > 0)) touched += 1;
  }

  const activeInScope = (state.activeIds || []).filter(id => scopedSet.has(id));
  const active = activeInScope.length;
  let maxRank = 0;
  for (const id of activeInScope) {
    const w = dictionary.find(d => d.id === id);
    if (w) maxRank = Math.max(maxRank, getWordRankInScope(w, scope));
  }
  if (!maxRank && scoped.length) {
    maxRank = getWordRankInScope(scoped[Math.min(11, scoped.length - 1)], scope);
  }
  const firstBadge = scoped[0] ? getWordBadgeInScope(scoped[0], scope) : '#1';
  const prefix = firstBadge.replace(/\d+$/, '') || '#';

  return {
    scope,
    total: scoped.length,
    graduated,
    active,
    touched,
    maxRank,
    maxRankLabel: `${prefix}${maxRank}`,
    pct: Math.round((graduated / total) * 100)
  };
}

export function getBandCoverage(state, dictionary, scopeOverride = null, installedPacks = null) {
  const scope = scopeOverride || getEffectivePackScope(state);
  const activePacks = Array.isArray(state?.settings?.activePacks) && state.settings.activePacks.length
    ? state.settings.activePacks
    : ['freq-1'];
  const activeSet = new Set(state.activeIds || []);

  if (scope === 'all' && activePacks.length > 1) {
    return activePacks.map((pid, idx) => {
      const words = getWordsForPackScope(dictionary, activePacks, pid);
      const total = words.length || 1;
      const graduated = words.filter(w => state.progress?.[w.id]?.graduated).length;
      const active = words.filter(w => activeSet.has(w.id)).length;
      const meta = Array.isArray(installedPacks) ? installedPacks.find(p => p.id === pid) : null;
      const shortLbl = meta?.shortName || pid;
      return {
        band: (idx % 5) + 1,
        packId: pid,
        label: shortLbl,
        range: meta?.subtitle || `${words.length} words`,
        total: words.length,
        graduated,
        active,
        pct: Math.round((graduated / total) * 100)
      };
    });
  }

  const targetPack = scope === 'all' ? activePacks[0] : scope;
  const scoped = getWordsForPackScope(dictionary, activePacks, targetPack);
  const bandNums = [...new Set(scoped.map(w => getWordBandInScope(w, targetPack)).filter(b => b > 0))].sort((a, b) => a - b);
  const listBands = bandNums.length ? bandNums.slice(0, 5) : [1, 2, 3, 4, 5];
  const meta = Array.isArray(installedPacks) ? installedPacks.find(p => p.id === targetPack) : null;
  const bandPrefix = targetPack === 'jlpt-n5' ? 'N5-' : targetPack === 'joinery-glue' ? 'G-' : 'B';

  return listBands.map((b, idx) => {
    const words = scoped.filter(w => getWordBandInScope(w, targetPack) === b);
    const total = words.length || 1;
    const graduated = words.filter(w => state.progress?.[w.id]?.graduated).length;
    const active = words.filter(w => activeSet.has(w.id)).length;
    const firstR = words.length ? getWordBadgeInScope(words[0], targetPack) : `#${(b - 1) * 100 + 1}`;
    const lastR = words.length ? getWordBadgeInScope(words[words.length - 1], targetPack) : `#${b * 100}`;
    return {
      band: (idx % 5) + 1,
      rawBand: b,
      label: `${bandPrefix}${b}`,
      range: `${firstR}–${lastR.replace(/^[^0-9]+/, '')}`,
      packName: meta?.shortName || targetPack,
      total: words.length,
      graduated,
      active,
      pct: Math.round((graduated / total) * 100)
    };
  });
}

function computeMedian(values) {
  const sorted = values.filter(v => v > 0).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return Math.round(
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  );
}

export function getProgressDiagnostics(state, dictionary, now = Date.now(), scopeOverride = null) {
  const scope = scopeOverride || getEffectivePackScope(state);
  const activePacks = state?.settings?.activePacks || ['freq-1'];
  const activeSet = new Set(state.activeIds || []);
  const scopedWords = getWordsForPackScope(dictionary, activePacks, scope);
  const counts = { graduated: 0, graduatedFresh: 0, rusty: 0, active: 0, seen: 0, unseen: 0 };

  const heatmap = scopedWords.map(w => {
    const r = state.progress?.[w.id];
    let status = 'unseen';
    if (r?.graduated) {
      const rM = retrievability(r.axes?.meaning, now);
      const rS = retrievability(r.axes?.sound, now);
      const minR = Math.min(rM || 1, rS || 1);
      const isRusty = minR < RUSTY_THRESHOLD;
      status = isRusty ? 'rusty' : 'graduated';
      counts.graduated += 1;
      if (isRusty) counts.rusty += 1;
      else counts.graduatedFresh += 1;
    } else if (activeSet.has(w.id)) {
      status = 'active';
      counts.active += 1;
    } else if (r && AXES.some(ax => (r.axes?.[ax]?.reps || 0) > 0)) {
      status = 'seen';
      counts.seen += 1;
    } else {
      counts.unseen += 1;
    }
    return {
      id: w.id,
      rank: getWordRankInScope(w, scope),
      badge: getWordBadgeInScope(w, scope),
      kanji: w.kanji,
      meaning: w.meaning,
      status
    };
  });

  // 4-Axis balance across Active 12 (with Pattern-based Grammar health in v0.5.8)
  const activeWords = (state.activeIds || []).map(id => dictionary.find(w => w.id === id)).filter(Boolean);
  const axisBalance = {};
  for (const ax of AXES) {
    if (!activeWords.length) {
      axisBalance[ax] = 0;
      continue;
    }
    if (ax === 'grammar') {
      const patHealth = getGrammarPatternHealth(state);
      if (patHealth) {
        axisBalance.grammar = patHealth.pct;
        continue;
      }
      const touchedActive = activeWords.filter(w => {
        const g = state.progress[w.id]?.axes?.grammar;
        return g && ((g.reps || 0) > 0 || (g.lapses || 0) > 0);
      });
      const poolForGram = touchedActive.length ? touchedActive : activeWords;
      let sum = poolForGram.reduce((acc, w) => {
        const a = state.progress[w.id]?.axes?.grammar;
        const pct = a && a.reps > 0 ? Math.min(100, Math.round((a.s / 1.8) * 100)) : 0;
        return acc + pct;
      }, 0);
      let denom = poolForGram.length;
      if (sum === 0) {
        const fallbackRecs = Object.values(state.progress || {}).filter(r => (r?.axes?.grammar?.reps || 0) > 0);
        if (fallbackRecs.length) {
          sum = fallbackRecs.reduce((acc, r) => acc + Math.min(100, Math.round((r.axes.grammar.s / 1.8) * 100)), 0);
          denom = fallbackRecs.length;
        }
      }
      axisBalance.grammar = Math.round(sum / denom);
      continue;
    }
    const eligible = ax === 'kanji' ? activeWords.filter(w => w.script === 'kanji') : activeWords;
    if (!eligible.length) {
      axisBalance[ax] = 100;
      continue;
    }
    let sum = eligible.reduce((acc, w) => {
      const a = state.progress[w.id]?.axes?.[ax];
      const pct = a && a.reps > 0 ? Math.min(100, Math.round((a.s / 1.8) * 100)) : 0;
      return acc + pct;
    }, 0);
    let denom = eligible.length;
    if (sum === 0) {
      const fallbackRecs = Object.values(state.progress || {}).filter(r => (r?.axes?.[ax]?.reps || 0) > 0);
      if (fallbackRecs.length) {
        sum = fallbackRecs.reduce((acc, r) => acc + Math.min(100, Math.round((r.axes[ax].s / 1.8) * 100)), 0);
        denom = fallbackRecs.length;
      }
    }
    axisBalance[ax] = Math.round(sum / denom);
  }

  const wordRecallMsList = activeWords.map(w => {
    const r = state.progress[w.id];
    const vals = WORD_PACE_AXES
      .map(ax => Math.min(r?.axes?.[ax]?.avgMs || 0, MAX_WORD_RESPONSE_MS))
      .filter(v => v > 0);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  }).filter(v => v > 0);
  const wordMedianMs = computeMedian(wordRecallMsList);
  const slowThresholdMs = Math.max(3200, Math.round((wordMedianMs || 3500) * 1.5));

  const missSet = new Set(state.recentMisses || []);
  const leeches = activeWords
    .map(w => {
      const r = state.progress[w.id];
      const totalLapses = AXES.reduce((acc, ax) => acc + (r?.axes?.[ax]?.lapses || 0), 0);
      const wordVals = WORD_PACE_AXES
        .map(ax => Math.min(r?.axes?.[ax]?.avgMs || 0, MAX_WORD_RESPONSE_MS))
        .filter(v => v > 0);
      const fallbackVals = AXES
        .map(ax => Math.min(r?.axes?.[ax]?.avgMs || 0, ax === 'grammar' ? MAX_CLAUSE_RESPONSE_MS : MAX_WORD_RESPONSE_MS))
        .filter(v => v > 0);
      const vals = wordVals.length ? wordVals : fallbackVals;
      const meanMs = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
      const isSlow = meanMs > slowThresholdMs;
      const score = totalLapses * 3 + (missSet.has(w.id) ? 2 : 0) + (isSlow ? 2.5 : 0);
      return { word: w, lapses: totalLapses, meanMs, isSlow, score };
    })
    .filter(item => item.score >= 2.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return { heatmap, counts, axisBalance, leeches, wordMedianMs, slowThresholdMs };
}

export function recordLessonSolved(state, lessonNum, unassisted = true, zeroMistakes = unassisted) {
  const num = Number(lessonNum);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (!state.solvedLessons || typeof state.solvedLessons !== 'object') {
    state.solvedLessons = {};
  }
  const key = String(num);
  const prev = state.solvedLessons[key] || { count: 0, unassisted: 0, clean: 0, lastAt: 0 };
  const isClean = Boolean(unassisted && zeroMistakes);
  const next = {
    count: (prev.count || 0) + 1,
    unassisted: (prev.unassisted || 0) + (unassisted ? 1 : 0),
    clean: (prev.clean ?? prev.unassisted ?? 0) + (isClean ? 1 : 0),
    lastAt: Date.now()
  };
  state.solvedLessons[key] = next;
  return next;
}

export function buildTelemetrySnapshot(state, dictionary, appVersion = APP_VERSION, now = Date.now(), scopeOverride = null) {
  const diag = getProgressDiagnostics(state, dictionary, now, scopeOverride);
  const reps = { sound: 0, meaning: 0, kanji: 0, grammar: 0 };
  const axisLapses = { sound: 0, meaning: 0, kanji: 0, grammar: 0 };
  let totalReps = 0;
  let totalLapses = 0;

  const activePacks = state?.settings?.activePacks || ['freq-1'];
  const scopedIds = scopeOverride && scopeOverride !== 'all'
    ? new Set(getWordsForPackScope(dictionary, activePacks, scopeOverride).map(w => w.id))
    : null;

  for (const rec of Object.values(state.progress || {})) {
    if (scopedIds && !scopedIds.has(rec?.id)) continue;
    for (const ax of AXES) {
      const a = rec?.axes?.[ax];
      if (!a) continue;
      const rCount = a.reps || 0;
      const lCount = a.lapses || 0;
      reps[ax] += rCount;
      axisLapses[ax] += lCount;
      totalReps += rCount;
      totalLapses += lCount;
    }
  }

  const collectWordMs = (ids) => ids
    .map(id => {
      const r = state.progress?.[id];
      const vals = WORD_PACE_AXES
        .map(ax => Math.min(r?.axes?.[ax]?.avgMs || 0, MAX_WORD_RESPONSE_MS))
        .filter(v => v > 0);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    })
    .filter(v => v > 0);

  let wordMsList = collectWordMs(state.activeIds || []);
  if (!wordMsList.length) {
    wordMsList = collectWordMs(Object.keys(state.progress || {}));
  }

  let clauseMsList = (state.activeIds || [])
    .map(id => Math.min(state.progress?.[id]?.axes?.grammar?.avgMs || 0, MAX_CLAUSE_RESPONSE_MS))
    .filter(v => v > 0);
  if (!clauseMsList.length) {
    clauseMsList = Object.values(state.progress || {})
      .map(r => Math.min(r?.axes?.grammar?.avgMs || 0, MAX_CLAUSE_RESPONSE_MS))
      .filter(v => v > 0);
  }

  const wordMedianMs = computeMedian(wordMsList) || Math.min(state.earStats?.avgMs || 0, MAX_WORD_RESPONSE_MS);
  const clauseMedianMs = computeMedian(clauseMsList);
  const medianMs = wordMedianMs || clauseMedianMs;

  const axisVals = AXES.map(ax => diag.axisBalance[ax] || 0);
  const axisSpread = Math.max(...axisVals) - Math.min(...axisVals);
  const totalAttempts = totalReps + totalLapses;
  const accuracyPct = totalAttempts > 0 ? Math.round((totalReps / totalAttempts) * 1000) / 10 : 100;

  const ear = state.earStats || {};
  const earReps = ear.reps || 0;
  const earLapses = ear.lapses || 0;
  const earPct = earReps > 0 ? Math.min(100, Math.round(((ear.s || 0) / 2.2) * 100)) : 0;
  const patternsTracked = Object.keys(state.grammarPatterns || {}).length;
  const errTel = state.errorTelemetry || {};

  return {
    ts: new Date(now).toISOString(),
    ver: appVersion,
    uiStyle: state.settings?.uiStyle || 'editorial',
    theme: state.settings?.theme || 'kintsugi',
    graduated: diag.counts.graduated,
    active: diag.counts.active,
    seen: diag.counts.seen,
    rusty: diag.counts.rusty,
    axes: diag.axisBalance,
    axisSpread,
    reps,
    axisLapses,
    totalReps,
    totalLapses,
    accuracyPct,
    medianMs,
    wordMedianMs,
    clauseMedianMs,
    earPct,
    earReps,
    earLapses,
    patternsTracked,
    clausesBuilt: state.clausesBuilt || 0,
    solvedLessons: Object.keys(state.solvedLessons || {}).length,
    errorTelemetry: {
      slips: errTel.slips || 0,
      gaps: errTel.gaps || 0
    },
    warmupRemaining: getWarmupRemaining(state),
    friction: diag.leeches.map(l => ({
      id: l.word.id,
      jp: l.word.kanji,
      lapses: l.lapses,
      ms: Math.round(l.meanMs || 0)
    }))
  };
}

function localDayKey(now) {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function recordDailySnapshot(state, dictionary, appVersion = APP_VERSION, now = Date.now()) {
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return null;
  if (!Array.isArray(state.dailySnapshots)) state.dailySnapshots = [];
  const snap = buildTelemetrySnapshot(state, dictionary, appVersion, now);
  const day = localDayKey(now);
  const entry = {
    day,
    ts: snap.ts,
    ver: snap.ver,
    graduated: snap.graduated,
    active: snap.active,
    seen: snap.seen,
    rusty: snap.rusty,
    axes: snap.axes,
    axisSpread: snap.axisSpread,
    totalReps: snap.totalReps,
    totalLapses: snap.totalLapses,
    accuracyPct: snap.accuracyPct,
    medianMs: snap.medianMs,
    wordMedianMs: snap.wordMedianMs,
    clauseMedianMs: snap.clauseMedianMs,
    earPct: snap.earPct,
    patternsTracked: snap.patternsTracked,
    clausesBuilt: snap.clausesBuilt,
    solvedLessons: snap.solvedLessons
  };
  const existingIdx = state.dailySnapshots.findIndex(item => item && item.day === day);
  if (existingIdx >= 0) {
    const prev = state.dailySnapshots[existingIdx];
    const prevMaxAxis = Math.max(...AXES.map(ax => prev?.axes?.[ax] || 0));
    const nextMaxAxis = Math.max(...AXES.map(ax => entry.axes?.[ax] || 0));
    if (nextMaxAxis === 0 && prevMaxAxis > 0 && entry.totalReps <= (prev.totalReps || 0)) {
      entry.axes = { ...prev.axes };
      entry.axisSpread = prev.axisSpread;
    }
    if (!entry.medianMs && prev?.medianMs) {
      entry.medianMs = prev.medianMs;
      entry.wordMedianMs = prev.wordMedianMs || prev.medianMs;
    }
    state.dailySnapshots[existingIdx] = entry;
  } else {
    state.dailySnapshots.push(entry);
    if (state.dailySnapshots.length > 30) {
      state.dailySnapshots = state.dailySnapshots.slice(-30);
    }
  }
  return entry;
}

const AXIS_LABELS = {
  meaning: 'Meaning',
  sound: 'Sound',
  kanji: 'Kanji',
  grammar: 'Grammar'
};

export function getWeakestAxisNudge(state, dictionary, now = Date.now()) {
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return null;
  const snap = buildTelemetrySnapshot(state, dictionary, APP_VERSION, now);
  const scriptMode = state.settings?.scriptMode || 'ladder';
  const eligible = scriptMode === 'kana'
    ? ['sound', 'meaning', 'grammar']
    : ['sound', 'meaning', 'kanji', 'grammar'];

  const vals = eligible.map(ax => snap.axes[ax] || 0);
  const spread = Math.max(...vals) - Math.min(...vals);
  if (spread < 10) return null;

  const tieOrder = { sound: 0, kanji: 1, grammar: 2, meaning: 3 };
  const ranked = [...eligible].sort((a, b) => {
    const diffPct = (snap.axes[a] || 0) - (snap.axes[b] || 0);
    if (diffPct !== 0) return diffPct;
    const diffReps = (snap.reps[a] || 0) - (snap.reps[b] || 0);
    if (diffReps !== 0) return diffReps;
    return tieOrder[a] - tieOrder[b];
  });

  const axis = ranked[0];
  const pct = snap.axes[axis] || 0;
  const routeMap = {
    grammar: { mode: 'weaver', secondaryMode: 'lab', suffix: '' },
    kanji: { mode: 'pulse', secondaryMode: null, suffix: ' (Text)' },
    sound: { mode: 'pulse', secondaryMode: null, suffix: ' (Ear)' },
    meaning: { mode: 'snap', secondaryMode: null, suffix: '' }
  };
  const route = routeMap[axis] || routeMap.grammar;
  return {
    axis,
    axisLabel: AXIS_LABELS[axis] || axis,
    pct,
    spread,
    mode: route.mode,
    secondaryMode: route.secondaryMode,
    pill: `Focus · ${AXIS_LABELS[axis] || axis} ${pct}%${route.suffix}`
  };
}

/**
 * v0.5.8 Unified Smart Mode Router for BOTH the Bench Hero CTA and Mode-Card Highlight:
 * 1) Seeds fresh 0-rep Active 12 rotations in Snap & Run before throwing them into clauses.
 * 2) Routes Rusty graduated words directly into Focus Pulse · Rusty with auto-matched Ear/Text.
 * 3) Prioritizes single-axis bench graduation blockers (e.g. Sound or Kanji stalling >= 3 words).
 * 4) Routes lagging Grammar (measured via grammarPatterns) to Engine Shift / Switchyard / Weaver.
 */
export function getSmartModeRoute(state, dictionary, now = Date.now()) {
  const fallback = {
    mode: 'snap',
    submode: null,
    icon: 'bolt',
    label: 'Start Snap & Run Circuit',
    reason: 'balanced',
    pill: null,
    secondaryMode: null,
    secondaryLabel: null
  };
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return fallback;

  const snap = buildTelemetrySnapshot(state, dictionary, APP_VERSION, now);
  const activeIds = Array.isArray(state.activeIds) ? state.activeIds : [];

  const unseededCount = activeIds.filter(id => {
    const rec = state.progress?.[id];
    if (!rec?.axes) return true;
    return AXES.every(ax => (rec.axes[ax]?.reps || 0) === 0);
  }).length;
  if (unseededCount >= 3 && (snap.totalReps || 0) >= 6) {
    return {
      mode: 'snap',
      submode: null,
      icon: 'bolt',
      label: `Seed ${unseededCount} Fresh Words · Snap`,
      reason: 'unseeded_bench',
      pill: `Seed · ${unseededCount} Fresh`,
      secondaryMode: null,
      secondaryLabel: null
    };
  }

  const nudge = getWeakestAxisNudge(state, dictionary, now);
  const rustyList = getRustyWords(state, dictionary, now);
  const rustyCount = rustyList.length;

  if (rustyCount >= 3 || (rustyCount >= 2 && rustyList[0].minR < 0.85) || (rustyCount >= 1 && !nudge)) {
    const topRustyAxis = rustyList[0]?.rustyAxis || 'meaning';
    const earNeeded = topRustyAxis === 'sound';
    return {
      mode: 'pulse',
      submode: { pulsePoolScope: 'rusty', pulseEarMode: earNeeded },
      icon: earNeeded ? 'headphones' : 'radar',
      label: `Clear ${rustyCount} Rusty ${rustyCount === 1 ? 'Word' : 'Words'} · ${earNeeded ? 'Ear ' : ''}Pulse`,
      reason: 'rusty',
      pill: `${rustyCount} Rusty (${earNeeded ? 'Ear' : 'Text'})`,
      secondaryMode: null,
      secondaryLabel: null
    };
  }

  const blocker = getBenchGraduationBlocker(state, dictionary);
  if (blocker && (snap.axes?.[blocker.axis] || 0) <= (snap.axes?.grammar ?? 100) + 8) {
    const pct = snap.axes?.[blocker.axis] || 0;
    if (blocker.axis === 'sound') {
      return {
        mode: 'pulse',
        submode: { pulseEarMode: true, pulsePoolScope: 'bench' },
        icon: 'headphones',
        label: `Unblock ${blocker.count} Words · Ear Pulse`,
        reason: 'grad_blocker_sound',
        pill: `Unblock · Sound ${pct}% (Ear)`,
        secondaryMode: 'snap',
        secondaryLabel: 'Sound'
      };
    }
    if (blocker.axis === 'kanji') {
      return {
        mode: 'pulse',
        submode: { pulseEarMode: false, pulsePoolScope: 'bench' },
        icon: 'radar',
        label: `Unblock ${blocker.count} Words · Kanji Pulse`,
        reason: 'grad_blocker_kanji',
        pill: `Unblock · Kanji ${pct}% (Text)`,
        secondaryMode: 'snap',
        secondaryLabel: 'Kanji'
      };
    }
    return {
      mode: 'snap',
      submode: null,
      icon: 'bolt',
      label: `Unblock ${blocker.count} Words · Snap`,
      reason: 'grad_blocker_meaning',
      pill: `Unblock · Meaning ${pct}%`,
      secondaryMode: 'pulse',
      secondaryLabel: 'Meaning'
    };
  }

  if (!nudge) return fallback;

  if (nudge.axis === 'grammar') {
    const solved = state.solvedLessons || {};
    const coreVerbLessons = ['10', '11', '12', '19'];
    const verbSolvedCount = coreVerbLessons.filter(k => (solved[k]?.count || 0) > 0).length;
    if (verbSolvedCount < 4) {
      return {
        mode: 'lab',
        submode: { labSubmode: 'shift' },
        icon: 'science',
        label: 'Train Verb Stems · Lab',
        reason: 'grammar_lab',
        pill: `Focus · Verb Stems (${nudge.pct}%)`,
        secondaryMode: 'weaver',
        secondaryLabel: 'Grammar'
      };
    }
    const benchGrammarLapses = activeIds.reduce((sum, id) => sum + (state.progress?.[id]?.axes?.grammar?.lapses || 0), 0);
    const recentGrammarLapses = (state.recentMisses || []).reduce((sum, id) => sum + (state.progress?.[id]?.axes?.grammar?.lapses || 0), 0);
    const patHealth = getGrammarPatternHealth(state);
    if (benchGrammarLapses >= 4 || recentGrammarLapses >= 4 || (patHealth?.weakCount || 0) >= 3 || (snap.axes?.grammar || 0) < 35) {
      return {
        mode: 'lab',
        submode: { labSubmode: 'switchyard' },
        icon: 'science',
        label: 'Debug Grammar Traps · Switchyard',
        reason: 'grammar_switchyard',
        pill: `Focus · Grammar ${nudge.pct}%`,
        secondaryMode: 'weaver',
        secondaryLabel: 'Grammar'
      };
    }
    return {
      mode: 'weaver',
      submode: null,
      icon: 'dashboard_customize',
      label: 'Build Clauses · Weaver',
      reason: 'grammar_weaver',
      pill: nudge.pill,
      secondaryMode: 'lab',
      secondaryLabel: 'Grammar'
    };
  }

  if (nudge.axis === 'sound') {
    return {
      mode: 'pulse',
      submode: { pulseEarMode: true, pulsePoolScope: 'bench' },
      icon: 'headphones',
      label: 'Blind Ear Drill · Pulse',
      reason: 'sound_ear',
      pill: nudge.pill,
      secondaryMode: 'snap',
      secondaryLabel: 'Sound'
    };
  }

  if (nudge.axis === 'kanji') {
    return {
      mode: 'pulse',
      submode: { pulseEarMode: false, pulsePoolScope: 'bench' },
      icon: 'radar',
      label: 'Kanji Reflex · Pulse',
      reason: 'kanji_text',
      pill: nudge.pill,
      secondaryMode: 'snap',
      secondaryLabel: 'Kanji'
    };
  }

  return {
    mode: 'snap',
    submode: null,
    icon: 'bolt',
    label: 'Snap & Run · Meaning',
    reason: 'meaning_snap',
    pill: nudge.pill,
    secondaryMode: 'pulse',
    secondaryLabel: 'Meaning'
  };
}

export function computeSessionReceipt(startSnap, endSnap, meta = {}) {
  if (!startSnap || !endSnap) return null;
  const repsDelta = Math.max(0, (endSnap.totalReps || 0) - (startSnap.totalReps || 0));
  const lapsesDelta = Math.max(0, (endSnap.totalLapses || 0) - (startSnap.totalLapses || 0));
  const attemptsDelta = repsDelta + lapsesDelta;
  if (attemptsDelta < 3) return null;

  const burstAccuracy = Math.round((repsDelta / attemptsDelta) * 100);
  const clausesDelta = Math.max(0, (endSnap.clausesBuilt || 0) - (startSnap.clausesBuilt || 0));
  const gradDelta = Math.max(0, (endSnap.graduated || 0) - (startSnap.graduated || 0));
  const spreadDelta = (endSnap.axisSpread || 0) - (startSnap.axisSpread || 0);

  const axesMoved = AXES.map(ax => {
    const startAtt = (startSnap.reps?.[ax] || 0) + (startSnap.axisLapses?.[ax] || 0);
    const endAtt = (endSnap.reps?.[ax] || 0) + (endSnap.axisLapses?.[ax] || 0);
    const attDelta = Math.max(0, endAtt - startAtt);
    const stabDelta = (endSnap.axes?.[ax] || 0) - (startSnap.axes?.[ax] || 0);
    return {
      axis: ax,
      label: AXIS_LABELS[ax] || ax,
      attempts: attDelta,
      stabDelta,
      pct: endSnap.axes?.[ax] || 0
    };
  }).filter(item => item.attempts > 0);

  return {
    modes: Array.isArray(meta.modes) ? meta.modes : [],
    attemptsDelta,
    repsDelta,
    lapsesDelta,
    burstAccuracy,
    clausesDelta,
    gradDelta,
    spreadDelta,
    axesMoved,
    graduatedWords: Array.isArray(meta.graduatedWords) ? meta.graduatedWords : [],
    durationSec: Number(meta.durationSec) || 0
  };
}

/**
 * v0.5.11 3-Way Clause Register Resolver:
 * - 'plain'  -> always 'plain' (grammar root & casual inner-circle speech)
 * - 'polite' -> always 'polite' (everyday です/ます social baseline)
 * - 'mixed'  -> deterministically alternates 'plain' / 'polite' by sequence index
 */
export function resolveClauseRegister(registerSetting, sequenceIndex = 0) {
  if (registerSetting === 'polite') return 'polite';
  if (registerSetting === 'mixed') {
    return Math.abs(Math.floor(Number(sequenceIndex) || 0)) % 2 === 1 ? 'polite' : 'plain';
  }
  return 'plain';
}

/**
 * Social-distance context cues for a resolved clause register ('plain' | 'polite').
 * Answers "why is polite/plain here?" without framing Plain as "training wheels".
 */
export function getRegisterContext(effectiveRegister) {
  if (effectiveRegister === 'polite') {
    return {
      register: 'polite',
      isPolite: true,
      badge: '丁寧 · Everyday (です/ます)',
      hint: 'Standard speech with strangers, staff & acquaintances',
      exchangeLabel: 'In Real Conversation · Everyday (です/ます)'
    };
  }
  return {
    register: 'plain',
    isPolite: false,
    badge: 'タメ口 · Casual',
    hint: 'Friends, family & grammar roots (普通形)',
    exchangeLabel: 'In Real Conversation · Casual (タメ口)'
  };
}

/**
 * v0.5.11 Progression Milestones (read-only):
 * 1) Drop Romaji once >= 30 words mastered (or >= 150 total reps) and still using Romaji.
 * 2) Register Expansion (Mixed Mode) once >= 110 words mastered and still on Plain-only default.
 * Returns at most one active milestone so Bench stays calm.
 */
export function getTrainingWheelsMilestone(state, dictionary) {
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return null;
  const s = state.settings || {};
  let totalGraduated = 0;
  let totalReps = 0;
  for (const rec of Object.values(state.progress || {})) {
    if (rec?.graduated) totalGraduated += 1;
    for (const ax of AXES) totalReps += (rec?.axes?.[ax]?.reps || 0);
  }

  const stillUsingRomaji = !s.hideRomaji || s.inputMode === 'romaji';
  if (!s.romajiNudgeDismissed && stillUsingRomaji && (totalGraduated >= 30 || totalReps >= 150)) {
    return {
      id: 'drop_romaji',
      kicker: 'Training Wheels Off · Kana Fluency',
      title: 'Ready to drop Romaji?',
      body: `You've mastered ${totalGraduated} words — hiding Romaji across Sound Decode, Join Repair, and the Word Inspector locks in hiragana & katakana speed without Latin crutches.`,
      ctaLabel: 'Hide Romaji & Use Kana',
      icon: 'translate'
    };
  }

  const minGradForRegister = typeof s.romajiDroppedAtGraduated === 'number'
    ? Math.max(110, s.romajiDroppedAtGraduated + 15)
    : 110;
  if (!s.politeNudgeDismissed && s.register === 'plain' && totalGraduated >= minGradForRegister) {
    return {
      id: 'expand_register',
      kicker: 'Register Expansion · Real-World Japanese',
      title: 'Ready to mix in Everyday Japanese (です / ます)?',
      body: `Casual (タメ口) is the grammar engine and inner-circle register across your ${totalGraduated} mastered words; Everyday (丁寧 · です / ます) is normal speech with strangers. Mixed mode keeps mechanics in root form while alternating Read & Weaver with social cues.`,
      ctaLabel: 'Enable Mixed Style',
      icon: 'record_voice_over'
    };
  }

  return null;
}

/**
 * v0.5.14: Human-accurate POS display label (fixes Glue prenominals/connectors/questions
 * displaying as generic "adverb").
 */
export function getWordPosLabel(word) {
  if (!word) return '';
  const tags = Array.isArray(word.tags) ? word.tags : [];
  if (tags.includes('prenominal')) return 'pointer (+ noun)';
  if (tags.includes('connector')) return 'connector';
  if (tags.includes('question')) return 'question';
  if (tags.includes('kosoado') && tags.includes('manner')) return 'manner';
  if (tags.includes('kosoado') && tags.includes('location')) return 'location';
  if (tags.includes('kosoado')) return 'pointer';
  return String(word.pos || '').replace(/_/g, ' ');
}

/**
 * v0.5.14: Semantic distractor family for tight minimal-pair Meaning Quiz choices
 * (e.g. この/その/あの/どの, こんな/そんな/あんな/どんな, こう/そう/ああ/どう, connectors, questions).
 */
export function getWordDistractorFamily(word) {
  if (!word) return null;
  const tags = Array.isArray(word.tags) ? word.tags : [];
  if (tags.includes('kosoado')) {
    if (tags.includes('prenominal')) {
      if (['この', 'その', 'あの', 'どの'].includes(word.kana)) return 'kosoado_kono';
      if (['こんな', 'そんな', 'あんな', 'どんな'].includes(word.kana)) return 'kosoado_konna';
      return 'kosoado_prenom';
    }
    if (tags.includes('manner')) return 'kosoado_manner';
    if (tags.includes('location')) return 'kosoado_loc';
    if (tags.includes('polite')) return 'kosoado_pol';
    if (tags.includes('casual')) return 'kosoado_cas';
    return 'kosoado_pron';
  }
  if (tags.includes('connector')) return 'connector';
  if (tags.includes('question')) return 'question';
  if (tags.includes('time_adv')) return 'time_adv';
  return null;
}

/**
 * v0.5.16: Deterministic Ko-So-A-Do prefix + tail breakdown for Seed, Join Repair & Inspector
 * (never shown on active pre-solve quiz prompts).
 */
export function getKosoadoJoinery(word) {
  if (!word || !word.kana) return null;
  const k = String(word.kana).trim();
  const table = {
    'これ':   { prefix: 'こ', tail: '〜れ',   tailLabel: 'standalone thing' },
    'それ':   { prefix: 'そ', tail: '〜れ',   tailLabel: 'standalone thing' },
    'あれ':   { prefix: 'あ', tail: '〜れ',   tailLabel: 'standalone thing' },
    'どれ':   { prefix: 'ど', tail: '〜れ',   tailLabel: 'standalone thing' },
    'ここ':   { prefix: 'こ', tail: '〜こ',   tailLabel: 'place' },
    'そこ':   { prefix: 'そ', tail: '〜こ',   tailLabel: 'place' },
    'あそこ': { prefix: 'あ', tail: '〜そこ', tailLabel: 'place (irregular)' },
    'どこ':   { prefix: 'ど', tail: '〜こ',   tailLabel: 'place' },
    'この':   { prefix: 'こ', tail: '〜の',   tailLabel: 'pointer + noun' },
    'その':   { prefix: 'そ', tail: '〜の',   tailLabel: 'pointer + noun' },
    'あの':   { prefix: 'あ', tail: '〜の',   tailLabel: 'pointer + noun' },
    'どの':   { prefix: 'ど', tail: '〜の',   tailLabel: 'pointer + noun' },
    'こんな': { prefix: 'こ', tail: '〜んな', tailLabel: 'kind / type + noun' },
    'そんな': { prefix: 'そ', tail: '〜んな', tailLabel: 'kind / type + noun' },
    'あんな': { prefix: 'あ', tail: '〜んな', tailLabel: 'kind / type + noun' },
    'どんな': { prefix: 'ど', tail: '〜んな', tailLabel: 'kind / type + noun' },
    'こう':   { prefix: 'こ', tail: '〜う',   tailLabel: 'manner / way' },
    'そう':   { prefix: 'そ', tail: '〜う',   tailLabel: 'manner / way' },
    'ああ':   { prefix: 'あ', tail: '〜あ',   tailLabel: 'manner / way' },
    'どう':   { prefix: 'ど', tail: '〜う',   tailLabel: 'manner / way' },
    'こちら': { prefix: 'こ', tail: '〜ちら', tailLabel: 'way / pick · polite' },
    'そちら': { prefix: 'そ', tail: '〜ちら', tailLabel: 'way / pick · polite' },
    'あちら': { prefix: 'あ', tail: '〜ちら', tailLabel: 'way / pick · polite' },
    'どちら': { prefix: 'ど', tail: '〜ちら', tailLabel: 'way / pick · polite' },
    'こっち': { prefix: 'こ', tail: '〜っち', tailLabel: 'way / pick · casual' },
    'そっち': { prefix: 'そ', tail: '〜っち', tailLabel: 'way / pick · casual' },
    'あっち': { prefix: 'あ', tail: '〜っち', tailLabel: 'way / pick · casual' },
    'どっち': { prefix: 'ど', tail: '〜っち', tailLabel: 'way / pick · casual' }
  };
  const entry = table[k];
  if (!entry) return null;
  const zoneMap = {
    'こ': { zone: 'near me', short: 'me' },
    'そ': { zone: 'near you', short: 'you' },
    'あ': { zone: 'far from both', short: 'far' },
    'ど': { zone: 'question', short: '?' }
  };
  const z = zoneMap[entry.prefix];
  return {
    prefix: entry.prefix,
    zone: z.zone,
    tail: entry.tail,
    tailLabel: entry.tailLabel,
    compass: [
      { p: 'こ', label: 'me', active: entry.prefix === 'こ' },
      { p: 'そ', label: 'you', active: entry.prefix === 'そ' },
      { p: 'あ', label: 'far', active: entry.prefix === 'あ' },
      { p: 'ど', label: '?', active: entry.prefix === 'ど' }
    ]
  };
}

export function renderKosoadoJoineryHTML(word) {
  const info = getKosoadoJoinery(word);
  if (!info) return '';
  const compassHtml = info.compass.map(c =>
    `<span class="ks-zone ${c.active ? 'is-active' : ''}"><strong class="jp-font">${c.p}</strong> ${c.label}</span>`
  ).join('<span class="ks-sep">·</span>');
  return `
    <div class="kosoado-box">
      <span class="material-symbols-rounded">explore</span>
      <div class="kosoado-body">
        <div class="kosoado-split"><strong class="jp-font ks-hi">${info.prefix}</strong> (${info.zone}) + <strong class="jp-font">${info.tail}</strong> (${info.tailLabel})</div>
        <div class="kosoado-compass">${compassHtml}</div>
      </div>
    </div>
  `;
}
