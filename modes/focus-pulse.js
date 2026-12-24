import { buildSessionPool, shouldShowKanji, recordAttempt } from '../engine/fsrs.js';
import { shuffle, renderPitchHTML, wordToRomaji } from '../engine/kana.js';
import { renderInteractiveBricksHTML, findHomophones } from '../engine/bricks.js';
import { audio } from '../engine/audio.js';

export function mountFocusPulse(container, ctx) {
  let destroyed = false;
  let rafId = null;
  let card = null;
  let cleared = 0;
  let streak = 0;
  let paused = false;

  const RADIUS = 82;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  function getDurationMs() {
    return (ctx.state.settings.pulseSeconds || 9) * 1000;
  }

  function nextCard() {
    stopLoop();
    paused = false;
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    const ranked = shuffle(pool).sort((a, b) => {
      const am = ctx.state.recentMisses.includes(a.id) ? -1 : 0;
      const bm = ctx.state.recentMisses.includes(b.id) ? -1 : 0;
      return am - bm;
    });
    const word = ranked[0] || ctx.dictionary[0];
    const rec = ctx.state.progress[word.id];
    const showKanji = shouldShowKanji(word, rec, ctx.state.settings.scriptMode);
    const distractors = shuffle(ctx.dictionary.filter(d => d.id !== word.id && d.meaning !== word.meaning)).slice(0, 3);

    card = {
      word,
      showKanji,
      peeked: false,
      choices: shuffle([word, ...distractors]),
      startTs: performance.now(),
      elapsedSnapshot: 0,
      durationMs: getDurationMs(),
      resolved: false,
      outcome: null
    };

    render();
    startLoop();
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop() {
    stopLoop();
    const tick = (now) => {
      if (destroyed || !card || card.resolved) return;
      if (paused || ctx.isOverlayOpen()) {
        card.startTs = now - (card.elapsedSnapshot || 0);
        rafId = requestAnimationFrame(tick);
        return;
      }
      const elapsed = now - card.startTs;
      card.elapsedSnapshot = elapsed;
      const pct = Math.max(0, 1 - elapsed / card.durationMs);

      const ring = container.querySelector('#fp-ring-progress');
      const secEl = container.querySelector('#fp-seconds');
      if (ring) {
        ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - pct));
        ring.classList.toggle('is-urgent', pct < 0.28);
      }
      if (secEl) {
        secEl.textContent = `${Math.max(1, Math.ceil((card.durationMs - elapsed) / 1000))}s`;
      }

      if (elapsed >= card.durationMs) {
        resolveCard(false, 'timeout');
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function resolveCard(correct, outcome) {
    if (!card || card.resolved) return;
    stopLoop();
    card.resolved = true;
    card.outcome = outcome;
    const elapsed = performance.now() - card.startTs;
    const axis = card.showKanji ? 'kanji' : 'meaning';

    const res = recordAttempt(ctx.state, ctx.dictionary, card.word.id, axis, {
      correct,
      responseMs: elapsed,
      mistakes: correct ? 0 : 1,
      peeked: card.peeked
    });

    if (correct) {
      cleared += 1;
      streak += 1;
      ctx.state.totalCleared += 1;
      audio.chime(res.graduated ? 'levelup' : 'good');
      if (res.graduated) {
        ctx.toast(`Graduated ${card.word.kanji} → unlocked #${res.unlockedWord?.rank || ''} ${res.unlockedWord?.kanji || ''}`);
      }
      ctx.saveState();
      render();
      setTimeout(() => {
        if (!destroyed) nextCard();
      }, 420);
    } else {
      streak = 0;
      audio.chime('miss');
      ctx.saveState();
      render();
    }
  }

  function onKeyDown(e) {
    if (destroyed || ctx.isOverlayOpen() || !card) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (card.resolved && card.outcome !== 'good') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        audio.stop();
        nextCard();
      }
      return;
    }
    if (!card.resolved) {
      if (['1','2','3','4'].includes(e.key)) {
        const btns = container.querySelectorAll('.choice-btn');
        const idx = Number(e.key) - 1;
        if (btns[idx]) btns[idx].click();
      } else if (e.key === 'p' || e.key === 'P') {
        if (card.showKanji && card.word.kanji !== card.word.kana) {
          card.peeked = true;
          audio.chime('tap');
          render();
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        paused = !paused;
        render();
      }
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function render() {
    if (destroyed || !card) return;
    const w = card.word;
    const displayWord = card.showKanji ? w.kanji : w.kana;
    const hasKanjiPeek = card.showKanji && w.kanji !== w.kana;
    const pace = ctx.state.settings.pulseSeconds || 9;
    const homophones = findHomophones(w, ctx.dictionary);

    container.innerHTML = `
      <div class="circuit-bar">
        <div class="row-gap">
          <div class="pace-group" role="group" aria-label="Pulse pace">
            ${[12, 9, 6].map(sec => `
              <button class="pace-btn ${pace === sec ? 'is-active' : ''}" data-sec="${sec}">
                ${sec === 12 ? 'Calm' : sec === 9 ? 'Steady' : 'Brisk'}
              </button>
            `).join('')}
          </div>
          ${!card.resolved ? `
            <button class="chip-toggle ${paused ? 'is-active' : ''}" id="fp-pause" aria-label="${paused ? 'Resume' : 'Pause'}">
              <span class="material-symbols-rounded">${paused ? 'play_arrow' : 'pause'}</span>
            </button>
          ` : ''}
        </div>
        <span class="circuit-badge">Streak ${streak} · ${cleared}</span>
      </div>

      <div class="pulse-stage">
        <div class="pulse-ring-wrap ${card.outcome === 'good' ? 'is-good' : card.outcome ? 'is-miss' : ''} ${paused ? 'is-paused' : ''}">
          <svg class="pulse-svg" viewBox="0 0 200 200" aria-hidden="true">
            <circle class="pulse-bg" cx="100" cy="100" r="${RADIUS}"></circle>
            <circle class="pulse-fg" id="fp-ring-progress" cx="100" cy="100" r="${RADIUS}"
              stroke-dasharray="${CIRCUMFERENCE}" stroke-dashoffset="${CIRCUMFERENCE * Math.min(1, (card.elapsedSnapshot || 0) / card.durationMs)}"></circle>
          </svg>
          <button class="pulse-core jp-font" id="fp-peek" title="Tap to peek reading & bricks">
            ${card.peeked && hasKanjiPeek ? `<span class="peek-furi">${w.kana}</span>` : ''}
            <span class="pulse-word">${displayWord}</span>
            <span class="pulse-timer" id="fp-seconds">${paused ? 'PAUSED' : `${Math.max(1, Math.ceil((card.durationMs - (card.elapsedSnapshot || 0)) / 1000))}s`}</span>
          </button>
        </div>
        <div class="pulse-submeta">#${w.rank} · ${w.script}${hasKanjiPeek && !card.peeked ? ' · tap word to peek reading & bricks' : ''}</div>
        ${card.peeked && hasKanjiPeek && !card.resolved ? `
          <div class="peek-bricks-strip compact">
            <span class="material-symbols-rounded">extension</span>
            <span class="bricks-inline">${renderInteractiveBricksHTML(w)}</span>
          </div>
        ` : ''}
      </div>

      ${card.resolved && card.outcome !== 'good' ? `
        <div class="repair-card fade-in">
          <div class="repair-top">
            <div>
              <div class="repair-label">${card.outcome === 'timeout' ? 'Ring Closed' : 'Missed'} · #${w.rank} · ${w.pos.replace('_', ' ')}</div>
              <div class="repair-reading">
                ${renderPitchHTML(w.kana, w.pitch)}
                <span class="muted">(${wordToRomaji(w.kana)})</span>
              </div>
            </div>
            <button class="icon-pill" id="fp-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
          </div>
          <div class="repair-meaning">${w.emoji} <strong>${w.meaning}</strong></div>
          <div class="bricks-box">
            <span class="material-symbols-rounded">extension</span>
            <span class="bricks-inline">${renderInteractiveBricksHTML(w)}</span>
          </div>
          ${homophones.length ? `
            <div class="homophone-box">
              <span class="material-symbols-rounded">hearing</span>
              <span>Sound-alike (${w.kana}): ${homophones.map(h => `<strong class="jp-font">${h.kanji}</strong> ${h.meaning}`).join(' · ')}</span>
            </div>
          ` : ''}
          <button class="btn-primary full-width" id="fp-next">Next Word</button>
        </div>
      ` : `
        <div class="choice-grid">
          ${card.choices.map((opt, idx) => `
            <button class="choice-btn ${card.resolved && opt.id === w.id ? 'is-correct' : ''}" data-id="${opt.id}">
              <span class="kbd-hint">${idx + 1}</span>
              <span class="choice-emoji">${opt.emoji}</span>
              <span class="choice-text">${opt.meaning}</span>
            </button>
          `).join('')}
        </div>
      `}
    `;

    container.querySelectorAll('.pace-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        ctx.state.settings.pulseSeconds = Number(btn.dataset.sec);
        ctx.saveState();
        nextCard();
      });
    });

    container.querySelector('#fp-pause')?.addEventListener('click', () => {
      paused = !paused;
      audio.chime('tap');
      render();
    });

    container.querySelector('#fp-peek')?.addEventListener('click', () => {
      if (!hasKanjiPeek || card.resolved) return;
      card.peeked = true;
      audio.chime('tap');
      render();
    });

    container.querySelectorAll('.brick-chip').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.chime('tap');
        ctx.openBrickSheet(btn.dataset.brick);
      });
    });

    container.querySelectorAll('.choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (card.resolved) return;
        const ok = btn.dataset.id === w.id;
        resolveCard(ok, ok ? 'good' : 'miss');
      });
    });

    container.querySelector('#fp-hear')?.addEventListener('click', () => {
      audio.speak(w.kana, { apiKey: ctx.getApiKey() });
    });
    container.querySelector('#fp-next')?.addEventListener('click', () => {
      audio.stop();
      nextCard();
    });
  }

  nextCard();

  return {
    destroy() {
      destroyed = true;
      stopLoop();
      window.removeEventListener('keydown', onKeyDown);
      audio.stop();
    }
  };
}
