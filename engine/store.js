import { DB_NAME, DB_VERSION, APP_VERSION } from './version.js';
import { sanitizeStateLatencies } from './fsrs.js';

const LS_STATE_KEY = 'tsugi_state_v1';
const LS_APIKEY_KEY = 'tsugi_gemini_key_local';

export const CATEGORY_PRESETS = {
  auto: { label: 'Auto-Detect Category', tags: null },
  general: { label: 'General Object / Concept', tags: ['object'] },
  food: { label: 'Food (edible)', tags: ['edible', 'object'] },
  drink: { label: 'Drink (drinkable)', tags: ['drinkable', 'object'] },
  place: { label: 'Place / Destination', tags: ['place'] },
  person: { label: 'Person / Animate', tags: ['animate'] },
  readable: { label: 'Book / Readable Media', tags: ['readable', 'object'] },
  time: { label: 'Time Word', tags: ['time'] },
  food_adj: { label: 'Taste / Food Adjective', tags: ['food_adj', 'adj'] }
};

export function resolveSemanticTags({ category = 'auto', pos = 'noun', meaning = '', isKata = false }) {
  const catKey = String(category || 'auto').trim().toLowerCase();
  const aliasMap = {
    edible: 'food', meal: 'food', snack: 'food',
    drinkable: 'drink', beverage: 'drink',
    location: 'place', destination: 'place', building: 'place',
    animate: 'person', human: 'person', people: 'person',
    book: 'readable', media: 'readable', read: 'readable',
    taste: 'food_adj'
  };
  const normalized = aliasMap[catKey] || catKey;

  let tags = [];
  if (normalized !== 'auto' && CATEGORY_PRESETS[normalized]?.tags) {
    tags = [...CATEGORY_PRESETS[normalized].tags];
  } else {
    const m = String(meaning || '').toLowerCase();
    if (pos === 'i_adj' || pos === 'na_adj') {
      tags = /\b(delicious|tasty|sweet|spicy|salty|sour|bitter|hot|cold|yummy)\b/.test(m)
        ? ['food_adj', 'adj'] : ['adj'];
    } else if (pos === 'adverb') {
      tags = ['adv'];
    } else if (pos === 'ichidan' || pos === 'godan' || pos === 'irregular') {
      if (/\b(eat|bite|chew|cook|bake)\b/.test(m)) tags = ['takes_wo_edible'];
      else if (/\b(drink|sip|pour)\b/.test(m)) tags = ['takes_wo_drinkable'];
      else if (/\b(read|write|study)\b/.test(m)) tags = ['takes_wo_readable'];
      else if (/\b(go|come|return|arrive|visit|walk)\b/.test(m)) tags = ['takes_ni_place'];
    } else {
      if (/\b(tea|coffee|juice|water|milk|beer|wine|sake|soda|soup|drink|latte|matcha)\b/.test(m)) {
        tags = ['drinkable', 'object'];
      } else if (/\b(bread|rice|ramen|sushi|cake|meat|fish|apple|fruit|vegetable|egg|pizza|curry|noodle|food|meal|lunch|dinner|breakfast|snack|bento|udon|soba)\b/.test(m)) {
        tags = ['edible', 'object'];
      } else if (/\b(station|cafe|café|school|park|shop|store|room|house|home|office|library|hospital|bank|hotel|restaurant|museum|gym|airport|temple|shrine|cinema|mall|city|town)\b/.test(m)) {
        tags = ['place'];
      } else if (/\b(book|manga|magazine|newspaper|letter|novel|article|menu|diary|essay)\b/.test(m)) {
        tags = ['readable', 'object'];
      } else if (/\b(friend|teacher|student|mother|father|brother|sister|family|doctor|clerk|chef|person|child|boy|girl|partner|boss|coworker)\b/.test(m)) {
        tags = ['animate'];
      } else if (/\b(today|tomorrow|yesterday|morning|night|evening|now|daily|week|month|weekend)\b/.test(m)) {
        tags = ['time'];
      } else {
        tags = ['object'];
      }
    }
  }
  if (isKata && !tags.includes('katakana')) tags.push('katakana');
  return [...new Set(tags)];
}

export function createDefaultState() {
  return {
    schemaVersion: 1,
    appVersion: APP_VERSION,
    activeIds: [],
    packBenches: {},
    progress: {},
    solvedLessons: {},
    grammarPatterns: {},
    earStats: { s: 0.45, d: 5.0, reps: 0, lapses: 0, last: 0, avgMs: 0 },
    errorTelemetry: { slips: 0, gaps: 0 },
    warmupRepsRemaining: 0,
    lastActiveAt: 0,
    recentMisses: [],
    customWords: [],
    dailySnapshots: [],
    sessionsCompleted: 0,
    clausesBuilt: 0,
    totalCleared: 0,
    lastBackupAt: 0,
    settings: {
      theme: 'kintsugi',
      colorMode: 'dark',
      uiStyle: 'editorial',
      inputMode: 'romaji',
      hideRomaji: false,
      scriptMode: 'ladder',
      register: 'plain',
      unspacedReading: false,
      showChoiceEmojis: false,
      snapMeaningInput: 'quiz',
      pulseInput: 'quiz',
      pulseEarMode: false,
      pulsePoolScope: 'bench',
      labSubmode: 'shift',
      labShiftInput: 'quiz',
      labSwitchInput: 'contrast',
      labSwitchFamily: 'all',
      katakanaLane: true,
      sfxEnabled: true,
      hapticsEnabled: true,
      speechRate: 1.0,
      pulseSeconds: 9,
      introDismissed: false,
      romajiNudgeDismissed: false,
      romajiDroppedAtGraduated: null,
      politeNudgeDismissed: false,
      activePacks: ['freq-1'],
      activePackScope: 'all'
    },
    updatedAt: Date.now()
  };
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function hydrate(raw) {
  const def = createDefaultState();
  if (!raw || typeof raw !== 'object') return def;
  const hydrated = {
    ...def,
    ...raw,
    settings: {
      ...def.settings,
      ...(raw.settings || {}),
      register: ['plain', 'mixed', 'polite'].includes(raw.settings?.register)
        ? raw.settings.register
        : 'plain',
      labSubmode: ['shift', 'slicer', 'switchyard', 'listen'].includes(raw.settings?.labSubmode)
        ? raw.settings.labSubmode
        : 'shift',
      snapMeaningInput: ['quiz', 'recall'].includes(raw.settings?.snapMeaningInput)
        ? raw.settings.snapMeaningInput
        : 'quiz',
      pulseInput: ['quiz', 'recall'].includes(raw.settings?.pulseInput)
        ? raw.settings.pulseInput
        : 'quiz',
      romajiDroppedAtGraduated: typeof raw.settings?.romajiDroppedAtGraduated === 'number' && Number.isFinite(raw.settings.romajiDroppedAtGraduated)
        ? Math.max(0, Math.floor(raw.settings.romajiDroppedAtGraduated))
        : null,
      activePacks: Array.isArray(raw.settings?.activePacks) && raw.settings.activePacks.length
        ? [...new Set(raw.settings.activePacks)]
        : ['freq-1']
    },
    activeIds: Array.isArray(raw.activeIds) ? raw.activeIds : [],
    packBenches: raw.packBenches && typeof raw.packBenches === 'object' ? raw.packBenches : {},
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    solvedLessons: raw.solvedLessons && typeof raw.solvedLessons === 'object' ? raw.solvedLessons : {},
    grammarPatterns: raw.grammarPatterns && typeof raw.grammarPatterns === 'object' ? raw.grammarPatterns : {},
    earStats: raw.earStats && typeof raw.earStats === 'object' ? { ...def.earStats, ...raw.earStats } : { ...def.earStats },
    errorTelemetry: raw.errorTelemetry && typeof raw.errorTelemetry === 'object'
      ? { slips: Number(raw.errorTelemetry.slips) || 0, gaps: Number(raw.errorTelemetry.gaps) || 0 }
      : { slips: 0, gaps: 0 },
    warmupRepsRemaining: Math.max(0, Number(raw.warmupRepsRemaining) || 0),
    lastActiveAt: Number(raw.lastActiveAt || raw.updatedAt || 0),
    recentMisses: Array.isArray(raw.recentMisses) ? raw.recentMisses : [],
    customWords: Array.isArray(raw.customWords) ? raw.customWords : [],
    dailySnapshots: Array.isArray(raw.dailySnapshots) ? raw.dailySnapshots.slice(-30) : []
  };
  return sanitizeStateLatencies(hydrated);
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(b64.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function parseBulkWords(rawText, startRank = 501) {
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const KANA_RE = /^[ぁ-んァ-ヶー]+$/;
  const KATA_RE = /^[ァ-ヶー]+$/;
  const KANJI_RE = /[\u4e00-\u9faf々]/;
  const VALID_POS = new Set(['noun', 'ichidan', 'godan', 'irregular', 'i_adj', 'na_adj', 'adverb']);

  const added = [];
  const skipped = [];
  let rank = startRank;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(rank|word|kana|reading|japanese)[,\t|]/i.test(line)) continue;

    const delim = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ',';
    const cols = line.split(delim).map(c => c.trim().replace(/^["']|["']$/g, ''));
    if (cols.length < 2) {
      skipped.push(`Line ${i + 1}: need at least kana & meaning`);
      continue;
    }

    let kana = '';
    let kanji = '';
    let meaning = '';
    let pos = 'noun';
    let bricks = '';
    let category = 'auto';

    if (cols.length === 2) {
      kana = cols[0];
      kanji = cols[0];
      meaning = cols[1];
    } else {
      if (KANA_RE.test(cols[0])) {
        kana = cols[0];
        kanji = cols[1] || cols[0];
      } else if (KANA_RE.test(cols[1])) {
        kanji = cols[0];
        kana = cols[1];
      } else {
        skipped.push(`Line ${i + 1}: no valid kana column found`);
        continue;
      }
      meaning = cols[2] || '';
      const rawPos = (cols[3] || '').toLowerCase();
      if (VALID_POS.has(rawPos)) pos = rawPos;
      bricks = cols[4] || '';
      category = cols[5] || 'auto';
    }

    if (!KANA_RE.test(kana) || !meaning) {
      skipped.push(`Line ${i + 1}: invalid kana or empty meaning`);
      continue;
    }

    const isKata = KATA_RE.test(kana);
    const hasKanji = KANJI_RE.test(kanji);
    const script = isKata ? 'katakana' : (hasKanji ? 'kanji' : 'hiragana');
    const tags = resolveSemanticTags({ category, pos, meaning, isKata });

    added.push({
      rank: rank++,
      band: 6,
      id: `custom_${Date.now()}_${i}_${Math.floor(Math.random() * 999)}`,
      kana,
      kanji: kanji || kana,
      meaning,
      script,
      pos,
      tags,
      bricks: bricks || (isKata ? 'Imported katakana' : 'Imported custom word'),
      pitch: 0,
      emoji: '🔖',
      custom: true
    });
  }

  return { added, skipped };
}

export class Store {
  constructor() {
    this.db = null;
    this.backend = 'initializing';
    this.persistence = 'Unknown';
    this.syncAdapter = null;
  }

  async init() {
    try {
      this.db = await openDB();
      this.backend = 'IndexedDB';
    } catch (_) {
      this.db = null;
      this.backend = 'localStorage';
    }
    await this.requestPersistence();
    return this.load();
  }

  async requestPersistence() {
    try {
      if (navigator.storage && typeof navigator.storage.persisted === 'function') {
        let ok = await navigator.storage.persisted();
        if (!ok && typeof navigator.storage.persist === 'function') {
          ok = await navigator.storage.persist();
        }
        this.persistence = ok ? 'Persistent (OS-Protected)' : 'Best-Effort (Backup Recommended)';
      } else {
        this.persistence = 'Standard Browser Storage';
      }
    } catch (_) {
      this.persistence = 'Standard Browser Storage';
    }
  }

  async load() {
    let raw = null;
    if (this.db) {
      raw = await new Promise((resolve) => {
        try {
          const tx = this.db.transaction('kv', 'readonly');
          const req = tx.objectStore('kv').get('userState');
          req.onsuccess = () => resolve(req.result?.value || null);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    }
    if (!raw) {
      try {
        const str = localStorage.getItem(LS_STATE_KEY);
        if (str) raw = JSON.parse(str);
      } catch (_) {}
    }
    return hydrate(raw);
  }

  async save(state) {
    state.updatedAt = Date.now();
    state.appVersion = APP_VERSION;
    try {
      localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
    } catch (_) {}

    if (this.db) {
      await new Promise((resolve) => {
        try {
          const tx = this.db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ key: 'userState', value: state });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    }

    if (this.syncAdapter && typeof this.syncAdapter.push === 'function') {
      try { await this.syncAdapter.push(state); } catch (_) {}
    }
  }

  getLocalApiKey() {
    try { return localStorage.getItem(LS_APIKEY_KEY) || ''; } catch (_) { return ''; }
  }

  setLocalApiKey(key) {
    try {
      const trimmed = (key || '').trim();
      if (!trimmed) localStorage.removeItem(LS_APIKEY_KEY);
      else localStorage.setItem(LS_APIKEY_KEY, trimmed);
    } catch (_) {}
  }

  exportJSON(state) {
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      app: 'Tsugi (継ぎ)',
      version: APP_VERSION,
      state
    }, null, 2);
  }

  importJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const rawState = parsed?.state || parsed;
    if (!rawState || typeof rawState !== 'object' || !('progress' in rawState)) {
      throw new Error('Invalid Tsugi backup file.');
    }
    return hydrate(rawState);
  }

  exportSyncCode(state) {
    const payload = JSON.stringify({ v: 1, s: state });
    return 'TSUGI1:' + utf8ToBase64(payload);
  }

  importSyncCode(code) {
    const trimmed = String(code || '').trim();
    if (!trimmed.startsWith('TSUGI1:')) {
      throw new Error('Sync code must start with TSUGI1:');
    }
    const rawB64 = trimmed.slice(7).replace(/\s+/g, '');
    if (rawB64.length < 16 || rawB64.length % 4 === 1 || !/^[A-Za-z0-9+/=]+$/.test(rawB64)) {
      throw new Error('Sync code looks truncated or incomplete — chat apps often clip long codes. Use Export JSON for full transfers.');
    }
    let parsed;
    try {
      const padded = rawB64.length % 4 === 0 ? rawB64 : rawB64 + '='.repeat(4 - (rawB64.length % 4));
      const jsonStr = base64ToUtf8(padded);
      parsed = JSON.parse(jsonStr);
    } catch {
      throw new Error('Sync code looks truncated or damaged — re-copy the full TSUGI1: string or transfer via Export JSON.');
    }
    if (!parsed?.s || typeof parsed.s !== 'object' || !('progress' in parsed.s)) {
      throw new Error('Corrupted Tsugi sync code.');
    }
    return hydrate(parsed.s);
  }

  exportAnkiCSV(state, dictionary) {
    const rows = [['Rank', 'Word', 'Reading', 'Meaning', 'POS', 'KanjiBricks', 'Pitch', 'Status']];
    const activeSet = new Set(state.activeIds);
    for (const w of dictionary) {
      const rec = state.progress[w.id];
      if (!rec && !activeSet.has(w.id)) continue;
      const status = rec?.graduated ? 'Graduated' : activeSet.has(w.id) ? 'Active12' : 'Seen';
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      rows.push([w.rank, w.kanji, w.kana, w.meaning, w.pos, w.bricks, w.pitch, status].map(esc));
    }
    return '\uFEFF' + rows.map(r => r.join(',')).join('\n');
  }
}

export const store = new Store();
