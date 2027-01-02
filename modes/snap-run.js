import { parseMorae, buildSoundTiles, matchesMoraTile, shuffle, renderPitchHTML, wordToRomaji } from '../engine/kana.js';
import { shouldShowKanji, weakestAxis, recordAttempt, buildSessionPool, recordLessonSolved, recordGrammarPattern, resolveClauseRegister, getRegisterContext, getWordPosLabel, getWordDistractorFamily, isWordIntroduced, markWordIntroduced, renderKosoadoJoineryHTML } from '../engine/fsrs.js';
import { buildClauseFromWords } from '../engine/grammar.js';
import { renderInteractiveBricksHTML, findHomophones, escapeHtml, linkifyJapaneseWordsHTML, findWordForToken } from '../engine/bricks.js';
import { audio } from '../engine/audio.js';

export function pickSamePosDistractors(word, dictionary, count = 3, fallbackDictionary = null) {
  const posGroup = (p) => ['ichidan', 'godan', 'irregular'].includes(p) ? 'verb' : p;
  const targetGroup = posGroup(word.pos);
  const targetFamily = getWordDistractorFamily(word);
  const usedIds = new Set([word.id]);
  const usedKana = new Set([word.kana]);
  const usedMeanings = new Set([word.meaning]);
  const picked = [];
  const take = (list) => {
    for (const d of shuffle(list)) {
      if (picked.length >= count) break;
      if (!d || usedIds.has(d.id) || usedKana.has(d.kana) || usedMeanings.has(d.meaning)) continue;
      usedIds.add(d.id);
      usedKana.add(d.kana);
      usedMeanings.add(d.meaning);
      picked.push(d);
    }
  };
  const fallback = Array.isArray(fallbackDictionary) ? fallbackDictionary : [];
  if (targetFamily) {
    take(dictionary.filter(d => getWordDistractorFamily(d) === targetFamily));
    if (picked.length < count && fallback.length) {
      take(fallback.filter(d => getWordDistractorFamily(d) === targetFamily));
    }
  }
  take(dictionary.filter(d => posGroup(d.pos) === targetGroup));
  if (picked.length < count && fallback.length) {
    take(fallback.filter(d => posGroup(d.pos) === targetGroup));
  }
  take(dictionary.filter(d => posGroup(d.pos) !== targetGroup));
  if (picked.length < count && fallback.length) {
    take(fallback);
  }
  return picked.slice(0, count);
}

export function selectChargeQueue(pool, recentMisses = []) {
  const isContentWord = (w) => Boolean(
    w &&
    ['noun', 'ichidan', 'godan', 'irregular', 'i_adj', 'na_adj'].includes(w.pos) &&
    !(Array.isArray(w.tags) && w.tags.includes('kosoado'))
  );
  const misses = (recentMisses || [])
    .map(id => pool.find(w => w.id === id))
    .filter(Boolean);

  const picked = [];
  const usedIds = new Set();
  const usedFamilies = new Set();
  const tryPush = (w, allowSameFamily = false) => {
    if (!w || usedIds.has(w.id)) return false;
    const fam = getWordDistractorFamily(w);
    if (!allowSameFamily && fam && usedFamilies.has(fam)) return false;
    picked.push(w);
    usedIds.add(w.id);
    if (fam) usedFamilies.add(fam);
    return true;
  };

  for (const m of misses) {
    if (picked.length >= 2) break;
    tryPush(m, false);
  }
  const shuffledPool = shuffle(pool);
  if (!picked.some(isContentWord)) {
    const contentCand = shuffledPool.find(w => isContentWord(w) && !usedIds.has(w.id));
    if (contentCand) tryPush(contentCand, true);
  }
  for (const w of shuffledPool) {
    if (picked.length >= 3) break;
    tryPush(w, false);
  }
  // Fallback only if pool has fewer than 3 distinct families
  for (const w of shuffledPool) {
    if (picked.length >= 3) break;
    tryPush(w, true);
  }
  return picked.slice(0, 3);
}

export function mountSnapRun(container, ctx) {
  let destroyed = false;
  const getGlueDict = () => ctx.glueDictionary || ctx.dictionary;
  const fmtBadge = (w) => (ctx.formatWordBadge ? ctx.formatWordBadge(w) : (w ? `#${w.rank}` : ''));
  let circuitNum = 1;
  let beat = 1;
  let chargeQueue = [];
  let chargeIdx = 0;
  let currentCard = null;
  let currentClause = null;
  let cardRegister = 'plain';
  let cardRegisterInitial = 'plain';
  let cardRegisterOverridden = false;

  function pickChargeQueue() {
    const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
    return selectChargeQueue(pool, ctx.state.recentMisses);
  }

  function prepareChargeCard(word) {
    const rec = ctx.state.progress[word.id];
    const showKanji = shouldShowKanji(word, rec, ctx.state.settings.scriptMode);
    const axis = weakestAxis(word, rec, ctx.state.settings.scriptMode);
    const morae = parseMorae(word.kana);
    const soundTiles = buildSoundTiles(word.kana, 10);

    const readyForOutput = (rec?.axes?.sound?.reps || 0) >= 1 && (rec?.axes?.meaning?.reps || 0) >= 1 && morae.length <= 5;
    let taskType = axis === 'sound' ? 'sound' : 'meaning';
    if (readyForOutput && Math.random() < 0.35) {
      taskType = 'output';
    }

    const distractors = pickSamePosDistractors(word, ctx.dictionary, 3, getGlueDict());
    const meaningChoices = shuffle([word, ...distractors]);

    const needsSeed = !isWordIntroduced(rec);

    return {
      word,
      showKanji,
      needsSeed,
      peeked: false,
      taskType,
      morae,
      moraProgress: 0,
      soundTiles,
      meaningChoices,
      mistakes: 0,
      failed: false,
      recallRevealed: false,
      startTs: performance.now()
    };
  }

  function isAudioKanaSpell(cardObj) {
    return Boolean(
      cardObj &&
      cardObj.taskType === 'sound' &&
      ctx.state.settings.hideRomaji &&
      (!cardObj.showKanji || cardObj.word.kanji === cardObj.word.kana)
    );
  }

  async function fireAudioSpell(targetCard, { slow = false } = {}) {
    if (!targetCard?.word) return;
    const ok = await audio.speak(targetCard.word.kana, { slow, apiKey: ctx.getApiKey() });
    if (!ok && !destroyed && currentCard === targetCard && !targetCard.failed && !targetCard.peeked) {
      targetCard.peeked = true;
      ctx.toast('Voice unavailable offline — showing kana');
      render();
    }
  }

  function dismissSeedCard() {
    if (!currentCard || !currentCard.needsSeed) return;
    markWordIntroduced(ctx.state, currentCard.word.id);
    ctx.saveState();
    currentCard.needsSeed = false;
    currentCard.startTs = performance.now();
    audio.chime('tap');
    render();
    if (isAudioKanaSpell(currentCard)) fireAudioSpell(currentCard);
  }

  function startCircuit() {
    beat = 1;
    chargeQueue = pickChargeQueue();
    chargeIdx = 0;
    currentClause = null;
    currentCard = prepareChargeCard(chargeQueue[0]);
    render();
    if (currentCard.needsSeed) {
      audio.speak(currentCard.word.kana, { apiKey: ctx.getApiKey() });
    } else if (isAudioKanaSpell(currentCard)) {
      fireAudioSpell(currentCard);
    }
  }

  function advanceAfterCharge() {
    chargeIdx += 1;
    if (chargeIdx < chargeQueue.length) {
      currentCard = prepareChargeCard(chargeQueue[chargeIdx]);
      render();
      if (currentCard.needsSeed) {
        audio.speak(currentCard.word.kana, { apiKey: ctx.getApiKey() });
      } else if (isAudioKanaSpell(currentCard)) {
        fireAudioSpell(currentCard);
      }
    } else {
      beat = 2;
      cardRegister = resolveClauseRegister(ctx.state.settings.register, circuitNum - 1);
      cardRegisterInitial = cardRegister;
      cardRegisterOverridden = false;
      const pool = buildSessionPool(ctx.state, ctx.dictionary, 12);
      currentClause = buildClauseFromWords(chargeQueue, pool, getGlueDict());
      currentClause.startTs = performance.now();
      currentClause.mistakes = 0;
      render();
    }
  }

  function handleSoundTileTap(tileKana, btnEl) {
    if (!currentCard || currentCard.failed) return;
    const expected = currentCard.morae[currentCard.moraProgress];
    if (!expected) return;

    if (matchesMoraTile(tileKana, expected)) {
      audio.chime('tap');
      currentCard.moraProgress += 1;
      if (currentCard.moraProgress >= currentCard.morae.length) {
        completeChargeCard(true);
      } else {
        renderBeat1ProgressOnly();
      }
    } else {
      currentCard.mistakes += 1;
      audio.chime('miss');
      if (btnEl) {
        btnEl.classList.remove('shake');
        void btnEl.offsetWidth;
        btnEl.classList.add('shake');
      }
      if (currentCard.mistakes >= 2) {
        currentCard.failed = true;
        completeChargeCard(false);
      }
    }
  }

  function handleMeaningTap(wordId, btnEl) {
    if (!currentCard || currentCard.failed) return;
    if (wordId === currentCard.word.id) {
      completeChargeCard(true);
    } else {
      currentCard.mistakes += 1;
      audio.chime('miss');
      if (btnEl) btnEl.classList.add('is-wrong', 'shake');
      if (currentCard.mistakes >= 2) {
        currentCard.failed = true;
        completeChargeCard(false);
      }
    }
  }

  function completeChargeCard(correct) {
    const c = currentCard;
    const elapsed = performance.now() - c.startTs;
    const axis = c.taskType === 'sound' ? 'sound' : c.taskType === 'output' ? 'meaning' : (c.showKanji ? 'kanji' : 'meaning');
    const res = recordAttempt(ctx.state, ctx.dictionary, c.word.id, axis, {
      correct,
      responseMs: elapsed,
      mistakes: c.mistakes,
      peeked: c.peeked
    });

    if (correct) {
      ctx.state.totalCleared += 1;
      audio.chime(res.graduated ? 'levelup' : 'good');
      if (res.graduated) {
        ctx.toast(`Graduated ${c.word.kanji} → unlocked ${fmtBadge(res.unlockedWord)} ${res.unlockedWord?.kanji || ''}`);
      }
      ctx.saveState();
      ctx.maybeBackupNudge();
      advanceAfterCharge();
    } else {
      ctx.saveState();
      render();
    }
  }

  function getBeat2Expected(cl) {
    const isPol = cardRegister === 'polite';
    if (cl.kind === 'helper') {
      return isPol && cl.politeAnswer ? cl.politeAnswer : cl.answer;
    }
    if (isPol && cl.answer === 'だ') return 'です';
    return cl.answer;
  }

  function handleCoupleTap(choice, btnEl) {
    if (!currentClause) return;
    if (choice === getBeat2Expected(currentClause)) {
      const elapsed = performance.now() - currentClause.startTs;
      audio.chime('join');
      const seenWordIds = new Set();
      const involved = [];
      for (const t of currentClause.tokens) {
        if (t.word && !seenWordIds.has(t.word.id)) {
          seenWordIds.add(t.word.id);
          involved.push(t.word);
        }
      }
      const engineTok = [...currentClause.tokens].reverse().find(t => t.role === 'engine' && t.word);
      const primaryWordId = engineTok?.word?.id || involved[involved.length - 1]?.id || null;
      for (const w of involved) {
        // Fair grammar attribution: self-corrected 1-slip solves cap words at Hard (Grade 2)
        // instead of blasting innocent nouns with Grade-1 lapses; 2+ slips lapse only the primary engine.
        const lapseThisWord = currentClause.mistakes >= 2 && w.id === primaryWordId;
        recordAttempt(ctx.state, ctx.dictionary, w.id, 'grammar', {
          correct: !lapseThisWord,
          responseMs: elapsed,
          mistakes: currentClause.mistakes,
          peeked: currentClause.mistakes > 0
        });
      }
      ctx.state.clausesBuilt += 1;
      recordGrammarPattern(ctx.state, currentClause.lesson, {
        correct: currentClause.mistakes === 0,
        responseMs: elapsed,
        mistakes: currentClause.mistakes,
        peeked: false
      });
      recordLessonSolved(ctx.state, currentClause.lesson, currentClause.mistakes === 0, currentClause.mistakes === 0);
      ctx.saveState();
      beat = 3;
      cardRegisterOverridden = false;
      render();
      const isPolite = cardRegister === 'polite';
      const spoken = isPolite ? (currentClause.politeKana || currentClause.fullKana) : currentClause.fullKana;
      audio.speak(spoken, { apiKey: ctx.getApiKey() });
    } else {
      currentClause.mistakes += 1;
      audio.chime('miss');
      if (btnEl) btnEl.classList.add('is-wrong', 'shake');
    }
  }

  function renderBeat1ProgressOnly() {
    const slot = container.querySelector('#sr-mora-slots');
    if (!slot || !currentCard) return;
    const hideRomaji = !!ctx.state.settings.hideRomaji;
    const useRomaji = !hideRomaji && ctx.state.settings.inputMode === 'romaji';
    slot.innerHTML = currentCard.morae.map((m, idx) => {
      const done = idx < currentCard.moraProgress;
      const cur = idx === currentCard.moraProgress;
      const label = done ? (useRomaji ? m.romaji : m.kana) : '·';
      return `<span class="mora-slot ${done ? 'is-done' : ''} ${cur ? 'is-current' : ''}">${label}</span>`;
    }).join('');
  }

  function bindBrickChips() {
    container.querySelectorAll('.brick-chip').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.chime('tap');
        ctx.openBrickSheet(btn.dataset.brick);
      });
    });
  }

  function bindRailInspect() {
    container.querySelectorAll('[data-rail-inspect]').forEach(btn => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.railInspect;
        if (!wid || !ctx.openWordInspect) return;
        const openedAt = performance.now();
        audio.chime('tap');
        ctx.openWordInspect(wid, {
          onClose: () => {
            const dwell = Math.max(0, performance.now() - openedAt);
            if (beat === 1 && currentCard) currentCard.startTs += dwell;
            else if (beat === 2 && currentClause) currentClause.startTs += dwell;
          }
        });
      });
    });
  }

  function bindCarriageAudio() {
    container.querySelectorAll('.train-car[data-speak]').forEach(car => {
      car.addEventListener('click', (e) => {
        if (e.target.closest?.('[data-inspect-word]')) return;
        const text = car.dataset.speak;
        if (!text) return;
        car.classList.add('is-speaking');
        setTimeout(() => car.classList.remove('is-speaking'), 700);
        audio.speak(text, { apiKey: ctx.getApiKey() });
      });
    });
  }

  function onKeyDown(e) {
    if (destroyed || ctx.isOverlayOpen()) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (beat === 1 && currentCard) {
      if (currentCard.needsSeed) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          dismissSeedCard();
        }
        return;
      }
      if (currentCard.failed && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        advanceAfterCharge();
        return;
      }
      if (!currentCard.failed && (e.key === 'p' || e.key === 'P')) {
        if (currentCard.taskType === 'output' || isAudioKanaSpell(currentCard) || (currentCard.showKanji && currentCard.word.kanji !== currentCard.word.kana)) {
          currentCard.peeked = true;
          audio.chime('tap');
          render();
        }
        return;
      }
      if (!currentCard.failed && currentCard.taskType === 'meaning' && ['1','2','3','4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btns = container.querySelectorAll('.choice-btn');
        if (btns[idx]) btns[idx].click();
      }
    } else if (beat === 2 && currentClause) {
      if (['1','2','3','4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btns = container.querySelectorAll('.couple-choice');
        if (btns[idx]) btns[idx].click();
      }
    } else if (beat === 3 && currentClause) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        container.querySelector('#sr-next-circuit')?.click();
      }
    }
  }
  window.addEventListener('keydown', onKeyDown);

  function render() {
    if (destroyed) return;
    const hideRomaji = !!ctx.state.settings.hideRomaji;
    const useRomaji = !hideRomaji && ctx.state.settings.inputMode === 'romaji';
    const showEmojis = !!ctx.state.settings.showChoiceEmojis;

    const stepperHtml = `
      <div class="circuit-bar">
        <div class="circuit-steps">
          <span class="step-pill ${beat === 1 ? 'is-active' : beat > 1 ? 'is-done' : ''}">1 · Charge (${Math.min(chargeIdx + 1, 3)}/3)</span>
          <span class="step-sep">›</span>
          <span class="step-pill ${beat === 2 ? 'is-active' : beat > 2 ? 'is-done' : ''}">2 · Couple</span>
          <span class="step-sep">›</span>
          <span class="step-pill ${beat === 3 ? 'is-active' : ''}">3 · Read</span>
        </div>
        <span class="circuit-badge">Circuit #${circuitNum}</span>
      </div>
    `;

    const railHtml = `
      <div class="charge-rail">
        ${chargeQueue.map((w, i) => {
          const st = beat > 1 || i < chargeIdx ? 'is-charged' : i === chargeIdx ? 'is-focus' : 'is-pending';
          const hideRailWord = beat === 1 && (i > chargeIdx || (i === chargeIdx && !currentCard?.needsSeed && (currentCard?.taskType === 'output' || isAudioKanaSpell(currentCard)) && !currentCard?.failed));
          if (st === 'is-charged') {
            return `
              <button type="button" class="rail-chip is-charged is-inspectable" data-rail-inspect="${escapeHtml(w.id)}" title="Tap to inspect charged word">
                <span class="rail-dot"></span>
                <span class="rail-word jp-font">${escapeHtml(w.kanji)}</span>
                <span class="rail-rank">${escapeHtml(fmtBadge(w))}</span>
              </button>
            `;
          }
          return `
            <div class="rail-chip ${st}">
              <span class="rail-dot"></span>
              <span class="rail-word jp-font">${hideRailWord ? '???' : escapeHtml(w.kanji)}</span>
              <span class="rail-rank">${escapeHtml(fmtBadge(w))}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;

    if (beat === 1 && currentCard) {
      const c = currentCard;
      const isOutput = c.taskType === 'output';
      const audioSpell = isAudioKanaSpell(c);
      const displayWord = c.showKanji ? c.word.kanji : c.word.kana;
      const showPeekBar = !isOutput && !audioSpell && c.showKanji && c.word.kanji !== c.word.kana;
      const homophones = findHomophones(c.word, getGlueDict());
      const showRepairBricks = c.word.script !== 'katakana' && Boolean(c.word.bricks);
      const kosoadoHtml = renderKosoadoJoineryHTML(c.word);

      if (c.needsSeed) {
        const posLabel = getWordPosLabel(c.word);
        const hasDistinctKanji = c.word.kanji !== c.word.kana;
        container.innerHTML = `
          ${stepperHtml}
          ${railHtml}
          <div class="stage-card seed-card fade-in" id="sr-seed-card">
            <div class="stage-meta">
              <span class="meta-tag gold">New Word · Seed</span>
              <span class="meta-tag">${escapeHtml(fmtBadge(c.word))} · ${escapeHtml(posLabel)}</span>
            </div>
            <div class="seed-hero">
              ${hasDistinctKanji ? `<div class="seed-furi jp-font">${escapeHtml(c.word.kana)}</div>` : ''}
              <div class="seed-word jp-font">${escapeHtml(c.word.kanji)}</div>
              <div class="seed-pitch-row">
                ${renderPitchHTML(c.word.kana, c.word.pitch)}
                ${hideRomaji ? '' : `<span class="muted">(${wordToRomaji(c.word.kana)})</span>`}
              </div>
              <div class="seed-meaning">${c.word.emoji} <strong>${escapeHtml(c.word.meaning)}</strong></div>
              <div class="seed-audio-row">
                <button type="button" class="icon-pill" id="sr-seed-hear" aria-label="Hear word">
                  <span class="material-symbols-rounded">volume_up</span>
                  <span>Hear</span>
                </button>
                <button type="button" class="icon-pill" id="sr-seed-slow" aria-label="Hear word slowly">
                  <span class="material-symbols-rounded">slow_motion_video</span>
                  <span>0.75×</span>
                </button>
              </div>
            </div>
            ${kosoadoHtml || (showRepairBricks ? `
              <div class="bricks-box">
                <span class="material-symbols-rounded">extension</span>
                <span class="bricks-inline">${renderInteractiveBricksHTML(c.word)}</span>
              </div>
            ` : '')}
            ${homophones.length ? `
              <div class="homophone-box">
                <span class="material-symbols-rounded">hearing</span>
                <span>Sound-alike (${escapeHtml(c.word.kana)}): ${homophones.map(h => `<button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(h.id)}">${escapeHtml(h.kanji)}</button> ${escapeHtml(h.meaning)}`).join(' · ')}</span>
              </div>
            ` : ''}
            <div class="seed-note">First look — zero FSRS credit until you quiz it.</div>
            <button type="button" class="btn-primary full-width" id="sr-seed-continue">Got it · Quiz me</button>
          </div>
        `;
        container.querySelector('#sr-seed-hear')?.addEventListener('click', () => {
          audio.speak(c.word.kana, { apiKey: ctx.getApiKey() });
        });
        container.querySelector('#sr-seed-slow')?.addEventListener('click', () => {
          audio.speak(c.word.kana, { slow: true, apiKey: ctx.getApiKey() });
        });
        container.querySelector('#sr-seed-continue')?.addEventListener('click', () => {
          dismissSeedCard();
        });
        bindBrickChips();
        bindRailInspect();
        return;
      }

      let controlsHtml = '';
      if (c.failed) {
        controlsHtml = `
          <div class="repair-card fade-in">
            <div class="repair-top">
              <div>
                <div class="repair-label">Join Repair · ${escapeHtml(fmtBadge(c.word))} · ${escapeHtml(getWordPosLabel(c.word))}</div>
                <div class="repair-reading">
                  ${renderPitchHTML(c.word.kana, c.word.pitch)}
                  ${hideRomaji ? '' : `<span class="muted">(${wordToRomaji(c.word.kana)})</span>`}
                </div>
              </div>
              <button class="icon-pill" id="sr-hear-repair" aria-label="Hear word">
                <span class="material-symbols-rounded">volume_up</span>
                <span>Hear</span>
              </button>
            </div>
            <div class="repair-meaning">${c.word.emoji} <strong>${c.word.meaning}</strong> · <button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(c.word.id)}" title="Open full word card">${escapeHtml(c.word.kanji)}</button></div>
            ${kosoadoHtml || (showRepairBricks ? `
              <div class="bricks-box">
                <span class="material-symbols-rounded">extension</span>
                <span class="bricks-inline">${renderInteractiveBricksHTML(c.word)}</span>
              </div>
            ` : '')}
            ${homophones.length ? `
              <div class="homophone-box">
                <span class="material-symbols-rounded">hearing</span>
                <span>Sound-alike (${c.word.kana}): ${homophones.map(h => `<button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(h.id)}">${escapeHtml(h.kanji)}</button> ${escapeHtml(h.meaning)}`).join(' · ')}</span>
              </div>
            ` : ''}
            <button class="btn-primary full-width" id="sr-continue-repair">Got it · Continue</button>
          </div>
        `;
      } else if (c.taskType === 'sound' || c.taskType === 'output') {
        controlsHtml = `
          <div class="task-prompt">
            <span>${isOutput ? 'Build the Japanese word from memory' : audioSpell ? 'Listen and tap the kana in order' : 'Tap the sounds in order'}</span>
            ${hideRomaji ? '<span class="meta-tag">Kana</span>' : `<button class="chip-toggle" id="sr-toggle-input">${useRomaji ? 'Romaji' : 'Kana'}</button>`}
          </div>
          <div class="mora-slots" id="sr-mora-slots">
            ${c.morae.map((m, idx) => `<span class="mora-slot ${idx < c.moraProgress ? 'is-done' : idx === c.moraProgress ? 'is-current' : ''}">${idx < c.moraProgress ? (useRomaji ? m.romaji : m.kana) : '·'}</span>`).join('')}
          </div>
          <div class="sound-grid">
            ${c.soundTiles.map(t => `
              <button class="tile-btn" data-kana="${t.kana}">
                ${useRomaji ? t.romaji : t.kana}
              </button>
            `).join('')}
          </div>
        `;
      } else {
        const isMeaningRecall = ctx.state.settings.snapMeaningInput === 'recall';
        const posLabel = getWordPosLabel(c.word);
        const toggleHtml = `
          <div class="pace-group" role="group" aria-label="Meaning input style">
            <button type="button" class="pace-btn ${!isMeaningRecall ? 'is-active' : ''}" data-sminput="quiz">Quiz</button>
            <button type="button" class="pace-btn ${isMeaningRecall ? 'is-active' : ''}" data-sminput="recall">Recall</button>
          </div>
        `;
        if (isMeaningRecall) {
          controlsHtml = !c.recallRevealed ? `
            <div class="task-prompt">
              <span>Recall meaning cold · <span class="muted">${escapeHtml(posLabel)}</span></span>
              ${toggleHtml}
            </div>
            <div class="recall-prompt-box fade-in">
              <div class="muted small-copy">Think of the meaning before revealing (zero multiple-choice crutches).</div>
              <button type="button" class="btn-primary full-width" id="sr-meaning-reveal">
                <span class="material-symbols-rounded">visibility</span>
                <span>Reveal Meaning</span>
              </button>
            </div>
          ` : `
            <div class="repair-card fade-in">
              <div class="repair-top">
                <div>
                  <div class="repair-label">Self-Check · ${escapeHtml(fmtBadge(c.word))} · ${escapeHtml(posLabel)}</div>
                  <div class="repair-reading">
                    ${renderPitchHTML(c.word.kana, c.word.pitch)}
                    ${hideRomaji ? '' : `<span class="muted">(${wordToRomaji(c.word.kana)})</span>`}
                  </div>
                </div>
                <button type="button" class="icon-pill" id="sr-hear-repair" aria-label="Hear word">
                  <span class="material-symbols-rounded">volume_up</span>
                  <span>Hear</span>
                </button>
              </div>
              <div class="repair-meaning">${c.word.emoji} <strong>${escapeHtml(c.word.meaning)}</strong></div>
              <div class="read-actions">
                <button type="button" class="btn-tonal flex-1 btn-err-outline" id="sr-meaning-miss">Missed</button>
                <button type="button" class="btn-primary flex-1" id="sr-meaning-good">Got It</button>
              </div>
            </div>
          `;
        } else {
          controlsHtml = `
            <div class="task-prompt">
              <span>Snap the meaning · <span class="muted">${escapeHtml(posLabel)}</span></span>
              ${toggleHtml}
            </div>
            <div class="choice-grid">
              ${c.meaningChoices.map((opt, idx) => `
                <button class="choice-btn" data-id="${opt.id}">
                  <span class="kbd-hint">${idx + 1}</span>
                  ${showEmojis ? `<span class="choice-emoji">${opt.emoji}</span>` : ''}
                  <span class="choice-text">${escapeHtml(opt.meaning)}</span>
                </button>
              `).join('')}
            </div>
          `;
        }
      }

      container.innerHTML = `
        ${stepperHtml}
        ${railHtml}
        <div class="stage-card fade-in">
          <div class="stage-meta">
            <span class="meta-tag ${isOutput || audioSpell ? 'gold' : ''}">${isOutput ? 'Active Output (EN → JP)' : audioSpell ? 'Audio Kana Spell' : c.taskType === 'sound' ? 'Sound Decode' : 'Meaning Recall'}</span>
            <span class="meta-tag">${escapeHtml(fmtBadge(c.word))} · ${c.word.script}</span>
          </div>
          ${isOutput ? `
            <button class="hero-word-btn" id="sr-peek-word" title="Tap to peek first sound hint">
              <span class="hero-output-main">${escapeHtml(c.word.meaning)}</span>
              ${c.failed ? '' : (c.peeked
                ? `<span class="peek-furi jp-font">Starts with: ${c.morae[0]?.kana}${hideRomaji ? '' : ` (${c.morae[0]?.romaji})`}${c.word.kanji !== c.word.kana ? ` · ${escapeHtml(c.word.kanji)}` : ''}</span>`
                : `<span class="peek-hint">${c.word.kanji !== c.word.kana ? 'tap to peek first sound &amp; kanji' : 'tap to peek first sound'}</span>`
              )}
            </button>
          ` : audioSpell ? `
            <div class="audio-spell-hero">
              <button type="button" class="hero-word-btn audio-spell-btn" id="sr-audio-spell-replay" title="Tap to replay Japanese audio">
                ${c.peeked ? `<span class="peek-furi jp-font">${escapeHtml(c.word.kana)}</span>` : ''}
                <span class="material-symbols-rounded audio-spell-icon">graphic_eq</span>
                <span class="peek-hint">${c.peeked ? 'tap to replay audio' : 'tap to replay · spell by ear'}</span>
              </button>
              <div class="audio-spell-links">
                <button type="button" class="inline-link-btn" id="sr-audio-spell-slow">0.75× slow</button>
                ${!c.peeked ? ` · <button type="button" class="inline-link-btn" id="sr-audio-spell-peek">peek kana</button>` : ''}
              </div>
            </div>
          ` : `
            <button class="hero-word-btn jp-font" id="sr-peek-word" title="Tap to peek reading & bricks">
              ${c.peeked && showPeekBar ? `<span class="peek-furi">${c.word.kana}</span>` : ''}
              <span class="hero-word-main">${displayWord}</span>
              ${showPeekBar && !c.peeked ? `<span class="peek-hint">tap to peek reading &amp; bricks</span>` : ''}
            </button>
          `}
          ${c.peeked && showPeekBar ? `
            <div class="peek-bricks-strip">
              <span class="material-symbols-rounded">extension</span>
              <span class="bricks-inline">${renderInteractiveBricksHTML(c.word)}</span>
            </div>
          ` : ''}
          ${c.taskType === 'sound' ? `<div class="sub-meaning">${c.word.meaning}</div>` : ''}
        </div>
        ${controlsHtml}
      `;

      container.querySelector('#sr-peek-word')?.addEventListener('click', () => {
        if (!showPeekBar && !isOutput) return;
        currentCard.peeked = true;
        audio.chime('tap');
        render();
      });
      container.querySelector('#sr-audio-spell-replay')?.addEventListener('click', () => {
        fireAudioSpell(currentCard);
      });
      container.querySelector('#sr-audio-spell-slow')?.addEventListener('click', () => {
        fireAudioSpell(currentCard, { slow: true });
      });
      container.querySelector('#sr-audio-spell-peek')?.addEventListener('click', () => {
        currentCard.peeked = true;
        audio.chime('tap');
        render();
      });

      container.querySelector('#sr-toggle-input')?.addEventListener('click', () => {
        ctx.state.settings.inputMode = useRomaji ? 'kana' : 'romaji';
        ctx.saveState();
        render();
      });

      container.querySelector('#sr-hear-repair')?.addEventListener('click', () => {
        audio.speak(c.word.kana, { apiKey: ctx.getApiKey() });
      });

      container.querySelector('#sr-continue-repair')?.addEventListener('click', () => {
        advanceAfterCharge();
      });

      container.querySelectorAll('.tile-btn').forEach(btn => {
        btn.addEventListener('click', () => handleSoundTileTap(btn.dataset.kana, btn));
      });
      container.querySelectorAll('.choice-btn').forEach(btn => {
        btn.addEventListener('click', () => handleMeaningTap(btn.dataset.id, btn));
      });
      container.querySelectorAll('[data-sminput]').forEach(btn => {
        btn.addEventListener('click', () => {
          ctx.state.settings.snapMeaningInput = btn.dataset.sminput === 'recall' ? 'recall' : 'quiz';
          ctx.saveState();
          audio.chime('tap');
          render();
        });
      });
      container.querySelector('#sr-meaning-reveal')?.addEventListener('click', () => {
        if (!currentCard) return;
        currentCard.recallRevealed = true;
        audio.chime('tap');
        render();
        audio.speak(currentCard.word.kana, { apiKey: ctx.getApiKey() });
      });
      container.querySelector('#sr-meaning-good')?.addEventListener('click', () => {
        if (!currentCard || currentCard.failed) return;
        completeChargeCard(true);
      });
      container.querySelector('#sr-meaning-miss')?.addEventListener('click', () => {
        if (!currentCard || currentCard.failed) return;
        currentCard.mistakes = Math.max(1, currentCard.mistakes + 1);
        currentCard.failed = true;
        audio.chime('miss');
        completeChargeCard(false);
      });
      bindBrickChips();
      bindRailInspect();
      return;
    }

    if (beat === 2 && currentClause) {
      const cl = currentClause;
      const isPoliteB2 = cardRegister === 'polite';
      const regCtxB2 = getRegisterContext(cardRegister);
      const renderBeat2Tok = (t) => {
        const hasKanji = t.kana && t.surface !== t.kana;
        return `<button type="button" class="read-tok clause-tok ${t.role}" title="${hasKanji ? 'Tap to peek reading' : ''}">${hasKanji ? `<span class="tok-furi">${escapeHtml(t.kana)}</span>` : ''}<span>${escapeHtml(t.surface)}</span></button>`;
      };
      let clauseVisual = '';
      let activePrompt = cl.prompt;
      let activeChoices = cl.choices;
      if (cl.kind === 'particle') {
        const b2Tokens = isPoliteB2 && Array.isArray(cl.politeTokens) ? cl.politeTokens : cl.tokens;
        const blankIdx = (cl.pre || []).length;
        const b2Pre = b2Tokens.slice(0, blankIdx);
        const b2Post = b2Tokens.slice(blankIdx + 1);
        if (isPoliteB2 && cl.answer === 'だ') {
          activeChoices = cl.choices.map(ch => ch === 'だ' ? 'です' : ch);
        }
        clauseVisual = `
          <div class="clause-line jp-font">
            ${b2Pre.map(renderBeat2Tok).join('')}
            <span class="clause-blank">?</span>
            ${b2Post.map(renderBeat2Tok).join('')}
          </div>
        `;
      } else {
        const usePolHelper = isPoliteB2 && cl.politeStemDisplay && cl.politeAnswer && Array.isArray(cl.politeChoices);
        const stemDisp = usePolHelper ? cl.politeStemDisplay : cl.stemDisplay;
        const stemK = usePolHelper ? cl.politeStemKana : cl.stemKana;
        activePrompt = usePolHelper && cl.politePrompt ? cl.politePrompt : cl.prompt;
        activeChoices = usePolHelper ? cl.politeChoices : cl.choices;
        const stemHasK = stemK && stemDisp !== stemK && /[\u4e00-\u9faf々]/.test(stemDisp);
        clauseVisual = `
          <div class="clause-line jp-font">
            ${cl.prefixTokens.map(renderBeat2Tok).join('')}
            <button type="button" class="read-tok clause-tok engine">${stemHasK ? `<span class="tok-furi">${escapeHtml(stemK)}</span>` : ''}<span>${escapeHtml(stemDisp)}</span></button>
            <span class="clause-plus">+</span>
            <span class="clause-blank">?</span>
          </div>
          <div class="helper-base-hint">
            <span class="verb-group-pill">${cl.verbGroup || 'Verb'}</span>
            <span>${escapeHtml(cl.verb.kanji)} (${escapeHtml(cl.verb.kana)} · ${escapeHtml(cl.verb.meaning)})</span>
          </div>
        `;
      }

      container.innerHTML = `
        ${stepperHtml}
        ${railHtml}
        <div class="stage-card stage-couple fade-in">
          <div class="stage-meta">
            <span class="meta-tag gold">${cl.kind === 'helper' ? 'Helper Chain' : 'Particle Join'}</span>
            <button class="why-chip" id="sr-why-couple">
              <span class="material-symbols-rounded">schema</span>
              <span>Why?</span>
            </button>
          </div>
          <div class="register-context-bar ${isPoliteB2 ? 'is-polite' : 'is-plain'}">
            <span class="reg-ctx-badge">${escapeHtml(regCtxB2.badge)}</span>
            <span class="reg-ctx-hint">${escapeHtml(regCtxB2.hint)}</span>
          </div>
          <div class="couple-prompt">${escapeHtml(activePrompt)}</div>
          ${clauseVisual}
          <div class="couple-gist">Target: “${escapeHtml(cl.english)}”</div>
        </div>
        <div class="choice-grid">
          ${activeChoices.map((ch, idx) => `
            <button class="choice-btn couple-choice jp-font" data-choice="${escapeHtml(ch)}">
              <span class="kbd-hint">${idx + 1}</span>
              <span>${escapeHtml(ch)}</span>
            </button>
          `).join('')}
        </div>
      `;

      container.querySelectorAll('.clause-tok').forEach(btn => {
        btn.addEventListener('click', () => {
          btn.classList.toggle('is-peeked');
          audio.chime('tap');
        });
      });
      container.querySelector('#sr-why-couple')?.addEventListener('click', () => {
        ctx.openSchematic(cl.lesson);
      });
      container.querySelectorAll('.couple-choice').forEach(btn => {
        btn.addEventListener('click', () => handleCoupleTap(btn.dataset.choice, btn));
      });
      bindRailInspect();
      return;
    }

    if (beat === 3 && currentClause) {
      const cl = currentClause;
      const isPolite = cardRegister === 'polite';
      const regCtx = getRegisterContext(cardRegister);
      const isUnspaced = !!ctx.state.settings.unspacedReading;
      const activeTokens = isPolite ? (cl.politeTokens || cl.tokens) : cl.tokens;
      const activeCars = isPolite ? (cl.politeCars || cl.cars) : cl.cars;
      const activeKana = isPolite ? (cl.politeKana || cl.fullKana) : cl.fullKana;
      const activeExplanation = isPolite ? (cl.politeExplanation || cl.explanation) : cl.explanation;
      const ex = cl.exchange ? (isPolite ? cl.exchange.polite : cl.exchange.plain) : null;

      container.innerHTML = `
        ${stepperHtml}
        <div class="stage-card stage-read fade-in">
          <div class="stage-meta">
            <div class="row-gap">
              <div class="pace-group" role="group" aria-label="Compare Casual vs Everyday on this card">
                <button class="pace-btn ${!isPolite ? 'is-active' : ''}" data-reg="plain" title="Compare Casual / タメ口 (this card only)">Casual</button>
                <button class="pace-btn ${isPolite ? 'is-active' : ''}" data-reg="polite" title="Compare Everyday / です・ます (this card only)">Everyday</button>
              </div>
              <button class="chip-toggle ${isUnspaced ? 'is-active' : ''}" id="sr-toggle-spacing" title="Toggle natural unspaced Japanese">
                ${isUnspaced ? 'Natural' : 'Spaced'}
              </button>
            </div>
            <button class="why-chip" id="sr-why-read">
              <span class="material-symbols-rounded">schema</span>
              <span>Why?</span>
            </button>
          </div>

          <div class="register-context-bar ${isPolite ? 'is-polite' : 'is-plain'}" id="sr-reg-context">
            <span class="reg-ctx-badge">${escapeHtml(regCtx.badge)}</span>
            <span class="reg-ctx-hint">${escapeHtml(cardRegisterOverridden ? 'Comparing on this card only (global default unchanged)' : regCtx.hint)}</span>
          </div>

          <div class="read-sentence jp-font ${isUnspaced ? 'is-unspaced' : ''}" id="sr-read-tokens">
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

          <div class="train-diagram">
            ${activeCars.map(car => {
              const speakable = car.kind !== 'ghost' && (car.kana || car.jp);
              const carJpHtml = car.kind === 'ghost' ? escapeHtml(car.jp) : linkifyJapaneseWordsHTML(car.jp, getGlueDict(), 'is-car-link');
              return `
                <div class="train-car is-${car.kind} ${speakable ? 'is-tappable' : ''}" ${speakable ? `role="button" tabindex="0" data-speak="${escapeHtml(car.kana || car.jp)}" title="Tap word to inspect · tap card to hear"` : ''}>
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
                <button class="chip-toggle" id="sr-hear-exchange">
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
                  <div class="ex-en">${ex.aEn}</div>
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
                  <div class="ex-en">${ex.bEn}</div>
                </div>
              </div>
            </div>
          ` : ''}

          <div class="read-note">${linkifyJapaneseWordsHTML(activeExplanation, getGlueDict())}</div>

          <div class="read-actions">
            <button class="btn-tonal" id="sr-replay-clause">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
            <button class="btn-tonal" id="sr-slow-clause">
              <span class="material-symbols-rounded">slow_motion_video</span>
              <span>0.75×</span>
            </button>
            <button class="btn-primary flex-1" id="sr-next-circuit">
              <span>Next Circuit</span>
              <span class="material-symbols-rounded">arrow_forward</span>
            </button>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-reg]').forEach(btn => {
        btn.addEventListener('click', () => {
          cardRegister = btn.dataset.reg === 'polite' ? 'polite' : 'plain';
          cardRegisterOverridden = cardRegister !== cardRegisterInitial;
          render();
          const spoken = cardRegister === 'polite' ? (cl.politeKana || cl.fullKana) : cl.fullKana;
          audio.speak(spoken, { apiKey: ctx.getApiKey() });
        });
      });

      container.querySelector('#sr-toggle-spacing')?.addEventListener('click', () => {
        ctx.state.settings.unspacedReading = !ctx.state.settings.unspacedReading;
        ctx.saveState();
        render();
      });

      container.querySelectorAll('.read-tok').forEach(btn => {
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
      bindCarriageAudio();
      container.querySelector('#sr-why-read')?.addEventListener('click', () => {
        ctx.openSchematic(cl.lesson);
      });
      container.querySelector('#sr-hear-exchange')?.addEventListener('click', () => {
        if (!ex) return;
        audio.speakSequence([ex.aKana, ex.bKana], { apiKey: ctx.getApiKey() });
      });
      container.querySelector('#sr-replay-clause')?.addEventListener('click', () => {
        audio.speak(activeKana, { apiKey: ctx.getApiKey() });
      });
      container.querySelector('#sr-slow-clause')?.addEventListener('click', () => {
        audio.speak(activeKana, { slow: true, apiKey: ctx.getApiKey() });
      });
      container.querySelector('#sr-next-circuit')?.addEventListener('click', () => {
        audio.stop();
        circuitNum += 1;
        ctx.state.sessionsCompleted += 1;
        ctx.saveState();
        startCircuit();
      });
    }
  }

  startCircuit();

  return {
    destroy() {
      destroyed = true;
      window.removeEventListener('keydown', onKeyDown);
      audio.stop();
    }
  };
}
