import { shuffle } from './kana.js';

const GODAN_A = { 'う':'わ','く':'か','ぐ':'が','す':'さ','つ':'た','ぬ':'な','ぶ':'ば','む':'ま','る':'ら' };
const GODAN_I = { 'う':'い','く':'き','ぐ':'ぎ','す':'し','つ':'ち','ぬ':'に','ぶ':'び','む':'み','る':'り' };

const INTERROGATIVES = new Set(['だれ','どこ','なに','なにか','だれか','どこか']);
const ANIMALS = new Set(['ねこ','いぬ','さかな','とり','うま','うし','ぶた','むし','ペット']);
const ANIMAL_SAFE_DRINKS = new Set(['みず','ぎゅうにゅう','ミルク']);
const ANIMAL_SAFE_FOODS = new Set(['さかな','にく','パン','ごはん']);
const NON_DEST_PLACES = new Set(['そら','せかい','うえ','した','まえ','うしろ','みぎ','ひだり','なか','そと','となり','ちかく','どこ','どこか']);
const READ_ARENAS = new Set(['いえ','カフェ','がっこう','としょかん','へや','こうえん','ホテル','でんしゃ']);
const TIME_ANCHOR_KANA = new Set(['いま','きょう','あさ','よる','まいにち']);

function isHumanSubject(w) {
  return w && w.tags?.includes('animate') && !ANIMALS.has(w.kana) && !INTERROGATIVES.has(w.kana) && w.kana !== 'ひと' && w.kana !== 'あなた';
}

function isAnimalSubject(w) {
  return w && (w.kana === 'ねこ' || w.kana === 'いぬ' || w.kana === 'とり');
}

function isRealDestPlace(w) {
  return w && w.tags?.includes('place') && !NON_DEST_PLACES.has(w.kana) && !INTERROGATIVES.has(w.kana);
}

export function conjugateVerb(word, targetForm, polite = false) {
  const surface = word.kanji || word.kana;
  const kana = word.kana;
  const pos = word.pos;
  const kLast = kana.slice(-1);

  if (pos === 'irregular') {
    if (kana === 'する') {
      const map = {
        plain:    polite ? { jp:'します', kana:'します', stem:'し', helper:'ます', shift:'Irregular · する → し + ます', lesson:9 }
                         : { jp:'する', kana:'する', stem:'する', helper:'', shift:'Plain engine', lesson:1 },
        negative: polite ? { jp:'しません', kana:'しません', stem:'し', helper:'ません', shift:'Irregular · する → し + ません', lesson:10 }
                         : { jp:'しない', kana:'しない', stem:'し', helper:'ない', shift:'Irregular · する → し + ない', lesson:10 },
        past:     polite ? { jp:'しました', kana:'しました', stem:'し', helper:'ました', shift:'Irregular · する → し + ました', lesson:11 }
                         : { jp:'した', kana:'した', stem:'し', helper:'た', shift:'Irregular · する → し + た', lesson:11 },
        te_iru:   polite ? { jp:'しています', kana:'しています', stem:'して', helper:'います', shift:'Irregular · する → して + います', lesson:12 }
                         : { jp:'している', kana:'している', stem:'して', helper:'いる', shift:'Irregular · する → して + いる', lesson:12 },
        tai:      polite ? { jp:'したいです', kana:'したいです', stem:'し', helper:'たいです', shift:'Irregular · する → し + たいです', lesson:16 }
                         : { jp:'したい', kana:'したい', stem:'し', helper:'たい', shift:'Irregular · する → し + たい', lesson:16 }
      };
      return map[targetForm] || map.plain;
    }
    if (kana === 'くる') {
      const map = {
        plain:    polite ? { jp:'来ます', kana:'きます', stem:'来(き)', helper:'ます', shift:'Irregular · 来る → き + ます', lesson:9 }
                         : { jp:'来る', kana:'くる', stem:'来る', helper:'', shift:'Plain engine', lesson:1 },
        negative: polite ? { jp:'来ません', kana:'きません', stem:'来(き)', helper:'ません', shift:'Irregular · 来る → き + ません', lesson:10 }
                         : { jp:'来ない', kana:'こない', stem:'来(こ)', helper:'ない', shift:'Irregular · 来る → こ + ない', lesson:10 },
        past:     polite ? { jp:'来ました', kana:'きました', stem:'来(き)', helper:'ました', shift:'Irregular · 来る → き + ました', lesson:11 }
                         : { jp:'来た', kana:'きた', stem:'来(き)', helper:'た', shift:'Irregular · 来る → き + た', lesson:11 },
        te_iru:   polite ? { jp:'来ています', kana:'きています', stem:'来て', helper:'います', shift:'Irregular · 来る → きて + います', lesson:12 }
                         : { jp:'来ている', kana:'きている', stem:'来て', helper:'いる', shift:'Irregular · 来る → きて + いる', lesson:12 },
        tai:      polite ? { jp:'来たいです', kana:'きたいです', stem:'来(き)', helper:'たいです', shift:'Irregular · 来る → き + たいです', lesson:16 }
                         : { jp:'来たい', kana:'きたい', stem:'来(き)', helper:'たい', shift:'Irregular · 来る → き + たい', lesson:16 }
      };
      return map[targetForm] || map.plain;
    }
  }

  if (pos === 'ichidan') {
    const stem = surface.slice(0, -1);
    const kStem = kana.slice(0, -1);
    if (targetForm === 'plain') {
      return polite
        ? { jp: stem + 'ます', kana: kStem + 'ます', stem, helper: 'ます', shift: 'Ichidan · drop る + ます', lesson: 9 }
        : { jp: surface, kana, stem: surface, helper: '', shift: 'Ichidan plain engine', lesson: 1 };
    }
    if (targetForm === 'negative') {
      return polite
        ? { jp: stem + 'ません', kana: kStem + 'ません', stem, helper: 'ません', shift: 'Ichidan · drop る + ません', lesson: 10 }
        : { jp: stem + 'ない', kana: kStem + 'ない', stem, helper: 'ない', shift: 'Ichidan · drop る + ない', lesson: 10 };
    }
    if (targetForm === 'past') {
      return polite
        ? { jp: stem + 'ました', kana: kStem + 'ました', stem, helper: 'ました', shift: 'Ichidan · drop る + ました', lesson: 11 }
        : { jp: stem + 'た', kana: kStem + 'た', stem, helper: 'た', shift: 'Ichidan · drop る + た', lesson: 11 };
    }
    if (targetForm === 'te_iru') {
      return polite
        ? { jp: stem + 'ています', kana: kStem + 'ています', stem: stem + 'て', helper: 'います', shift: 'Ichidan · drop る + て + います', lesson: 12 }
        : { jp: stem + 'ている', kana: kStem + 'ている', stem: stem + 'て', helper: 'いる', shift: 'Ichidan · drop る + て + いる', lesson: 12 };
    }
    if (targetForm === 'tai') {
      return polite
        ? { jp: stem + 'たいです', kana: kStem + 'たいです', stem, helper: 'たいです', shift: 'Ichidan · drop る + たいです', lesson: 16 }
        : { jp: stem + 'たい', kana: kStem + 'たい', stem, helper: 'たい', shift: 'Ichidan · drop る + たい', lesson: 16 };
    }
  }

  if (pos === 'godan') {
    const base = surface.slice(0, -1);
    const kBase = kana.slice(0, -1);
    const iChar = GODAN_I[kLast] || kLast;

    if (targetForm === 'plain') {
      return polite
        ? { jp: base + iChar + 'ます', kana: kBase + iChar + 'ます', stem: base + iChar, helper: 'ます', shift: `Godan · ${kLast} → ${iChar} (い-stem) + ます`, lesson: 9 }
        : { jp: surface, kana, stem: surface, helper: '', shift: 'Godan plain engine', lesson: 1 };
    }

    if (targetForm === 'negative') {
      if (polite) {
        return { jp: base + iChar + 'ません', kana: kBase + iChar + 'ません', stem: base + iChar, helper: 'ません', shift: `Godan · ${kLast} → ${iChar} (い-stem) + ません`, lesson: 10 };
      }
      if (kana === 'ある') {
        return { jp: 'ない', kana: 'ない', stem: '∅', helper: 'ない', shift: 'Exception · ある negative is simply ない', lesson: 10 };
      }
      const aChar = GODAN_A[kLast] || kLast;
      return { jp: base + aChar + 'ない', kana: kBase + aChar + 'ない', stem: base + aChar, helper: 'ない', shift: `Godan · ${kLast} → ${aChar} (あ-stem) + ない`, lesson: 10 };
    }

    if (targetForm === 'tai') {
      return polite
        ? { jp: base + iChar + 'たいです', kana: kBase + iChar + 'たいです', stem: base + iChar, helper: 'たいです', shift: `Godan · ${kLast} → ${iChar} (い-stem) + たいです`, lesson: 16 }
        : { jp: base + iChar + 'たい', kana: kBase + iChar + 'たい', stem: base + iChar, helper: 'たい', shift: `Godan · ${kLast} → ${iChar} (い-stem) + たい`, lesson: 16 };
    }

    if (targetForm === 'past' || targetForm === 'te_iru') {
      if (targetForm === 'past' && polite) {
        return { jp: base + iChar + 'ました', kana: kBase + iChar + 'ました', stem: base + iChar, helper: 'ました', shift: `Godan · ${kLast} → ${iChar} (い-stem) + ました`, lesson: 11 };
      }
      const isPast = targetForm === 'past';
      let tail = '';
      let rule = '';
      if (word.tags?.includes('iku_exc') || kana === 'いく') {
        tail = isPast ? 'った' : (polite ? 'っています' : 'っている');
        rule = `Exception · 行く → いっ + ${isPast ? 'た' : (polite ? 'て + います' : 'て + いる')}`;
      } else if ('うつる'.includes(kLast)) {
        tail = isPast ? 'った' : (polite ? 'っています' : 'っている');
        rule = `Godan · ${kLast} → っ + ${isPast ? 'た' : (polite ? 'て + います' : 'て + いる')}`;
      } else if ('むぶぬ'.includes(kLast)) {
        tail = isPast ? 'んだ' : (polite ? 'んでいます' : 'んでいる');
        rule = `Godan · ${kLast} → ん + ${isPast ? 'だ' : (polite ? 'で + います' : 'で + いる')}`;
      } else if (kLast === 'く') {
        tail = isPast ? 'いた' : (polite ? 'いています' : 'いている');
        rule = `Godan · く → い + ${isPast ? 'た' : (polite ? 'て + います' : 'て + いる')}`;
      } else if (kLast === 'ぐ') {
        tail = isPast ? 'いだ' : (polite ? 'いでいます' : 'いでいる');
        rule = `Godan · ぐ → い + ${isPast ? 'だ' : (polite ? 'で + います' : 'で + いる')}`;
      } else if (kLast === 'す') {
        tail = isPast ? 'した' : (polite ? 'しています' : 'している');
        rule = `Godan · す → し + ${isPast ? 'た' : (polite ? 'て + います' : 'て + いる')}`;
      }
      const cut = isPast ? -1 : (polite ? -3 : -2);
      const teStem = base + tail.slice(0, cut);
      return {
        jp: base + tail,
        kana: kBase + tail,
        stem: teStem,
        helper: isPast ? tail.slice(-1) : (polite ? 'います' : 'いる'),
        shift: rule,
        lesson: isPast ? 11 : 12
      };
    }
  }
  return null;
}

export function conjugateEnginePolite(word, form = 'plain') {
  if (!word) return null;
  if (['ichidan', 'godan', 'irregular'].includes(word.pos)) {
    return conjugateVerb(word, form, true);
  }
  if (word.pos === 'i_adj' || word.pos === 'na_adj' || word.pos === 'noun') {
    return { jp: `${word.kanji}です`, kana: `${word.kana}です`, shift: 'Polite です' };
  }
  return { jp: word.kanji, kana: word.kana, shift: '' };
}

function pick(list) {
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

function verbEnglish(word, form) {
  const base = word.meaning.split('/')[0].replace(/^to\s+/i, '').trim();
  if (form === 'negative') return `don't ${base}`;
  if (form === 'past') return `did ${base}`;
  if (form === 'te_iru') return `${base}ing right now`;
  if (form === 'tai') return `want to ${base}`;
  return base;
}

function toPoliteTokens(tokens, engineWord, form = 'plain') {
  if (!engineWord) return tokens;
  const pol = conjugateEnginePolite(engineWord, form);
  if (!pol) return tokens;
  return tokens.map((t, idx) => {
    if (idx === tokens.length - 1 && t.role === 'engine') {
      return { ...t, surface: pol.jp, kana: pol.kana };
    }
    return t;
  });
}

function toPoliteCars(cars, engineWord, form = 'plain') {
  if (!engineWord) return cars;
  const pol = conjugateEnginePolite(engineWord, form);
  if (!pol) return cars;
  return cars.map((c, idx) => {
    if (idx === cars.length - 1 && c.kind === 'engine') {
      return { ...c, jp: pol.jp, kana: pol.kana };
    }
    return c;
  });
}

function makeExchange({ aPlainJp, aPlainKana, aPoliteJp, aPoliteKana, aEn, bPlainJp, bPlainKana, bPoliteJp, bPoliteKana, bEn }) {
  return {
    plain:  { aJp: aPlainJp, aKana: aPlainKana, aEn, bJp: bPlainJp, bKana: bPlainKana, bEn },
    polite: { aJp: aPoliteJp, aKana: aPoliteKana, aEn, bJp: bPoliteJp, bKana: bPoliteKana, bEn }
  };
}

export function buildClauseFromWords(priorityWords, pool, allDictionary) {
  const universe = [...priorityWords, ...pool, ...allDictionary.slice(0, 80)];

  const findMatch = (fn) => {
    const pHit = priorityWords.filter(fn);
    if (pHit.length) return pick(pHit);
    const poolHit = pool.filter(fn);
    if (poolHit.length) return pick(poolHit);
    return pick(universe.filter(fn));
  };

  const timeAnchor = findMatch(w => TIME_ANCHOR_KANA.has(w.kana));
  const humanSubj = findMatch(isHumanSubject);
  const animalSubj = findMatch(isAnimalSubject);

  const verbsInPriority = priorityWords.filter(w =>
    (w.pos === 'ichidan' || w.pos === 'godan') && w.kana !== 'ある' && w.kana !== 'いる'
  );
  const useHelperChain = verbsInPriority.length > 0 && Math.random() < 0.34;

  if (useHelperChain) {
    const verb = pick(verbsInPriority);
    const form = pick(['negative', 'past', 'te_iru', 'tai']);
    const conj = conjugateVerb(verb, form, false);
    const conjPol = conjugateVerb(verb, form, true);

    if (conj && conjPol) {
      const formMeta = {
        negative: { prompt: 'Snap the NEGATIVE helper onto the あ-stem', correct: 'ない', choices: ['ない', 'た', 'いる', 'たい'] },
        past:     { prompt: 'Snap the PAST helper onto the shifted stem', correct: conj.helper, choices: ['た', 'だ', 'ない', 'たい'] },
        te_iru:   { prompt: 'Snap the ONGOING STATE engine onto the て-stem', correct: 'いる', choices: ['いる', 'ない', 'た', 'たい'] },
        tai:      { prompt: 'Snap the DESIRE helper onto the い-stem', correct: 'たい', choices: ['たい', 'ない', 'た', 'いる'] }
      }[form];

      const choiceSet = new Set([formMeta.correct]);
      for (const c of formMeta.choices) if (choiceSet.size < 4) choiceSet.add(c);

      const obj = verb.tags?.includes('takes_wo_edible')
        ? findMatch(w => w.tags?.includes('edible'))
        : verb.tags?.includes('takes_wo_drinkable')
          ? findMatch(w => w.tags?.includes('drinkable'))
          : verb.tags?.includes('takes_wo_readable')
            ? findMatch(w => w.tags?.includes('readable'))
            : null;

      const prefixTokens = obj ? [
        { word: obj, surface: obj.kanji, kana: obj.kana, role: 'car', gloss: obj.meaning },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'direct target' }
      ] : [];

      const plainTokens = [
        ...prefixTokens,
        { word: verb, surface: conj.jp, kana: conj.kana, role: 'engine', gloss: verbEnglish(verb, form) }
      ];
      const politeTokens = [
        ...prefixTokens,
        { word: verb, surface: conjPol.jp, kana: conjPol.kana, role: 'engine', gloss: verbEnglish(verb, form) }
      ];
      const plainCars = [
        { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
        ...(obj ? [{ kind: 'car', jp: `${obj.kanji} を`, kana: `${obj.kana}を`, gloss: `${obj.meaning} [target]` }] : []),
        { kind: 'engine', jp: conj.jp, kana: conj.kana, gloss: conj.shift }
      ];
      const politeCars = [
        { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
        ...(obj ? [{ kind: 'car', jp: `${obj.kanji} を`, kana: `${obj.kana}を`, gloss: `${obj.meaning} [target]` }] : []),
        { kind: 'engine', jp: conjPol.jp, kana: conjPol.kana, gloss: conjPol.shift }
      ];

      const fullPlainJp = plainTokens.map(t => t.surface).join(' ');
      const fullPlainKana = plainTokens.map(t => t.kana).join(' ');
      const fullPoliteJp = politeTokens.map(t => t.surface).join(' ');
      const fullPoliteKana = politeTokens.map(t => t.kana).join(' ');
      const eng = obj ? `I ${verbEnglish(verb, form)} (${obj.meaning}).` : `I ${verbEnglish(verb, form)}.`;

      const qPlain = form === 'past' ? 'もう 終わった？' : form === 'tai' ? '今 何 が したい？' : '今 何 を してる の？';
      const qPol = form === 'past' ? 'もう 終わりました か？' : form === 'tai' ? '今 何 が したい です か？' : '今 何 を しています か？';
      const qPlainKana = form === 'past' ? 'もう おわった？' : form === 'tai' ? 'いま なに が したい？' : 'いま なに を してる の？';
      const qPolKana = form === 'past' ? 'もう おわりました か？' : form === 'tai' ? 'いま なに が したい です か？' : 'いま なに を しています か？';
      const qEn = form === 'past' ? 'Already finished?' : form === 'tai' ? 'What do you feel like doing now?' : 'What are you up to right now?';

      return {
        kind: 'helper',
        lesson: conj.lesson,
        verbGroup: verb.pos === 'ichidan' ? 'Ichidan' : verb.pos === 'godan' ? 'Godan' : 'Irregular',
        prompt: formMeta.prompt,
        prefixTokens,
        verb,
        stemDisplay: conj.stem,
        answer: formMeta.correct,
        choices: shuffle([...choiceSet]),
        fullJp: fullPlainJp,
        fullKana: fullPlainKana,
        politeJp: fullPoliteJp,
        politeKana: fullPoliteKana,
        english: eng,
        explanation: `${verb.kanji} (${verb.kana}) → ${conj.jp} / ${conjPol.jp}: ${conj.shift}`,
        tokens: plainTokens,
        politeTokens,
        cars: plainCars,
        politeCars,
        exchange: makeExchange({
          aPlainJp: qPlain, aPlainKana: qPlainKana,
          aPoliteJp: qPol, aPoliteKana: qPolKana, aEn: qEn,
          bPlainJp: `${fullPlainJp} よ。`, bPlainKana: `${fullPlainKana} よ。`,
          bPoliteJp: `${fullPoliteJp} よ。`, bPoliteKana: `${fullPoliteKana} よ。`,
          bEn: eng
        })
      };
    }
  }

  const templates = [];
  const hasDrink = priorityWords.some(w => w.tags?.includes('drinkable') || w.tags?.includes('takes_wo_drinkable'));
  const hasFood  = priorityWords.some(w => w.tags?.includes('edible') || w.tags?.includes('takes_wo_edible'));
  const hasPlace = priorityWords.some(w => isRealDestPlace(w) || w.tags?.includes('takes_ni_place'));
  const hasRead  = priorityWords.some(w => w.tags?.includes('readable') || w.tags?.includes('takes_wo_readable'));
  const hasAdj   = priorityWords.some(w => w.pos === 'i_adj');
  const hasLike  = priorityWords.some(w => w.kana === 'すき') || pool.some(w => w.kana === 'すき');
  const hasAnimal = priorityWords.some(isAnimalSubject);

  if (hasAnimal && animalSubj) {
    const safeFood = findMatch(w => ANIMAL_SAFE_FOODS.has(w.kana));
    const safeDrink = findMatch(w => ANIMAL_SAFE_DRINKS.has(w.kana));
    const eat = universe.find(w => w.kana === 'たべる');
    const drink = universe.find(w => w.kana === 'のむ');

    if (safeFood && eat && Math.random() < 0.55) {
      templates.push({
        lesson: 4,
        engineWord: eat,
        prompt: `Snap the direct-target particle for "${safeFood.meaning}"`,
        pre: [
          { word: animalSubj, surface: animalSubj.kanji, kana: animalSubj.kana, role: 'car', gloss: animalSubj.meaning },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: safeFood, surface: safeFood.kanji, kana: safeFood.kana, role: 'car', gloss: safeFood.meaning }
        ],
        post: [{ word: eat, surface: eat.kanji, kana: eat.kana, role: 'engine', gloss: eat.meaning }],
        answer: 'を',
        choices: ['を', 'が', 'に', 'で'],
        english: `The ${animalSubj.meaning} eats ${safeFood.meaning}.`,
        explanation: `を marks ${safeFood.kanji} as the direct target of ${eat.kanji}.`,
        cars: [
          { kind: 'car', jp: `${animalSubj.kanji} が`, kana: `${animalSubj.kana}が`, gloss: `${animalSubj.meaning} [subject]` },
          { kind: 'car', jp: `${safeFood.kanji} を`, kana: `${safeFood.kana}を`, gloss: `${safeFood.meaning} [target]` },
          { kind: 'engine', jp: eat.kanji, kana: eat.kana, gloss: `${eat.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: `あ、${animalSubj.kanji} だ！何 を してる？`, aPlainKana: `あ、${animalSubj.kana} だ！なに を してる？`,
          aPoliteJp: `あ、${animalSubj.kanji} です！何 を しています か？`, aPoliteKana: `あ、${animalSubj.kana} です！なに を しています か？`,
          aEn: `Oh, a ${animalSubj.meaning}! What's it doing?`,
          bEnd: 'よ。'
        }
      });
    } else if (safeDrink && drink) {
      templates.push({
        lesson: 4,
        engineWord: drink,
        prompt: `Snap the direct-target particle for "${safeDrink.meaning}"`,
        pre: [
          { word: animalSubj, surface: animalSubj.kanji, kana: animalSubj.kana, role: 'car', gloss: animalSubj.meaning },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: safeDrink, surface: safeDrink.kanji, kana: safeDrink.kana, role: 'car', gloss: safeDrink.meaning }
        ],
        post: [{ word: drink, surface: drink.kanji, kana: drink.kana, role: 'engine', gloss: drink.meaning }],
        answer: 'を',
        choices: ['を', 'に', 'で', 'は'],
        english: `The ${animalSubj.meaning} drinks ${safeDrink.meaning}.`,
        explanation: `を links ${safeDrink.kanji} directly to ${drink.kanji}.`,
        cars: [
          { kind: 'car', jp: `${animalSubj.kanji} が`, kana: `${animalSubj.kana}が`, gloss: `${animalSubj.meaning} [subject]` },
          { kind: 'car', jp: `${safeDrink.kanji} を`, kana: `${safeDrink.kana}を`, gloss: `${safeDrink.meaning} [target]` },
          { kind: 'engine', jp: drink.kanji, kana: drink.kana, gloss: `${drink.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: `${animalSubj.kanji} は 元気？`, aPlainKana: `${animalSubj.kana} は げんき？`,
          aPoliteJp: `${animalSubj.kanji} は 元気 です か？`, aPoliteKana: `${animalSubj.kana} は げんき です か？`,
          aEn: `Is the ${animalSubj.meaning} doing well?`,
          bEnd: 'よ。'
        }
      });
    }
  }

  if (hasDrink || hasFood) {
    const isDrink = hasDrink && (!hasFood || Math.random() < 0.5);
    const item = isDrink ? findMatch(w => w.tags?.includes('drinkable')) : findMatch(w => w.tags?.includes('edible'));
    const verb = isDrink
      ? (universe.find(w => w.kana === 'のむ') || findMatch(w => w.tags?.includes('takes_wo_drinkable')))
      : (universe.find(w => w.kana === 'たべる') || findMatch(w => w.tags?.includes('takes_wo_edible')));

    if (item && verb) {
      const useTime = timeAnchor && Math.random() < 0.65;
      const pre = useTime
        ? [
            { word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeAnchor.meaning },
            { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: item.meaning }
          ]
        : [
            ...(humanSubj ? [
              { word: humanSubj, surface: humanSubj.kanji, kana: humanSubj.kana, role: 'car', gloss: humanSubj.meaning },
              { surface: 'は', kana: 'は', role: 'particle', gloss: 'topic flag' }
            ] : []),
            { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: item.meaning }
          ];

      const engSubj = useTime ? 'I' : (humanSubj ? (humanSubj.kana === 'わたし' ? 'I' : `My ${humanSubj.meaning}`) : 'I');
      const vBase = verb.meaning.split('/')[0].replace(/^to /, '');
      const engVerb = engSubj === 'I' ? vBase : `${vBase}s`;
      const eng = useTime ? `${engSubj} ${engVerb} ${item.meaning} (${timeAnchor.meaning}).` : `${engSubj} ${engVerb} ${item.meaning}.`;

      templates.push({
        lesson: 4,
        engineWord: verb,
        prompt: `Snap the direct-target particle for "${item.meaning}"`,
        pre,
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'を',
        choices: ['を', 'が', 'に', 'で'],
        english: eng,
        explanation: `を marks ${item.kanji} (${item.meaning}) as what gets acted on by ${verb.kanji}${useTime ? ', with implied ∅が ("I")' : ''}.`,
        cars: [
          ...(useTime
            ? [{ kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
               { kind: 'car', jp: timeAnchor.kanji, kana: timeAnchor.kana, gloss: `${timeAnchor.meaning} [time]` }]
            : (humanSubj
                ? [{ kind: 'flag', jp: `${humanSubj.kanji} は`, kana: `${humanSubj.kana}は`, gloss: `as for ${humanSubj.meaning} [topic]` },
                   { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied doer' }]
                : [{ kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied doer' }])),
          { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${item.meaning} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: isDrink ? '何 か 飲む？' : '何 を 食べる？',
          aPlainKana: isDrink ? 'なに か のむ？' : 'なに を たべる？',
          aPoliteJp: isDrink ? '何 か 飲みます か？' : '何 を 食べます か？',
          aPoliteKana: isDrink ? 'なに か のみます か？' : 'なに を たべます か？',
          aEn: isDrink ? 'Want something to drink?' : 'What are you having to eat?',
          bEnd: 'よ。'
        }
      });
    }
  }

  if (hasPlace) {
    const place = findMatch(isRealDestPlace);
    const verb = universe.find(w => w.kana === 'いく') || findMatch(w => w.tags?.includes('takes_ni_place'));
    if (place && verb) {
      const useTopic = timeAnchor && Math.random() < 0.6;
      const pre = useTopic
        ? [
            { word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeAnchor.meaning },
            { surface: 'は', kana: 'は', role: 'particle', gloss: 'topic flag' },
            { word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: place.meaning }
          ]
        : [{ word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: place.meaning }];

      const eng = useTopic ? `(${timeAnchor.meaning}) I'm heading to the ${place.meaning}.` : `I'm going to the ${place.meaning}.`;

      templates.push({
        lesson: 5,
        engineWord: verb,
        prompt: `Snap the pinpoint destination particle for "${place.meaning}"`,
        pre,
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'に',
        choices: ['に', 'を', 'で', 'の'],
        english: eng,
        explanation: `に pinpoints ${place.kanji} (${place.meaning}) as the exact destination of ${verb.kanji}.`,
        cars: [
          ...(useTopic ? [{ kind: 'flag', jp: `${timeAnchor.kanji} は`, kana: `${timeAnchor.kana}は`, gloss: `as for ${timeAnchor.meaning} [topic]` }] : []),
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${place.kanji} に`, kana: `${place.kana}に`, gloss: `${place.meaning} [destination]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: '今 から どこ に 行く の？', aPlainKana: 'いま から どこ に いく の？',
          aPoliteJp: '今 から どこ に 行きます か？', aPoliteKana: 'いま から どこ に いきます か？',
          aEn: 'Where are you heading from here?',
          bEnd: 'よ。'
        }
      });
    }
  }

  if (hasRead) {
    const place = findMatch(w => READ_ARENAS.has(w.kana)) || universe.find(w => w.kana === 'いえ');
    const item = findMatch(w => w.tags?.includes('readable'));
    const verb = universe.find(w => w.kana === 'よむ');
    if (place && item && verb) {
      templates.push({
        lesson: 6,
        engineWord: verb,
        prompt: `Snap the action-arena particle ("at the ${place.meaning}")`,
        pre: [{ word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: place.meaning }],
        post: [
          { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: item.meaning },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }
        ],
        answer: 'で',
        choices: ['で', 'に', 'を', 'が'],
        english: `I read a ${item.meaning} at the ${place.meaning}.`,
        explanation: `で marks ${place.kanji} as the stage where reading (${verb.kanji}) takes place.`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${place.kanji} で`, kana: `${place.kana}で`, gloss: `at ${place.meaning} [arena]` },
          { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${item.meaning} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: `${place.kanji} で 何 を する の？`, aPlainKana: `${place.kana} で なに を する の？`,
          aPoliteJp: `${place.kanji} で 何 を します か？`, aPoliteKana: `${place.kana} で なに を します か？`,
          aEn: `What do you do at the ${place.meaning}?`,
          bEnd: 'よ。'
        }
      });
    }
  }

  if (timeAnchor && (hasFood || hasRead)) {
    const place = findMatch(w => READ_ARENAS.has(w.kana)) || universe.find(w => w.kana === 'いえ');
    const restOrRead = universe.find(w => w.kana === 'やすむ') || universe.find(w => w.kana === 'ねる');
    if (place && restOrRead) {
      templates.push({
        lesson: 3,
        engineWord: restOrRead,
        prompt: `Snap the Topic Flag framing "${timeAnchor.meaning}" outside the core train`,
        pre: [{ word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeAnchor.meaning }],
        post: [
          { word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: place.meaning },
          { surface: 'で', kana: 'で', role: 'particle', gloss: 'arena' },
          { word: restOrRead, surface: restOrRead.kanji, kana: restOrRead.kana, role: 'engine', gloss: restOrRead.meaning }
        ],
        answer: 'は',
        choices: ['は', 'を', 'に', 'の'],
        english: `As for ${timeAnchor.meaning}, I'll ${restOrRead.meaning.split('/')[0].replace(/^to /, '')} at ${place.meaning}.`,
        explanation: `は sets ${timeAnchor.kanji} as the conversational topic banner while ∅が performs ${restOrRead.kanji}.`,
        cars: [
          { kind: 'flag', jp: `${timeAnchor.kanji} は`, kana: `${timeAnchor.kana}は`, gloss: `as for ${timeAnchor.meaning} [topic]` },
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${place.kanji} で`, kana: `${place.kana}で`, gloss: `at ${place.meaning} [arena]` },
          { kind: 'engine', jp: restOrRead.kanji, kana: restOrRead.kana, gloss: `${restOrRead.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: `${timeAnchor.kanji} の 予定 は？`, aPlainKana: `${timeAnchor.kana} の よてい は？`,
          aPoliteJp: `${timeAnchor.kanji} の 予定 は 何 です か？`, aPoliteKana: `${timeAnchor.kana} の よてい は なに です か？`,
          aEn: `What are your plans for ${timeAnchor.meaning}?`,
          bEnd: 'よ。'
        }
      });
    }
  }

  if (hasLike || (humanSubj && hasRead)) {
    const book = findMatch(w => w.tags?.includes('readable')) || universe.find(w => w.kana === 'ほん');
    const owner = findMatch(w => isHumanSubject(w) && w.kana !== 'わたし') || universe.find(w => w.kana === 'ともだち');
    const readV = universe.find(w => w.kana === 'よむ');
    const likeAdj = universe.find(w => w.kana === 'すき');

    if (hasLike && book && readV && likeAdj && Math.random() < 0.5) {
      templates.push({
        lesson: 13,
        engineWord: likeAdj,
        prompt: `Snap の to box the action "${readV.meaning}" into a noun carriage`,
        pre: [
          { word: book, surface: book.kanji, kana: book.kana, role: 'car', gloss: book.meaning },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: readV, surface: readV.kanji, kana: readV.kana, role: 'car', gloss: readV.meaning }
        ],
        post: [
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: likeAdj, surface: `${likeAdj.kanji}だ`, kana: `${likeAdj.kana}だ`, role: 'engine', gloss: 'is liked' }
        ],
        answer: 'の',
        choices: ['の', 'を', 'に', 'で'],
        english: `I like reading ${book.meaning}s.`,
        explanation: `の packages 「${book.kanji}を読む」 into a noun box so が can hook it to ${likeAdj.kanji}だ.`,
        cars: [
          { kind: 'car', jp: `${book.kanji} を ${readV.kanji} の が`, kana: `${book.kana}を${readV.kana}のが`, gloss: `reading ${book.meaning}s [boxed]` },
          { kind: 'engine', jp: `${likeAdj.kanji} だ`, kana: `${likeAdj.kana}だ`, gloss: 'is liked [engine]' }
        ],
        exchangeSpec: {
          aPlainJp: '休み の 日 は 何 が 好き？', aPlainKana: 'やすみ の ひ は なに が すき？',
          aPoliteJp: '休み の 日 は 何 が 好き です か？', aPoliteKana: 'やすみ の ひ は なに が すき です か？',
          aEn: 'What do you enjoy on days off?',
          bEnd: 'よ。'
        }
      });
    } else if (owner && book && readV) {
      templates.push({
        lesson: 13,
        engineWord: readV,
        prompt: `Snap the possessive linker ("${owner.meaning}'s ${book.meaning}")`,
        pre: [{ word: owner, surface: owner.kanji, kana: owner.kana, role: 'car', gloss: owner.meaning }],
        post: [
          { word: book, surface: book.kanji, kana: book.kana, role: 'car', gloss: book.meaning },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: readV, surface: readV.kanji, kana: readV.kana, role: 'engine', gloss: readV.meaning }
        ],
        answer: 'の',
        choices: ['の', 'が', 'に', 'で'],
        english: `I read my ${owner.meaning}'s ${book.meaning}.`,
        explanation: `の narrows ${book.kanji} through ${owner.kanji} (${owner.meaning}'s ${book.meaning}).`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${owner.kanji} の ${book.kanji} を`, kana: `${owner.kana}の${book.kana}を`, gloss: `${owner.meaning}'s ${book.meaning}` },
          { kind: 'engine', jp: readV.kanji, kana: readV.kana, gloss: `${readV.meaning} [engine]` }
        ],
        exchangeSpec: {
          aPlainJp: 'その 本、だれ の？', aPlainKana: 'その ほん、だれ の？',
          aPoliteJp: 'その 本 は だれ の です か？', aPoliteKana: 'その ほん は だれ の です か？',
          aEn: 'Whose book is that?',
          bEnd: 'よ。'
        }
      });
    }
  }

  if (hasAdj) {
    const adj = findMatch(w => w.pos === 'i_adj');
    const isFoodAdj = adj?.tags?.includes('food_adj');
    const thing = isFoodAdj
      ? findMatch(w => w.tags?.includes('edible') || w.tags?.includes('drinkable'))
      : findMatch(w => (w.tags?.includes('edible') || w.tags?.includes('object')) && !INTERROGATIVES.has(w.kana));
    const eatV = universe.find(w => w.kana === 'たべる');

    if (isFoodAdj && thing && eatV && Math.random() < 0.45) {
      templates.push({
        lesson: 15,
        engineWord: eatV,
        prompt: `Snap the logical origin marker ("because it's ${adj.meaning}")`,
        pre: [
          { word: thing, surface: thing.kanji, kana: thing.kana, role: 'car', gloss: thing.meaning },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: adj, surface: adj.kanji, kana: adj.kana, role: 'car', gloss: adj.meaning }
        ],
        post: [{ word: eatV, surface: eatV.kanji, kana: eatV.kana, role: 'engine', gloss: eatV.meaning }],
        answer: 'から',
        choices: ['から', 'を', 'に', 'の'],
        english: `Because the ${thing.meaning} is ${adj.meaning}, I'll eat it.`,
        explanation: `から marks the logical starting point ("because ${thing.kanji} is ${adj.kanji}") leading to ${eatV.kanji}.`,
        cars: [
          { kind: 'car', jp: `${thing.kanji} が ${adj.kanji} から`, kana: `${thing.kana}が${adj.kana}から`, gloss: `because ${thing.meaning} is ${adj.meaning}` },
          { kind: 'engine', jp: eatV.kanji, kana: eatV.kana, gloss: `${eatV.meaning} [result]` }
        ],
        exchangeSpec: {
          aPlainJp: `その ${thing.kanji}、どう？`, aPlainKana: `その ${thing.kana}、どう？`,
          aPoliteJp: `その ${thing.kanji} は どう です か？`, aPoliteKana: `その ${thing.kana} は どう です か？`,
          aEn: `How is that ${thing.meaning}?`,
          bEnd: 'よ！'
        }
      });
    } else if (thing && adj) {
      templates.push({
        lesson: 8,
        engineWord: adj,
        prompt: `Snap the core subject marker linking "${thing.meaning}" to "${adj.meaning}"`,
        pre: [{ word: thing, surface: thing.kanji, kana: thing.kana, role: 'car', gloss: thing.meaning }],
        post: [{ word: adj, surface: adj.kanji, kana: adj.kana, role: 'engine', gloss: adj.meaning }],
        answer: 'が',
        choices: ['が', 'を', 'に', 'で'],
        english: `This ${thing.meaning} is ${adj.meaning}.`,
        explanation: `が links ${thing.kanji} straight to the self-powered い-adjective engine ${adj.kanji}.`,
        cars: [
          { kind: 'car', jp: `${thing.kanji} が`, kana: `${thing.kana}が`, gloss: `${thing.meaning} [subject]` },
          { kind: 'engine', jp: adj.kanji, kana: adj.kana, gloss: `is ${adj.meaning} [い-adj]` }
        ],
        exchangeSpec: {
          aPlainJp: `それ、どう？`, aPlainKana: `それ、どう？`,
          aPoliteJp: `それ は どう です か？`, aPoliteKana: `それ は どう です か？`,
          aEn: `How is that?`,
          bEnd: 'ね！'
        }
      });
    }
  }

  if (!templates.length) {
    const item = findMatch(w => w.tags?.includes('object') && !INTERROGATIVES.has(w.kana) && !['これ','それ','あれ'].includes(w.kana)) || universe.find(w => w.kana === 'ほん');
    const seeV = universe.find(w => w.kana === 'みる') || universe[2];
    const subj = humanSubj || universe.find(w => w.kana === 'ともだち') || universe[0];
    templates.push({
      lesson: 1,
      engineWord: seeV,
      prompt: `Snap the core subject marker for "${subj.meaning}"`,
      pre: [{ word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subj.meaning }],
      post: [
        { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: item.meaning },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
        { word: seeV, surface: seeV.kanji, kana: seeV.kana, role: 'engine', gloss: seeV.meaning }
      ],
      answer: 'が',
      choices: ['が', 'を', 'に', 'で'],
      english: `${subj.kana === 'わたし' ? 'I' : `My ${subj.meaning}`} ${subj.kana === 'わたし' ? 'look at' : 'looks at'} the ${item.meaning}.`,
      explanation: `が identifies ${subj.kanji} as the logical doer powering ${seeV.kanji}.`,
      cars: [
        { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subj.meaning} [subject]` },
        { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${item.meaning} [target]` },
        { kind: 'engine', jp: seeV.kanji, kana: seeV.kana, gloss: `${seeV.meaning} [engine]` }
      ],
      exchangeSpec: {
        aPlainJp: '今 何 を 見てる の？', aPlainKana: 'いま なに を みてる の？',
        aPoliteJp: '今 何 を 見ています か？', aPoliteKana: 'いま なに を みています か？',
        aEn: 'What are you looking at right now?',
        bEnd: 'よ。'
      }
    });
  }

  const chosen = pick(templates);
  const plainTokens = [
    ...chosen.pre,
    { surface: chosen.answer, kana: chosen.answer, role: 'particle', gloss: 'coupled particle' },
    ...chosen.post
  ];
  const politeTokens = toPoliteTokens(plainTokens, chosen.engineWord, 'plain');
  const politeCars = toPoliteCars(chosen.cars, chosen.engineWord, 'plain');

  const fullPlainJp = plainTokens.map(t => t.surface).join(' ');
  const fullPlainKana = plainTokens.map(t => t.kana).join(' ');
  const fullPoliteJp = politeTokens.map(t => t.surface).join(' ');
  const fullPoliteKana = politeTokens.map(t => t.kana).join(' ');
  const ex = chosen.exchangeSpec;

  return {
    kind: 'particle',
    lesson: chosen.lesson,
    prompt: chosen.prompt,
    pre: chosen.pre,
    post: chosen.post,
    answer: chosen.answer,
    choices: shuffle(chosen.choices),
    fullJp: fullPlainJp,
    fullKana: fullPlainKana,
    politeJp: fullPoliteJp,
    politeKana: fullPoliteKana,
    english: chosen.english,
    explanation: chosen.explanation,
    tokens: plainTokens,
    politeTokens,
    cars: chosen.cars,
    politeCars,
    exchange: ex ? makeExchange({
      aPlainJp: ex.aPlainJp, aPlainKana: ex.aPlainKana,
      aPoliteJp: ex.aPoliteJp, aPoliteKana: ex.aPoliteKana, aEn: ex.aEn,
      bPlainJp: `${fullPlainJp} ${ex.bEnd || 'よ。'}`, bPlainKana: `${fullPlainKana} ${ex.bEnd || 'よ。'}`,
      bPoliteJp: `${fullPoliteJp} ${ex.bEnd || 'よ。'}`, bPoliteKana: `${fullPoliteKana} ${ex.bEnd || 'よ。'}`,
      bEn: chosen.english
    }) : null
  };
}

function decomposeToCarriages(tokens) {
  const PARTICLES = new Set(['が', 'を', 'に', 'で', 'は', 'の', 'から']);
  const engine = tokens[tokens.length - 1]?.surface || '';
  const body = tokens.slice(0, -1);
  const carriages = [];
  let cur = [];

  for (let i = 0; i < body.length; i++) {
    const tok = body[i];
    cur.push(tok.surface);
    if (PARTICLES.has(tok.surface)) {
      if (tok.surface === 'の' && i + 1 < body.length && !PARTICLES.has(body[i + 1].surface)) {
        continue;
      }
      carriages.push(cur.join('|'));
      cur = [];
    } else {
      const next = body[i + 1];
      if (!next || !PARTICLES.has(next.surface)) {
        carriages.push(cur.join('|'));
        cur = [];
      }
    }
  }
  if (cur.length) carriages.push(cur.join('|'));
  return { carriages, engine };
}

export function validateWeaverBuild(placedItems, puzzle) {
  const built = placedItems.map(p => p.surface);
  const expected = puzzle.expectedSequence;
  if (built.length !== expected.length) {
    return { valid: false, reason: `Needs ${expected.length} pieces (currently ${built.length}).` };
  }

  const targetDecomp = decomposeToCarriages(puzzle.tokens);
  const builtEngine = built[built.length - 1];
  if (builtEngine !== targetDecomp.engine) {
    return { valid: false, reason: `In Japanese, the Engine (${targetDecomp.engine}) always anchors the very end.` };
  }

  const builtTokens = built.map(s => ({ surface: s }));
  const builtDecomp = decomposeToCarriages(builtTokens);
  const normalizeTopic = (car) => car.replace(/\|は$/, '|が');

  const targetSorted = [...targetDecomp.carriages].sort();
  const builtSorted = [...builtDecomp.carriages].sort();

  if (targetSorted.length === builtSorted.length && targetSorted.every((v, i) => v === builtSorted[i])) {
    const exactOrder = built.every((v, i) => v === expected[i]);
    return {
      valid: true,
      nuanceNote: exactOrder ? '' : 'Valid Japanese word order! Pre-engine carriages can reorder freely before the Engine.'
    };
  }

  const targetNorm = targetDecomp.carriages.map(normalizeTopic).sort();
  const builtNorm = builtDecomp.carriages.map(normalizeTopic).sort();
  if (targetNorm.length === builtNorm.length && targetNorm.every((v, i) => v === builtNorm[i])) {
    return {
      valid: true,
      nuanceNote: 'Valid! Swapping は / が shifts emphasis between Topic Flag ("as for X") and core subject.'
    };
  }

  return { valid: false, reason: 'Check which particle couples onto each noun carriage.' };
}

export function buildWeaverPuzzle(pool, allDictionary) {
  let targetClause = null;
  for (let tries = 0; tries < 5; tries++) {
    const cand = buildClauseFromWords(shuffle(pool).slice(0, 4), pool, allDictionary);
    if (cand.kind === 'particle' && cand.tokens.length >= 3 && cand.tokens.length <= 6 && !cand.tokens.some(t => t.surface === 'から')) {
      targetClause = cand;
      break;
    }
  }
  if (!targetClause) {
    targetClause = buildFallbackWeaverClause(pool, allDictionary);
  }

  const requiredWords = targetClause.tokens.filter(t => t.word).map(t => t.word);
  const wordTileMap = new Map();
  for (const w of requiredWords) wordTileMap.set(w.id, w);

  for (const w of shuffle([...pool, ...allDictionary.slice(0, 35)])) {
    if (wordTileMap.size >= 6) break;
    if (!wordTileMap.has(w.id) && w.pos !== 'adverb' && !INTERROGATIVES.has(w.kana)) {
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
    politeJp: targetClause.politeJp,
    politeKana: targetClause.politeKana,
    cars: targetClause.cars,
    politeCars: targetClause.politeCars,
    tokens: targetClause.tokens,
    politeTokens: targetClause.politeTokens,
    expectedSequence,
    wordTiles: shuffle([...wordTileMap.values()]),
    particles: ['が', 'を', 'に', 'で', 'は', 'の']
  };
}

function buildFallbackWeaverClause(pool, allDictionary) {
  const universe = [...pool, ...allDictionary.slice(0, 60)];
  const cafe = universe.find(w => w.kana === 'カフェ') || universe.find(w => w.kana === 'いえ') || universe[21];
  const book = universe.find(w => w.kana === 'ほん') || universe[11];
  const readV = universe.find(w => w.kana === 'よむ') || universe[18];
  const tokens = [
    { word: cafe, surface: cafe.kanji, kana: cafe.kana, role: 'car', gloss: cafe.meaning },
    { surface: 'で', kana: 'で', role: 'particle', gloss: 'arena' },
    { word: book, surface: book.kanji, kana: book.kana, role: 'car', gloss: book.meaning },
    { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
    { word: readV, surface: readV.kanji, kana: readV.kana, role: 'engine', gloss: readV.meaning }
  ];
  const politeTokens = toPoliteTokens(tokens, readV, 'plain');
  const cars = [
    { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
    { kind: 'car', jp: `${cafe.kanji} で`, kana: `${cafe.kana}で`, gloss: `at ${cafe.meaning} [arena]` },
    { kind: 'car', jp: `${book.kanji} を`, kana: `${book.kana}を`, gloss: `${book.meaning} [target]` },
    { kind: 'engine', jp: readV.kanji, kana: readV.kana, gloss: `${readV.meaning} [engine]` }
  ];
  const politeCars = toPoliteCars(cars, readV, 'plain');
  return {
    kind: 'particle',
    lesson: 6,
    english: `I read a ${book.meaning} at the ${cafe.meaning}.`,
    explanation: `${cafe.kanji}で (arena) + ${book.kanji}を (target) + ${readV.kanji} (engine).`,
    fullJp: tokens.map(t => t.surface).join(' '),
    fullKana: tokens.map(t => t.kana).join(' '),
    politeJp: politeTokens.map(t => t.surface).join(' '),
    politeKana: politeTokens.map(t => t.kana).join(' '),
    tokens,
    politeTokens,
    cars,
    politeCars
  };
}
