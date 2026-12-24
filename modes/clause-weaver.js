import { buildSessionPool, recordAttempt } from '../engine/fsrs.js';
import { buildWeaverPuzzle } from '../engine/grammar.js';
import { audio } from '../engine/audio.js';

export function mountClauseWeaver(container, ctx) {
  let destroyed = false;
  let puzzle = null;
  let placed = []; // [{ surface, kind, wordId }]
  let solved = false;
  let mistakes = 0;
  let startTs = 0;
  let solvedCount = 0;
  let showGlosses = false;

  function nextPuzzle() {
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    puzzle = buildWeaverPuzzle(pool, ctx.dictionary);
    placed = [];
    solved = false;
    mistakes = 0;
    startTs = performance.now();
    render();
  }

  function addTile(surface, kind, wordId = null) {
    if (solved) return;
    audio.chime('tap');
    placed.push({ surface, kind, wordId });
    if (placed.length === puzzle.expectedSequence.length) {
      checkAnswer(true);
    } else {
      render();
    }
  }

  function removeAt(idx) {
    if (solved) return;
    audio.chime('tap');
    placed.splice(idx, 1);
    render();
  }

  function checkAnswer(auto = false) {
    if (!puzzle || solved) return;
    const built = placed.map(p => p.surface);
    const exact = built.length === puzzle.expectedSequence.length &&
      built.every((val, i) => val === puzzle.expectedSequence[i]);

    if (exact) {
      solved = true;
      solvedCount += 1;
      audio.chime('join');
      const elapsed = performance.now() - startTs;
      const involvedWords = puzzle.tokens.filter(t => t.word).map(t => t.word);
      for (const w of involvedWords) {
        recordAttempt(ctx.state, ctx.dictionary, w.id, 'grammar', {
          correct: mistakes === 0,
          responseMs: elapsed,
          mistakes
        });
      }
      ctx.state.clausesBuilt += 1;
      ctx.saveState();
      render();
      audio.speak(puzzle.fullKana, { apiKey: ctx.getApiKey() });
    } else {
      mistakes += 1;
      audio.chime('miss');
      render();
      const track = container.querySelector('#cw-track');
      if (track) {
        track.classList.remove('shake');
        void track.offsetWidth;
        track.classList.add('shake');
      }
      if (!auto) ctx.toast('Order or particle mismatch — tap any chip to remove it.');
    }
  }

  function onKeyDown(e) {
    if (destroyed || ctx.isOverlayOpen()) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (solved) {
        audio.stop();
        nextPuzzle();
      } else if (placed.length) {
        checkAnswer(false);
      }
    } else if (e.key === 'Backspace' && !solved && placed.length) {
      e.preventDefault();
      removeAt(placed.length - 1);
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function render() {
    if (destroyed || !puzzle) return;
    const usedWordIds = new Set(placed.filter(p => p.wordId).map(p => p.wordId));
    const totalSlots = puzzle.expectedSequence.length;

    container.innerHTML = `
      <div class="circuit-bar">
        <span class="step-pill is-active">Clause Weaver · Active 12 Board</span>
        <span class="circuit-badge">Built ${solvedCount}</span>
      </div>

      <div class="stage-card fade-in">
        <div class="stage-meta">
          <span class="meta-tag gold">Build This Clause (${totalSlots} pieces)</span>
          <button class="why-chip" id="cw-why">
            <span class="material-symbols-rounded">schema</span>
            <span>Why?</span>
          </button>
        </div>

        <div class="weaver-target">“${puzzle.english}”</div>

        <div class="slot-progress" aria-label="${placed.length} of ${totalSlots} pieces placed">
          ${Array.from({ length: totalSlots }, (_, i) => `
            <span class="slot-dot ${i < placed.length ? (solved ? 'is-solved' : 'is-filled') : ''}"></span>
          `).join('')}
        </div>

        <div class="weaver-track ${solved ? 'is-solved' : ''}" id="cw-track">
          ${placed.length === 0
            ? `<span class="track-placeholder">Tap words &amp; particles below in Japanese order…</span>`
            : placed.map((item, idx) => `
                <button class="placed-chip is-${item.kind} jp-font" data-rm="${idx}" title="Tap to remove">
                  ${item.surface}
                </button>
              `).join('')
          }
        </div>

        ${solved ? `
          <div class="train-diagram">
            ${puzzle.cars.map(car => {
              const speakable = car.kind !== 'ghost' && (car.kana || car.jp);
              return `
                <button type="button" class="train-car is-${car.kind} ${speakable ? 'is-tappable' : ''}" ${speakable ? `data-speak="${car.kana || car.jp}" title="Tap to hear chunk"` : 'disabled'}>
                  <div class="car-jp jp-font">${car.jp}</div>
                  <div class="car-gloss">${car.gloss}</div>
                </button>
              `;
            }).join('')}
          </div>
          <div class="read-note">${puzzle.explanation}</div>
          <div class="read-actions">
            <button class="btn-tonal" id="cw-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button class="btn-primary flex-1" id="cw-next">
              <span>Next Clause</span>
              <span class="material-symbols-rounded">arrow_forward</span>
            </button>
          </div>
        ` : `
          <div class="weaver-toolbar">
            <div class="row-gap">
              <button class="chip-toggle" id="cw-undo" ${placed.length ? '' : 'disabled'}>Undo</button>
              <button class="chip-toggle" id="cw-clear" ${placed.length ? '' : 'disabled'}>Clear</button>
              <button class="chip-toggle" id="cw-hint">Hint</button>
            </div>
            <button class="btn-primary compact" id="cw-check" ${placed.length ? '' : 'disabled'}>Check Join</button>
          </div>
        `}
      </div>

      ${!solved ? `
        <div class="row-between">
          <span class="dock-label">Word Tiles (Active 12)</span>
          <button class="chip-toggle ${showGlosses ? 'is-active' : ''}" id="cw-gloss-toggle">
            ${showGlosses ? 'Hide Glosses' : 'Peek Glosses'}
          </button>
        </div>
        <div class="weaver-words">
          ${puzzle.wordTiles.map(w => `
            <button class="board-word-btn ${usedWordIds.has(w.id) ? 'is-used' : ''}" data-wid="${w.id}" data-surf="${w.kanji}">
              <span class="bw-jp jp-font">${w.kanji}</span>
              <span class="bw-kana">${showGlosses ? w.meaning.split('/')[0] : (w.kana !== w.kanji ? w.kana : w.emoji)}</span>
            </button>
          `).join('')}
        </div>

        <div class="dock-label">Particle Couplers</div>
        <div class="particle-dock">
          ${puzzle.particles.map(p => `
            <button class="particle-btn jp-font" data-part="${p}">${p}</button>
          `).join('')}
        </div>
      ` : ''}
    `;

    container.querySelector('#cw-why')?.addEventListener('click', () => ctx.openSchematic(puzzle.lesson));
    container.querySelector('#cw-hear')?.addEventListener('click', () => audio.speak(puzzle.fullKana, { apiKey: ctx.getApiKey() }));
    container.querySelector('#cw-next')?.addEventListener('click', () => { audio.stop(); nextPuzzle(); });

    container.querySelectorAll('.train-car[data-speak]').forEach(car => {
      car.addEventListener('click', () => {
        car.classList.add('is-speaking');
        setTimeout(() => car.classList.remove('is-speaking'), 700);
        audio.speak(car.dataset.speak, { apiKey: ctx.getApiKey() });
      });
    });

    container.querySelector('#cw-gloss-toggle')?.addEventListener('click', () => {
      showGlosses = !showGlosses;
      render();
    });

    container.querySelector('#cw-undo')?.addEventListener('click', () => {
      if (placed.length) removeAt(placed.length - 1);
    });
    container.querySelector('#cw-clear')?.addEventListener('click', () => {
      placed = [];
      render();
    });
    container.querySelector('#cw-hint')?.addEventListener('click', () => {
      const nextIdx = placed.length;
      if (nextIdx < puzzle.expectedSequence.length) {
        const expectedSurf = puzzle.expectedSequence[nextIdx];
        const tok = puzzle.tokens[nextIdx];
        addTile(expectedSurf, tok.word ? 'word' : 'particle', tok.word ? tok.word.id : null);
      }
    });
    container.querySelector('#cw-check')?.addEventListener('click', () => checkAnswer(false));

    container.querySelectorAll('.placed-chip').forEach(btn => {
      btn.addEventListener('click', () => removeAt(Number(btn.dataset.rm)));
    });
    container.querySelectorAll('.board-word-btn').forEach(btn => {
      btn.addEventListener('click', () => addTile(btn.dataset.surf, 'word', btn.dataset.wid));
    });
    container.querySelectorAll('.particle-btn').forEach(btn => {
      btn.addEventListener('click', () => addTile(btn.dataset.part, 'particle', null));
    });
  }

  nextPuzzle();

  return {
    destroy() {
      destroyed = true;
      window.removeEventListener('keydown', onKeyDown);
      audio.stop();
    }
  };
}
