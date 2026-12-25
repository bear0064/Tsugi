import { ACTIVE_BUCKET_SIZE } from './version.js';

const DAY_MS = 86400000;
const AXES = ['sound', 'meaning', 'kanji', 'grammar'];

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

export function updateAxis(axis, grade, responseMs = 2500, now = Date.now()) {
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
    a.avgMs = a.avgMs ? Math.round(a.avgMs * 0.7 + responseMs * 0.3) : Math.round(responseMs);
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

export function recordAttempt(state, dictionary, wordId, axis, telemetry) {
  const now = Date.now();
  const word = dictionary.find(w => w.id === wordId);
  if (!word) return { graduated: false, unlockedWord: null, grade: 3 };

  if (!state.progress[wordId]) {
    state.progress[wordId] = createWordRecord(wordId);
  }
  const rec = state.progress[wordId];
  const grade = inferGrade(telemetry);
  rec.axes[axis] = updateAxis(rec.axes[axis], grade, telemetry.responseMs || 2500, now);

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
