import { buildSessionPool, shouldShowKanji, recordAttempt, retrievability, getEffectivePackScope, getRustyWords, getWarmupRemaining, getWordMasteryPips, getWordPosLabel, getWordDistractorFamily, isWordIntroduced, renderKosoadoJoineryHTML } from '../engine/fsrs.js';
import { getWordsForPackScope } from '../engine/semantics.js';
import { shuffle, renderPitchHTML, wordToRomaji } from '../engine/kana.js';
import { renderInteractiveBricksHTML, findHomophones, escapeHtml } from '../engine/bricks.js';
import { audio } from '../engine/audio.js';

export function pickPulseDistractors(word, dictionary, count = 3, opts = {}) {
  if (!word) return [];
  const { earScriptQuiz = false, useKanji = false, fallbackDictionary = null } = opts || {};
  const posGroup = (p) => ['ichidan', 'godan', 'irregular'].includes(p) ? 'verb' : p;
  const targetGroup = posGroup(word.pos);
  const targetDisplay = useKanji ? word.kanji : word.kana;

  const usedIds = new Set([word.id]);
  const usedKana = new Set([word.kana]);
  const usedMeanings = new Set([word.meaning]);
  const usedDisplays = new Set([targetDisplay]);
  const picked = [];

  const takeFrom = (list) => {
    for (const d of shuffle(list)) {
      if (picked.length >= count) break;
      if (!d || usedIds.has(d.id) || usedKana.has(d.kana) || usedMeanings.has(d.meaning)) continue;
      const disp = useKanji ? d.kanji : d.kana;
      if (earScriptQuiz && usedDisplays.has(disp)) continue;
      usedIds.add(d.id);
      usedKana.add(d.kana);
      usedMeanings.add(d.meaning);
      usedDisplays.add(disp);
      picked.push(d);
    }
  };

  const primary = Array.isArray(dictionary) ? dictionary : [];
  const secondary = Array.isArray(fallbackDictionary) && fallbackDictionary.length ? fallbackDictionary : [];

  const targetFamily = getWordDistractorFamily(word);
  const addCascade = (pool) => {
    if (!pool.length || picked.length >= count) return;
    if (earScriptQuiz) {
      if (targetFamily) takeFrom(pool.filter(d => d.script === word.script && getWordDistractorFamily(d) === targetFamily));
      takeFrom(pool.filter(d => d.script === word.script && posGroup(d.pos) === targetGroup));
      takeFrom(pool.filter(d => d.script === word.script));
      takeFrom(pool.filter(d => posGroup(d.pos) === targetGroup));
      takeFrom(pool);
    } else {
      if (targetFamily) takeFrom(pool.filter(d => getWordDistractorFamily(d) === targetFamily));
      takeFrom(pool.filter(d => posGroup(d.pos) === targetGroup));
      takeFrom(pool);
    }
  };

  addCascade(primary);
  if (picked.length < count) addCascade(secondary);
  return picked.slice(0, count);
}

function pickWeightedBenchWord(pool, state, rand = Math.random, opts = {}) {
  if (!pool.length) return null;
  const scriptMode = state?.settings?.scriptMode || 'ladder';
  const earMode = opts.earMode !== undefined ? Boolean(opts.earMode) : Boolean(state?.settings?.pulseEarMode);
  const missSet = new Set(state?.recentMisses || []);
  const lastWordId = opts.lastWordId || null;

  const introducedPool = pool.filter(w => isWordIntroduced(state?.progress?.[w.id]));
  const activePool = introducedPool.length ? introducedPool : pool;

  const weighted = activePool.map(w => {
    const rec = state?.progress?.[w.id];
    const targetAxis = earMode ? 'sound' : (shouldShowKanji(w, rec, scriptMode) ? 'kanji' : 'meaning');
    const ax = rec?.axes?.[targetAxis];
    const stab = ax && ax.reps > 0 ? Math.max(0.25, ax.s || 0.45) : 0.25;
    let weight = 1 / Math.sqrt(stab);
    if (!rec?.graduated && getWordMasteryPips(rec, w, scriptMode) === 2) {
      weight *= 1.45;
    }
    if (missSet.has(w.id)) {
      weight *= 2.2;
    }
    if (lastWordId && w.id === lastWordId && activePool.length > 1) {
      weight *= 0.15;
    }
    return { word: w, weight, targetAxis, stab };
  });

  const totalW = weighted.reduce((acc, item) => acc + item.weight, 0);
  let pickR = rand() * totalW;
  for (const item of weighted) {
    pickR -= item.weight;
    if (pickR <= 0) return item;
  }
  return weighted[weighted.length - 1];
}

export function selectPulseWord(state, dictionary, requestedScope = 'bench', now = Date.now(), rand = Math.random, opts = {}) {
  const pool = buildSessionPool(state, dictionary, 12);

  if (requestedScope === 'rusty') {
    const rustyList = getRustyWords(state, dictionary, now);
    if (!rustyList.length) {
      const picked = pickWeightedBenchWord(pool, state, rand, opts);
      return { word: picked?.word || dictionary[0], effectiveScope: 'bench', fellBack: true, fellBackReason: 'no_rusty', rustyCount: 0, rustyAxis: null, seenCount: 0 };
    }
    const topBand = rustyList.slice(0, Math.min(3, rustyList.length));
    const nonRepeat = opts.lastWordId && topBand.length > 1
      ? topBand.filter(item => item.word.id !== opts.lastWordId)
      : topBand;
    const candidates = nonRepeat.length ? nonRepeat : topBand;
    const idx = Math.min(candidates.length - 1, Math.floor(rand() * candidates.length));
    const chosen = candidates[idx];
    return {
      word: chosen.word,
      effectiveScope: 'rusty',
      fellBack: false,
      rustyCount: rustyList.length,
      rustyAxis: chosen.rustyAxis,
      minR: chosen.minR,
      seenCount: rustyList.length
    };
  }

  if (requestedScope === 'sweep') {
    const activePacks = Array.isArray(state?.settings?.activePacks) && state.settings.activePacks.length
      ? state.settings.activePacks
      : ['freq-1'];
    const packScope = getEffectivePackScope(state);
    const scopedPool = getWordsForPackScope(dictionary, activePacks, packScope);
    const sweepUniverse = scopedPool.length ? scopedPool : dictionary;
    const seen = sweepUniverse.filter(w => {
      const r = state.progress[w.id];
      return r && (r.graduated || Object.values(r.axes || {}).some(a => (a?.reps || 0) > 0));
    });
    if (seen.length < 4) {
      const picked = pickWeightedBenchWord(pool, state, rand, opts);
      return { word: picked?.word || dictionary[0], effectiveScope: 'bench', fellBack: true, fellBackReason: 'low_seen', seenCount: seen.length };
    }
    const weighted = seen.map(w => {
      const r = state.progress[w.id];
      const minR = Math.min(
        retrievability(r?.axes?.meaning, now) || 0.5,
        retrievability(r?.axes?.sound, now) || 0.5
      );
      let weight = r?.graduated ? (1.35 - minR) : 0.9;
      if (opts.lastWordId && w.id === opts.lastWordId && seen.length > 1) weight *= 0.2;
      return { word: w, weight };
    });
    const totalW = weighted.reduce((acc, x) => acc + x.weight, 0);
    let pickR = rand() * totalW;
    let chosen = weighted[weighted.length - 1].word;
    for (const item of weighted) {
      pickR -= item.weight;
      if (pickR <= 0) { chosen = item.word; break; }
    }
    return { word: chosen, effectiveScope: 'sweep', fellBack: false, seenCount: seen.length };
  }

  const picked = pickWeightedBenchWord(pool, state, rand, opts);
  return {
    word: picked?.word || dictionary[0],
    effectiveScope: 'bench',
    fellBack: false,
    targetAxis: picked?.targetAxis || 'meaning',
    seenCount: 0
  };
}

export function mountFocusPulse(container, ctx) {
  let destroyed = false;
  let rafId = null;
  let card = null;
  let advanceTimer = null;
  let audioGateTimer = null;
  function clearAdvanceTimer() {
    if (advanceTimer) { clearTimeout(advanceTimer); advanceTimer = null; }
    if (audioGateTimer) { clearTimeout(audioGateTimer); audioGateTimer = null; }
  }
  let cleared = 0;
  let streak = 0;
  let paused = false;
  const getPoolScope = () => {
    const sc = ctx.state.settings.pulsePoolScope;
    return sc === 'sweep' || sc === 'rusty' ? sc : 'bench';
  };
  const scopeLabel = (sc) => sc === 'rusty' ? 'Rusty' : sc === 'sweep' ? 'Sweep' : 'Bench';
  const fmtBadge = (w) => (ctx.formatWordBadge ? ctx.formatWordBadge(w) : (w ? `#${w.rank}` : ''));

  const RADIUS = 82;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  function getDurationMs() {
    return (ctx.state.settings.pulseSeconds || 9) * 1000;
  }

  function nextCard() {
    clearAdvanceTimer();
    stopLoop();
    paused = false;
    const requested = getPoolScope();
    const prevWordId = card?.word?.id || null;
    const selection = selectPulseWord(ctx.state, ctx.dictionary, requested, Date.now(), Math.random, {
      earMode: !!ctx.state.settings.pulseEarMode,
      lastWordId: prevWordId
    });
    if (selection.fellBack) {
      ctx.state.settings.pulsePoolScope = 'bench';
      ctx.saveState();
      if (selection.fellBackReason === 'no_rusty') {
        ctx.toast('All rusty words refreshed! Returning to Bench.');
      } else {
        ctx.toast('Sweep needs 4+ seen words — staying on Bench.');
      }
    }
    const word = selection.word;
    const rec = ctx.state.progress[word.id];
    const showKanji = shouldShowKanji(word, rec, ctx.state.settings.scriptMode);
    const rustyAutoAxis = selection.effectiveScope === 'rusty' ? (selection.rustyAxis || null) : null;
    const earMode = rustyAutoAxis ? (rustyAutoAxis === 'sound') : !!ctx.state.settings.pulseEarMode;
    const isRecall = ctx.state.settings.pulseInput === 'recall';
    const earScriptQuiz = earMode && !isRecall;
    const useKanjiForChoices = word.script === 'kanji' && showKanji;
    const distractors = pickPulseDistractors(word, ctx.dictionary, 3, {
      earScriptQuiz,
      useKanji: useKanjiForChoices,
      fallbackDictionary: ctx.glueDictionary
    });

    card = {
      word,
      showKanji,
      useKanjiForChoices,
      earMode,
      rustyAutoAxis,
      awaitingAudio: earMode,
      earRevealed: false,
      peeked: false,
      recallRevealed: false,
      choices: shuffle([word, ...distractors]),
      startTs: performance.now(),
      elapsedSnapshot: 0,
      durationMs: getDurationMs(),
      resolved: false,
      outcome: null
    };

    render();
    if (earMode) {
      fireEarAudio(card);
    } else {
      startLoop();
    }
  }

  function releaseAudioGate(targetCard) {
    if (audioGateTimer) { clearTimeout(audioGateTimer); audioGateTimer = null; }
    if (destroyed || !targetCard || card !== targetCard || targetCard.resolved || targetCard.recallRevealed) return;
    if (!targetCard.awaitingAudio) return;
    targetCard.awaitingAudio = false;
    targetCard.startTs = performance.now();
    targetCard.elapsedSnapshot = 0;
    startLoop();
  }

  async function fireEarAudio(targetCard, { slow = false } = {}) {
    if (!targetCard?.word) return;
    if (targetCard.awaitingAudio) {
      if (audioGateTimer) clearTimeout(audioGateTimer);
      audioGateTimer = setTimeout(() => releaseAudioGate(targetCard), 1800);
    }
    const ok = await audio.speak(targetCard.word.kana, { slow, apiKey: ctx.getApiKey() });
    if (destroyed || card !== targetCard) return;
    if (!ok && !targetCard.resolved) {
      targetCard.earRevealed = true;
      targetCard.peeked = true;
      ctx.toast('Voice unavailable offline — showing script');
      render();
    }
    releaseAudioGate(targetCard);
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
      if (destroyed || !card || card.resolved || card.recallRevealed) return;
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
    clearAdvanceTimer();
    if (!card || card.resolved) return;
    stopLoop();
    const wasAwaitingAudio = !!card.awaitingAudio;
    card.awaitingAudio = false;
    card.resolved = true;
    card.outcome = outcome;
    if (card.earMode) card.earRevealed = true;
    const isRecall = ctx.state.settings.pulseInput === 'recall';
    const earScriptQuiz = card.earMode && !isRecall;
    const elapsed = wasAwaitingAudio ? 1200 : Math.max(250, performance.now() - card.startTs);
    const axis = card.earMode ? 'sound' : (card.showKanji ? 'kanji' : 'meaning');

    const res = recordAttempt(ctx.state, ctx.dictionary, card.word.id, axis, {
      correct,
      responseMs: elapsed,
      mistakes: correct ? 0 : 1,
      peeked: card.peeked,
      earMode: card.earMode,
      earScriptQuiz,
      earScriptKanji: earScriptQuiz && card.useKanjiForChoices && card.word.script === 'kanji',
      timeout: outcome === 'timeout'
    });

    if (correct) {
      cleared += 1;
      streak += 1;
      ctx.state.totalCleared += 1;
      audio.chime(res.graduated ? 'levelup' : 'good');
      if (res.graduated) {
        ctx.toast(`Graduated ${card.word.kanji} → unlocked ${fmtBadge(res.unlockedWord)} ${res.unlockedWord?.kanji || ''}`);
      }
      ctx.saveState();
      ctx.maybeBackupNudge();
      render();
      clearAdvanceTimer();
      advanceTimer = setTimeout(() => { advanceTimer = null; if (!destroyed) nextCard(); }, earScriptQuiz ? 1450 : (card.earMode ? 1150 : 800));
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

    const isRecall = ctx.state.settings.pulseInput === 'recall';

    if (card.resolved) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        audio.stop();
        nextCard();
      }
      return;
    }

    if (!card.resolved) {
      if (isRecall) {
        if (!card.recallRevealed && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          card.recallRevealed = true;
          stopLoop();
          audio.chime('tap');
          render();
          return;
        }
        if (card.recallRevealed) {
          if (e.key === '1' || e.key === 'ArrowLeft') resolveCard(false, 'miss');
          if (e.key === '2' || e.key === 'Enter' || e.key === 'ArrowRight') resolveCard(true, 'good');
          return;
        }
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const btns = container.querySelectorAll('.choice-btn');
        const idx = Number(e.key) - 1;
        if (btns[idx]) btns[idx].click();
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        if (card.earMode && isRecall && !card.earRevealed) {
          card.earRevealed = true;
          card.peeked = true;
          audio.chime('tap');
          render();
        } else if (!card.earMode && card.showKanji && card.word.kanji !== card.word.kana) {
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
    const isRecall = ctx.state.settings.pulseInput === 'recall';
    const isEar = !!card.earMode;
    const poolScope = getPoolScope();
    const rustyCount = getRustyWords(ctx.state, ctx.dictionary).length;
    const warmupLeft = getWarmupRemaining(ctx.state);
    const showEmojis = !!ctx.state.settings.showChoiceEmojis;
    const hideRomaji = !!ctx.state.settings.hideRomaji;
    const displayWord = card.showKanji ? w.kanji : w.kana;
    const hasKanjiPeek = card.showKanji && w.kanji !== w.kana;
    const pace = ctx.state.settings.pulseSeconds || 9;
    const homophones = findHomophones(w, ctx.glueDictionary || ctx.dictionary);
    const hideTextInRing = card.earMode && !card.earRevealed && !card.resolved && !card.recallRevealed;
    const scopeMetaText = card.rustyAutoAxis
      ? `Rusty (${card.rustyAutoAxis === 'sound' ? 'Sound → Ear' : 'Meaning → Text'})`
      : scopeLabel(poolScope);

    let bottomHtml = '';
    if (card.resolved && card.outcome !== 'good') {
      bottomHtml = `
        <div class="repair-card fade-in">
          <div class="repair-top">
            <div>
              <div class="repair-label">${card.outcome === 'timeout' ? 'Ring Closed' : 'Missed'} · ${escapeHtml(fmtBadge(w))} · ${escapeHtml(getWordPosLabel(w))}</div>
              <div class="repair-reading">
                ${renderPitchHTML(w.kana, w.pitch)}
                ${hideRomaji ? '' : `<span class="muted">(${wordToRomaji(w.kana)})</span>`}
              </div>
            </div>
            <button class="icon-pill" id="fp-hear">
              <span class="material-symbols-rounded">volume_up</span>
              <span>Hear</span>
            </button>
          </div>
          <div class="repair-meaning">${w.emoji} <strong>${w.meaning}</strong> · <button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(w.id)}" title="Open full word card">${escapeHtml(w.kanji)}</button></div>
          ${renderKosoadoJoineryHTML(w) || (w.script !== 'katakana' && w.bricks ? `
            <div class="bricks-box">
              <span class="material-symbols-rounded">extension</span>
              <span class="bricks-inline">${renderInteractiveBricksHTML(w)}</span>
            </div>
          ` : '')}
          ${homophones.length ? `
            <div class="homophone-box">
              <span class="material-symbols-rounded">hearing</span>
              <span>Sound-alike (${w.kana}): ${homophones.map(h => `<button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(h.id)}">${escapeHtml(h.kanji)}</button> ${escapeHtml(h.meaning)}`).join(' · ')}</span>
            </div>
          ` : ''}
          <button class="btn-primary full-width" id="fp-next">Next Word</button>
        </div>
      `;
    } else if (isRecall) {
      if (!card.recallRevealed) {
        bottomHtml = `
          <div class="recall-prompt-box">
            <div class="muted small-copy">Think of the meaning &amp; reading before revealing (zero multiple-choice crutches).</div>
            <button class="btn-primary full-width" id="fp-reveal">
              <span class="material-symbols-rounded">visibility</span>
              <span>Reveal Answer</span>
            </button>
          </div>
        `;
      } else {
        bottomHtml = `
          <div class="repair-card fade-in">
            <div class="repair-top">
              <div>
                <div class="repair-label">Active Recall Check · ${escapeHtml(fmtBadge(w))}</div>
                <div class="repair-reading">
                  ${renderPitchHTML(w.kana, w.pitch)}
                  ${hideRomaji ? '' : `<span class="muted">(${wordToRomaji(w.kana)})</span>`}
                </div>
              </div>
              <button class="icon-pill" id="fp-hear">
                <span class="material-symbols-rounded">volume_up</span>
                <span>Hear</span>
              </button>
            </div>
            <div class="repair-meaning">${w.emoji} <strong>${w.meaning}</strong> · <button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(w.id)}" title="Open full word card">${escapeHtml(w.kanji)}</button></div>
            ${w.script !== 'katakana' && w.bricks ? `
              <div class="bricks-box">
                <span class="material-symbols-rounded">extension</span>
                <span class="bricks-inline">${renderInteractiveBricksHTML(w)}</span>
              </div>
            ` : ''}
            ${homophones.length ? `
              <div class="homophone-box">
                <span class="material-symbols-rounded">hearing</span>
                <span>Sound-alike (${w.kana}): ${homophones.map(h => `<button type="button" class="jp-word-link jp-font" data-inspect-word="${escapeHtml(h.id)}">${escapeHtml(h.kanji)}</button> ${escapeHtml(h.meaning)}`).join(' · ')}</span>
              </div>
            ` : ''}
            <div class="read-actions">
              <button class="btn-tonal flex-1 btn-err-outline" id="fp-grade-miss">
                <span class="material-symbols-rounded">close</span>
                <span>Missed</span>
              </button>
              <button class="btn-primary flex-1" id="fp-grade-good">
                <span class="material-symbols-rounded">check</span>
                <span>Knew It</span>
              </button>
            </div>
          </div>
        `;
      }
    } else if (isEar) {
      const hitConfirmHtml = card.resolved && card.outcome === 'good' ? `
        <div class="pulse-hit-banner fade-in" id="fp-hit-confirm">
          <span class="jp-font hit-jp">${escapeHtml(w.kanji)}${w.kanji !== w.kana ? ` <span class="muted">(${escapeHtml(w.kana)})</span>` : ''}</span>
          <span class="hit-meaning">${w.emoji} ${escapeHtml(w.meaning)}</span>
        </div>
      ` : '';
      bottomHtml = `
        ${hitConfirmHtml}
        <div class="choice-grid" data-ear-script="1">
          ${card.choices.map((opt, idx) => {
            const optScript = card.useKanjiForChoices ? opt.kanji : opt.kana;
            return `
              <button class="choice-btn ear-script-btn jp-font ${card.resolved && opt.id === w.id ? 'is-correct' : ''}" data-id="${opt.id}">
                <span class="kbd-hint">${idx + 1}</span>
                <span class="choice-text">${escapeHtml(optScript)}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    } else {
      bottomHtml = `
        <div class="choice-grid">
          ${card.choices.map((opt, idx) => `
            <button class="choice-btn ${card.resolved && opt.id === w.id ? 'is-correct' : ''}" data-id="${opt.id}">
              <span class="kbd-hint">${idx + 1}</span>
              ${showEmojis ? `<span class="choice-emoji">${opt.emoji}</span>` : ''}
              <span class="choice-text">${escapeHtml(opt.meaning)}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="pulse-controls">
        <div class="pulse-ctrl-row">
          <div class="pace-group" role="group" aria-label="Pulse mode">
            <button class="pace-btn ${!isRecall ? 'is-active' : ''}" data-pinput="quiz">Quiz</button>
            <button class="pace-btn ${isRecall ? 'is-active' : ''}" data-pinput="recall">Recall</button>
          </div>
          <button class="chip-toggle ${isEar ? 'is-active' : ''}" id="fp-ear-toggle" title="${card.rustyAutoAxis ? 'Auto-matched to decaying axis in Rusty triage' : 'Listening-First Mode (Quiz = Sound → Japanese Script · Recall = Pure Meaning)'}">
            <span class="material-symbols-rounded">${isEar ? 'headphones' : 'visibility'}</span>
            <span>${card.rustyAutoAxis ? `Auto ${isEar ? 'Ear' : 'Text'}` : (isEar ? 'Ear' : 'Text')}</span>
          </button>
          <div class="pace-group" role="group" aria-label="Pool scope">
            <button class="pace-btn ${poolScope === 'bench' ? 'is-active' : ''}" data-scope="bench">Bench</button>
            <button class="pace-btn ${poolScope === 'sweep' ? 'is-active' : ''}" data-scope="sweep">Sweep</button>
            <button class="pace-btn ${poolScope === 'rusty' ? 'is-active is-rusty-active' : ''}" data-scope="rusty" ${rustyCount === 0 && poolScope !== 'rusty' ? 'title="No rusty words due right now"' : ''}>Rusty${rustyCount > 0 ? ` (${rustyCount})` : ''}</button>
          </div>
        </div>
        <div class="pulse-ctrl-row">
          <div class="pace-group" role="group" aria-label="Pulse pace">
            ${[12, 9, 6].map(sec => `
              <button class="pace-btn ${pace === sec ? 'is-active' : ''}" data-sec="${sec}">
                ${sec === 12 ? '12s' : sec === 9 ? '9s' : '6s'}
              </button>
            `).join('')}
          </div>
          ${warmupLeft > 0 ? `<span class="warmup-pill" title="Post-break warm-up: softer penalties while shaking off rust">Warm-Up · ${warmupLeft}</span>` : ''}
          ${!card.resolved && !card.recallRevealed ? `
            <button class="chip-toggle ${paused ? 'is-active' : ''}" id="fp-pause" aria-label="${paused ? 'Resume' : 'Pause'}">
              <span class="material-symbols-rounded">${paused ? 'play_arrow' : 'pause'}</span>
            </button>
          ` : ''}
        </div>
      </div>

      <div class="pulse-stage">
        <div class="pulse-ring-wrap ${card.outcome === 'good' ? 'is-good' : card.outcome ? 'is-miss' : ''} ${paused ? 'is-paused' : ''}">
          <svg class="pulse-svg" viewBox="0 0 200 200" aria-hidden="true">
            <circle class="pulse-bg" cx="100" cy="100" r="${RADIUS}"></circle>
            <circle class="pulse-fg" id="fp-ring-progress" cx="100" cy="100" r="${RADIUS}"
              stroke-dasharray="${CIRCUMFERENCE}" stroke-dashoffset="${CIRCUMFERENCE * Math.min(1, (card.elapsedSnapshot || 0) / card.durationMs)}"></circle>
          </svg>
          <button class="pulse-core jp-font" id="fp-core-btn" title="${hideTextInRing ? 'Tap to replay audio' : 'Tap to peek reading & bricks'}">
            ${hideTextInRing ? `
              <span class="material-symbols-rounded ear-pulse-icon">graphic_eq</span>
              <span class="ear-sub">Tap to replay · ${scopeMetaText}</span>
              <span class="pulse-timer" id="fp-seconds">${paused ? 'PAUSED' : `${Math.max(1, Math.ceil((card.durationMs - (card.elapsedSnapshot || 0)) / 1000))}s`}</span>
            ` : `
              ${(card.peeked && hasKanjiPeek) || (card.earMode && card.earRevealed && w.kanji !== w.kana) ? `<span class="peek-furi">${w.kana}</span>` : ''}
              <span class="pulse-word">${card.earMode && card.earRevealed ? w.kanji : displayWord}</span>
              <span class="pulse-timer" id="fp-seconds">${card.recallRevealed ? 'REVEALED' : paused ? 'PAUSED' : `${Math.max(1, Math.ceil((card.durationMs - (card.elapsedSnapshot || 0)) / 1000))}s`}</span>
            `}
          </button>
        </div>
        <div class="pulse-submeta">
          <span>${escapeHtml(fmtBadge(w))} · ${scopeMetaText} · Streak ${streak} · ${cleared} cleared</span>
          ${hideTextInRing ? ` · <button type="button" class="inline-link-btn" id="fp-slow-audio">0.75×</button>` : ''}
          ${hideTextInRing && isRecall ? ` · <button type="button" class="inline-link-btn" id="fp-peek-text">peek script</button>` : (!card.earMode && hasKanjiPeek && !card.peeked && !card.resolved ? ' · tap word to peek' : '')}
          ${card.earMode && !isRecall && !card.resolved ? ` · <button type="button" class="inline-link-btn" id="fp-try-recall">try Recall</button>` : ''}
        </div>
        ${card.peeked && hasKanjiPeek && !card.resolved && !card.recallRevealed ? `
          <div class="peek-bricks-strip compact">
            <span class="material-symbols-rounded">extension</span>
            <span class="bricks-inline">${renderInteractiveBricksHTML(w)}</span>
          </div>
        ` : ''}
      </div>

      ${bottomHtml}
    `;

    container.querySelectorAll('[data-pinput]').forEach(btn => {
      btn.addEventListener('click', () => {
        ctx.state.settings.pulseInput = btn.dataset.pinput;
        ctx.saveState();
        nextCard();
      });
    });

    container.querySelector('#fp-ear-toggle')?.addEventListener('click', () => {
      audio.unlock();
      if (card.rustyAutoAxis && !card.resolved) {
        stopLoop();
        clearAdvanceTimer();
        card.earMode = !card.earMode;
        card.earRevealed = false;
        card.peeked = false;
        card.recallRevealed = false;
        card.awaitingAudio = card.earMode;
        card.elapsedSnapshot = 0;
        card.startTs = performance.now();
        const earScriptQuiz = card.earMode && ctx.state.settings.pulseInput !== 'recall';
        const newDistractors = pickPulseDistractors(w, ctx.dictionary, 3, {
          earScriptQuiz,
          useKanji: card.useKanjiForChoices,
          fallbackDictionary: ctx.glueDictionary
        });
        card.choices = shuffle([w, ...newDistractors]);
        ctx.toast(`Overriding to ${card.earMode ? 'Ear' : 'Text'} for this card.`);
        render();
        if (card.earMode) fireEarAudio(card);
        else startLoop();
        return;
      }
      const turningOn = !ctx.state.settings.pulseEarMode;
      ctx.state.settings.pulseEarMode = turningOn;
      if (turningOn) {
        const isRec = ctx.state.settings.pulseInput === 'recall';
        ctx.toast(isRec ? 'Ear ON — Blind Meaning Recall.' : 'Ear ON — Sound → Japanese Script.');
      }
      ctx.saveState();
      nextCard();
    });

    container.querySelectorAll('[data-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.scope;
        const nextScope = raw === 'sweep' ? 'sweep' : raw === 'rusty' ? 'rusty' : 'bench';
        ctx.state.settings.pulsePoolScope = nextScope;
        ctx.saveState();
        if (nextScope === 'rusty') {
          const list = getRustyWords(ctx.state, ctx.dictionary);
          const cnt = list.length;
          ctx.toast(cnt > 0 ? `Rusty triage ON: ${cnt} decaying ${cnt === 1 ? 'word' : 'words'} (auto-matching Ear/Text).` : 'No rusty words due right now — staying on Bench.');
        } else {
          ctx.toast(nextScope === 'sweep' ? 'Sweep ON: blending seen & graduated words.' : 'Bench ON: Active 12 core loop.');
        }
        nextCard();
      });
    });

    container.querySelector('#fp-try-recall')?.addEventListener('click', () => {
      ctx.state.settings.pulseInput = 'recall';
      ctx.saveState();
      render();
    });
    container.querySelector('#fp-slow-audio')?.addEventListener('click', () => {
      audio.speak(w.kana, { slow: true, apiKey: ctx.getApiKey() });
    });
    container.querySelector('#fp-hit-confirm')?.addEventListener('click', () => {
      audio.stop();
      nextCard();
    });

    container.querySelectorAll('.pace-btn[data-sec]').forEach(btn => {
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

    container.querySelector('#fp-core-btn')?.addEventListener('click', () => {
      if (hideTextInRing) {
        audio.speak(w.kana, { apiKey: ctx.getApiKey() });
        return;
      }
      if (!hasKanjiPeek || card.resolved) return;
      card.peeked = true;
      audio.chime('tap');
      render();
    });

    container.querySelector('#fp-peek-text')?.addEventListener('click', () => {
      card.earRevealed = true;
      card.peeked = true;
      audio.chime('tap');
      render();
    });

    container.querySelector('#fp-reveal')?.addEventListener('click', () => {
      card.recallRevealed = true;
      stopLoop();
      audio.chime('tap');
      render();
      if (!card.earMode) audio.speak(w.kana, { apiKey: ctx.getApiKey() });
    });

    container.querySelector('#fp-grade-miss')?.addEventListener('click', () => resolveCard(false, 'miss'));
    container.querySelector('#fp-grade-good')?.addEventListener('click', () => resolveCard(true, 'good'));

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
      clearAdvanceTimer();
      stopLoop();
      window.removeEventListener('keydown', onKeyDown);
      audio.stop();
    }
  };
}
