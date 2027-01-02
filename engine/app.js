import { APP_VERSION, CACHE_NAME } from './version.js';
import { store, createDefaultState, parseBulkWords, resolveSemanticTags, CATEGORY_PRESETS } from './store.js';
import { audio } from './audio.js';
import {
  refillActiveBucket, switchPackScope, getEffectivePackScope, getWordMasteryPips,
  getFrequencyCoverage, getBandCoverage, getProgressDiagnostics, createWordRecord,
  recordAttempt, recordEarPractice, weakestAxis, recordLessonSolved, recordGrammarPattern,
  buildTelemetrySnapshot, recordDailySnapshot, getWeakestAxisNudge, getSmartModeRoute,
  computeSessionReceipt, updateAxis, sanitizeStateLatencies, getRustyWords,
  armWarmupIfNeeded, getWarmupRemaining, classifyError,
  getGrammarPatternHealth, getBenchGraduationBlocker, getTrainingWheelsMilestone,
  resolveClauseRegister, getRegisterContext, getWordPosLabel, getWordDistractorFamily,
  shouldShowKanji, isWordIntroduced, markWordIntroduced, getKosoadoJoinery, renderKosoadoJoineryHTML,
  MAX_WORD_RESPONSE_MS, MAX_CLAUSE_RESPONSE_MS, WARMUP_GAP_MS
} from './fsrs.js';
import { parseMorae, renderPitchHTML, wordToRomaji, buildSoundTiles, matchesMoraTile } from './kana.js';
import { conjugateVerb, validateWeaverBuild, buildWeaverPuzzle, buildClauseFromWords, parseRubyTokens, getNextWeaverHint, buildVerbShiftChoices, buildSlicerPuzzle, buildSwitchyardPuzzle, SWITCHYARD_FAMILIES, formatHelperClauseEnglish } from './grammar.js';
import { normalizeLexiconSemantics, validateLexiconSemantics, mergeLexiconPacks, getWordsForPackScope, getWordBadgeInScope, getWordAllPackBadges, getWordRankInScope } from './semantics.js';
import { renderInteractiveBricksHTML, findWordsByBrick, getBrickLabel, findHomophones, escapeHtml, linkifyJapaneseWordsHTML, findWordForToken } from './bricks.js';
import { mountSnapRun, pickSamePosDistractors, selectChargeQueue } from '../modes/snap-run.js';
import { mountClauseWeaver, describeWeaverCue, resolveWeaverCredit, buildWeaverPool, selectDiverseWeaverPuzzle } from '../modes/clause-weaver.js';
import { mountFocusPulse, selectPulseWord, pickPulseDistractors } from '../modes/focus-pulse.js';
import { mountJoineryLab } from '../modes/joinery-lab.js';

const THEMES = {
  kintsugi: {
    name: 'Kintsugi Indigo',
    dark: { bg:'#0D1119', surf:'#151B28', surf2:'#1E2638', surf3:'#283249', ink:'#F4F7FF', muted:'#9AA6C4', pri:'#F2BA4E', priInk:'#1B1303', sec:'#7FA6FF', ok:'#59D19B', err:'#FF7A85', border:'rgba(242,186,78,0.22)' },
    light: { bg:'#F6F4EE', surf:'#FFFFFF', surf2:'#EEEAE1', surf3:'#E4DDD0', ink:'#171A23', muted:'#5A6275', pri:'#B8760C', priInk:'#FFFFFF', sec:'#2F59B8', ok:'#1E8458', err:'#C83B4B', border:'rgba(184,118,12,0.24)' }
  },
  matcha: {
    name: 'Matcha Grove',
    dark: { bg:'#0E1612', surf:'#16211C', surf2:'#1F2E27', surf3:'#2A3D34', ink:'#EEF7F1', muted:'#9BB5A6', pri:'#8CD99F', priInk:'#0A2413', sec:'#E6C16C', ok:'#6EE0A8', err:'#FF8A80', border:'rgba(140,217,159,0.22)' },
    light: { bg:'#F3F7F4', surf:'#FFFFFF', surf2:'#E7EFE9', surf3:'#DAE6DD', ink:'#15221B', muted:'#506659', pri:'#2D6E46', priInk:'#FFFFFF', sec:'#9A6E14', ok:'#247A4B', err:'#C43D44', border:'rgba(45,110,70,0.22)' }
  },
  sakura: {
    name: 'Sakura Dusk',
    dark: { bg:'#161016', surf:'#211821', surf2:'#2D212D', surf3:'#3A2C3B', ink:'#FBF2FA', muted:'#BA9FB9', pri:'#F59BC0', priInk:'#2A0A19', sec:'#F3C476', ok:'#7CD8A9', err:'#FF7D8C', border:'rgba(245,155,192,0.24)' },
    light: { bg:'#FAF4F7', surf:'#FFFFFF', surf2:'#F2E7ED', surf3:'#E8D9E1', ink:'#231621', muted:'#6B5467', pri:'#AE3E71', priInk:'#FFFFFF', sec:'#9C6715', ok:'#217C52', err:'#C5394A', border:'rgba(174,62,113,0.22)' }
  },
  amber: {
    name: 'Amber Forge',
    dark: { bg:'#16120D', surf:'#211B14', surf2:'#2E251C', surf3:'#3C3125', ink:'#FDF6EC', muted:'#BBA992', pri:'#F5A64B', priInk:'#241302', sec:'#82B8FF', ok:'#6FD49E', err:'#FF7E75', border:'rgba(245,166,75,0.25)' },
    light: { bg:'#FAF5EE', surf:'#FFFFFF', surf2:'#F2E9DD', surf3:'#E7DAC9', ink:'#221A12', muted:'#6B5C4C', pri:'#B85F0A', priInk:'#FFFFFF', sec:'#2B5CB3', ok:'#1E7D52', err:'#C53B3B', border:'rgba(184,95,10,0.24)' }
  }
};

class TsugiApp {
  constructor() {
    this.baseDictionary = [];
    this.dictionary = [];
    this.notesData = null;
    this.state = createDefaultState();
    this.currentMode = 'home';
    this.activeMount = null;
    this.drawerTab = 'active';
    this.installedPacks = [];
    this.allPacksDictionary = [];
    this.drawerPackPane = null;
    this.toastTimer = null;
    this.lastNudgeClear = 0;
    this.knownGraduatedIds = new Set();
    this.knownActiveIds = new Set();
    this.sessionTracker = null;
    this.lastReceipt = null;
    this.bootProbe = null;
  }

  updateBootSplash(message, pct = 25, isOk = false, isWarn = false) {
    const statusEl = document.getElementById('boot-status');
    const barEl = document.getElementById('boot-bar-fill');
    if (statusEl && message) {
      statusEl.textContent = message;
      statusEl.classList.toggle('is-ok', Boolean(isOk));
      statusEl.classList.toggle('is-warn', Boolean(isWarn));
    }
    if (barEl && typeof pct === 'number') {
      barEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      barEl.classList.toggle('is-warn', Boolean(isWarn));
    }
  }

  dismissBootSplash(minRemainingMs = 0) {
    if (this._splashState) {
      this._splashState.skipped = true;
      if (this._splashState.rafId) {
        cancelAnimationFrame(this._splashState.rafId);
        this._splashState.rafId = null;
      }
      if (typeof this._splashState.resolve === 'function') {
        this._splashState.resolve();
        this._splashState.resolve = null;
      }
    }
    const splash = document.getElementById('boot-splash');
    if (!splash) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const waitMs = reduced ? 0 : Math.max(0, minRemainingMs);
    setTimeout(() => {
      splash.classList.add('is-done');
      setTimeout(() => splash.remove(), reduced ? 20 : 300);
    }, waitMs);
  }

  /**
   * Ceremonial 60fps continuous pouring kyusu controller (v0.5.9).
   * Runs a single smooth requestAnimationFrame timeline (~1.55s) concurrently
   * with real dictionary/IndexedDB initialization so there is zero choppiness
   * between boot checks, while honoring tap-to-skip and prefers-reduced-motion.
   */
  startCeremonialSplash() {
    const splash = document.getElementById('boot-splash');
    const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const state = {
      startedAt: performance.now(),
      durationMs: 1550,
      ready: false,
      probe: null,
      skipped: !splash || reduced,
      rafId: null,
      resolve: null,
      lastStageIdx: -1
    };
    this._splashState = state;
    if (state.skipped) return Promise.resolve();

    const kyusuEl = document.getElementById('boot-kyusu');
    const barEl = document.getElementById('boot-bar-fill');
    const statusEl = document.getElementById('boot-status');
    const streamPath = document.getElementById('boot-stream-path');
    const streamGlow = document.getElementById('boot-stream-glow');
    const streamSpec = document.getElementById('boot-stream-spec');
    const impactGlow = document.getElementById('boot-impact-glow');
    const drop1 = document.getElementById('boot-drop-1');
    const drop2 = document.getElementById('boot-drop-2');
    const pips = Array.from(document.querySelectorAll('#boot-pips .boot-pip'));

    // Exact spout tip offset relative to 168x168 mark-transparent.png center (cx=130, cy=84)
    const CX = 130;
    const CY = 84;
    const SPOUT_DX = (0.070 - 0.5) * 168;
    const SPOUT_DY = (0.377 - 0.5) * 168;
    const VESSEL_Y = 186;

    const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
    const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const clamp01 = (x) => Math.max(0, Math.min(1, x));

    const stageLabels = [
      '1/4 · Dictionaries loaded',
      '2/4 · Schematics verified',
      '3/4 · Active 12 bench ready',
      '4/4 · Storage & FSRS ready'
    ];

    const onSkip = () => {
      state.skipped = true;
      if (state.ready) this.dismissBootSplash(0);
    };
    splash.addEventListener('click', onSkip, { once: true });

    return new Promise((resolve) => {
      state.resolve = resolve;

      const tick = (now) => {
        if (state.skipped) {
          state.rafId = null;
          if (state.resolve) { state.resolve(); state.resolve = null; }
          return;
        }

        const rawT = (now - state.startedAt) / state.durationMs;
        // If real async init is still running on a slow network, gently hold at 86% until ready
        const t = state.ready ? clamp01(rawT) : Math.min(0.86, Math.max(0, rawT));

        // 1. Continuous kyusu tilt: 0..0.18 tilt-in -> 0.18..0.82 steady pour -> 0.82..1.0 level back
        let tiltFrac = 0;
        if (t < 0.18) {
          tiltFrac = easeOutCubic(t / 0.18);
        } else if (t < 0.82) {
          tiltFrac = 1 + Math.sin(((t - 0.18) / 0.64) * Math.PI) * 0.06;
        } else {
          tiltFrac = 1 - easeInOutCubic((t - 0.82) / 0.18);
        }
        const rotDeg = -22 * tiltFrac;
        const bobY = 3.5 * tiltFrac;
        if (kyusuEl) {
          kyusuEl.style.transform = `translate3d(${(-2 * tiltFrac).toFixed(2)}px, ${bobY.toFixed(2)}px, 0) rotate(${rotDeg.toFixed(2)}deg)`;
        }

        // 2. Continuous liquid fill (0.12 -> 0.86 maps smoothly 0% -> 100%)
        const fillProgress = easeInOutCubic(clamp01((t - 0.12) / 0.74));
        const fillPct = fillProgress * 100;
        if (barEl) {
          barEl.style.width = `${fillPct.toFixed(2)}%`;
        }

        // 3. Pixel-locked pouring stream from live rotated spout tip down into vessel pool
        const pourEnv = t < 0.10 ? 0
          : t < 0.18 ? easeOutCubic((t - 0.10) / 0.08)
          : t < 0.80 ? 1
          : t < 0.89 ? 1 - easeInOutCubic((t - 0.80) / 0.09)
          : 0;

        if (streamPath && streamGlow && streamSpec) {
          if (pourEnv > 0.01) {
            const rad = (rotDeg * Math.PI) / 180;
            const sx = CX - 2 * tiltFrac + SPOUT_DX * Math.cos(rad) - SPOUT_DY * Math.sin(rad);
            const sy = CY + bobY + SPOUT_DX * Math.sin(rad) + SPOUT_DY * Math.cos(rad);
            const sway = Math.sin(now * 0.016) * 0.9;
            const landX = 46 + sway * 0.4;
            const streamLen = t < 0.18 ? easeOutCubic((t - 0.10) / 0.08) : 1;
            const endY = sy + (VESSEL_Y - sy) * streamLen;
            const endX = sx + (landX - sx) * streamLen;
            const c1x = sx - 6;
            const c1y = sy + (endY - sy) * 0.34;
            const c2x = endX + 1.5 + sway;
            const c2y = sy + (endY - sy) * 0.72;
            const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`;
            const w = (2.1 + 1.3 * pourEnv).toFixed(2);
            streamPath.setAttribute('d', d);
            streamPath.setAttribute('stroke-width', w);
            streamPath.setAttribute('opacity', String(pourEnv.toFixed(2)));
            streamGlow.setAttribute('d', d);
            streamGlow.setAttribute('opacity', String((pourEnv * 0.75).toFixed(2)));
            streamSpec.setAttribute('d', d);
            streamSpec.setAttribute('opacity', String((pourEnv * 0.65).toFixed(2)));

            const hitEnv = streamLen >= 0.96 ? pourEnv : 0;
            if (impactGlow) {
              const pulse = 1 + Math.sin(now * 0.024) * 0.16;
              impactGlow.setAttribute('cx', landX.toFixed(1));
              impactGlow.setAttribute('rx', (13 * pulse).toFixed(1));
              impactGlow.setAttribute('opacity', String((hitEnv * 0.85).toFixed(2)));
            }
            if (drop1 && drop2) {
              const p1 = (now * 0.0045) % 1;
              const p2 = ((now * 0.0045) + 0.5) % 1;
              const arc = (p, dir) => ({
                x: landX + dir * (4 + p * 11),
                y: VESSEL_Y - 2 - Math.sin(p * Math.PI) * 10,
                o: hitEnv * Math.sin(p * Math.PI) * 0.85
              });
              const d1 = arc(p1, 1);
              const d2 = arc(p2, -1);
              drop1.setAttribute('cx', d1.x.toFixed(1));
              drop1.setAttribute('cy', d1.y.toFixed(1));
              drop1.setAttribute('opacity', d1.o.toFixed(2));
              drop2.setAttribute('cx', d2.x.toFixed(1));
              drop2.setAttribute('cy', d2.y.toFixed(1));
              drop2.setAttribute('opacity', d2.o.toFixed(2));
            }
          } else {
            streamPath.setAttribute('opacity', '0');
            streamGlow.setAttribute('opacity', '0');
            streamSpec.setAttribute('opacity', '0');
            if (impactGlow) impactGlow.setAttribute('opacity', '0');
            if (drop1) drop1.setAttribute('opacity', '0');
            if (drop2) drop2.setAttribute('opacity', '0');
          }
        }

        // 4. Smoothly illuminate the 4 real boot-check pips along the continuous pour
        const stageIdx = fillProgress >= 0.99 ? 4
          : fillProgress >= 0.72 ? 3
          : fillProgress >= 0.46 ? 2
          : fillProgress >= 0.20 ? 1
          : 0;

        if (stageIdx !== state.lastStageIdx) {
          state.lastStageIdx = stageIdx;
          const checks = state.probe?.checks || [];
          pips.forEach((pip, i) => {
            const done = i < stageIdx;
            const active = i === stageIdx && stageIdx < 4;
            const failed = done && checks[i] && checks[i].ok === false;
            pip.classList.toggle('is-active', active);
            pip.classList.toggle('is-ok', done && !failed);
            pip.classList.toggle('is-warn', failed);
          });
          if (statusEl) {
            if (stageIdx >= 4 && state.ready) {
              const ok = state.probe ? state.probe.ok : true;
              const txt = ok
                ? `Engine OK · v${APP_VERSION}`
                : `Boot check ${state.probe.passed}/${state.probe.total}`;
              statusEl.textContent = txt;
              statusEl.classList.toggle('is-ok', ok);
              statusEl.classList.toggle('is-warn', !ok);
              if (barEl) barEl.classList.toggle('is-warn', !ok);
            } else {
              statusEl.textContent = stageLabels[Math.min(3, stageIdx)];
              statusEl.classList.remove('is-ok', 'is-warn');
            }
          }
        }

        if (state.ready && rawT >= 1) {
          state.rafId = null;
          if (state.resolve) { state.resolve(); state.resolve = null; }
          return;
        }
        state.rafId = requestAnimationFrame(tick);
      };

      state.rafId = requestAnimationFrame(tick);
    });
  }

  /**
   * Sub-millisecond live startup probe: checks 4 critical runtime invariants
   * on boot without executing the full 68-point simulation suite.
   */
  runBootProbe(startedAt = performance.now()) {
    const checks = [
      { name: 'Dictionaries', ok: (this.dictionary?.length || 0) >= 500 },
      { name: 'Schematics', ok: (this.notesData?.notes?.length || 0) >= 20 },
      { name: 'Active 12', ok: (this.state?.activeIds?.length || 0) >= 1 },
      { name: 'Storage', ok: store.backend === 'IndexedDB' || store.backend === 'localStorage' }
    ];
    const passed = checks.filter(c => c.ok).length;
    const ms = Math.max(1, Math.round(performance.now() - startedAt));
    return {
      ok: passed === checks.length,
      passed,
      total: checks.length,
      ms,
      checks
    };
  }

  async init() {
    const bootStartedAt = performance.now();
    const splashPromise = this.startCeremonialSplash();

    if (location.search.includes('u=')) {
      try { history.replaceState(null, '', location.pathname); } catch (_) {}
    }
    this.bindShellEvents();
    this.registerSW();

    const [packsResp, notesResp] = await Promise.all([
      fetch('./data/packs.json').catch(() => null),
      fetch('./data/structural-notes.json')
    ]);
    if (!notesResp.ok) {
      throw new Error('Could not load structural notes module.');
    }
    this.notesData = await notesResp.json();
    this.loadedPacks = [];

    if (packsResp && packsResp.ok) {
      const manifest = await packsResp.json();
      const availablePacks = (manifest.packs || []).filter(p => p && p.enabled !== false && p.path);
      const fetched = await Promise.all(availablePacks.map(async (p) => {
        try {
          const r = await fetch(p.path);
          if (!r.ok) return null;
          const json = await r.json();
          return { ...p, words: Array.isArray(json) ? json : (json.words || []) };
        } catch {
          return null;
        }
      }));
      this.installedPacks = fetched.filter(Boolean);
    }
    if (!this.installedPacks.length) {
      const freqResp = await fetch('./data/freq-500.json');
      if (!freqResp.ok) throw new Error('Could not load static lexicon module.');
      const freqJson = await freqResp.json();
      this.installedPacks = [{
        id: 'freq-1', name: 'Frequency List 1', shortName: 'Freq 1', subtitle: '#1–500 Core Everyday Japanese',
        prefix: '#', defaultEnabled: true, bandOffset: 0, tags: ['core'], words: freqJson.words || []
      }];
    }
    this.loadedPacks = this.installedPacks;

    this.state = await store.init();
    this.rebuildDictionary();

    refillActiveBucket(this.state, this.dictionary);
    const armedWarmup = armWarmupIfNeeded(this.state);
    this.applyTheme();
    audio.sfxEnabled = !!this.state.settings.sfxEnabled;
    audio.hapticsEnabled = this.state.settings.hapticsEnabled !== false;
    audio.rate = this.state.settings.speechRate || 1.0;

    document.getElementById('version-badge').textContent = `v${APP_VERSION}`;
    this.syncBenchTrackers();
    await this.saveState();
    this.setMode('home');

    this.bootProbe = this.runBootProbe(bootStartedAt);
    if (this._splashState) {
      this._splashState.probe = this.bootProbe;
      this._splashState.ready = true;
    }

    await splashPromise;
    this.updateBootSplash(
      this.bootProbe.ok ? `Engine OK · v${APP_VERSION}` : `Boot check ${this.bootProbe.passed}/${this.bootProbe.total}`,
      100,
      this.bootProbe.ok,
      !this.bootProbe.ok
    );
    this.dismissBootSplash(this._splashState?.skipped ? 0 : 180);

    if (armedWarmup > 0) {
      setTimeout(() => {
        this.toast(`Welcome back — ${armedWarmup}-rep Warm-Up buffer active (softer misses).`, 3600);
      }, 420);
    }
  }

  getActivePackIds() {
    const installedIds = new Set((this.installedPacks || []).map(p => p.id));
    const raw = Array.isArray(this.state?.settings?.activePacks) ? this.state.settings.activePacks : ['freq-1'];
    const valid = raw.filter(id => installedIds.has(id));
    if (valid.length) return valid;
    const defaults = (this.installedPacks || []).filter(p => p.defaultEnabled !== false).map(p => p.id);
    return defaults.length ? defaults : (this.installedPacks[0] ? [this.installedPacks[0].id] : ['freq-1']);
  }

  rebuildDictionary() {
    const activeIds = this.getActivePackIds();
    if (this.state?.settings) {
      this.state.settings.activePacks = activeIds;
      if (this.state.settings.activePackScope !== 'all' && !activeIds.includes(this.state.settings.activePackScope)) {
        this.state.settings.activePackScope = activeIds.length === 1 ? activeIds[0] : 'all';
      }
    }
    // Always merge ALL installed packs in canonical order first so canonical IDs stay 100% stable
    // regardless of which subset of packs is currently toggled ON!
    const allMerged = mergeLexiconPacks(this.installedPacks || [], this.state?.customWords || []);
    this.allPacksDictionary = allMerged.words;
    this.packMetaMap = allMerged.packMetaMap || {};
    this.linkedOverlapsCount = allMerged.linkedOverlaps || 0;
    this.dictionary = getWordsForPackScope(this.allPacksDictionary, activeIds, 'all');
  }

  renderPackPaneBarHTML(currentPane, { idPrefix = 'pack-pane', includeAll = true } = {}) {
    const activeIds = this.getActivePackIds();
    if (activeIds.length <= 1) return '';
    const pills = [];
    if (includeAll) {
      pills.push({ id: 'all', label: `All (${this.dictionary.length})` });
    }
    for (const pid of activeIds) {
      const meta = (this.installedPacks || []).find(p => p.id === pid);
      pills.push({ id: pid, label: meta?.shortName || pid });
    }
    return `
      <div class="pack-pane-bar" id="${idPrefix}-bar" role="tablist" aria-label="Dictionary pack pane">
        ${pills.map(p => `
          <button type="button" role="tab" aria-selected="${currentPane === p.id ? 'true' : 'false'}" class="pack-pane-pill ${currentPane === p.id ? 'is-active' : ''}" data-pack-pane="${p.id}">
            ${escapeHtml(p.label)}
          </button>
        `).join('')}
      </div>
    `;
  }

  registerSW() {
    if (!('serviceWorker' in navigator)) return;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      this.showUpdateBanner();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.update().catch(() => {});
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            this.showUpdateBanner();
          }
        });
      });
    }).catch(() => {});
  }

  showUpdateBanner() {
    if (document.getElementById('tsugi-update-banner')) return;
    const bar = document.createElement('div');
    bar.id = 'tsugi-update-banner';
    bar.className = 'update-banner fade-in';
    bar.innerHTML = `
      <span>New Tsugi version ready</span>
      <button type="button" class="btn-primary compact" id="btn-reload-sw">Reload</button>
    `;
    document.body.appendChild(bar);
    bar.querySelector('#btn-reload-sw')?.addEventListener('click', () => location.reload());
  }

  syncCurrentPackBench() {
    if (!this.state.packBenches || typeof this.state.packBenches !== 'object') {
      this.state.packBenches = {};
    }
    const scope = getEffectivePackScope(this.state);
    this.state.packBenches[scope] = [...(this.state.activeIds || [])];
  }

  async repracticeWord(wordId) {
    const rec = this.state.progress[wordId] || createWordRecord(wordId);
    rec.graduated = false;
    rec.axes.sound.s = Math.min(rec.axes.sound.s, 0.85);
    rec.axes.meaning.s = Math.min(rec.axes.meaning.s, 0.85);
    this.state.progress[wordId] = rec;
    if (!this.state.activeIds.includes(wordId)) {
      if (this.state.activeIds.length >= 12) this.state.activeIds.pop();
      this.state.activeIds.unshift(wordId);
    }
    this.syncCurrentPackBench();
    await this.saveState();
    const w = this.dictionary.find(d => d.id === wordId);
    this.toast(`Returned ${w?.kanji || 'word'} to Active 12 for fresh practice.`);
  }

  applyTheme() {
    const tKey = THEMES[this.state.settings.theme] ? this.state.settings.theme : 'kintsugi';
    const mode = this.state.settings.colorMode === 'light' ? 'light' : 'dark';
    const pal = THEMES[tKey][mode];
    const root = document.documentElement;
    Object.entries(pal).forEach(([k, v]) => root.style.setProperty(`--${k}`, v));
    root.dataset.colorMode = mode;
    const validStyles = ['editorial', 'braun', 'transit', 'classic'];
    root.dataset.uiStyle = validStyles.includes(this.state.settings.uiStyle) ? this.state.settings.uiStyle : 'editorial';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', pal.bg);
  }

  syncBenchTrackers() {
    const gradIds = Object.entries(this.state.progress || {})
      .filter(([, rec]) => rec?.graduated)
      .map(([id]) => id);
    this.knownGraduatedIds = new Set(gradIds);
    this.knownActiveIds = new Set(this.state.activeIds || []);
  }

  detectLiveGraduations() {
    if (!this.dictionary?.length) return;
    const currentGradIds = new Set(
      Object.entries(this.state.progress || {})
        .filter(([, rec]) => rec?.graduated)
        .map(([id]) => id)
    );
    const currentActiveIds = new Set(this.state.activeIds || []);

    const newlyGraduated = [];
    for (const id of currentGradIds) {
      if (!this.knownGraduatedIds.has(id)) {
        const w = this.dictionary.find(item => item.id === id);
        if (w) newlyGraduated.push(w);
      }
    }

    const newlyActive = [];
    for (const id of currentActiveIds) {
      if (!this.knownActiveIds.has(id)) {
        const w = this.dictionary.find(item => item.id === id);
        if (w) newlyActive.push(w);
      }
    }

    this.knownGraduatedIds = currentGradIds;
    this.knownActiveIds = currentActiveIds;

    if (!newlyGraduated.length) return;

    const curScope = getEffectivePackScope(this.state);
    if (this.sessionTracker) {
      for (const gw of newlyGraduated) {
        if (!this.sessionTracker.graduatedWords.some(item => item.id === gw.id)) {
          this.sessionTracker.graduatedWords.push({
            id: gw.id,
            kanji: gw.kanji,
            rank: gw.rank,
            badge: getWordBadgeInScope(gw, curScope)
          });
        }
      }
    }

    const incoming = newlyActive[0];
    const incomingText = incoming ? ` → ${getWordBadgeInScope(incoming, curScope)} ${incoming.kanji} joined Active 12` : '';
    const msg = newlyGraduated.length === 1
      ? `Mastered: ${newlyGraduated[0].kanji} (${getWordBadgeInScope(newlyGraduated[0], curScope)})${incomingText}`
      : `Mastered ${newlyGraduated.length} words (${newlyGraduated.slice(0, 2).map(w => w.kanji).join(' · ')})${incomingText}`;
    this.toast(msg, 4400);
  }

  async saveState() {
    this.detectLiveGraduations();
    if (this.dictionary?.length) {
      recordDailySnapshot(this.state, this.dictionary, APP_VERSION);
    }
    await store.save(this.state);
  }

  getApiKey() {
    return store.getLocalApiKey();
  }

  maybeBackupNudge() {
    const clears = this.state.totalCleared || 0;
    const weekMs = 7 * 86400000;
    const stale = !this.state.lastBackupAt || (Date.now() - this.state.lastBackupAt > weekMs);
    if (stale && clears >= 25 && clears - this.lastNudgeClear >= 25) {
      this.lastNudgeClear = clears;
      setTimeout(() => {
        this.toast('Tip: Copy a Sync Code or Export Backup in Settings to protect your progress.');
      }, 900);
    }
  }

  isOverlayOpen() {
    return Boolean(
      document.getElementById('drawer-modal')?.classList.contains('is-open') ||
      document.getElementById('schematic-sheet')?.classList.contains('is-open') ||
      document.getElementById('brick-sheet')?.classList.contains('is-open')
    );
  }

  toast(msg, durationMs = 3100) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('is-visible'), durationMs);
  }

  bindShellEvents() {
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

    document.getElementById('brick-backdrop')?.addEventListener('click', () => this.closeBrickSheet());
    document.getElementById('btn-close-brick')?.addEventListener('click', () => this.closeBrickSheet());

    document.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-inspect-word]');
      if (!btn) return;
      const wid = btn.dataset.inspectWord;
      const word = (this.allPacksDictionary || this.dictionary).find(d => d.id === wid);
      if (!word) return;
      e.stopPropagation();
      audio.chime('tap');
      this.openWordInspectSheet(word);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('brick-sheet')?.classList.contains('is-open')) {
          this.closeBrickSheet();
        } else if (document.getElementById('schematic-sheet')?.classList.contains('is-open')) {
          this.closeSchematic();
        } else if (document.getElementById('drawer-modal')?.classList.contains('is-open')) {
          this.closeDrawer();
        }
      }
    });
  }

  setMode(mode) {
    const prevMode = this.currentMode;
    if (this.activeMount && typeof this.activeMount.destroy === 'function') {
      this.activeMount.destroy();
      this.activeMount = null;
    }

    if (mode === 'home' && prevMode !== 'home' && this.sessionTracker && this.dictionary?.length) {
      const endSnap = buildTelemetrySnapshot(this.state, this.dictionary, APP_VERSION);
      const durationSec = Math.max(1, Math.round((Date.now() - this.sessionTracker.startedAt) / 1000));
      const rcpt = computeSessionReceipt(this.sessionTracker.startSnap, endSnap, {
        modes: [...this.sessionTracker.modes],
        graduatedWords: this.sessionTracker.graduatedWords,
        durationSec
      });
      if (rcpt) this.lastReceipt = rcpt;
      this.sessionTracker = null;
    } else if (mode !== 'home' && this.dictionary?.length) {
      if (!this.sessionTracker) {
        this.sessionTracker = {
          startSnap: buildTelemetrySnapshot(this.state, this.dictionary, APP_VERSION),
          modes: new Set([mode]),
          startedAt: Date.now(),
          graduatedWords: []
        };
      } else {
        this.sessionTracker.modes.add(mode);
      }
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
      glueDictionary: this.allPacksDictionary?.length ? this.allPacksDictionary : this.dictionary,
      formatWordBadge: (w) => getWordBadgeInScope(w, getEffectivePackScope(this.state)),
      notesData: this.notesData,
      saveState: () => this.saveState(),
      toast: (m) => this.toast(m),
      getApiKey: () => this.getApiKey(),
      openSchematic: (lessonNum) => this.openSchematic(lessonNum),
      openBrickSheet: (brickChar) => this.openBrickSheet(brickChar),
      openWordInspect: (wordOrId, opts = null) => {
        const catalog = this.allPacksDictionary?.length ? this.allPacksDictionary : this.dictionary;
        const w = typeof wordOrId === 'string' ? catalog.find(d => d.id === wordOrId) : wordOrId;
        if (w) this.openWordInspectSheet(w, null, opts);
      },
      isOverlayOpen: () => this.isOverlayOpen(),
      maybeBackupNudge: () => this.maybeBackupNudge()
    };

    if (mode === 'home') {
      this.renderHome(stage);
    } else {
      const curScope = getEffectivePackScope(this.state);
      const paneBarHTML = this.renderPackPaneBarHTML(curScope, { idPrefix: 'mode-pack' });
      let mountTarget = stage;
      if (paneBarHTML) {
        stage.innerHTML = `${paneBarHTML}<div id="mode-mount-host"></div>`;
        mountTarget = stage.querySelector('#mode-mount-host');
        stage.querySelectorAll('#mode-pack-bar [data-pack-pane]').forEach(btn => {
          btn.addEventListener('click', async () => {
            const nextScope = btn.dataset.packPane || 'all';
            if (nextScope === getEffectivePackScope(this.state)) return;
            audio.chime('tap');
            switchPackScope(this.state, this.dictionary, nextScope);
            await this.saveState();
            this.setMode(mode);
          });
        });
      }
      if (mode === 'snap') {
        this.activeMount = mountSnapRun(mountTarget, ctx);
      } else if (mode === 'weaver') {
        this.activeMount = mountClauseWeaver(mountTarget, ctx);
      } else if (mode === 'pulse') {
        this.activeMount = mountFocusPulse(mountTarget, ctx);
      } else if (mode === 'lab') {
        this.activeMount = mountJoineryLab(mountTarget, ctx);
      }
    }
  }

  renderHome(stage) {
    const curScope = getEffectivePackScope(this.state);
    const activePackIds = this.getActivePackIds();
    const curPackMeta = (this.installedPacks || []).find(p => p.id === curScope);
    const cov = getFrequencyCoverage(this.state, this.dictionary, curScope);
    const bands = getBandCoverage(this.state, this.dictionary, curScope, this.installedPacks);
    const smartRoute = getSmartModeRoute(this.state, this.dictionary);
    const warmupLeft = getWarmupRemaining(this.state);
    const activeWords = this.state.activeIds
      .map(id => this.dictionary.find(w => w.id === id))
      .filter(Boolean);
    const homePaneBar = this.renderPackPaneBarHTML(curScope, { idPrefix: 'home-pack' });
    const heroKicker = curScope === 'all' && activePackIds.length > 1
      ? `Active 12 · ${activePackIds.length} Dictionaries (${cov.total} unique)`
      : `Active 12 · ${curPackMeta?.name || 'Frequency Ladder'}`;

    const modeNames = { snap: 'Snap', weaver: 'Weaver', pulse: 'Pulse', lab: 'Lab' };
    const rcpt = this.lastReceipt;
    const receiptHTML = rcpt ? `
      <section class="receipt-card fade-in" id="session-receipt">
        <div class="receipt-head">
          <div>
            <div class="receipt-kicker">Session Receipt · ${rcpt.modes.map(m => modeNames[m] || m).join(' + ')}</div>
            <div class="receipt-metrics">
              <strong>${rcpt.attemptsDelta} reps</strong>
              <span>·</span>
              <span class="${rcpt.burstAccuracy >= 85 ? 'is-ok' : ''}">${rcpt.burstAccuracy}% acc</span>
              ${rcpt.clausesDelta > 0 ? `<span>·</span><span>+${rcpt.clausesDelta} clause${rcpt.clausesDelta === 1 ? '' : 's'}</span>` : ''}
              ${rcpt.gradDelta > 0 ? `<span>·</span><span class="is-ok">+${rcpt.gradDelta} mastered</span>` : ''}
            </div>
          </div>
          <button type="button" class="receipt-close" id="btn-dismiss-receipt" aria-label="Dismiss session receipt">
            <span class="material-symbols-rounded">close</span>
          </button>
        </div>
        ${rcpt.axesMoved.length ? `
          <div class="receipt-chips">
            ${rcpt.axesMoved.map(ax => {
              const hideRotDrop = rcpt.gradDelta > 0 && ax.stabDelta < 0;
              const sTxt = (!hideRotDrop && ax.stabDelta !== 0) ? ` (${ax.stabDelta > 0 ? '+' : ''}${ax.stabDelta}%)` : '';
              return `<span class="receipt-chip">${ax.label} +${ax.attempts}${sTxt}</span>`;
            }).join('')}
            ${rcpt.gradDelta > 0 ? `<span class="receipt-chip is-rotated">bench rotated</span>` : ''}
          </div>
        ` : ''}
        ${rcpt.graduatedWords.length ? `
          <div class="receipt-grads">
            Mastered: ${rcpt.graduatedWords.map(w => `<strong class="jp-font">${escapeHtml(w.kanji)}</strong> (${escapeHtml(w.badge || `#${w.rank}`)})`).join(' · ')}
          </div>
        ` : ''}
        <div class="receipt-foot">
          <span class="muted">${rcpt.durationSec >= 60 ? `${Math.round(rcpt.durationSec / 60)}m burst` : `${rcpt.durationSec}s burst`}${rcpt.spreadDelta !== 0 ? ` · Spread ${rcpt.spreadDelta > 0 ? '+' : ''}${rcpt.spreadDelta}` : ''}</span>
          <button type="button" class="receipt-link" id="btn-receipt-stats">Open Stats →</button>
        </div>
      </section>
    ` : '';

    const isPrimaryRoute = (modeKey) => smartRoute.reason !== 'balanced' && smartRoute.mode === modeKey;
    const nudgePillFor = (modeKey) => {
      if (smartRoute.reason === 'balanced') return '';
      if (smartRoute.mode === modeKey && smartRoute.pill) {
        return `<span class="nudge-pill">${escapeHtml(smartRoute.pill)}</span>`;
      }
      if (smartRoute.secondaryMode === modeKey && smartRoute.secondaryLabel) {
        return `<span class="nudge-pill is-sub">${escapeHtml(smartRoute.secondaryLabel)}</span>`;
      }
      return '';
    };

    const totalRepsSoFar = Object.values(this.state.progress || {}).reduce((sum, rec) =>
      sum + ['sound', 'meaning', 'kanji', 'grammar'].reduce((s2, ax) => s2 + (rec?.axes?.[ax]?.reps || 0), 0), 0);
    const showIntroCard = !this.state.settings.introDismissed && totalRepsSoFar < 15;
    const introHTML = showIntroCard ? `
      <section class="intro-card fade-in" id="first-run-intro">
        <div class="intro-head">
          <span class="intro-kicker">How Tsugi Works</span>
          <button type="button" class="receipt-close" id="btn-dismiss-intro" aria-label="Dismiss guide">
            <span class="material-symbols-rounded">close</span>
          </button>
        </div>
        <ul class="intro-list">
          <li><strong>Active 12 Bench:</strong> Focus on 12 everyday words at a time — no giant review backlog.</li>
          <li><strong>3 Pips = Mastered:</strong> Stabilize sound, meaning &amp; kanji to graduate a word and unlock the next rank.</li>
          <li><strong>4 Modes, 1 Pool:</strong> Switch sideways between <em>Snap</em>, <em>Weaver</em>, <em>Pulse</em>, and <em>Lab</em> anytime.</li>
        </ul>
      </section>
    ` : '';

    const milestone = !showIntroCard ? getTrainingWheelsMilestone(this.state, this.dictionary) : null;
    const milestoneHTML = milestone ? `
      <section class="milestone-card fade-in" id="training-wheels-card" data-milestone="${escapeHtml(milestone.id)}">
        <div class="milestone-head">
          <div>
            <div class="milestone-kicker">${escapeHtml(milestone.kicker)}</div>
            <h2 class="milestone-title">${escapeHtml(milestone.title)}</h2>
          </div>
          <button type="button" class="receipt-close" id="btn-dismiss-milestone" aria-label="Dismiss milestone reminder">
            <span class="material-symbols-rounded">close</span>
          </button>
        </div>
        <p class="milestone-body">${escapeHtml(milestone.body)}</p>
        <div class="milestone-actions">
          <button type="button" class="btn-primary compact" id="btn-apply-milestone">
            <span class="material-symbols-rounded">${escapeHtml(milestone.icon)}</span>
            <span>${escapeHtml(milestone.ctaLabel)}</span>
          </button>
          <button type="button" class="chip-toggle compact-chip" id="btn-later-milestone">Not yet</button>
        </div>
      </section>
    ` : '';

    stage.innerHTML = `
      ${homePaneBar}
      ${introHTML}
      ${milestoneHTML}
      ${receiptHTML}
      <section class="hero-card fade-in">
        <div class="hero-top">
          <div>
            <div class="hero-kicker">${escapeHtml(heroKicker)}${warmupLeft > 0 ? ` · <span class="warmup-pill">Warm-Up ${warmupLeft}</span>` : ''}</div>
            <h1 class="hero-title">Join kanji, reading &amp; structure in 90s bursts.</h1>
          </div>
          <div class="coverage-ring" title="Mastered frequency coverage">
            <strong>${cov.graduated}</strong>
            <span>/ ${cov.total}</span>
          </div>
        </div>

        <div class="band-bar" style="grid-template-columns:repeat(${Math.max(1, bands.length)}, minmax(0, 1fr));" aria-label="Coverage progress">
          ${bands.map(b => `
            <div class="band-seg is-b${b.band}" title="${escapeHtml(b.packId ? b.label : `Band ${b.rawBand || b.band}`)} (${escapeHtml(b.range)}): ${b.graduated}/${b.total} mastered (${b.pct}%)">
              <div class="band-track">
                <div class="band-fill" style="width:${b.graduated === 0 ? 0 : Math.max(6, b.pct)}%"></div>
              </div>
              <span class="band-lbl">${b.label}${b.graduated > 0 ? ` · ${b.pct}%` : ''}</span>
            </div>
          `).join('')}
        </div>

        <div class="stat-strip">
          <div class="stat-cell" title="Highest rank reached in your rotation (not a mastery score)">
            <strong>${escapeHtml(cov.maxRankLabel || `#${cov.maxRank}`)}</strong>
            <span>Max Rank</span>
          </div>
          <div class="stat-cell">
            <strong>${this.state.clausesBuilt}</strong>
            <span>Clauses Joined</span>
          </div>
          <div class="stat-cell">
            <strong>${this.state.totalCleared}</strong>
            <span>Words Cleared</span>
          </div>
        </div>

        <button class="btn-primary full-width hero-cta" id="home-launch-snap">
          <span class="material-symbols-rounded">${escapeHtml(smartRoute.icon)}</span>
          <span>${escapeHtml(smartRoute.label)}</span>
        </button>
      </section>

      <section class="mode-cards">
        <button class="mode-card ${isPrimaryRoute('snap') ? 'is-nudged' : ''}" data-go="snap">
          <div class="mode-icon"><span class="material-symbols-rounded">linear_scale</span></div>
          <div class="mode-copy">
            <div class="mode-title-row"><strong>Snap &amp; Run</strong>${nudgePillFor('snap')}</div>
            <span>Charge &amp; Output → Couple clause → Read Casual / Everyday</span>
          </div>
          <span class="material-symbols-rounded mode-arrow">chevron_right</span>
        </button>

        <button class="mode-card ${isPrimaryRoute('weaver') ? 'is-nudged' : ''}" data-go="weaver">
          <div class="mode-icon"><span class="material-symbols-rounded">dashboard_customize</span></div>
          <div class="mode-copy">
            <div class="mode-title-row"><strong>Clause Weaver</strong>${nudgePillFor('weaver')}</div>
            <span>Flexible Japanese word-order &amp; は/が board builder</span>
          </div>
          <span class="material-symbols-rounded mode-arrow">chevron_right</span>
        </button>

        <button class="mode-card ${isPrimaryRoute('pulse') ? 'is-nudged' : ''}" data-go="pulse">
          <div class="mode-icon"><span class="material-symbols-rounded">radar</span></div>
          <div class="mode-copy">
            <div class="mode-title-row"><strong>Focus Pulse</strong>${nudgePillFor('pulse')}</div>
            <span>Bench · Sweep · Rusty triage · Text or blind Ear mode</span>
          </div>
          <span class="material-symbols-rounded mode-arrow">chevron_right</span>
        </button>

        <button class="mode-card ${isPrimaryRoute('lab') ? 'is-nudged' : ''}" data-go="lab">
          <div class="mode-icon"><span class="material-symbols-rounded">science</span></div>
          <div class="mode-copy">
            <div class="mode-title-row"><strong>Joinery Lab</strong>${nudgePillFor('lab')}</div>
            <span>Engine Shift · Slicer · Switchyard · Blind Clause Listen</span>
          </div>
          <span class="material-symbols-rounded mode-arrow">chevron_right</span>
        </button>
      </section>

      <section class="panel-card">
        <div class="panel-head">
          <div>
            <h2>Active 12 Bench</h2>
            <span class="panel-sub">Tap any word to hear &amp; inspect bricks</span>
          </div>
          <button class="chip-toggle" id="home-manage-deck">Dictionary (${this.dictionary.length})</button>
        </div>
        <div class="active-bench">
          ${activeWords.map(w => {
            const pips = getWordMasteryPips(this.state.progress[w.id], w, this.state.settings.scriptMode);
            return `
              <button class="bench-chip" data-wid="${w.id}" title="Inspect ${w.kanji}">
                <span class="bench-rank">${escapeHtml(getWordBadgeInScope(w, curScope))}</span>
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

    stage.querySelector('#btn-dismiss-intro')?.addEventListener('click', () => {
      this.state.settings.introDismissed = true;
      this.saveState();
      stage.querySelector('#first-run-intro')?.remove();
    });
    const dismissMilestone = () => {
      if (!milestone) return;
      if (milestone.id === 'drop_romaji') this.state.settings.romajiNudgeDismissed = true;
      if (milestone.id === 'expand_register' || milestone.id === 'unlock_polite') this.state.settings.politeNudgeDismissed = true;
      this.saveState();
      this.renderHome(stage);
    };
    stage.querySelector('#btn-dismiss-milestone')?.addEventListener('click', dismissMilestone);
    stage.querySelector('#btn-later-milestone')?.addEventListener('click', dismissMilestone);
    stage.querySelector('#btn-apply-milestone')?.addEventListener('click', () => {
      if (!milestone) return;
      audio.chime('good');
      if (milestone.id === 'drop_romaji') {
        const gradNow = Object.values(this.state.progress || {}).filter(r => r?.graduated).length;
        this.state.settings.hideRomaji = true;
        this.state.settings.inputMode = 'kana';
        this.state.settings.romajiNudgeDismissed = true;
        if (typeof this.state.settings.romajiDroppedAtGraduated !== 'number') {
          this.state.settings.romajiDroppedAtGraduated = gradNow;
        }
        this.saveState();
        this.toast('Romaji hidden — Sound Decode & Repair are now pure Kana!');
      } else if (milestone.id === 'expand_register' || milestone.id === 'unlock_polite') {
        this.state.settings.register = 'mixed';
        this.state.settings.politeNudgeDismissed = true;
        this.saveState();
        this.toast('Mixed Style ON — Read & Weaver alternate Casual (タメ口) & Everyday (です / ます)!');
      }
      this.renderHome(stage);
    });
    stage.querySelector('#btn-dismiss-receipt')?.addEventListener('click', () => {
      this.lastReceipt = null;
      stage.querySelector('#session-receipt')?.remove();
    });
    stage.querySelector('#btn-receipt-stats')?.addEventListener('click', () => {
      this.openDrawer('stats');
    });
    stage.querySelectorAll('#home-pack-bar [data-pack-pane]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextScope = btn.dataset.packPane || 'all';
        if (nextScope === getEffectivePackScope(this.state)) return;
        audio.chime('tap');
        switchPackScope(this.state, this.dictionary, nextScope);
        await this.saveState();
        this.renderHome(stage);
      });
    });

    stage.querySelector('#home-launch-snap')?.addEventListener('click', () => {
      audio.unlock();
      audio.chime('tap');
      if (smartRoute.submode && typeof smartRoute.submode === 'object') {
        Object.assign(this.state.settings, smartRoute.submode);
        this.saveState();
      }
      this.setMode(smartRoute.mode);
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
        audio.unlock();
        this.openWordInspectSheet(w);
        audio.speak(w.kana, { apiKey: this.getApiKey() });
      });
    });
  }

  openBrickSheet(brickChar) {
    const sheet = document.getElementById('brick-sheet');
    const titleEl = document.getElementById('brick-sheet-title');
    const body = document.getElementById('brick-body');
    if (!sheet || !body || !brickChar) return;

    const paneScope = getEffectivePackScope(this.state);
    const label = getBrickLabel(brickChar);
    const matches = findWordsByBrick(brickChar, this.dictionary);
    const activeSet = new Set(this.state.activeIds);

    if (titleEl) {
      titleEl.innerHTML = `Shared Brick · <span class="jp-font brick-hero-char">${escapeHtml(brickChar)}</span>${label ? ` <span class="muted">(${escapeHtml(label)})</span>` : ''}`;
    }

    const isRealKanji = /^[\u4e00-\u9faf]$/.test(brickChar);
    const isFamiliarWord = (w) => Boolean(this.state.progress[w.id]?.graduated || activeSet.has(w.id));
    const sortByFamiliar = (arr) => [...arr].sort((a, b) => {
      const sa = this.state.progress[a.id]?.graduated ? 0 : activeSet.has(a.id) ? 1 : 2;
      const sb = this.state.progress[b.id]?.graduated ? 0 : activeSet.has(b.id) ? 1 : 2;
      return sa - sb;
    });
    const soloExamples = isRealKanji
      ? sortByFamiliar(matches.filter(w => ((w.kanji || '').match(/[\u4e00-\u9faf]/g) || []).length === 1)).slice(0, 2)
      : [];
    const compoundExamples = isRealKanji
      ? sortByFamiliar(matches.filter(w => ((w.kanji || '').match(/[\u4e00-\u9faf]/g) || []).length >= 2)).slice(0, 2)
      : [];
    const hasFamiliarKunOn = [...soloExamples, ...compoundExamples].some(isFamiliarWord);
    const kunOnHTML = (soloExamples.length > 0 && compoundExamples.length > 0 && hasFamiliarKunOn) ? `
      <div class="kun-on-card">
        <div class="diag-head">
          <span class="setting-title">Reading Tendency · Kun vs. On</span>
          <span class="muted small-copy">Pattern heuristic (exceptions exist) — no memorization</span>
        </div>
        <div class="kun-on-grid">
          <div class="kun-on-col">
            <span class="kun-on-lbl">Solo / +Kana (Often Kun'yomi)</span>
            ${soloExamples.map(w => `<div class="kun-on-item"><strong class="jp-font">${escapeHtml(w.kanji)}</strong><span class="muted">${escapeHtml(w.kana)}</span></div>`).join('')}
          </div>
          <div class="kun-on-col">
            <span class="kun-on-lbl">Compound (Often On'yomi)</span>
            ${compoundExamples.map(w => `<div class="kun-on-item"><strong class="jp-font">${escapeHtml(w.kanji)}</strong><span class="muted">${escapeHtml(w.kana)}</span></div>`).join('')}
          </div>
        </div>
      </div>
    ` : '';

    body.innerHTML = `
      <div class="drawer-intro">
        <strong>${matches.length}</strong> ${matches.length === 1 ? 'word' : 'words'} in your Tsugi ladder share <span class="jp-font">${escapeHtml(brickChar)}</span>. Learning recurring pieces inside real words builds instant shape recognition.
      </div>
      ${kunOnHTML}
      <div class="word-list">
        ${matches.slice(0, 40).map(w => {
          const isAct = activeSet.has(w.id);
          const isGrad = !!this.state.progress[w.id]?.graduated;
          return `
            <div class="word-row">
              <div class="wr-main">
                <div class="wr-head">
                  <span class="wr-rank">${escapeHtml(getWordBadgeInScope(w, paneScope))}</span>
                  <strong class="jp-font">${w.kanji}</strong>
                  <span class="muted">${w.kana}</span>
                  ${isGrad ? '<span class="status-pill ok">Mastered</span>' : isAct ? '<span class="status-pill gold">Active 12</span>' : ''}
                </div>
                <div class="wr-meaning">${w.emoji} ${w.meaning}</div>
                <div class="wr-bricks">${escapeHtml(w.bricks)}</div>
              </div>
              <div class="wr-right">
                <button class="icon-btn" data-hear="${w.kana}" aria-label="Hear">
                  <span class="material-symbols-rounded">volume_up</span>
                </button>
                ${isGrad
                  ? `<button class="chip-toggle" data-ungrad="${w.id}">Re-Practice</button>`
                  : `<button class="chip-toggle" data-pin="${w.id}">${isAct ? 'Active' : '+ Active'}</button>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('[data-hear]').forEach(b => {
      b.addEventListener('click', () => audio.speak(b.dataset.hear, { apiKey: this.getApiKey() }));
    });
    body.querySelectorAll('[data-ungrad]').forEach(b => {
      b.addEventListener('click', async () => {
        await this.repracticeWord(b.dataset.ungrad);
        this.openBrickSheet(brickChar);
      });
    });
    body.querySelectorAll('[data-pin]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.pin;
        if (!this.state.activeIds.includes(id)) {
          if (this.state.activeIds.length >= 12) this.state.activeIds.pop();
          this.state.activeIds.unshift(id);
          if (!this.state.progress[id]) this.state.progress[id] = createWordRecord(id);
          this.syncCurrentPackBench();
          this.saveState();
          this.toast('Pinned into Active 12');
          this.openBrickSheet(brickChar);
        }
      });
    });

    sheet.classList.add('is-open');
  }

  openWordInspectSheet(word, inspectRegOverride = null, opts = null) {
    if (opts && typeof opts.onClose === 'function') this._wordInspectOnClose = opts.onClose;
    const sheet = document.getElementById('brick-sheet');
    const titleEl = document.getElementById('brick-sheet-title');
    const body = document.getElementById('brick-body');
    if (!sheet || !body || !word) return;

    const rec = this.state.progress[word.id] || createWordRecord(word.id);
    const homophones = findHomophones(word, this.dictionary);
    const axisPct = (ax) => Math.min(100, Math.round(((rec.axes[ax]?.s || 0) / 2.2) * 100));

    if (titleEl) {
      const allBadges = getWordAllPackBadges(word);
      titleEl.innerHTML = `Word Joinery · <span class="muted">${escapeHtml(allBadges.join(' · '))}</span>`;
    }

    body.innerHTML = `
      <div class="inspect-hero">
        <div>
          <div class="inspect-kanji jp-font">${word.kanji}</div>
          <div class="inspect-reading">
            ${renderPitchHTML(word.kana, word.pitch)}
            ${this.state.settings.hideRomaji ? '' : `<span class="muted">(${wordToRomaji(word.kana)})</span>`}
          </div>
          <div class="inspect-meaning">${word.emoji} <strong>${word.meaning}</strong> · <span class="muted">${escapeHtml(getWordPosLabel(word))}</span></div>
        </div>
        <button class="icon-pill" id="wi-hear">
          <span class="material-symbols-rounded">volume_up</span>
          <span>Hear</span>
        </button>
      </div>

      ${renderKosoadoJoineryHTML(word) || `
      <div class="bricks-box">
        <span class="material-symbols-rounded">extension</span>
        <span class="bricks-inline">${renderInteractiveBricksHTML(word)}</span>
      </div>
      `}

      ${homophones.length ? `
        <div class="homophone-box">
          <span class="material-symbols-rounded">hearing</span>
          <span>Sound-alike (${word.kana}): ${homophones.map(h => `<button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(h.id)}" title="Inspect ${escapeHtml(h.kanji)}">${escapeHtml(h.kanji)}</button> ${escapeHtml(h.meaning)}`).join(' · ')}</span>
        </div>
      ` : ''}

      ${['ichidan', 'godan', 'irregular'].includes(word.pos) ? (() => {
        const xrayReg = inspectRegOverride || (this.state.settings.register === 'polite' ? 'polite' : 'plain');
        const polite = xrayReg === 'polite';
        const rows = [
          ['Neg', conjugateVerb(word, 'negative', polite)],
          ['Past', conjugateVerb(word, 'past', polite)],
          ['Doing', conjugateVerb(word, 'te_iru', polite)],
          ['Want', conjugateVerb(word, 'tai', polite)],
          ['Can', conjugateVerb(word, 'potential', polite)]
        ].filter(([, r]) => !!r);
        return `
          <div class="verb-xray-card">
            <div class="diag-head">
              <span class="setting-title">Verb Engine X-Ray (${word.pos})</span>
              <div class="pace-group" role="group" aria-label="Compare Casual vs Everyday verb forms">
                <button type="button" class="pace-btn ${!polite ? 'is-active' : ''}" data-wi-reg="plain">Casual</button>
                <button type="button" class="pace-btn ${polite ? 'is-active' : ''}" data-wi-reg="polite">Everyday</button>
              </div>
            </div>
            <div class="verb-xray-list">
              ${rows.map(([lbl, r]) => `
                <button type="button" class="verb-xray-row" data-hear-form="${r.kana || r.jp}">
                  <span class="vx-lbl">${lbl}</span>
                  <strong class="jp-font vx-jp">${r.jp}</strong>
                  <span class="vx-rule">${r.shift}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;
      })() : ''}

      <div class="axis-grid">
        ${['sound', 'meaning', 'kanji', 'grammar'].map(ax => `
          <div class="axis-card">
            <div class="axis-top">
              <span>${ax}</span>
              <span>${rec.axes[ax]?.reps || 0}×</span>
            </div>
            <div class="axis-bar"><div class="axis-fill" style="width:${axisPct(ax)}%"></div></div>
          </div>
        `).join('')}
      </div>
    `;

    body.querySelector('#wi-hear')?.addEventListener('click', () => {
      audio.speak(word.kana, { apiKey: this.getApiKey() });
    });
    body.querySelectorAll('.brick-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        audio.chime('tap');
        this.openBrickSheet(btn.dataset.brick);
      });
    });
    body.querySelectorAll('[data-hear-form]').forEach(btn => {
      btn.addEventListener('click', () => {
        audio.speak(btn.dataset.hearForm, { apiKey: this.getApiKey() });
      });
    });
    body.querySelectorAll('[data-wi-reg]').forEach(btn => {
      btn.addEventListener('click', () => {
        audio.chime('tap');
        this.openWordInspectSheet(word, btn.dataset.wiReg === 'polite' ? 'polite' : 'plain');
      });
    });

    sheet.classList.add('is-open');
  }

  closeBrickSheet() {
    document.getElementById('brick-sheet')?.classList.remove('is-open');
    const cb = this._wordInspectOnClose;
    this._wordInspectOnClose = null;
    if (typeof cb === 'function') cb();
    if (this.currentMode === 'home') {
      this.renderHome(document.getElementById('app-stage'));
    }
  }

  openSchematic(lessonNum = 1) {
    const sheet = document.getElementById('schematic-sheet');
    const body = document.getElementById('schematic-body');
    const list = this.notesData?.notes || [];
    const note = list.find(n => n.lesson === lessonNum) || list[0];
    if (!note || !sheet || !body) return;

    const ext = this.notesData.externalResources || {};
    const lessonLink = note.refUrl || ext.communityReference || 'https://kellenok.github.io/cure-script/';

    body.innerHTML = `
      <div class="schem-tag">${note.tag}</div>
      <h3 class="schem-title">${note.title}</h3>
      <div class="schem-formula">${note.formula}</div>
      <p class="schem-summary">${linkifyJapaneseWordsHTML(note.summary, this.allPacksDictionary || this.dictionary)}</p>
      <div class="train-diagram">
        ${note.cars.map(c => {
          const speakable = c.kind !== 'ghost' && c.jp && !c.jp.includes('→') && !c.jp.includes('+');
          const carJpHtml = c.kind === 'ghost' ? escapeHtml(c.jp) : linkifyJapaneseWordsHTML(c.jp, this.allPacksDictionary || this.dictionary, 'is-car-link');
          return `
            <div class="train-car is-${c.kind} ${speakable ? 'is-tappable' : ''}" ${speakable ? `role="button" tabindex="0" data-speak="${escapeHtml(c.jp.replace(/\s+/g, ''))}" title="Tap highlighted word to inspect · tap card to hear"` : ''}>
              <div class="car-jp jp-font">${carJpHtml}</div>
              <div class="car-gloss">${escapeHtml(c.gloss)}</div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="inspect-micro-hint">Tap any underlined word to expand · tap card edge to hear</div>
      <div class="bricks-box">
        <span class="material-symbols-rounded">lightbulb</span>
        <span>${linkifyJapaneseWordsHTML(note.tip, this.allPacksDictionary || this.dictionary)}</span>
      </div>
      <div class="schem-ref-label">${note.refLabel || 'External Cure Dolly Reference'}</div>
      <div class="schem-links">
        <a class="chip-toggle is-active" href="${lessonLink}" target="_blank" rel="noopener">
          Read Matching Lesson ↗
        </a>
        <a class="chip-toggle" href="${ext.youtubeChannel || 'https://www.youtube.com/channel/UCkdmU8hGK4Fg3LghTVtKltQ'}" target="_blank" rel="noopener">
          Cure Dolly (YouTube) ↗
        </a>
        <a class="chip-toggle" href="${ext.officialSite || 'https://learnjapaneseonline.info/'}" target="_blank" rel="noopener">
          Official Site ↗
        </a>
      </div>
    `;

    body.querySelectorAll('.train-car[data-speak]').forEach(car => {
      car.addEventListener('click', (e) => {
        if (e.target.closest?.('[data-inspect-word]')) return;
        car.classList.add('is-speaking');
        setTimeout(() => car.classList.remove('is-speaking'), 700);
        audio.speak(car.dataset.speak, { apiKey: this.getApiKey() });
      });
    });

    sheet.classList.add('is-open');
  }

  closeSchematic() {
    document.getElementById('schematic-sheet')?.classList.remove('is-open');
  }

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
      const activePackIds = this.getActivePackIds();
      const paneScope = (this.drawerPackPane && (this.drawerPackPane === 'all' || activePackIds.includes(this.drawerPackPane)))
        ? this.drawerPackPane
        : getEffectivePackScope(this.state);
      const paneMeta = (this.installedPacks || []).find(p => p.id === paneScope);
      const activeWords = this.state.activeIds
        .map(id => this.dictionary.find(w => w.id === id))
        .filter(Boolean);
      const diag = getProgressDiagnostics(this.state, this.dictionary, Date.now(), paneScope);
      const footprintTitle = paneScope === 'all' && activePackIds.length > 1
        ? `All Active (${diag.heatmap.length} Unique)`
        : `${paneMeta?.shortName || 'Core'} Footprint (${diag.heatmap.length})`;

      body.innerHTML = `
        ${this.renderPackPaneBarHTML(paneScope, { idPrefix: 'drawer-active-pack' })}
        <div class="diag-panel">
          <div class="diag-head">
            <span class="setting-title">${escapeHtml(footprintTitle)}</span>
            <span class="diag-legend">
              <span class="hm-key" title="Mastered"><i class="hm-dot is-graduated"></i>${diag.counts.graduated}</span>
              <span class="hm-key" title="Active 12 Bench"><i class="hm-dot is-active"></i>${diag.counts.active}</span>
              ${diag.counts.seen ? `<span class="hm-key" title="Seen (in progress)"><i class="hm-dot is-seen"></i>${diag.counts.seen}</span>` : ''}
              ${diag.counts.rusty ? `<span class="hm-key" title="Rusty (due for refresh)"><i class="hm-dot is-rusty"></i>${diag.counts.rusty}</span>` : ''}
            </span>
          </div>
          <div class="heatmap-grid ${diag.heatmap.length > 500 ? 'is-dense' : ''}" aria-label="Mastery mosaic">
            ${diag.heatmap.map(c => `<button type="button" class="hm-cell is-${c.status}" data-hm-id="${c.id}" title="${escapeHtml(c.badge || `#${c.rank}`)} ${escapeHtml(c.kanji)} (${escapeHtml(c.meaning)}) · ${c.status}" aria-label="${escapeHtml(c.badge || `#${c.rank}`)} ${escapeHtml(c.kanji)}"></button>`).join('')}
          </div>
          <div class="axis-strip">
            ${['sound', 'meaning', 'kanji', 'grammar'].map(ax => `
              <div class="axis-mini">
                <div class="axis-mini-top"><span>${ax}</span><strong>${diag.axisBalance[ax]}%</strong></div>
                <div class="axis-bar"><div class="axis-fill" style="width:${diag.axisBalance[ax]}%"></div></div>
              </div>
            `).join('')}
          </div>
          ${this.state.settings.scriptMode !== 'kana' && diag.axisBalance.kanji === 0 && (diag.axisBalance.sound >= 40 || diag.axisBalance.meaning >= 40) ? `
            <div class="diag-nudge">
              <span>Kanji is at 0% — switch Pulse to <strong>Text</strong> or run <strong>Snap &amp; Run</strong> to graduate your 2-pip kanji words.</span>
              <button type="button" class="chip-toggle compact-chip is-active" id="btn-nudge-text-pulse">Text Pulse</button>
            </div>
          ` : ''}
          ${diag.leeches.length ? `
            <div class="leech-row">
              <span class="leech-label">Friction:</span>
              ${diag.leeches.map(l => `<button type="button" class="chip-toggle compact-chip" data-hm-id="${l.word.id}"><span class="jp-font">${l.word.kanji}</span> · ${l.lapses ? `${l.lapses}× miss` : `${(l.meanMs/1000).toFixed(1)}s`}</button>`).join('')}
            </div>
          ` : ''}
          ${(() => {
            const paneRusty = getRustyWords(this.state, this.dictionary, Date.now(), paneScope);
            if (!paneRusty.length) return '';
            const shown = paneRusty.slice(0, 8);
            const extra = paneRusty.length - shown.length;
            const axLabel = (ax) => ax === 'sound' ? 'Sound' : ax === 'kanji' ? 'Kanji' : 'Meaning';
            return `
              <div class="leech-row rusty-scope-row">
                <span class="leech-label is-rusty-label">Rusty:</span>
                ${shown.map(item => `<button type="button" class="chip-toggle compact-chip is-rusty-chip" data-hm-id="${item.word.id}"><span class="jp-font">${escapeHtml(item.word.kanji)}</span> · ${axLabel(item.rustyAxis)}</button>`).join('')}
                ${extra > 0 ? `<span class="muted small-copy">+${extra} more</span>` : ''}
              </div>
            `;
          })()}
        </div>
        <div class="drawer-intro">
          Mosaic maps your frontier at a glance — tap any Friction/Rusty chip or Active 12 card below to inspect.
        </div>
        <div class="word-list">
          ${activeWords.map(w => {
            const r = this.state.progress[w.id];
            const pips = getWordMasteryPips(r, w, this.state.settings.scriptMode);
            const homos = findHomophones(w, this.dictionary);
            return `
              <div class="word-row">
                <div class="wr-main">
                  <div class="wr-head">
                    <span class="wr-rank">${escapeHtml(getWordBadgeInScope(w, paneScope))}</span>
                    <strong class="jp-font">${w.kanji}</strong>
                    <span class="wr-kana">${renderPitchHTML(w.kana, w.pitch)}</span>
                  </div>
                  <div class="wr-meaning">${w.emoji} ${w.meaning}</div>
                  <div class="wr-bricks bricks-inline">${renderInteractiveBricksHTML(w)}</div>
                  ${homos.length ? `<div class="wr-homo">Sound-alike: ${homos.map(h => `${h.kanji} (${h.meaning})`).join(', ')}</div>` : ''}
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

      body.querySelectorAll('#drawer-active-pack-bar [data-pack-pane]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.drawerPackPane = btn.dataset.packPane || 'all';
          audio.chime('tap');
          this.renderDrawer();
        });
      });
      body.querySelectorAll('[data-hear]').forEach(btn => {
        btn.addEventListener('click', () => audio.speak(btn.dataset.hear, { apiKey: this.getApiKey() }));
      });
      body.querySelectorAll('.brick-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          audio.chime('tap');
          this.openBrickSheet(btn.dataset.brick);
        });
      });
      body.querySelectorAll('[data-hm-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const w = this.dictionary.find(d => d.id === btn.dataset.hmId);
          if (!w) return;
          audio.chime('tap');
          this.openWordInspectSheet(w);
        });
      });
      body.querySelector('#btn-nudge-text-pulse')?.addEventListener('click', () => {
        this.state.settings.pulseEarMode = false;
        this.saveState();
        this.closeDrawer();
        this.setMode('pulse');
        this.toast('Focus Pulse set to Text mode for Kanji reps.');
      });
      return;
    }

    if (this.drawerTab === 'ladder') {
      const activePackIds = this.getActivePackIds();
      const paneScope = (this.drawerPackPane && (this.drawerPackPane === 'all' || activePackIds.includes(this.drawerPackPane)))
        ? this.drawerPackPane
        : getEffectivePackScope(this.state);
      const paneWords = getWordsForPackScope(this.dictionary, activePackIds, paneScope);
      body.innerHTML = `
        ${this.renderPackPaneBarHTML(paneScope, { idPrefix: 'drawer-ladder-pack' })}
        <div class="ladder-controls">
          <div class="row-gap">
            <input type="search" id="ladder-search" class="text-input flex-1" placeholder="Search ${paneWords.length} words..." />
          </div>

          <div class="band-chips" id="band-chips">
            <button class="chip-toggle is-active" data-band="all">All (${paneWords.length})</button>
            ${paneScope !== 'all' ? getBandCoverage(this.state, this.dictionary, paneScope, this.installedPacks).map(b => `
              <button class="chip-toggle" data-band="${b.rawBand || b.band}">${escapeHtml(b.label)} · ${escapeHtml(b.range)}</button>
            `).join('') : ''}
            <button class="chip-toggle" data-band="kata">Katakana</button>
            ${this.state.customWords.length ? `<button class="chip-toggle" data-band="custom">Custom (${this.state.customWords.length})</button>` : ''}
          </div>
        </div>
        <div class="word-list" id="ladder-results"></div>
      `;

      let bandFilter = 'all';
      const renderList = () => {
        const q = (body.querySelector('#ladder-search')?.value || '').trim().toLowerCase();
        const activeSet = new Set(this.state.activeIds);
        const filtered = paneWords.filter(w => {
          if (bandFilter === 'kata' && w.script !== 'katakana') return false;
          if (bandFilter === 'custom' && !w.custom) return false;
          if (!['all', 'kata', 'custom'].includes(bandFilter)) {
            const bNum = getWordBandInScope(w, paneScope);
            if (String(bNum) !== bandFilter) return false;
          }
          if (!q) return true;
          return w.kanji.includes(q) || w.kana.includes(q) || w.meaning.toLowerCase().includes(q) || wordToRomaji(w.kana).includes(q);
        }).slice(0, 80);

        const listEl = body.querySelector('#ladder-results');
        listEl.innerHTML = filtered.map(w => {
          const isAct = activeSet.has(w.id);
          const isGrad = !!this.state.progress[w.id]?.graduated;
          const homos = findHomophones(w, this.dictionary);
          return `
            <div class="word-row">
              <div class="wr-main">
                <div class="wr-head">
                  <span class="wr-rank">${escapeHtml(getWordBadgeInScope(w, paneScope))}</span>
                  <strong class="jp-font">${w.kanji}</strong>
                  <span class="muted">${w.kana}</span>
                  ${isGrad ? '<span class="status-pill ok">Mastered</span>' : isAct ? '<span class="status-pill gold">Active 12</span>' : ''}
                  ${w.custom ? '<span class="status-pill">Custom</span>' : ''}
                </div>
                <div class="wr-meaning">${w.emoji} ${w.meaning}</div>
                <div class="wr-bricks bricks-inline">${renderInteractiveBricksHTML(w)}</div>
                ${homos.length ? `<div class="wr-homo">Sound-alike: ${homos.map(h => `${h.kanji} (${h.meaning})`).join(', ')}</div>` : ''}
              </div>
              <div class="wr-right">
                <div class="row-gap">
                  <button class="icon-btn" data-hear="${w.kana}" aria-label="Hear"><span class="material-symbols-rounded">volume_up</span></button>
                  ${w.custom ? `<button class="icon-btn" data-del="${w.id}" aria-label="Delete custom word"><span class="material-symbols-rounded">delete</span></button>` : ''}
                </div>
                ${isGrad
                  ? `<button class="chip-toggle" data-ungrad="${w.id}">Re-Practice</button>`
                  : `<button class="chip-toggle" data-pin="${w.id}">${isAct ? 'Bench' : '+ Active'}</button>`}
              </div>
            </div>
          `;
        }).join('');

        listEl.querySelectorAll('[data-hear]').forEach(b => {
          b.addEventListener('click', () => audio.speak(b.dataset.hear, { apiKey: this.getApiKey() }));
        });
        listEl.querySelectorAll('[data-del]').forEach(b => {
          b.addEventListener('click', async () => {
            const id = b.dataset.del;
            this.state.customWords = this.state.customWords.filter(w => w.id !== id);
            this.state.activeIds = this.state.activeIds.filter(x => x !== id);
            delete this.state.progress[id];
            this.rebuildDictionary();
            refillActiveBucket(this.state, this.dictionary);
            await this.saveState();
            this.toast('Deleted custom word.');
            this.renderDrawer();
          });
        });
        listEl.querySelectorAll('.brick-chip').forEach(b => {
          b.addEventListener('click', () => {
            audio.chime('tap');
            this.openBrickSheet(b.dataset.brick);
          });
        });
        listEl.querySelectorAll('[data-ungrad]').forEach(b => {
          b.addEventListener('click', async () => {
            await this.repracticeWord(b.dataset.ungrad);
            renderList();
          });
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
            this.syncCurrentPackBench();
            this.saveState();
            renderList();
          });
        });
      };

      body.querySelectorAll('#drawer-ladder-pack-bar [data-pack-pane]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.drawerPackPane = btn.dataset.packPane || 'all';
          audio.chime('tap');
          this.renderDrawer();
        });
      });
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
      const solvedMap = this.state.solvedLessons || {};
      const practicedCount = notes.filter(n => (solvedMap[String(n.lesson)]?.count || 0) > 0).length;
      const cleanCount = notes.filter(n => ((solvedMap[String(n.lesson)]?.clean ?? solvedMap[String(n.lesson)]?.unassisted) || 0) > 0).length;
      const pct = notes.length ? Math.round((cleanCount / notes.length) * 100) : 0;

      body.innerHTML = `
        <div class="diag-panel">
          <div class="diag-head">
            <span class="setting-title">Cure Dolly Pattern Log</span>
            <span class="diag-legend"><strong>${cleanCount}</strong> / ${notes.length} clean${practicedCount > cleanCount ? ` · ${practicedCount} seen` : ''}</span>
          </div>
          <div class="band-track"><div class="band-fill" style="width:${cleanCount === 0 ? 0 : Math.max(5, pct)}%"></div></div>
          <div class="muted small-copy">Patterns check off automatically as you solve clauses &amp; verb shifts with zero mistakes across Snap, Weaver &amp; Lab.</div>
        </div>
        <div class="word-list">
          ${notes.map(n => {
            const rec = solvedMap[String(n.lesson)];
            const cleanHits = (rec?.clean ?? rec?.unassisted) || 0;
            const isMastered = cleanHits > 0;
            const isPracticed = (rec?.count || 0) > 0;
            const badge = isMastered
              ? `<span class="status-pill ok">✓ ${cleanHits}× clean</span>`
              : isPracticed
              ? `<span class="status-pill gold">${rec.count}× practiced</span>`
              : `<span class="muted">Stage ${n.stage}</span>`;
            return `
              <button class="mech-row ${isMastered ? 'is-solved' : ''}" data-lesson="${n.lesson}">
                <div class="mech-top">
                  <span class="meta-tag gold">${n.tag}</span>
                  ${badge}
                </div>
                <strong>${n.title}</strong>
                <span class="mech-formula">${n.formula}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
      body.querySelectorAll('.mech-row').forEach(btn => {
        btn.addEventListener('click', () => this.openSchematic(Number(btn.dataset.lesson)));
      });
      return;
    }

    if (this.drawerTab === 'stats') {
      const activePackIds = this.getActivePackIds();
      const paneScope = (this.drawerPackPane && (this.drawerPackPane === 'all' || activePackIds.includes(this.drawerPackPane)))
        ? this.drawerPackPane
        : 'all';
      const paneMeta = (this.installedPacks || []).find(p => p.id === paneScope);
      const paneTitle = paneScope === 'all' ? 'Learning Snapshot' : `${paneMeta?.shortName || paneScope} Snapshot`;
      const snap = buildTelemetrySnapshot(this.state, this.dictionary, APP_VERSION, Date.now(), paneScope);
      const history = Array.isArray(this.state.dailySnapshots) ? this.state.dailySnapshots : [];
      const base = history.length ? history[0] : null;
      const hasDelta = history.length >= 2 && base;
      const fmtDelta = (val, unit = '', invertGood = false) => {
        const sign = val > 0 ? '+' : '';
        const cls = val === 0 ? 'muted' : ((invertGood ? val < 0 : val > 0) ? 'is-ok' : 'is-warn');
        return `<span class="${cls}">${sign}${val}${unit}</span>`;
      };
      const localStamp = new Date(snap.ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const wordMedMs = snap.wordMedianMs || snap.medianMs || 0;
      const medSec = wordMedMs > 0 ? (wordMedMs / 1000).toFixed(1) + 's' : '—';
      const clauseSec = snap.clauseMedianMs > 0 ? (snap.clauseMedianMs / 1000).toFixed(1) + 's' : '';
      const totalLessonsCount = this.notesData?.notes?.length || 30;
      const isLegacyBase = base && (!base.ver || String(base.ver).startsWith('0.1.'));
      const baseGrad = base ? (isLegacyBase ? (base.graduated || 0) + (base.rusty || 0) : (base.graduated || 0)) : 0;
      const basePace = base ? (base.wordMedianMs || base.medianMs || 0) : 0;
      const errSlips = snap.errorTelemetry?.slips || 0;
      const errGaps = snap.errorTelemetry?.gaps || 0;
      const axisMeta = [
        { key: 'meaning', label: 'Meaning' },
        { key: 'sound', label: 'Sound' },
        { key: 'kanji', label: 'Kanji' },
        { key: 'grammar', label: 'Grammar' }
      ];

      body.innerHTML = `
        ${this.renderPackPaneBarHTML(paneScope, { idPrefix: 'drawer-stats-pack' })}
        <div class="stats-shot">
          <div class="stats-card">
            <div class="stats-head">
              <div class="row-gap" style="gap:6px;">
                <strong>${escapeHtml(paneTitle)}</strong>
                <button type="button" class="stats-help-btn" id="btn-stats-help" aria-label="Explain metrics" title="What do these numbers mean?">?</button>
              </div>
              <span class="stats-meta">v${snap.ver} · ${localStamp}</span>
            </div>

            <div class="stats-legend-box" id="stats-legend-box" hidden>
              <div><strong>Current 12 Stability:</strong> Memory strength of only your <em>current</em> 12 active words — it naturally dips when mastered words graduate and fresh ones rotate in.</div>
              <div><strong>Rusty:</strong> Previously mastered words ready for a quick refresh. Tap the Rusty pill to clear them directly in Focus Pulse.</div>
              <div><strong>Axis Spread:</strong> Gap between your strongest and weakest skill on the current bench (<strong>lower = more balanced</strong>).</div>
              <div><strong>Word vs. Clause Pace:</strong> Median single-word recall speed vs. multi-word sentence assembly (legacy &amp; AFK pauses clamped).</div>
            </div>

            <div class="stats-cohort">
              <span class="stats-pill is-ok" title="Total mastered words">${snap.graduated} Mastered</span>
              <span class="stats-pill is-pri" title="Currently on your Active 12 bench">${snap.active} Active</span>
              <span class="stats-pill" title="Touched but not yet on bench">${snap.seen} Seen</span>
              ${snap.rusty > 0
                ? `<button type="button" class="stats-pill is-warn is-action" id="btn-stats-clear-rusty" title="Jump straight into Focus Pulse · Rusty triage">${snap.rusty} Rusty →</button>`
                : `<span class="stats-pill" title="No mastered words due for refresh">0 Rusty</span>`}
            </div>

            <div class="stats-kpi-grid">
              <div class="stats-kpi">
                <span class="stats-kpi-lbl">Global Accuracy</span>
                <span class="stats-kpi-val">${snap.accuracyPct.toFixed(1)}%</span>
                <span class="stats-kpi-sub">${snap.totalReps} reps · ${snap.totalLapses} misses</span>
              </div>
              <div class="stats-kpi">
                <span class="stats-kpi-lbl">Word Recall Pace</span>
                <span class="stats-kpi-val">${medSec}</span>
                <span class="stats-kpi-sub">${clauseSec ? `clause avg ${clauseSec}` : `median (${wordMedMs}ms)`}</span>
              </div>
              <div class="stats-kpi">
                <span class="stats-kpi-lbl">Axis Spread</span>
                <span class="stats-kpi-val">${snap.axisSpread} pts</span>
                <span class="stats-kpi-sub">lower = more balanced</span>
              </div>
              <div class="stats-kpi">
                <span class="stats-kpi-lbl">Structure</span>
                <span class="stats-kpi-val">${snap.clausesBuilt} clauses</span>
                <span class="stats-kpi-sub">${snap.solvedLessons}/${totalLessonsCount} patterns solved</span>
              </div>
            </div>

            <div class="stats-table">
              <div class="stats-row is-head">
                <span>Axis</span>
                <span>Current 12 Stability</span>
                <span class="stats-num">%</span>
                <span class="stats-num">Reps</span>
                <span class="stats-num">Miss</span>
              </div>
              ${axisMeta.map(ax => {
                const pct = snap.axes[ax.key] || 0;
                const rCnt = snap.reps[ax.key] || 0;
                const lCnt = snap.axisLapses[ax.key] || 0;
                return `
                  <div class="stats-row">
                    <span><strong>${ax.label}</strong></span>
                    <div class="stats-bar"><div class="stats-bar-fill" style="width:${pct}%"></div></div>
                    <span class="stats-num">${pct}%</span>
                    <span class="stats-num">${rCnt}</span>
                    <span class="stats-num muted">${lCnt}</span>
                  </div>
                `;
              }).join('')}
              <div class="stats-sub-row">
                <span><strong>Ear Listening:</strong> ${snap.earPct || 0}% (${snap.earReps || 0} reps)</span>
                <span><strong>Grammar Patterns:</strong> ${snap.patternsTracked || 0} tracked</span>
                ${(errSlips + errGaps) > 0 ? `<span><strong>Miss Split:</strong> ${errSlips} slip${errSlips === 1 ? '' : 's'} · ${errGaps} gap${errGaps === 1 ? '' : 's'}</span>` : ''}
              </div>
            </div>

            <div>
              <div class="stats-section-lbl">Tricky / Slow Words (vs. ${medSec} Word Pace)</div>
              <div class="stats-friction-list" style="margin-top:5px;">
                ${snap.friction.length ? snap.friction.map(f => {
                  const sec = f.ms > 0 ? (f.ms / 1000).toFixed(1) + 's' : '—';
                  const ratio = snap.medianMs > 0 && f.ms > 0 ? f.ms / snap.medianMs : 0;
                  const ratioTag = ratio > 0 ? `${ratio.toFixed(1)}×` : '';
                  const isSlow = ratio >= 1.35;
                  return `<span class="stats-fric-chip"><strong class="jp-font">${escapeHtml(f.jp)}</strong> <span>${f.lapses}×</span> <span class="muted">${sec}</span> ${ratioTag ? `<span class="stats-fric-mult ${isSlow ? 'is-slow' : ''}">(${ratioTag})</span>` : ''}</span>`;
                }).join('') : '<span class="muted" style="font-size:0.74rem;">No tricky or slow words on your bench right now.</span>'}
              </div>
            </div>

            <div class="stats-delta-box">
              ${paneScope !== 'all' ? (() => {
                const paneCov = getFrequencyCoverage(this.state, this.dictionary, paneScope);
                return `
                  <span class="muted"><strong>${escapeHtml(paneMeta?.name || paneScope)}</strong> · ${paneCov.graduated}/${paneCov.total} mastered (${paneCov.pct}%)</span>
                  <span class="muted">Frontier ${escapeHtml(paneCov.maxRankLabel)} · switch to All for multi-day Δ</span>
                `;
              })() : hasDelta ? `
                <span class="muted"><strong>Δ vs ${base.day}</strong> (${history.length}d logged)</span>
                <span class="stats-delta-vals">
                  <span>Grad ${fmtDelta(snap.graduated - baseGrad)}</span>
                  <span>Spread ${fmtDelta(snap.axisSpread - base.axisSpread, '', true)}</span>
                  <span>Pace ${fmtDelta(Math.round((wordMedMs - basePace) / 100) / 10, 's', true)}</span>
                  <span>Reps ${fmtDelta(snap.totalReps - (base.totalReps || 0))}</span>
                </span>
              ` : `
                <span class="muted"><strong>Day-0 Baseline Locked</strong> (${base?.day || 'today'})</span>
                <span class="muted">Multi-day Δ auto-tracks as days accrue</span>
              `}
            </div>
          </div>

          <div class="stats-actions">
            <button class="btn-tonal" id="btn-stats-copy-jsonl">Copy Telemetry JSONL</button>
            <button class="btn-tonal" id="btn-stats-export-json">Export Full JSON</button>
          </div>
          <div class="stats-local-note">Stored privately on this device (IndexedDB). Use Sync Code or Export JSON to back up or move devices.</div>
        </div>
      `;

      body.querySelectorAll('#drawer-stats-pack-bar [data-pack-pane]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.drawerPackPane = btn.dataset.packPane || 'all';
          audio.chime('tap');
          this.renderDrawer();
        });
      });
      body.querySelector('#btn-stats-help')?.addEventListener('click', () => {
        const box = body.querySelector('#stats-legend-box');
        if (box) box.hidden = !box.hidden;
      });
      body.querySelector('#btn-stats-clear-rusty')?.addEventListener('click', () => {
        const topRusty = getRustyWords(this.state, this.dictionary)[0];
        const earNeeded = topRusty?.rustyAxis === 'sound';
        this.state.settings.pulsePoolScope = 'rusty';
        this.state.settings.pulseEarMode = earNeeded;
        this.saveState();
        this.closeDrawer();
        this.setMode('pulse');
        this.toast(`Focus Pulse locked to Rusty triage (${earNeeded ? 'Auto Ear' : 'Auto Text'}).`);
      });
      body.querySelector('#btn-stats-copy-jsonl')?.addEventListener('click', async () => {
        const freshLine = JSON.stringify(buildTelemetrySnapshot(this.state, this.dictionary, APP_VERSION));
        try {
          await navigator.clipboard.writeText(freshLine);
          this.toast('Telemetry JSONL snapshot copied!');
        } catch {
          window.prompt('Copy Telemetry JSONL line:', freshLine);
        }
      });
      body.querySelector('#btn-stats-export-json')?.addEventListener('click', () => {
        this.state.lastBackupAt = Date.now();
        this.saveState();
        const blob = JSON.stringify(this.state, null, 2);
        this.downloadFile(`tsugi-backup-${APP_VERSION}.json`, blob, 'application/json');
        this.toast('Backup JSON exported!');
      });
      return;
    }

    if (this.drawerTab === 'settings') {
      const s = this.state.settings;
      const bp = this.bootProbe;
      const bootBadge = bp
        ? `<span class="${bp.ok ? 'boot-badge-ok' : 'boot-badge-warn'}">${bp.ok ? `Engine OK · ${bp.passed}/${bp.total} · ${bp.ms}ms` : `Check ${bp.passed}/${bp.total}`}</span>`
        : `<span class="boot-badge-ok">v${APP_VERSION}</span>`;

      body.innerHTML = `
        <div class="settings-stack">
          <div class="brand-lockup-card">
            <img class="brand-lockup-img" src="./assets/logo-lockup.png" alt="Tsugi — White marble kintsugi kyusu lockup" />
            <div class="brand-lockup-copy">
              <strong>Tsugi · 継ぎ <span class="version-pill">v${APP_VERSION}</span></strong>
              <span>Japanese Joinery Lab — Kanji bricks, frequency ladders &amp; structural clause assembly.</span>
            </div>
          </div>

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
            <div class="row-between">
              <span>Visual Style</span>
              <div class="pace-group">
                <button class="pace-btn ${(!s.uiStyle || s.uiStyle === 'editorial') ? 'is-active' : ''}" data-uistyle="editorial">Editorial</button>
                <button class="pace-btn ${s.uiStyle === 'braun' ? 'is-active' : ''}" data-uistyle="braun">Braun</button>
                <button class="pace-btn ${s.uiStyle === 'transit' ? 'is-active' : ''}" data-uistyle="transit">Transit</button>
                <button class="pace-btn ${s.uiStyle === 'classic' ? 'is-active' : ''}" data-uistyle="classic">Classic</button>
              </div>
            </div>
          </div>

          <div class="setting-block">
            <div class="row-between">
              <div class="setting-title">Active Dictionaries</div>
              <button type="button" class="chip-toggle compact-chip" id="btn-packs-select-all">
                ${this.getActivePackIds().length === (this.installedPacks || []).length ? 'Core Only' : 'Select All'}
              </button>
            </div>
            <p class="muted small-copy">Shared words auto-link to one FSRS record (zero re-learning). Enable 2+ packs to unlock per-dictionary panes across Bench, Games, Library &amp; Stats.</p>
            <div class="pack-check-list">
              ${(this.installedPacks || []).map(p => {
                const isOn = this.getActivePackIds().includes(p.id);
                const packWords = getWordsForPackScope(this.allPacksDictionary, null, p.id);
                const mastered = packWords.filter(w => this.state.progress?.[w.id]?.graduated).length;
                const sharedCount = packWords.filter(w => (w.packs?.length || 0) > 1).length;
                return `
                  <label class="pack-check-row ${isOn ? 'is-on' : ''}">
                    <input type="checkbox" class="set-pack-toggle" data-pack-id="${escapeHtml(p.id)}" ${isOn ? 'checked' : ''} />
                    <div class="pack-check-main">
                      <div class="pack-check-head">
                        <strong>${escapeHtml(p.name)}</strong>
                        <span class="muted small-copy">${packWords.length} words</span>
                      </div>
                      <div class="muted small-copy">${escapeHtml(p.subtitle || '')} · ${mastered} mastered${sharedCount > 0 ? ` · ${sharedCount} shared` : ''}</div>
                    </div>
                  </label>
                `;
              }).join('')}
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-title">Learning &amp; Anti-Crutch Controls</div>
            <div class="row-between">
              <span>Script Escalation</span>
              <div class="pace-group">
                ${['ladder','kana','kanji'].map(m => `
                  <button class="pace-btn ${s.scriptMode === m ? 'is-active' : ''}" data-script="${m}">${m}</button>
                `).join('')}
              </div>
            </div>
            <div class="row-between">
              <span>Default Speech Style</span>
              <div class="pace-group" role="group" aria-label="Default Speech Style">
                <button class="pace-btn ${(s.register || 'plain') === 'plain' ? 'is-active' : ''}" data-reg="plain">Casual</button>
                <button class="pace-btn ${s.register === 'mixed' ? 'is-active' : ''}" data-reg="mixed">Mixed</button>
                <button class="pace-btn ${s.register === 'polite' ? 'is-active' : ''}" data-reg="polite">Everyday</button>
              </div>
            </div>
            <div class="muted small-copy setting-subnote">
              ${s.register === 'mixed'
                ? 'Mixed: core mechanics stay in root form while Read, Weaver &amp; Lab alternate Casual (タメ口) &amp; Everyday (です/ます) with social cues.'
                : s.register === 'polite'
                  ? 'Everyday (丁寧 · です/ます): standard adult speech with strangers &amp; staff (flip any card locally to compare Casual / タメ口).'
                  : 'Casual (タメ口): inner-circle speech &amp; dictionary-root mechanics (flip any Read/Weaver card locally to compare です/ます).'}
            </div>
            <div class="row-between">
              <span>Default Speech Speed</span>
              <div class="pace-group">
                <button class="pace-btn ${s.speechRate === 0.75 ? 'is-active' : ''}" data-rate="0.75">0.75×</button>
                <button class="pace-btn ${(s.speechRate || 1.0) === 1.0 ? 'is-active' : ''}" data-rate="1.0">1.0×</button>
              </div>
            </div>
            <div class="row-between">
              <span>Hide Romaji (Kana-only reading &amp; Sound tiles)</span>
              <input type="checkbox" id="set-hide-romaji" ${s.hideRomaji ? 'checked' : ''} />
            </div>
            <div class="row-between">
              <span>Natural Unspaced Japanese (wakachigaki)</span>
              <input type="checkbox" id="set-unspaced" ${s.unspacedReading ? 'checked' : ''} />
            </div>
            <div class="row-between">
              <span>Show Emojis on Quiz Choices</span>
              <input type="checkbox" id="set-choice-emojis" ${s.showChoiceEmojis ? 'checked' : ''} />
            </div>
            <div class="row-between">
              <span>Katakana Fast Lane (mix ~3 in Active 12)</span>
              <input type="checkbox" id="set-kata-lane" ${s.katakanaLane ? 'checked' : ''} />
            </div>
            <div class="row-between">
              <span>Chime Sound Effects</span>
              <input type="checkbox" id="set-sfx" ${s.sfxEnabled ? 'checked' : ''} />
            </div>
            <div class="row-between">
              <span>Tactile Haptics (Android vibration)</span>
              <input type="checkbox" id="set-haptics" ${s.hapticsEnabled !== false ? 'checked' : ''} />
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
            <div class="setting-title">Quick Phone ↔ PC Sync &amp; Backups</div>
            <div class="diag-line">Storage: <strong>${store.backend}</strong> · <strong>${store.persistence}</strong> · <strong>v${APP_VERSION}</strong></div>
            <div class="row-wrap">
              <button class="btn-tonal" id="btn-copy-sync">Copy Sync Code</button>
              <button class="btn-tonal" id="btn-paste-sync">Paste Sync Code</button>
              <button class="btn-tonal" id="btn-export-json">Export JSON</button>
              <button class="btn-tonal" id="btn-import-json">Import JSON</button>
              <input type="file" id="import-json-file" accept=".json" hidden />
              <button class="btn-tonal" id="btn-export-anki">Export Anki CSV</button>
            </div>
            <div id="sync-paste-box" class="add-subform" hidden>
              <textarea id="sync-code-input" class="text-area" rows="3" placeholder="Paste TSUGI1:... code from your other device"></textarea>
              <button class="btn-primary compact" id="btn-apply-sync">Restore From Sync Code</button>
            </div>
          </div>

          <details class="diag-disclosure" id="diag-disclosure">
            <summary>
              <span>Diagnostics &amp; Developer Tools</span>
              ${bootBadge}
            </summary>
            <div class="diag-disclosure-body">
              <div class="diag-line">Boot probe verifies dictionaries, schematics, bench &amp; storage silently on load. Run the full 80-point suite here after updates.</div>
              <div class="row-wrap">
                <button class="btn-tonal" id="btn-self-test">Run Self-Test (92)</button>
                <button class="btn-tonal" id="btn-copy-snapshot">Copy Telemetry JSONL</button>
                <button class="btn-tonal" id="btn-force-update">Force Update App</button>
                <button class="btn-tonal btn-err-outline" id="btn-reset-progress">Reset Progress</button>
              </div>
              <pre class="test-log" id="self-test-log" hidden></pre>
            </div>
          </details>
        </div>
      `;

      const applyActivePacksChange = async (nextPacks) => {
        const clean = [...new Set(nextPacks)].filter(id => (this.installedPacks || []).some(p => p.id === id));
        if (!clean.length) {
          this.toast('Keep at least 1 dictionary active.');
          this.renderDrawer();
          return;
        }
        s.activePacks = clean;
        this.rebuildDictionary();
        const curScope = s.activePackScope || 'all';
        const targetScope = clean.length === 1 ? clean[0] : (curScope === 'all' || clean.includes(curScope) ? curScope : 'all');
        switchPackScope(this.state, this.dictionary, targetScope);
        this.drawerPackPane = null;
        await this.saveState();
        this.renderDrawer();
        if (this.currentMode === 'home') {
          this.renderHome(document.getElementById('app-stage'));
        } else {
          this.setMode(this.currentMode);
        }
        this.toast(`Active dictionaries: ${clean.length} (${this.dictionary.length} unique words)`);
      };

      body.querySelector('#btn-packs-select-all')?.addEventListener('click', () => {
        const allIds = (this.installedPacks || []).map(p => p.id);
        const allSelected = this.getActivePackIds().length === allIds.length;
        applyActivePacksChange(allSelected ? [allIds[0]] : allIds);
      });

      body.querySelectorAll('.set-pack-toggle').forEach(cb => {
        cb.addEventListener('change', () => {
          const cur = new Set(this.getActivePackIds());
          const pid = cb.dataset.packId;
          if (cb.checked) cur.add(pid);
          else cur.delete(pid);
          applyActivePacksChange([...cur]);
        });
      });

      body.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', () => {
        s.theme = b.dataset.theme; this.applyTheme(); this.saveState(); this.renderDrawer();
      }));
      body.querySelectorAll('[data-cmode]').forEach(b => b.addEventListener('click', () => {
        s.colorMode = b.dataset.cmode; this.applyTheme(); this.saveState(); this.renderDrawer();
      }));
      body.querySelectorAll('[data-uistyle]').forEach(b => b.addEventListener('click', () => {
        s.uiStyle = b.dataset.uistyle; this.applyTheme(); this.saveState(); this.renderDrawer();
      }));
      body.querySelectorAll('[data-script]').forEach(b => b.addEventListener('click', () => {
        s.scriptMode = b.dataset.script; this.saveState(); this.renderDrawer();
      }));
      body.querySelectorAll('[data-reg]').forEach(b => b.addEventListener('click', () => {
        const nextReg = ['plain', 'mixed', 'polite'].includes(b.dataset.reg) ? b.dataset.reg : 'plain';
        s.register = nextReg;
        if (nextReg !== 'plain') s.politeNudgeDismissed = true;
        this.saveState();
        this.renderDrawer();
      }));
      body.querySelectorAll('[data-rate]').forEach(b => b.addEventListener('click', () => {
        s.speechRate = Number(b.dataset.rate); audio.rate = s.speechRate; this.saveState(); this.renderDrawer();
      }));
      body.querySelector('#set-hide-romaji')?.addEventListener('change', (e) => {
        s.hideRomaji = e.target.checked;
        if (s.hideRomaji) {
          s.inputMode = 'kana';
          s.romajiNudgeDismissed = true;
          if (typeof s.romajiDroppedAtGraduated !== 'number') {
            s.romajiDroppedAtGraduated = Object.values(this.state.progress || {}).filter(r => r?.graduated).length;
          }
        }
        this.saveState();
        this.toast(s.hideRomaji ? 'Romaji hidden — Kana-only mode ON.' : 'Romaji hints re-enabled.');
      });
      body.querySelector('#set-unspaced')?.addEventListener('change', (e) => {
        s.unspacedReading = e.target.checked; this.saveState();
      });
      body.querySelector('#set-choice-emojis')?.addEventListener('change', (e) => {
        s.showChoiceEmojis = e.target.checked; this.saveState();
      });
      body.querySelector('#set-kata-lane')?.addEventListener('change', (e) => {
        s.katakanaLane = e.target.checked; this.saveState();
      });
      body.querySelector('#set-sfx')?.addEventListener('change', (e) => {
        s.sfxEnabled = e.target.checked; audio.sfxEnabled = s.sfxEnabled; this.saveState();
      });
      body.querySelector('#set-haptics')?.addEventListener('change', (e) => {
        s.hapticsEnabled = e.target.checked; audio.hapticsEnabled = s.hapticsEnabled; this.saveState();
      });
      body.querySelector('#btn-save-key')?.addEventListener('click', () => {
        store.setLocalApiKey(body.querySelector('#set-api-key')?.value || '');
        this.toast('Saved API key locally on this device.');
      });
      body.querySelector('#btn-test-chime')?.addEventListener('click', () => audio.chime('join'));
      body.querySelector('#btn-test-voice')?.addEventListener('click', async () => {
        await audio.speak('みず', { apiKey: this.getApiKey() });
        const d = body.querySelector('#audio-diag');
        if (d) d.textContent = `Engine: ${audio.lastEngine}${audio.lastError ? ' · ' + audio.lastError : ''}`;
      });

      body.querySelector('#btn-copy-sync')?.addEventListener('click', async () => {
        const code = store.exportSyncCode(this.state);
        this.state.lastBackupAt = Date.now();
        await this.saveState();
        try {
          await navigator.clipboard.writeText(code);
          this.toast('Sync Code copied! Paste it on your other device.');
        } catch (_) {
          const box = body.querySelector('#sync-paste-box');
          const ta = body.querySelector('#sync-code-input');
          box.hidden = false;
          ta.value = code;
          ta.select();
          this.toast('Select & copy the Sync Code below.');
        }
      });

      body.querySelector('#btn-paste-sync')?.addEventListener('click', () => {
        const box = body.querySelector('#sync-paste-box');
        box.hidden = !box.hidden;
      });

      body.querySelector('#btn-apply-sync')?.addEventListener('click', async () => {
        try {
          const code = body.querySelector('#sync-code-input')?.value || '';
          this.state = store.importSyncCode(code);
          this.rebuildDictionary();
          refillActiveBucket(this.state, this.dictionary);
          this.applyTheme();
          this.syncBenchTrackers();
          this.lastReceipt = null;
          await this.saveState();
          this.toast('Progress synced cleanly!');
          this.renderDrawer();
        } catch (err) {
          this.toast('Sync failed: ' + err.message);
        }
      });

      body.querySelector('#btn-export-json')?.addEventListener('click', async () => {
        this.state.lastBackupAt = Date.now();
        await this.saveState();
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
          this.rebuildDictionary();
          refillActiveBucket(this.state, this.dictionary);
          this.applyTheme();
          this.syncBenchTrackers();
          this.lastReceipt = null;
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
      body.querySelector('#btn-copy-snapshot')?.addEventListener('click', async () => {
        const snap = buildTelemetrySnapshot(this.state, this.dictionary, APP_VERSION);
        const line = JSON.stringify(snap);
        try {
          await navigator.clipboard.writeText(line);
          this.toast('Telemetry JSONL snapshot copied!');
        } catch {
          window.prompt('Copy Telemetry JSONL line:', line);
        }
      });
      body.querySelector('#btn-self-test')?.addEventListener('click', () => {
        const log = body.querySelector('#self-test-log');
        log.hidden = false;
        log.textContent = this.runSelfTest();
      });
      body.querySelector('#btn-force-update')?.addEventListener('click', async () => {
        const bustUrl = `${location.origin}${location.pathname}?u=${Date.now()}`;
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          }
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => r.unregister()));
          }
          location.replace(bustUrl);
        } catch (_) {
          location.replace(bustUrl);
        }
      });
      body.querySelector('#btn-reset-progress')?.addEventListener('click', async () => {
        const ok = window.confirm('Reset all Tsugi progress and Active 12 back to Rank #1?\n\nTip: Tap Cancel and Export JSON first if you want a backup. Your optional Gemini API key will be kept.');
        if (!ok) return;
        const keepSettings = { ...this.state.settings };
        this.state = createDefaultState();
        this.state.settings = keepSettings;
        this.rebuildDictionary();
        refillActiveBucket(this.state, this.dictionary);
        this.syncBenchTrackers();
        this.lastReceipt = null;
        this.sessionTracker = null;
        await this.saveState();
        this.toast('Progress reset cleanly to Rank #1–#12.');
        this.renderDrawer();
      });
    }
  }

  runSelfTest() {
    const checks = [];
    const testDict = this.allPacksDictionary?.length ? this.allPacksDictionary : this.dictionary;
    const assert = (name, ok, detail = '') => checks.push(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);

    assert('Dictionary loaded', this.dictionary.length >= 500, `${this.dictionary.length} entries`);
    assert('Structural schematics & verified links', (this.notesData?.notes?.length || 0) === 30 && this.notesData.externalResources?.youtubeChannel?.includes('UCkdmU8hGK4Fg3LghTVtKltQ'), '30 schematics (Core 1-20 + Stage 4-5 21-30)');
    assert('Active 12 populated', this.state.activeIds.length === 12, `${this.state.activeIds.length} active`);
    assert('Mora parser (きゃ/っ/ー)', parseMorae('コーヒー').length === 4 && parseMorae('がっこう').length === 4);

    const eatW = testDict.find(w => w.kana === 'たべる');
    const goW = testDict.find(w => w.kana === 'いく');
    const readW = testDict.find(w => w.kana === 'よむ');
    const eatNeg = conjugateVerb(eatW, 'negative', false);
    const eatPol = conjugateVerb(eatW, 'negative', true);
    const goPastPol = conjugateVerb(goW, 'past', true);
    const readTe = conjugateVerb(readW, 'te_iru', false);
    assert('Plain & Polite verb engine', eatNeg?.jp === '食べない' && eatPol?.jp === '食べません' && goPastPol?.jp === '行きました' && readTe?.stem === '読んで', `${eatPol?.jp} / ${goPastPol?.jp}`);

    const mockPuzzle = {
      expectedSequence: ['カフェ', 'で', '本', 'を', '読む'],
      tokens: [{ surface: 'カフェ' }, { surface: 'で' }, { surface: '本' }, { surface: 'を' }, { surface: '読む' }]
    };
    const reordered = validateWeaverBuild([{ surface: '本' }, { surface: 'を' }, { surface: 'カフェ' }, { surface: 'で' }, { surface: '読む' }], mockPuzzle);
    const badOrder = validateWeaverBuild([{ surface: '読む' }, { surface: 'カフェ' }, { surface: 'で' }, { surface: '本' }, { surface: 'を' }], mockPuzzle);
    assert('Flexible Clause Weaver validator', reordered.valid === true && badOrder.valid === false, 'Permutations OK');

    const bulk = parseBulkWords('さくら, 桜, cherry blossom, noun\nテスト, test', 501);
    assert('Bulk CSV/Paste importer', bulk.added.length === 2 && bulk.added[0].kanji === '桜', `${bulk.added.length} parsed`);

    const roundTrip = store.importSyncCode(store.exportSyncCode(this.state));
    assert('Sync Code round-trip', roundTrip.activeIds.length === this.state.activeIds.length, 'TSUGI1 OK');

    const eatPot = conjugateVerb(eatW, 'potential', false);
    const readPot = conjugateVerb(readW, 'potential', true);
    const rubyToks = parseRubyTokens('今[いま] から 行く[いく] よ');
    assert('Stage 4 Potential & Ruby Exchange tokens', eatPot?.jp === '食べられる' && readPot?.jp === '読めます' && rubyToks[0]?.kana === 'いま', `${eatPot?.jp} / ${readPot?.jp}`);

    const samplePool = testDict.slice(0, 45);
    let weaverSolvable = true;
    for (let i = 0; i < 30; i++) {
      const puz = buildWeaverPuzzle(samplePool, testDict);
      const avail = new Set([...puz.wordTiles.map(w => w.kanji), ...puz.particles]);
      if (!puz.expectedSequence.every(s => avail.has(s))) { weaverSolvable = false; break; }
      const v = validateWeaverBuild(puz.expectedSequence.map(s => ({ surface: s })), puz);
      if (!v.valid) { weaverSolvable = false; break; }
    }
    const simState = createDefaultState();
    simState.activeIds = [eatW.id];
    const r1 = recordAttempt(simState, testDict, eatW.id, 'sound', { correct: true, responseMs: 1200 });
    recordAttempt(simState, testDict, eatW.id, 'kanji', { correct: true, responseMs: 1500 });
    const simRec = simState.progress[eatW.id];
    assert('Weaver 30x solvability & FSRS cross-credit', weaverSolvable && !r1.graduated && simRec.axes.meaning.reps >= 1, '30/30 solvable · no 1-rep grad');

    // Check #13: Kana-mode graduation non-deadlock & weakestAxis guard
    const kanaState = createDefaultState();
    kanaState.settings.scriptMode = 'kana';
    kanaState.activeIds = [eatW.id];
    recordAttempt(kanaState, testDict, eatW.id, 'sound', { correct: true, responseMs: 1400 });
    recordAttempt(kanaState, testDict, eatW.id, 'meaning', { correct: true, responseMs: 1400 });
    const kAxis = weakestAxis(eatW, kanaState.progress[eatW.id], 'kana');
    recordAttempt(kanaState, testDict, eatW.id, 'sound', { correct: true, responseMs: 1400 });
    const kanaGrad = recordAttempt(kanaState, testDict, eatW.id, 'meaning', { correct: true, responseMs: 1400 });
    assert('Kana-mode graduation (zero deadlock)', kAxis !== 'kanji' && kanaGrad.graduated === true, 'Graduates cleanly');

    // Check #14: Smart Clause Weaver Hint after valid carriage reordering (zero duplicates!)
    const hintAfterReorder = getNextWeaverHint([{ surface: '本' }, { surface: 'を' }], mockPuzzle);
    assert('Smart Weaver Hint (post-reorder)', hintAfterReorder.token?.surface === 'カフェ' && !hintAfterReorder.mismatch, `Next → ${hintAfterReorder.token?.surface}`);

    // Check #15: Pulse Sweep fallback when < 4 seen words + persisted default scope
    const freshPulse = createDefaultState();
    freshPulse.activeIds = testDict.slice(0, 12).map(w => w.id);
    const sweepFallback = selectPulseWord(freshPulse, testDict, 'sweep');
    assert('Pulse Sweep fallback (<4 seen)', freshPulse.settings.pulsePoolScope === 'bench' && sweepFallback.fellBack === true && sweepFallback.effectiveScope === 'bench', 'Falls back to Bench');

    // Check #16: Pulse Sweep weighted selection with >= 4 seen/graduated words
    const sweepState = createDefaultState();
    sweepState.activeIds = testDict.slice(0, 12).map(w => w.id);
    const seenSlice = testDict.slice(0, 5);
    for (const sw of seenSlice) {
      const rec = createWordRecord(sw.id);
      rec.graduated = true;
      rec.axes.meaning.reps = 2;
      rec.axes.meaning.s = 1.5;
      sweepState.progress[sw.id] = rec;
    }
    const sweepPick = selectPulseWord(sweepState, testDict, 'sweep', Date.now(), () => 0.42);
    assert('Pulse Sweep weighted pool (>=4 seen)', !sweepPick.fellBack && sweepPick.effectiveScope === 'sweep' && seenSlice.some(w => w.id === sweepPick.word.id), `Picked #${sweepPick.word.rank} ${sweepPick.word.kanji}`);

    // Check #17: SVG Pitch Accent Contour renderer
    const pSvg0 = renderPitchHTML('にほんご', 0);
    const pSvg2 = renderPitchHTML('たべる', 2);
    assert('SVG Pitch Accent contour', pSvg0.includes('<svg') && pSvg0.includes('<path') && pSvg2.includes('is-drop'), 'Heiban + Nakadaka SVG OK');

    // Check #18: 5-Band coverage & 500-word Progress Diagnostics
    const bandsCheck = getBandCoverage(this.state, this.allPacksDictionary, 'freq-1', this.installedPacks);
    const diagCheck = getProgressDiagnostics(this.state, this.allPacksDictionary, Date.now(), 'freq-1');
    assert('5-Band & 500-word diagnostics', bandsCheck.length === 5 && diagCheck.heatmap.length === 500 && typeof diagCheck.axisBalance.sound === 'number', `5 bands · ${diagCheck.heatmap.length} cells`);

    // Check #19: Auto-tracked Cure Dolly Pattern Log (solvedLessons)
    const mechState = createDefaultState();
    recordLessonSolved(mechState, 3, false);
    const l3 = recordLessonSolved(mechState, 3, true);
    assert('Cure Dolly Pattern Log tracker', l3.count === 2 && l3.unassisted === 1 && mechState.solvedLessons['3'].unassisted === 1, 'L3: 2× seen, 1× clean');

    // Check #20: Visual style & Seen-count heatmap accounting
    const seenState = createDefaultState();
    seenState.activeIds = testDict.slice(0, 12).map(w => w.id);
    const extraW = testDict[20];
    const extraRec = createWordRecord(extraW.id);
    extraRec.axes.sound.reps = 1;
    seenState.progress[extraW.id] = extraRec;
    const seenDiag = getProgressDiagnostics(seenState, testDict);
    assert('Heatmap Seen accounting & UI styles', seenDiag.counts.seen === 1 && seenDiag.counts.active === 12 && ['editorial', 'braun', 'transit', 'classic'].includes(document.documentElement.dataset.uiStyle), `seen:1 · style:${document.documentElement.dataset.uiStyle}`);

    // Check #21: Engine Shift morphological distractors (4 unique choices containing exact target)
    const shiftPack = buildVerbShiftChoices(readW, 'past', false);
    const shiftSet = new Set(shiftPack?.choices || []);
    assert('Engine Shift morphological choices', shiftPack?.correct?.jp === '読んだ' && shiftSet.size === 4 && shiftSet.has('読んだ'), `${shiftPack?.choices?.join(' / ')}`);

    // Check #22: Unspaced Slicer 15x cut-index & re-join accuracy
    let slicerOk = true;
    for (let i = 0; i < 15; i++) {
      const sp = buildSlicerPuzzle(samplePool, testDict, { polite: i % 2 === 1 });
      if (sp.chunks.length < 2 || sp.cutIndices.length !== sp.chunks.length - 1) { slicerOk = false; break; }
      let prev = 0;
      const rebuilt = [];
      for (const cut of sp.cutIndices) {
        rebuilt.push(sp.chars.slice(prev, cut).join(''));
        prev = cut;
      }
      rebuilt.push(sp.chars.slice(prev).join(''));
      if (rebuilt.join('') !== sp.unspaced || rebuilt.some((c, idx) => c !== sp.chunks[idx].surface)) {
        slicerOk = false;
        break;
      }
    }
    assert('Unspaced Slicer 15x boundary math', slicerOk, '15/15 exact cuts');

    // Check #23: Sound Decode tile deduplication (zero duplicate kana/romaji/kanji '一' on スプーン & コップ)
    const spoonTiles = buildSoundTiles('スプーン', 10);
    const cupTiles = buildSoundTiles('コップ', 10);
    const tilesUnique = (arr) => new Set(arr.map(t => t.kana)).size === arr.length && new Set(arr.map(t => t.romaji)).size === arr.length && arr.every(t => t.kana !== '一');
    assert('Sound Decode zero duplicate glyphs', tilesUnique(spoonTiles) && tilesUnique(cupTiles), `スプーン:${spoonTiles.length} · コップ:${cupTiles.length}`);

    // Check #24: Yoon pitch contour width prevents wrap on きょう
    const kyouPitch = renderPitchHTML('きょう', 1);
    assert('Yoon pitch contour wide step', kyouPitch.includes('--mora-step:28px') && kyouPitch.includes('きょ'), 'きょう → 28px step');

    // Check #25: Demonstrative gloss guard (never "This that over there...")
    const areW = testDict.find(w => w.kana === 'あれ');
    const iiW = testDict.find(w => w.kana === 'いい');
    let demClean = true;
    if (areW && iiW) {
      for (let i = 0; i < 12; i++) {
        const cl = buildClauseFromWords([areW, iiW], [areW, iiW], testDict);
        if (/^This (this|that)/i.test(cl.english || '')) { demClean = false; break; }
      }
    }
    assert('Demonstrative gloss guard', demClean, 'No "This that..." duplication');

    // Check #26: Truncated TSUGI1 import returns friendly recovery message
    let truncMsg = '';
    try {
      store.importSyncCode('TSUGI1:eyJ2IjoxLCJzIjp7InByb2dyZXNzIjp7ImF');
    } catch (e) {
      truncMsg = e.message || '';
    }
    assert('Truncated TSUGI1 friendly guard', /truncated|Export JSON/i.test(truncMsg) && !/atob/i.test(truncMsg), 'Friendly Export JSON hint');

    // Check #27: Telemetry JSONL snapshot (reps, totalLapses, medianMs, axisSpread)
    const telState = createDefaultState();
    telState.activeIds = testDict.slice(0, 3).map(w => w.id);
    const tr0 = createWordRecord(telState.activeIds[0]);
    tr0.axes.sound = { s: 1.8, d: 5, reps: 2, lapses: 1, last: Date.now(), avgMs: 2000 };
    const tr1 = createWordRecord(telState.activeIds[1]);
    tr1.axes.meaning = { s: 0.9, d: 5, reps: 1, lapses: 0, last: Date.now(), avgMs: 4000 };
    const tr2 = createWordRecord(telState.activeIds[2]);
    tr2.axes.kanji = { s: 0.9, d: 5, reps: 3, lapses: 2, last: Date.now(), avgMs: 9000 };
    telState.progress[telState.activeIds[0]] = tr0;
    telState.progress[telState.activeIds[1]] = tr1;
    telState.progress[telState.activeIds[2]] = tr2;
    const telSnap = buildTelemetrySnapshot(telState, testDict, APP_VERSION);
    const telOk = telSnap.reps.sound === 2 && telSnap.reps.meaning === 1 && telSnap.reps.kanji === 3 &&
      telSnap.totalLapses === 3 && telSnap.medianMs === 4000 && typeof telSnap.axisSpread === 'number';
    assert('Telemetry JSONL stats (reps/lapses/medianMs)', telOk, `reps:${telSnap.reps.sound}/${telSnap.reps.meaning}/${telSnap.reps.kanji} · med:${telSnap.medianMs}ms · lapses:${telSnap.totalLapses}`);

    // Check #28: Daily snapshot auto-checkpointing (same-day upsert + multi-day preservation)
    const dsState = createDefaultState();
    dsState.activeIds = testDict.slice(0, 3).map(w => w.id);
    const dsDay1 = Date.UTC(2026, 11, 25, 16, 0, 0);
    const dsDay1Later = Date.UTC(2026, 11, 25, 20, 0, 0);
    const dsDay2 = Date.UTC(2026, 11, 27, 16, 0, 0);
    recordDailySnapshot(dsState, testDict, APP_VERSION, dsDay1);
    recordDailySnapshot(dsState, testDict, APP_VERSION, dsDay1Later);
    recordDailySnapshot(dsState, testDict, APP_VERSION, dsDay2);
    const dsOk = dsState.dailySnapshots.length === 2 && dsState.dailySnapshots[0].day !== dsState.dailySnapshots[1].day;
    assert('Daily snapshot upsert & multi-day log', dsOk, `${dsState.dailySnapshots.length} distinct days logged`);

    // Check #29: Weakest-Axis Mode Nudge (grammar -> weaver, kana skips kanji, balanced -> null)
    const nudgeState = createDefaultState();
    nudgeState.activeIds = testDict.slice(0, 3).map(w => w.id);
    for (const id of nudgeState.activeIds) {
      const rec = createWordRecord(id);
      rec.axes.meaning = { s: 1.8, d: 5, reps: 5, lapses: 0, last: Date.now(), avgMs: 2500 };
      rec.axes.sound = { s: 1.2, d: 5, reps: 4, lapses: 0, last: Date.now(), avgMs: 2500 };
      rec.axes.kanji = { s: 1.0, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 2500 };
      rec.axes.grammar = { s: 0.2, d: 5, reps: 2, lapses: 2, last: Date.now(), avgMs: 4000 };
      nudgeState.progress[id] = rec;
    }
    const nudgeRes = getWeakestAxisNudge(nudgeState, testDict);
    const balState = createDefaultState();
    balState.activeIds = testDict.slice(0, 3).map(w => w.id);
    const balRes = getWeakestAxisNudge(balState, testDict);
    const nudgeOk = nudgeRes?.axis === 'grammar' && nudgeRes?.mode === 'weaver' && balRes === null;
    assert('Weakest-axis mode nudge & balance guard', nudgeOk, nudgeRes ? `${nudgeRes.axis} → ${nudgeRes.mode} (spread ${nudgeRes.spread})` : 'failed');

    // Check #30: Session Receipt delta & <3 attempt suppression
    const rcptStart = {
      graduated: 10, axisSpread: 50, totalReps: 100, totalLapses: 10, clausesBuilt: 5,
      axes: { sound: 30, meaning: 60, kanji: 20, grammar: 10 },
      reps: { sound: 25, meaning: 40, kanji: 20, grammar: 15 },
      axisLapses: { sound: 2, meaning: 1, kanji: 1, grammar: 6 }
    };
    const rcptTiny = { ...rcptStart, totalReps: 102 };
    const rcptEnd = {
      graduated: 11, axisSpread: 44, totalReps: 104, totalLapses: 11, clausesBuilt: 7,
      axes: { sound: 30, meaning: 60, kanji: 20, grammar: 16 },
      reps: { sound: 25, meaning: 40, kanji: 20, grammar: 19 },
      axisLapses: { sound: 2, meaning: 1, kanji: 1, grammar: 7 }
    };
    const rcptSuppressed = computeSessionReceipt(rcptStart, rcptTiny, { modes: ['weaver'] });
    const rcptValid = computeSessionReceipt(rcptStart, rcptEnd, { modes: ['weaver'], durationSec: 95 });
    const rcptOk = rcptSuppressed === null && rcptValid?.attemptsDelta === 5 && rcptValid?.burstAccuracy === 80 &&
      rcptValid?.clausesDelta === 2 && rcptValid?.gradDelta === 1 && rcptValid?.axesMoved?.[0]?.axis === 'grammar';
    assert('Session Receipt delta & <3 guard', rcptOk, rcptValid ? `${rcptValid.attemptsDelta} reps · ${rcptValid.burstAccuracy}% acc` : 'failed');

    // Check #31: Clause Weaver tiered hint cue & anti-abuse FSRS credit contract (BUG-07)
    const partCue = describeWeaverCue({ surface: 'で', role: 'particle' });
    const engCue = describeWeaverCue({ surface: '読む', role: 'engine', word: readW });
    const cwClean = resolveWeaverCredit({ hintsUsed: 0, cueUsed: false, revealed: false, mistakes: 0 });
    const cwCued = resolveWeaverCredit({ hintsUsed: 0, cueUsed: true, revealed: false, mistakes: 0 });
    const cwAssisted = resolveWeaverCredit({ hintsUsed: 1, cueUsed: true, revealed: false, mistakes: 0 });
    const cwRevealed = resolveWeaverCredit({ hintsUsed: 1, cueUsed: true, revealed: true, mistakes: 0 });
    const cwAntiAbuseOk = partCue.kind === 'particle' && !partCue.text.includes('で') && engCue.kind === 'word' &&
      cwClean.mode === 'clean' && !cwClean.peeked && cwClean.unassistedLesson === true &&
      cwCued.mode === 'cued' && cwCued.effectiveMistakes >= 1 && !cwCued.peeked &&
      cwAssisted.mode === 'assisted' && cwAssisted.peeked === true && cwAssisted.unassistedLesson === false &&
      cwRevealed.mode === 'revealed' && !cwRevealed.creditPositive && !cwRevealed.incrementClauses && !cwRevealed.recordLesson && cwRevealed.logRevealLapse;
    assert('Weaver anti-abuse hint cue & credit cap', cwAntiAbuseOk, 'Cue → 1-tile Hard cap → 0-credit Reveal');

    // Check #32: Clause Weaver graduated anchor blend & anti-repeat filter (BUG-08)
    const blendState = createDefaultState();
    blendState.activeIds = testDict.slice(12, 24).map(w => w.id);
    for (const gw of testDict.slice(0, 10)) {
      const gRec = createWordRecord(gw.id);
      gRec.graduated = true;
      gRec.axes.meaning.reps = 3;
      gRec.axes.meaning.s = 5;
      blendState.progress[gw.id] = gRec;
    }
    const blendedPool = buildWeaverPool(blendState, testDict, 6);
    const mockSeq = [
      { fullJp: '私 が タオル を 見る', tokens: [{ word: testDict[12], surface: 'タオル', role: 'car' }, { surface: '見る', role: 'engine' }] },
      { fullJp: '友達 が スプーン を 見る', tokens: [{ word: testDict[12], surface: 'スプーン', role: 'car' }, { surface: '見る', role: 'engine' }] },
      { fullJp: 'カフェ で 本 を 読む', tokens: [{ word: testDict[12], surface: '本', role: 'car' }, { surface: '読む', role: 'engine' }] }
    ];
    let seqIdx = 0;
    const pickedDiverse = selectDiverseWeaverPuzzle(() => mockSeq[seqIdx++ % mockSeq.length], {
      recentClauses: ['私 が タオル を 見る'],
      lastEngine: '見る',
      activeIds: new Set(blendState.activeIds),
      maxAttempts: 3
    });
    const diverseOk = blendedPool.length > 12 && blendedPool.length <= 18 && pickedDiverse?.fullJp === 'カフェ で 本 を 読む';
    assert('Weaver anchor blend & anti-repeat filter', diverseOk, `pool:${blendedPool.length} · avoided 見る repeat`);

    // Check #33: Smart Mode Router (Seeded bench + Rusty -> Pulse Rusty, Grammar -> Lab)
    const v2_rustyState = createDefaultState();
    v2_rustyState.activeIds = testDict.slice(10, 22).map(w => w.id);
    const v2_oldTs = Date.now() - 10 * 86400000;
    for (const aid of v2_rustyState.activeIds) {
      const ar = createWordRecord(aid);
      ar.axes.meaning = { s: 1.5, d: 5, reps: 1, lapses: 0, last: Date.now(), avgMs: 2200 };
      v2_rustyState.progress[aid] = ar;
    }
    for (const rw of testDict.slice(0, 6)) {
      const rr = createWordRecord(rw.id);
      rr.graduated = true;
      rr.axes.meaning = { s: 1.5, d: 5, reps: 3, lapses: 0, last: v2_oldTs, avgMs: 2200 };
      rr.axes.sound = { s: 1.5, d: 5, reps: 3, lapses: 0, last: v2_oldTs, avgMs: 2200 };
      v2_rustyState.progress[rw.id] = rr;
    }
    const v2_routeRusty = getSmartModeRoute(v2_rustyState, testDict);
    const v2_routeGram = getSmartModeRoute(nudgeState, testDict);
    assert('Smart Hero CTA router (Rusty & Grammar)', v2_routeRusty.mode === 'pulse' && v2_routeRusty.submode?.pulsePoolScope === 'rusty' && v2_routeGram.mode === 'lab', `${v2_routeRusty.label} | ${v2_routeGram.label}`);

    // Check #34: Total Graduated + Rusty subset accounting & Split Word vs Clause Pace (IMP-02)
    const v2_diagRusty = getProgressDiagnostics(v2_rustyState, testDict);
    const v2_paceState = createDefaultState();
    v2_paceState.activeIds = [eatW.id];
    const v2_pr = createWordRecord(eatW.id);
    v2_pr.axes.meaning = { s: 1.4, d: 5, reps: 2, lapses: 0, last: Date.now(), avgMs: 2200 };
    v2_pr.axes.grammar = { s: 0.8, d: 5, reps: 2, lapses: 0, last: Date.now(), avgMs: 11400 };
    v2_paceState.progress[eatW.id] = v2_pr;
    const v2_paceSnap = buildTelemetrySnapshot(v2_paceState, testDict, APP_VERSION);
    assert('Total Grad+Rusty & Split Word/Clause Pace', v2_diagRusty.counts.graduated === 6 && v2_diagRusty.counts.rusty === 6 && v2_paceSnap.wordMedianMs === 2200 && v2_paceSnap.clauseMedianMs === 11400, `grad:6 rusty:6 · word:2.2s clause:11.4s`);

    // Check #35: Pattern-level Grammar FSRS (IMP-03) & independent Ear Listening stats
    const v2_patState = createDefaultState();
    v2_patState.activeIds = [eatW.id];
    recordGrammarPattern(v2_patState, 7, { correct: true, responseMs: 3200, mistakes: 0 });
    recordAttempt(v2_patState, testDict, eatW.id, 'sound', { correct: true, responseMs: 1900, earMode: true });
    assert('Pattern Grammar (IMP-03) & Ear stats', (v2_patState.grammarPatterns['7']?.reps || 0) === 1 && (v2_patState.earStats?.reps || 0) === 1, 'L7 pattern + Ear tracked');

    // Check #36: Stage 5 Engine Shift forms (たら #25 & てみる #26)
    const v2_tara = conjugateVerb(readW, 'conditional', false);
    const v2_miru = conjugateVerb(eatW, 'te_miru', true);
    const v2_taraChoices = buildVerbShiftChoices(readW, 'conditional', false);
    assert('Stage 5 Engine Shift (たら / てみる)', v2_tara?.jp === '読んだら' && v2_tara?.lesson === 25 && v2_miru?.jp === '食べてみます' && v2_taraChoices?.choices?.length === 4, `${v2_tara?.jp} / ${v2_miru?.jp}`);

    // Check #37: Spotlight Context Tag & は/が pragmatic coaching in Clause Weaver
    const v2_spotPuzzle = {
      expectedSequence: ['私', 'は', 'りんご', 'を', '食べる'],
      tokens: [{ surface: '私' }, { surface: 'は' }, { surface: 'りんご' }, { surface: 'を' }, { surface: '食べる' }],
      spotlightContext: { question: 'Context: What do you eat?', targetParticle: 'は', contrastNote: 'Spotlight falls FORWARD after は.' }
    };
    const v2_swapRes = validateWeaverBuild([{ surface: '私' }, { surface: 'が' }, { surface: 'りんご' }, { surface: 'を' }, { surface: '食べる' }], v2_spotPuzzle);
    assert('は/が Spotlight Context & pragmatic note', v2_swapRes.valid === true && v2_swapRes.swappedTopic === true && /Spotlight/i.test(v2_swapRes.nuanceNote || ''), 'Swapped topic coached');

    // Check #38: True zero-mistake clean lesson counter
    const v2_cleanState = createDefaultState();
    recordLessonSolved(v2_cleanState, 6, true, false);
    const v2_l6a = v2_cleanState.solvedLessons['6'];
    recordLessonSolved(v2_cleanState, 6, true, true);
    const v2_l6b = v2_cleanState.solvedLessons['6'];
    assert('True zero-mistake clean lesson counter', v2_l6a.count === 1 && v2_l6a.clean === 0 && v2_l6b.count === 2 && v2_l6b.clean === 1, '2 practiced · 1 true clean');

    // Check #39: AFK latency cap (15s word recall / 35s clause assembly)
    const v21_wAx = updateAxis(null, 3, 95000, Date.now(), MAX_WORD_RESPONSE_MS);
    const v21_cAx = updateAxis(null, 3, 120000, Date.now(), MAX_CLAUSE_RESPONSE_MS);
    assert('AFK latency cap (15s word / 35s clause)', v21_wAx.avgMs === MAX_WORD_RESPONSE_MS && v21_cAx.avgMs === MAX_CLAUSE_RESPONSE_MS, `word:${v21_wAx.avgMs}ms · clause:${v21_cAx.avgMs}ms`);

    // Check #40: First-run intro preference defaults & hydration
    const v21_def = createDefaultState();
    const v21_rt = store.importSyncCode(store.exportSyncCode({ ...v21_def, settings: { ...v21_def.settings, introDismissed: true } }));
    assert('First-run introDismissed state hydration', v21_def.settings.introDismissed === false && v21_rt.settings.introDismissed === true, 'Default false → persists true');

    // Check #41: Homophone-safe semantics & invariant contract (花 vs 鼻, 日本, おかね, じかん)
    const hanaFlower = testDict.find(w => w.kanji === '花');
    const hanaNose = testDict.find(w => w.kanji === '鼻');
    const nihonW = testDict.find(w => w.kanji === '日本');
    const okaneW = testDict.find(w => w.kanji === 'お金');
    const jikanW = testDict.find(w => w.kanji === '時間');
    const semContractOk =
      hanaFlower?.semantics?.domain === 'tangible' &&
      hanaNose?.semantics?.domain === 'body' &&
      nihonW?.semantics?.article === 'proper' && nihonW?.semantics?.canBeDest === true &&
      okaneW?.semantics?.canBuy === false && okaneW?.semantics?.canUse === true &&
      jikanW?.semantics?.canBuy === false && jikanW?.semantics?.canHold === false && jikanW?.semantics?.canUse === false;
    assert('Homophone-safe semantics & invariants', semContractOk, '花:tangible · 鼻:body · 日本:proper');

    // Check #42: Full lexicon semantics validation (0 schema or gloss defects across all entries)
    const lexVal = validateLexiconSemantics(testDict);
    assert('Lexicon semantics validator (all entries)', lexVal.ok && lexVal.count >= 500, lexVal.ok ? `${lexVal.count} clean` : lexVal.issues[0]);

    // Check #43: 120x Clause Weaver semantic coherence fuzz test across all 500 words
    let fuzzOk = true;
    let fuzzFailMsg = '';
    const badPromptRe = /(?:\s\/\s|\((?:things|my|weather|to touch|weight|polite|intrans\.)\)|\bthe Japan\b|\b(?:a|an) (?:glasses(?!\s+case)|clothes|shoes|chopsticks|vegetables|earphones|water|coffee|bread|ramen|rice(?!\s+ball|bowl|\s+bowl)|money|time|Japanese|English)\b|\b(?:buy|hold) (?:time|money|word|name|Japanese|English|sun|moon|train|airplane)\b|\buse (?:time|name|word|Japanese|English)\b|\bThis is (?:time|money|name|word)\b|\bat the train(?!\s+station)\b)/i;
    for (let i = 0; i < 120; i++) {
      const start = (i * 11) % Math.max(1, testDict.length - 12);
      const bench = testDict.slice(start, start + 12);
      const puz = buildWeaverPuzzle(bench, testDict);
      if (!puz?.english || badPromptRe.test(puz.english)) {
        fuzzOk = false;
        fuzzFailMsg = puz?.english || 'empty';
        break;
      }
    }
    assert('Clause Weaver 120x semantic fuzz check', fuzzOk, fuzzOk ? '120/120 coherent' : `Leak: ${fuzzFailMsg}`);

    // Check #44: Tap-to-inspect Japanese word linker
    const linkSample = linkifyJapaneseWordsHTML('カフェで読む / 買わない / 部屋にある / 読んだ', testDict);
    const linkOk =
      linkSample.includes('data-inspect-word="w_054"') &&
      linkSample.includes('data-inspect-word="w_019"') &&
      linkSample.includes('data-inspect-word="w_021"') &&
      linkSample.includes('data-inspect-word="w_153"') &&
      linkSample.includes('data-inspect-word="w_015"') &&
      !linkSample.includes('data-inspect-word="w_294"');
    assert('Tap-to-inspect Japanese word linker', linkOk, 'カフェ·読む·買わない·部屋·ある linked · に safe');

    // Check #45: Token-to-word resolver handles direct words & conjugated surfaces
    const tokRead = findWordForToken({ surface: '読みます', kana: 'よみます' }, testDict);
    const tokBeer = findWordForToken({ surface: 'ビール', kana: 'ビール' }, testDict);
    assert('Token-to-word inspect resolver', tokRead?.id === 'w_019' && tokBeer?.id === 'w_310', `${tokRead?.kanji} · ${tokBeer?.kanji}`);

    // Check #46: Switchyard 60x multi-family contrast & circuit-debug invariant check
    let swOk = true;
    let swFail = '';
    const fams = SWITCHYARD_FAMILIES.map(f => f.id).filter(id => id !== 'all');
    for (let i = 0; i < 60; i++) {
      const fam = fams[i % fams.length];
      const start = (i * 13) % Math.max(1, testDict.length - 12);
      const bench = testDict.slice(start, start + 12);
      const puz = buildSwitchyardPuzzle(bench, testDict, { polite: i % 2 === 1, family: fam });
      const hasAns = puz?.choices?.some(c => (puz.answer.isDeletion && c.isDeletion) || (!puz.answer.isDeletion && c.surface === puz.answer.surface));
      if (!puz || puz.faultIndex < 0 || puz.faultIndex >= puz.tokens.length || !hasAns || !puz.targetEnglish || puz.beforeJp === puz.afterJp) {
        swOk = false;
        swFail = `${fam}:${puz?.beforeJp || 'null'}`;
        break;
      }
    }
    assert('Switchyard 60x contrast & blind-switch engine', swOk, swOk ? '60/60 across all 6 families' : swFail);

    // Check #47: Multi-pack canonical lexicon merger
    const packTest = mergeLexiconPacks([
      { id: 'p1', rankOffset: 0, words: [{ id: 't_1', rank: 1, kana: 'ほん', kanji: '本', meaning: 'book', pos: 'noun', tags: ['readable', 'object'] }] },
      { id: 'p2', rankOffset: 500, words: [
        { id: 't_1', rank: 1, kana: 'ほん', kanji: '本', meaning: 'duplicate', pos: 'noun', tags: ['object'] },
        { id: 't_501', rank: 1, kana: 'ねこ', kanji: '猫', meaning: 'cat', pos: 'noun', tags: ['animate'] }
      ] }
    ], []);
    const packOk = packTest.words.length === 2 && packTest.duplicateIds.includes('t_1') && packTest.words[1].rank === 501 && packTest.words[0].pack === 'p1';
    assert('Multi-pack lexicon merger & ID-collision guard', packOk, `merged:${packTest.words.length} · deduped:${packTest.duplicateIds.length}`);

    // Check #48: Multi-pack manifest loaded all 4 Dictionary Packs cleanly
    const packIdsLoaded = (this.installedPacks || []).map(p => p.id);
    const hasAll4 = packIdsLoaded.includes('freq-1') && packIdsLoaded.includes('jlpt-n5') && packIdsLoaded.includes('freq-2') && packIdsLoaded.includes('joinery-glue');
    assert('4 Dictionary Packs installed (Freq 1 · N5 · Freq 2 · Glue)', hasAll4, `${packIdsLoaded.join(', ')} (${this.allPacksDictionary.length} unique)`);

    // Check #49: Cross-pack canonical lexeme linking
    const nekoCan = this.allPacksDictionary.find(w => w.kanji === '猫' && w.kana === 'ねこ');
    const hanaFlw = this.allPacksDictionary.find(w => w.kanji === '花' && w.kana === 'はな');
    const hanaNos = this.allPacksDictionary.find(w => w.kanji === '鼻' && w.kana === 'はな');
    const linkCrossOk =
      nekoCan?.packs?.includes('freq-1') && nekoCan?.packs?.includes('jlpt-n5') &&
      nekoCan?.packMemberships?.['freq-1']?.prefix === '#' &&
      nekoCan?.packMemberships?.['jlpt-n5']?.prefix === 'N5 #' &&
      hanaFlw && hanaNos && hanaFlw.id !== hanaNos.id;
    assert('Cross-pack canonical linking & homophone isolation', linkCrossOk, `猫: ${getWordAllPackBadges(nekoCan).join(' / ')}`);

    // Check #50: Pack-scoped Active 12 switching
    const swPackState = createDefaultState();
    swPackState.settings.activePacks = ['freq-1', 'jlpt-n5'];
    swPackState.settings.activePackScope = 'freq-1';
    refillActiveBucket(swPackState, this.allPacksDictionary, 'freq-1');
    const firstId = swPackState.activeIds[0];
    swPackState.progress[firstId] = { ...createWordRecord(firstId), graduated: true };
    switchPackScope(swPackState, this.allPacksDictionary, 'jlpt-n5');
    const n5WordsSet = new Set(getWordsForPackScope(this.allPacksDictionary, ['freq-1', 'jlpt-n5'], 'jlpt-n5').map(w => w.id));
    const n5BenchOk = swPackState.activeIds.length === 12 && swPackState.activeIds.every(id => n5WordsSet.has(id) && id !== firstId);
    assert('Scoped Active 12 bench (N5 auto-credits Freq 1)', n5BenchOk, `N5 bench: ${swPackState.activeIds.length} ungraduated N5 words`);

    // Check #51: Full 3-pack Schema v2 validation
    const all3Val = validateLexiconSemantics(this.allPacksDictionary);
    assert('Full 3-pack Schema v2 validation', all3Val.ok && all3Val.count >= 1100, all3Val.ok ? `${all3Val.count} unique entries clean` : all3Val.issues[0]);

    // Check #52: Per-pack coverage & diagnostics isolation
    const f1Diag = getProgressDiagnostics(swPackState, this.allPacksDictionary, Date.now(), 'freq-1');
    const n5Diag = getProgressDiagnostics(swPackState, this.allPacksDictionary, Date.now(), 'jlpt-n5');
    const f2Diag = getProgressDiagnostics(swPackState, this.allPacksDictionary, Date.now(), 'freq-2');
    const paneCountsOk = f1Diag.heatmap.length === 500 && n5Diag.heatmap.length >= 690 && f2Diag.heatmap.length === 500;
    assert('Per-pack pane isolation (Freq 1 · N5 · Freq 2)', paneCountsOk, `F1:${f1Diag.heatmap.length} · N5:${n5Diag.heatmap.length} · F2:${f2Diag.heatmap.length}`);

    // Check #53: Compound 〜する irregular verbs conjugate across all 6 Engine Shift steps
    const kakuninW = this.allPacksDictionary.find(w => w.kanji === '確認する');
    const kakNeg = kakuninW ? conjugateVerb(kakuninW, 'negative', false) : null;
    const kakPot = kakuninW ? conjugateVerb(kakuninW, 'potential', true) : null;
    const kakTara = kakuninW ? conjugateVerb(kakuninW, 'conditional', false) : null;
    const kakMiru = kakuninW ? conjugateVerb(kakuninW, 'te_miru', false) : null;
    const kakChoices = kakuninW ? buildVerbShiftChoices(kakuninW, 'past', false) : null;
    const suruCompOk =
      kakNeg?.jp === '確認しない' &&
      kakPot?.jp === '確認できます' &&
      kakTara?.jp === '確認したら' &&
      kakMiru?.jp === '確認してみる' &&
      kakChoices?.correct?.jp === '確認した' &&
      new Set(kakChoices?.choices || []).size === 4;
    assert('Compound 〜する 6-step Engine Shift & choices', suruCompOk, `${kakNeg?.jp} · ${kakPot?.jp} · ${kakTara?.jp}`);

    // Check #54: Large fixtures/appliances excluded from shop canBuy
    const reizoukoW = this.allPacksDictionary.find(w => w.kanji === '冷蔵庫');
    const fixClean = reizoukoW && reizoukoW.semantics?.canBuy === false && reizoukoW.semantics?.canExistInRoom === true;
    assert('Large fixture canBuy guard (冷蔵庫)', fixClean, 'canBuy:false · canExistInRoom:true');

    // Check #55: Mixed hiragana/katakana ん/ン Sound Decode solvability
    const mixOk = ['でんきスタンド', 'でんしレンジ'].every(rawK => {
      const morae = parseMorae(rawK);
      const tiles = buildSoundTiles(rawK, 10);
      return morae.every(m => tiles.some(t => matchesMoraTile(t.kana, m)));
    });
    assert('Mixed ん/ン Sound Decode solvability', mixOk, 'でんきスタンド · でんしレンジ 100% solvable');

    // Check #56: Solo Freq 2 grammar resilience
    const f2OnlyWords = getWordsForPackScope(testDict, ['freq-2'], 'freq-2');
    const f2Bench = f2OnlyWords.slice(0, 12);
    let f2SoloOk = f2Bench.length === 12;
    for (let i = 0; i < 20 && f2SoloOk; i++) {
      const wp = buildWeaverPuzzle(f2Bench, testDict);
      const swp = buildSwitchyardPuzzle(f2Bench, testDict, { polite: i % 2 === 1 });
      const slp = buildSlicerPuzzle(f2Bench, testDict, { polite: i % 2 === 0 });
      if (!wp?.english || !swp?.targetEnglish || !slp?.chunks?.length) f2SoloOk = false;
    }
    assert('Solo Freq 2 grammar resilience (glue fallback)', f2SoloOk, '20x Weaver·Switchyard·Slicer OK');

    // Check #57: Focus Pulse Sweep strictly respects active pack pane
    const paneSweepState = createDefaultState();
    paneSweepState.settings.activePacks = ['freq-1', 'jlpt-n5', 'freq-2'];
    paneSweepState.settings.activePackScope = 'freq-2';
    const f1Seed = getWordsForPackScope(testDict, ['freq-1'], 'freq-1').slice(0, 5);
    const f2Seed = getWordsForPackScope(testDict, ['freq-2'], 'freq-2').slice(0, 5);
    paneSweepState.activeIds = f2Seed.map(w => w.id);
    for (const sw of [...f1Seed, ...f2Seed]) {
      const rec = createWordRecord(sw.id);
      rec.graduated = true;
      rec.axes.meaning.reps = 2;
      rec.axes.meaning.s = 1.4;
      paneSweepState.progress[sw.id] = rec;
    }
    const f2OnlySet = new Set(f2Seed.map(w => w.id));
    let sweepPaneOk = true;
    for (let i = 0; i < 10; i++) {
      const pickRes = selectPulseWord(paneSweepState, testDict, 'sweep', Date.now(), () => (i + 0.3) / 10);
      if (pickRes.fellBack || !f2OnlySet.has(pickRes.word?.id)) { sweepPaneOk = false; break; }
    }
    assert('Focus Pulse Sweep pack-pane isolation', sweepPaneOk, 'Freq 2 Sweep excludes Freq 1');

    // Check #58: Pack-local badge formatting & manual pin persistence in packBenches
    const nekoB = testDict.find(w => w.kanji === '猫' && w.kana === 'ねこ');
    const pinState = createDefaultState();
    pinState.settings.activePacks = ['freq-1', 'jlpt-n5'];
    pinState.settings.activePackScope = 'jlpt-n5';
    refillActiveBucket(pinState, testDict, 'jlpt-n5');
    const customPinWord = getWordsForPackScope(testDict, ['freq-1', 'jlpt-n5'], 'jlpt-n5')[40];
    if (customPinWord && !pinState.activeIds.includes(customPinWord.id)) {
      pinState.activeIds.pop();
      pinState.activeIds.unshift(customPinWord.id);
      pinState.packBenches['jlpt-n5'] = [...pinState.activeIds];
    }
    switchPackScope(pinState, testDict, 'freq-1');
    switchPackScope(pinState, testDict, 'jlpt-n5');
    const badgeAndPinOk =
      getWordBadgeInScope(nekoB, 'freq-1') === '#7' &&
      getWordBadgeInScope(nekoB, 'jlpt-n5').startsWith('N5 #') &&
      customPinWord && pinState.activeIds.includes(customPinWord.id);
    assert('Pack-local badges & manual pin persistence', badgeAndPinOk, `猫:${getWordBadgeInScope(nekoB, 'freq-1')}/${getWordBadgeInScope(nekoB, 'jlpt-n5')}`);

    // Check #59: v0.5.7 Legacy avgMs outlier sanitization & clamped EWMA
    const dirtyState = createDefaultState();
    const dirtyRec = createWordRecord(eatW.id);
    dirtyRec.axes.sound.avgMs = 160347;
    dirtyRec.axes.grammar.avgMs = 1888176;
    dirtyState.progress[eatW.id] = dirtyRec;
    sanitizeStateLatencies(dirtyState);
    const ewmaAfter = updateAxis({ s: 1.5, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 650000 }, 3, 12000, Date.now(), MAX_CLAUSE_RESPONSE_MS);
    assert('Legacy avgMs outlier sanitizer & clamped EWMA', dirtyRec.axes.sound.avgMs === MAX_WORD_RESPONSE_MS && dirtyRec.axes.grammar.avgMs === MAX_CLAUSE_RESPONSE_MS && ewmaAfter.avgMs <= MAX_CLAUSE_RESPONSE_MS, `sound:${dirtyRec.axes.sound.avgMs}ms · gram:${ewmaAfter.avgMs}ms`);

    // Check #60: v0.5.7 On-demand Rusty triage scope & clean fallback
    const rustyHit = selectPulseWord(v2_rustyState, testDict, 'rusty', Date.now(), () => 0.1);
    const rustyEmpty = selectPulseWord(freshPulse, testDict, 'rusty', Date.now(), () => 0.1);
    const rustyListCount = getRustyWords(v2_rustyState, testDict).length;
    assert('Focus Pulse on-demand Rusty triage & fallback', !rustyHit.fellBack && rustyHit.effectiveScope === 'rusty' && rustyListCount === 6 && rustyEmpty.fellBack && rustyEmpty.fellBackReason === 'no_rusty', `${rustyListCount} rusty queued · clean empty fallback`);

    // Check #61: v0.5.7 Smart Hero CTA seeds unseeded benches & routes high-lapse Grammar to Switchyard
    const unseededState = createDefaultState();
    unseededState.activeIds = testDict.slice(20, 32).map(w => w.id);
    const seedGrad = createWordRecord(testDict[0].id);
    seedGrad.graduated = true;
    seedGrad.axes.meaning.reps = 10;
    unseededState.progress[testDict[0].id] = seedGrad;
    const unseededRoute = getSmartModeRoute(unseededState, testDict);
    const swGrammarState = createDefaultState();
    swGrammarState.activeIds = testDict.slice(0, 3).map(w => w.id);
    swGrammarState.solvedLessons = { '10': { count: 2 }, '11': { count: 2 }, '12': { count: 2 }, '19': { count: 2 } };
    for (const id of swGrammarState.activeIds) {
      const gr = createWordRecord(id);
      gr.axes.meaning = { s: 1.8, d: 5, reps: 5, lapses: 0, last: Date.now(), avgMs: 2200 };
      gr.axes.sound = { s: 1.6, d: 5, reps: 4, lapses: 0, last: Date.now(), avgMs: 2200 };
      gr.axes.kanji = { s: 1.4, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 2200 };
      gr.axes.grammar = { s: 0.3, d: 8.5, reps: 5, lapses: 3, last: Date.now(), avgMs: 14000 };
      swGrammarState.progress[id] = gr;
    }
    const swRoute = getSmartModeRoute(swGrammarState, testDict);
    assert('Smart CTA bench seeding & Switchyard routing', unseededRoute.reason === 'unseeded_bench' && unseededRoute.mode === 'snap' && swRoute.reason === 'grammar_switchyard' && swRoute.submode?.labSubmode === 'switchyard', `${unseededRoute.reason} · ${swRoute.reason}`);

    // Check #62: v0.5.7 Post-freeze 18h warm-up buffer arming & softer Again penalty
    const wuState = createDefaultState();
    wuState.activeIds = [eatW.id];
    const wuRec = createWordRecord(eatW.id);
    wuRec.axes.meaning = { s: 2.0, d: 5.0, reps: 12, lapses: 0, last: Date.now() - WARMUP_GAP_MS - 60000, avgMs: 2200 };
    wuState.progress[eatW.id] = wuRec;
    wuState.lastActiveAt = Date.now() - WARMUP_GAP_MS - 60000;
    const armedCount = armWarmupIfNeeded(wuState);
    const wuRes = recordAttempt(wuState, testDict, eatW.id, 'meaning', { correct: false, responseMs: 3200 });
    assert('Post-freeze 18h warm-up buffer', armedCount === 5 && wuRes.warmupUsed === true && getWarmupRemaining(wuState) === 4 && !wuState.recentMisses.includes(eatW.id), `armed:${armedCount} → left:${getWarmupRemaining(wuState)}`);

    // Check #63: v0.5.7 Slip vs. Gap error taxonomy
    const stableAxis = { s: 3.2, d: 4.5, reps: 5, lapses: 0, last: Date.now(), avgMs: 1800 };
    const slipTag = classifyError(stableAxis, { responseMs: 620 });
    const gapTag = classifyError(stableAxis, { responseMs: 4200 });
    const toTag = classifyError(stableAxis, { responseMs: 900, timeout: true });
    assert('Slip vs. Gap error taxonomy', slipTag === 'slip' && gapTag === 'gap' && toTag === 'gap', '620ms→slip · 4.2s/timeout→gap');

    // Check #64: v0.5.7 Fast boot probe
    const probe = this.runBootProbe();
    assert('Fast boot probe (4 critical startup checks)', probe.ok && probe.passed === 4, `${probe.passed}/${probe.total} (${probe.ms}ms)`);

    const waterHits = findWordsByBrick('氵', testDict).length;
    const hanaHomos = findHomophones(testDict.find(w => w.kanji === '花'), testDict).length;
    assert('Kanji brick & homophone index', waterHits >= 5 && hanaHomos >= 1, `氵:${waterHits}, はな:${hanaHomos + 1}`);
    assert('Storage & SemVer cache synced', (store.backend === 'IndexedDB' || store.backend === 'localStorage') && CACHE_NAME.includes(APP_VERSION), `${store.backend} · ${CACHE_NAME}`);

    // Check #65: v0.5.8 Rusty-axis auto-match (Sound -> Ear) actually heals decaying sound-rusty word
    const rSoundState = createDefaultState();
    rSoundState.activeIds = testDict.slice(10, 22).map(w => w.id);
    for (const aid of rSoundState.activeIds) {
      const ar = createWordRecord(aid);
      ar.axes.meaning = { s: 2.0, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 };
      ar.axes.sound = { s: 2.0, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 };
      ar.axes.kanji = { s: 2.0, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 };
      ar.axes.grammar = { s: 2.0, d: 5, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 };
      rSoundState.progress[aid] = ar;
    }
    const rsRec = createWordRecord(testDict[0].id);
    rsRec.graduated = true;
    rsRec.axes.meaning = { s: 120, d: 3.5, reps: 8, lapses: 0, last: Date.now(), avgMs: 2000 };
    rsRec.axes.sound = { s: 1.5, d: 5.0, reps: 3, lapses: 0, last: Date.now() - 3 * 86400000, avgMs: 3000 };
    rSoundState.progress[testDict[0].id] = rsRec;
    const rsBefore = getRustyWords(rSoundState, testDict);
    const rsPick = selectPulseWord(rSoundState, testDict, 'rusty', Date.now(), () => 0.1);
    const rsRoute = getSmartModeRoute(rSoundState, testDict);
    const rsAutoEar = rsPick.rustyAxis === 'sound';
    recordAttempt(rSoundState, testDict, rsPick.word.id, rsAutoEar ? 'sound' : 'meaning', { correct: true, responseMs: 1800, earMode: rsAutoEar });
    const rsAfter = getRustyWords(rSoundState, testDict);
    assert('Rusty-axis auto-match heals sound-rusty word', rsBefore.length === 1 && rsBefore[0].rustyAxis === 'sound' && rsPick.rustyAxis === 'sound' && rsRoute.submode?.pulseEarMode === true && rsAfter.length === 0, 'sound-rusty → Ear → healed (1→0)');

    // Check #66: v0.5.8 Pattern-based Grammar health & Graduation-blocker awareness
    const patHealthState = createDefaultState();
    patHealthState.activeIds = testDict.slice(0, 6).map(w => w.id);
    patHealthState.grammarPatterns = {
      '1': { s: 1.8, d: 5, reps: 4, lapses: 0, last: Date.now(), avgMs: 12000 },
      '2': { s: 1.8, d: 5, reps: 4, lapses: 0, last: Date.now(), avgMs: 12000 },
      '3': { s: 1.8, d: 5, reps: 4, lapses: 0, last: Date.now(), avgMs: 12000 }
    };
    for (const id of patHealthState.activeIds) {
      const pr = createWordRecord(id);
      pr.axes.meaning = { s: 5.0, d: 4, reps: 5, lapses: 0, last: Date.now(), avgMs: 2000 };
      pr.axes.kanji = { s: 2.5, d: 4, reps: 3, lapses: 0, last: Date.now(), avgMs: 2000 };
      pr.axes.sound = { s: 0.9, d: 5, reps: 1, lapses: 0, last: Date.now(), avgMs: 3000 };
      patHealthState.progress[id] = pr;
    }
    const patDiag = getProgressDiagnostics(patHealthState, testDict);
    const patBlocker = getBenchGraduationBlocker(patHealthState, testDict);
    const patRoute = getSmartModeRoute(patHealthState, testDict);
    const patHealthObj = getGrammarPatternHealth(patHealthState);
    assert('Pattern Grammar health & graduation blocker', patHealthObj?.pct === 100 && patDiag.axisBalance.grammar === 100 && patBlocker?.axis === 'sound' && patRoute.reason === 'grad_blocker_sound' && patRoute.submode?.pulseEarMode === true, `gram:100% · blocker:sound (${patBlocker?.count}) → Ear Pulse`);

    // Check #67: v0.5.8 Unified Hero CTA & Mode-Card highlight contract
    const unifiedOk =
      Boolean(unseededRoute.pill) && unseededRoute.mode === 'snap' &&
      Boolean(swRoute.pill) && swRoute.mode === 'lab' && swRoute.secondaryMode === 'weaver' &&
      Boolean(patRoute.pill) && patRoute.mode === 'pulse';
    assert('Unified Hero CTA & Mode-Card highlight', unifiedOk, `${unseededRoute.pill} | ${swRoute.pill} | ${patRoute.pill}`);

    // Check #68: v0.5.8 Stability-weighted Bench Pulse favors weak words & avoids immediate repeat
    const wBenchState = createDefaultState();
    const weakW = testDict[0];
    const strongW = testDict[1];
    wBenchState.activeIds = [weakW.id, strongW.id];
    const wRecWeak = createWordRecord(weakW.id);
    wRecWeak.axes.sound = { s: 0.45, d: 5, reps: 1, lapses: 0, last: Date.now(), avgMs: 3500 };
    const wRecStrong = createWordRecord(strongW.id);
    wRecStrong.axes.sound = { s: 120, d: 2, reps: 12, lapses: 0, last: Date.now(), avgMs: 1400 };
    wBenchState.progress[weakW.id] = wRecWeak;
    wBenchState.progress[strongW.id] = wRecStrong;
    let weakHits = 0;
    for (let i = 0; i < 100; i++) {
      const p = selectPulseWord(wBenchState, testDict, 'bench', Date.now(), () => (i + 0.5) / 100, { earMode: true });
      if (p.word.id === weakW.id) weakHits += 1;
    }
    const antiRep = selectPulseWord(wBenchState, testDict, 'bench', Date.now(), () => 0.9, { earMode: true, lastWordId: weakW.id });
    assert('Stability-weighted Bench Pulse & anti-repeat', weakHits >= 80 && antiRep.word.id === strongW.id, `weak:${weakHits}% vs strong:${100 - weakHits}%`);

    // Check #69: v0.5.10 Helper Chain English inflection (no "takeing", no "I if I", phrasal verbs clean)
    const takeW = testDict.find(w => w.kanji === '取る' && w.kana === 'とる') || { kanji: '取る', kana: 'とる', meaning: 'to take', pos: 'godan' };
    const retW = testDict.find(w => w.kanji === '帰る' && w.kana === 'かえる') || { kanji: '帰る', kana: 'かえる', meaning: 'to return home', pos: 'godan' };
    const takeIng = formatHelperClauseEnglish(takeW, 'te_iru');
    const retCond = formatHelperClauseEnglish(retW, 'conditional');
    const retPast = formatHelperClauseEnglish(retW, 'past');
    const retIng = formatHelperClauseEnglish(retW, 'te_iru');
    const engCleanOk =
      takeIng === 'I am taking right now.' &&
      retCond === 'If I return home…' &&
      retPast === 'I returned home.' &&
      retIng === 'I am returning home right now.';
    assert('Helper Chain English inflection & phrasal verbs', engCleanOk, `${takeIng} | ${retCond}`);

    // Check #70: v0.5.10 Helper Chain conversation openers & conditional punctuation guard
    const deruW = testDict.find(w => w.kanji === '出る' && w.kana === 'でる') || eatW;
    let helperConvOk = true;
    for (let i = 0; i < 30; i++) {
      const cl = buildClauseFromWords([deruW, retW, takeW], [deruW, retW, takeW], testDict);
      if (cl.kind === 'helper') {
        if (/I if I|takeing|return homeing|I did /i.test(cl.english || '')) { helperConvOk = false; break; }
        if (cl.fullJp.endsWith('たら') && /たら\s*よ/.test(cl.exchange?.plain?.bJp || '')) { helperConvOk = false; break; }
      }
    }
    assert('Helper Chain conversation & conditional guard', helperConvOk, 'Zero "I if I" · zero "takeing" · zero "たら よ"');

    // Check #71: v0.5.11 Progression milestones (Drop Romaji at 30+ -> breathing room at 105 -> Register Expansion Mixed at 110+)
    const twState = createDefaultState();
    for (let i = 0; i < 105; i++) {
      const w = testDict[i];
      const rec = createWordRecord(w.id);
      rec.graduated = true;
      rec.axes.meaning.reps = 3;
      twState.progress[w.id] = rec;
    }
    const m1 = getTrainingWheelsMilestone(twState, testDict);
    twState.settings.hideRomaji = true;
    twState.settings.inputMode = 'kana';
    twState.settings.romajiNudgeDismissed = true;
    const mGap = getTrainingWheelsMilestone(twState, testDict);
    for (let i = 105; i < 112; i++) {
      const w = testDict[i];
      const rec = createWordRecord(w.id);
      rec.graduated = true;
      rec.axes.meaning.reps = 3;
      twState.progress[w.id] = rec;
    }
    const m2 = getTrainingWheelsMilestone(twState, testDict);
    twState.settings.register = 'mixed';
    const m3 = getTrainingWheelsMilestone(twState, testDict);
    assert('Progression milestones (30+ Romaji · 110+ Mixed Register)', m1?.id === 'drop_romaji' && mGap === null && m2?.id === 'expand_register' && m3 === null, '30+→Romaji · 105→calm · 110+→Mixed · done→null');

    // Check #72: v0.5.10 Switchyard 7th family `questions` (Plain & Polite)
    let qSwOk = SWITCHYARD_FAMILIES.some(f => f.id === 'questions');
    for (let i = 0; i < 20 && qSwOk; i++) {
      const qp = buildSwitchyardPuzzle(samplePool, testDict, { polite: i % 2 === 1, family: 'questions' });
      const hasAns = qp?.choices?.some(c => c.surface === qp.answer.surface);
      if (!qp || qp.family !== 'questions' || !hasAns || qp.beforeJp === qp.afterJp || qp.faultIndex < 0 || qp.faultIndex >= qp.tokens.length) {
        qSwOk = false;
      }
    }
    assert('Switchyard Questions family (か / の？ / どこ / 何)', qSwOk, '20/20 Plain & Polite OK');

    // Check #73: v0.5.10 Hide Romaji setting defaults & Sync Code hydration
    const hrDef = createDefaultState();
    const hrRt = store.importSyncCode(store.exportSyncCode({
      ...hrDef,
      settings: { ...hrDef.settings, hideRomaji: true, inputMode: 'kana', politeNudgeDismissed: true }
    }));
    assert('Hide Romaji & milestone settings hydration', hrDef.settings.hideRomaji === false && hrRt.settings.hideRomaji === true && hrRt.settings.politeNudgeDismissed === true, 'Persists cleanly');

    // Check #74: v0.5.10 Joinery Glue pack (60 words, Ko-So-A-Do, 5 W's, cross-pack link & solo resilience)
    const glueWordsLoaded = getWordsForPackScope(testDict, ['joinery-glue'], 'joinery-glue');
    const konoW = glueWordsLoaded.find(w => w.kana === 'この');
    const donnaW = glueWordsLoaded.find(w => w.kana === 'どんな');
    const demoW = glueWordsLoaded.find(w => w.kana === 'でも');
    const koreLinked = testDict.find(w => w.kana === 'これ' && w.kanji === 'これ');
    const glueSoloPuz = buildWeaverPuzzle(glueWordsLoaded.slice(0, 12), testDict);
    const glueOk =
      glueWordsLoaded.length === 60 &&
      Boolean(konoW && donnaW && demoW) &&
      Boolean(koreLinked?.packs?.includes('freq-1') && koreLinked?.packs?.includes('joinery-glue')) &&
      getWordBadgeInScope(koreLinked, 'joinery-glue') === 'G #1' &&
      Boolean(glueSoloPuz?.english);
    assert('Joinery Glue pack (60 words · Ko-So-A-Do · 5 W\'s · Connectors)', glueOk, `${glueWordsLoaded.length} words · これ:${getWordBadgeInScope(koreLinked, 'joinery-glue')}`);

    // Check #75: v0.5.11 3-way register resolver, social context cues & Sync Code hydration
    const regPlain = resolveClauseRegister('plain', 1);
    const regMix0 = resolveClauseRegister('mixed', 0);
    const regMix1 = resolveClauseRegister('mixed', 1);
    const regPol = resolveClauseRegister('polite', 0);
    const ctxPlain = getRegisterContext(regMix0);
    const ctxPol = getRegisterContext(regMix1);
    const mixRt = store.importSyncCode(store.exportSyncCode({
      ...hrDef,
      settings: { ...hrDef.settings, register: 'mixed' }
    }));
    const badRegRt = store.importSyncCode(store.exportSyncCode({
      ...hrDef,
      settings: { ...hrDef.settings, register: 'invalid_mode' }
    }));
    const regOk =
      regPlain === 'plain' && regMix0 === 'plain' && regMix1 === 'polite' && regPol === 'polite' &&
      ctxPlain.isPolite === false && /タメ口.*Casual/i.test(ctxPlain.badge) &&
      ctxPol.isPolite === true && /丁寧.*Everyday/i.test(ctxPol.badge) &&
      mixRt.settings.register === 'mixed' && badRegRt.settings.register === 'plain';
    assert('3-way Speech Style (Casual | Mixed | Everyday) & タメ口/丁寧 cues', regOk, `mixed:[${regMix0},${regMix1}] · hydrate:${mixRt.settings.register}`);

    // Check #76: v0.5.11 Post-Romaji breathing room (+15 words) & Everyday politeExplanation on Weaver/particle clauses
    const brState = createDefaultState();
    for (let i = 0; i < 118; i++) {
      const w = testDict[i];
      const rec = createWordRecord(w.id);
      rec.graduated = true;
      rec.axes.meaning.reps = 3;
      brState.progress[w.id] = rec;
    }
    brState.settings.hideRomaji = true;
    brState.settings.inputMode = 'kana';
    brState.settings.romajiNudgeDismissed = true;
    brState.settings.romajiDroppedAtGraduated = 112;
    const brWait = getTrainingWheelsMilestone(brState, testDict);
    for (let i = 118; i < 128; i++) {
      const w = testDict[i];
      const rec = createWordRecord(w.id);
      rec.graduated = true;
      rec.axes.meaning.reps = 3;
      brState.progress[w.id] = rec;
    }
    const brReady = getTrainingWheelsMilestone(brState, testDict);
    const wvPolSample = buildWeaverPuzzle(samplePool, testDict);
    const polExpOk = Boolean(wvPolSample?.politeExplanation) && (
      wvPolSample.politeJp === wvPolSample.fullJp ||
      wvPolSample.politeExplanation.includes('Everyday') ||
      wvPolSample.politeExplanation.includes('です') ||
      wvPolSample.politeExplanation.includes('ます')
    );
    assert('Post-Romaji breathing room (+15) & Everyday Weaver explanation', brWait === null && brReady?.id === 'expand_register' && polExpOk, '112+6→calm · 112+16→Mixed · Everyday note OK');

    // Check #77: v0.5.12 Homophone-free & uniform-script Ear+Quiz distractors (incl. tiny Glue pack fallback)
    const kaeruW = testDict.find(w => w.kanji === '帰る' && w.kana === 'かえる') || eatW;
    const chocoW = testDict.find(w => w.kana === 'チョコ') || testDict.find(w => w.script === 'katakana') || eatW;
    let homoClean = true;
    for (let i = 0; i < 20; i++) {
      const ds1 = pickPulseDistractors(kaeruW, testDict, 3, { earScriptQuiz: true, useKanji: true, fallbackDictionary: testDict });
      const ds2 = pickPulseDistractors(chocoW, testDict, 3, { earScriptQuiz: true, useKanji: false, fallbackDictionary: testDict });
      const dsTiny = pickPulseDistractors(chocoW, glueWordsLoaded, 3, { earScriptQuiz: true, useKanji: false, fallbackDictionary: testDict });
      if (ds1.length !== 3 || ds1.some(d => d.kana === kaeruW.kana) || ds2.length !== 3 || ds2.some(d => d.script !== chocoW.script || d.kana === chocoW.kana) || dsTiny.length !== 3) {
        homoClean = false;
        break;
      }
    }
    assert('Homophone-free & uniform-script Ear+Quiz distractors', homoClean, '0 same-kana collisions · tiny-pack fallback OK');

    // Check #78: v0.5.12 Ear+Quiz FSRS safeguard (no false meaning graduation; kanji cross-credit; Recall keeps meaning)
    const eqState = createDefaultState();
    recordAttempt(eqState, testDict, chocoW.id, 'sound', { correct: true, responseMs: 1800, earMode: true, earScriptQuiz: true, earScriptKanji: false });
    const chocoMeanAfterQuiz = eqState.progress[chocoW.id]?.axes?.meaning?.reps || 0;
    const chocoSoundAfterQuiz = eqState.progress[chocoW.id]?.axes?.sound?.reps || 0;
    recordAttempt(eqState, testDict, kaeruW.id, 'sound', { correct: true, responseMs: 1800, earMode: true, earScriptQuiz: true, earScriptKanji: true });
    const kaeruKanjiAfterQuiz = eqState.progress[kaeruW.id]?.axes?.kanji?.reps || 0;
    const kaeruMeanAfterQuiz = eqState.progress[kaeruW.id]?.axes?.meaning?.reps || 0;
    recordAttempt(eqState, testDict, chocoW.id, 'sound', { correct: true, responseMs: 1800, earMode: true, earScriptQuiz: false });
    const chocoMeanAfterRecall = eqState.progress[chocoW.id]?.axes?.meaning?.reps || 0;
    assert('Ear+Quiz FSRS safeguard (no false meaning credit)', chocoSoundAfterQuiz === 1 && chocoMeanAfterQuiz === 0 && kaeruKanjiAfterQuiz === 1 && kaeruMeanAfterQuiz === 0 && chocoMeanAfterRecall === 1, 'ScriptQuiz→sound/kanji · Recall→sound+meaning');

    // Check #79: v0.5.12 Standalone recordEarPractice() & labSubmode:'listen' hydration
    const lsState = createDefaultState();
    recordEarPractice(lsState, { correct: true, responseMs: 4200, isClause: true, consumeWarmup: true });
    const lsRt = store.importSyncCode(store.exportSyncCode({
      ...lsState,
      settings: { ...lsState.settings, labSubmode: 'listen', pulseInput: 'quiz' }
    }));
    const badLabRt = store.importSyncCode(store.exportSyncCode({
      ...lsState,
      settings: { ...lsState.settings, labSubmode: 'bogus_tab' }
    }));
    assert('Standalone Ear Practice stats & Lab Listen hydration', (lsState.earStats?.reps || 0) === 1 && lsRt.settings.labSubmode === 'listen' && badLabRt.settings.labSubmode === 'shift', 'earStats:+1 · labSubmode:listen');

    // Check #80: v0.5.12 Fair clause word-lapse isolation (1 slip = Hard Grade 2, not Grade-1 lapse)
    const fairState = createDefaultState();
    const fairRes = recordAttempt(fairState, testDict, chocoW.id, 'grammar', { correct: true, responseMs: 4200, mistakes: 1, peeked: true });
    assert('Fair clause word-lapse isolation (self-corrected slip = Hard)', fairRes.grade === 2 && (fairState.progress[chocoW.id]?.axes?.grammar?.lapses || 0) === 0, 'grade:2 · lapses:0');


    // Check #81: v0.5.14 Glue 3-slot Active 12 cap in All scope (prevents rank-flooding)
    const capState = createDefaultState();
    capState.settings.activePacks = ['freq-1', 'joinery-glue'];
    capState.settings.activePackScope = 'all';
    const mergedCap = mergeLexiconPacks([
      { id: 'freq-1', words: testDict.filter(w => w.packs?.includes('freq-1') || !w.packs) },
      { id: 'joinery-glue', words: glueWordsLoaded }
    ], []).words;
    for (const w of mergedCap.filter(x => x.packs?.includes('freq-1')).slice(0, 60)) {
      capState.progress[w.id] = { id: w.id, graduated: true, axes: { sound:{s:3,reps:3}, meaning:{s:3,reps:3}, kanji:{s:3,reps:2}, grammar:{s:2,reps:2} } };
    }
    refillActiveBucket(capState, mergedCap, 'all');
    const capActiveWords = capState.activeIds.map(id => mergedCap.find(w => w.id === id)).filter(Boolean);
    const glueOnlyCount = capActiveWords.filter(w => w.packs?.includes('joinery-glue') && w.packs.every(p => p === 'joinery-glue')).length;
    assert('Glue 3-slot cap in All scope (no bench rank-flooding)', capActiveWords.length === 12 && glueOnlyCount <= 3, `active:12 · glueOnly:${glueOnlyCount}/3`);

    // Check #82: v0.5.14 Glue family-matched distractors & accurate POS labels
    const anoW = glueWordsLoaded.find(w => w.kana === 'あの');
    const anoDs = anoW ? pickSamePosDistractors(anoW, mergedCap, 3, mergedCap) : [];
    const anoFamilyOk = Boolean(anoW) && getWordPosLabel(anoW) === 'pointer (+ noun)' && anoDs.length === 3 && anoDs.every(d => ['この', 'その', 'どの'].includes(d.kana));
    assert('Glue family-matched distractors & accurate POS labels', anoFamilyOk, anoW ? `${anoW.kana}→${anoDs.map(d => d.kana).join('/')}` : 'missing');

    // Check #83: v0.5.14 Live Everyday Weaver puzzle (です/ます) & spoiler-free Beat 2 prompts
    const wvPolLive = buildWeaverPuzzle(samplePool, testDict, { polite: true });
    const wvPolValid = Boolean(wvPolLive && wvPolLive.register === 'polite' && wvPolLive.expectedSequence.every(s => wvPolLive.wordTiles.some(w => (w.buildSurface || w.kanji) === s) || wvPolLive.particles.includes(s)));
    let noBeat2Spoilers = true;
    for (let i = 0; i < 40; i++) {
      const c2 = buildClauseFromWords(samplePool.slice(0, 3), samplePool, testDict);
      if (c2.kind === 'particle' && c2.prompt && new RegExp(`(^|\\s)${c2.answer}(\\s|$)`).test(c2.prompt)) {
        noBeat2Spoilers = false;
        break;
      }
    }
    assert('Live Everyday Weaver inputs & spoiler-free Beat 2 prompts', wvPolValid && noBeat2Spoilers, 'politeWeaver:OK · 40×spoilerCheck:clean');

    // Check #84: v0.5.14 snapMeaningInput hydration & Everyday copula explanation
    const smRt = store.importSyncCode(store.exportSyncCode({
      ...lsState,
      settings: { ...lsState.settings, snapMeaningInput: 'recall' }
    }));
    const smBad = store.importSyncCode(store.exportSyncCode({
      ...lsState,
      settings: { ...lsState.settings, snapMeaningInput: 'bogus' }
    }));
    let copNoteOk = true;
    for (let i = 0; i < 60; i++) {
      const c3 = buildClauseFromWords(samplePool.slice(0, 3), samplePool, testDict);
      if (c3.kind === 'particle' && c3.answer === 'だ' && c3.politeExplanation && /だ\.$/.test(c3.politeExplanation)) {
        copNoteOk = false;
        break;
      }
    }
    assert('snapMeaningInput hydration & Everyday copula note', smRt.settings.snapMeaningInput === 'recall' && smBad.settings.snapMeaningInput === 'quiz' && copNoteOk, 'snapMeaningInput:OK · copulaNote:です.');

    // Check #85: v0.5.15 Cold-start Seed introduction (zero FSRS credit) & tightened ladder Kanji gate
    const seedSt = createDefaultState();
    const kanjiWord = testDict.find(w => w.script === 'kanji');
    const rawRec = createWordRecord(kanjiWord.id);
    const preIntro = isWordIntroduced(rawRec);
    markWordIntroduced(seedSt, kanjiWord.id);
    const postIntro = isWordIntroduced(seedSt.progress[kanjiWord.id]);
    const zeroRepsAfterSeed = Object.values(seedSt.progress[kanjiWord.id].axes).every(a => a.reps === 0 && a.lapses === 0);
    const oneRepRec = { axes: { sound: { reps: 1, s: 0.9 }, meaning: { reps: 1, s: 0.9 }, kanji: { reps: 0, s: 0.45 }, grammar: { reps: 0, s: 0.45 } } };
    const twoRepRec = { axes: { sound: { reps: 2, s: 1.5 }, meaning: { reps: 2, s: 1.5 }, kanji: { reps: 0, s: 0.45 }, grammar: { reps: 0, s: 0.45 } } };
    const kanjiGateOk = !shouldShowKanji(kanjiWord, oneRepRec, 'ladder') && shouldShowKanji(kanjiWord, twoRepRec, 'ladder');
    assert('Cold-start Seed zero-credit & tightened ladder Kanji gate', !preIntro && postIntro && zeroRepsAfterSeed && kanjiGateOk, 'seed:0-credit · ladder:2+2');

    // Check #86: v0.5.15 Focus Pulse skips unintroduced 0-rep bench words when introduced words exist
    const fpSt = createDefaultState();
    fpSt.activeIds = testDict.slice(0, 12).map(w => w.id);
    const introIds = new Set(fpSt.activeIds.slice(0, 6));
    for (const id of fpSt.activeIds) {
      fpSt.progress[id] = createWordRecord(id);
      if (introIds.has(id)) fpSt.progress[id].introduced = true;
    }
    let pulseRespectsSeed = true;
    for (let i = 0; i < 30; i++) {
      const picked = selectPulseWord(fpSt, testDict, 'bench', Date.now(), () => (i + 0.5) / 30, { earMode: false });
      if (!introIds.has(picked.word.id)) { pulseRespectsSeed = false; break; }
    }
    assert('Focus Pulse avoids unintroduced 0-rep bench words', pulseRespectsSeed, '30/30 introduced');

    // Check #87: v0.5.15 どんな + 好き polite question (ですか？), [subject] label & preference-noun filter
    const v15Donna = glueWordsLoaded.find(w => w.kana === 'どんな');
    const v15Pass = testDict.find(w => w.kana === 'パスポート');
    const v15Hana = testDict.find(w => w.kana === 'はな' && w.kanji === '花');
    const v15Suki = testDict.find(w => w.kana === 'すき');
    let v15DonnaOk = Boolean(v15Donna && v15Suki);
    if (v15DonnaOk) {
      const dPool = [v15Donna, v15Pass, v15Hana, v15Suki].filter(Boolean);
      for (let i = 0; i < 20; i++) {
        const clD = buildClauseFromWords([v15Donna], dPool, mergedCap);
        if (clD.kind === 'particle' && clD.tokens.some(t => t.surface === 'どんな')) {
          const polEndsQ = clD.politeJp.endsWith('ですか？');
          const plEndsQ = clD.fullJp.endsWith('？') && !clD.fullJp.includes('だ');
          const subjLabelOk = (clD.politeCars || []).some(c => /\[subject\]/.test(c.gloss)) && !(clD.politeCars || []).some(c => /\[target\]/.test(c.gloss));
          const noPass = !clD.fullJp.includes('パスポート');
          const noDoubleQ = !clD.exchange?.polite?.bJp?.endsWith('？？') && !clD.exchange?.polite?.bJp?.endsWith('よ。');
          if (!polEndsQ || !plEndsQ || !subjLabelOk || !noPass || !noDoubleQ) { v15DonnaOk = false; break; }
        }
      }
    }
    assert('どんな+好き polite ですか？, [subject] label & noun filter', v15DonnaOk, 'polite:ですか？ · filter:OK');

    // Check #88: v0.5.15 こんな + が A+B dialogue uses backward-spotlight question opener
    const v15Konna = glueWordsLoaded.find(w => w.kana === 'こんな');
    const v15Takai = testDict.find(w => w.kana === 'たかい');
    const v15Hon = testDict.find(w => w.kana === 'ほん');
    let v15KonnaOk = Boolean(v15Konna && v15Takai && v15Hon);
    if (v15KonnaOk) {
      const kPool = [v15Konna, v15Hon, v15Takai];
      for (let i = 0; i < 15; i++) {
        const clK = buildClauseFromWords([v15Konna], kPool, mergedCap);
        if (clK.kind === 'particle' && clK.tokens.some(t => t.surface === 'こんな')) {
          const aPol = clK.exchange?.polite?.aJp || '';
          if (!aPol.includes('どんな') || aPol.includes('はどうですか')) { v15KonnaOk = false; break; }
        }
      }
    }
    assert('こんな+が A+B dialogue uses natural spotlight opener', v15KonnaOk, 'A:どんな…がですか？');

    // Check #89: v0.5.16 Ko-So-A-Do Joinery breakdown covers all 28 pointers & renders compass
    const v16KosoadoWords = glueWordsLoaded.filter(w => Array.isArray(w.tags) && w.tags.includes('kosoado'));
    const v16AllMapped = v16KosoadoWords.length >= 28 && v16KosoadoWords.every(w => Boolean(getKosoadoJoinery(w)));
    const v16KocchiHtml = renderKosoadoJoineryHTML(v16KosoadoWords.find(w => w.kana === 'こっち'));
    assert('Ko-So-A-Do Joinery covers all 28 pointers & renders compass', v16AllMapped && v16KocchiHtml.includes('near me') && v16KocchiHtml.includes('〜っち'), `${v16KosoadoWords.length}/28 mapped`);

    // Check #90: v0.5.16 Snap Charge Rail avoids same-family sibling collisions when alternatives exist
    const v16Kocchi = glueWordsLoaded.find(w => w.kana === 'こっち');
    const v16Acchi = glueWordsLoaded.find(w => w.kana === 'あっち');
    const v16Konna2 = glueWordsLoaded.find(w => w.kana === 'こんな');
    const v16Donna2 = glueWordsLoaded.find(w => w.kana === 'どんな');
    const v16Pool = [v16Kocchi, v16Acchi, v16Konna2, v16Donna2, ...testDict.slice(0, 8)].filter(Boolean);
    let v16NoSiblingCollide = true;
    for (let i = 0; i < 30; i++) {
      const q = selectChargeQueue(v16Pool, [v16Acchi?.id, v16Kocchi?.id].filter(Boolean));
      const fams = q.map(getWordDistractorFamily).filter(Boolean);
      if (new Set(fams).size !== fams.length) { v16NoSiblingCollide = false; break; }
    }
    assert('Charge Rail spacing guard prevents same-family sibling pileups', v16NoSiblingCollide, '30/30 distinct families');

    // Check #91: v0.5.16 Conditional (〜たら) Everyday A+B closes politely with どうですか？
    const v16Asobu = testDict.find(w => w.kana === 'あそぶ') || testDict.find(w => w.pos === 'godan' && w.kana !== 'ある');
    let v16CondOk = Boolean(v16Asobu);
    let v16SawCond = false;
    if (v16CondOk) {
      for (let i = 0; i < 80; i++) {
        const clC = buildClauseFromWords([v16Asobu], [v16Asobu, ...testDict.slice(0, 8)], mergedCap);
        if (clC.kind === 'helper' && clC.fullJp.endsWith('たら')) {
          v16SawCond = true;
          const bPol = clC.exchange?.polite?.bJp || '';
          const aPol = clC.exchange?.polite?.aJp || '';
          if (!bPol.endsWith('どうですか？') || aPol.includes('いつ休みますか')) { v16CondOk = false; break; }
        }
      }
    }
    assert('Conditional 〜たら A+B closes politely (どうですか？)', v16CondOk, v16SawCond ? 'polite:どうですか？' : 'skipped:0-draw');

    // Check #92: v0.5.16 今 + non-past avoids clunky "Right now, I ..." habitual gloss
    const v16Ima = testDict.find(w => w.kana === 'いま');
    const v16Tsukau = testDict.find(w => w.kana === 'つかう');
    const v16Pass2 = testDict.find(w => w.kana === 'パスポート') || testDict.find(w => w.kana === 'ほん');
    let v16ImaOk = Boolean(v16Ima && v16Tsukau && v16Pass2);
    if (v16ImaOk) {
      for (let i = 0; i < 40; i++) {
        const clI = buildClauseFromWords([v16Ima, v16Tsukau, v16Pass2], [v16Ima, v16Tsukau, v16Pass2], mergedCap);
        if (clI.kind === 'particle' && clI.tokens.some(t => t.surface === '今')) {
          if (/^Right now,\s+I\s+/i.test(clI.english) || (clI.exchange?.polite?.aJp || '').includes('これから')) {
            v16ImaOk = false;
            break;
          }
        }
      }
    }
    assert('今 + non-past uses near-future English & matched 今 opener', v16ImaOk, 'gloss:about-to · opener:今');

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
    document.getElementById('boot-splash')?.remove();
    const stage = document.getElementById('app-stage');
    if (stage) {
      stage.innerHTML = `<div class="stage-card"><strong>Startup Error</strong><p>${err.message}</p><p class="muted">Tip: Serve via GitHub Pages or a local web server (ES modules require HTTP/HTTPS, not file://).</p></div>`;
    }
  });
});
