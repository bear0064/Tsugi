import { buildSessionPool, shouldShowKanji, recordAttempt } from '../engine/fsrs.js';
import { shuffle, renderPitchHTML, wordToRomaji } from '../engine/kana.js';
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
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    // Slightly prioritize recent misses or lower-stability words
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
      durationMs: getDurationMs(),
      resolved: false,
      outcome: null // 'good' | 'miss' | 'timeout'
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
      if (paused) {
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
        secEl.textContent = `${Math.ceil((card.durationMs - elapsed) / 1000)}s`;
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
      // Brief crisp flash then smooth advance
      render();
      setTimeout(() => {
        if (!destroyed) nextCard();
      }, 420);
    } else {
      streak = 0;
      audio.chime('miss');
      ctx.saveState();
      // Calmly pause and unfold Kanji Lego Bricks + pitch + Hear before advancing
      render();
    }
  }

  function render() {
    if (destroyed || !card) return;
    const w = card.word;
    const displayWord = card.showKanji ? w.kanji : w.kana;
    const hasKanjiPeek = card.showKanji && w.kanji !== w.kana;
    const pace = ctx.state.settings.pulseSeconds || 9;

    container.innerHTML = `
      <div class="circuit-bar">
        <div class="pace-group" role="group" aria-label="Pulse pace">
          ${[12, 9, 6].map(sec => `
            <button class="pace-btn ${pace === sec ? 'is-active' : ''}" data-sec="${sec}">
              ${sec === 12 ? 'Calm' : sec === 9 ? 'Steady' : 'Brisk'}
            </button>
          `).join('')}
        </div>
        <span class="circuit-badge">Streak ${streak} · ${cleared}</span>
      </div>

      <div class="pulse-stage">
        <div class="pulse-ring-wrap ${card.outcome === 'good' ? 'is-good' : card.outcome ? 'is-miss' : ''}">
          <svg class="pulse-svg" viewBox="0 0 200 200" aria-hidden="true">
            <circle class="pulse-bg" cx="100" cy="100" r="${RADIUS}"></circle>
            <circle class="pulse-fg" id="fp-ring-progress" cx="100" cy="100" r="${RADIUS}"
              stroke-dasharray="${CIRCUMFERENCE}" stroke-dashoffset="0"></circle>
          </svg>
          <button class="pulse-core jp-font" id="fp-peek" title="Tap to peek reading">
            ${card.peeked && hasKanjiPeek ? `<span class="peek-furi">${w.kana}</span>` : ''}
            <span class="pulse-word">${displayWord}</span>
            <span class="pulse-timer" id="fp-seconds">${pace}s</span>
          </button>
        </div>
        <div class="pulse-submeta">#${w.rank} · ${w.script}${hasKanjiPeek && !card.peeked ? ' · tap word to peek' : ''}</div>
      </div>

      ${card.resolved && card.outcome !== 'good' ? `
        <div class="repair-card">
          <div class="repair-top">
            <div>
              <div class="repair-label">${card.outcome === 'timeout' ? 'Ring Closed' : 'Missed'} · #${w.rank}</div>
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
            <span>${w.bricks}</span>
          </div>
          <button class="btn-primary full-width" id="fp-next">Next Word</button>
        </div>
      ` : `
        <div class="choice-grid">
          ${card.choices.map(opt => `
            <button class="choice-btn ${card.resolved && opt.id === w.id ? 'is-correct' : ''}" data-id="${opt.id}">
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

    container.querySelector('#fp-peek')?.addEventListener('click', () => {
      if (!hasKanjiPeek || card.resolved) return;
      card.peeked = true;
      audio.chime('tap');
      render();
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
      audio.stop();
    }
  };
}
