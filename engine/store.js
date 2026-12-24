import { DB_NAME, DB_VERSION, APP_VERSION } from './version.js';

const LS_STATE_KEY = 'tsugi_state_v1';
const LS_APIKEY_KEY = 'tsugi_gemini_key_local';

export function createDefaultState() {
  return {
    schemaVersion: 1,
    appVersion: APP_VERSION,
    activeIds: [],
    progress: {},
    recentMisses: [],
    customWords: [],
    sessionsCompleted: 0,
    clausesBuilt: 0,
    totalCleared: 0,
    settings: {
      theme: 'kintsugi',
      colorMode: 'dark',
      inputMode: 'romaji',     // 'romaji' | 'kana'
      scriptMode: 'ladder',    // 'ladder' | 'kana' | 'kanji'
      katakanaLane: true,
      sfxEnabled: true,
      speechRate: 1.0,
      pulseSeconds: 9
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
  return {
    ...def,
    ...raw,
    settings: { ...def.settings, ...(raw.settings || {}) },
    activeIds: Array.isArray(raw.activeIds) ? raw.activeIds : [],
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    recentMisses: Array.isArray(raw.recentMisses) ? raw.recentMisses : [],
    customWords: Array.isArray(raw.customWords) ? raw.customWords : []
  };
}

export class Store {
  constructor() {
    this.db = null;
    this.backend = 'initializing';
    // Plug-in hook for Phase 2 Firebase Firestore sync without touching app logic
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
    return this.load();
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
