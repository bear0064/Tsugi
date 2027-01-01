import { buildSessionPool, recordAttempt, recordEarPractice, recordLessonSolved, recordGrammarPattern, resolveClauseRegister, getRegisterContext } from '../engine/fsrs.js';
import { conjugateVerb, buildVerbShiftChoices, buildClauseFromWords, buildSlicerPuzzle, buildSwitchyardPuzzle, SWITCHYARD_FAMILIES } from '../engine/grammar.js';
import { shuffle, renderPitchHTML, wordToRomaji } from '../engine/kana.js';
import { escapeHtml, linkifyJapaneseWordsHTML, findWordForToken } from '../engine/bricks.js';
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
  const getGlueDict = () => ctx.glueDictionary || ctx.dictionary;
  const fmtBadge = (w) => (ctx.formatWordBadge ? ctx.formatWordBadge(w) : (w ? `#${w.rank}` : ''));

  // Shared Lab submode persisted in settings: 'shift' | 'slicer' | 'switchyard' | 'listen'
  const getSubmode = () => (['shift', 'slicer', 'switchyard', 'listen'].includes(ctx.state.settings.labSubmode) ? ctx.state.settings.labSubmode : 'shift');
  const getRegSetting = () => (['plain', 'mixed', 'polite'].includes(ctx.state.settings.register) ? ctx.state.settings.register : 'plain');

  // --- Engine Shift state ---
  let shiftVerb = null;
  let shiftVerbCount = 0;
  let shiftRegister = 'plain';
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
  let slicerRegister = 'plain';
  let selectedCuts = new Set();
  let slicerSolved = false;
  let slicerMistakes = 0;
  let slicerUsedHint = false;
  let slicerStartTs = 0;
  let slicerCompleted = 0;
  let showSlicerEnglish = false;

  // --- Switchyard (Contrast & Circuit-Debug) state ---
  let swPuzzle = null;
  let swRegister = 'plain';
  let swPhase = 'locate'; // 'locate' | 'flip' | 'solved'
  let swMistakes = 0;
  let swWrongBoltIdx = -1;
  let swBlindRevealed = false;
  let swSolvedClean = true;
  let swStartTs = 0;
  let swCompleted = 0;
  let swLastFamily = null;

  // --- Blind Clause Listening state ---
  let listenClause = null;
  let listenRegister = 'plain';
  let listenRegisterInitial = 'plain';
  let listenRegisterOverridden = false;
  let listenRevealed = false;
  let listenResolved = false;
  let listenOutcome = null;
  let listenStartTs = 0;
  let listenCompleted = 0;
  let recentListenClauses = [];

  const isPolite = (submode = getSubmode()) => {
    if (submode === 'shift') return shiftRegister === 'polite';
    if (submode === 'slicer') return slicerRegister === 'polite';
    if (submode === 'listen') return listenRegister === 'polite';
    return swRegister === 'polite';
  };

  function getListenSpokenKana(cl = listenClause, reg = listenRegister) {
    if (!cl) return '';
    return reg === 'polite' ? (cl.politeKana || cl.fullKana) : cl.fullKana;
  }

  async function fireListenAudio(targetClause, { slow = false, reg = listenRegister } = {}) {
    if (!targetClause) return;
    const spoken = getListenSpokenKana(targetClause, reg);
    if (!spoken) return;
    const ok = await audio.speak(spoken, { slow, apiKey: ctx.getApiKey() });
    if (!ok && !destroyed && listenClause === targetClause && !listenRevealed) {
      listenRevealed = true;
      ctx.toast('Voice unavailable offline — showing clause script');
      render();
    }
  }

  function nextListenClause() {
    audio.stop();
    const activePool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    const graduatedExtras = shuffle(ctx.dictionary.filter(w => ctx.state.progress?.[w.id]?.graduated)).slice(0, 6);
    const seenIds = new Set(activePool.map(w => w.id));
    const blended = [...activePool];
    for (const w of graduatedExtras) {
      if (!seenIds.has(w.id)) {
        seenIds.add(w.id);
        blended.push(w);
      }
    }
    let chosen = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const priority = shuffle(blended).slice(0, 3);
      const cand = buildClauseFromWords(priority, blended, getGlueDict());
      if (cand && (!recentListenClauses.includes(cand.fullJp) || attempt === 5)) {
        chosen = cand;
        break;
      }
    }
    listenClause = chosen;
    if (chosen?.fullJp) {
      recentListenClauses = [...recentListenClauses.filter(k => k !== chosen.fullJp), chosen.fullJp].slice(-6);
    }
    listenRegister = resolveClauseRegister(getRegSetting(), listenCompleted);
    listenRegisterInitial = listenRegister;
    listenRegisterOverridden = false;
    listenRevealed = false;
    listenResolved = false;
    listenOutcome = null;
    listenStartTs = performance.now();
    render();
    if (listenClause) fireListenAudio(listenClause, { reg: listenRegister });
  }

  function resolveListen(correct) {
    if (!listenClause || listenResolved) return;
    listenResolved = true;
    listenOutcome = correct ? 'good' : 'miss';
    const elapsed = Math.max(400, performance.now() - listenStartTs);

    recordEarPractice(ctx.state, {
      correct,
      responseMs: elapsed,
      mistakes: correct ? 0 : 1,
      isClause: true,
      consumeWarmup: true
    });
    if (listenClause.lesson) {
      recordGrammarPattern(ctx.state, listenClause.lesson, {
        correct,
        responseMs: elapsed,
        mistakes: correct ? 0 : 1
      });
    }

    const seenWordIds = new Set();
    const clauseWords = [];
    for (const t of (listenClause.tokens || [])) {
      if (t.word && !seenWordIds.has(t.word.id)) {
        seenWordIds.add(t.word.id);
        clauseWords.push(t.word);
      }
    }
    if (correct) {
      for (const w of clauseWords) {
        recordAttempt(ctx.state, ctx.dictionary, w.id, 'sound', {
          correct: true,
          responseMs: Math.min(elapsed, 6000),
          mistakes: 0,
          peeked: false
        });
      }
      listenCompleted += 1;
      ctx.state.clausesBuilt = (ctx.state.clausesBuilt || 0) + 1;
      audio.chime('join');
    } else {
      const engineTok = [...(listenClause.tokens || [])].reverse().find(t => t.role === 'engine' && t.word);
      const targetWord = engineTok?.word || clauseWords[clauseWords.length - 1];
      if (targetWord) {
        recordAttempt(ctx.state, ctx.dictionary, targetWord.id, 'sound', {
          correct: false,
          responseMs: Math.min(elapsed, 8000),
          mistakes: 1,
          peeked: false
        });
      }
      audio.chime('miss');
    }

    ctx.saveState();
    ctx.maybeBackupNudge?.();
    if (correct) {
      nextListenClause();
    } else {
      render();
    }
  }

  function nextSwitchyardPuzzle() {
    audio.stop();
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    const fam = ctx.state.settings.labSwitchFamily || 'all';
    swRegister = resolveClauseRegister(getRegSetting(), swCompleted);
    swPuzzle = buildSwitchyardPuzzle(pool, getGlueDict(), {
      polite: swRegister === 'polite',
      kanaOnly: ctx.state.settings.scriptMode === 'kana',
      family: fam,
      lastFamily: swLastFamily
    });
    swLastFamily = swPuzzle?.family || null;
    swPhase = 'locate';
    swMistakes = 0;
    swWrongBoltIdx = -1;
    swBlindRevealed = false;
    swSolvedClean = true;
    swStartTs = performance.now();
    render();
  }

  function handleSwitchyardBoltTap(idx) {
    if (!swPuzzle || swPhase !== 'locate') return;
    if (idx === swPuzzle.faultIndex) {
      swWrongBoltIdx = -1;
      swPhase = 'flip';
      audio.chime('good');
      render();
    } else {
      swMistakes += 1;
      swSolvedClean = false;
      swWrongBoltIdx = idx;
      audio.chime('miss');
      render();
      const track = container.querySelector('#sw-track');
      if (track) {
        track.classList.remove('shake');
        void track.offsetWidth;
        track.classList.add('shake');
      }
    }
  }

  function resolveSwitchyard(correct) {
    if (!swPuzzle || swPhase === 'solved') return;
    const elapsed = performance.now() - swStartTs;
    const clean = correct && swMistakes === 0;
    swSolvedClean = clean;
    swPhase = 'solved';

    const seenSwIds = new Set();
    const swUniqueWords = [];
    for (const w of (swPuzzle.words || [])) {
      if (w && !seenSwIds.has(w.id)) {
        seenSwIds.add(w.id);
        swUniqueWords.push(w);
      }
    }
    const primarySwWordId = swPuzzle.tokens?.[swPuzzle.faultIndex]?.word?.id || swUniqueWords[swUniqueWords.length - 1]?.id || null;
    for (const w of swUniqueWords) {
      const lapseThisWord = !correct && w.id === primarySwWordId;
      if (!correct && !lapseThisWord) continue;
      recordAttempt(ctx.state, ctx.dictionary, w.id, 'grammar', {
        correct: !lapseThisWord,
        responseMs: elapsed,
        mistakes: swMistakes + (correct ? 0 : 1),
        peeked: !clean
      });
    }
    recordGrammarPattern(ctx.state, swPuzzle.lesson || 6, {
      correct,
      responseMs: elapsed,
      mistakes: swMistakes + (correct ? 0 : 1),
      peeked: !clean
    });
    recordLessonSolved(ctx.state, swPuzzle.lesson || 6, clean, clean);

    if (correct) {
      swCompleted += 1;
      ctx.state.clausesBuilt += 1;
      audio.chime('join');
    } else {
      audio.chime('miss');
    }
    ctx.saveState();
    render();
    audio.speak(swPuzzle.afterKana || swPuzzle.afterJp, { apiKey: ctx.getApiKey() });
  }

  function handleSwitchyardChoice(choiceIdx) {
    if (!swPuzzle || swPhase !== 'flip') return;
    const ch = swPuzzle.choices[choiceIdx];
    if (!ch) return;
    const isRight = Boolean(
      (swPuzzle.answer.isDeletion && ch.isDeletion) ||
      (!swPuzzle.answer.isDeletion && !ch.isDeletion && ch.surface === swPuzzle.answer.surface)
    );
    if (isRight) {
      resolveSwitchyard(true);
    } else {
      swMistakes += 1;
      swSolvedClean = false;
      audio.chime('miss');
      ctx.toast(`Not ${ch.display} — look closely at the joint role.`);
      render();
    }
  }

  function pickNextVerb() {
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    let verbs = pool.filter(w => isVerbPos(w.pos));
    if (!verbs.length) {
      verbs = ctx.dictionary.filter(w => isVerbPos(w.pos)).slice(0, 60);
    }
    if (!verbs.length) {
      verbs = getGlueDict().filter(w => isVerbPos(w.pos)).slice(0, 40);
    }
    const candidates = verbs.length > 1 ? verbs.filter(v => v.id !== lastVerbId) : verbs;
    const chosen = shuffle(candidates)[0] || verbs[0];
    lastVerbId = chosen?.id || null;
    shiftVerb = chosen;
    shiftVerbCount += 1;
    shiftStepIdx = 0;
    loadShiftStep();
  }

  function loadShiftStep() {
    if (!shiftVerb) return;
    const step = SHIFT_CHAIN[shiftStepIdx];
    shiftRegister = resolveClauseRegister(getRegSetting(), Math.max(0, shiftVerbCount - 1));
    const pack = buildVerbShiftChoices(shiftVerb, step.form, shiftRegister === 'polite');
    shiftCorrect = pack ? pack.correct : conjugateVerb(shiftVerb, step.form, shiftRegister === 'polite');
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
    slicerRegister = resolveClauseRegister(getRegSetting(), slicerCompleted);
    slicerPuzzle = buildSlicerPuzzle(pool, getGlueDict(), {
      polite: slicerRegister === 'polite',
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
      const seenSlIds = new Set();
      const slUniqueWords = [];
      for (const w of (slicerPuzzle.words || [])) {
        if (w && !seenSlIds.has(w.id)) {
          seenSlIds.add(w.id);
          slUniqueWords.push(w);
        }
      }
      const primarySlWordId = slUniqueWords[slUniqueWords.length - 1]?.id || null;
      for (const w of slUniqueWords) {
        const lapseThisWord = slicerMistakes >= 2 && w.id === primarySlWordId;
        recordAttempt(ctx.state, ctx.dictionary, w.id, 'grammar', {
          correct: !lapseThisWord,
          responseMs: elapsed,
          mistakes: slicerMistakes,
          peeked: slicerUsedHint || slicerMistakes > 0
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
    } else if (getSubmode() === 'slicer') {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (slicerSolved) nextSlicerPuzzle();
        else checkSlicer();
      }
    } else if (getSubmode() === 'switchyard') {
      const isBlind = ctx.state.settings.labSwitchInput === 'blind';
      if (swPhase === 'solved' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        nextSwitchyardPuzzle();
      } else if (swPhase === 'flip') {
        if (isBlind) {
          if (!swBlindRevealed && (e.key === ' ' || e.key === 'Enter')) {
            e.preventDefault();
            swBlindRevealed = true;
            audio.chime('tap');
            render();
            if (swPuzzle) audio.speak(swPuzzle.afterKana || swPuzzle.afterJp, { apiKey: ctx.getApiKey() });
          } else if (swBlindRevealed) {
            if (e.key === '1' || e.key === 'ArrowLeft') resolveSwitchyard(false);
            if (e.key === '2' || e.key === 'Enter' || e.key === 'ArrowRight') resolveSwitchyard(true);
          }
        } else if (['1', '2', '3'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          if (swPuzzle?.choices?.[idx]) handleSwitchyardChoice(idx);
        }
      }
    } else if (getSubmode() === 'listen' && listenClause) {
      if (e.key === 'r' || e.key === 'R') {
        fireListenAudio(listenClause, { reg: listenRegister });
        return;
      }
      if (!listenRevealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        listenRevealed = true;
        audio.chime('tap');
        render();
      } else if (listenRevealed && !listenResolved) {
        if (e.key === '1' || e.key === 'ArrowLeft') resolveListen(false);
        if (e.key === '2' || e.key === 'Enter' || e.key === 'ArrowRight') resolveListen(true);
      } else if (listenResolved && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        nextListenClause();
      }
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function renderHeader(submode) {
    const regSetting = getRegSetting();
    const curFam = ctx.state.settings.labSwitchFamily || 'all';
    const regGroup = `
      <div class="pace-group" role="group" aria-label="Speech style">
        <button class="pace-btn ${regSetting === 'plain' ? 'is-active' : ''}" data-reg="plain">Casual</button>
        <button class="pace-btn ${regSetting === 'mixed' ? 'is-active' : ''}" data-reg="mixed">Mix</button>
        <button class="pace-btn ${regSetting === 'polite' ? 'is-active' : ''}" data-reg="polite">Everyday</button>
      </div>
    `;
    return `
      <div class="pulse-controls">
        <div class="pulse-ctrl-row lab-tabs-row">
          <div class="pace-group lab-tabs-group" role="group" aria-label="Lab drill">
            <button class="pace-btn ${submode === 'shift' ? 'is-active' : ''}" data-lab="shift">Shift</button>
            <button class="pace-btn ${submode === 'slicer' ? 'is-active' : ''}" data-lab="slicer">Slicer</button>
            <button class="pace-btn ${submode === 'switchyard' ? 'is-active' : ''}" data-lab="switchyard">Switchyard</button>
            <button class="pace-btn ${submode === 'listen' ? 'is-active' : ''}" data-lab="listen">Listen</button>
          </div>
        </div>
        ${submode === 'shift' ? `
          <div class="pulse-ctrl-row">
            ${regGroup}
            <div class="row-gap">
              <div class="pace-group" role="group" aria-label="Shift answer mode">
                <button class="pace-btn ${ctx.state.settings.labShiftInput !== 'recall' ? 'is-active' : ''}" data-sinput="quiz">Quiz</button>
                <button class="pace-btn ${ctx.state.settings.labShiftInput === 'recall' ? 'is-active' : ''}" data-sinput="recall">Recall</button>
              </div>
              <span class="circuit-badge">Shifted ${shiftCompleted}</span>
            </div>
          </div>
        ` : submode === 'slicer' ? `
          <div class="pulse-ctrl-row">
            ${regGroup}
            <span class="circuit-badge">Sliced ${slicerCompleted}</span>
          </div>
        ` : submode === 'listen' ? `
          <div class="pulse-ctrl-row">
            ${regGroup}
            <span class="circuit-badge">Heard ${listenCompleted}</span>
          </div>
        ` : `
          <div class="pulse-ctrl-row">
            ${regGroup}
            <div class="row-gap">
              <div class="pace-group" role="group" aria-label="Switchyard mode">
                <button class="pace-btn ${ctx.state.settings.labSwitchInput !== 'blind' ? 'is-active' : ''}" data-swinput="contrast">Contrast</button>
                <button class="pace-btn ${ctx.state.settings.labSwitchInput === 'blind' ? 'is-active' : ''}" data-swinput="blind">Blind</button>
              </div>
              <span class="circuit-badge">Switched ${swCompleted}</span>
            </div>
          </div>
          <div class="sw-family-bar" role="group" aria-label="Contrast family filter">
            ${SWITCHYARD_FAMILIES.map(f => `
              <button type="button" class="sw-fam-pill ${curFam === f.id ? 'is-active' : ''}" data-swfam="${f.id}">${escapeHtml(f.label)}</button>
            `).join('')}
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
              <div class="muted small-copy">${shiftCorrect.kana}${ctx.state.settings.hideRomaji ? '' : ` (${wordToRomaji(shiftCorrect.kana)})`}</div>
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
          <div class="muted small-copy">Say or think the <strong>${step.label}</strong> (${isPolite('shift') ? 'Everyday · です/ます' : 'Casual · タメ口'}) form aloud, then reveal.</div>
          <button class="btn-primary full-width" id="lb-reveal-shift">
            <span class="material-symbols-rounded">visibility</span>
            <span>Reveal Form</span>
          </button>
        </div>
      ` : `
        <div class="repair-card fade-in">
          <div class="repair-top">
            <div>
              <div class="repair-label">${step.label} (${isPolite('shift') ? 'Everyday · です/ます' : 'Casual · タメ口'})</div>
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
          <span class="meta-tag gold">${escapeHtml(fmtBadge(shiftVerb))} · ${posLabel}</span>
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
            <span class="hero-word-main jp-font">${ctx.state.settings.scriptMode === 'kana' ? shiftVerb.kana : shiftVerb.kanji}</span>
          </button>
          <div class="shift-meaning">${shiftVerb.emoji} <strong>${escapeHtml(shiftVerb.meaning)}</strong> · <button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(shiftVerb.id)}" title="Open word card &amp; Verb X-Ray">Inspect</button></div>
          <div class="shift-target-pill">
            Mutate → <strong>${step.label}</strong> <span class="muted">(${step.cue} · ${isPolite('shift') ? 'Everyday · です/ます' : 'Casual · タメ口'})</span>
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

        ${getRegSetting() === 'mixed' ? (() => {
          const rc = getRegisterContext(slicerRegister);
          return `<div class="register-context-bar ${rc.isPolite ? 'is-polite' : 'is-plain'}"><span class="reg-ctx-badge">${escapeHtml(rc.badge)}</span><span class="reg-ctx-hint">${escapeHtml(rc.hint)}</span></div>`;
        })() : ''}
        ${!slicerSolved ? '<div class="slicer-hint-copy">Tap between characters to slice carriages</div>' : ''}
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
                <div class="car-jp jp-font">${linkifyJapaneseWordsHTML(c.surface, getGlueDict(), 'is-car-link')}</div>
                <div class="car-gloss">${c.kana !== c.surface ? `${escapeHtml(c.kana)} · ` : ''}${escapeHtml(c.gloss)}</div>
              </div>
            `).join('')}
          </div>
          <div class="inspect-micro-hint">Tap any underlined word to expand · tap card edge to hear</div>
          <div class="muted small-copy">${linkifyJapaneseWordsHTML(slicerPuzzle.explanation, getGlueDict())}</div>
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

  function renderSwitchyardBody() {
    if (!swPuzzle) return '';
    const isBlind = ctx.state.settings.labSwitchInput === 'blind';
    const isFault = swPuzzle.kind === 'fault';
    const faultTok = swPuzzle.tokens[swPuzzle.faultIndex];

    let actionHtml = '';
    if (swPhase === 'locate') {
      actionHtml = `
        <div class="sw-phase-card">
          <div class="sw-step-pill">Step 1 · Diagnose (No Word Bank)</div>
          <div class="muted small-copy">${escapeHtml(swPuzzle.prompt)}</div>
          ${swWrongBoltIdx >= 0 ? `
            <div class="sw-wrong-note">
              <strong class="jp-font">${escapeHtml(swPuzzle.tokens[swWrongBoltIdx]?.display || '')}</strong> is intact — check which joint breaks under the target meaning.
            </div>
          ` : ''}
        </div>
      `;
    } else if (swPhase === 'flip') {
      if (isBlind) {
        actionHtml = !swBlindRevealed ? `
          <div class="recall-prompt-box fade-in">
            <div class="sw-step-pill is-ready">Step 2 · Blind Switch on 「${escapeHtml(faultTok?.display || '')}」</div>
            <div class="muted small-copy">Produce the exact switched bolt in your head (zero choices), then reveal.</div>
            <button type="button" class="btn-primary full-width" id="sw-reveal-blind">
              <span class="material-symbols-rounded">visibility</span>
              <span>Reveal Switch</span>
            </button>
          </div>
        ` : `
          <div class="repair-card fade-in">
            <div class="repair-top">
              <div>
                <div class="repair-label">Blind Switch Check · ${escapeHtml(swPuzzle.familyLabel)}</div>
                <div class="shift-answer-jp jp-font">${escapeHtml(faultTok?.display || '')} → ${escapeHtml(swPuzzle.answer.display)}</div>
                <div class="muted small-copy">${escapeHtml(swPuzzle.afterJp)}</div>
              </div>
              <button type="button" class="icon-pill" id="sw-hear-after">
                <span class="material-symbols-rounded">volume_up</span>
                <span>Hear</span>
              </button>
            </div>
            <div class="read-actions">
              <button type="button" class="btn-tonal flex-1 btn-err-outline" id="sw-grade-miss">Missed</button>
              <button type="button" class="btn-primary flex-1" id="sw-grade-good">Nailed It</button>
            </div>
          </div>
        `;
      } else {
        actionHtml = `
          <div class="sw-switch-tray fade-in">
            <div class="sw-step-pill is-ready">Step 2 · Flip 「${escapeHtml(faultTok?.display || '')}」 to the right switch</div>
            <div class="sw-choice-grid">
              ${swPuzzle.choices.map((ch, idx) => `
                <button type="button" class="choice-btn sw-choice-btn" data-sw-choice="${idx}">
                  <span class="kbd-hint">${idx + 1}</span>
                  <span class="choice-text jp-font">${escapeHtml(ch.label)}</span>
                </button>
              `).join('')}
            </div>
          </div>
        `;
      }
    } else {
      actionHtml = `
        <div class="sw-delta-card fade-in">
          <div class="sw-delta-head">
            <span class="meta-tag ${swSolvedClean ? '' : 'gold'}">${swSolvedClean ? 'Clean Switch ✓' : 'Circuit Repaired'}</span>
            <span class="muted small-copy">${escapeHtml(swPuzzle.familyLabel)}</span>
          </div>
          <div class="sw-track-compare">
            <div class="sw-compare-row is-before">
              <span class="sw-row-tag">${isFault ? 'FAULT' : 'BEFORE'}</span>
              <span class="jp-font sw-compare-jp">${linkifyJapaneseWordsHTML(swPuzzle.beforeJp, getGlueDict())}</span>
            </div>
            <div class="sw-compare-row is-after">
              <span class="sw-row-tag">${isFault ? 'FIXED' : 'AFTER'}</span>
              <span class="jp-font sw-compare-jp">${linkifyJapaneseWordsHTML(swPuzzle.afterJp, getGlueDict())}</span>
            </div>
          </div>
          <div class="inspect-micro-hint">Tap any underlined word to expand</div>
          <div class="read-note">${linkifyJapaneseWordsHTML(swPuzzle.deltaSummary, getGlueDict())}</div>
          <div class="read-actions">
            <button type="button" class="btn-tonal" id="sw-hear-after">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear Fixed</span>
            </button>
            <button type="button" class="btn-primary flex-1" id="sw-next">Next Circuit →</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="stage-card fade-in">
        <div class="stage-head">
          <span class="meta-tag ${isFault ? 'err' : 'gold'}">${escapeHtml(swPuzzle.badge)}${(swPhase === 'solved' || (ctx.state.settings.labSwitchFamily || 'all') !== 'all') ? ` · ${escapeHtml(swPuzzle.familyLabel)}` : ''}</span>
          <button type="button" class="why-chip" id="sw-why">
            <span class="material-symbols-rounded">help</span>
            <span>Why?</span>
          </button>
        </div>

        ${getRegSetting() === 'mixed' ? (() => {
          const rc = getRegisterContext(swRegister);
          return `<div class="register-context-bar ${rc.isPolite ? 'is-polite' : 'is-plain'}"><span class="reg-ctx-badge">${escapeHtml(rc.badge)}</span><span class="reg-ctx-hint">${escapeHtml(rc.hint)}</span></div>`;
        })() : ''}
        ${swPuzzle.contextCue ? `<div class="spotlight-tag">${escapeHtml(swPuzzle.contextCue)}</div>` : ''}

        ${swPuzzle.beforeEnglish ? `
          <div class="sw-shift-brief">
            <div class="sw-brief-before"><span class="muted">From:</span> “${escapeHtml(swPuzzle.beforeEnglish)}”</div>
            <div class="sw-brief-target">→ “${escapeHtml(swPuzzle.targetEnglish)}”</div>
          </div>
        ` : `
          <div class="weaver-target">“${escapeHtml(swPuzzle.targetEnglish)}”</div>
        `}

        <div class="sw-circuit-track ${swPhase === 'solved' ? 'is-solved' : ''}" id="sw-track" aria-label="Live Japanese circuit">
          ${(swPhase === 'solved' ? swPuzzle.fixedTokens : swPuzzle.tokens).map((t, idx) => {
            const isTargetBolt = swPhase === 'flip' && idx === swPuzzle.faultIndex;
            const isWrong = swPhase === 'locate' && idx === swWrongBoltIdx;
            const isFixedHighlight = swPhase === 'solved' && !swPuzzle.answer.isDeletion && idx === swPuzzle.faultIndex;
            if (swPhase === 'solved') {
              return `<span class="sw-bolt is-locked ${t.role === 'particle' ? 'is-particle' : t.role === 'engine' ? 'is-engine' : ''} ${isFixedHighlight ? 'is-mutated' : ''} jp-font">${escapeHtml(t.display)}</span>`;
            }
            return `
              <button type="button" class="sw-bolt jp-font ${t.role === 'particle' ? 'is-particle' : t.role === 'engine' ? 'is-engine' : ''} ${isTargetBolt ? 'is-selected-fault' : ''} ${isWrong ? 'is-wrong-bolt' : ''}" data-sw-bolt="${idx}" ${swPhase !== 'locate' ? 'disabled' : ''}>
                ${escapeHtml(t.display)}
              </button>
            `;
          }).join('')}
        </div>
      </div>
      ${actionHtml}
    `;
  }

  function renderListenBody() {
    if (!listenClause) return '';
    const cl = listenClause;
    const isPol = listenRegister === 'polite';
    const regCtx = getRegisterContext(listenRegister);
    const isUnspaced = !!ctx.state.settings.unspacedReading;
    const activeTokens = isPol ? (cl.politeTokens || cl.tokens) : cl.tokens;
    const activeCars = isPol ? (cl.politeCars || cl.cars) : cl.cars;
    const activeExplanation = isPol ? (cl.politeExplanation || cl.explanation) : cl.explanation;
    const ex = cl.exchange ? (isPol ? cl.exchange.polite : cl.exchange.plain) : null;

    if (!listenRevealed) {
      return `
        <div class="stage-card fade-in" id="ls-stage-card">
          <div class="stage-head">
            <span class="meta-tag gold">Blind Clause Listen</span>
            <button type="button" class="why-chip" id="ls-why">
              <span class="material-symbols-rounded">help</span>
              <span>Why?</span>
            </button>
          </div>
          <div class="register-context-bar ${isPol ? 'is-polite' : 'is-plain'}" id="ls-reg-context">
            <span class="reg-ctx-badge">${escapeHtml(regCtx.badge)}</span>
            <span class="reg-ctx-hint">${escapeHtml(regCtx.hint)}</span>
          </div>
          <button type="button" class="listen-mask-card" id="ls-replay-hero" title="Tap to replay full clause">
            <span class="material-symbols-rounded listen-mask-icon">graphic_eq</span>
            <span class="listen-mask-title">Picture the scene directly in Japanese</span>
            <span class="muted small-copy">Tap to replay audio · zero English crutches</span>
          </button>
          <div class="read-actions">
            <button type="button" class="btn-tonal" id="ls-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button type="button" class="btn-tonal" id="ls-slow">
              <span class="material-symbols-rounded">slow_motion_video</span>
              <span>0.75×</span>
            </button>
            <button type="button" class="btn-primary flex-1" id="ls-reveal">
              <span class="material-symbols-rounded">visibility</span>
              <span>Reveal Clause</span>
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="stage-card stage-read fade-in" id="ls-stage-card">
        <div class="stage-meta">
          <div class="row-gap">
            <div class="pace-group" role="group" aria-label="Compare Casual vs Everyday on this clause">
              <button type="button" class="pace-btn ${!isPol ? 'is-active' : ''}" data-ls-reg="plain" title="Compare Casual / タメ口 (this card only)">Casual</button>
              <button type="button" class="pace-btn ${isPol ? 'is-active' : ''}" data-ls-reg="polite" title="Compare Everyday / です・ます (this card only)">Everyday</button>
            </div>
            <span class="meta-tag ${listenResolved ? (listenOutcome === 'good' ? 'success' : 'err') : 'gold'}">
              ${listenResolved ? (listenOutcome === 'good' ? 'Caught It ✓' : 'Logged') : 'Self-Check'}
            </span>
          </div>
          <button type="button" class="why-chip" id="ls-why">
            <span class="material-symbols-rounded">help</span>
            <span>Why?</span>
          </button>
        </div>

        <div class="register-context-bar ${isPol ? 'is-polite' : 'is-plain'}" id="ls-reg-context">
          <span class="reg-ctx-badge">${escapeHtml(regCtx.badge)}</span>
          <span class="reg-ctx-hint">${escapeHtml(listenRegisterOverridden ? 'Comparing on this card only (global default unchanged)' : regCtx.hint)}</span>
        </div>

        <div class="read-sentence jp-font ${isUnspaced ? 'is-unspaced' : ''}" id="ls-read-tokens">
          ${activeTokens.map((t, idx) => {
            const hasKanji = t.surface !== t.kana;
            const resolved = findWordForToken(t, getGlueDict());
            return `
              <button type="button" class="read-tok ${t.role} ${resolved ? 'has-word' : ''}" data-idx="${idx}" ${resolved ? `data-word-id="${escapeHtml(resolved.id)}"` : ''} data-has-furi="${hasKanji ? '1' : '0'}" title="${hasKanji ? 'Tap to peek reading · tap again to expand' : (resolved ? 'Tap to expand word' : '')}">
                ${hasKanji ? `<span class="tok-furi">${escapeHtml(t.kana)}</span>` : ''}
                <span>${escapeHtml(t.surface)}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="inspect-micro-hint">Tap word to peek reading · tap again to expand</div>
        <div class="read-english">${escapeHtml(cl.english)}</div>

        ${!listenResolved ? `
          <div class="read-actions listen-grade-bar">
            <button type="button" class="btn-tonal" id="ls-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button type="button" class="btn-tonal flex-1 btn-err-outline" id="ls-grade-miss">Missed</button>
            <button type="button" class="btn-primary flex-1" id="ls-grade-good">Got It</button>
          </div>
        ` : `
          <div class="read-actions listen-grade-bar">
            <button type="button" class="btn-tonal" id="ls-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button type="button" class="btn-tonal" id="ls-slow">
              <span class="material-symbols-rounded">slow_motion_video</span>
              <span>0.75×</span>
            </button>
            <button type="button" class="btn-primary flex-1" id="ls-next">Next Clause →</button>
          </div>
        `}

        <div class="train-diagram">
          ${activeCars.map(car => {
            const speakable = car.kind !== 'ghost' && (car.kana || car.jp);
            const carJpHtml = car.kind === 'ghost' ? escapeHtml(car.jp) : linkifyJapaneseWordsHTML(car.jp, getGlueDict(), 'is-car-link');
            return `
              <div class="train-car is-${car.kind} ${speakable ? 'is-tappable' : ''}" ${speakable ? `role="button" tabindex="0" data-speak-chunk="${escapeHtml(car.kana || car.jp)}" title="Tap word to inspect · tap card to hear"` : ''}>
                <div class="car-jp jp-font">${carJpHtml}</div>
                <div class="car-gloss">${escapeHtml(car.gloss)}</div>
              </div>
            `;
          }).join('')}
        </div>

        ${ex ? `
          <div class="exchange-card">
            <div class="exchange-head">
              <span class="exchange-label">${escapeHtml(regCtx.exchangeLabel)}</span>
              <button type="button" class="chip-toggle" id="ls-hear-exchange">
                <span class="material-symbols-rounded">forum</span>
                <span>Hear A+B</span>
              </button>
            </div>
            <div class="exchange-row">
              <span class="ex-badge is-a">A</span>
              <div class="flex-1">
                <div class="ex-line jp-font ${isUnspaced ? 'is-unspaced' : ''}">
                  ${(ex.aTokens || []).map(t => {
                    const hasK = t.surface !== t.kana;
                    const resolved = findWordForToken(t, getGlueDict());
                    return `<button type="button" class="read-tok ex-tok ${resolved ? 'has-word' : ''}" ${resolved ? `data-word-id="${escapeHtml(resolved.id)}"` : ''} data-has-furi="${hasK ? '1' : '0'}">${hasK ? `<span class="tok-furi">${escapeHtml(t.kana)}</span>` : ''}<span>${escapeHtml(t.surface)}</span></button>`;
                  }).join('')}
                </div>
                <div class="ex-en">${escapeHtml(ex.aEn)}</div>
              </div>
            </div>
            <div class="exchange-row">
              <span class="ex-badge is-b">B</span>
              <div class="flex-1">
                <div class="ex-line jp-font ${isUnspaced ? 'is-unspaced' : ''}">
                  ${(ex.bTokens || []).map(t => {
                    const hasK = t.surface !== t.kana;
                    const resolved = findWordForToken(t, getGlueDict());
                    return `<button type="button" class="read-tok ex-tok ${t.role || ''} ${resolved ? 'has-word' : ''}" ${resolved ? `data-word-id="${escapeHtml(resolved.id)}"` : ''} data-has-furi="${hasK ? '1' : '0'}">${hasK ? `<span class="tok-furi">${escapeHtml(t.kana)}</span>` : ''}<span>${escapeHtml(t.surface)}</span></button>`;
                  }).join('')}
                </div>
                <div class="ex-en">${escapeHtml(ex.bEn)}</div>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="read-note">${linkifyJapaneseWordsHTML(activeExplanation, getGlueDict())}</div>
      </div>
    `;
  }

  function render() {
    if (destroyed) return;
    const submode = getSubmode();
    const bodyHtml = submode === 'shift'
      ? renderShiftBody()
      : submode === 'slicer'
        ? renderSlicerBody()
        : submode === 'listen'
          ? renderListenBody()
          : renderSwitchyardBody();
    container.innerHTML = renderHeader(submode) + bodyHtml;

    // Header listeners
    container.querySelectorAll('[data-lab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const next = ['shift', 'slicer', 'switchyard', 'listen'].includes(btn.dataset.lab) ? btn.dataset.lab : 'shift';
        if (next === getSubmode()) return;
        ctx.state.settings.labSubmode = next;
        ctx.saveState();
        audio.chime('tap');
        if (next === 'shift' && !shiftVerb) pickNextVerb();
        else if (next === 'slicer' && !slicerPuzzle) nextSlicerPuzzle();
        else if (next === 'switchyard' && !swPuzzle) nextSwitchyardPuzzle();
        else if (next === 'listen' && !listenClause) nextListenClause();
        else render();
      });
    });

    container.querySelectorAll('[data-reg]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextReg = ['plain', 'mixed', 'polite'].includes(btn.dataset.reg) ? btn.dataset.reg : 'plain';
        ctx.state.settings.register = nextReg;
        if (nextReg !== 'plain') ctx.state.settings.politeNudgeDismissed = true;
        ctx.saveState();
        audio.chime('tap');
        if (getSubmode() === 'shift') loadShiftStep();
        else if (getSubmode() === 'slicer') nextSlicerPuzzle();
        else if (getSubmode() === 'listen') nextListenClause();
        else nextSwitchyardPuzzle();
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
    // Switchyard listeners
    container.querySelectorAll('[data-swinput]').forEach(btn => {
      btn.addEventListener('click', () => {
        ctx.state.settings.labSwitchInput = btn.dataset.swinput === 'blind' ? 'blind' : 'contrast';
        ctx.saveState();
        audio.chime('tap');
        render();
      });
    });
    container.querySelectorAll('[data-swfam]').forEach(btn => {
      btn.addEventListener('click', () => {
        ctx.state.settings.labSwitchFamily = btn.dataset.swfam || 'all';
        ctx.saveState();
        audio.chime('tap');
        nextSwitchyardPuzzle();
      });
    });
    container.querySelector('#sw-why')?.addEventListener('click', () => {
      ctx.openSchematic(swPuzzle?.lesson || 6);
    });
    container.querySelectorAll('[data-sw-bolt]').forEach(btn => {
      btn.addEventListener('click', () => handleSwitchyardBoltTap(Number(btn.dataset.swBolt)));
    });
    container.querySelectorAll('[data-sw-choice]').forEach(btn => {
      btn.addEventListener('click', () => handleSwitchyardChoice(Number(btn.dataset.swChoice)));
    });
    container.querySelector('#sw-reveal-blind')?.addEventListener('click', () => {
      swBlindRevealed = true;
      audio.chime('tap');
      render();
      if (swPuzzle) audio.speak(swPuzzle.afterKana || swPuzzle.afterJp, { apiKey: ctx.getApiKey() });
    });
    container.querySelector('#sw-grade-miss')?.addEventListener('click', () => resolveSwitchyard(false));
    container.querySelector('#sw-grade-good')?.addEventListener('click', () => resolveSwitchyard(true));
    container.querySelector('#sw-hear-after')?.addEventListener('click', () => {
      if (swPuzzle) audio.speak(swPuzzle.afterKana || swPuzzle.afterJp, { apiKey: ctx.getApiKey() });
    });
    container.querySelector('#sw-next')?.addEventListener('click', () => nextSwitchyardPuzzle());

    // Blind Clause Listening listeners
    container.querySelector('#ls-why')?.addEventListener('click', () => {
      ctx.openSchematic(listenClause?.lesson || 1);
    });
    container.querySelector('#ls-replay-hero')?.addEventListener('click', () => {
      fireListenAudio(listenClause, { reg: listenRegister });
    });
    container.querySelector('#ls-hear')?.addEventListener('click', () => {
      fireListenAudio(listenClause, { reg: listenRegister });
    });
    container.querySelector('#ls-slow')?.addEventListener('click', () => {
      fireListenAudio(listenClause, { slow: true, reg: listenRegister });
    });
    container.querySelector('#ls-reveal')?.addEventListener('click', () => {
      listenRevealed = true;
      audio.chime('tap');
      render();
    });
    container.querySelector('#ls-grade-miss')?.addEventListener('click', () => resolveListen(false));
    container.querySelector('#ls-grade-good')?.addEventListener('click', () => resolveListen(true));
    container.querySelector('#ls-next')?.addEventListener('click', () => nextListenClause());
    container.querySelectorAll('[data-ls-reg]').forEach(btn => {
      btn.addEventListener('click', () => {
        listenRegister = btn.dataset.lsReg === 'polite' ? 'polite' : 'plain';
        listenRegisterOverridden = listenRegister !== listenRegisterInitial;
        render();
        fireListenAudio(listenClause, { reg: listenRegister });
      });
    });
    container.querySelector('#ls-hear-exchange')?.addEventListener('click', () => {
      if (!listenClause?.exchange) return;
      const ex = listenRegister === 'polite' ? listenClause.exchange.polite : listenClause.exchange.plain;
      if (ex) audio.speakSequence([ex.aKana, ex.bKana], { apiKey: ctx.getApiKey() });
    });
    container.querySelectorAll('#ls-stage-card .read-tok').forEach(btn => {
      btn.addEventListener('click', () => {
        const hasFuri = btn.dataset.hasFuri === '1';
        const wid = btn.dataset.wordId;
        if (hasFuri && !btn.classList.contains('is-peeked')) {
          btn.classList.add('is-peeked');
          audio.chime('tap');
          return;
        }
        if (wid && ctx.openWordInspect) {
          audio.chime('tap');
          ctx.openWordInspect(wid);
          return;
        }
        btn.classList.toggle('is-peeked');
        audio.chime('tap');
      });
    });
  }

  if (getSubmode() === 'slicer') nextSlicerPuzzle();
  else if (getSubmode() === 'switchyard') nextSwitchyardPuzzle();
  else if (getSubmode() === 'listen') nextListenClause();
  else pickNextVerb();

  return {
    destroy() {
      destroyed = true;
      window.removeEventListener('keydown', onKeyDown);
      audio.stop();
    }
  };
}
