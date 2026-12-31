import { buildSessionPool, recordAttempt, recordLessonSolved, recordGrammarPattern, resolveClauseRegister, getRegisterContext, getWordPosLabel } from '../engine/fsrs.js';
import { buildWeaverPuzzle, validateWeaverBuild, getNextWeaverHint } from '../engine/grammar.js';
import { escapeHtml, linkifyJapaneseWordsHTML, findWordForToken } from '../engine/bricks.js';
import { audio } from '../engine/audio.js';

const PARTICLE_CUES = {
  'が': 'Next: the subject-marker particle (who/what performs or is)',
  'を': 'Next: the direct-target particle (what gets acted on)',
  'に': 'Next: the destination or target-point particle',
  'で': 'Next: the arena / location-of-action particle',
  'は': 'Next: the topic-flag particle (sets the outer frame)',
  'の': 'Next: the connector / noun-box particle',
  'だ': 'Next: the Casual copula Engine closer ("is")',
  'です': 'Next: the Everyday copula Engine closer ("is")'
};

/**
 * Generates a grammatical role cue for the next needed token without revealing the tile.
 */
export function describeWeaverCue(token) {
  if (!token) return { kind: 'word', text: 'Next: pick the next piece of the clause.' };
  if (!token.word) {
    return {
      kind: 'particle',
      text: PARTICLE_CUES[token.surface] || 'Next: pick a logical particle from the dock.'
    };
  }
  if (token.role === 'engine') {
    return {
      kind: 'word',
      text: 'Next: the sentence Engine (verb or adjective at the end).'
    };
  }
  if (token.word.pos === 'i_adj' || token.word.pos === 'na_adj') {
    return {
      kind: 'word',
      text: 'Next: a descriptive word tile from the board.'
    };
  }
  return {
    kind: 'word',
    text: 'Next: a noun/word tile (subject, place, or object) from the board.'
  };
}

/**
 * Pure grading contract for Clause Weaver anti-abuse scaffolding:
 * - revealed: Guided Walkthrough (0 positive FSRS credit, no clause/lesson increment, 1 honest lapse)
 * - hintsUsed >= 1: Assisted solve (capped at Grade 2 Hard via peeked: true, lesson marked assisted)
 * - cueUsed only: Role-cued solve (capped at Grade 3 Good via effectiveMistakes >= 1)
 * - clean: Normal FSRS grading
 */
export function resolveWeaverCredit({ hintsUsed = 0, cueUsed = false, revealed = false, mistakes = 0 } = {}) {
  if (revealed) {
    return {
      mode: 'revealed',
      creditPositive: false,
      logRevealLapse: true,
      incrementClauses: false,
      recordLesson: false,
      unassistedLesson: false,
      peeked: true,
      effectiveMistakes: Math.max(1, mistakes)
    };
  }
  if (hintsUsed >= 1) {
    return {
      mode: 'assisted',
      creditPositive: true,
      logRevealLapse: false,
      incrementClauses: true,
      recordLesson: true,
      unassistedLesson: false,
      peeked: true,
      effectiveMistakes: Math.max(1, mistakes)
    };
  }
  if (cueUsed) {
    return {
      mode: 'cued',
      creditPositive: true,
      logRevealLapse: false,
      incrementClauses: true,
      recordLesson: true,
      unassistedLesson: mistakes === 0,
      peeked: false,
      effectiveMistakes: Math.max(1, mistakes)
    };
  }
  return {
    mode: 'clean',
    creditPositive: true,
    logRevealLapse: false,
    incrementClauses: true,
    recordLesson: true,
    unassistedLesson: mistakes === 0,
    peeked: false,
    effectiveMistakes: mistakes
  };
}

function shuffleCopy(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Blends the Active 12 session pool with a small rotating slice of already-graduated
 * structural anchors (verbs, nouns/places, adjectives) so Clause Weaver keeps rich
 * particle/template variety even when Active 12 is heavy on katakana objects.
 */
export function buildWeaverPool(state, dictionary, maxAnchors = 8) {
  const basePool = buildSessionPool(state, dictionary, 12);
  const baseIds = new Set(basePool.map(w => w.id));
  const graduated = (dictionary || []).filter(w => state?.progress?.[w.id]?.graduated && !baseIds.has(w.id));
  if (!graduated.length || maxAnchors <= 0) return basePool;

  const isVerb = (w) => w.pos === 'ichidan' || w.pos === 'godan' || w.pos === 'irregular';
  const isAdj = (w) => w.pos === 'i_adj' || w.pos === 'na_adj';

  const picked = [];
  const pickedIds = new Set();
  const take = (list, limit) => {
    for (const w of shuffleCopy(list)) {
      if (picked.length >= maxAnchors || limit <= 0) break;
      if (!pickedIds.has(w.id)) {
        picked.push(w);
        pickedIds.add(w.id);
        limit -= 1;
      }
    }
  };

  take(graduated.filter(isVerb), 3);
  take(graduated.filter(w => w.pos === 'noun'), 3);
  take(graduated.filter(isAdj), 2);
  if (picked.length < maxAnchors) {
    take(graduated, maxAnchors - picked.length);
  }
  return [...basePool, ...picked];
}

function getPuzzleEngineSurface(puzzle) {
  if (!puzzle?.tokens?.length) return '';
  const eng = puzzle.tokens.find(t => t.role === 'engine') || puzzle.tokens[puzzle.tokens.length - 1];
  return eng?.surface || '';
}

/**
 * Re-rolls Clause Weaver generation to avoid repeating recent clauses or repeating
 * the same sentence Engine (e.g. 見る) back-to-back, while preferring clauses that
 * include at least one Active 12 word.
 */
export function selectDiverseWeaverPuzzle(buildFn, { recentClauses = [], lastEngine = '', activeIds = new Set(), maxAttempts = 12 } = {}) {
  const recentSet = new Set(recentClauses);
  const activeSet = activeIds instanceof Set ? activeIds : new Set(activeIds || []);
  let best = null;
  let bestScore = -1;

  const attempts = Math.max(1, maxAttempts);
  for (let i = 0; i < attempts; i++) {
    const cand = buildFn();
    if (!cand) continue;
    const key = cand.fullJp || (cand.expectedSequence || []).join(' ');
    const engSurf = getPuzzleEngineSurface(cand);
    const isFreshClause = !recentSet.has(key);
    const isFreshEngine = !lastEngine || !engSurf || engSurf !== lastEngine;
    const hasActiveWord = activeSet.size === 0 || (cand.tokens || []).some(t => t.word && activeSet.has(t.word.id));

    const score = (isFreshClause ? 4 : 0) + (isFreshEngine ? 2 : 0) + (hasActiveWord ? 1 : 0);
    if (score > bestScore) {
      best = cand;
      bestScore = score;
    }
    if (score === 7) break;
  }
  return best;
}

export function mountClauseWeaver(container, ctx) {
  let destroyed = false;
  const getGlueDict = () => ctx.glueDictionary || ctx.dictionary;
  let puzzle = null;
  let placed = [];
  let solved = false;
  let revealed = false;
  let nuanceNote = '';
  let mistakes = 0;
  let hintsUsed = 0;
  let cueUsed = false;
  let cueText = '';
  let cueKind = '';
  let cueSlotIdx = -1;
  let selectedIdx = -1;
  let dragIdx = -1;
  let dragOverIdx = -1;
  let startTs = 0;
  let solvedCount = 0;
  let tileHintLevel = 0;
  let cardRegister = 'plain';
  let cardRegisterInitial = 'plain';
  let cardRegisterOverridden = false;
  let recentClauses = [];
  let lastEngine = '';

  function clearCue() {
    cueText = '';
    cueKind = '';
    cueSlotIdx = -1;
  }

  function nextPuzzle() {
    cardRegister = resolveClauseRegister(ctx.state.settings.register, solvedCount);
    cardRegisterInitial = cardRegister;
    cardRegisterOverridden = false;
    const pool = buildWeaverPool(ctx.state, ctx.dictionary, 8);
    const activeSet = new Set(ctx.state.activeIds || []);
    puzzle = selectDiverseWeaverPuzzle(() => buildWeaverPuzzle(pool, getGlueDict(), { polite: cardRegister === 'polite' }), {
      recentClauses,
      lastEngine,
      activeIds: activeSet,
      maxAttempts: 12
    });
    if (puzzle) {
      const key = puzzle.fullJp || (puzzle.expectedSequence || []).join(' ');
      recentClauses = [...recentClauses.filter(k => k !== key), key].slice(-6);
      lastEngine = getPuzzleEngineSurface(puzzle);
    }
    placed = [];
    solved = false;
    revealed = false;
    nuanceNote = '';
    mistakes = 0;
    hintsUsed = 0;
    cueUsed = false;
    tileHintLevel = 0;
    clearCue();
    selectedIdx = -1;
    dragIdx = -1;
    dragOverIdx = -1;
    startTs = performance.now();
    render();
  }

  function speakCurrentClause() {
    if (!puzzle) return;
    const isPolite = cardRegister === 'polite';
    const text = (isPolite && puzzle.politeKana) ? puzzle.politeKana : (puzzle.fullKana || puzzle.fullJp);
    audio.speak(text.replace(/\s+/g, ''), { apiKey: ctx.getApiKey() });
  }

  function addTile(surface, kind, wordId = null) {
    if (solved || revealed) return;
    audio.chime('tap');
    clearCue();
    placed.push({ surface, kind, wordId });
    if (placed.length === puzzle.expectedSequence.length) {
      checkAnswer(true);
    } else {
      render();
    }
  }

  function removeAt(idx) {
    if (solved || revealed) return;
    if (idx < 0 || idx >= placed.length) return;
    audio.chime('tap');
    clearCue();
    placed.splice(idx, 1);
    if (selectedIdx === idx) selectedIdx = -1;
    else if (selectedIdx > idx) selectedIdx -= 1;
    render();
  }

  function movePlacedTile(fromIdx, toIdx) {
    if (solved || revealed) return;
    if (fromIdx === toIdx) return;
    if (fromIdx < 0 || fromIdx >= placed.length || toIdx < 0 || toIdx >= placed.length) return;
    const [item] = placed.splice(fromIdx, 1);
    placed.splice(toIdx, 0, item);
    selectedIdx = -1;
    clearCue();
    audio.chime('tap');
    render();
  }

  function revealAnswer() {
    if (!puzzle || solved || revealed) return;
    revealed = true;
    clearCue();
    const revealSrc = puzzle.buildTokens || puzzle.tokens;
    placed = revealSrc.map(t => ({
      surface: t.surface,
      kind: t.word ? 'word' : 'particle',
      wordId: t.word ? t.word.id : null
    }));

    const credit = resolveWeaverCredit({ hintsUsed, cueUsed, revealed: true, mistakes });
    if (credit.logRevealLapse) {
      const responseMs = Math.round(performance.now() - startTs);
      const wordTokens = puzzle.tokens.filter(t => t.word);
      const primaryTok = wordTokens.find(t => t.role === 'engine') || wordTokens[wordTokens.length - 1] || wordTokens[0];
      if (primaryTok?.word?.id) {
        recordAttempt(ctx.state, ctx.dictionary, primaryTok.word.id, 'grammar', {
          correct: false,
          responseMs,
          mistakes: credit.effectiveMistakes,
          peeked: true
        });
      }
      if (puzzle.lesson) {
        recordGrammarPattern(ctx.state, puzzle.lesson, {
          correct: false,
          responseMs,
          mistakes: credit.effectiveMistakes,
          peeked: true
        });
      }
    }

    audio.chime('tap');
    ctx.saveState();
    render();
    speakCurrentClause();
  }

  function checkAnswer(autoSubmit = false) {
    if (!puzzle || solved || revealed) return;
    const verdict = validateWeaverBuild(placed, puzzle);
    if (verdict.valid) {
      solved = true;
      clearCue();
      solvedCount += 1;
      nuanceNote = verdict.nuanceNote || verdict.note || '';

      const credit = resolveWeaverCredit({ hintsUsed, cueUsed, revealed: false, mistakes });
      const responseMs = Math.round(performance.now() - startTs);

      if (credit.creditPositive) {
        const seenWordIds = new Set();
        for (const t of puzzle.tokens) {
          if (t.word && !seenWordIds.has(t.word.id)) {
            seenWordIds.add(t.word.id);
            recordAttempt(ctx.state, ctx.dictionary, t.word.id, 'grammar', {
              correct: true,
              responseMs,
              mistakes: credit.effectiveMistakes,
              peeked: credit.peeked
            });
          }
        }
      }
      if (credit.incrementClauses) {
        ctx.state.clausesBuilt = (ctx.state.clausesBuilt || 0) + 1;
      }
      if (puzzle.lesson) {
        recordGrammarPattern(ctx.state, puzzle.lesson, {
          correct: credit.creditPositive,
          responseMs,
          mistakes: credit.effectiveMistakes,
          peeked: credit.peeked
        });
      }
      if (credit.recordLesson && puzzle.lesson) {
        recordLessonSolved(ctx.state, puzzle.lesson, credit.unassistedLesson, mistakes === 0 && credit.unassistedLesson);
      }
      if (verdict.swappedTopic && credit.recordLesson) {
        recordLessonSolved(ctx.state, 3, credit.unassistedLesson, mistakes === 0 && credit.unassistedLesson);
      }

      audio.chime('ok');
      ctx.saveState();
      ctx.maybeBackupNudge();
      render();
      speakCurrentClause();
    } else {
      mistakes += 1;
      audio.chime('miss');
      const track = container.querySelector('.weaver-track');
      if (track) {
        track.classList.remove('shake');
        void track.offsetWidth;
        track.classList.add('shake');
      }
      if (!autoSubmit || placed.length === puzzle.expectedSequence.length) {
        ctx.toast(verdict.reason || verdict.message || 'Check particle roles and put the Engine at the end.');
      }
      render();
    }
  }

  function onKeyDown(e) {
    if (destroyed || ctx.isOverlayOpen()) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (solved || revealed) {
        nextPuzzle();
      } else if (placed.length) {
        checkAnswer(false);
      }
    } else if (e.key === 'Backspace' && !solved && !revealed && placed.length) {
      e.preventDefault();
      removeAt(placed.length - 1);
    }
  }

  window.addEventListener('keydown', onKeyDown);

  function render() {
    if (destroyed || !puzzle) return;
    const finished = solved || revealed;
    const isPolite = cardRegister === 'polite';
    const regCtx = getRegisterContext(cardRegister);
    const isUnspaced = !!ctx.state.settings.unspacedReading;
    const isKanaOnly = ctx.state.settings.scriptMode === 'kana';
    const usedWordIds = new Set(placed.filter(p => p.wordId).map(p => p.wordId));
    const activeCars = (isPolite && puzzle.politeCars) ? puzzle.politeCars : (puzzle.cars || []);
    const activeTokens = isPolite ? (puzzle.politeTokens || puzzle.tokens) : puzzle.tokens;
    const activeSentence = (isPolite && puzzle.politeJp) ? puzzle.politeJp : puzzle.fullJp;
    const activeExplanation = isPolite ? (puzzle.politeExplanation || puzzle.explanation) : puzzle.explanation;
    const displaySentence = isUnspaced ? activeSentence.replace(/\s+/g, '') : activeSentence;

    const hintBtnLabel = hintsUsed >= 1
      ? 'Reveal'
      : (cueSlotIdx === placed.length ? 'Place 1 Tile' : 'Hint');
    const hintBtnClass = hintsUsed >= 1
      ? 'chip-toggle is-reveal'
      : (cueSlotIdx === placed.length ? 'chip-toggle is-active' : 'chip-toggle');

    container.innerHTML = `
      <div class="circuit-bar">
        <div class="circuit-steps">
          <span class="step-pill is-active">Clause Weaver</span>
          <span class="circuit-badge">Built ${solvedCount}</span>
        </div>
        <div class="row-wrap" style="gap:6px;">
          ${finished ? `
            <div class="pace-group" role="group" aria-label="Compare Casual vs Everyday on this clause">
              <button type="button" class="pace-btn ${!isPolite ? 'is-active' : ''}" data-cw-reg="plain" title="Compare Casual / タメ口 (this card only)">Casual</button>
              <button type="button" class="pace-btn ${isPolite ? 'is-active' : ''}" data-cw-reg="polite" title="Compare Everyday / です・ます (this card only)">Everyday</button>
            </div>
          ` : (() => {
            const hideRom = !!ctx.state.settings.hideRomaji;
            const hintActive = tileHintLevel > 0;
            const hintBtnTxt = hideRom
              ? (tileHintLevel === 0 ? 'Kana' : tileHintLevel === 1 ? 'Meanings' : 'Hide Hints')
              : (tileHintLevel === 0 ? 'Meanings' : 'Kana');
            return `<button type="button" class="chip-toggle ${hintActive ? 'is-active' : ''}" id="cw-glosses" title="Cycle tile hints">${hintBtnTxt}</button>`;
          })()}
          <button type="button" class="why-chip" id="cw-why">Why?</button>
        </div>
      </div>

      <div class="stage-card fade-in">
        ${!finished ? `
          <div class="register-context-bar weaver-reg-bar ${isPolite ? 'is-polite' : 'is-plain'}" id="cw-pre-reg-context">
            <span class="reg-ctx-badge">${escapeHtml(regCtx.badge)}</span>
            <span class="reg-ctx-hint">${escapeHtml(regCtx.hint)}</span>
          </div>
        ` : ''}
        ${puzzle.spotlightContext?.question ? `<div class="spotlight-tag">${escapeHtml(puzzle.spotlightContext.question)}</div>` : ''}
        <div class="weaver-target">“${escapeHtml(puzzle.english)}”</div>

        <div class="slot-progress" aria-label="Clause slots">
          ${puzzle.expectedSequence.map((_, i) => `
            <span class="slot-dot ${i < placed.length ? (revealed ? 'is-revealed' : (solved ? 'is-solved' : 'is-filled')) : ''}"></span>
          `).join('')}
        </div>

        <div class="weaver-track ${revealed ? 'is-revealed' : (solved ? 'is-solved' : '')}">
          ${finished ? `
            <div class="cw-solved-wrap">
              <div class="register-context-bar ${isPolite ? 'is-polite' : 'is-plain'}" id="cw-reg-context">
                <span class="reg-ctx-badge">${escapeHtml(regCtx.badge)}</span>
                <span class="reg-ctx-hint">${escapeHtml(cardRegisterOverridden ? 'Comparing on this card only' : regCtx.hint)}</span>
              </div>
              <div class="read-sentence ${isUnspaced ? 'is-unspaced' : ''}" style="background:transparent;padding:4px 0;gap:${isUnspaced ? '0px' : '6px'};">
                ${activeTokens.map(t => {
                  const text = isKanaOnly ? (t.kana || t.surface) : t.surface;
                  const resolvedWord = findWordForToken(t, getGlueDict());
                  if (resolvedWord) {
                    return `<button type="button" class="cw-solved-word jp-font ${t.role === 'engine' ? 'is-engine' : ''}" data-inspect-word="${escapeHtml(resolvedWord.id)}" title="Inspect ${escapeHtml(resolvedWord.kanji)} (${escapeHtml(resolvedWord.kana)})">${escapeHtml(text)}</button>`;
                  }
                  return `<span class="cw-solved-part jp-font ${t.role === 'particle' ? 'is-particle' : ''}">${escapeHtml(text)}</span>`;
                }).join('')}
              </div>
              <div class="inspect-micro-hint">Tap any underlined word to expand</div>
            </div>
          ` : (placed.length ? placed.map((p, idx) => `
            <span class="placed-chip-wrap ${p.kind === 'particle' ? 'is-particle' : ''} ${selectedIdx === idx ? 'is-selected' : ''} ${dragOverIdx === idx ? 'is-drop-target' : ''}" data-drag-idx="${idx}" draggable="true">
              <button type="button" class="placed-chip jp-font ${p.kind === 'particle' ? 'is-particle' : ''}" data-move-chip="${idx}" title="Drag to reorder, or tap to select &amp; move">
                ${escapeHtml(p.surface)}
              </button>
              <button type="button" class="placed-rm" data-rm="${idx}" aria-label="Remove ${escapeHtml(p.surface)}" title="Remove">×</button>
            </span>
          `).join('') : `
            <span class="track-placeholder">Tap words &amp; particles below to build the clause</span>
          `)}
        </div>
        ${!finished && placed.length >= 2 ? `
          <div class="weaver-reorder-hint">
            ${selectedIdx >= 0
              ? `Selected <strong>${escapeHtml(placed[selectedIdx]?.surface || '')}</strong> — tap another tile to move here, or <button type="button" class="inline-link-btn" id="cw-cancel-select">cancel</button>`
              : `Drag any tile to reorder (or tap a tile to select &amp; move) · × removes one`}
          </div>
        ` : ''}

        ${cueText && !finished ? `
          <div class="weaver-cue fade-in">${escapeHtml(cueText)}</div>
        ` : ''}

        ${revealed ? `
          <div class="weaver-walkthrough-banner">Guided Walkthrough — study the structure (no credit logged)</div>
        ` : ''}

        ${solved && hintsUsed > 0 ? `
          <div class="weaver-assisted-note">Solved with 1 hint tile (FSRS capped at Hard)</div>
        ` : ''}

        ${solved && nuanceNote ? `
          <div class="nuance-banner">${escapeHtml(nuanceNote)}</div>
        ` : ''}

        ${finished ? `
          <div class="train-diagram">
            ${activeCars.map(c => {
              const speakable = c.kind !== 'ghost' && c.jp && !c.jp.includes('→') && !c.jp.includes('+');
              const speakVal = (c.kana || c.jp || '').replace(/\s+/g, '');
              const carJpHtml = c.kind === 'ghost' ? escapeHtml(c.jp) : linkifyJapaneseWordsHTML(c.jp, getGlueDict(), 'is-car-link');
              return `
                <div class="train-car is-${c.kind} ${speakable ? 'is-tappable' : ''}" ${speakable ? `role="button" tabindex="0" data-cw-speak="${escapeHtml(speakVal)}" title="Tap word to inspect · tap card to hear"` : ''}>
                  <div class="car-jp jp-font">${carJpHtml}</div>
                  <div class="car-gloss">${escapeHtml(c.gloss)}</div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="read-note">${linkifyJapaneseWordsHTML(activeExplanation, getGlueDict())}</div>
          <div class="read-actions">
            <button type="button" class="btn-tonal" id="cw-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button type="button" class="btn-primary flex-1" id="cw-next">Next Clause →</button>
          </div>
        ` : `
          <div class="weaver-toolbar">
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="chip-toggle" id="cw-undo" ${placed.length ? '' : 'disabled'}>Undo</button>
              <button type="button" class="chip-toggle" id="cw-clear" ${placed.length ? '' : 'disabled'}>Clear</button>
            </div>
            <div class="row-wrap" style="gap:6px;">
              <button type="button" class="${hintBtnClass}" id="cw-hint">${hintBtnLabel}</button>
              <button type="button" class="btn-primary compact" id="cw-check" ${placed.length ? '' : 'disabled'}>Check</button>
            </div>
          </div>
        `}
      </div>

      ${!finished ? `
        <div class="dock-label">Words</div>
        <div class="weaver-words ${cueKind === 'word' ? 'is-cue-dock' : ''}">
          ${puzzle.wordTiles.map(w => {
            const surf = w.buildSurface || w.kanji;
            const bKana = w.buildKana || w.kana;
            const hideRom = !!ctx.state.settings.hideRomaji;
            const subMode = hideRom
              ? (tileHintLevel === 0 ? 'bare' : tileHintLevel === 1 ? 'kana' : 'meaning')
              : (tileHintLevel === 0 ? 'kana' : 'meaning');
            const subText = subMode === 'bare'
              ? ''
              : subMode === 'meaning'
                ? (w.semantics?.gloss || w.meaning.split('/')[0])
                : (bKana !== surf ? bKana : getWordPosLabel(w));
            return `
            <button type="button" class="board-word-btn ${usedWordIds.has(w.id) ? 'is-used' : ''}" data-wid="${w.id}" data-surf="${escapeHtml(surf)}">
              <span class="bw-jp jp-font">${escapeHtml(surf)}</span>
              ${subText ? `<span class="bw-kana">${escapeHtml(subText)}</span>` : ''}
            </button>`;
          }).join('')}
        </div>

        <div class="dock-label">Particles</div>
        <div class="particle-dock ${cueKind === 'particle' ? 'is-cue-dock' : ''}">
          ${puzzle.particles.map(pt => `
            <button type="button" class="particle-btn jp-font" data-part="${escapeHtml(pt)}">${escapeHtml(pt)}</button>
          `).join('')}
        </div>
      ` : ''}
    `;

    container.querySelector('#cw-why')?.addEventListener('click', () => ctx.openSchematic(puzzle.lesson));
    container.querySelector('#cw-glosses')?.addEventListener('click', () => {
      const maxSteps = ctx.state.settings.hideRomaji ? 3 : 2;
      tileHintLevel = (tileHintLevel + 1) % maxSteps;
      render();
    });
    container.querySelectorAll('[data-cw-reg]').forEach(btn => {
      btn.addEventListener('click', () => {
        cardRegister = btn.dataset.cwReg === 'polite' ? 'polite' : 'plain';
        cardRegisterOverridden = cardRegister !== cardRegisterInitial;
        render();
        speakCurrentClause();
      });
    });

    container.querySelector('#cw-undo')?.addEventListener('click', () => {
      if (placed.length) removeAt(placed.length - 1);
    });
    container.querySelector('#cw-clear')?.addEventListener('click', () => {
      clearCue();
      placed = [];
      render();
    });
    container.querySelector('#cw-hint')?.addEventListener('click', () => {
      if (hintsUsed >= 1) {
        revealAnswer();
        return;
      }
      const hint = getNextWeaverHint(placed, puzzle);
      if (hint.mismatch) {
        audio.chime('miss');
        ctx.toast('One of your placed chips is off — tap it to remove it, or tap Undo.');
        return;
      }
      if (!hint.token) return;

      if (cueSlotIdx !== placed.length) {
        const cue = describeWeaverCue(hint.token);
        cueUsed = true;
        cueText = cue.text;
        cueKind = cue.kind;
        cueSlotIdx = placed.length;
        audio.chime('tap');
        render();
        return;
      }

      hintsUsed += 1;
      clearCue();
      addTile(hint.token.surface, hint.token.word ? 'word' : 'particle', hint.token.word ? hint.token.word.id : null);
    });

    container.querySelector('#cw-check')?.addEventListener('click', () => checkAnswer(false));
    container.querySelector('#cw-hear')?.addEventListener('click', () => speakCurrentClause());
    container.querySelector('#cw-next')?.addEventListener('click', () => {
      audio.chime('tap');
      nextPuzzle();
    });

    container.querySelectorAll('[data-cw-speak]').forEach(car => {
      car.addEventListener('click', (e) => {
        if (e.target.closest?.('[data-inspect-word]')) return;
        car.classList.add('is-speaking');
        setTimeout(() => car.classList.remove('is-speaking'), 700);
        audio.speak(car.dataset.cwSpeak, { apiKey: ctx.getApiKey() });
      });
    });

    container.querySelector('#cw-cancel-select')?.addEventListener('click', () => {
      selectedIdx = -1;
      render();
    });

    container.querySelectorAll('.placed-rm').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeAt(Number(btn.dataset.rm));
      });
    });

    container.querySelectorAll('[data-move-chip]').forEach(btn => {
      const idx = Number(btn.dataset.moveChip);
      btn.addEventListener('click', () => {
        if (selectedIdx === -1) {
          selectedIdx = idx;
          audio.chime('tap');
          render();
        } else if (selectedIdx === idx) {
          selectedIdx = -1;
          render();
        } else {
          movePlacedTile(selectedIdx, idx);
        }
      });
    });

    // HTML5 drag-and-drop (desktop) + pointer-based drag reorder (mobile WebView / touch)
    let pointerDrag = null;
    container.querySelectorAll('.placed-chip-wrap').forEach(wrap => {
      const idx = Number(wrap.dataset.dragIdx);
      wrap.addEventListener('dragstart', (e) => {
        dragIdx = idx;
        wrap.classList.add('is-dragging');
        try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(idx)); } catch (_) {}
      });
      wrap.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (dragOverIdx !== idx) {
          dragOverIdx = idx;
          container.querySelectorAll('.placed-chip-wrap').forEach(el => {
            el.classList.toggle('is-drop-target', Number(el.dataset.dragIdx) === idx);
          });
        }
      });
      wrap.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = dragIdx >= 0 ? dragIdx : idx;
        dragIdx = -1;
        dragOverIdx = -1;
        movePlacedTile(from, idx);
      });
      wrap.addEventListener('dragend', () => {
        dragIdx = -1;
        dragOverIdx = -1;
        wrap.classList.remove('is-dragging');
      });

      wrap.addEventListener('pointerdown', (e) => {
        if (e.target?.closest('.placed-rm')) return;
        pointerDrag = { fromIdx: idx, startX: e.clientX, startY: e.clientY, active: false, targetIdx: idx };
      });
    });

    const onPointerMove = (e) => {
      if (!pointerDrag) return;
      const dx = Math.abs(e.clientX - pointerDrag.startX);
      const dy = Math.abs(e.clientY - pointerDrag.startY);
      if (!pointerDrag.active && (dx + dy) > 10) {
        pointerDrag.active = true;
        dragIdx = pointerDrag.fromIdx;
      }
      if (!pointerDrag.active) return;
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('.placed-chip-wrap');
      if (hit) {
        const tIdx = Number(hit.dataset.dragIdx);
        pointerDrag.targetIdx = tIdx;
        dragOverIdx = tIdx;
        container.querySelectorAll('.placed-chip-wrap').forEach(el => {
          el.classList.toggle('is-drop-target', Number(el.dataset.dragIdx) === tIdx);
        });
      }
    };
    const onPointerUp = () => {
      if (!pointerDrag) return;
      const pd = pointerDrag;
      pointerDrag = null;
      dragIdx = -1;
      dragOverIdx = -1;
      if (pd.active && pd.targetIdx !== pd.fromIdx) {
        movePlacedTile(pd.fromIdx, pd.targetIdx);
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    const prevDestroy = container.__cwCleanup;
    if (typeof prevDestroy === 'function') prevDestroy();
    container.__cwCleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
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
      if (typeof container.__cwCleanup === 'function') {
        container.__cwCleanup();
        container.__cwCleanup = null;
      }
    }
  };
}
