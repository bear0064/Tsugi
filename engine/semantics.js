// Schema-driven semantic roles, slot gating, and English gloss formatting for Tsugi lexicons.
// Designed to stay valid across freq-500.json, future freq-1000.json packs, and custom user words.

export const SEMANTICS_SCHEMA_VERSION = 2;

export const SEMANTIC_DOMAINS = new Set([
  'tangible',
  'food',
  'drink',
  'media',
  'vehicle',
  'fixture',
  'nature',
  'mass',
  'abstract',
  'language',
  'place',
  'person',
  'animal',
  'time',
  'event',
  'pronoun',
  'number',
  'color',
  'body',
  'predicate',
  'verb',
  'adverb'
]);

export const ARTICLE_MODES = new Set(['a', 'the', 'none', 'proper', 'plural']);

export const ADJ_CLASSES = new Set([
  'quality', 'size', 'age', 'price', 'food', 'temperature', 'weather',
  'length', 'speed', 'distance', 'space', 'weight', 'strength',
  'brightness', 'content', 'difficulty', 'scary', 'emotion',
  'body_state', 'desire', 'place_vibe', 'person_trait', 'utility'
]);

// Composite kanji|kana overrides (NEVER bare kana) so homophones like 花/鼻 or 箸/橋 cannot collide.
export const DEFAULT_SEMANTIC_OVERRIDES = {
  'お金|おかね': { domain: 'mass', article: 'none', gloss: 'money', canBuy: false, canUse: true, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: false },
  '時間|じかん': { domain: 'time', article: 'none', gloss: 'time', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: false },
  '名前|なまえ': { domain: 'abstract', article: 'a', gloss: 'name', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: false },
  '言葉|ことば': { domain: 'abstract', article: 'a', gloss: 'word', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: false },
  '日本語|にほんご': { domain: 'language', article: 'none', gloss: 'Japanese', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: true },
  '英語|えいご': { domain: 'language', article: 'none', gloss: 'English', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: true },
  '日本|にほん': { domain: 'place', article: 'proper', gloss: 'Japan', prep: 'in', canBeDest: true, canBeArena: false, canDescribe: true },
  '花|はな': { domain: 'tangible', article: 'a', gloss: 'flower', canBuy: true, canUse: false, canHold: true, canExistInRoom: true, canBeCopula: true, canDescribe: true },
  '鼻|はな': { domain: 'body', article: 'a', gloss: 'nose', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canDescribe: false },
  '箸|はし': { domain: 'tangible', article: 'plural', gloss: 'chopsticks', canBuy: true, canUse: true, canHold: true, canExistInRoom: true, canBeCopula: true, canDescribe: true },
  '橋|はし': { domain: 'place', article: 'the', gloss: 'bridge', prep: 'at', canBeDest: true, canBeArena: false, canDescribe: true },
  '電車|でんしゃ': { domain: 'vehicle', article: 'a', gloss: 'train', canBuy: false, canUse: false, canHold: false, canExistInRoom: false, canBeCopula: false, canBeArena: false, canDescribe: true }
};

const DEMONSTRATIVE_KANA = new Set(['これ', 'それ', 'あれ', 'どれ']);
const INTERROGATIVE_KANA = new Set(['だれ', 'どこ', 'なに', 'なにか', 'だれか', 'どこか', 'どれ']);
const NON_OBJECT_DOMAINS = new Set(['pronoun', 'number', 'color', 'body', 'abstract', 'language', 'time', 'nature', 'event']);

const MASS_ENGLISH_HINTS = new Set([
  'water', 'coffee', 'tea', 'milk', 'beer', 'juice', 'soup', 'sake', 'alcohol', 'wine',
  'bread', 'rice', 'meat', 'fish', 'ramen', 'curry', 'salad', 'cake', 'ice cream', 'chocolate',
  'pizza', 'cheese', 'butter', 'salt', 'sugar', 'fruit', 'breakfast', 'lunch', 'dinner',
  'money', 'time', 'rain', 'snow', 'wind', 'weather', 'electricity', 'paper', 'music',
  'anime', 'manga', 'news', 'data', 'work', 'study', 'cleaning', 'practice', 'travel',
  'sports', 'soccer', 'tennis', 'preparation', 'experience', 'relief', 'worry', 'attention',
  'fire', 'earth', 'soil', 'sand', 'air', 'ice', 'information', 'homework', 'furniture'
]);

const PLURAL_ENGLISH_HINTS = new Set([
  'glasses', 'clothes', 'shoes', 'chopsticks', 'vegetables', 'earphones', 'scissors', 'pants', 'jeans', 'socks', 'gloves'
]);

export function cleanGloss(meaning = '', pos = '') {
  const base = String(meaning || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
  if (pos === 'ichidan' || pos === 'godan' || pos === 'irregular') {
    return base.replace(/^to\s+/i, '').trim();
  }
  if (pos === 'adverb') return base;
  return base.replace(/^(a|an|the)\s+/i, '').trim();
}

export function inferAdjClass(word, gloss = '') {
  const g = String(gloss || cleanGloss(word?.meaning, word?.pos)).toLowerCase();
  const tags = new Set(Array.isArray(word?.tags) ? word.tags : []);
  if (tags.has('food_adj') || /^(delicious|tasty|sweet|spicy|sour|bitter|salty)$/.test(g)) return 'food';
  if (/^(expensive|cheap|costly)$/.test(g)) return 'price';
  if (/^(big|large|small|little|tiny|huge)$/.test(g)) return 'size';
  if (/^(new|old|ancient|modern)$/.test(g)) return 'age';
  if (/^(hot|cold|cool|chilly|humid)$/.test(g) && /weather/i.test(word?.meaning || '')) return 'weather';
  if (/^(warm|cool|cold|icy|lukewarm)$/.test(g)) return 'temperature';
  if (/^(wide|spacious|narrow|cramped)$/.test(g)) return 'space';
  if (/^(far|near|close)$/.test(g)) return 'distance';
  if (/^(heavy|light)$/.test(g)) return 'weight';
  if (/^(long|short)$/.test(g)) return 'length';
  if (/^(fast|early|slow|late)$/.test(g)) return 'speed';
  if (/^(strong|weak)$/.test(g)) return 'strength';
  if (/^(bright|dark)$/.test(g)) return 'brightness';
  if (/^(interesting|funny|boring|fun|enjoyable)$/.test(g)) return 'content';
  if (/^(difficult|hard|simple|easy)$/.test(g)) return 'difficulty';
  if (/^(scary|afraid|frightening)$/.test(g)) return 'scary';
  if (/^(quiet|lively|bustling|noisy)$/.test(g)) return 'place_vibe';
  if (/^(convenient|inconvenient|useful)$/.test(g)) return 'utility';
  if (/^(happy|glad|sad|angry|lonely|nervous)$/.test(g)) return 'emotion';
  if (/^(sleepy|busy|painful|hurts|tired|okay|all right|free)$/.test(g)) return 'body_state';
  if (/^(wanted|desired|liked|favorite|disliked)$/.test(g)) return 'desire';
  if (/^(kind|helpful|energetic|healthy|skillful|unskillful|smart|gentle)$/.test(g)) return 'person_trait';
  return 'quality';
}

export function inferWordSemantics(word, overrides = DEFAULT_SEMANTIC_OVERRIDES) {
  if (!word || typeof word !== 'object') return null;
  const pos = word.pos || '';
  const kana = word.kana || '';
  const kanji = word.kanji || kana;
  const compositeKey = `${kanji}|${kana}`;
  const tags = new Set(Array.isArray(word.tags) ? word.tags : []);
  const existing = (word.semantics && typeof word.semantics === 'object') ? word.semantics : {};
  const override = overrides?.[compositeKey] || {};
  const fallbackGloss = cleanGloss(word.meaning || kana, pos);

  if (pos === 'i_adj' || pos === 'na_adj') {
    const gloss = override.gloss || existing.gloss || fallbackGloss;
    const rawClass = override.adjClass || existing.adjClass || inferAdjClass(word, gloss);
    return {
      schemaVersion: SEMANTICS_SCHEMA_VERSION,
      domain: 'predicate',
      article: 'none',
      gloss,
      adjClass: ADJ_CLASSES.has(rawClass) ? rawClass : 'quality'
    };
  }

  if (pos !== 'noun') {
    return {
      schemaVersion: SEMANTICS_SCHEMA_VERSION,
      domain: pos === 'adverb' ? 'adverb' : 'verb',
      article: 'none',
      gloss: override.gloss || existing.gloss || fallbackGloss
    };
  }

  const gloss = override.gloss || existing.gloss || fallbackGloss;
  const glossLower = gloss.toLowerCase();

  let domain = override.domain || existing.domain || '';
  if (!domain || !SEMANTIC_DOMAINS.has(domain)) {
    if (tags.has('pronoun') || DEMONSTRATIVE_KANA.has(kana) || INTERROGATIVE_KANA.has(kana)) domain = 'pronoun';
    else if (tags.has('number')) domain = 'number';
    else if (tags.has('color')) domain = 'color';
    else if (tags.has('body')) domain = 'body';
    else if (tags.has('animal')) domain = 'animal';
    else if (tags.has('language') || /language$/i.test(word.meaning || '')) domain = 'language';
    else if (tags.has('proper_noun') || tags.has('place')) domain = 'place';
    else if (tags.has('animate') && !(tags.has('edible') || tags.has('drinkable'))) domain = 'person';
    else if (tags.has('time') && !tags.has('nature')) domain = 'time';
    else if (tags.has('nature') || tags.has('weather')) domain = 'nature';
    else if (tags.has('vehicle')) domain = 'vehicle';
    else if (tags.has('fixture')) domain = 'fixture';
    else if (tags.has('event')) domain = 'event';
    else if (tags.has('abstract')) domain = 'abstract';
    else if (tags.has('media')) domain = 'media';
    else if (tags.has('drinkable')) domain = 'drink';
    else if (tags.has('edible')) domain = 'food';
    else if (tags.has('mass') || MASS_ENGLISH_HINTS.has(glossLower)) domain = 'mass';
    else domain = 'tangible';
  }

  let article = override.article || existing.article || '';
  if (!article || !ARTICLE_MODES.has(article)) {
    const looksProper = tags.has('proper_noun') || (/^[A-Z][a-z]+$/.test(gloss) && domain === 'place');
    if (looksProper) article = 'proper';
    else if (tags.has('plural') || PLURAL_ENGLISH_HINTS.has(glossLower)) article = 'plural';
    else if (domain === 'pronoun' || domain === 'number' || domain === 'color' || domain === 'time' || domain === 'language') article = 'none';
    else if (domain === 'place') article = 'the';
    else if (tags.has('mass') || domain === 'mass' || MASS_ENGLISH_HINTS.has(glossLower)) article = 'none';
    else article = 'a';
  }

  const isDrink = domain === 'drink' || tags.has('drinkable');
  const isFood = domain === 'food' || tags.has('edible');
  const isRead = tags.has('readable');
  const isConcretePhysical = domain === 'tangible' || isFood || isDrink || isRead;

  const sem = {
    schemaVersion: SEMANTICS_SCHEMA_VERSION,
    domain,
    article,
    gloss,
    canBuy: typeof override.canBuy === 'boolean' ? override.canBuy
      : (typeof existing.canBuy === 'boolean' ? existing.canBuy : Boolean(isConcretePhysical && !NON_OBJECT_DOMAINS.has(domain) && domain !== 'place' && domain !== 'vehicle' && domain !== 'fixture' && domain !== 'media')),
    canUse: typeof override.canUse === 'boolean' ? override.canUse
      : (typeof existing.canUse === 'boolean' ? existing.canUse : Boolean(tags.has('usable'))),
    canHold: typeof override.canHold === 'boolean' ? override.canHold
      : (typeof existing.canHold === 'boolean' ? existing.canHold : Boolean(domain === 'tangible' && !tags.has('mass'))),
    canExistInRoom: typeof override.canExistInRoom === 'boolean' ? override.canExistInRoom
      : (typeof existing.canExistInRoom === 'boolean' ? existing.canExistInRoom : Boolean(domain === 'tangible' && !tags.has('mass'))),
    canBeCopula: typeof override.canBeCopula === 'boolean' ? override.canBeCopula
      : (typeof existing.canBeCopula === 'boolean' ? existing.canBeCopula : Boolean(domain === 'tangible' || isFood || isDrink)),
    canBeDest: typeof override.canBeDest === 'boolean' ? override.canBeDest
      : (typeof existing.canBeDest === 'boolean' ? existing.canBeDest : Boolean(domain === 'place' && !INTERROGATIVE_KANA.has(kana))),
    canBeArena: typeof override.canBeArena === 'boolean' ? override.canBeArena
      : (typeof existing.canBeArena === 'boolean' ? existing.canBeArena : Boolean(domain === 'place' && article !== 'proper' && !INTERROGATIVE_KANA.has(kana))),
    canRead: typeof override.canRead === 'boolean' ? override.canRead
      : (typeof existing.canRead === 'boolean' ? existing.canRead : Boolean(isRead)),
    canEat: typeof override.canEat === 'boolean' ? override.canEat
      : (typeof existing.canEat === 'boolean' ? existing.canEat : Boolean(isFood)),
    canDrink: typeof override.canDrink === 'boolean' ? override.canDrink
      : (typeof existing.canDrink === 'boolean' ? existing.canDrink : Boolean(isDrink)),
    canDescribe: typeof override.canDescribe === 'boolean' ? override.canDescribe
      : (typeof existing.canDescribe === 'boolean' ? existing.canDescribe : Boolean(!NON_OBJECT_DOMAINS.has(domain) || domain === 'language'))
  };

  if (existing.pluralGloss || override.pluralGloss) {
    sem.pluralGloss = override.pluralGloss || existing.pluralGloss;
  }
  if (domain === 'place') {
    sem.prep = override.prep || existing.prep || (article === 'proper' ? 'in' : 'at');
    if (override.canReadAt ?? existing.canReadAt) sem.canReadAt = true;
    if (override.canRestAt ?? existing.canRestAt) sem.canRestAt = true;
    if (override.canExistLoc ?? existing.canExistLoc) sem.canExistLoc = true;
    if (override.canShopAt ?? existing.canShopAt) sem.canShopAt = true;
  }
  if (domain === 'person') {
    sem.possessive = typeof override.possessive === 'boolean'
      ? override.possessive
      : (typeof existing.possessive === 'boolean' ? existing.possessive : false);
  }

  // Hard invariants: fail-closed so contradictory metadata cannot slip into Clause Weaver
  if (sem.article === 'proper') {
    sem.canBuy = false;
    sem.canUse = false;
    sem.canHold = false;
    sem.canExistInRoom = false;
    sem.canBeCopula = false;
  }
  if (sem.domain === 'pronoun' || sem.domain === 'number' || sem.domain === 'color' || sem.domain === 'body' || sem.domain === 'abstract' || sem.domain === 'nature' || sem.domain === 'event') {
    sem.canBuy = false;
    sem.canUse = false;
    sem.canHold = false;
    sem.canExistInRoom = false;
    sem.canBeCopula = false;
    sem.canBeDest = false;
    sem.canBeArena = false;
  }
  if (sem.domain === 'time' || sem.domain === 'language') {
    sem.article = 'none';
    sem.canBuy = false;
    sem.canUse = false;
    sem.canHold = false;
    sem.canExistInRoom = false;
    sem.canBeCopula = false;
    sem.canBeDest = false;
    sem.canBeArena = false;
  }
  if (sem.domain === 'vehicle') {
    sem.canExistInRoom = false;
    sem.canHold = false;
    sem.canBeArena = false;
    sem.canBeDest = false;
  }

  return sem;
}

export function normalizeLexiconSemantics(words, overrides = DEFAULT_SEMANTIC_OVERRIDES) {
  if (!Array.isArray(words)) return [];
  return words.map(w => ({
    ...w,
    semantics: inferWordSemantics(w, overrides)
  }));
}

export function isAdjCompatibleWithNoun(adj, noun, { allowDemonstrative = false } = {}) {
  if (!adj || !noun || noun.pos !== 'noun') return false;
  const aSem = inferWordSemantics(adj);
  const nSem = inferWordSemantics(noun);
  if (!aSem || !nSem || INTERROGATIVE_KANA.has(noun.kana)) return false;

  const cls = aSem.adjClass || 'quality';
  const dom = nSem.domain;

  if (DEMONSTRATIVE_KANA.has(noun.kana)) {
    return Boolean(allowDemonstrative && (cls === 'quality' || cls === 'size' || cls === 'price' || cls === 'age'));
  }

  if (cls === 'emotion' || cls === 'body_state' || cls === 'desire') return false;
  if (cls === 'weather') {
    return (dom === 'time' && ['きょう', 'あした', 'きのう', 'あさ', 'よる', 'なつ', 'ふゆ', 'はる', 'あき'].includes(noun.kana))
      || (dom === 'place' && Boolean(nSem.canExistLoc || nSem.article === 'proper'));
  }
  if (!nSem.canDescribe) return false;

  switch (cls) {
    case 'food':
      return Boolean(nSem.canEat || nSem.canDrink);
    case 'temperature':
      return Boolean(dom === 'drink' || (dom === 'food' && nSem.canEat));
    case 'price':
      return Boolean(nSem.canBuy);
    case 'size':
      return dom === 'tangible' || dom === 'fixture' || dom === 'vehicle' || dom === 'animal' || (dom === 'place' && Boolean(nSem.canBeDest));
    case 'age':
      return dom === 'tangible' || dom === 'fixture' || dom === 'vehicle' || (dom === 'place' && Boolean(nSem.canBeDest && nSem.article !== 'proper'));
    case 'space':
      return dom === 'place' && Boolean(nSem.canExistLoc || nSem.canBeArena);
    case 'distance':
      return dom === 'place' && Boolean(nSem.canBeDest && nSem.article !== 'proper');
    case 'weight':
      return Boolean(nSem.canHold && dom === 'tangible');
    case 'length':
      return dom === 'media' || dom === 'vehicle' || (dom === 'tangible' && ['かさ', 'コート', 'てがみ', 'リスト'].includes(noun.kana)) || (dom === 'place' && ['みち', 'かわ', 'はし'].includes(noun.kana));
    case 'speed':
      return dom === 'vehicle';
    case 'strength':
      return dom === 'animal' || dom === 'person';
    case 'brightness':
      return dom === 'place' && Boolean(nSem.canExistLoc);
    case 'content':
      return Boolean(nSem.canRead || dom === 'media' || dom === 'language');
    case 'difficulty':
      return dom === 'language' || Boolean(nSem.canRead);
    case 'scary':
      return dom === 'animal' || dom === 'media';
    case 'place_vibe':
      return dom === 'place' && Boolean(nSem.canBeArena);
    case 'person_trait':
      return dom === 'person' && noun.kana !== 'わたし' && noun.kana !== 'あなた';
    case 'utility':
      return Boolean(nSem.canUse || dom === 'vehicle' || (dom === 'place' && nSem.canShopAt));
    case 'quality':
    default:
      return dom === 'tangible' || dom === 'food' || dom === 'drink' || dom === 'media' || (dom === 'place' && Boolean(nSem.canBeDest));
  }
}

export function formatNounPhraseWithSemantics(word, article = 'indef') {
  const sem = inferWordSemantics(word);
  if (!sem) return '';
  const clean = cleanGloss(sem.gloss || word.meaning || word.kana, word.pos);
  if (!clean) return '';
  if (sem.article === 'proper') return clean;
  if (article === 'none') return clean;
  if (article === 'def') {
    if (sem.article === 'none') return clean;
    return `the ${clean}`;
  }
  if (sem.article === 'none' || sem.article === 'plural') return clean;
  if (sem.article === 'the') return `the ${clean}`;
  const startsVowel = /^[aeiou]/i.test(clean);
  return `${startsVowel ? 'an' : 'a'} ${clean}`;
}

export function formatPluralWithSemantics(word) {
  const sem = inferWordSemantics(word);
  if (!sem) return '';
  if (sem.pluralGloss) return sem.pluralGloss;
  const clean = cleanGloss(sem.gloss || word.meaning || word.kana, word.pos);
  if (!clean) return '';
  if (sem.article === 'none' || sem.article === 'plural') return clean;
  if (/(s|x|z|ch|sh)$/i.test(clean)) return `${clean}es`;
  if (/[^aeiou]y$/i.test(clean)) return `${clean.slice(0, -1)}ies`;
  return `${clean}s`;
}

export function formatSubjectWithSemantics(word) {
  if (!word) return 'I';
  if (word.kana === 'わたし') return 'I';
  const sem = inferWordSemantics(word);
  const clean = cleanGloss(sem?.gloss || word.meaning || word.kana, word.pos);
  if (sem?.domain === 'person' && sem.possessive) return `My ${clean}`;
  return `The ${clean}`;
}

export function formatLocationWithSemantics(word, overridePrep = null) {
  const sem = inferWordSemantics(word);
  if (!sem) return '';
  const prep = overridePrep || sem.prep || (sem.article === 'proper' ? 'in' : 'at');
  if (sem.article === 'proper') return `${prep} ${sem.gloss}`;
  return `${prep} the ${sem.gloss}`;
}

export function formatDestinationWithSemantics(word) {
  const sem = inferWordSemantics(word);
  if (!sem) return '';
  if (sem.article === 'proper') return `to ${sem.gloss}`;
  return `to the ${sem.gloss}`;
}

export function validateLexiconSemantics(words) {
  const issues = [];
  const seenIds = new Set();
  const normalized = normalizeLexiconSemantics(words);

  for (const w of normalized) {
    if (!w.id || seenIds.has(w.id)) issues.push(`Duplicate or missing id: ${w.id}`);
    seenIds.add(w.id);
    if (!w.kana) issues.push(`Missing kana on ${w.id}`);
    const s = w.semantics;
    if (!s || !s.gloss) issues.push(`Missing semantics.gloss on ${w.id} (${w.kana})`);
    if (s && /[/()]/.test(s.gloss)) {
      issues.push(`Dirty semantics.gloss on ${w.id} (${w.kanji}): "${s.gloss}"`);
    }
    if (s && !SEMANTIC_DOMAINS.has(s.domain)) {
      issues.push(`Unknown domain "${s.domain}" on ${w.id}`);
    }
    if (s && !ARTICLE_MODES.has(s.article)) {
      issues.push(`Unknown article "${s.article}" on ${w.id}`);
    }
    if (w.pos === 'noun' && s) {
      if (s.article === 'proper' && (s.canBuy || s.canUse || s.canHold || s.canExistInRoom || s.canBeCopula)) {
        issues.push(`Proper noun violates capability invariant: ${w.id} (${w.kanji})`);
      }
      if ((s.domain === 'time' || s.domain === 'abstract' || s.domain === 'pronoun' || s.domain === 'number') && (s.canBuy || s.canHold || s.canExistInRoom || s.canBeCopula)) {
        issues.push(`Non-object noun (${s.domain}) violates capability invariant: ${w.id} (${w.kanji})`);
      }
      if (s.domain === 'vehicle' && (s.canExistInRoom || s.canBeArena || s.canHold)) {
        issues.push(`Vehicle violates room/arena/hold invariant: ${w.id} (${w.kanji})`);
      }
      if (s.article === 'plural' && !s.gloss.endsWith('s') && s.gloss !== 'clothes') {
        issues.push(`Plural article on non-plural gloss: ${w.id} (${s.gloss})`);
      }
    }
    if ((w.pos === 'i_adj' || w.pos === 'na_adj') && s && !ADJ_CLASSES.has(s.adjClass)) {
      issues.push(`Invalid adjClass "${s.adjClass}" on ${w.id}`);
    }
  }

  return { ok: issues.length === 0, issues, count: normalized.length };
}

/**
 * Merges one or more Dictionary Packs plus user custom words into a single canonical
 * dictionary with homophone-safe `kanji|kana` cross-pack linking:
 *  - Overlapping words (e.g. 猫|ねこ in Freq 1 and JLPT N5) share ONE canonical FSRS record ID
 *    while preserving separate pack-local numbers (`#7` vs `N5 #12`) in `packMemberships`.
 *  - True homophones (花|はな vs 鼻|はな) stay distinct because the key includes both kanji & kana.
 */
export function mergeLexiconPacks(packs = [], customWords = [], overrides = DEFAULT_SEMANTIC_OVERRIDES) {
  const merged = [];
  const seenIds = new Set();
  const byLexemeKey = new Map();
  const duplicateIds = [];
  const packMetaMap = {};
  let linkedOverlaps = 0;
  let maxRank = 0;

  for (const pack of (packs || [])) {
    if (!pack || !Array.isArray(pack.words)) continue;
    const packId = pack.id || 'freq-1';
    const rankOffset = Number.isFinite(pack.rankOffset) ? pack.rankOffset : 0;
    const bandOffset = Number.isFinite(pack.bandOffset) ? pack.bandOffset : 0;
    const prefix = typeof pack.prefix === 'string' ? pack.prefix : '#';
    const packTags = Array.isArray(pack.tags) ? pack.tags : [];
    packMetaMap[packId] = {
      id: packId,
      name: pack.name || packId,
      shortName: pack.shortName || pack.name || packId,
      subtitle: pack.subtitle || '',
      prefix,
      bandOffset,
      total: pack.words.length
    };

    let localSeq = 0;
    for (const rawWord of pack.words) {
      if (!rawWord || !rawWord.id) continue;
      localSeq += 1;
      const localRank = Number.isFinite(rawWord.rank) ? rawWord.rank + rankOffset : localSeq;
      const localBand = Number.isFinite(rawWord.band) ? rawWord.band : (bandOffset + Math.ceil(localSeq / Math.max(1, Math.ceil(pack.words.length / 5))));
      const lexKey = `${rawWord.kanji || rawWord.kana}|${rawWord.kana || ''}`;

      // Exact ID duplicate within or across packs
      if (seenIds.has(rawWord.id)) {
        duplicateIds.push(rawWord.id);
        continue;
      }

      // Cross-pack canonical lexeme link (same kanji|kana in another pack -> share ONE FSRS record)
      const existing = byLexemeKey.get(lexKey);
      if (existing && !existing.packMemberships[packId]) {
        existing.packMemberships[packId] = {
          id: rawWord.id,
          rank: localRank,
          band: localBand,
          prefix
        };
        if (!existing.packs.includes(packId)) existing.packs.push(packId);
        if (Array.isArray(rawWord.tags) && rawWord.tags.length) {
          existing.tags = [...new Set([...(existing.tags || []), ...rawWord.tags])];
        }
        if (packTags.length) {
          existing.packTags = [...new Set([...(existing.packTags || []), ...packTags])];
        }
        linkedOverlaps += 1;
        continue;
      }

      seenIds.add(rawWord.id);
      if (localRank > maxRank) maxRank = localRank;
      const entry = {
        ...rawWord,
        rank: localRank,
        band: localBand,
        pack: rawWord.pack || packId,
        packs: [packId],
        packMemberships: {
          [packId]: {
            id: rawWord.id,
            rank: localRank,
            band: localBand,
            prefix
          }
        },
        packTags: rawWord.packTags || packTags
      };
      byLexemeKey.set(lexKey, entry);
      merged.push(entry);
    }
  }

  let customIdx = 0;
  for (const cw of (customWords || [])) {
    if (!cw || !cw.id || seenIds.has(cw.id)) continue;
    customIdx += 1;
    seenIds.add(cw.id);
    const rank = Number.isFinite(cw.rank) ? cw.rank : maxRank + 1;
    if (rank > maxRank) maxRank = rank;
    merged.push({
      ...cw,
      rank,
      custom: true,
      pack: cw.pack || 'custom',
      packs: ['custom'],
      packMemberships: {
        custom: { id: cw.id, rank: customIdx, band: 0, prefix: 'C#' }
      }
    });
  }

  const normalized = normalizeLexiconSemantics(merged, overrides);
  return {
    words: normalized,
    duplicateIds,
    linkedOverlaps,
    packCount: (packs || []).length,
    packMetaMap
  };
}

export function wordBelongsToPack(word, packId) {
  if (!word) return false;
  if (!packId || packId === 'all') return true;
  if (packId === 'custom') return Boolean(word.custom || word.pack === 'custom');
  if (Array.isArray(word.packs)) return word.packs.includes(packId);
  return word.pack === packId;
}

export function getWordRankInScope(word, scopePackId = 'all') {
  if (!word) return 9999;
  if (scopePackId && scopePackId !== 'all' && word.packMemberships?.[scopePackId]) {
    return word.packMemberships[scopePackId].rank;
  }
  return Number.isFinite(word.rank) ? word.rank : 9999;
}

export function getWordBandInScope(word, scopePackId = 'all') {
  if (!word) return 1;
  if (scopePackId && scopePackId !== 'all' && word.packMemberships?.[scopePackId]) {
    return word.packMemberships[scopePackId].band;
  }
  return Number.isFinite(word.band) ? word.band : 1;
}

export function getWordBadgeInScope(word, scopePackId = 'all') {
  if (!word) return '';
  if (scopePackId && scopePackId !== 'all' && word.packMemberships?.[scopePackId]) {
    const m = word.packMemberships[scopePackId];
    return `${m.prefix ?? '#'}${m.rank}`;
  }
  const primary = word.pack && word.packMemberships?.[word.pack];
  if (primary) return `${primary.prefix ?? '#'}${primary.rank}`;
  return `#${word.rank}`;
}

export function getWordAllPackBadges(word) {
  if (!word) return [];
  const mem = word.packMemberships;
  if (!mem || typeof mem !== 'object') return [`#${word.rank}`];
  return Object.entries(mem).map(([, m]) => `${m.prefix ?? '#'}${m.rank}`);
}

export function getWordsForPackScope(dictionary, activePacks = null, scopePackId = 'all') {
  if (!Array.isArray(dictionary)) return [];
  const enabledSet = Array.isArray(activePacks) && activePacks.length ? new Set(activePacks) : null;
  let list;
  if (scopePackId && scopePackId !== 'all') {
    list = dictionary.filter(w => wordBelongsToPack(w, scopePackId));
  } else if (enabledSet) {
    list = dictionary.filter(w => {
      if (w.custom || w.pack === 'custom') return true;
      if (Array.isArray(w.packs)) return w.packs.some(pid => enabledSet.has(pid));
      return enabledSet.has(w.pack || 'freq-1');
    });
  } else {
    list = [...dictionary];
  }
  return [...list].sort((a, b) => getWordRankInScope(a, scopePackId) - getWordRankInScope(b, scopePackId));
}
