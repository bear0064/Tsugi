import { buildSessionPool, recordAttempt, recordLessonSolved, recordGrammarPattern } from '../engine/fsrs.js';
import { conjugateVerb, buildVerbShiftChoices, buildSlicerPuzzle } from '../engine/grammar.js';
import { shuffle, renderPitchHTML, wordToRomaji } from '../engine/kana.js';
import { escapeHtml, linkifyJapaneseWordsHTML } from '../engine/bricks.js';
import { audio } from '../engine/audio.js';

const SHIFT_CHAIN = [
  { form: 'negative',    label: 'Negative',  cue: 'not doing',  lesson: 10 },
  { form: 'past',        label: 'Past',      cue: 'did it',     lesson: 11 },
  { form: 'te_iru',      label: 'Ongoing',   cue: 'is doing',   lesson: 12 },
  { form: 'potential',   label: 'Potential', cue: 'can do',     lesson: 19 },
  { form: 'conditional', label: 'If たら',   cue: 'if / when',  lesson: 25 },
  { form: 'te_miru',     label: 'Try みる',  cue: 'try doing',  lesson: 26 }
];

function isVerbPos(pos) {
  return pos === 'ichidan' || pos === 'godan' || pos === 'irregular';
}

export function mountJoineryLab(container, ctx) {
  let destroyed = false;

  // Shared Lab submode persisted in settings: 'shift' | 'slicer'
  const getSubmode = () => (ctx.state.settings.labSubmode === 'slicer' ? 'slicer' : 'shift');
  const isPolite = () => ctx.state.settings.register === 'polite';

  // --- Engine Shift state ---
  let shiftVerb = null;
  let shiftStepIdx = 0;
  let shiftChoices = [];
  let shiftCorrect = null;
  let shiftResolved = false;
  let shiftOutcome = null;
  let shiftRevealed = false;
  let shiftPeeked = false;
  let shiftStartTs = 0;
  let shiftCompleted = 0;
  let lastVerbId = null;

  // --- Unspaced Slicer state ---
  let slicerPuzzle = null;
  let selectedCuts = new Set();
  let slicerSolved = false;
  let slicerMistakes = 0;
  let slicerUsedHint = false;
  let slicerStartTs = 0;
  let slicerCompleted = 0;
  let showSlicerEnglish = false;

  function pickNextVerb() {
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    let verbs = pool.filter(w => isVerbPos(w.pos));
    if (!verbs.length) {
      verbs = ctx.dictionary.filter(w => w.rank <= 150 && isVerbPos(w.pos));
    }
    const candidates = verbs.length > 1 ? verbs.filter(v => v.id !== lastVerbId) : verbs;
    const chosen = shuffle(candidates)[0] || verbs[0];
    lastVerbId = chosen?.id || null;
    shiftVerb = chosen;
    shiftStepIdx = 0;
    loadShiftStep();
  }

  function loadShiftStep() {
    if (!shiftVerb) return;
    const step = SHIFT_CHAIN[shiftStepIdx];
    const pack = buildVerbShiftChoices(shiftVerb, step.form, isPolite());
    shiftCorrect = pack ? pack.correct : conjugateVerb(shiftVerb, step.form, isPolite());
    shiftChoices = pack ? pack.choices : [];
    shiftResolved = false;
    shiftOutcome = null;
    shiftRevealed = false;
    shiftPeeked = false;
    shiftStartTs = performance.now();
    render();
  }

  function resolveShift(correct, outcome) {
    if (shiftResolved || !shiftVerb || !shiftCorrect) return;
    shiftResolved = true;
    shiftOutcome = outcome;
    const step = SHIFT_CHAIN[shiftStepIdx];
    const elapsed = performance.now() - shiftStartTs;

    recordAttempt(ctx.state, ctx.dictionary, shiftVerb.id, 'grammar', {
      correct,
      responseMs: elapsed,
      mistakes: correct ? 0 : 1,
      peeked: shiftPeeked
    });
    const shiftLesson = shiftCorrect.lesson || step.lesson;
    recordGrammarPattern(ctx.state, shiftLesson, {
      correct,
      responseMs: elapsed,
      mistakes: correct ? 0 : 1,
      peeked: shiftPeeked
    });
    recordLessonSolved(ctx.state, shiftLesson, correct && !shiftPeeked, correct && !shiftPeeked);

    if (correct) {
      shiftCompleted += 1;
      ctx.state.clausesBuilt += 1;
      audio.chime(shiftStepIdx === SHIFT_CHAIN.length - 1 ? 'join' : 'good');
      ctx.saveState();
      render();
      audio.speak(shiftCorrect.kana || shiftCorrect.jp, { apiKey: ctx.getApiKey() });
    } else {
      audio.chime('miss');
      ctx.saveState();
      render();
    }
  }

  function nextShiftStep() {
    audio.stop();
    if (shiftStepIdx + 1 < SHIFT_CHAIN.length) {
      shiftStepIdx += 1;
      loadShiftStep();
    } else {
      pickNextVerb();
    }
  }

  function nextSlicerPuzzle() {
    audio.stop();
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    slicerPuzzle = buildSlicerPuzzle(pool, ctx.dictionary, {
      polite: isPolite(),
      kanaOnly: ctx.state.settings.scriptMode === 'kana'
    });
    selectedCuts = new Set();
    slicerSolved = false;
    slicerMistakes = 0;
    slicerUsedHint = false;
    showSlicerEnglish = false;
    slicerStartTs = performance.now();
    render();
  }

  function toggleCut(idx) {
    if (slicerSolved) return;
    audio.chime('tap');
    if (selectedCuts.has(idx)) selectedCuts.delete(idx);
    else selectedCuts.add(idx);
    render();
  }

  function checkSlicer() {
    if (!slicerPuzzle || slicerSolved) return;
    const target = slicerPuzzle.cutIndices;
    const exactMatch = selectedCuts.size === target.length && target.every(c => selectedCuts.has(c));

    if (exactMatch) {
      slicerSolved = true;
      slicerCompleted += 1;
      audio.chime('join');
      const elapsed = performance.now() - slicerStartTs;
      for (const w of slicerPuzzle.words) {
        recordAttempt(ctx.state, ctx.dictionary, w.id, 'grammar', {
          correct: slicerMistakes === 0,
          responseMs: elapsed,
          mistakes: slicerMistakes,
          peeked: slicerUsedHint
        });
      }
      ctx.state.clausesBuilt += 1;
      recordGrammarPattern(ctx.state, slicerPuzzle.lesson, {
        correct: slicerMistakes === 0,
        responseMs: elapsed,
        mistakes: slicerMistakes,
        peeked: slicerUsedHint
      });
      recordLessonSolved(ctx.state, slicerPuzzle.lesson, !slicerUsedHint, slicerMistakes === 0 && !slicerUsedHint);
      ctx.saveState();
      render();
      audio.speak(slicerPuzzle.spokenKana, { apiKey: ctx.getApiKey() });
    } else {
      slicerMistakes += 1;
      audio.chime('miss');
      const targetSet = new Set(target);
      const wrongCount = [...selectedCuts].filter(c => !targetSet.has(c)).length;
      const missingCount = target.filter(c => !selectedCuts.has(c)).length;
      if (wrongCount > 0) {
        ctx.toast(`${wrongCount} slice${wrongCount > 1 ? 's' : ''} misplaced — cut right after each particle (が/を/に/で/は).`);
      } else {
        ctx.toast(`Need ${missingCount} more slice${missingCount > 1 ? 's' : ''} between carriages.`);
      }
      render();
      const box = container.querySelector('#sl-strip');
      if (box) {
        box.classList.remove('shake');
        void box.offsetWidth;
        box.classList.add('shake');
      }
    }
  }

  function applySlicerHint() {
    if (!slicerPuzzle || slicerSolved) return;
    const targetSet = new Set(slicerPuzzle.cutIndices);
    // Remove any incorrect cut first
    for (const c of [...selectedCuts]) {
      if (!targetSet.has(c)) {
        selectedCuts.delete(c);
        slicerUsedHint = true;
        audio.chime('tap');
        ctx.toast('Removed an extra slice.');
        render();
        return;
      }
    }
    // Otherwise add the first missing cut
    for (const c of slicerPuzzle.cutIndices) {
      if (!selectedCuts.has(c)) {
        selectedCuts.add(c);
        slicerUsedHint = true;
        audio.chime('tap');
        render();
        return;
      }
    }
  }

  function onKeyDown(e) {
    if (destroyed || ctx.isOverlayOpen()) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (getSubmode() === 'shift') {
      const isRecall = ctx.state.settings.labShiftInput === 'recall';
      if (shiftResolved) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          nextShiftStep();
        }
        return;
      }
      if (isRecall) {
        if (!shiftRevealed && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          shiftRevealed = true;
          audio.chime('tap');
          render();
          if (shiftCorrect) audio.speak(shiftCorrect.kana || shiftCorrect.jp, { apiKey: ctx.getApiKey() });
        } else if (shiftRevealed) {
          if (e.key === '1' || e.key === 'ArrowLeft') resolveShift(false, 'miss');
          if (e.key === '2' || e.key === 'Enter' || e.key === 'ArrowRight') resolveShift(true, 'good');
        }
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const btns = container.querySelectorAll('.shift-choice');
        const idx = Number(e.key) - 1;
        if (btns[idx]) btns[idx].click();
      }
    } else {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (slicerSolved) nextSlicerPuzzle();
        else checkSlicer();
      }
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function renderHeader(submode) {
    const polite = isPolite();
    return `
      <div class="pulse-controls">
        <div class="pulse-ctrl-row">
          <div class="pace-group" role="group" aria-label="Lab drill">
            <button class="pace-btn ${submode === 'shift' ? 'is-active' : ''}" data-lab="shift">Engine Shift</button>
            <button class="pace-btn ${submode === 'slicer' ? 'is-active' : ''}" data-lab="slicer">Slicer</button>
          </div>
          <div class="pace-group" role="group" aria-label="Register">
            <button class="pace-btn ${!polite ? 'is-active' : ''}" data-reg="plain">Plain</button>
            <button class="pace-btn ${polite ? 'is-active' : ''}" data-reg="polite">Polite</button>
          </div>
        </div>
        ${submode === 'shift' ? `
          <div class="pulse-ctrl-row">
            <div class="pace-group" role="group" aria-label="Shift answer mode">
              <button class="pace-btn ${ctx.state.settings.labShiftInput !== 'recall' ? 'is-active' : ''}" data-sinput="quiz">Quiz</button>
              <button class="pace-btn ${ctx.state.settings.labShiftInput === 'recall' ? 'is-active' : ''}" data-sinput="recall">Recall</button>
            </div>
            <span class="circuit-badge">Shifted ${shiftCompleted}</span>
          </div>
        ` : `
          <div class="pulse-ctrl-row">
            <span class="muted small-copy">Tap gaps between characters to slice carriages</span>
            <span class="circuit-badge">Sliced ${slicerCompleted}</span>
          </div>
        `}
      </div>
    `;
  }

  function renderShiftBody() {
    if (!shiftVerb || !shiftCorrect) return '';
    const step = SHIFT_CHAIN[shiftStepIdx];
    const isRecall = ctx.state.settings.labShiftInput === 'recall';
    const posLabel = shiftVerb.pos === 'ichidan' ? 'Ichidan (-る)' : shiftVerb.pos === 'godan' ? 'Godan' : 'Irregular';
    const showKana = ctx.state.settings.scriptMode === 'kana' || shiftPeeked || shiftResolved || shiftRevealed;

    let actionHtml = '';
    if (shiftResolved) {
      actionHtml = `
        <div class="repair-card fade-in">
          <div class="repair-top">
            <div>
              <div class="repair-label">${shiftOutcome === 'good' ? 'Engine Locked' : 'Check Shift'} · ${step.label}</div>
              <div class="shift-answer-jp jp-font">${shiftCorrect.jp}</div>
              <div class="muted small-copy">${shiftCorrect.kana} (${wordToRomaji(shiftCorrect.kana)})</div>
            </div>
            <button class="icon-pill" id="lb-hear-shift">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
          </div>
          <div class="xray-pill">
            <span class="xray-stem jp-font">${shiftCorrect.stem}</span>
            ${shiftCorrect.helper ? `<span class="xray-plus">+</span><span class="xray-helper jp-font">${shiftCorrect.helper}</span>` : ''}
            <span class="xray-rule">${shiftCorrect.shift}</span>
          </div>
          <button class="btn-primary full-width" id="lb-next-shift">
            ${shiftStepIdx + 1 < SHIFT_CHAIN.length ? `Next: ${SHIFT_CHAIN[shiftStepIdx + 1].label} →` : 'Next Verb Engine →'}
          </button>
        </div>
      `;
    } else if (isRecall) {
      actionHtml = !shiftRevealed ? `
        <div class="recall-prompt-box">
          <div class="muted small-copy">Say or think the <strong>${step.label}</strong> (${isPolite() ? 'Polite' : 'Plain'}) form aloud, then reveal.</div>
          <button class="btn-primary full-width" id="lb-reveal-shift">
            <span class="material-symbols-rounded">visibility</span>
            <span>Reveal Form</span>
          </button>
        </div>
      ` : `
        <div class="repair-card fade-in">
          <div class="repair-top">
            <div>
              <div class="repair-label">${step.label} (${isPolite() ? 'Polite' : 'Plain'})</div>
              <div class="shift-answer-jp jp-font">${shiftCorrect.jp}</div>
              <div class="muted small-copy">${shiftCorrect.kana}</div>
            </div>
            <button class="icon-pill" id="lb-hear-shift">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
          </div>
          <div class="xray-pill">
            <span class="xray-stem jp-font">${shiftCorrect.stem}</span>
            ${shiftCorrect.helper ? `<span class="xray-plus">+</span><span class="xray-helper jp-font">${shiftCorrect.helper}</span>` : ''}
            <span class="xray-rule">${shiftCorrect.shift}</span>
          </div>
          <div class="read-actions">
            <button class="btn-tonal flex-1 btn-err-outline" id="lb-grade-miss">Missed</button>
            <button class="btn-primary flex-1" id="lb-grade-good">Got It</button>
          </div>
        </div>
      `;
    } else {
      actionHtml = `
        <div class="choice-grid">
          ${shiftChoices.map((ch, idx) => `
            <button class="choice-btn shift-choice jp-font" data-choice="${ch}">
              <span class="kbd-hint">${idx + 1}</span>
              <span class="choice-text">${ch}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    return `
      <div class="stage-card fade-in">
        <div class="stage-head">
          <span class="meta-tag gold">#${shiftVerb.rank} · ${posLabel}</span>
          <button class="why-chip" id="lb-why">
            <span class="material-symbols-rounded">help</span>
            <span>Why?</span>
          </button>
        </div>

        <div class="shift-ladder is-six" aria-label="6-step mutation ladder">
          ${SHIFT_CHAIN.map((s, idx) => `
            <span class="shift-node ${idx < shiftStepIdx ? 'is-done' : idx === shiftStepIdx ? 'is-now' : ''}">
              ${s.label}
            </span>
          `).join('')}
        </div>

        <div class="shift-hero">
          <button type="button" class="hero-word-btn" id="lb-peek-verb" title="Tap to peek reading & hear plain form">
            ${showKana ? `<span class="peek-furi jp-font">${shiftVerb.kana}</span>` : `<span class="peek-hint">tap to peek reading</span>`}
            <span class="hero-jp jp-font">${ctx.state.settings.scriptMode === 'kana' ? shiftVerb.kana : shiftVerb.kanji}</span>
          </button>
          <div class="shift-meaning">${shiftVerb.emoji} <strong>${escapeHtml(shiftVerb.meaning)}</strong> · <button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(shiftVerb.id)}" title="Open word card &amp; Verb X-Ray">Inspect</button></div>
          <div class="shift-target-pill">
            Mutate → <strong>${step.label}</strong> <span class="muted">(${step.cue} · ${isPolite() ? 'Polite' : 'Plain'})</span>
          </div>
        </div>
      </div>
      ${actionHtml}
    `;
  }

  function renderSlicerBody() {
    if (!slicerPuzzle) return '';
    const needed = slicerPuzzle.cutIndices.length;
    const placedCount = selectedCuts.size;

    return `
      <div class="stage-card fade-in">
        <div class="stage-head">
          <span class="meta-tag gold">Unspaced Slicer · ${needed} ${needed === 1 ? 'cut' : 'cuts'}</span>
          <button class="why-chip" id="lb-why-slicer">
            <span class="material-symbols-rounded">help</span>
            <span>Why?</span>
          </button>
        </div>

        <div class="slicer-strip jp-font ${slicerSolved ? 'is-solved' : ''}" id="sl-strip" aria-label="Unspaced Japanese clause">
          ${slicerPuzzle.chars.map((ch, idx) => {
            const cutPos = idx + 1;
            const hasGapAfter = idx < slicerPuzzle.chars.length - 1;
            const isCut = selectedCuts.has(cutPos);
            const isTargetCut = slicerPuzzle.cutIndices.includes(cutPos);
            return `<span class="sl-char">${ch}</span>${hasGapAfter ? `<button type="button" class="sl-gap ${isCut ? 'is-cut' : ''} ${slicerSolved && isTargetCut ? 'is-ok' : ''}" data-cut="${cutPos}" aria-label="Slice after ${ch}" ${slicerSolved ? 'disabled' : ''}><i></i></button>` : ''}`;
          }).join('')}
        </div>

        <div class="slicer-meta">
          <span>Placed <strong>${placedCount}</strong> / ${needed} cuts</span>
          <button type="button" class="inline-link-btn" id="sl-toggle-en">${showSlicerEnglish || slicerSolved ? 'Hide English' : 'Peek English'}</button>
        </div>

        ${showSlicerEnglish || slicerSolved ? `
          <div class="slicer-english">“${slicerPuzzle.english}”</div>
        ` : ''}

        ${!slicerSolved ? `
          <div class="weaver-actions">
            <button class="chip-toggle" id="sl-clear">Clear</button>
            <button class="chip-toggle" id="sl-hint">Hint</button>
            <button class="btn-primary flex-1" id="sl-check">Check Slices</button>
          </div>
        ` : `
          <div class="train-diagram fade-in">
            ${slicerPuzzle.chunks.map(c => `
              <div class="train-car is-${c.kind} is-tappable" role="button" tabindex="0" data-speak-chunk="${escapeHtml(c.kana)}" title="Tap word to inspect · tap card to hear">
                <div class="car-jp jp-font">${linkifyJapaneseWordsHTML(c.surface, ctx.dictionary, 'is-car-link')}</div>
                <div class="car-gloss">${c.kana !== c.surface ? `${escapeHtml(c.kana)} · ` : ''}${escapeHtml(c.gloss)}</div>
              </div>
            `).join('')}
          </div>
          <div class="inspect-micro-hint">Tap any underlined word to expand · tap card edge to hear</div>
          <div class="muted small-copy">${linkifyJapaneseWordsHTML(slicerPuzzle.explanation, ctx.dictionary)}</div>
          <div class="read-actions">
            <button class="btn-tonal" id="sl-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button class="btn-primary flex-1" id="sl-next">Next Clause →</button>
          </div>
        `}
      </div>
    `;
  }

  function render() {
    if (destroyed) return;
    const submode = getSubmode();
    container.innerHTML = renderHeader(submode) + (submode === 'shift' ? renderShiftBody() : renderSlicerBody());

    // Header listeners
    container.querySelectorAll('[data-lab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.lab === 'slicer' ? 'slicer' : 'shift';
        if (next === getSubmode()) return;
        ctx.state.settings.labSubmode = next;
        ctx.saveState();
        audio.chime('tap');
        if (next === 'shift' && !shiftVerb) pickNextVerb();
        else if (next === 'slicer' && !slicerPuzzle) nextSlicerPuzzle();
        else render();
      });
    });

    container.querySelectorAll('[data-reg]').forEach(btn => {
      btn.addEventListener('click', () => {
        ctx.state.settings.register = btn.dataset.reg;
        ctx.saveState();
        audio.chime('tap');
        if (getSubmode() === 'shift') loadShiftStep();
        else nextSlicerPuzzle();
      });
    });

    container.querySelectorAll('[data-sinput]').forEach(btn => {
      btn.addEventListener('click', () => {
        ctx.state.settings.labShiftInput = btn.dataset.sinput;
        ctx.saveState();
        loadShiftStep();
      });
    });

    // Engine Shift listeners
    container.querySelector('#lb-why')?.addEventListener('click', () => {
      const step = SHIFT_CHAIN[shiftStepIdx];
      ctx.openSchematic(shiftCorrect?.lesson || step?.lesson || 9);
    });
    container.querySelector('#lb-peek-verb')?.addEventListener('click', () => {
      shiftPeeked = true;
      audio.speak(shiftVerb.kana, { apiKey: ctx.getApiKey() });
      render();
    });
    container.querySelectorAll('.shift-choice').forEach(btn => {
      btn.addEventListener('click', () => {
        const ok = btn.dataset.choice === shiftCorrect?.jp;
        resolveShift(ok, ok ? 'good' : 'miss');
      });
    });
    container.querySelector('#lb-reveal-shift')?.addEventListener('click', () => {
      shiftRevealed = true;
      audio.chime('tap');
      render();
      if (shiftCorrect) audio.speak(shiftCorrect.kana || shiftCorrect.jp, { apiKey: ctx.getApiKey() });
    });
    container.querySelector('#lb-grade-miss')?.addEventListener('click', () => resolveShift(false, 'miss'));
    container.querySelector('#lb-grade-good')?.addEventListener('click', () => resolveShift(true, 'good'));
    container.querySelector('#lb-hear-shift')?.addEventListener('click', () => {
      if (shiftCorrect) audio.speak(shiftCorrect.kana || shiftCorrect.jp, { apiKey: ctx.getApiKey() });
    });
    container.querySelector('#lb-next-shift')?.addEventListener('click', () => nextShiftStep());

    // Slicer listeners
    container.querySelector('#lb-why-slicer')?.addEventListener('click', () => {
      ctx.openSchematic(slicerPuzzle?.lesson || 1);
    });
    container.querySelectorAll('.sl-gap').forEach(btn => {
      btn.addEventListener('click', () => toggleCut(Number(btn.dataset.cut)));
    });
    container.querySelector('#sl-toggle-en')?.addEventListener('click', () => {
      showSlicerEnglish = !showSlicerEnglish;
      render();
    });
    container.querySelector('#sl-clear')?.addEventListener('click', () => {
      selectedCuts = new Set();
      render();
    });
    container.querySelector('#sl-hint')?.addEventListener('click', () => applySlicerHint());
    container.querySelector('#sl-check')?.addEventListener('click', () => checkSlicer());
    container.querySelector('#sl-hear')?.addEventListener('click', () => {
      if (slicerPuzzle) audio.speak(slicerPuzzle.spokenKana, { apiKey: ctx.getApiKey() });
    });
    container.querySelector('#sl-next')?.addEventListener('click', () => nextSlicerPuzzle());
    container.querySelectorAll('[data-speak-chunk]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (e.target.closest?.('[data-inspect-word]')) return;
        audio.speak(btn.dataset.speakChunk, { apiKey: ctx.getApiKey() });
      });
    });
  }

  if (getSubmode() === 'slicer') nextSlicerPuzzle();
  else pickNextVerb();

  return {
    destroy() {
      destroyed = true;
      window.removeEventListener('keydown', onKeyDown);
      audio.stop();
    }
  };
}
