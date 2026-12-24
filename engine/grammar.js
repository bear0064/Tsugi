import { shuffle } from './kana.js';

const GODAN_A = { 'う':'わ','く':'か','ぐ':'が','す':'さ','つ':'た','ぬ':'な','ぶ':'ば','む':'ま','る':'ら' };
const GODAN_I = { 'う':'い','く':'き','ぐ':'ぎ','す':'し','つ':'ち','ぬ':'に','ぶ':'び','む':'み','る':'り' };
const GODAN_E = { 'う':'え','く':'け','ぐ':'げ','す':'せ','つ':'て','ぬ':'ね','ぶ':'べ','む':'め','る':'れ' };

/**
 * Deterministic Japanese verb stem & helper-chain builder (100% offline).
 */
export function conjugateVerb(word, targetForm) {
  const surface = word.kanji || word.kana;
  const kana = word.kana;
  const pos = word.pos;
  const kLast = kana.slice(-1);

  if (pos === 'irregular') {
    if (kana === 'する') {
      const map = {
        negative: { jp: 'しない', kana: 'しない', stem: 'し', helper: 'ない', shift: 'Irregular · する → し + ない', lesson: 10 },
        past:     { jp: 'した',   kana: 'した',   stem: 'し', helper: 'た',   shift: 'Irregular · する → し + た', lesson: 11 },
        te_iru:   { jp: 'している', kana: 'している', stem: 'して', helper: 'いる', shift: 'Irregular · する → して + いる', lesson: 12 },
        tai:      { jp: 'したい', kana: 'したい', stem: 'し', helper: 'たい', shift: 'Irregular · する → し + たい', lesson: 16 }
      };
      return map[targetForm];
    }
    if (kana === 'くる') {
      const map = {
        negative: { jp: '来ない', kana: 'こない', stem: '来(こ)', helper: 'ない', shift: 'Irregular · 来る → こ + ない', lesson: 10 },
        past:     { jp: '来た',   kana: 'きた',   stem: '来(き)', helper: 'た',   shift: 'Irregular · 来る → き + た', lesson: 11 },
        te_iru:   { jp: '来ている', kana: 'きている', stem: '来て', helper: 'いる', shift: 'Irregular · 来る → きて + いる', lesson: 12 },
        tai:      { jp: '来たい', kana: 'きたい', stem: '来(き)', helper: 'たい', shift: 'Irregular · 来る → き + たい', lesson: 16 }
      };
      return map[targetForm];
    }
  }

  if (pos === 'ichidan') {
    const stem = surface.slice(0, -1);
    const kStem = kana.slice(0, -1);
    if (targetForm === 'negative') return { jp: stem + 'ない', kana: kStem + 'ない', stem, helper: 'ない', shift: 'Ichidan · drop る + ない', lesson: 10 };
    if (targetForm === 'past')     return { jp: stem + 'た',   kana: kStem + 'た',   stem, helper: 'た',   shift: 'Ichidan · drop る + た', lesson: 11 };
    if (targetForm === 'te_iru')   return { jp: stem + 'ている', kana: kStem + 'ている', stem: stem + 'て', helper: 'いる', shift: 'Ichidan · drop る + て + いる', lesson: 12 };
    if (targetForm === 'tai')      return { jp: stem + 'たい', kana: kStem + 'たい', stem, helper: 'たい', shift: 'Ichidan · drop る + たい', lesson: 16 };
  }

  if (pos === 'godan') {
    const base = surface.slice(0, -1);
    const kBase = kana.slice(0, -1);

    if (targetForm === 'negative') {
      if (kana === 'ある') {
        return { jp: 'ない', kana: 'ない', stem: '∅', helper: 'ない', shift: 'Exception · ある negative is simply ない', lesson: 10 };
      }
      const aChar = GODAN_A[kLast] || kLast;
      return { jp: base + aChar + 'ない', kana: kBase + aChar + 'ない', stem: base + aChar, helper: 'ない', shift: `Godan · ${kLast} → ${aChar} (あ-stem) + ない`, lesson: 10 };
    }

    if (targetForm === 'tai') {
      const iChar = GODAN_I[kLast] || kLast;
      return { jp: base + iChar + 'たい', kana: kBase + iChar + 'たい', stem: base + iChar, helper: 'たい', shift: `Godan · ${kLast} → ${iChar} (い-stem) + たい`, lesson: 16 };
    }

    if (targetForm === 'past' || targetForm === 'te_iru') {
      const isPast = targetForm === 'past';
      let tail = '';
      let rule = '';
      if (word.tags?.includes('iku_exc') || kana === 'いく') {
        tail = isPast ? 'った' : 'っている';
        rule = `Exception · 行く → いっ + ${isPast ? 'た' : 'て + いる'}`;
      } else if ('うつる'.includes(kLast)) {
        tail = isPast ? 'った' : 'っている';
        rule = `Godan · ${kLast} → っ + ${isPast ? 'た' : 'て + いる'}`;
      } else if ('むぶぬ'.includes(kLast)) {
        tail = isPast ? 'んだ' : 'んでいる';
        rule = `Godan · ${kLast} → ん + ${isPast ? 'だ' : 'で + いる'}`;
      } else if (kLast === 'く') {
        tail = isPast ? 'いた' : 'いている';
        rule = `Godan · く → い + ${isPast ? 'た' : 'て + いる'}`;
      } else if (kLast === 'ぐ') {
        tail = isPast ? 'いだ' : 'いでいる';
        rule = `Godan · ぐ → い + ${isPast ? 'だ' : 'で + いる'}`;
      } else if (kLast === 'す') {
        tail = isPast ? 'した' : 'している';
        rule = `Godan · す → し + ${isPast ? 'た' : 'て + いる'}`;
      }
      const teStem = base + tail.slice(0, isPast ? -1 : -2);
      return {
        jp: base + tail,
        kana: kBase + tail,
        stem: teStem,
        helper: isPast ? tail.slice(-1) : 'いる',
        shift: rule,
        lesson: isPast ? 11 : 12
      };
    }
  }
  return null;
}

function pick(list) {
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function verbEnglish(word, form) {
  const base = word.meaning.split('/')[0].replace(/^to\s+/i, '').trim();
  if (form === 'negative') return `does not ${base}`;
  if (form === 'past') return `did ${base} (past)`;
  if (form === 'te_iru') return `is ${base}ing (ongoing)`;
  if (form === 'tai') return `wants to ${base}`;
  return base;
}

/**
 * Generates a grammatically natural Japanese clause using words from `priorityWords`
 * (the exact words just charged in Beat 1!) backed by `pool` (Active 12 + Dictionary).
 */
export function buildClauseFromWords(priorityWords, pool, allDictionary) {
  const universe = [...priorityWords, ...pool, ...allDictionary.slice(0, 60)];
  const findByTag = (tag, prefer) => {
    const pHit = prefer.filter(w => w.tags?.includes(tag));
    if (pHit.length) return pick(pHit);
    const poolHit = pool.filter(w => w.tags?.includes(tag));
    if (poolHit.length) return pick(poolHit);
    return pick(universe.filter(w => w.tags?.includes(tag)));
  };
  const findByPos = (posList, prefer) => {
    const pHit = prefer.filter(w => posList.includes(w.pos));
    if (pHit.length) return pick(pHit);
    const poolHit = pool.filter(w => posList.includes(w.pos));
    if (poolHit.length) return pick(poolHit);
    return pick(universe.filter(w => posList.includes(w.pos)));
  };

  // Decide between Particle Coupling (~62%) and Verb Helper-Chain (~38%)
  const verbsInPriority = priorityWords.filter(w => (w.pos === 'ichidan' || w.pos === 'godan') && w.kana !== 'ある' && w.kana !== 'いる');
  const useHelperChain = verbsInPriority.length > 0 && Math.random() < 0.38;

  if (useHelperChain) {
    const verb = pick(verbsInPriority);
    const form = pick(['negative', 'past', 'te_iru', 'tai']);
    const conj = conjugateVerb(verb, form);
    if (conj) {
      const formMeta = {
        negative: { prompt: 'Snap the NEGATIVE helper onto the あ-stem', correct: 'ない', choices: ['ない', 'た', 'いる', 'たい'] },
        past:     { prompt: 'Snap the PAST helper onto the shifted stem', correct: conj.helper, choices: ['た', 'だ', 'ない', 'たい'] },
        te_iru:   { prompt: 'Snap the ONGOING STATE engine onto the て-stem', correct: 'いる', choices: ['いる', 'ない', 'た', 'たい'] },
        tai:      { prompt: 'Snap the DESIRE helper onto the い-stem', correct: 'たい', choices: ['たい', 'ない', 'た', 'いる'] }
      }[form];

      const choiceSet = new Set([formMeta.correct]);
      for (const c of formMeta.choices) {
        if (choiceSet.size < 4) choiceSet.add(c);
      }

      const obj = verb.tags?.includes('takes_wo_edible')
        ? findByTag('edible', priorityWords)
        : verb.tags?.includes('takes_wo_drinkable')
          ? findByTag('drinkable', priorityWords)
          : verb.tags?.includes('takes_wo_readable')
            ? findByTag('readable', priorityWords)
            : null;

      const prefixTokens = obj ? [
        { word: obj, surface: obj.kanji, kana: obj.kana, role: 'car', gloss: obj.meaning },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'direct target' }
      ] : [];

      return {
        kind: 'helper',
        lesson: conj.lesson,
        verbGroup: verb.pos === 'ichidan' ? 'Ichidan' : verb.pos === 'godan' ? 'Godan' : 'Irregular',
        prompt: formMeta.prompt,
        prefixTokens,
        verb,
        stemDisplay: conj.stem,
        blankLabel: 'helper',
        answer: formMeta.correct,
        choices: shuffle([...choiceSet]),
        fullJp: (obj ? `${obj.kanji} を ` : '') + conj.jp,
        fullKana: (obj ? `${obj.kana} を ` : '') + conj.kana,
        english: (obj ? `${verbEnglish(verb, form)} (${obj.meaning})` : verbEnglish(verb, form)),
        explanation: `${verb.kanji} (${verb.kana}) → ${conj.jp}: ${conj.shift}`,
        tokens: [
          ...prefixTokens,
          { word: verb, surface: conj.jp, kana: conj.kana, role: 'engine', gloss: verbEnglish(verb, form) }
        ],
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject' },
          ...(obj ? [{ kind: 'car', jp: `${obj.kanji} を`, kana: `${obj.kana}を`, gloss: `${obj.meaning} [target]` }] : []),
          { kind: 'engine', jp: conj.jp, kana: conj.kana, gloss: conj.shift }
        ]
      };
    }
  }

  const hasDrink = priorityWords.some(w => w.tags?.includes('drinkable') || w.tags?.includes('takes_wo_drinkable'));
  const hasFood  = priorityWords.some(w => w.tags?.includes('edible') || w.tags?.includes('takes_wo_edible'));
  const hasPlace = priorityWords.some(w => w.tags?.includes('place') || w.tags?.includes('takes_ni_place'));
  const hasRead  = priorityWords.some(w => w.tags?.includes('readable') || w.tags?.includes('takes_wo_readable'));
  const hasAdj   = priorityWords.some(w => w.pos === 'i_adj');

  const templates = [];

  if (hasFood) {
    const subj = findByTag('animate', priorityWords);
    const food = findByTag('edible', priorityWords);
    const verb = findByTag('takes_wo_edible', priorityWords);
    if (subj && food && verb) {
      templates.push({
        lesson: 4,
        prompt: `Snap the particle marking "${food.meaning}" as the direct target`,
        pre: [
          { word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subj.meaning },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: food, surface: food.kanji, kana: food.kana, role: 'car', gloss: food.meaning }
        ],
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'を',
        choices: ['を', 'が', 'に', 'で'],
        english: `The ${subj.meaning} ${verb.meaning.replace(/^to /, '')}s ${food.meaning}.`,
        explanation: `を marks ${food.kanji} (${food.meaning}) as the direct object acted upon by ${verb.kanji}.`,
        cars: [
          { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subj.meaning} [subject]` },
          { kind: 'car', jp: `${food.kanji} を`, kana: `${food.kana}を`, gloss: `${food.meaning} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ]
      });
    }
  }

  if (hasDrink) {
    const subj = findByTag('animate', priorityWords);
    const drink = findByTag('drinkable', priorityWords);
    const verb = findByTag('takes_wo_drinkable', priorityWords);
    if (subj && drink && verb) {
      templates.push({
        lesson: 4,
        prompt: `Snap the particle marking "${drink.meaning}" as what gets drunk`,
        pre: [
          { word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subj.meaning },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: drink, surface: drink.kanji, kana: drink.kana, role: 'car', gloss: drink.meaning }
        ],
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'を',
        choices: ['を', 'に', 'で', 'は'],
        english: `The ${subj.meaning} drinks ${drink.meaning}.`,
        explanation: `を links the liquid (${drink.kanji}) directly to the action engine ${verb.kanji}.`,
        cars: [
          { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subj.meaning} [subject]` },
          { kind: 'car', jp: `${drink.kanji} を`, kana: `${drink.kana}を`, gloss: `${drink.meaning} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ]
      });
    }
  }

  if (hasPlace) {
    const subj = findByTag('animate', priorityWords);
    const place = findByTag('place', priorityWords);
    const verb = universe.find(w => w.kana === 'いく') || findByTag('takes_ni_place', priorityWords);
    if (subj && place && verb) {
      templates.push({
        lesson: 5,
        prompt: `Snap the pinpoint destination particle for "${place.meaning}"`,
        pre: [
          { word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subj.meaning },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: place.meaning }
        ],
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'に',
        choices: ['に', 'を', 'で', 'の'],
        english: `The ${subj.meaning} goes to the ${place.meaning}.`,
        explanation: `に pinpoints ${place.kanji} (${place.meaning}) as the exact destination of ${verb.kanji}.`,
        cars: [
          { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subj.meaning} [subject]` },
          { kind: 'car', jp: `${place.kanji} に`, kana: `${place.kana}に`, gloss: `${place.meaning} [destination]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ]
      });
    }
  }

  if (hasRead) {
    const place = findByTag('place', priorityWords);
    const item = findByTag('readable', priorityWords);
    const verb = universe.find(w => w.kana === 'よむ') || findByTag('takes_wo_readable', priorityWords);
    if (place && item && verb) {
      templates.push({
        lesson: 6,
        prompt: `Snap the action-arena particle ("at the ${place.meaning}")`,
        pre: [
          { word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: place.meaning }
        ],
        post: [
          { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: item.meaning },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }
        ],
        answer: 'で',
        choices: ['で', 'に', 'を', 'が'],
        english: `(Someone) reads a ${item.meaning} at the ${place.meaning}.`,
        explanation: `で marks ${place.kanji} as the arena where the active event (${verb.kanji}) takes place.`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject' },
          { kind: 'car', jp: `${place.kanji} で`, kana: `${place.kana}で`, gloss: `at ${place.meaning} [arena]` },
          { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${item.meaning} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ]
      });
    }
  }

  if (hasAdj) {
    const thing = findByTag('edible', priorityWords) || findByTag('object', priorityWords) || findByTag('animate', priorityWords);
    const adj = findByPos(['i_adj'], priorityWords);
    if (thing && adj) {
      templates.push({
        lesson: 8,
        prompt: `Snap the core subject particle linking "${thing.meaning}" to "${adj.meaning}"`,
        pre: [{ word: thing, surface: thing.kanji, kana: thing.kana, role: 'car', gloss: thing.meaning }],
        post: [{ word: adj, surface: adj.kanji, kana: adj.kana, role: 'engine', gloss: adj.meaning }],
        answer: 'が',
        choices: ['が', 'を', 'に', 'で'],
        english: `The ${thing.meaning} is ${adj.meaning}.`,
        explanation: `が connects ${thing.kanji} directly to the self-powered い-adjective engine ${adj.kanji}.`,
        cars: [
          { kind: 'car', jp: `${thing.kanji} が`, kana: `${thing.kana}が`, gloss: `${thing.meaning} [subject]` },
          { kind: 'engine', jp: adj.kanji, kana: adj.kana, gloss: `is ${adj.meaning} [い-adj]` }
        ]
      });
    }
  }

  if (!templates.length) {
    const subj = findByTag('animate', priorityWords) || universe[0];
    const obj = findByTag('object', priorityWords) || universe[1];
    const verb = universe.find(w => w.kana === 'みる') || findByPos(['ichidan', 'godan'], priorityWords);
    templates.push({
      lesson: 1,
      prompt: `Snap the core subject marker for "${subj.meaning}"`,
      pre: [{ word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subj.meaning }],
      post: [
        { word: obj, surface: obj.kanji, kana: obj.kana, role: 'car', gloss: obj.meaning },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
        { word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }
      ],
      answer: 'が',
      choices: ['が', 'を', 'に', 'で'],
      english: `The ${subj.meaning} ${verb.meaning.split('/')[0].replace(/^to /,'')}s the ${obj.meaning}.`,
      explanation: `が identifies ${subj.kanji} (${subj.meaning}) as the logical doer powering the sentence engine.`,
      cars: [
        { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subj.meaning} [subject]` },
        { kind: 'car', jp: `${obj.kanji} を`, kana: `${obj.kana}を`, gloss: `${obj.meaning} [target]` },
        { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
      ]
    });
  }

  const chosen = pick(templates);
  const allTokens = [
    ...chosen.pre,
    { surface: chosen.answer, kana: chosen.answer, role: 'particle', gloss: 'coupled particle' },
    ...chosen.post
  ];

  return {
    kind: 'particle',
    lesson: chosen.lesson,
    prompt: chosen.prompt,
    pre: chosen.pre,
    post: chosen.post,
    answer: chosen.answer,
    choices: shuffle(chosen.choices),
    fullJp: allTokens.map(t => t.surface).join(' '),
    fullKana: allTokens.map(t => t.kana).join(' '),
    english: chosen.english,
    explanation: chosen.explanation,
    tokens: allTokens,
    cars: chosen.cars
  };
}

/**
 * Generates a tactile puzzle for Mode 2: Clause Weaver (Board Builder).
 */
export function buildWeaverPuzzle(pool, allDictionary) {
  const clause = buildClauseFromWords(shuffle(pool).slice(0, 4), pool, allDictionary);
  const targetClause = clause.kind === 'particle'
    ? clause
    : buildParticleOnlyClause(pool, allDictionary);

  const requiredWords = targetClause.tokens.filter(t => t.word).map(t => t.word);
  const wordTileMap = new Map();
  for (const w of requiredWords) wordTileMap.set(w.id, w);

  for (const w of shuffle([...pool, ...allDictionary.slice(0, 30)])) {
    if (wordTileMap.size >= 6) break;
    if (!wordTileMap.has(w.id) && w.pos !== 'adverb') {
      wordTileMap.set(w.id, w);
    }
  }

  const expectedSequence = targetClause.tokens.map(t => t.surface);
  return {
    english: targetClause.english,
    lesson: targetClause.lesson,
    explanation: targetClause.explanation,
    fullJp: targetClause.fullJp,
    fullKana: targetClause.fullKana,
    cars: targetClause.cars,
    tokens: targetClause.tokens,
    expectedSequence,
    wordTiles: shuffle([...wordTileMap.values()]),
    particles: ['が', 'を', 'に', 'で', 'は', 'の']
  };
}

function buildParticleOnlyClause(pool, allDictionary) {
  const universe = [...pool, ...allDictionary.slice(0, 50)];
  const subj = pick(universe.filter(w => w.tags?.includes('animate'))) || universe[0];
  const edible = pick(universe.filter(w => w.tags?.includes('edible')));
  const eat = universe.find(w => w.kana === 'たべる') || universe[3];
  const tokens = [
    { word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subj.meaning },
    { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
    { word: edible, surface: edible.kanji, kana: edible.kana, role: 'car', gloss: edible.meaning },
    { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
    { word: eat, surface: eat.kanji, kana: eat.kana, role: 'engine', gloss: eat.meaning }
  ];
  return {
    kind: 'particle',
    lesson: 4,
    english: `The ${subj.meaning} eats ${edible.meaning}.`,
    explanation: `${subj.kanji} が (doer) + ${edible.kanji} を (direct target) + ${eat.kanji} (engine).`,
    fullJp: tokens.map(t => t.surface).join(' '),
    fullKana: tokens.map(t => t.kana).join(' '),
    tokens,
    cars: [
      { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subj.meaning} [subject]` },
      { kind: 'car', jp: `${edible.kanji} を`, kana: `${edible.kana}を`, gloss: `${edible.meaning} [target]` },
      { kind: 'engine', jp: eat.kanji, kana: eat.kana, gloss: `${eat.meaning} [engine]` }
    ]
  };
}
