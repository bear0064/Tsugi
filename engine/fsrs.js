import { ACTIVE_BUCKET_SIZE, APP_VERSION } from './version.js';

const DAY_MS = 86400000;
const AXES = ['sound', 'meaning', 'kanji', 'grammar'];
const WORD_PACE_AXES = ['sound', 'meaning', 'kanji'];
export const MAX_WORD_RESPONSE_MS = 15000;
export const MAX_CLAUSE_RESPONSE_MS = 35000;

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
    firstSeen: Date.now()
  };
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

export function updateAxis(axis, grade, responseMs = 2500, now = Date.now(), maxResponseMs = MAX_WORD_RESPONSE_MS) {
  const a = axis ? { ...axis } : createEmptyAxis();
  const r = a.reps > 0 ? retrievability(a, now) : 0.85;
  const fuzz = 0.94 + Math.random() * 0.12;

  if (grade === 1) {
    a.lapses += 1;
    a.s = Math.max(0.25, Math.min(a.s * 0.4, 0.75)) * fuzz;
    a.d = Math.min(9.8, a.d + 0.85);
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
    a.avgMs = a.avgMs ? Math.round(a.avgMs * 0.7 + cappedMs * 0.3) : cappedMs;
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
  const s = record?.axes?.sound?.reps || 0;
  const m = record?.axes?.meaning?.reps || 0;
  return (s + m) >= 2;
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

/**
 * IMP-03: Pattern-level Grammar FSRS tracking.
 * Tracks stability per structural lesson/pattern instead of only penalizing
 * the nouns attached to a clause.
 */
export function recordGrammarPattern(state, lessonNum, telemetry = {}, now = Date.now()) {
  const num = Number(lessonNum);
  if (!state || !Number.isFinite(num) || num <= 0) return null;
  if (!state.grammarPatterns || typeof state.grammarPatterns !== 'object') {
    state.grammarPatterns = {};
  }
  const key = String(num);
  const prev = state.grammarPatterns[key] || createEmptyAxis();
  const grade = inferGrade(telemetry);
  const next = updateAxis(prev, grade, telemetry.responseMs || 4500, now, MAX_CLAUSE_RESPONSE_MS);
  state.grammarPatterns[key] = next;
  return next;
}

export function recordAttempt(state, dictionary, wordId, axis, telemetry = {}) {
  const now = Date.now();
  const word = dictionary.find(w => w.id === wordId);
  if (!word) return { graduated: false, unlockedWord: null, grade: 3 };

  if (!state.progress[wordId]) {
    state.progress[wordId] = createWordRecord(wordId);
  }
  const rec = state.progress[wordId];
  const grade = inferGrade(telemetry);
  const capMs = axis === 'grammar' ? MAX_CLAUSE_RESPONSE_MS : MAX_WORD_RESPONSE_MS;
  rec.axes[axis] = updateAxis(rec.axes[axis], grade, telemetry.responseMs || 2500, now, capMs);

  // Track independent blind Ear listening comprehension separately from visual Sound decoding
  if (axis === 'sound' && telemetry.earMode) {
    const prevEar = state.earStats && typeof state.earStats === 'object'
      ? state.earStats
      : createEmptyAxis();
    state.earStats = updateAxis(prevEar, grade, telemetry.responseMs || 2500, now);
  }

  // Prevent axis starvation: identifying meaning from Kanji or Ear-Only audio
  // proves meaning recall too, so reinforce `meaning` alongside the primary axis.
  if (grade >= 2 && (axis === 'kanji' || (axis === 'sound' && telemetry.earMode))) {
    const crossGrade = Math.min(grade, 3);
    rec.axes.meaning = updateAxis(rec.axes.meaning, crossGrade, telemetry.responseMs || 2500, now);
  }

  if (grade === 1) {
    if (!state.recentMisses.includes(wordId)) {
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

  return { graduated, unlockedWord, grade };
}

export function refillActiveBucket(state, dictionary) {
  const activeSet = new Set(state.activeIds);
  const graduatedSet = new Set(
    Object.values(state.progress).filter(r => r.graduated).map(r => r.id)
  );
  let lastUnlocked = null;

  const byRank = [...dictionary].sort((a, b) => a.rank - b.rank);
  const katakanaLane = !!state.settings?.katakanaLane;

  while (state.activeIds.length < ACTIVE_BUCKET_SIZE) {
    const activeWords = state.activeIds.map(id => dictionary.find(w => w.id === id)).filter(Boolean);
    const activeKataCount = activeWords.filter(w => w.script === 'katakana').length;

    let candidate = null;
    if (katakanaLane && activeKataCount < 3) {
      candidate = byRank.find(w => w.script === 'katakana' && !activeSet.has(w.id) && !graduatedSet.has(w.id));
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

  return lastUnlocked;
}

export function buildSessionPool(state, dictionary, desiredCount = 12) {
  const now = Date.now();
  const byId = new Map(dictionary.map(w => [w.id, w]));

  const rustyGraduated = Object.values(state.progress)
    .filter(r => r.graduated && byId.has(r.id))
    .map(r => {
      const rMean = retrievability(r.axes.meaning, now);
      const rSound = retrievability(r.axes.sound, now);
      return { id: r.id, minR: Math.min(rMean || 1, rSound || 1) };
    })
    .filter(item => item.minR < 0.88)
    .sort((a, b) => a.minR - b.minR)
    .slice(0, 2)
    .map(item => byId.get(item.id));

  const activeWords = state.activeIds.map(id => byId.get(id)).filter(Boolean);
  const combined = [...activeWords];
  for (const rw of rustyGraduated) {
    if (!combined.some(w => w.id === rw.id)) combined.push(rw);
  }
  return combined.slice(0, Math.max(desiredCount, activeWords.length));
}

export function getFrequencyCoverage(state, dictionary) {
  const total = dictionary.length || 1;
  const graduated = Object.values(state.progress).filter(r => r.graduated).length;
  const active = state.activeIds.length;
  const touched = Object.values(state.progress).filter(r =>
    AXES.some(ax => r.axes[ax]?.reps > 0)
  ).length;
  const maxRank = state.activeIds.reduce((acc, id) => {
    const w = dictionary.find(d => d.id === id);
    return w ? Math.max(acc, w.rank) : acc;
  }, 12);

  return { total, graduated, active, touched, maxRank, pct: Math.round((graduated / total) * 100) };
}

export function getBandCoverage(state, dictionary) {
  const activeSet = new Set(state.activeIds || []);
  const bands = [1, 2, 3, 4, 5].map(b => {
    const words = dictionary.filter(w => w.band === b);
    const total = words.length || 1;
    const graduated = words.filter(w => state.progress[w.id]?.graduated).length;
    const active = words.filter(w => activeSet.has(w.id)).length;
    return {
      band: b,
      label: `B${b}`,
      range: `#${(b - 1) * 100 + 1}–${b * 100}`,
      total: words.length,
      graduated,
      active,
      pct: Math.round((graduated / total) * 100)
    };
  });
  return bands;
}

function computeMedian(values) {
  const sorted = values.filter(v => v > 0).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return Math.round(
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  );
}

export function getProgressDiagnostics(state, dictionary, now = Date.now()) {
  const activeSet = new Set(state.activeIds || []);
  const core500 = dictionary.filter(w => w.rank >= 1 && w.rank <= 500).sort((a, b) => a.rank - b.rank);
  // v0.2.0: counts.graduated tracks TOTAL graduated (fresh + rusty) so Δ Grad never goes negative from normal decay.
  // counts.rusty tracks the decaying subset (R < 0.88) inside graduated words.
  const counts = { graduated: 0, graduatedFresh: 0, rusty: 0, active: 0, seen: 0, unseen: 0 };

  const heatmap = core500.map(w => {
    const r = state.progress[w.id];
    let status = 'unseen';
    if (r?.graduated) {
      const rM = retrievability(r.axes?.meaning, now);
      const rS = retrievability(r.axes?.sound, now);
      const minR = Math.min(rM || 1, rS || 1);
      const isRusty = minR < 0.88;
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
    return { id: w.id, rank: w.rank, kanji: w.kanji, meaning: w.meaning, status };
  });

  // 4-Axis balance across Active 12
  const activeWords = (state.activeIds || []).map(id => dictionary.find(w => w.id === id)).filter(Boolean);
  const axisBalance = {};
  for (const ax of AXES) {
    if (!activeWords.length) {
      axisBalance[ax] = 0;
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

  // IMP-02: Compute Active 12 Word-Recall median latency (sound/meaning/kanji) and relative slow threshold (1.5x median)
  const wordRecallMsList = activeWords.map(w => {
    const r = state.progress[w.id];
    const vals = WORD_PACE_AXES.map(ax => r?.axes?.[ax]?.avgMs || 0).filter(v => v > 0);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  }).filter(v => v > 0);
  const wordMedianMs = computeMedian(wordRecallMsList);
  const slowThresholdMs = Math.max(3200, Math.round((wordMedianMs || 3500) * 1.5));

  // Friction / Leech detection using relative latency cutoff on word-recall axes
  const missSet = new Set(state.recentMisses || []);
  const leeches = activeWords
    .map(w => {
      const r = state.progress[w.id];
      const totalLapses = AXES.reduce((acc, ax) => acc + (r?.axes?.[ax]?.lapses || 0), 0);
      const wordVals = WORD_PACE_AXES.map(ax => r?.axes?.[ax]?.avgMs || 0).filter(v => v > 0);
      const fallbackVals = AXES.map(ax => r?.axes?.[ax]?.avgMs || 0).filter(v => v > 0);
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

/**
 * Builds a compact, 1-line JSONL longitudinal telemetry snapshot for N=1 analysis.
 * v0.2.0: Splits wordMedianMs (recall) vs clauseMedianMs (assembly), reports total graduated +
 * rusty subset, independent Ear listening stats, and pattern-level grammar coverage.
 */
export function buildTelemetrySnapshot(state, dictionary, appVersion = APP_VERSION, now = Date.now()) {
  const diag = getProgressDiagnostics(state, dictionary, now);
  const reps = { sound: 0, meaning: 0, kanji: 0, grammar: 0 };
  const axisLapses = { sound: 0, meaning: 0, kanji: 0, grammar: 0 };
  let totalReps = 0;
  let totalLapses = 0;

  for (const rec of Object.values(state.progress || {})) {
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

  // Split Word Recall Pace (sound/meaning/kanji) vs Clause Assembly Pace (grammar)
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

/**
 * Upserts a single compact telemetry checkpoint per local calendar day (capped to 30 days)
 * so the read-only Stats tab can display true multi-day deltas without touching FSRS math.
 */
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

/**
 * Strictly read-only Bench helper: identifies the lowest-stability eligible axis
 * when a meaningful spread (>= 10 pts) exists, mapping it to the mode that feeds it.
 */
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

  const tieOrder = { grammar: 0, kanji: 1, sound: 2, meaning: 3 };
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
    kanji:   { mode: 'pulse',  secondaryMode: null,  suffix: ' (Text)' },
    sound:   { mode: 'pulse',  secondaryMode: null,  suffix: ' (Ear)' },
    meaning: { mode: 'snap',   secondaryMode: null,  suffix: '' }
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
 * v0.2.0 Read-Only Smart Mode Router for the Bench Hero CTA:
 * Deep-links straight into the exact sub-mode your live telemetry calls for
 * (button-label only, no cluttered sub-lines).
 */
export function getSmartModeRoute(state, dictionary, now = Date.now()) {
  const fallback = {
    mode: 'snap',
    submode: null,
    icon: 'bolt',
    label: 'Start Snap & Run Circuit',
    reason: 'balanced'
  };
  if (!state || !Array.isArray(dictionary) || !dictionary.length) return fallback;

  const snap = buildTelemetrySnapshot(state, dictionary, APP_VERSION, now);

  // Priority 1: Catch decaying graduated words inside FSRS's high-yield recallBonus window
  if ((snap.rusty || 0) >= 5) {
    return {
      mode: 'pulse',
      submode: { pulsePoolScope: 'sweep', pulseEarMode: true },
      icon: 'radar',
      label: `Sweep ${snap.rusty} Rusty Words · Pulse`,
      reason: 'rusty'
    };
  }

  const nudge = getWeakestAxisNudge(state, dictionary, now);
  if (!nudge) return fallback;

  // Priority 2: Lagging Grammar → Engine Shift if core verb lessons haven't fired, else Clause Weaver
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
        reason: 'grammar_lab'
      };
    }
    return {
      mode: 'weaver',
      submode: null,
      icon: 'dashboard_customize',
      label: 'Build Clauses · Weaver',
      reason: 'grammar_weaver'
    };
  }

  // Priority 3: Lagging Sound → Blind Ear Drill in Focus Pulse
  if (nudge.axis === 'sound') {
    return {
      mode: 'pulse',
      submode: { pulseEarMode: true, pulsePoolScope: 'bench' },
      icon: 'headphones',
      label: 'Blind Ear Drill · Pulse',
      reason: 'sound_ear'
    };
  }

  // Priority 4: Lagging Kanji → Text Reflex in Focus Pulse
  if (nudge.axis === 'kanji') {
    return {
      mode: 'pulse',
      submode: { pulseEarMode: false, pulsePoolScope: 'bench' },
      icon: 'radar',
      label: 'Kanji Reflex · Pulse',
      reason: 'kanji_text'
    };
  }

  return fallback;
}

/**
 * Strictly read-only Session Receipt calculator: diffs start vs end telemetry snapshots
 * across a study burst and returns a compact summary once >= 3 attempts are logged.
 */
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
