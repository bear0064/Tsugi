import { APP_VERSION, CACHE_NAME } from './version.js';
import { store, createDefaultState } from './store.js';
import { audio } from './audio.js';
import { refillActiveBucket, getWordMasteryPips, getFrequencyCoverage, createWordRecord } from './fsrs.js';
import { parseMorae, renderPitchHTML, wordToRomaji } from './kana.js';
import { conjugateVerb } from './grammar.js';
import { mountSnapRun } from '../modes/snap-run.js';
import { mountClauseWeaver } from '../modes/clause-weaver.js';
import { mountFocusPulse } from '../modes/focus-pulse.js';

const THEMES = {
  kintsugi: {
    name: 'Kintsugi Indigo',
    dark:  { bg:'#0E121B', surf:'#161C29', surf2:'#1F2738', surf3:'#283248', ink:'#F3F6FF', muted:'#99A5C2', pri:'#F2B94B', priInk:'#1B1303', sec:'#7AA2FF', ok:'#59D19B', err:'#FF7A85', border:'rgba(242,185,75,0.22)' },
    light: { bg:'#F7F5F0', surf:'#FFFFFF', surf2:'#EFECE4', surf3:'#E5E0D3', ink:'#181B24', muted:'#5A6275', pri:'#B9790E', priInk:'#FFFFFF', sec:'#2F59B8', ok:'#1E8458', err:'#C83B4B', border:'rgba(185,121,14,0.25)' }
  },
  matcha: {
    name: 'Matcha Grove',
    dark:  { bg:'#0F1713', surf:'#17221D', surf2:'#202F28', surf3:'#2A3D34', ink:'#EEF7F1', muted:'#9BB5A6', pri:'#8CD99F', priInk:'#0A2413', sec:'#E6C16C', ok:'#6EE0A8', err:'#FF8A80', border:'rgba(140,217,159,0.22)' },
    light: { bg:'#F3F7F4', surf:'#FFFFFF', surf2:'#E7EFE9', surf3:'#DAE6DD', ink:'#15221B', muted:'#506659', pri:'#2D6E46', priInk:'#FFFFFF', sec:'#9A6E14', ok:'#247A4B', err:'#C43D44', border:'rgba(45,110,70,0.22)' }
  },
  sakura: {
    name: 'Sakura Dusk',
    dark:  { bg:'#171117', surf:'#221922', surf2:'#2E222E', surf3:'#3A2C3B', ink:'#FBF2FA', muted:'#BA9FB9', pri:'#F59BC0', priInk:'#2A0A19', sec:'#F3C476', ok:'#7CD8A9', err:'#FF7D8C', border:'rgba(245,155,192,0.24)' },
    light: { bg:'#FAF4F7', surf:'#FFFFFF', surf2:'#F2E7ED', surf3:'#E8D9E1', ink:'#231621', muted:'#6B5467', pri:'#AE3E71', priInk:'#FFFFFF', sec:'#9C6715', ok:'#217C52', err:'#C5394A', border:'rgba(174,62,113,0.22)' }
  },
  amber: {
    name: 'Amber Forge',
    dark:  { bg:'#17130E', surf:'#221C15', surf2:'#2E261D', surf3:'#3C3226', ink:'#FDF6EC', muted:'#BBA992', pri:'#F5A64B', priInk:'#241302', sec:'#82B8FF', ok:'#6FD49E', err:'#FF7E75', border:'rgba(245,166,75,0.25)' },
    light: { bg:'#FAF5EE', surf:'#FFFFFF', surf2:'#F2E9DD', surf3:'#E7DAC9', ink:'#221A12', muted:'#6B5C4C', pri:'#B85F0A', priInk:'#FFFFFF', sec:'#2B5CB3', ok:'#1E7D52', err:'#C53B3B', border:'rgba(184,95,10,0.24)' }
  }
};

class TsugiApp {
  constructor() {
    this.dictionary = [];
    this.notesData = null;
    this.state = createDefaultState();
    this.currentMode = 'home'; // 'home' | 'snap' | 'weaver' | 'pulse'
    this.activeMount = null;
    this.drawerTab = 'active';
    this.toastTimer = null;
  }

  async init() {
    this.bindShellEvents();
    this.registerSW();

    // Load static read-only JSON modules via relative paths (GitHub Pages safe!)
    const [freqResp, notesResp] = await Promise.all([
      fetch('./data/freq-500.json'),
      fetch('./data/structural-notes.json')
    ]);
    if (!freqResp.ok || !notesResp.ok) {
      throw new Error('Could not load static data modules.');
    }
    const freqJson = await freqResp.json();
    this.notesData = await notesResp.json();

    this.state = await store.init();
    this.dictionary = [...freqJson.words, ...(this.state.customWords || [])];

    refillActiveBucket(this.state, this.dictionary);
    this.applyTheme();
    audio.sfxEnabled = !!this.state.settings.sfxEnabled;
    audio.rate = this.state.settings.speechRate || 1.0;

    document.getElementById('version-badge').textContent = `v${APP_VERSION}`;
    await this.saveState();
    this.setMode('home');
  }

  registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  applyTheme() {
    const tKey = THEMES[this.state.settings.theme] ? this.state.settings.theme : 'kintsugi';
    const mode = this.state.settings.colorMode === 'light' ? 'light' : 'dark';
    const pal = THEMES[tKey][mode];
    const root = document.documentElement;
    Object.entries(pal).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));
    root.dataset.colorMode = mode;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', pal.bg);
  }

  async saveState() {
    await store.save(this.state);
  }

  getApiKey() {
    return store.getLocalApiKey();
  }

  toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  }

  bindShellEvents() {
    // Bottom mode navigation (sideways novelty hopping on the same Active 12!)
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.chime('tap');
        this.setMode(btn.dataset.mode);
      });
    });

    document.getElementById('btn-open-drawer')?.addEventListener('click', () => {
      audio.unlock();
      this.openDrawer('active');
    });

    document.getElementById('btn-open-settings')?.addEventListener('click', () => {
      audio.unlock();
      this.openDrawer('settings');
    });

    document.getElementById('drawer-backdrop')?.addEventListener('click', () => this.closeDrawer());
    document.getElementById('btn-close-drawer')?.addEventListener('click', () => this.closeDrawer());

    document.querySelectorAll('.drawer-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.drawerTab = tab.dataset.tab;
        this.renderDrawer();
      });
    });

    document.getElementById('schematic-backdrop')?.addEventListener('click', () => this.closeSchematic());
    document.getElementById('btn-close-schematic')?.addEventListener('click', () => this.closeSchematic());
  }

  setMode(mode) {
    if (this.activeMount && typeof this.activeMount.destroy === 'function') {
      this.activeMount.destroy();
      this.activeMount = null;
    }
    this.currentMode = mode;
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('is-active', b.dataset.mode === mode);
    });

    const stage = document.getElementById('app-stage');
    stage.innerHTML = '';

    const ctx = {
      state: this.state,
      dictionary: this.dictionary,
      notesData: this.notesData,
      saveState: () => this.saveState(),
      toast: (m) => this.toast(m),
      getApiKey: () => this.getApiKey(),
      openSchematic: (lessonNum) => this.openSchematic(lessonNum)
    };

    if (mode === 'home') {
      this.renderHome(stage);
    } else if (mode === 'snap') {
      this.activeMount = mountSnapRun(stage, ctx);
    } else if (mode === 'weaver') {
      this.activeMount = mountClauseWeaver(stage, ctx);
    } else if (mode === 'pulse') {
      this.activeMount = mountFocusPulse(stage, ctx);
    }
  }

  renderHome(stage) {
    const cov = getFrequencyCoverage(this.state, this.dictionary);
    const activeWords = this.state.activeIds
      .map(id => this.dictionary.find(w => w.id === id))
      .filter(Boolean);

    stage.innerHTML = `
      <section class="hero-card">
        <div class="hero-top">
          <div>
            <div class="hero-kicker">Active 12 Frequency Ladder</div>
            <h1 class="hero-title">Join kanji, reading &amp; grammar in 90s bursts.</h1>
          </div>
          <div class="coverage-ring" title="Graduated frequency coverage">
            <strong>${cov.graduated}</strong>
            <span>/ ${cov.total}</span>
          </div>
        </div>

        <div class="cov-bar-wrap">
          <div class="cov-bar-fill" style="width:${Math.max(2, cov.pct)}%"></div>
        </div>
        <div class="cov-meta">
          <span>Frontier: Rank #${cov.maxRank}</span>
          <span>Clauses built: ${this.state.clausesBuilt}</span>
        </div>

        <button class="btn-primary full-width hero-cta" id="home-launch-snap">
          <span class="material-symbols-rounded">bolt</span>
          <span>Start Snap &amp; Run Circuit</span>
        </button>
      </section>

      <section class="mode-cards">
        <button class="mode-card" data-go="snap">
          <div class="mode-icon"><span class="material-symbols-rounded">linear_scale</span></div>
          <div class="mode-copy">
            <strong>Snap &amp; Run</strong>
            <span>Charge 3 words → snap particle/helper → read clean</span>
          </div>
        </button>

        <button class="mode-card" data-go="weaver">
          <div class="mode-icon"><span class="material-symbols-rounded">dashboard_customize</span></div>
          <div class="mode-copy">
            <strong>Clause Weaver</strong>
            <span>Assemble real sentences from your Active 12 board</span>
          </div>
        </button>

        <button class="mode-card" data-go="pulse">
          <div class="mode-icon"><span class="material-symbols-rounded">radar</span></div>
          <div class="mode-copy">
            <strong>Focus Pulse</strong>
            <span>Calm center ring reflex · zero falling clutter</span>
          </div>
        </button>
      </section>

      <section class="panel-card">
        <div class="panel-head">
          <h2>Active 12 Bench</h2>
          <button class="chip-toggle" id="home-manage-deck">Browse 500</button>
        </div>
        <div class="active-bench">
          ${activeWords.map(w => {
            const pips = getWordMasteryPips(this.state.progress[w.id], w);
            return `
              <button class="bench-chip" data-wid="${w.id}" title="Tap to hear & inspect">
                <span class="bench-jp jp-font">${w.kanji}</span>
                <span class="bench-mean">${w.meaning.split('/')[0]}</span>
                <span class="pip-row">
                  ${[0,1,2].map(i => `<i class="pip ${i < pips ? 'is-on' : ''}"></i>`).join('')}
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;

    stage.querySelector('#home-launch-snap')?.addEventListener('click', () => {
      audio.unlock();
      audio.chime('tap');
      this.setMode('snap');
    });
    stage.querySelectorAll('.mode-card').forEach(btn => {
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.chime('tap');
        this.setMode(btn.dataset.go);
      });
    });
    stage.querySelector('#home-manage-deck')?.addEventListener('click', () => this.openDrawer('ladder'));
    stage.querySelectorAll('.bench-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = this.dictionary.find(d => d.id === btn.dataset.wid);
        if (!w) return;
        audio.speak(w.kana, { apiKey: this.getApiKey() });
        this.toast(`${w.kanji} (${w.kana}) · ${w.meaning} · ${w.bricks}`);
      });
    });
  }

  // ---- Just-In-Time "Why?" Structural Schematic Sheet ----
  openSchematic(lessonNum = 1) {
    const sheet = document.getElementById('schematic-sheet');
    const body = document.getElementById('schematic-body');
    const list = this.notesData?.notes || [];
    const note = list.find(n => n.lesson === lessonNum) || list[0];
    if (!note || !sheet || !body) return;

    body.innerHTML = `
      <div class="schem-tag">${note.tag}</div>
      <h3 class="schem-title">${note.title}</h3>
      <div class="schem-formula">${note.formula}</div>
      <p class="schem-summary">${note.summary}</p>
      <div class="train-diagram">
        ${note.cars.map(c => `
          <div class="train-car is-${c.kind}">
            <div class="car-jp jp-font">${c.jp}</div>
            <div class="car-gloss">${c.gloss}</div>
          </div>
        `).join('')}
      </div>
      <div class="bricks-box">
        <span class="material-symbols-rounded">lightbulb</span>
        <span>${note.tip}</span>
      </div>
      <div class="schem-links">
        <a class="chip-toggle" href="${this.notesData.externalResources.youtubeChannel}" target="_blank" rel="noopener">
          Watch Cure Dolly (YouTube) ↗
        </a>
        <a class="chip-toggle" href="${this.notesData.externalResources.communityReference}" target="_blank" rel="noopener">
          Community Transcripts ↗
        </a>
      </div>
    `;
    sheet.classList.add('is-open');
  }

  closeSchematic() {
    document.getElementById('schematic-sheet')?.classList.remove('is-open');
  }

  // ---- 4-Tab Drawer (Active 12 | 500 Ladder | Mechanics | Settings) ----
  openDrawer(tab = 'active') {
    this.drawerTab = tab;
    document.getElementById('drawer-modal')?.classList.add('is-open');
    this.renderDrawer();
  }

  closeDrawer() {
    document.getElementById('drawer-modal')?.classList.remove('is-open');
    if (this.currentMode === 'home') {
      this.renderHome(document.getElementById('app-stage'));
    }
  }

  renderDrawer() {
    document.querySelectorAll('.drawer-tab').forEach(t => {
      t.classList.toggle('is-active', t.dataset.tab === this.drawerTab);
    });
    const body = document.getElementById('drawer-body');
    if (!body) return;

    if (this.drawerTab === 'active') {
      const activeWords = this.state.activeIds
        .map(id => this.dictionary.find(w => w.id === id))
        .filter(Boolean);

      body.innerHTML = `
        <div class="drawer-intro">
          Quietly tracked across Sound, Meaning, Kanji &amp; Grammar—no review walls.
        </div>
        <div class="word-list">
          ${activeWords.map(w => {
            const r = this.state.progress[w.id];
            const pips = getWordMasteryPips(r, w);
            return `
              <div class="word-row">
                <div class="wr-main">
                  <div class="wr-head">
                    <span class="wr-rank">#${w.rank}</span>
                    <strong class="jp-font">${w.kanji}</strong>
                    <span class="wr-kana">${renderPitchHTML(w.kana, w.pitch)}</span>
                  </div>
                  <div class="wr-meaning">${w.emoji} ${w.meaning}</div>
                  <div class="wr-bricks">${w.bricks}</div>
                </div>
                <div class="wr-right">
                  <button class="icon-btn" data-hear="${w.kana}" aria-label="Hear">
                    <span class="material-symbols-rounded">volume_up</span>
                  </button>
                  <span class="pip-row">${[0,1,2].map(i => `<i class="pip ${i < pips ? 'is-on' : ''}"></i>`).join('')}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      body.querySelectorAll('[data-hear]').forEach(btn => {
        btn.addEventListener('click', () => audio.speak(btn.dataset.hear, { apiKey: this.getApiKey() }));
      });
      return;
    }

    if (this.drawerTab === 'ladder') {
      body.innerHTML = `
        <div class="ladder-controls">
          <input type="search" id="ladder-search" class="text-input" placeholder="Search 500 words (kana, kanji, English)..." />
          <div class="band-chips" id="band-chips">
            <button class="chip-toggle is-active" data-band="all">All 500</button>
            <button class="chip-toggle" data-band="1">#1–100</button>
            <button class="chip-toggle" data-band="2">#101–200</button>
            <button class="chip-toggle" data-band="3">#201–300</button>
            <button class="chip-toggle" data-band="4">#301–400</button>
            <button class="chip-toggle" data-band="5">#401–500</button>
            <button class="chip-toggle" data-band="kata">Katakana</button>
          </div>
        </div>
        <div class="word-list" id="ladder-results"></div>
      `;

      let bandFilter = 'all';
      const renderList = () => {
        const q = (body.querySelector('#ladder-search')?.value || '').trim().toLowerCase();
        const activeSet = new Set(this.state.activeIds);
        const filtered = this.dictionary.filter(w => {
          if (bandFilter === 'kata' && w.script !== 'katakana') return false;
          if (bandFilter !== 'all' && bandFilter !== 'kata' && String(w.band) !== bandFilter) return false;
          if (!q) return true;
          return w.kanji.includes(q) || w.kana.includes(q) || w.meaning.toLowerCase().includes(q) || wordToRomaji(w.kana).includes(q);
        }).slice(0, 80);

        const listEl = body.querySelector('#ladder-results');
        listEl.innerHTML = filtered.map(w => {
          const isAct = activeSet.has(w.id);
          const isGrad = !!this.state.progress[w.id]?.graduated;
          return `
            <div class="word-row">
              <div class="wr-main">
                <div class="wr-head">
                  <span class="wr-rank">#${w.rank}</span>
                  <strong class="jp-font">${w.kanji}</strong>
                  <span class="muted">${w.kana}</span>
                  ${isGrad ? '<span class="status-pill ok">Mastered</span>' : isAct ? '<span class="status-pill gold">Active 12</span>' : ''}
                </div>
                <div class="wr-meaning">${w.emoji} ${w.meaning}</div>
                <div class="wr-bricks">${w.bricks}</div>
              </div>
              <div class="wr-right">
                <button class="icon-btn" data-hear="${w.kana}"><span class="material-symbols-rounded">volume_up</span></button>
                <button class="chip-toggle" data-pin="${w.id}">${isAct ? 'Bench' : '+ Active'}</button>
              </div>
            </div>
          `;
        }).join('');

        listEl.querySelectorAll('[data-hear]').forEach(b => {
          b.addEventListener('click', () => audio.speak(b.dataset.hear, { apiKey: this.getApiKey() }));
        });
        listEl.querySelectorAll('[data-pin]').forEach(b => {
          b.addEventListener('click', () => {
            const id = b.dataset.pin;
            if (this.state.activeIds.includes(id)) {
              if (this.state.activeIds.length > 4) {
                this.state.activeIds = this.state.activeIds.filter(x => x !== id);
                this.toast('Removed from Active 12');
              }
            } else {
              if (this.state.activeIds.length >= 12) this.state.activeIds.pop();
              this.state.activeIds.unshift(id);
              if (!this.state.progress[id]) this.state.progress[id] = createWordRecord(id);
              this.toast('Added to Active 12');
            }
            this.saveState();
            renderList();
          });
        });
      };

      body.querySelector('#ladder-search')?.addEventListener('input', renderList);
      body.querySelectorAll('#band-chips button').forEach(btn => {
        btn.addEventListener('click', () => {
          bandFilter = btn.dataset.band;
          body.querySelectorAll('#band-chips button').forEach(x => x.classList.toggle('is-active', x === btn));
          renderList();
        });
      });
      renderList();
      return;
    }

    if (this.drawerTab === 'mechanics') {
      const notes = this.notesData?.notes || [];
      body.innerHTML = `
        <div class="drawer-intro">
          Original 15-second structural schematics inspired by Organic Japanese. Tap any card for its full diagram.
        </div>
        <div class="word-list">
          ${notes.map(n => `
            <button class="mech-row" data-lesson="${n.lesson}">
              <div class="mech-top">
                <span class="meta-tag gold">${n.tag}</span>
                <span class="muted">Stage ${n.stage}</span>
              </div>
              <strong>${n.title}</strong>
              <span class="mech-formula">${n.formula}</span>
            </button>
          `).join('')}
        </div>
      `;
      body.querySelectorAll('.mech-row').forEach(btn => {
        btn.addEventListener('click', () => this.openSchematic(Number(btn.dataset.lesson)));
      });
      return;
    }

    if (this.drawerTab === 'settings') {
      const s = this.state.settings;
      body.innerHTML = `
        <div class="settings-stack">
          <div class="setting-block">
            <div class="setting-title">Appearance</div>
            <div class="theme-pills">
              ${Object.entries(THEMES).map(([k, v]) => `
                <button class="chip-toggle ${s.theme === k ? 'is-active' : ''}" data-theme="${k}">${v.name}</button>
              `).join('')}
            </div>
            <div class="row-between">
              <span>Color Mode</span>
              <div class="pace-group">
                <button class="pace-btn ${s.colorMode === 'dark' ? 'is-active' : ''}" data-cmode="dark">Dark</button>
                <button class="pace-btn ${s.colorMode === 'light' ? 'is-active' : ''}" data-cmode="light">Light</button>
              </div>
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-title">Learning Mechanics</div>
            <div class="row-between">
              <span>Script Escalation</span>
              <div class="pace-group">
                ${['ladder','kana','kanji'].map(m => `
                  <button class="pace-btn ${s.scriptMode === m ? 'is-active' : ''}" data-script="${m}">${m}</button>
                `).join('')}
              </div>
            </div>
            <div class="row-between">
              <span>Katakana Fast Lane (mix ~3 in Active 12)</span>
              <input type="checkbox" id="set-kata-lane" ${s.katakanaLane ? 'checked' : ''} />
            </div>
            <div class="row-between">
              <span>Chime Sound Effects</span>
              <input type="checkbox" id="set-sfx" ${s.sfxEnabled ? 'checked' : ''} />
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-title">Audio &amp; Optional Gemini Voice Key</div>
            <p class="muted small-copy">Stored strictly in your phone's localStorage — never uploaded to GitHub.</p>
            <div class="row-gap">
              <input type="password" id="set-api-key" class="text-input flex-1" placeholder="Optional Gemini API key for Native TTS" value="${this.getApiKey()}" />
              <button class="chip-toggle" id="btn-save-key">Save</button>
            </div>
            <div class="row-gap">
              <button class="btn-tonal" id="btn-test-chime">Test Chime</button>
              <button class="btn-tonal" id="btn-test-voice">Test Voice (みず)</button>
            </div>
            <div class="diag-line" id="audio-diag">Engine: ${audio.lastEngine} ${audio.lastError ? '· ' + audio.lastError : ''}</div>
          </div>

          <div class="setting-block">
            <div class="setting-title">Data, Portability &amp; Diagnostics</div>
            <div class="diag-line">Storage: <strong>${store.backend}</strong> · Version: <strong>v${APP_VERSION}</strong></div>
            <div class="row-wrap">
              <button class="btn-tonal" id="btn-export-json">Export Backup JSON</button>
              <button class="btn-tonal" id="btn-import-json">Import JSON</button>
              <input type="file" id="import-json-file" accept=".json" hidden />
              <button class="btn-tonal" id="btn-export-anki">Export Anki CSV</button>
              <button class="btn-tonal" id="btn-self-test">Run Self-Test</button>
              <button class="btn-tonal" id="btn-force-update">Force Update App</button>
            </div>
            <pre class="test-log" id="self-test-log" hidden></pre>
          </div>
        </div>
      `;

      body.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => {
        s.theme = b.dataset.theme;
        this.applyTheme();
        this.saveState();
        this.renderDrawer();
      }));
      body.querySelectorAll('[data-cmode]').forEach(b => b.addEventListener('click', () => {
        s.colorMode = b.dataset.cmode;
        this.applyTheme();
        this.saveState();
        this.renderDrawer();
      }));
      body.querySelectorAll('[data-script]').forEach(b => b.addEventListener('click', () => {
        s.scriptMode = b.dataset.script;
        this.saveState();
        this.renderDrawer();
      }));
      body.querySelector('#set-kata-lane')?.addEventListener('change', (e) => {
        s.katakanaLane = e.target.checked;
        this.saveState();
      });
      body.querySelector('#set-sfx')?.addEventListener('change', (e) => {
        s.sfxEnabled = e.target.checked;
        audio.sfxEnabled = s.sfxEnabled;
        this.saveState();
      });
      body.querySelector('#btn-save-key')?.addEventListener('click', () => {
        store.setLocalApiKey(body.querySelector('#set-api-key')?.value || '');
        this.toast('Saved API key locally on this device.');
      });
      body.querySelector('#btn-test-chime')?.addEventListener('click', () => {
        audio.chime('join');
      });
      body.querySelector('#btn-test-voice')?.addEventListener('click', async () => {
        await audio.speak('みず', { apiKey: this.getApiKey() });
        const d = body.querySelector('#audio-diag');
        if (d) d.textContent = `Engine: ${audio.lastEngine}${audio.lastError ? ' · ' + audio.lastError : ''}`;
      });

      body.querySelector('#btn-export-json')?.addEventListener('click', () => {
        this.downloadFile(`tsugi-backup-${APP_VERSION}.json`, store.exportJSON(this.state), 'application/json');
      });
      body.querySelector('#btn-import-json')?.addEventListener('click', () => {
        body.querySelector('#import-json-file')?.click();
      });
      body.querySelector('#import-json-file')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          this.state = store.importJSON(text);
          refillActiveBucket(this.state, this.dictionary);
          this.applyTheme();
          await this.saveState();
          this.toast('Backup restored cleanly.');
          this.renderDrawer();
        } catch (err) {
          this.toast('Import failed: ' + err.message);
        }
      });
      body.querySelector('#btn-export-anki')?.addEventListener('click', () => {
        this.downloadFile(`tsugi-anki-${APP_VERSION}.csv`, store.exportAnkiCSV(this.state, this.dictionary), 'text/csv;charset=utf-8');
      });
      body.querySelector('#btn-self-test')?.addEventListener('click', () => {
        const log = body.querySelector('#self-test-log');
        log.hidden = false;
        log.textContent = this.runSelfTest();
      });
      body.querySelector('#btn-force-update')?.addEventListener('click', async () => {
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          }
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => r.unregister()));
          }
          location.reload();
        } catch (_) {
          location.reload();
        }
      });
    }
  }

  runSelfTest() {
    const checks = [];
    const assert = (name, ok, detail = '') => checks.push(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);

    assert('Dictionary loaded', this.dictionary.length >= 500, `${this.dictionary.length} entries`);
    assert('Structural schematics loaded', (this.notesData?.notes?.length || 0) === 20, '20 schematics');
    assert('Active 12 populated', this.state.activeIds.length === 12, `${this.state.activeIds.length} active`);
    assert('Mora parser (きゃ/っ/ー)', parseMorae('コーヒー').length === 4 && parseMorae('がっこう').length === 4);
    const eatNeg = conjugateVerb(this.dictionary.find(w => w.kana === 'たべる'), 'negative');
    const goPast = conjugateVerb(this.dictionary.find(w => w.kana === 'いく'), 'past');
    const drinkPast = conjugateVerb(this.dictionary.find(w => w.kana === 'のむ'), 'past');
    assert('Verb engine (Ichidan/Godan/Exception)', eatNeg?.jp === '食べない' && goPast?.jp === '行った' && drinkPast?.jp === '飲んだ');
    assert('Storage backend active', store.backend === 'IndexedDB' || store.backend === 'localStorage', store.backend);
    assert('Cache key SemVer synced', CACHE_NAME.includes(APP_VERSION), CACHE_NAME);

    return checks.join('\n');
  }

  downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new TsugiApp();
  app.init().catch(err => {
    const stage = document.getElementById('app-stage');
    if (stage) {
      stage.innerHTML = `<div class="stage-card"><strong>Startup Error</strong><p>${err.message}</p><p class="muted">Tip: Serve via GitHub Pages or a local web server (ES modules require HTTP/HTTPS, not file://).</p></div>`;
    }
  });
});
