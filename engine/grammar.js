import { shuffle } from './kana.js';
import {
  inferWordSemantics,
  isAdjCompatibleWithNoun,
  formatNounPhraseWithSemantics,
  formatPluralWithSemantics,
  formatSubjectWithSemantics,
  formatLocationWithSemantics,
  formatDestinationWithSemantics,
  cleanGloss
} from './semantics.js';

const GODAN_A = { 'う':'わ','く':'か','ぐ':'が','す':'さ','つ':'た','ぬ':'な','ぶ':'ば','む':'ま','る':'ら' };
const GODAN_I = { 'う':'い','く':'き','ぐ':'ぎ','す':'し','つ':'ち','ぬ':'に','ぶ':'び','む':'み','る':'り' };
const GODAN_E = { 'う':'え','く':'け','ぐ':'げ','す':'せ','つ':'て','ぬ':'ね','ぶ':'べ','む':'め','る':'れ' };

const INTERROGATIVES = new Set(['だれ','どこ','なに','なにか','だれか','どこか','どれ']);
const ANIMAL_SAFE_DRINKS = new Set(['みず','ぎゅうにゅう','ミルク']);
const ANIMAL_SAFE_FOODS = new Set(['さかな','にく','パン','ごはん']);
const TIME_ANCHOR_KANA = new Set(['いま','きょう','あさ','よる','まいにち']);
const ALL_PARTICLES = new Set(['が', 'を', 'に', 'で', 'は', 'の', 'から', 'だ', 'も', 'と']);

function getSem(w) {
  return inferWordSemantics(w);
}

function getGloss(w) {
  return getSem(w)?.gloss || cleanGloss(w?.meaning || w?.kana || '', w?.pos || '');
}

function getVerbBase(w) {
  if (w?.kana === 'でる') return 'go out';
  return getSem(w)?.gloss || cleanGloss(w?.meaning || '', w?.pos || 'godan');
}

function isBuyableObject(w) {
  return Boolean(getSem(w)?.canBuy);
}

function isUsableObject(w) {
  return Boolean(getSem(w)?.canUse);
}

function isHoldableObject(w) {
  return Boolean(getSem(w)?.canHold);
}

function isExistableInRoom(w) {
  return Boolean(getSem(w)?.canExistInRoom);
}

function isCopulaObject(w) {
  return Boolean(getSem(w)?.canBeCopula);
}

function isEdible(w) {
  return Boolean(getSem(w)?.canEat);
}

function isDrinkable(w) {
  return Boolean(getSem(w)?.canDrink);
}

function isReadable(w) {
  return Boolean(getSem(w)?.canRead);
}

function isReadArena(w) {
  return Boolean(getSem(w)?.canReadAt);
}

function isRestArena(w) {
  const s = getSem(w);
  return Boolean(s?.canRestAt);
}

function isRoomExistPlace(w) {
  const s = getSem(w);
  return Boolean(s?.canExistLoc);
}

function isShopPlace(w) {
  const s = getSem(w);
  return Boolean(s?.canShopAt);
}

function isHumanSubject(w) {
  const s = getSem(w);
  if (!w || !s || INTERROGATIVES.has(w.kana)) return false;
  if (w.kana === 'わたし') return true;
  return s.domain === 'person' && w.kana !== 'ひと' && w.kana !== 'あなた';
}

function isPossessiveHuman(w) {
  return isHumanSubject(w) && w.kana !== 'わたし' && Boolean(getSem(w)?.possessive);
}

function isAnimalSubject(w) {
  const s = getSem(w);
  return Boolean(w && s?.domain === 'animal' && ['ねこ', 'いぬ', 'とり'].includes(w.kana));
}

function isRealDestPlace(w) {
  return Boolean(getSem(w)?.canBeDest);
}

function formatEnNounPhrase(w, article = 'indef') {
  return formatNounPhraseWithSemantics(w, article);
}

function formatEnSubject(w) {
  return formatSubjectWithSemantics(w);
}

function formatEnLocation(w, prep = null) {
  return formatLocationWithSemantics(w, prep);
}

function formatEnDest(w) {
  return formatDestinationWithSemantics(w);
}

function formatEnPlural(w) {
  return formatPluralWithSemantics(w);
}

function cleanAdjGloss(w) {
  return getGloss(w);
}

function formatEnTimeAnchor(w) {
  if (!w) return '';
  const map = {
    'あさ': 'In the morning',
    'よる': 'At night',
    'きょう': 'Today',
    'いま': 'Right now',
    'まいにち': 'Every day'
  };
  if (map[w.kana]) return map[w.kana];
  const g = getGloss(w);
  return g ? g.charAt(0).toUpperCase() + g.slice(1) : '';
}

function thirdPersonVerb(vEng) {
  if (!vEng) return '';
  const parts = String(vEng).trim().split(/\s+/);
  const head = parts[0];
  let inflected = head;
  if (head === 'have') inflected = 'has';
  else if (head === 'be') inflected = 'is';
  else if (/(s|x|z|ch|sh|o)$/i.test(head)) inflected = `${head}es`;
  else if (/[^aeiou]y$/i.test(head)) inflected = `${head.slice(0, -1)}ies`;
  else inflected = `${head}s`;
  return [inflected, ...parts.slice(1)].join(' ');
}

export function formatVerbPastEn(vBase) {
  if (!vBase) return '';
  const parts = String(vBase).trim().split(/\s+/);
  const head = parts[0].toLowerCase();
  const irreg = {
    be: 'was', have: 'had', do: 'did',
    eat: 'ate', drink: 'drank', read: 'read', buy: 'bought',
    go: 'went', come: 'came', see: 'saw', make: 'made',
    hold: 'held', take: 'took', write: 'wrote', speak: 'spoke',
    meet: 'met', find: 'found', leave: 'left', sleep: 'slept',
    think: 'thought', know: 'knew', give: 'gave', get: 'got',
    put: 'put', cut: 'cut', run: 'ran', sit: 'sat',
    stand: 'stood', swim: 'swam', sing: 'sang', begin: 'began',
    break: 'broke', bring: 'brought', build: 'built', catch: 'caught',
    choose: 'chose', draw: 'drew', drive: 'drove', fall: 'fell',
    feel: 'felt', fly: 'flew', forget: 'forgot', grow: 'grew',
    hear: 'heard', keep: 'kept', lend: 'lent', lose: 'lost',
    pay: 'paid', ride: 'rode', ring: 'rang', say: 'said',
    sell: 'sold', send: 'sent', shut: 'shut', spend: 'spent',
    teach: 'taught', tell: 'told', understand: 'understood',
    wake: 'woke', wear: 'wore', win: 'won', throw: 'threw',
    become: 'became', lie: 'lay', shine: 'shone',
    stop: 'stopped', drop: 'dropped', shop: 'shopped', plan: 'planned'
  };
  let inflected;
  if (irreg[head]) inflected = irreg[head];
  else if (head.endsWith('e')) inflected = `${head}d`;
  else if (/[^aeiou]y$/i.test(head)) inflected = `${head.slice(0, -1)}ied`;
  else inflected = `${head}ed`;
  return [inflected, ...parts.slice(1)].join(' ');
}

export function formatVerbIngEn(vBase) {
  if (!vBase) return '';
  const parts = String(vBase).trim().split(/\s+/);
  const head = parts[0].toLowerCase();
  const special = {
    be: 'being', see: 'seeing', flee: 'fleeing',
    eat: 'eating', drink: 'drinking', read: 'reading', buy: 'buying',
    go: 'going', hold: 'holding', run: 'running', sit: 'sitting',
    swim: 'swimming', stop: 'stopping', get: 'getting', put: 'putting',
    cut: 'cutting', shop: 'shopping', drop: 'dropping', shut: 'shutting',
    begin: 'beginning', forget: 'forgetting', plan: 'planning', win: 'winning',
    hit: 'hitting', set: 'setting', let: 'letting', chat: 'chatting',
    trip: 'tripping', wrap: 'wrapping', lie: 'lying', die: 'dying', tie: 'tying'
  };
  let inflected;
  if (special[head]) inflected = special[head];
  else if (head.endsWith('ie')) inflected = `${head.slice(0, -2)}ying`;
  else if (head.endsWith('e') && !head.endsWith('ee') && !head.endsWith('ye') && !head.endsWith('oe')) inflected = `${head.slice(0, -1)}ing`;
  else inflected = `${head}ing`;
  return [inflected, ...parts.slice(1)].join(' ');
}

export function parseRubyTokens(taggedStr) {
  if (!taggedStr) return [];
  const parts = String(taggedStr).trim().split(/\s+/).filter(Boolean);
  return parts.map(part => {
    const m = part.match(/^(.+?)\[([^\]]+)\](.*)$/);
    if (m) {
      return { surface: m[1] + m[3], kana: m[2] + m[3] };
    }
    return { surface: part, kana: part };
  });
}

function rubyToPlainKana(taggedStr) {
  return parseRubyTokens(taggedStr).map(t => t.kana).join(' ');
}

function rubyToPlainJp(taggedStr) {
  return parseRubyTokens(taggedStr).map(t => t.surface).join(' ');
}

function pick(list) {
  if (!list || !list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

export function conjugateVerb(word, targetForm, polite = false) {
  const surface = word.kanji || word.kana;
  const kana = word.kana;
  const pos = word.pos;
  const kLast = kana.slice(-1);

  if (pos === 'irregular') {
    if (kana === 'する' || (kana.endsWith('する') && surface.endsWith('する'))) {
      const pre = surface.slice(0, -2);
      const kPre = kana.slice(0, -2);
      const tag = pre ? `Compound する (${pre} + する)` : 'Irregular · する';
      const map = {
        plain: polite ? { jp:`${pre}します`, kana:`${kPre}します`, stem:`${pre}し`, helper:'ます', shift:`${tag} → し + ます`, lesson:9 }
                      : { jp:`${pre}する`, kana:`${kPre}する`, stem:`${pre}する`, helper:'', shift:'Root engine (普通形)', lesson:1 },
        negative: polite ? { jp:`${pre}しません`, kana:`${kPre}しません`, stem:`${pre}し`, helper:'ません', shift:`${tag} → し + ません`, lesson:10 }
                         : { jp:`${pre}しない`, kana:`${kPre}しない`, stem:`${pre}し`, helper:'ない', shift:`${tag} → し + ない`, lesson:10 },
        past: polite ? { jp:`${pre}しました`, kana:`${kPre}しました`, stem:`${pre}し`, helper:'ました', shift:`${tag} → し + ました`, lesson:11 }
                     : { jp:`${pre}した`, kana:`${kPre}した`, stem:`${pre}し`, helper:'た', shift:`${tag} → し + た`, lesson:11 },
        te_iru: polite ? { jp:`${pre}しています`, kana:`${kPre}しています`, stem:`${pre}して`, helper:'います', shift:`${tag} → して + います`, lesson:12 }
                       : { jp:`${pre}している`, kana:`${kPre}している`, stem:`${pre}して`, helper:'いる', shift:`${tag} → して + いる`, lesson:12 },
        tai: polite ? { jp:`${pre}したいです`, kana:`${kPre}したいです`, stem:`${pre}し`, helper:'たいです', shift:`${tag} → し + たいです`, lesson:16 }
                    : { jp:`${pre}したい`, kana:`${kPre}したい`, stem:`${pre}し`, helper:'たい', shift:`${tag} → し + たい`, lesson:16 },
        potential: polite ? { jp:`${pre}できます`, kana:`${kPre}できます`, stem:`${pre}でき`, helper:'ます', shift:`${tag} potential is ${pre}できる`, lesson:19 }
                          : { jp:`${pre}できる`, kana:`${kPre}できる`, stem:`${pre}でき`, helper:'る', shift:`${tag} potential is ${pre}できる`, lesson:19 },
        conditional: polite ? { jp:`${pre}しましたら`, kana:`${kPre}しましたら`, stem:`${pre}しました`, helper:'ら', shift:`${tag} → Past + ら (if / when)`, lesson:25 }
                            : { jp:`${pre}したら`, kana:`${kPre}したら`, stem:`${pre}した`, helper:'ら', shift:`${tag} → Past + ら (if / when)`, lesson:25 },
        te_miru: polite ? { jp:`${pre}してみます`, kana:`${kPre}してみます`, stem:`${pre}して`, helper:'みます', shift:`${tag} → て-form + みます (try doing)`, lesson:26 }
                        : { jp:`${pre}してみる`, kana:`${kPre}してみる`, stem:`${pre}して`, helper:'みる', shift:`${tag} → て-form + みる (try doing)`, lesson:26 }
      };
      return map[targetForm] || map.plain;
    }
    if (kana === 'くる' || (kana.endsWith('くる') && (surface.endsWith('来る') || surface.endsWith('くる')))) {
      const pre = surface.slice(0, -2);
      const kPre = kana.slice(0, -2);
      const kChar = surface.endsWith('来る') ? '来' : 'く';
      const map = {
        plain: polite ? { jp:`${pre}${kChar}ます`, kana:`${kPre}きます`, stem:`${pre}${kChar}(き)`, helper:'ます', shift:'Irregular · 来る → き + ます', lesson:9 }
                      : { jp:`${pre}${kChar}る`, kana:`${kPre}くる`, stem:`${pre}${kChar}る`, helper:'', shift:'Root engine (普通形)', lesson:1 },
        negative: polite ? { jp:`${pre}${kChar}ません`, kana:`${kPre}きません`, stem:`${pre}${kChar}(き)`, helper:'ません', shift:'Irregular · 来る → き + ません', lesson:10 }
                         : { jp:`${pre}${kChar}ない`, kana:`${kPre}こない`, stem:`${pre}${kChar}(こ)`, helper:'ない', shift:'Irregular · 来る → こ + ない', lesson:10 },
        past: polite ? { jp:`${pre}${kChar}ました`, kana:`${kPre}きました`, stem:`${pre}${kChar}(き)`, helper:'ました', shift:'Irregular · 来る → き + ました', lesson:11 }
                     : { jp:`${pre}${kChar}た`, kana:`${kPre}きた`, stem:`${pre}${kChar}(き)`, helper:'た', shift:'Irregular · 来る → き + た', lesson:11 },
        te_iru: polite ? { jp:`${pre}${kChar}ています`, kana:`${kPre}きています`, stem:`${pre}${kChar}て`, helper:'います', shift:'Irregular · 来る → きて + います', lesson:12 }
                       : { jp:`${pre}${kChar}ている`, kana:`${kPre}きている`, stem:`${pre}${kChar}て`, helper:'いる', shift:'Irregular · 来る → きて + いる', lesson:12 },
        tai: polite ? { jp:`${pre}${kChar}たいです`, kana:`${kPre}きたいです`, stem:`${pre}${kChar}(き)`, helper:'たいです', shift:'Irregular · 来る → き + たいです', lesson:16 }
                    : { jp:`${pre}${kChar}たい`, kana:`${kPre}きたい`, stem:`${pre}${kChar}(き)`, helper:'たい', shift:'Irregular · 来る → き + たい', lesson:16 },
        potential: polite ? { jp:`${pre}${kChar}られます`, kana:`${kPre}こられます`, stem:`${pre}${kChar}(こ)`, helper:'られます', shift:'Irregular · 来る → こ + られる', lesson:19 }
                          : { jp:`${pre}${kChar}られる`, kana:`${kPre}こられる`, stem:`${pre}${kChar}(こ)`, helper:'られる', shift:'Irregular · 来る → こ + られる', lesson:19 },
        conditional: polite ? { jp:`${pre}${kChar}ましたら`, kana:`${kPre}きましたら`, stem:`${pre}${kChar}ました`, helper:'ら', shift:'Irregular · 来る → Past + ら (if / when)', lesson:25 }
                            : { jp:`${pre}${kChar}たら`, kana:`${kPre}きたら`, stem:`${pre}${kChar}た`, helper:'ら', shift:'Irregular · 来る → Past + ら (if / when)', lesson:25 },
        te_miru: polite ? { jp:`${pre}${kChar}てみます`, kana:`${kPre}きてみます`, stem:`${pre}${kChar}て`, helper:'みます', shift:'Irregular · 来る → て-form + みます', lesson:26 }
                        : { jp:`${pre}${kChar}てみる`, kana:`${kPre}きてみる`, stem:`${pre}${kChar}て`, helper:'みる', shift:'Irregular · 来る → て-form + みる', lesson:26 }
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
        : { jp: surface, kana, stem: surface, helper: '', shift: 'Ichidan root engine (普通形)', lesson: 1 };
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
    if (targetForm === 'potential') {
      return polite
        ? { jp: stem + 'られます', kana: kStem + 'られます', stem, helper: 'られます', shift: 'Ichidan · drop る + られる (potential)', lesson: 19 }
        : { jp: stem + 'られる', kana: kStem + 'られる', stem, helper: 'られる', shift: 'Ichidan · drop る + られる (potential)', lesson: 19 };
    }
  }

  if (pos === 'godan') {
    const base = surface.slice(0, -1);
    const kBase = kana.slice(0, -1);
    const iChar = GODAN_I[kLast] || kLast;
    const eChar = GODAN_E[kLast] || kLast;

    if (targetForm === 'plain') {
      return polite
        ? { jp: base + iChar + 'ます', kana: kBase + iChar + 'ます', stem: base + iChar, helper: 'ます', shift: `Godan · ${kLast} → ${iChar} (い-stem) + ます`, lesson: 9 }
        : { jp: surface, kana, stem: surface, helper: '', shift: 'Godan root engine (普通形)', lesson: 1 };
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

    if (targetForm === 'potential') {
      return polite
        ? { jp: base + eChar + 'ます', kana: kBase + eChar + 'ます', stem: base + eChar, helper: 'ます', shift: `Godan · ${kLast} → ${eChar} (え-stem) + ます (potential)`, lesson: 19 }
        : { jp: base + eChar + 'る', kana: kBase + eChar + 'る', stem: base + eChar, helper: 'る', shift: `Godan · ${kLast} → ${eChar} (え-stem) + る (potential)`, lesson: 19 };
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

  // Stage 5 derived helpers built deterministically from past / te_iru stems
  if (targetForm === 'conditional') {
    const pastPlain = conjugateVerb(word, 'past', false);
    if (!pastPlain) return null;
    return {
      jp: pastPlain.jp + 'ら',
      kana: pastPlain.kana + 'ら',
      stem: pastPlain.jp,
      helper: 'ら',
      shift: `Conditional · Past (${pastPlain.jp}) + ら ("if / when")`,
      lesson: 25
    };
  }

  if (targetForm === 'te_miru') {
    const tePlain = conjugateVerb(word, 'te_iru', false);
    if (!tePlain) return null;
    const teKana = tePlain.kana.replace(/いる$/, '');
    return polite
      ? {
          jp: tePlain.stem + 'みます',
          kana: teKana + 'みます',
          stem: tePlain.stem,
          helper: 'みます',
          shift: `Trial · て-stem (${tePlain.stem}) + みます ("try doing")`,
          lesson: 26
        }
      : {
          jp: tePlain.stem + 'みる',
          kana: teKana + 'みる',
          stem: tePlain.stem,
          helper: 'みる',
          shift: `Trial · て-stem (${tePlain.stem}) + みる ("try doing")`,
          lesson: 26
        };
  }

  return null;
}

export function conjugateEnginePolite(word, form = 'plain') {
  if (!word) return null;
  if (['ichidan', 'godan', 'irregular'].includes(word.pos)) {
    return conjugateVerb(word, form, true);
  }
  if (word.pos === 'i_adj' || word.pos === 'na_adj' || word.pos === 'noun') {
    return { jp: `${word.kanji}です`, kana: `${word.kana}です`, shift: 'Everyday です (丁寧)' };
  }
  return { jp: word.kanji, kana: word.kana, shift: '' };
}

function verbEnglish(word, form) {
  const base = getVerbBase(word);
  if (form === 'negative') return `don't ${base}`;
  if (form === 'past') return formatVerbPastEn(base);
  if (form === 'te_iru') return `am ${formatVerbIngEn(base)} right now`;
  if (form === 'tai') return `want to ${base}`;
  if (form === 'potential') return `can ${base}`;
  if (form === 'conditional') return `if I ${base}`;
  if (form === 'te_miru') return `try ${formatVerbIngEn(base)}`;
  return base;
}

export function formatHelperClauseEnglish(verb, form, obj = null, anchorEn = '') {
  const base = getVerbBase(verb);
  const np = obj ? formatEnNounPhrase(obj, 'indef') : '';
  const tail = np ? ` ${np}` : '';
  const loc = anchorEn ? ` ${anchorEn}` : '';

  if (form === 'negative') return `I don't ${base}${tail}${loc}.`;
  if (form === 'past') return `I ${formatVerbPastEn(base)}${tail}${loc}.`;
  if (form === 'te_iru') return `I am ${formatVerbIngEn(base)}${tail}${loc} right now.`;
  if (form === 'tai') return `I want to ${base}${tail}${loc}.`;
  if (form === 'potential') return `I can ${base}${tail}${loc}.`;
  if (form === 'conditional') return `If I ${base}${tail}${loc}…`;
  if (form === 'te_miru') return `I'll try ${formatVerbIngEn(base)}${tail}${loc}.`;
  return `I ${base}${tail}${loc}.`;
}

function toPoliteTokens(tokens, engineWord, form = 'plain') {
  const last = tokens[tokens.length - 1];
  if (last && last.surface === 'だ') {
    return tokens.map((t, idx) =>
      idx === tokens.length - 1 ? { ...t, surface: 'です', kana: 'です' } : t
    );
  }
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
  const last = cars[cars.length - 1];
  if (last && / だ$/.test(last.jp)) {
    return cars.map((c, idx) =>
      idx === cars.length - 1
        ? { ...c, jp: c.jp.replace(/ だ$/, ' です'), kana: (c.kana || '').replace(/だ$/, 'です') }
        : c
    );
  }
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

function buildPoliteClauseExplanation(baseExplanation, plainTokens, politeTokens) {
  const base = String(baseExplanation || '').trim();
  const pLast = plainTokens?.[plainTokens.length - 1]?.surface;
  const polLast = politeTokens?.[politeTokens.length - 1]?.surface;
  if (!base || !pLast || !polLast || pLast === polLast) return base;
  if (pLast === 'だ' && polLast === 'です') {
    if (/Nouns need the copula だ \(Everyday です\) to close an identity engine:/i.test(base)) {
      return base
        .replace(/Nouns need the copula だ \(Everyday です\) to close an identity engine:/i, 'Nouns close an identity engine with Everyday です (Casual だ):')
        .replace(/だ([.。])?$/, 'です.');
    }
  }
  if (base.includes(polLast)) return base;
  const trimmed = base.replace(/[.。]+$/, '');
  const endPunct = /[？?。!！]$/.test(polLast) ? '' : '.';
  return `${trimmed} · Everyday (丁寧): ${pLast} → ${polLast}${endPunct}`;
}

function formatBLineGloss(bEn, bEnd) {
  if (!bEn) return '';
  const trimmed = String(bEn).trim();
  if (/^どう/.test(bEnd || '')) {
    const body = trimmed.replace(/^If\s+/i, 'if ').replace(/[.…!？?]+$/, '');
    return `How about ${body}?`;
  }
  if (/^ね/.test(bEnd || '')) {
    const suffix = bEnd.includes('！') ? ', right!' : ', huh.';
    return trimmed.replace(/[.!？?]+$/, '') + suffix;
  }
  if (bEnd === 'よ！' && trimmed.endsWith('.')) {
    return trimmed.slice(0, -1) + '!';
  }
  return trimmed;
}

function buildInteractiveExchange(openersList, plainTokens, politeTokens, bEnd = 'よ。', bEn = '', bEndPolite = null) {
  const op = pick(openersList);
  if (!op) return null;
  const aPlainTokens = parseRubyTokens(op.aPlain);
  const aPoliteTokens = parseRubyTokens(op.aPolite);
  const effPolEnd = bEndPolite !== null ? bEndPolite : bEnd;
  const tailPlainTok = bEnd ? { surface: bEnd, kana: bEnd, role: 'particle' } : null;
  const tailPoliteTok = effPolEnd ? { surface: effPolEnd, kana: effPolEnd, role: 'particle' } : null;
  const bPlainTokens = tailPlainTok ? [...plainTokens, tailPlainTok] : [...plainTokens];
  const bPoliteTokens = tailPoliteTok ? [...politeTokens, tailPoliteTok] : [...politeTokens];
  const nuancedBEn = formatBLineGloss(bEn, bEnd);

  return {
    plain: {
      aTokens: aPlainTokens,
      aJp: rubyToPlainJp(op.aPlain),
      aKana: rubyToPlainKana(op.aPlain),
      aEn: op.aEn,
      bTokens: bPlainTokens,
      bJp: bPlainTokens.map(t => t.surface).join(' '),
      bKana: bPlainTokens.map(t => t.kana).join(' '),
      bEn: nuancedBEn
    },
    polite: {
      aTokens: aPoliteTokens,
      aJp: rubyToPlainJp(op.aPolite),
      aKana: rubyToPlainKana(op.aPolite),
      aEn: op.aEn,
      bTokens: bPoliteTokens,
      bJp: bPoliteTokens.map(t => t.surface).join(' '),
      bKana: bPoliteTokens.map(t => t.kana).join(' '),
      bEn: nuancedBEn
    }
  };
}

export function buildClauseFromWords(priorityWords, pool, allDictionary, opts = {}) {
  const weaverOnly = Boolean(opts?.weaverOnly);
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
  const useHelperChain = !weaverOnly && verbsInPriority.length > 0 && Math.random() < 0.38;

  if (useHelperChain) {
    const verb = pick(verbsInPriority);
    const form = pick(['negative', 'past', 'te_iru', 'tai', 'potential', 'conditional', 'te_miru']);
    const conj = conjugateVerb(verb, form, false);
    const conjPol = conjugateVerb(verb, form, true);

    if (conj && conjPol) {
      const formMeta = {
        negative: { prompt: 'Snap the NEGATIVE helper onto the あ-stem', correct: 'ない', choices: ['ない', 'た', 'いる', 'たい'] },
        past: { prompt: 'Snap the PAST helper onto the shifted stem', correct: conj.helper, choices: ['た', 'だ', 'ない', 'たい'] },
        te_iru: { prompt: 'Snap the ONGOING STATE engine onto the て-stem', correct: 'いる', choices: ['いる', 'ない', 'た', 'たい'] },
        tai: { prompt: 'Snap the DESIRE helper onto the い-stem', correct: 'たい', choices: ['たい', 'ない', 'た', 'いる'] },
        potential: {
          prompt: verb.pos === 'ichidan'
            ? 'Snap the POTENTIAL helper onto the Ichidan stem'
            : 'Snap the POTENTIAL ending onto the Godan え-stem',
          correct: conj.helper,
          choices: verb.pos === 'ichidan' ? ['られる', 'ない', 'た', 'たい'] : ['る', 'ない', 'た', 'たい']
        },
        conditional: {
          prompt: 'Snap the CONDITIONAL ending onto the Past stem ("if / when")',
          correct: 'ら',
          choices: ['ら', 'ない', 'いる', 'たい']
        },
        te_miru: {
          prompt: 'Snap the TRIAL helper onto the て-stem ("try doing")',
          correct: 'みる',
          choices: ['みる', 'いる', 'ない', 'たい']
        }
      }[form];

      const choiceSet = new Set([formMeta.correct]);
      for (const c of formMeta.choices) if (choiceSet.size < 4) choiceSet.add(c);

      const polFormMeta = {
        negative: { prompt: 'Snap the Everyday NEGATIVE helper onto the い-stem', correct: conjPol.helper || 'ません', choices: ['ません', 'ました', 'います', 'ます'] },
        past: { prompt: 'Snap the Everyday PAST helper onto the い-stem', correct: conjPol.helper || 'ました', choices: ['ました', 'ません', 'います', 'ます'] },
        te_iru: { prompt: 'Snap the Everyday ONGOING helper onto the て-stem', correct: conjPol.helper || 'います', choices: ['います', 'ません', 'ました', 'みます'] },
        tai: { prompt: 'Snap the Everyday DESIRE helper onto the い-stem', correct: conjPol.helper || 'たいです', choices: ['たいです', 'ません', 'ました', 'います'] },
        potential: {
          prompt: verb.pos === 'ichidan'
            ? 'Snap the Everyday POTENTIAL helper onto the Ichidan stem'
            : 'Snap the Everyday POTENTIAL ending onto the Godan え-stem',
          correct: conjPol.helper || 'ます',
          choices: verb.pos === 'ichidan' ? ['られます', 'ません', 'ました', 'たいです'] : ['ます', 'ません', 'ました', 'たいです']
        },
        conditional: {
          prompt: 'Snap the CONDITIONAL ending onto the Past stem ("if / when")',
          correct: conjPol.helper || 'ら',
          choices: ['ら', 'ません', 'います', 'たいです']
        },
        te_miru: {
          prompt: 'Snap the Everyday TRIAL helper onto the て-stem ("try doing")',
          correct: conjPol.helper || 'みます',
          choices: ['みます', 'います', 'ません', 'ました']
        }
      }[form];
      const polChoiceSet = new Set([polFormMeta.correct]);
      for (const c of polFormMeta.choices) if (polChoiceSet.size < 4) polChoiceSet.add(c);

      const obj = verb.tags?.includes('takes_wo_edible')
        ? findMatch(isEdible)
        : verb.tags?.includes('takes_wo_drinkable')
        ? findMatch(isDrinkable)
        : verb.tags?.includes('takes_wo_readable')
        ? findMatch(isReadable)
        : null;

      // v0.5.14: Anchor bare intransitive helper clauses with a natural time/place carriage
      let helperAnchorToks = [];
      let helperAnchorCars = [];
      let helperAnchorEn = '';
      let helperAnchorRuby = '';
      if (!obj) {
        const restPlace = ['やすむ', 'ねる', 'おきる'].includes(verb.kana) ? findMatch(isRestArena) : null;
        if (restPlace && Math.random() < 0.5) {
          const rpLoc = formatEnLocation(restPlace);
          helperAnchorToks = [
            { word: restPlace, surface: restPlace.kanji, kana: restPlace.kana, role: 'car', gloss: getGloss(restPlace) },
            { surface: 'で', kana: 'で', role: 'particle', gloss: 'arena' }
          ];
          helperAnchorCars = [{ kind: 'car', jp: `${restPlace.kanji} で`, kana: `${restPlace.kana}で`, gloss: `${rpLoc} [arena]` }];
          helperAnchorEn = rpLoc;
          helperAnchorRuby = `${restPlace.kanji !== restPlace.kana ? `${restPlace.kanji}[${restPlace.kana}]` : restPlace.kanji} で `;
        } else if (timeAnchor && form !== 'te_iru') {
          const tMap = { 'きょう': 'today', 'いま': 'now', 'あさ': 'in the morning', 'よる': 'at night', 'まいにち': 'every day' };
          const tEn = tMap[timeAnchor.kana] || getGloss(timeAnchor);
          helperAnchorToks = [
            { word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: getGloss(timeAnchor) }
          ];
          helperAnchorCars = [{ kind: 'car', jp: timeAnchor.kanji, kana: timeAnchor.kana, gloss: `${getGloss(timeAnchor)} [time]` }];
          helperAnchorEn = tEn;
          helperAnchorRuby = `${timeAnchor.kanji !== timeAnchor.kana ? `${timeAnchor.kanji}[${timeAnchor.kana}]` : timeAnchor.kanji} `;
        }
      }

      const objPart = form === 'potential' ? 'が' : 'を';
      const objGloss = form === 'potential' ? 'doable target' : 'direct target';
      const prefixTokens = obj ? [
        { word: obj, surface: obj.kanji, kana: obj.kana, role: 'car', gloss: obj.meaning },
        { surface: objPart, kana: objPart, role: 'particle', gloss: objGloss }
      ] : helperAnchorToks;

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
        ...(obj ? [{ kind: 'car', jp: `${obj.kanji} ${objPart}`, kana: `${obj.kana}${objPart}`, gloss: `${obj.meaning} [${objGloss}]` }] : helperAnchorCars),
        { kind: 'engine', jp: conj.jp, kana: conj.kana, gloss: conj.shift }
      ];
      const politeCars = [
        { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
        ...(obj ? [{ kind: 'car', jp: `${obj.kanji} ${objPart}`, kana: `${obj.kana}${objPart}`, gloss: `${obj.meaning} [${objGloss}]` }] : helperAnchorCars),
        { kind: 'engine', jp: conjPol.jp, kana: conjPol.kana, gloss: conjPol.shift }
      ];

      const eng = formatHelperClauseEnglish(verb, form, obj, helperAnchorEn);
      const vBaseEn = getVerbBase(verb);
      const vPlainPol = conjugateVerb(verb, 'plain', true);
      const vPastPlain = conjugateVerb(verb, 'past', false);
      const vPastPol = conjugateVerb(verb, 'past', true);
      const vTeMiruPlain = conjugateVerb(verb, 'te_miru', false);
      const vTeMiruPol = conjugateVerb(verb, 'te_miru', true);
      const vTokRuby = verb.kanji !== verb.kana ? `${verb.kanji}[${verb.kana}]` : verb.kanji;
      const vPolRuby = vPlainPol && vPlainPol.jp !== vPlainPol.kana ? `${vPlainPol.jp}[${vPlainPol.kana}]` : (vPlainPol?.jp || verb.kanji);
      const objRuby = obj ? `${obj.kanji !== obj.kana ? `${obj.kanji}[${obj.kana}]` : obj.kanji} を ` : '';
      const objRubyPot = obj ? `${obj.kanji !== obj.kana ? `${obj.kanji}[${obj.kana}]` : obj.kanji} が ` : '';
      const objEnTail = obj ? ` ${formatEnNounPhrase(obj, 'indef')}` : '';
      const anchorEnTail = helperAnchorEn ? ` ${helperAnchorEn}` : '';
      const potPlainRuby = conj.jp !== conj.kana ? `${conj.jp}[${conj.kana}]` : conj.jp;
      const potPolRuby = conjPol.jp !== conjPol.kana ? `${conjPol.jp}[${conjPol.kana}]` : conjPol.jp;

      const helperOpeners = {
        past: [
          {
            aPlain: `もう ${objRuby}${vPastPlain.jp !== vPastPlain.kana ? `${vPastPlain.jp}[${vPastPlain.kana}]` : vPastPlain.jp}？`,
            aPolite: `もう ${objRuby}${vPastPol.jp !== vPastPol.kana ? `${vPastPol.jp}[${vPastPol.kana}]` : vPastPol.jp} か？`,
            aEn: `Did you already ${vBaseEn}${objEnTail}?`
          },
          { aPlain: 'さっき どう した の？', aPolite: 'さっき どう しました か？', aEn: 'What did you do just now?' }
        ],
        tai: [
          { aPlain: '今[いま] 何[なに] が したい？', aPolite: '今[いま] 何[なに] が したい です か？', aEn: 'What do you feel like doing now?' },
          { aPlain: '次[つぎ] は どう したい？', aPolite: '次[つぎ] は どう したい です か？', aEn: 'What do you want to do next?' }
        ],
        potential: [
          {
            aPlain: `${helperAnchorRuby}${objRubyPot}${potPlainRuby}？`,
            aPolite: `${helperAnchorRuby}${objRubyPot}${potPolRuby} か？`,
            aEn: `Can you ${vBaseEn}${objEnTail}${anchorEnTail}?`
          },
          {
            aPlain: `今[いま] ${objRubyPot}${potPlainRuby}？`,
            aPolite: `今[いま] ${objRubyPot}${potPolRuby} か？`,
            aEn: `Can you ${vBaseEn}${objEnTail} right now?`
          }
        ],
        negative: [
          {
            aPlain: `今[いま] ${objRuby}${vTokRuby} の？`,
            aPolite: `今[いま] ${objRuby}${vPolRuby} か？`,
            aEn: `Are you going to ${vBaseEn}${objEnTail} now?`
          },
          {
            aPlain: `今日[きょう] は ${objRuby}${vTokRuby}？`,
            aPolite: `今日[きょう] は ${objRuby}${vPolRuby} か？`,
            aEn: `Will you ${vBaseEn}${objEnTail} today?`
          }
        ],
        te_iru: [
          { aPlain: '今[いま] 何[なに] を してる の？', aPolite: '今[いま] 何[なに] を しています か？', aEn: 'What are you up to right now?' },
          { aPlain: 'ちょっと 忙しい[いそがしい]？', aPolite: '今[いま] 忙しい[いそがしい] です か？', aEn: 'Busy at the moment?' }
        ],
        conditional: [
          { aPlain: 'どう しよう か？', aPolite: 'どう しましょう か？', aEn: 'What should we do?' },
          { aPlain: '何[なに] か いい 考え[かんがえ] ある？', aPolite: '何[なに] か いい 考え[かんがえ] は あります か？', aEn: 'Any good ideas?' }
        ],
        te_miru: [
          {
            aPlain: `ちょっと ${objRuby}${vTeMiruPlain.jp !== vTeMiruPlain.kana ? `${vTeMiruPlain.jp}[${vTeMiruPlain.kana}]` : vTeMiruPlain.jp}？`,
            aPolite: `少し[すこし] ${objRuby}${vTeMiruPol.jp !== vTeMiruPol.kana ? `${vTeMiruPol.jp}[${vTeMiruPol.kana}]` : vTeMiruPol.jp} か？`,
            aEn: `Want to try ${formatVerbIngEn(vBaseEn)}${objEnTail}?`
          },
          { aPlain: 'ちょっと 気[き] に なる ね！', aPolite: '少し[すこし] 気[き] に なります ね！', aEn: 'Sounds intriguing!' }
        ]
      }[form];

      const bEnd = form === 'conditional' ? 'どう？' : 'よ。';
      const bEndPolite = form === 'conditional' ? 'どうですか？' : 'よ。';

      return {
        kind: 'helper',
        lesson: conj.lesson,
        verbGroup: verb.pos === 'ichidan' ? 'Ichidan' : verb.pos === 'godan' ? 'Godan' : 'Irregular',
        prompt: formMeta.prompt,
        politePrompt: polFormMeta.prompt,
        prefixTokens,
        verb,
        stemDisplay: conj.stem,
        stemKana: conj.kana ? conj.kana.slice(0, Math.max(1, conj.kana.length - (conj.helper ? conj.helper.length : 0))) : verb.kana,
        politeStemDisplay: conjPol.stem,
        politeStemKana: conjPol.kana ? conjPol.kana.slice(0, Math.max(1, conjPol.kana.length - (conjPol.helper ? conjPol.helper.length : 0))) : verb.kana,
        answer: formMeta.correct,
        politeAnswer: polFormMeta.correct,
        choices: shuffle([...choiceSet]),
        politeChoices: shuffle([...polChoiceSet]),
        fullJp: plainTokens.map(t => t.surface).join(' '),
        fullKana: plainTokens.map(t => t.kana).join(' '),
        politeJp: politeTokens.map(t => t.surface).join(' '),
        politeKana: politeTokens.map(t => t.kana).join(' '),
        english: eng,
        explanation: `${verb.kanji} (${verb.kana}) → ${conj.jp}: ${conj.shift}`,
        politeExplanation: `${verb.kanji} (${verb.kana}) → ${conjPol.jp}: ${conjPol.shift}`,
        tokens: plainTokens,
        politeTokens,
        cars: plainCars,
        politeCars,
        exchange: buildInteractiveExchange(helperOpeners, plainTokens, politeTokens, bEnd, eng, bEndPolite)
      };
    }
  }

  const templates = [];
  const hasDrink = priorityWords.some(w => isDrinkable(w) || w.tags?.includes('takes_wo_drinkable'));
  const hasFood = priorityWords.some(w => isEdible(w) || w.tags?.includes('takes_wo_edible'));
  const hasPlace = priorityWords.some(w => isRealDestPlace(w) || w.tags?.includes('takes_ni_place'));
  const hasRead = priorityWords.some(w => isReadable(w) || w.tags?.includes('takes_wo_readable'));
  const hasAdj = priorityWords.some(w => w.pos === 'i_adj');
  const hasLike = priorityWords.some(w => w.kana === 'すき') || pool.some(w => w.kana === 'すき');
  const hasAnimal = priorityWords.some(isAnimalSubject);

  if (hasAnimal && animalSubj) {
    const safeFood = findMatch(w => ANIMAL_SAFE_FOODS.has(w.kana) && isEdible(w));
    const safeDrink = findMatch(w => ANIMAL_SAFE_DRINKS.has(w.kana) && isDrinkable(w));
    const eat = universe.find(w => w.kana === 'たべる');
    const drink = universe.find(w => w.kana === 'のむ');
    const animGloss = getGloss(animalSubj);

    if (safeFood && eat && Math.random() < 0.55) {
      const foodGloss = getGloss(safeFood);
      templates.push({
        lesson: 4,
        engineWord: eat,
        prompt: `Snap the direct-target particle for "${foodGloss}"`,
        pre: [
          { word: animalSubj, surface: animalSubj.kanji, kana: animalSubj.kana, role: 'car', gloss: animGloss },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: safeFood, surface: safeFood.kanji, kana: safeFood.kana, role: 'car', gloss: foodGloss }
        ],
        post: [{ word: eat, surface: eat.kanji, kana: eat.kana, role: 'engine', gloss: eat.meaning }],
        answer: 'を',
        choices: ['を', 'が', 'に', 'で'],
        english: `The ${animGloss} eats ${formatEnNounPhrase(safeFood, 'indef')}.`,
        explanation: `を marks ${safeFood.kanji} as the direct target of ${eat.kanji}.`,
        cars: [
          { kind: 'car', jp: `${animalSubj.kanji} が`, kana: `${animalSubj.kana}が`, gloss: `${animGloss} [subject]` },
          { kind: 'car', jp: `${safeFood.kanji} を`, kana: `${safeFood.kana}を`, gloss: `${foodGloss} [target]` },
          { kind: 'engine', jp: eat.kanji, kana: eat.kana, gloss: `${eat.meaning} [engine]` }
        ],
        openers: [
          { aPlain: `あ、${animalSubj.kanji}[${animalSubj.kana}] だ！何[なに] を してる？`, aPolite: `あ、${animalSubj.kanji}[${animalSubj.kana}] です！何[なに] を しています か？`, aEn: `Oh, ${formatEnNounPhrase(animalSubj, 'indef')}! What's it doing?` },
          { aPlain: `見て[みて]！${animalSubj.kanji}[${animalSubj.kana}] が いる よ。`, aPolite: `見て[みて] ください！${animalSubj.kanji}[${animalSubj.kana}] が います よ。`, aEn: `Look! There's ${formatEnNounPhrase(animalSubj, 'indef')}.` },
          { aPlain: `${animalSubj.kanji}[${animalSubj.kana}] は おなか が すいた？`, aPolite: `${animalSubj.kanji}[${animalSubj.kana}] は おなか が すきました か？`, aEn: `Is the ${animGloss} hungry?` }
        ],
        bEnd: 'よ。'
      });
    } else if (safeDrink && drink) {
      const drinkGloss = getGloss(safeDrink);
      templates.push({
        lesson: 4,
        engineWord: drink,
        prompt: `Snap the direct-target particle for "${drinkGloss}"`,
        pre: [
          { word: animalSubj, surface: animalSubj.kanji, kana: animalSubj.kana, role: 'car', gloss: animGloss },
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: safeDrink, surface: safeDrink.kanji, kana: safeDrink.kana, role: 'car', gloss: drinkGloss }
        ],
        post: [{ word: drink, surface: drink.kanji, kana: drink.kana, role: 'engine', gloss: drink.meaning }],
        answer: 'を',
        choices: ['を', 'に', 'で', 'は'],
        english: `The ${animGloss} drinks ${formatEnNounPhrase(safeDrink, 'indef')}.`,
        explanation: `を links ${safeDrink.kanji} directly to ${drink.kanji}.`,
        cars: [
          { kind: 'car', jp: `${animalSubj.kanji} が`, kana: `${animalSubj.kana}が`, gloss: `${animGloss} [subject]` },
          { kind: 'car', jp: `${safeDrink.kanji} を`, kana: `${safeDrink.kana}を`, gloss: `${drinkGloss} [target]` },
          { kind: 'engine', jp: drink.kanji, kana: drink.kana, gloss: `${drink.meaning} [engine]` }
        ],
        openers: [
          { aPlain: `${animalSubj.kanji}[${animalSubj.kana}] は 元気[げんき]？`, aPolite: `${animalSubj.kanji}[${animalSubj.kana}] は 元気[げんき] です か？`, aEn: `Is the ${animGloss} doing well?` },
          { aPlain: `${animalSubj.kanji}[${animalSubj.kana}]、今[いま] どこ に いる？`, aPolite: `${animalSubj.kanji}[${animalSubj.kana}] は 今[いま] どこ に います か？`, aEn: `Where is the ${animGloss} right now?` },
          { aPlain: `ほら、${animalSubj.kanji}[${animalSubj.kana}] を 見て[みて]！`, aPolite: `ほら、${animalSubj.kanji}[${animalSubj.kana}] を 見て[みて] ください！`, aEn: `Hey, look at the ${animGloss}!` }
        ],
        bEnd: 'よ。'
      });
    }
  }

  if (hasDrink || hasFood) {
    const isDrink = hasDrink && (!hasFood || Math.random() < 0.5);
    const item = isDrink ? findMatch(isDrinkable) : findMatch(isEdible);
    const verb = isDrink
      ? (universe.find(w => w.kana === 'のむ') || findMatch(w => w.tags?.includes('takes_wo_drinkable')))
      : (universe.find(w => w.kana === 'たべる') || findMatch(w => w.tags?.includes('takes_wo_edible')));

    if (item && verb) {
      const useTime = timeAnchor && Math.random() < 0.65;
      const itemGloss = getGloss(item);
      const timeGloss = timeAnchor ? getGloss(timeAnchor) : '';
      const subjGloss = humanSubj ? getGloss(humanSubj) : '';
      const pre = useTime
        ? [
            { word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeGloss },
            { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: itemGloss }
          ]
        : [
            ...(humanSubj ? [
              { word: humanSubj, surface: humanSubj.kanji, kana: humanSubj.kana, role: 'car', gloss: subjGloss },
              { surface: 'は', kana: 'は', role: 'particle', gloss: 'topic flag' }
            ] : []),
            { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: itemGloss }
          ];

      const engSubj = useTime ? 'I' : formatEnSubject(humanSubj);
      const vBase = getVerbBase(verb);
      const engVerb = engSubj === 'I' ? vBase : thirdPersonVerb(vBase);
      const eng = useTime
        ? `${formatEnTimeAnchor(timeAnchor)}, ${engSubj} ${engVerb} ${formatEnNounPhrase(item, 'indef')}.`
        : `${engSubj} ${engVerb} ${formatEnNounPhrase(item, 'indef')}.`;

      templates.push({
        lesson: 4,
        engineWord: verb,
        prompt: `Snap the direct-target particle for "${itemGloss}"`,
        pre,
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'を',
        choices: ['を', 'が', 'に', 'で'],
        english: eng,
        explanation: `を marks ${item.kanji} (${itemGloss}) as what gets acted on by ${verb.kanji}${useTime ? ', with implied ∅が ("I")' : ''}.`,
        cars: [
          ...(useTime
            ? [{ kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
               { kind: 'car', jp: timeAnchor.kanji, kana: timeAnchor.kana, gloss: `${timeGloss} [time]` }]
            : (humanSubj
                ? [{ kind: 'flag', jp: `${humanSubj.kanji} は`, kana: `${humanSubj.kana}は`, gloss: `as for ${subjGloss} [topic]` },
                   { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied doer' }]
                : [{ kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied doer' }])),
          { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${itemGloss} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ],
        openers: (!useTime && humanSubj && humanSubj.kana !== 'わたし') ? (isDrink ? [
          { aPlain: `${humanSubj.kanji}[${humanSubj.kana}] は 何[なに] を 飲む[のむ] の？`, aPolite: `${humanSubj.kanji}[${humanSubj.kana}] は 何[なに] を 飲みます[のみます] か？`, aEn: `What does ${engSubj.toLowerCase()} drink?` }
        ] : [
          { aPlain: `${humanSubj.kanji}[${humanSubj.kana}] は 何[なに] を 食べる[たべる] の？`, aPolite: `${humanSubj.kanji}[${humanSubj.kana}] は 何[なに] を 食べます[たべます] か？`, aEn: `What does ${engSubj.toLowerCase()} eat?` }
        ]) : (isDrink ? [
          { aPlain: '何[なに] か 飲む[のむ]？', aPolite: '何[なに] か 飲みます[のみます] か？', aEn: 'Want something to drink?' },
          { aPlain: 'ちょっと 休憩[きゅうけい] する？', aPolite: '少し[すこし] 休みます[やすみます] か？', aEn: 'Want to take a quick break?' },
          { aPlain: 'のど が かわいた ね。', aPolite: 'のど が かわきました ね。', aEn: 'Thirsty, huh?' }
        ] : [
          { aPlain: '何[なに] を 食べる[たべる]？', aPolite: '何[なに] を 食べます[たべます] か？', aEn: 'What are you having to eat?' },
          { aPlain: 'おなか すいた ね！', aPolite: 'おなか が すきました ね！', aEn: 'Getting hungry, huh!' },
          { aPlain: 'もう ご飯[ごはん] は 決めた[きめた]？', aPolite: 'もう 食事[しょくじ] は 決めました[きめました] か？', aEn: 'Decided on food yet?' }
        ]),
        bEnd: 'よ。'
      });
    }
  }

  if (hasPlace) {
    const place = findMatch(isRealDestPlace);
    const verb = universe.find(w => w.kana === 'いく') || findMatch(w => w.tags?.includes('takes_ni_place'));
    if (place && verb) {
      const placeGloss = getGloss(place);
      const timeGloss = timeAnchor ? getGloss(timeAnchor) : '';
      const useTopic = timeAnchor && Math.random() < 0.6;
      const pre = useTopic
        ? [
            { word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeGloss },
            { surface: 'は', kana: 'は', role: 'particle', gloss: 'topic flag' },
            { word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: placeGloss }
          ]
        : [{ word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: placeGloss }];

      const eng = useTopic
        ? `(${timeGloss}) I'll go ${formatEnDest(place)}.`
        : `I'll go ${formatEnDest(place)}.`;

      templates.push({
        lesson: 5,
        engineWord: verb,
        prompt: `Snap the pinpoint destination particle for "${placeGloss}"`,
        pre,
        post: [{ word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }],
        answer: 'に',
        choices: ['に', 'を', 'で', 'の'],
        english: eng,
        explanation: `に pinpoints ${place.kanji} (${placeGloss}) as the exact destination of ${verb.kanji}.`,
        cars: [
          ...(useTopic ? [{ kind: 'flag', jp: `${timeAnchor.kanji} は`, kana: `${timeAnchor.kana}は`, gloss: `as for ${timeGloss} [topic]` }] : []),
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${place.kanji} に`, kana: `${place.kana}に`, gloss: `${placeGloss} [destination]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ],
        openers: [
          { aPlain: '今[いま] から どこ に 行く[いく] の？', aPolite: '今[いま] から どこ に 行きます[いきます] か？', aEn: 'Where are you heading from here?' },
          { aPlain: 'もう 出かける[でかける] の？', aPolite: 'もう 出かけます[でかけます] か？', aEn: 'Heading out already?' },
          { aPlain: 'この 後[あと]、どこ へ？', aPolite: 'この 後[あと] は どちら へ？', aEn: 'Where to after this?' }
        ],
        bEnd: 'よ。'
      });
    }
  }

  if (hasRead) {
    const place = findMatch(isReadArena) || universe.find(w => w.kana === 'いえ');
    const item = findMatch(isReadable);
    const verb = universe.find(w => w.kana === 'よむ');
    if (place && item && verb) {
      const placeGloss = getGloss(place);
      const itemGloss = getGloss(item);
      const locPhrase = formatEnLocation(place);
      templates.push({
        lesson: 6,
        engineWord: verb,
        prompt: `Snap the action-arena particle ("${locPhrase}")`,
        pre: [{ word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: placeGloss }],
        post: [
          { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: itemGloss },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: verb, surface: verb.kanji, kana: verb.kana, role: 'engine', gloss: verb.meaning }
        ],
        answer: 'で',
        choices: ['で', 'に', 'を', 'が'],
        english: `I read ${formatEnNounPhrase(item, 'indef')} ${locPhrase}.`,
        explanation: `で marks ${place.kanji} as the stage where reading (${verb.kanji}) takes place.`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${place.kanji} で`, kana: `${place.kana}で`, gloss: `${locPhrase} [arena]` },
          { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${itemGloss} [target]` },
          { kind: 'engine', jp: verb.kanji, kana: verb.kana, gloss: `${verb.meaning} [engine]` }
        ],
        openers: [
          { aPlain: `${place.kanji}[${place.kana}] で 何[なに] を する の？`, aPolite: `${place.kanji}[${place.kana}] で 何[なに] を します か？`, aEn: `What do you do ${locPhrase}?` },
          { aPlain: '静か[しずか] な 場所[ばしょ] が いい ね。', aPolite: '静か[しずか] な 場所[ばしょ] が いい です ね。', aEn: 'A quiet spot sounds nice.' },
          { aPlain: 'いつ も どこ で 読む[よむ] の？', aPolite: 'いつ も どこ で 読みます[よみます] か？', aEn: 'Where do you usually read?' }
        ],
        bEnd: 'よ。'
      });
    }
  }

  if (timeAnchor && (hasFood || hasRead)) {
    const place = findMatch(isRestArena) || universe.find(w => w.kana === 'いえ');
    const restOrRead = universe.find(w => w.kana === 'やすむ') || universe.find(w => w.kana === 'ねる');
    if (place && restOrRead) {
      const timeGloss = getGloss(timeAnchor);
      const placeGloss = getGloss(place);
      const locPhrase = formatEnLocation(place);
      templates.push({
        lesson: 3,
        engineWord: restOrRead,
        prompt: `Snap the Topic Flag framing "${timeGloss}" outside the core train`,
        pre: [{ word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeGloss }],
        post: [
          { word: place, surface: place.kanji, kana: place.kana, role: 'car', gloss: placeGloss },
          { surface: 'で', kana: 'で', role: 'particle', gloss: 'arena' },
          { word: restOrRead, surface: restOrRead.kanji, kana: restOrRead.kana, role: 'engine', gloss: restOrRead.meaning }
        ],
        answer: 'は',
        choices: ['は', 'を', 'に', 'の'],
        english: `As for ${timeGloss}, I'll ${getVerbBase(restOrRead)} ${locPhrase}.`,
        explanation: `は sets ${timeAnchor.kanji} as the conversational topic banner while ∅が performs ${restOrRead.kanji}.`,
        cars: [
          { kind: 'flag', jp: `${timeAnchor.kanji} は`, kana: `${timeAnchor.kana}は`, gloss: `as for ${timeGloss} [topic]` },
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${place.kanji} で`, kana: `${place.kana}で`, gloss: `${locPhrase} [arena]` },
          { kind: 'engine', jp: restOrRead.kanji, kana: restOrRead.kana, gloss: `${restOrRead.meaning} [engine]` }
        ],
        openers: [
          { aPlain: `${timeAnchor.kanji}[${timeAnchor.kana}] の 予定[よてい] は？`, aPolite: `${timeAnchor.kanji}[${timeAnchor.kana}] の 予定[よてい] は 何[なに] です か？`, aEn: `What are your plans for ${timeGloss}?` },
          { aPlain: `${timeAnchor.kanji}[${timeAnchor.kana}] は どこ か 行く[いく]？`, aPolite: `${timeAnchor.kanji}[${timeAnchor.kana}] は どこ か 行きます[いきます] か？`, aEn: `Going anywhere ${timeGloss}?` },
          { aPlain: 'ちょっと 疲れた[つかれた] ね。', aPolite: '少し[すこし] 疲れました[つかれました] ね。', aEn: 'Feeling a bit tired, huh.' }
        ],
        bEnd: 'よ。'
      });
    }
  }

  // Template F: 好き + だ split into 2 clean tokens (100% Weaver solvable!)
  if (hasLike || (humanSubj && hasRead)) {
    const book = findMatch(isReadable) || universe.find(w => w.kana === 'ほん');
    const owner = findMatch(isPossessiveHuman) || universe.find(w => w.kana === 'ともだち');
    const readV = universe.find(w => w.kana === 'よむ');
    const likeAdj = universe.find(w => w.kana === 'すき');

    if (hasLike && book && readV && likeAdj && Math.random() < 0.5) {
      const bookGloss = getGloss(book);
      const bookPlural = formatEnPlural(book);
      templates.push({
        lesson: 13,
        engineWord: likeAdj,
        prompt: `Snap the noun-boxing particle to turn "${getVerbBase(readV)}" into a thing`,
        pre: [
          { word: book, surface: book.kanji, kana: book.kana, role: 'car', gloss: bookGloss },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: readV, surface: readV.kanji, kana: readV.kana, role: 'car', gloss: readV.meaning }
        ],
        post: [
          { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
          { word: likeAdj, surface: likeAdj.kanji, kana: likeAdj.kana, role: 'car', gloss: 'liked' },
          { surface: 'だ', kana: 'だ', role: 'engine', gloss: 'is [copula]' }
        ],
        answer: 'の',
        choices: ['の', 'を', 'に', 'で'],
        english: `I like reading ${bookPlural}.`,
        explanation: `の packages 「${book.kanji}を読む」 into a noun box so が can hook it to ${likeAdj.kanji}だ.`,
        cars: [
          { kind: 'car', jp: `${book.kanji} を ${readV.kanji} の が`, kana: `${book.kana}を${readV.kana}のが`, gloss: `reading ${bookPlural} [boxed]` },
          { kind: 'engine', jp: `${likeAdj.kanji} だ`, kana: `${likeAdj.kana}だ`, gloss: 'is liked [engine]' }
        ],
        openers: [
          { aPlain: '休み[やすみ] の 日[ひ] は 何[なに] が 好き[すき]？', aPolite: '休み[やすみ] の 日[ひ] は 何[なに] が 好き[すき] です か？', aEn: 'What do you enjoy on days off?' },
          { aPlain: '趣味[しゅみ] は 何[なに]？', aPolite: '趣味[しゅみ] は 何[なに] です か？', aEn: 'What are your hobbies?' },
          { aPlain: 'ひま な 時[とき] は 何[なに] を する？', aPolite: '時間[じかん] が ある 時[とき] は 何[なに] を します か？', aEn: 'What do you do in your free time?' }
        ],
        bEnd: 'よ。'
      });
    } else if (owner && book && readV) {
      const ownerGloss = getGloss(owner);
      const bookGloss = getGloss(book);
      templates.push({
        lesson: 13,
        engineWord: readV,
        prompt: `Snap the possessive linker ("${ownerGloss}'s ${bookGloss}")`,
        pre: [{ word: owner, surface: owner.kanji, kana: owner.kana, role: 'car', gloss: ownerGloss }],
        post: [
          { word: book, surface: book.kanji, kana: book.kana, role: 'car', gloss: bookGloss },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: readV, surface: readV.kanji, kana: readV.kana, role: 'engine', gloss: readV.meaning }
        ],
        answer: 'の',
        choices: ['の', 'が', 'に', 'で'],
        english: `I read my ${ownerGloss}'s ${bookGloss}.`,
        explanation: `の narrows ${book.kanji} through ${owner.kanji} (${ownerGloss}'s ${bookGloss}).`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${owner.kanji} の ${book.kanji} を`, kana: `${owner.kana}の${book.kana}を`, gloss: `${ownerGloss}'s ${bookGloss}` },
          { kind: 'engine', jp: readV.kanji, kana: readV.kana, gloss: `${readV.meaning} [engine]` }
        ],
        openers: [
          { aPlain: `その ${book.kanji}[${book.kana}]、だれ の？`, aPolite: `その ${book.kanji}[${book.kana}] は だれ の です か？`, aEn: `Whose ${bookGloss} is that?` },
          { aPlain: `新しい[あたらしい] ${book.kanji}[${book.kana}] を 買った[かった] の？`, aPolite: `新しい[あたらしい] ${book.kanji}[${book.kana}] を 買いました[かいました] か？`, aEn: `Did you buy ${formatEnNounPhrase(book, 'indef')}?` },
          { aPlain: '面白そう[おもしろそう] だ ね！', aPolite: '面白そう[おもしろそう] です ね！', aEn: 'Looks interesting!' }
        ],
        bEnd: 'よ。'
      });
    }
  }

  if (hasAdj) {
    const adj = findMatch(w => w.pos === 'i_adj' && !['emotion', 'body_state', 'desire'].includes(getSem(w)?.adjClass));
    const adjClass = adj ? getSem(adj)?.adjClass : null;
    const isFoodAdj = adjClass === 'food';
    const hasDemPriority = priorityWords.some(w => ['これ', 'それ', 'あれ'].includes(w.kana));
    const thing = adj
      ? findMatch(w => isAdjCompatibleWithNoun(adj, w, { allowDemonstrative: hasDemPriority }))
      : null;
    const eatV = universe.find(w => w.kana === 'たべる');
    const drinkV = universe.find(w => w.kana === 'のむ');

    if (isFoodAdj && thing && (isEdible(thing) || isDrinkable(thing)) && Math.random() < 0.45) {
      const consumeV = isEdible(thing) ? eatV : drinkV;
      if (consumeV) {
        const thingGloss = getGloss(thing);
        const adjGloss = cleanAdjGloss(adj);
        const isPluralThing = getSem(thing)?.article === 'plural';
        const vBase = getVerbBase(consumeV);
        templates.push({
          lesson: 15,
          engineWord: consumeV,
          prompt: `Snap the logical origin marker ("because it's ${adjGloss}")`,
          pre: [
            { word: thing, surface: thing.kanji, kana: thing.kana, role: 'car', gloss: thingGloss },
            { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
            { word: adj, surface: adj.kanji, kana: adj.kana, role: 'car', gloss: adjGloss }
          ],
          post: [{ word: consumeV, surface: consumeV.kanji, kana: consumeV.kana, role: 'engine', gloss: consumeV.meaning }],
          answer: 'から',
          choices: ['から', 'を', 'に', 'の'],
          english: `Because the ${thingGloss} ${isPluralThing ? 'are' : 'is'} ${adjGloss}, I'll ${vBase} ${isPluralThing ? 'them' : 'it'}.`,
          explanation: `から marks the logical starting point ("because ${thing.kanji} is ${adj.kanji}") leading to ${consumeV.kanji}.`,
          cars: [
            { kind: 'car', jp: `${thing.kanji} が ${adj.kanji} から`, kana: `${thing.kana}が${adj.kana}から`, gloss: `because ${thingGloss} ${isPluralThing ? 'are' : 'is'} ${adjGloss}` },
            { kind: 'engine', jp: consumeV.kanji, kana: consumeV.kana, gloss: `${consumeV.meaning} [result]` }
          ],
          openers: [
            { aPlain: `その ${thing.kanji}[${thing.kana}]、どう？`, aPolite: `その ${thing.kanji}[${thing.kana}] は どう です か？`, aEn: `How ${isPluralThing ? 'are those' : 'is that'} ${thingGloss}?` },
            { aPlain: `まだ ${consumeV.kanji}[${consumeV.kana}] の？`, aPolite: 'もう 少し[すこし] いかが です か？', aEn: `Want to ${vBase} more?` }
          ],
          bEnd: 'よ！'
        });
      }
    } else if (thing && adj) {
      const isDem = ['これ', 'それ', 'あれ', 'どれ'].includes(thing.kana);
      const thingSem = getSem(thing);
      const thingGloss = getGloss(thing);
      const adjGloss = cleanAdjGloss(adj);
      const capGloss = thingGloss ? thingGloss.charAt(0).toUpperCase() + thingGloss.slice(1) : 'That';
      const isPluralThing = thingSem?.article === 'plural';
      const noThisPrefix = isDem || thingSem?.article === 'proper' || thingSem?.domain === 'language' || thingSem?.domain === 'time';
      const englishLine = noThisPrefix
        ? `${capGloss} is ${adjGloss}.`
        : (isPluralThing ? `These ${thingGloss} are ${adjGloss}.` : `This ${thingGloss} is ${adjGloss}.`);

      const openersList = noThisPrefix
        ? [
            { aPlain: 'それ、どう？', aPolite: 'それ は どう です か？', aEn: 'How is that?' },
            { aPlain: '感想[かんそう] は どう？', aPolite: 'どう 思います[おもいます] か？', aEn: 'What do you think?' }
          ]
        : [
            { aPlain: 'それ、どう？', aPolite: 'それ は どう です か？', aEn: 'How is that?' },
            { aPlain: `この ${thing.kanji}[${thing.kana}]、気に入った[きにいった]？`, aPolite: `この ${thing.kanji}[${thing.kana}] は どう です か？`, aEn: `How do you like ${isPluralThing ? 'these' : 'this'} ${thingGloss}?` },
            { aPlain: '感想[かんそう] は どう？', aPolite: 'どう 思います[おもいます] か？', aEn: 'What do you think?' }
          ];
      templates.push({
        lesson: 8,
        engineWord: adj,
        prompt: `Snap the core subject marker linking "${thingGloss}" to "${adjGloss}"`,
        pre: [{ word: thing, surface: thing.kanji, kana: thing.kana, role: 'car', gloss: thingGloss }],
        post: [{ word: adj, surface: adj.kanji, kana: adj.kana, role: 'engine', gloss: adjGloss }],
        answer: 'が',
        choices: ['が', 'を', 'に', 'で'],
        english: englishLine,
        explanation: `が links ${thing.kanji} straight to the self-powered い-adjective engine ${adj.kanji}.`,
        cars: [
          { kind: 'car', jp: `${thing.kanji} が`, kana: `${thing.kana}が`, gloss: `${thingGloss} [subject]` },
          { kind: 'engine', jp: adj.kanji, kana: adj.kana, gloss: `is ${adjGloss} [い-adj]` }
        ],
        openers: openersList,
        bEnd: 'ね！'
      });
    }
  }

  // Template H (Stage 4 · Core #17): Direct Noun-Modifying Clause!
  const buyV = universe.find(w => w.kana === 'かう');
  const makeV = universe.find(w => w.kana === 'つくる');
  const buyableBookObj = findMatch(w => isReadable(w) && isBuyableObject(w)) || universe.find(w => w.kana === 'ほん');
  const foodObj = findMatch(isEdible);
  const goodAdj = universe.find(w => w.kana === 'おもしろい') || universe.find(w => w.kana === 'いい');
  const tastyAdj = universe.find(w => w.kana === 'おいしい') || universe.find(w => w.kana === 'いい');

  if (buyV && buyableBookObj && goodAdj && Math.random() < 0.45) {
    const bought = conjugateVerb(buyV, 'past', false);
    const bookGloss = getGloss(buyableBookObj);
    const adjGloss = cleanAdjGloss(goodAdj);
    templates.push({
      lesson: 17,
      engineWord: goodAdj,
      noWeaver: true,
      prompt: `Snap the core subject particle linking "[bought] ${bookGloss}" to "${adjGloss}"`,
      pre: [
        { surface: '昨日', kana: 'きのう', role: 'car', gloss: 'yesterday' },
        { word: buyV, surface: bought.jp, kana: bought.kana, role: 'car', gloss: 'bought [modifier]' },
        { word: buyableBookObj, surface: buyableBookObj.kanji, kana: buyableBookObj.kana, role: 'car', gloss: bookGloss }
      ],
      post: [{ word: goodAdj, surface: goodAdj.kanji, kana: goodAdj.kana, role: 'engine', gloss: adjGloss }],
      answer: 'が',
      choices: ['が', 'を', 'に', 'で'],
      english: `The ${bookGloss} I bought yesterday is ${adjGloss}.`,
      explanation: `Japanese places a plain clause (昨日買った) straight before the noun (${buyableBookObj.kanji}) with no "that/which" needed.`,
      cars: [
        { kind: 'car', jp: `[昨日 買った] ${buyableBookObj.kanji} が`, kana: `きのうかった${buyableBookObj.kana}が`, gloss: `${bookGloss} bought yesterday` },
        { kind: 'engine', jp: goodAdj.kanji, kana: goodAdj.kana, gloss: `is ${adjGloss} [engine]` }
      ],
      openers: [
        { aPlain: `その ${buyableBookObj.kanji}[${buyableBookObj.kana}]、もう 読んだ[よんだ]？`, aPolite: `その ${buyableBookObj.kanji}[${buyableBookObj.kana}] は もう 読みました[よみました] か？`, aEn: `Did you read that ${bookGloss} yet?` },
        { aPlain: '最近[さいきん] 何[なに] か いい 物[もの] あった？', aPolite: '最近[さいきん] 何[なに] か いい 物[もの] が ありました か？', aEn: 'Found anything good lately?' },
        { aPlain: '昨日[きのう] の 買い物[かいもの]、どう だった？', aPolite: '昨日[きのう] の 買い物[かいもの] は どう でした か？', aEn: 'How was shopping yesterday?' }
      ],
      bEnd: 'よ！'
    });
  } else if (makeV && foodObj && tastyAdj && Math.random() < 0.35) {
    const made = conjugateVerb(makeV, 'past', false);
    const foodGloss = getGloss(foodObj);
    const adjGloss = cleanAdjGloss(tastyAdj);
    const isPluralFood = getSem(foodObj)?.article === 'plural';
    templates.push({
      lesson: 17,
      engineWord: tastyAdj,
      noWeaver: true,
      prompt: `Snap the core subject particle linking "[made today] ${foodGloss}" to "${adjGloss}"`,
      pre: [
        { surface: '今日', kana: 'きょう', role: 'car', gloss: 'today' },
        { word: makeV, surface: made.jp, kana: made.kana, role: 'car', gloss: 'made [modifier]' },
        { word: foodObj, surface: foodObj.kanji, kana: foodObj.kana, role: 'car', gloss: foodGloss }
      ],
      post: [{ word: tastyAdj, surface: tastyAdj.kanji, kana: tastyAdj.kana, role: 'engine', gloss: adjGloss }],
      answer: 'が',
      choices: ['が', 'を', 'に', 'で'],
      english: `The ${foodGloss} I made today ${isPluralFood ? 'are' : 'is'} ${adjGloss}.`,
      explanation: `今日作った modifies ${foodObj.kanji} directly — read backward from the noun after a plain verb!`,
      cars: [
        { kind: 'car', jp: `[今日 作った] ${foodObj.kanji} が`, kana: `きょうつくった${foodObj.kana}が`, gloss: `${foodGloss} made today` },
        { kind: 'engine', jp: tastyAdj.kanji, kana: tastyAdj.kana, gloss: `is ${adjGloss} [engine]` }
      ],
      openers: [
        { aPlain: 'いい におい だ ね！', aPolite: 'いい におい です ね！', aEn: 'Smells great!' },
        { aPlain: '今日[きょう] の 料理[りょうり]、どう？', aPolite: '今日[きょう] の 料理[りょうり] は どう です か？', aEn: 'How did today’s cooking turn out?' },
        { aPlain: '食べて[たべて] みた？', aPolite: '食べて[たべて] みました か？', aEn: 'Did you try tasting it?' }
      ],
      bEnd: 'よ！'
    });
  }

  // === v0.3.3: Schema-Gated Object-Verb Templates (zero unfiltered fallbacks) ===
  const buyObj = findMatch(isBuyableObject);
  const useObj = findMatch(isUsableObject);
  const holdObj = findMatch(w => isHoldableObject(w) && !isEdible(w) && !isDrinkable(w)) || findMatch(isHoldableObject);
  const existObj = findMatch(isExistableInRoom);
  const copulaObj = findMatch(isCopulaObject);

  const useV = universe.find(w => w.kana === 'つかう') || allDictionary.find(w => w.kana === 'つかう');
  const holdV = universe.find(w => w.kana === 'もつ') || allDictionary.find(w => w.kana === 'もつ');
  const existV = universe.find(w => w.kana === 'ある') || allDictionary.find(w => w.kana === 'ある');
  const shopPlace = findMatch(isShopPlace) || universe.find(w => w.kana === 'みせ');
  const roomPlace = findMatch(isRoomExistPlace) || universe.find(w => w.kana === 'いえ');
  const koreW = universe.find(w => w.kana === 'これ') || allDictionary.find(w => w.kana === 'これ');
  const openV = universe.find(w => w.kana === 'あける') || allDictionary.find(w => w.kana === 'あける');
  const closeV = universe.find(w => w.kana === 'しめる') || allDictionary.find(w => w.kana === 'しめる');

  const validActionPairs = [
    useV && useObj ? { verb: useV, obj: useObj } : null,
    buyV && buyObj ? { verb: buyV, obj: buyObj } : null,
    holdV && holdObj ? { verb: holdV, obj: holdObj } : null
  ].filter(Boolean);

  // Natural Object-Verb 1 (Core #2 · Zero Subject ∅が + strict verb/object pairing)
  if (validActionPairs.length) {
    if (timeAnchor && Math.random() < 0.5) {
      const pair = pick(validActionPairs);
      const objVerb = pair.verb;
      const targetObj = pair.obj;
      const vEng = getVerbBase(objVerb);
      const objGloss = getGloss(targetObj);
      const timeGloss = getGloss(timeAnchor);
      templates.push({
        lesson: 2,
        engineWord: objVerb,
        prompt: `Snap the direct-target particle with implied zero-subject (∅が)`,
        pre: [
          { word: timeAnchor, surface: timeAnchor.kanji, kana: timeAnchor.kana, role: 'car', gloss: timeGloss },
          { word: targetObj, surface: targetObj.kanji, kana: targetObj.kana, role: 'car', gloss: objGloss }
        ],
        post: [{ word: objVerb, surface: objVerb.kanji, kana: objVerb.kana, role: 'engine', gloss: objVerb.meaning }],
        answer: 'を',
        choices: ['を', 'が', 'に', 'で'],
        english: timeAnchor.kana === 'いま'
          ? `I'm about to ${vEng} ${formatEnNounPhrase(targetObj, 'indef')}.`
          : `${formatEnTimeAnchor(timeAnchor)}, I ${vEng} ${formatEnNounPhrase(targetObj, 'indef')}.`,
        explanation: `No pronoun is needed — implied ∅が ("I") powers ${objVerb.kanji}, with を marking ${targetObj.kanji}.`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: timeAnchor.kanji, kana: timeAnchor.kana, gloss: `${timeGloss} [time]` },
          { kind: 'car', jp: `${targetObj.kanji} を`, kana: `${targetObj.kana}を`, gloss: `${objGloss} [target]` },
          { kind: 'engine', jp: objVerb.kanji, kana: objVerb.kana, gloss: `${objVerb.meaning} [engine]` }
        ],
        openers: timeAnchor.kana === 'いま'
          ? [
              { aPlain: '今[いま] は 何[なに] を する の？', aPolite: '今[いま] は 何[なに] を します か？', aEn: 'What are you about to do now?' }
            ]
          : [
              { aPlain: 'これから 何[なに] を する の？', aPolite: 'これから 何[なに] を します か？', aEn: 'What are you doing next?' },
              { aPlain: `${timeAnchor.kanji}[${timeAnchor.kana}] は どう する の？`, aPolite: `${timeAnchor.kanji}[${timeAnchor.kana}] は どう します か？`, aEn: `What are you doing (${timeGloss})?` }
            ],
        bEnd: 'よ。'
      });
    } else if (shopPlace && buyV && buyObj) {
      const shopGloss = getGloss(shopPlace);
      const buyGloss = getGloss(buyObj);
      const locPhrase = formatEnLocation(shopPlace);
      templates.push({
        lesson: 6,
        engineWord: buyV,
        prompt: `Snap the arena particle ("${locPhrase}")`,
        pre: [{ word: shopPlace, surface: shopPlace.kanji, kana: shopPlace.kana, role: 'car', gloss: shopGloss }],
        post: [
          { word: buyObj, surface: buyObj.kanji, kana: buyObj.kana, role: 'car', gloss: buyGloss },
          { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
          { word: buyV, surface: buyV.kanji, kana: buyV.kana, role: 'engine', gloss: buyV.meaning }
        ],
        answer: 'で',
        choices: ['で', 'に', 'を', 'が'],
        english: `I buy ${formatEnNounPhrase(buyObj, 'indef')} ${locPhrase}.`,
        explanation: `で marks ${shopPlace.kanji} as the arena where buying (${buyV.kanji}) happens.`,
        cars: [
          { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
          { kind: 'car', jp: `${shopPlace.kanji} で`, kana: `${shopPlace.kana}で`, gloss: `${locPhrase} [arena]` },
          { kind: 'car', jp: `${buyObj.kanji} を`, kana: `${buyObj.kana}を`, gloss: `${buyGloss} [target]` },
          { kind: 'engine', jp: buyV.kanji, kana: buyV.kana, gloss: `${buyV.meaning} [engine]` }
        ],
        openers: [
          { aPlain: `${shopPlace.kanji}[${shopPlace.kana}] で 何[なに] を 買う[かう] の？`, aPolite: `${shopPlace.kanji}[${shopPlace.kana}] で 何[なに] を 買います[かいます] か？`, aEn: `What are you buying ${locPhrase}?` },
          { aPlain: '買い物[かいもの] に 行く[いく] の？', aPolite: '買い物[かいもの] に 行きます[いきます] か？', aEn: 'Going shopping?' }
        ],
        bEnd: 'よ。'
      });
    }
  }

  // Natural Object-Verb 2 (Core #5 · Static Existence に + ある)
  if (existObj && roomPlace && existV && Math.random() < 0.45) {
    const existGloss = getGloss(existObj);
    const roomGloss = getGloss(roomPlace);
    const isPluralExist = getSem(existObj)?.article === 'plural';
    const roomPhrase = formatEnLocation(roomPlace, 'in');
    templates.push({
      lesson: 5,
      engineWord: existV,
      prompt: `Snap the static-location pinpoint particle for "${roomGloss}"`,
      pre: [{ word: roomPlace, surface: roomPlace.kanji, kana: roomPlace.kana, role: 'car', gloss: roomGloss }],
      post: [
        { word: existObj, surface: existObj.kanji, kana: existObj.kana, role: 'car', gloss: existGloss },
        { surface: 'が', kana: 'が', role: 'particle', gloss: 'subject' },
        { word: existV, surface: existV.kanji, kana: existV.kana, role: 'engine', gloss: 'exists' }
      ],
      answer: 'に',
      choices: ['に', 'で', 'を', 'の'],
      english: `There ${isPluralExist ? 'are' : 'is'} ${formatEnNounPhrase(existObj, 'indef')} ${roomPhrase}.`,
      explanation: `Static existence (${existV.kanji}) pins location with に (not で), and marks the existing item with が.`,
      cars: [
        { kind: 'car', jp: `${roomPlace.kanji} に`, kana: `${roomPlace.kana}に`, gloss: `${roomPhrase} [pinpoint]` },
        { kind: 'car', jp: `${existObj.kanji} が`, kana: `${existObj.kana}が`, gloss: `${existGloss} [subject]` },
        { kind: 'engine', jp: existV.kanji, kana: existV.kana, gloss: 'exists [engine]' }
      ],
      openers: [
        { aPlain: `${existObj.kanji}[${existObj.kana}] は どこ に ある？`, aPolite: `${existObj.kanji}[${existObj.kana}] は どこ に あります か？`, aEn: `Where ${isPluralExist ? 'are' : 'is'} the ${existGloss}?` }
      ],
      bEnd: 'よ。'
    });
  }

  // Core #7 · Identity Copula Engine (Noun + だ / です) — 100% Weaver solvable!
  if (koreW && copulaObj && Math.random() < 0.4) {
    const copGloss = getGloss(copulaObj);
    const isPluralCop = getSem(copulaObj)?.article === 'plural';
    const npIndef = formatEnNounPhrase(copulaObj, 'indef');
    templates.push({
      lesson: 7,
      engineWord: copulaObj,
      spotlightContext: {
        question: 'Context: What is this item?',
        targetParticle: 'は',
        contrastNote: 'Answering "What is this?" sets これ as the Topic Flag (は) so the identity after it gets the spotlight.'
      },
      prompt: `Snap the noun identity engine ("${isPluralCop ? 'are' : 'is'} ${npIndef}")`,
      pre: [
        { word: koreW, surface: koreW.kanji, kana: koreW.kana, role: 'car', gloss: 'this' },
        { surface: 'は', kana: 'は', role: 'particle', gloss: 'topic flag' },
        { word: copulaObj, surface: copulaObj.kanji, kana: copulaObj.kana, role: 'car', gloss: copGloss }
      ],
      post: [],
      answer: 'だ',
      choices: ['だ', 'を', 'に', 'で'],
      english: `${isPluralCop ? 'These are' : 'This is'} ${npIndef}.`,
      explanation: `Nouns need the copula だ (Everyday です) to close an identity engine: ${koreW.kanji}は ${copulaObj.kanji}だ.`,
      cars: [
        { kind: 'flag', jp: `${koreW.kanji} は`, kana: `${koreW.kana}は`, gloss: 'as for this [topic]' },
        { kind: 'engine', jp: `${copulaObj.kanji} だ`, kana: `${copulaObj.kana}だ`, gloss: `${isPluralCop ? 'are' : 'is'} ${npIndef} [copula]` }
      ],
      openers: [
        { aPlain: 'それ は 何[なに]？', aPolite: 'それ は 何[なに] です か？', aEn: 'What is that?' }
      ],
      bEnd: 'よ。'
    });
  }

  // Core #14 · Inclusive Flag も ("Also / Too") — Snap & Run Beat 2
  const moPairs = [
    useV && useObj ? { verb: useV, obj: useObj } : null,
    buyV && buyObj ? { verb: buyV, obj: buyObj } : null
  ].filter(Boolean);
  if (humanSubj && moPairs.length && Math.random() < 0.28) {
    const pair = pick(moPairs);
    const v = pair.verb;
    const obj = pair.obj;
    const vEng = getVerbBase(v);
    const objGloss = getGloss(obj);
    const subjStr = formatEnSubject(humanSubj);
    const subjGloss = getGloss(humanSubj);
    templates.push({
      lesson: 14,
      engineWord: v,
      noWeaver: true,
      prompt: `Snap the inclusive "ALSO" flag ("${subjStr} ALSO ${subjStr === 'I' ? vEng : thirdPersonVerb(vEng)}...")`,
      pre: [{ word: humanSubj, surface: humanSubj.kanji, kana: humanSubj.kana, role: 'car', gloss: subjGloss }],
      post: [
        { word: obj, surface: obj.kanji, kana: obj.kana, role: 'car', gloss: objGloss },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
        { word: v, surface: v.kanji, kana: v.kana, role: 'engine', gloss: v.meaning }
      ],
      answer: 'も',
      choices: ['も', 'を', 'に', 'で'],
      english: `${subjStr} also ${subjStr === 'I' ? vEng : thirdPersonVerb(vEng)} ${formatEnNounPhrase(obj, 'indef')}.`,
      explanation: `も ("also / too") steps cleanly into the subject slot of が without stacking がも.`,
      cars: [
        { kind: 'flag', jp: `${humanSubj.kanji} も`, kana: `${humanSubj.kana}も`, gloss: `${subjGloss} too [inclusive]` },
        { kind: 'car', jp: `${obj.kanji} を`, kana: `${obj.kana}を`, gloss: `${objGloss} [target]` },
        { kind: 'engine', jp: v.kanji, kana: v.kana, gloss: `${v.meaning} [engine]` }
      ],
      openers: (() => {
        const vPol = conjugateVerb(v, 'plain', true);
        const vPolTok = vPol && vPol.jp !== vPol.kana ? `${vPol.jp}[${vPol.kana}]` : (vPol?.jp || v.kanji);
        return [
          { aPlain: `みんな も ${v.kanji}[${v.kana}] の？`, aPolite: `みなさん も ${vPolTok} か？`, aEn: `Does everyone ${vEng} it too?` }
        ];
      })(),
      bEnd: 'よ。'
    });
  }

  // Core #18 · Complete-Pair Particle と ("A and B") — Snap & Run Beat 2
  const pairA = buyObj && getSem(buyObj)?.article !== 'plural' ? buyObj : findMatch(w => isBuyableObject(w) && getSem(w)?.article !== 'plural');
  const pairB = pairA ? findMatch(w => isBuyableObject(w) && getSem(w)?.article !== 'plural' && w.id !== pairA.id) : null;
  if (pairA && pairB && buyV && Math.random() < 0.25) {
    const aGloss = getGloss(pairA);
    const bGloss = getGloss(pairB);
    templates.push({
      lesson: 18,
      engineWord: buyV,
      noWeaver: true,
      prompt: `Snap the complete-pair "AND" linker ("${aGloss} AND ${bGloss}")`,
      pre: [{ word: pairA, surface: pairA.kanji, kana: pairA.kana, role: 'car', gloss: aGloss }],
      post: [
        { word: pairB, surface: pairB.kanji, kana: pairB.kana, role: 'car', gloss: bGloss },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
        { word: buyV, surface: buyV.kanji, kana: buyV.kana, role: 'engine', gloss: buyV.meaning }
      ],
      answer: 'と',
      choices: ['と', 'を', 'に', 'で'],
      english: `I buy ${formatEnNounPhrase(pairA, 'indef')} and ${formatEnNounPhrase(pairB, 'indef')}.`,
      explanation: `と binds ${pairA.kanji} and ${pairB.kanji} into a single complete pair acted on by ${buyV.kanji}.`,
      cars: [
        { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
        { kind: 'car', jp: `${pairA.kanji} と ${pairB.kanji} を`, kana: `${pairA.kana}と${pairB.kana}を`, gloss: `${aGloss} and ${bGloss}` },
        { kind: 'engine', jp: buyV.kanji, kana: buyV.kana, gloss: `${buyV.meaning} [engine]` }
      ],
      openers: [
        { aPlain: '何[なに] を 買う[かう] 予定[よてい]？', aPolite: '何[なに] を 買う[かう] 予定[よてい] です か？', aEn: 'What are you planning to buy?' }
      ],
      bEnd: 'よ。'
    });
  }

  // Core #20 · Transitive Action Pair (ドアを開ける / 窓を閉める)
  const doorOrWin = universe.find(w => w.kana === 'ドア' || w.kana === 'まど') || allDictionary.find(w => w.kana === 'ドア');
  if (doorOrWin && (openV || closeV) && Math.random() < 0.25) {
    const trV = pick([openV, closeV].filter(Boolean));
    const vEng = getVerbBase(trV);
    const dwGloss = getGloss(doorOrWin);
    templates.push({
      lesson: 20,
      engineWord: trV,
      prompt: `Transitive action ("I ${vEng} the ${dwGloss}") — snap the direct-target particle`,
      pre: [{ word: doorOrWin, surface: doorOrWin.kanji, kana: doorOrWin.kana, role: 'car', gloss: dwGloss }],
      post: [{ word: trV, surface: trV.kanji, kana: trV.kana, role: 'engine', gloss: trV.meaning }],
      answer: 'を',
      choices: ['を', 'が', 'に', 'で'],
      english: `I ${vEng} the ${dwGloss}.`,
      explanation: `${trV.kanji} is transitive (someone acts on a target), so ${doorOrWin.kanji} takes を (vs. intransitive ドアが開く with が).`,
      cars: [
        { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied doer (I)' },
        { kind: 'car', jp: `${doorOrWin.kanji} を`, kana: `${doorOrWin.kana}を`, gloss: `${dwGloss} [acted-on]` },
        { kind: 'engine', jp: trV.kanji, kana: trV.kana, gloss: `${trV.meaning} [transitive]` }
      ],
      openers: [
        { aPlain: 'ちょっと 暑い[あつい] ね。', aPolite: '少し[すこし] 暑い[あつい] です ね。', aEn: 'A little warm in here, huh.' }
      ],
      bEnd: 'よ。'
    });
  }

  // Stage 4-5 Cure Dolly Lessons 21-40 (#29 じゃない) — Snap & Run Beat 2
  if (koreW && copulaObj && Math.random() < 0.2) {
    const copGloss = getGloss(copulaObj);
    const isPluralCop = getSem(copulaObj)?.article === 'plural';
    const npIndef = formatEnNounPhrase(copulaObj, 'indef');
    templates.push({
      lesson: 29,
      engineWord: null,
      noWeaver: true,
      prompt: `Negate the noun engine ("${isPluralCop ? 'are' : 'is'} NOT ${npIndef}")`,
      pre: [
        { word: koreW, surface: koreW.kanji, kana: koreW.kana, role: 'car', gloss: 'this' },
        { surface: 'は', kana: 'は', role: 'particle', gloss: 'topic flag' },
        { word: copulaObj, surface: copulaObj.kanji, kana: copulaObj.kana, role: 'car', gloss: copGloss }
      ],
      post: [{ surface: 'ない', kana: 'ない', role: 'engine', gloss: 'not [neg]' }],
      answer: 'じゃ',
      choices: ['じゃ', 'だ', 'を', 'に'],
      english: `${isPluralCop ? 'These are' : 'This is'} not ${npIndef}.`,
      explanation: `じゃ is fast spoken では (copula で + contrastive は), turning Noun + だ into Noun + じゃない ("is not").`,
      cars: [
        { kind: 'flag', jp: `${koreW.kanji} は`, kana: `${koreW.kana}は`, gloss: 'as for this [topic]' },
        { kind: 'engine', jp: `${copulaObj.kanji} じゃ ない`, kana: `${copulaObj.kana}じゃない`, gloss: `is not ${npIndef}` }
      ],
      openers: [
        { aPlain: `これ は ${copulaObj.kanji}[${copulaObj.kana}]？`, aPolite: `これ は ${copulaObj.kanji}[${copulaObj.kana}] です か？`, aEn: `${isPluralCop ? 'Are these' : 'Is this'} ${npIndef}?` }
      ],
      bEnd: 'よ。'
    });
  }

  // === v0.5.14–0.5.15: Joinery Glue Prenominal Pointer & Intransitive Verb Templates ===
  const gluePrenom = priorityWords.find(w => Array.isArray(w.tags) && w.tags.includes('prenominal'))
    || findMatch(w => Array.isArray(w.tags) && w.tags.includes('prenominal'));
  const glueTargetObj = copulaObj || buyObj;
  const glueAdj = findMatch(w => (w.pos === 'i_adj' || w.pos === 'na_adj') && glueTargetObj && isAdjCompatibleWithNoun(w, glueTargetObj));
  const glueLikeAdj = universe.find(w => w.kana === 'すき') || allDictionary.find(w => w.kana === 'すき');
  const LIKEABLE_DOMAINS = new Set(['food', 'drink', 'media', 'animal', 'color']);
  const isPreferenceNoun = (w) => {
    if (!w || w.pos !== 'noun') return false;
    const dom = w.semantics?.domain;
    if (LIKEABLE_DOMAINS.has(dom)) return true;
    if (isEdible(w) || isDrinkable(w) || isReadable(w)) return true;
    return ['はな', 'スポーツ', 'サッカー', 'テニス', 'りょこう', 'くるま', 'てんき', 'きせつ'].includes(w.kana);
  };
  const glueLikeObj = priorityWords.find(isPreferenceNoun)
    || findMatch(isPreferenceNoun)
    || universe.find(w => w.kana === 'ほん')
    || allDictionary.find(w => w.kana === 'ほん');
  if (gluePrenom) {
    const preMap = {
      'この': 'This', 'その': 'That', 'あの': 'That', 'どの': 'Which',
      'こんな': 'This kind of', 'そんな': 'That kind of', 'あんな': 'That kind of', 'どんな': 'What kind of'
    };
    const isQ = ['どの', 'どんな'].includes(gluePrenom.kana);
    const preWord = preMap[gluePrenom.kana] || getGloss(gluePrenom);
    const rubyTok = (w) => (w.kanji !== w.kana ? `${w.kanji}[${w.kana}]` : w.kanji);
    if (!isQ && glueTargetObj && glueAdj) {
      const nounG = getGloss(glueTargetObj);
      const adjG = cleanAdjGloss(glueAdj);
      const isKindFamily = ['こんな', 'そんな', 'あんな'].includes(gluePrenom.kana);
      const qWord = isKindFamily ? 'どんな' : 'どの';
      const qEnPrefix = isKindFamily ? 'What kind of' : 'Which';
      const adjRuby = rubyTok(glueAdj);
      const nounRuby = rubyTok(glueTargetObj);
      const aPlainAdj = glueAdj.pos === 'na_adj' ? `${adjRuby} な の？` : `${adjRuby} の？`;
      const aPoliteAdj = `${adjRuby} です か？`;
      templates.push({
        lesson: 7,
        engineWord: glueAdj,
        noWeaver: true,
        prompt: `Snap the core subject particle linking "${preWord.toLowerCase()} ${nounG}" to "${adjG}"`,
        pre: [
          { word: gluePrenom, surface: gluePrenom.kanji, kana: gluePrenom.kana, role: 'car', gloss: getGloss(gluePrenom) },
          { word: glueTargetObj, surface: glueTargetObj.kanji, kana: glueTargetObj.kana, role: 'car', gloss: nounG }
        ],
        post: [
          { word: glueAdj, surface: glueAdj.kanji, kana: glueAdj.kana, role: 'engine', gloss: adjG },
          ...(glueAdj.pos === 'na_adj' ? [{ surface: 'だ', kana: 'だ', role: 'engine', gloss: 'is [copula]' }] : [])
        ],
        answer: 'が',
        choices: ['が', 'を', 'に', 'で'],
        english: `${preWord} ${nounG} is ${adjG}.`,
        explanation: `${gluePrenom.kanji} attaches directly before ${glueTargetObj.kanji} (no の needed), and が links the phrase to ${glueAdj.kanji}.`,
        cars: [
          { kind: 'car', jp: `${gluePrenom.kanji} ${glueTargetObj.kanji} が`, kana: `${gluePrenom.kana}${glueTargetObj.kana}が`, gloss: `${preWord.toLowerCase()} ${nounG} [subject]` },
          { kind: 'engine', jp: glueAdj.pos === 'na_adj' ? `${glueAdj.kanji} だ` : glueAdj.kanji, kana: glueAdj.pos === 'na_adj' ? `${glueAdj.kana}だ` : glueAdj.kana, gloss: `is ${adjG} [engine]` }
        ],
        openers: [
          { aPlain: `${qWord} ${nounRuby} が ${aPlainAdj}`, aPolite: `${qWord} ${nounRuby} が ${aPoliteAdj}`, aEn: `${qEnPrefix} ${nounG} is ${adjG}?` }
        ],
        bEnd: 'よ。'
      });
    } else if (isQ && glueLikeAdj && glueLikeObj) {
      const likeNounG = getGloss(glueLikeObj);
      templates.push({
        lesson: 13,
        engineWord: glueLikeAdj,
        noWeaver: true,
        prompt: `Snap the core subject particle marking "${preWord.toLowerCase()} ${likeNounG}" as liked`,
        pre: [
          { word: gluePrenom, surface: gluePrenom.kanji, kana: gluePrenom.kana, role: 'car', gloss: getGloss(gluePrenom) },
          { word: glueLikeObj, surface: glueLikeObj.kanji, kana: glueLikeObj.kana, role: 'car', gloss: likeNounG }
        ],
        post: [
          { word: glueLikeAdj, surface: `${glueLikeAdj.kanji}？`, kana: `${glueLikeAdj.kana}？`, role: 'engine', gloss: 'liked? [casual Q]' }
        ],
        politePost: [
          { word: glueLikeAdj, surface: `${glueLikeAdj.kanji}ですか？`, kana: `${glueLikeAdj.kana}ですか？`, role: 'engine', gloss: 'liked? [polite Q]' }
        ],
        answer: 'が',
        choices: ['が', 'を', 'に', 'で'],
        english: `${preWord} ${likeNounG} do you like?`,
        explanation: `${gluePrenom.kanji} modifies ${glueLikeObj.kanji} directly, and 好き takes が to mark the liked subject.`,
        cars: [
          { kind: 'car', jp: `${gluePrenom.kanji} ${glueLikeObj.kanji} が`, kana: `${gluePrenom.kana}${glueLikeObj.kana}が`, gloss: `${preWord.toLowerCase()} ${likeNounG} [subject]` },
          { kind: 'engine', jp: `${glueLikeAdj.kanji}？`, kana: `${glueLikeAdj.kana}？`, gloss: 'liked? [engine]' }
        ],
        politeCars: [
          { kind: 'car', jp: `${gluePrenom.kanji} ${glueLikeObj.kanji} が`, kana: `${gluePrenom.kana}${glueLikeObj.kana}が`, gloss: `${preWord.toLowerCase()} ${likeNounG} [subject]` },
          { kind: 'engine', jp: `${glueLikeAdj.kanji}ですか？`, kana: `${glueLikeAdj.kana}ですか？`, gloss: 'liked? [polite Q]' }
        ],
        openers: [
          { aPlain: 'ちょっと 聞い[きい] て いい？', aPolite: '少し[すこし] 聞いて[きいて] も いい です か？', aEn: 'Can I ask you something?' }
        ],
        bEnd: ''
      });
    }
  }

  const intransVerb = priorityWords.find(w =>
    (w.pos === 'ichidan' || w.pos === 'godan') &&
    Array.isArray(w.tags) && w.tags.includes('intransitive') &&
    !w.tags.includes('takes_ni_place') &&
    w.kana !== 'ある' && w.kana !== 'いる'
  );
  const intransPlace = intransVerb
    ? (['やすむ', 'ねる', 'おきる'].includes(intransVerb.kana) ? findMatch(isRestArena) : (findMatch(isReadArena) || findMatch(isRestArena)))
    : null;
  if (intransVerb && intransPlace) {
    const locP = formatEnLocation(intransPlace);
    const vBase = getVerbBase(intransVerb);
    const vPolInt = conjugateVerb(intransVerb, 'plain', true);
    const vPolTok = vPolInt && vPolInt.jp !== vPolInt.kana ? `${vPolInt.jp}[${vPolInt.kana}]` : (vPolInt?.jp || intransVerb.kanji);
    const vPlTok = intransVerb.kanji !== intransVerb.kana ? `${intransVerb.kanji}[${intransVerb.kana}]` : intransVerb.kanji;
    templates.push({
      lesson: 6,
      engineWord: intransVerb,
      prompt: `Snap the action-arena particle ("${locP}")`,
      pre: [{ word: intransPlace, surface: intransPlace.kanji, kana: intransPlace.kana, role: 'car', gloss: getGloss(intransPlace) }],
      post: [{ word: intransVerb, surface: intransVerb.kanji, kana: intransVerb.kana, role: 'engine', gloss: intransVerb.meaning }],
      answer: 'で',
      choices: ['で', 'に', 'を', 'が'],
      english: `I ${vBase} ${locP}.`,
      explanation: `で marks ${intransPlace.kanji} as the active arena where "${vBase}" (${intransVerb.kanji}) happens.`,
      cars: [
        { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
        { kind: 'car', jp: `${intransPlace.kanji} で`, kana: `${intransPlace.kana}で`, gloss: `${locP} [arena]` },
        { kind: 'engine', jp: intransVerb.kanji, kana: intransVerb.kana, gloss: `${intransVerb.meaning} [engine]` }
      ],
      openers: [
        { aPlain: `どこ で ${vPlTok} の？`, aPolite: `どこ で ${vPolTok} か？`, aEn: `Where do you ${vBase}?` }
      ],
      bEnd: 'よ。'
    });
  }

  if (!templates.length) {
    const readV = universe.find(w => w.kana === 'よむ') || allDictionary.find(w => w.kana === 'よむ');
    const bookFallback = universe.find(w => w.kana === 'ほん') || allDictionary.find(w => w.kana === 'ほん');
    const fallbackPair = validActionPairs.length
      ? pick(validActionPairs)
      : { verb: readV, obj: bookFallback };
    const actV = fallbackPair.verb;
    const item = fallbackPair.obj;
    const subj = humanSubj || universe.find(w => w.kana === 'ともだち') || allDictionary.find(w => w.kana === 'ともだち') || universe[0];
    const vEng = getVerbBase(actV);
    const subjStr = formatEnSubject(subj);
    const subjGloss = getGloss(subj);
    const itemGloss = getGloss(item);
    const itemNp = formatEnNounPhrase(item, 'indef');
    templates.push({
      lesson: 1,
      engineWord: actV,
      spotlightContext: {
        question: `Context: Who ${thirdPersonVerb(vEng)} ${itemNp}?`,
        targetParticle: 'が',
        contrastNote: 'Answering "Who?" points the spotlight BACKWARD onto the noun before が.'
      },
      prompt: `Snap the core subject marker for "${subjGloss}"`,
      pre: [{ word: subj, surface: subj.kanji, kana: subj.kana, role: 'car', gloss: subjGloss }],
      post: [
        { word: item, surface: item.kanji, kana: item.kana, role: 'car', gloss: itemGloss },
        { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
        { word: actV, surface: actV.kanji, kana: actV.kana, role: 'engine', gloss: actV.meaning }
      ],
      answer: 'が',
      choices: ['が', 'を', 'に', 'で'],
      english: `${subjStr} ${subjStr === 'I' ? vEng : thirdPersonVerb(vEng)} ${itemNp}.`,
      explanation: `が identifies ${subj.kanji} as the logical doer powering ${actV.kanji}.`,
      cars: [
        { kind: 'car', jp: `${subj.kanji} が`, kana: `${subj.kana}が`, gloss: `${subjGloss} [subject]` },
        { kind: 'car', jp: `${item.kanji} を`, kana: `${item.kana}を`, gloss: `${itemGloss} [target]` },
        { kind: 'engine', jp: actV.kanji, kana: actV.kana, gloss: `${actV.meaning} [engine]` }
      ],
      openers: [
        { aPlain: `だれ が ${item.kanji}[${item.kana}] を ${actV.kanji}[${actV.kana}] の？`, aPolite: 'だれ が する の です か？', aEn: `Who ${thirdPersonVerb(vEng)} ${itemNp}?` },
        { aPlain: 'ちょっと 気になる[きになる] ね。', aPolite: '少し[すこし] 気になります[きになります] ね。', aEn: 'Kinda curious, huh?' }
      ],
      bEnd: 'よ。'
    });
  }

  const candidateTemplates = weaverOnly ? templates.filter(t => !t.noWeaver) : templates;
  const poolTemplates = candidateTemplates.length ? candidateTemplates : templates;
  const priorityIds = new Set((priorityWords || []).map(w => w?.id).filter(Boolean));
  const priorityTemplates = priorityIds.size
    ? poolTemplates.filter(tpl =>
        [...(tpl.pre || []), ...(tpl.post || [])].some(t => t.word && priorityIds.has(t.word.id)) ||
        (tpl.engineWord && priorityIds.has(tpl.engineWord.id))
      )
    : [];
  const chosen = pick(priorityTemplates.length ? priorityTemplates : poolTemplates);
  const plainTokens = [
    ...chosen.pre,
    { surface: chosen.answer, kana: chosen.answer, role: 'particle', gloss: 'coupled particle' },
    ...chosen.post
  ];
  const politeTokens = Array.isArray(chosen.politePost)
    ? [
        ...chosen.pre,
        { surface: chosen.answer, kana: chosen.answer, role: 'particle', gloss: 'coupled particle' },
        ...chosen.politePost
      ]
    : toPoliteTokens(plainTokens, chosen.engineWord, 'plain');
  const politeCars = Array.isArray(chosen.politeCars)
    ? chosen.politeCars
    : toPoliteCars(chosen.cars, chosen.engineWord, 'plain');

  let spotlightContext = chosen.spotlightContext || null;
  if (!spotlightContext) {
    const firstPart = plainTokens.find(t => t.surface === 'は' || t.surface === 'が');
    if (firstPart?.surface === 'は') {
      spotlightContext = {
        question: 'Context: Statement about this topic → (spotlight forward)',
        targetParticle: 'は',
        contrastNote: 'は flags the topic so the spotlight falls FORWARD onto what happens next.'
      };
    } else if (firstPart?.surface === 'が') {
      spotlightContext = {
        question: 'Context: Identifying who / which one ← (spotlight backward)',
        targetParticle: 'が',
        contrastNote: 'が bolts the spotlight BACKWARD onto the noun right before it.'
      };
    }
  }

  return {
    kind: 'particle',
    lesson: chosen.lesson,
    noWeaver: !!chosen.noWeaver,
    spotlightContext,
    prompt: chosen.prompt,
    pre: chosen.pre,
    post: chosen.post,
    answer: chosen.answer,
    choices: shuffle(chosen.choices),
    fullJp: plainTokens.map(t => t.surface).join(' '),
    fullKana: plainTokens.map(t => t.kana).join(' '),
    politeJp: politeTokens.map(t => t.surface).join(' '),
    politeKana: politeTokens.map(t => t.kana).join(' '),
    english: chosen.english,
    explanation: chosen.explanation,
    politeExplanation: buildPoliteClauseExplanation(chosen.explanation, plainTokens, politeTokens),
    tokens: plainTokens,
    politeTokens,
    cars: chosen.cars,
    politeCars,
    exchange: chosen.openers ? buildInteractiveExchange(chosen.openers, plainTokens, politeTokens, chosen.bEnd !== undefined ? chosen.bEnd : 'よ。', chosen.english) : null
  };
}

function decomposeToCarriages(tokens) {
  let engine = tokens[tokens.length - 1]?.surface || '';
  let bodyEnd = tokens.length - 1;

  if ((engine === 'だ' || engine === 'です') && tokens.length >= 2 && !ALL_PARTICLES.has(tokens[tokens.length - 2].surface)) {
    engine = `${tokens[tokens.length - 2].surface}|${engine}`;
    bodyEnd = tokens.length - 2;
  }

  const body = tokens.slice(0, bodyEnd);
  const carriages = [];
  let cur = [];

  for (let i = 0; i < body.length; i++) {
    const tok = body[i];
    cur.push(tok.surface);
    if (ALL_PARTICLES.has(tok.surface)) {
      if (tok.surface === 'の' && i + 1 < body.length) continue;
      if (tok.surface === 'を' && i + 2 < body.length && body[i + 2].surface === 'の') continue;
      carriages.push(cur.join('|'));
      cur = [];
    } else {
      const next = body[i + 1];
      if (!next || !ALL_PARTICLES.has(next.surface)) {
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

  const targetDecomp = decomposeToCarriages(puzzle.buildTokens || puzzle.tokens);
  const builtTokens = built.map(s => ({ surface: s }));
  const builtDecomp = decomposeToCarriages(builtTokens);

  if (builtDecomp.engine !== targetDecomp.engine) {
    return { valid: false, reason: `In Japanese, the Engine (${targetDecomp.engine.replace('|', ' ')}) always anchors the very end.` };
  }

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
    const ctxNote = puzzle?.spotlightContext?.contrastNote
      ? `Valid grammar! Spotlight shift: ${puzzle.spotlightContext.contrastNote}`
      : 'Valid! Swapping は / が shifts emphasis between Topic Flag ("as for X") and core subject.';
    return {
      valid: true,
      swappedTopic: true,
      nuanceNote: ctxNote
    };
  }

  return { valid: false, reason: 'Check which particle couples onto each noun carriage.' };
}

function buildParticleDockForClause(tokens, polite = false) {
  const copula = polite ? 'です' : 'だ';
  const canonical = ['が', 'を', 'に', 'で', 'は', 'の', copula];
  const required = [];
  for (const t of tokens) {
    if (!t.word && !required.includes(t.surface)) required.push(t.surface);
  }
  const dock = [...required];
  for (const p of canonical) {
    if (dock.length >= 6) break;
    if (!dock.includes(p)) dock.push(p);
  }
  return dock.sort((a, b) => {
    const ia = canonical.indexOf(a);
    const ib = canonical.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

export function buildWeaverPuzzle(pool, allDictionary, opts = {}) {
  const polite = Boolean(opts?.polite);
  let targetClause = null;
  for (let tries = 0; tries < 8; tries++) {
    const cand = buildClauseFromWords(shuffle(pool).slice(0, 4), pool, allDictionary, { weaverOnly: true });
    const hasOnlySupportedParticles = cand.tokens.every(t => t.word || ['が','を','に','で','は','の','だ'].includes(t.surface));
    const allWordSurfacesMatchKanji = cand.tokens.every(t => !t.word || t.surface === t.word.kanji);
    if (
      cand.kind === 'particle' &&
      !cand.noWeaver &&
      cand.tokens.length >= 3 &&
      cand.tokens.length <= 7 &&
      hasOnlySupportedParticles &&
      allWordSurfacesMatchKanji
    ) {
      targetClause = cand;
      break;
    }
  }
  if (!targetClause) {
    targetClause = buildFallbackWeaverClause(pool, allDictionary);
  }

  const puz = buildWeaverPuzzleFromClause(targetClause, pool, allDictionary, polite);
  const avail = new Set([...puz.wordTiles.map(w => w.buildSurface || w.kanji), ...puz.particles]);
  if (!puz.expectedSequence.every(s => avail.has(s))) {
    return buildWeaverPuzzleFromClause(buildFallbackWeaverClause(pool, allDictionary), pool, allDictionary, polite);
  }
  return puz;
}

function decorateWeaverWordTile(w, polite, tokenSurfaceMap) {
  if (!polite) {
    return { ...w, buildSurface: w.kanji, buildKana: w.kana };
  }
  if (tokenSurfaceMap.has(w.id)) {
    const tok = tokenSurfaceMap.get(w.id);
    return { ...w, buildSurface: tok.surface, buildKana: tok.kana };
  }
  if (w.pos === 'ichidan' || w.pos === 'godan' || w.pos === 'irregular') {
    const pol = conjugateEnginePolite(w, 'plain');
    if (pol) return { ...w, buildSurface: pol.jp, buildKana: pol.kana };
  }
  return { ...w, buildSurface: w.kanji, buildKana: w.kana };
}

function buildWeaverPuzzleFromClause(cl, pool, allDictionary, polite = false) {
  const buildTokens = polite && Array.isArray(cl.politeTokens) ? cl.politeTokens : cl.tokens;
  const tokenSurfaceMap = new Map();
  for (const t of buildTokens) {
    if (t.word) tokenSurfaceMap.set(t.word.id, t);
  }
  const requiredWords = buildTokens.filter(t => t.word).map(t => t.word);
  const wordTileMap = new Map();
  for (const w of requiredWords) wordTileMap.set(w.id, w);
  for (const w of shuffle([...pool, ...allDictionary.slice(0, 35)])) {
    if (wordTileMap.size >= 6) break;
    if (!wordTileMap.has(w.id) && w.pos !== 'adverb' && !INTERROGATIVES.has(w.kana)) {
      wordTileMap.set(w.id, w);
    }
  }
  const decoratedTiles = [...wordTileMap.values()].map(w => decorateWeaverWordTile(w, polite, tokenSurfaceMap));
  return {
    register: polite ? 'polite' : 'plain',
    english: cl.english,
    lesson: cl.lesson,
    spotlightContext: cl.spotlightContext || null,
    explanation: cl.explanation,
    politeExplanation: cl.politeExplanation || buildPoliteClauseExplanation(cl.explanation, cl.tokens, cl.politeTokens),
    fullJp: cl.fullJp,
    fullKana: cl.fullKana,
    politeJp: cl.politeJp,
    politeKana: cl.politeKana,
    cars: cl.cars,
    politeCars: cl.politeCars,
    tokens: cl.tokens,
    politeTokens: cl.politeTokens,
    buildTokens,
    expectedSequence: buildTokens.map(t => t.surface),
    wordTiles: shuffle(decoratedTiles),
    particles: buildParticleDockForClause(buildTokens, polite)
  };
}

function buildFallbackWeaverClause(pool, allDictionary) {
  const universe = [...pool, ...allDictionary.slice(0, 60)];
  const cafe = universe.find(w => w.kana === 'カフェ') || universe.find(w => w.kana === 'いえ') || universe[21];
  const book = universe.find(w => w.kana === 'ほん') || universe[11];
  const readV = universe.find(w => w.kana === 'よむ') || universe[18];
  const cafeGloss = getGloss(cafe);
  const bookGloss = getGloss(book);
  const locPhrase = formatEnLocation(cafe);
  const tokens = [
    { word: cafe, surface: cafe.kanji, kana: cafe.kana, role: 'car', gloss: cafeGloss },
    { surface: 'で', kana: 'で', role: 'particle', gloss: 'arena' },
    { word: book, surface: book.kanji, kana: book.kana, role: 'car', gloss: bookGloss },
    { surface: 'を', kana: 'を', role: 'particle', gloss: 'target' },
    { word: readV, surface: readV.kanji, kana: readV.kana, role: 'engine', gloss: readV.meaning }
  ];
  const politeTokens = toPoliteTokens(tokens, readV, 'plain');
  const cars = [
    { kind: 'ghost', jp: '∅ が', kana: '', gloss: 'implied subject (I)' },
    { kind: 'car', jp: `${cafe.kanji} で`, kana: `${cafe.kana}で`, gloss: `${locPhrase} [arena]` },
    { kind: 'car', jp: `${book.kanji} を`, kana: `${book.kana}を`, gloss: `${bookGloss} [target]` },
    { kind: 'engine', jp: readV.kanji, kana: readV.kana, gloss: `${readV.meaning} [engine]` }
  ];
  const politeCars = toPoliteCars(cars, readV, 'plain');
  return {
    kind: 'particle',
    lesson: 6,
    english: `I read ${formatEnNounPhrase(book, 'indef')} ${locPhrase}.`,
    explanation: `${cafe.kanji}で (arena) + ${book.kanji}を (target) + ${readV.kanji} (engine).`,
    politeExplanation: buildPoliteClauseExplanation(`${cafe.kanji}で (arena) + ${book.kanji}を (target) + ${readV.kanji} (engine).`, tokens, politeTokens),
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

function splitTokenGroups(tokens) {
  let bodyEnd = tokens.length - 1;
  let engineGroup = [tokens[tokens.length - 1]];

  if ((engineGroup[0]?.surface === 'だ' || engineGroup[0]?.surface === 'です') && tokens.length >= 2 && !ALL_PARTICLES.has(tokens[tokens.length - 2].surface)) {
    engineGroup = [tokens[tokens.length - 2], tokens[tokens.length - 1]];
    bodyEnd = tokens.length - 2;
  }

  const body = tokens.slice(0, bodyEnd);
  const carriages = [];
  let cur = [];

  for (let i = 0; i < body.length; i++) {
    const tok = body[i];
    cur.push(tok);
    if (ALL_PARTICLES.has(tok.surface)) {
      if (tok.surface === 'の' && i + 1 < body.length) continue;
      if (tok.surface === 'を' && i + 2 < body.length && body[i + 2].surface === 'の') continue;
      carriages.push(cur);
      cur = [];
    } else {
      const next = body[i + 1];
      if (!next || !ALL_PARTICLES.has(next.surface)) {
        carriages.push(cur);
        cur = [];
      }
    }
  }
  if (cur.length) carriages.push(cur);
  return { carriages, engineGroup };
}

export function getNextWeaverHint(placedItems, puzzle) {
  if (!puzzle || !Array.isArray(puzzle.tokens) || !puzzle.tokens.length) {
    return { token: null, mismatch: false };
  }
  const { carriages, engineGroup } = splitTokenGroups(puzzle.buildTokens || puzzle.tokens);
  const remaining = [...carriages];
  const placedSurfs = (placedItems || []).map(p => p.surface);

  const carKey = (arr) => arr.join('|');
  const normKey = (arr) => arr.join('|').replace(/\|は$/, '|が');

  let i = 0;
  while (i < placedSurfs.length) {
    let matchedIdx = -1;
    let matchedLen = 0;
    for (let c = 0; c < remaining.length; c++) {
      const targetSurfs = remaining[c].map(t => t.surface);
      if (i + targetSurfs.length <= placedSurfs.length) {
        const slice = placedSurfs.slice(i, i + targetSurfs.length);
        if (carKey(slice) === carKey(targetSurfs) || normKey(slice) === normKey(targetSurfs)) {
          matchedIdx = c;
          matchedLen = targetSurfs.length;
          break;
        }
      }
    }
    if (matchedIdx !== -1) {
      remaining.splice(matchedIdx, 1);
      i += matchedLen;
      continue;
    }

    const tail = placedSurfs.slice(i);
    for (let c = 0; c < remaining.length; c++) {
      const targetSurfs = remaining[c].map(t => t.surface);
      if (tail.length < targetSurfs.length && tail.every((s, idx) => s === targetSurfs[idx])) {
        return { token: remaining[c][tail.length], mismatch: false };
      }
    }
    if (remaining.length === 0) {
      const engSurfs = engineGroup.map(t => t.surface);
      if (tail.length < engSurfs.length && tail.every((s, idx) => s === engSurfs[idx])) {
        return { token: engineGroup[tail.length], mismatch: false };
      }
    }

    return { token: null, mismatch: true };
  }

  if (remaining.length > 0) {
    return { token: remaining[0][0], mismatch: false };
  }
  return { token: engineGroup[0] || null, mismatch: false };
}

export function buildVerbShiftChoices(word, targetForm, polite = false) {
  const correct = conjugateVerb(word, targetForm, polite);
  if (!correct) return null;

  const surface = word.kanji || word.kana;
  const kana = word.kana || '';
  const base = surface.slice(0, -1);
  const kLast = kana.slice(-1);
  const distractors = new Set();

  const addCand = (str) => {
    if (str && str !== correct.jp && !distractors.has(str)) {
      distractors.add(str);
    }
  };

  for (const f of ['negative', 'past', 'te_iru', 'potential', 'conditional', 'te_miru', 'tai', 'plain']) {
    if (f === targetForm) continue;
    const alt = conjugateVerb(word, f, polite);
    if (alt) addCand(alt.jp);
  }

  if (word.pos === 'godan') {
    const aChar = GODAN_A[kLast] || '';
    const iChar = GODAN_I[kLast] || '';
    const eChar = GODAN_E[kLast] || '';
    if (targetForm === 'negative') {
      addCand(polite ? base + aChar + 'ません' : base + 'ない');
      addCand(polite ? base + 'ません' : base + iChar + 'ない');
      addCand(polite ? base + eChar + 'ません' : base + eChar + 'ない');
    } else if (targetForm === 'past') {
      addCand(polite ? base + aChar + 'ました' : base + 'た');
      addCand(polite ? base + 'ました' : base + iChar + 'た');
      addCand(base + 'いた');
      addCand(base + 'んだ');
      addCand(base + 'った');
    } else if (targetForm === 'te_iru') {
      addCand(base + (polite ? 'ています' : 'ている'));
      addCand(base + (polite ? 'んでいます' : 'んでいる'));
      addCand(base + (polite ? 'いています' : 'いている'));
      addCand(base + (polite ? 'っています' : 'っている'));
    } else if (targetForm === 'potential') {
      addCand(base + (polite ? 'られます' : 'られる'));
      addCand(base + aChar + (polite ? 'ます' : 'る'));
      addCand(base + iChar + (polite ? 'ます' : 'る'));
    } else if (targetForm === 'conditional') {
      addCand(base + 'たら');
      addCand(base + 'んだら');
      addCand(base + 'いたら');
      addCand(base + 'ったら');
    } else if (targetForm === 'te_miru') {
      addCand(base + (polite ? 'てみます' : 'てみる'));
      addCand(base + (polite ? 'んでみます' : 'んでみる'));
      addCand(base + (polite ? 'いてみます' : 'いてみる'));
      addCand(base + (polite ? 'ってみます' : 'ってみる'));
    }
  } else if (word.pos === 'ichidan') {
    if (targetForm === 'negative') {
      addCand(polite ? base + 'りません' : base + 'らない');
      addCand(base + 'れない');
    } else if (targetForm === 'past') {
      addCand(polite ? base + 'りました' : base + 'った');
      addCand(base + 'んだ');
    } else if (targetForm === 'te_iru') {
      addCand(base + (polite ? 'っています' : 'っている'));
      addCand(base + (polite ? 'んでいます' : 'んでいる'));
    } else if (targetForm === 'potential') {
      addCand(base + (polite ? 'れます' : 'える'));
      addCand(base + (polite ? 'ります' : 'る'));
    }
  } else if (word.pos === 'irregular') {
    if (kana === 'する' || (kana.endsWith('する') && surface.endsWith('する'))) {
      const pre = surface.slice(0, -2);
      [`${pre}すない`, `${pre}すた`, `${pre}すている`, `${pre}すれる`, `${pre}します`, `${pre}しません`, `${pre}しました`].forEach(addCand);
    } else if (kana === 'くる' || kana.endsWith('くる')) {
      const pre = surface.slice(0, -2);
      [`${pre}来ない`, `${pre}来った`, `${pre}来ている`, `${pre}来れる`, `${pre}来ます`, `${pre}来ません`, `${pre}来ました`].forEach(addCand);
    }
  }

  const traps = [...distractors].slice(0, 3);
  while (traps.length < 3) {
    const pad = base + ['ない', 'た', 'ている', 'れる'][traps.length];
    if (pad !== correct.jp && !traps.includes(pad)) traps.push(pad);
    else traps.push(surface + '・');
  }

  return {
    correct,
    choices: shuffle([correct.jp, ...traps.slice(0, 3)])
  };
}

export function buildSlicerPuzzle(pool, allDictionary, { polite = false, kanaOnly = false } = {}) {
  let puzzle = null;
  let groups = null;

  for (let tries = 0; tries < 8; tries++) {
    const cand = buildWeaverPuzzle(pool, allDictionary);
    const tokList = polite && cand.politeTokens?.length ? cand.politeTokens : cand.tokens;
    const { carriages, engineGroup } = splitTokenGroups(tokList);
    const allGroups = [...carriages, engineGroup].filter(g => g && g.length > 0);
    if (allGroups.length >= 2) {
      puzzle = cand;
      groups = allGroups;
      break;
    }
  }

  if (!puzzle || !groups) {
    puzzle = buildFallbackWeaverClause(pool, allDictionary);
    const tokList = polite && puzzle.politeTokens?.length ? puzzle.politeTokens : puzzle.tokens;
    const { carriages, engineGroup } = splitTokenGroups(tokList);
    groups = [...carriages, engineGroup].filter(g => g && g.length > 0);
  }

  const chunks = groups.map((grp, idx) => {
    const isEngine = idx === groups.length - 1;
    const hasTopic = grp.some(t => t.surface === 'は');
    const surface = grp.map(t => (kanaOnly ? (t.kana || t.surface) : t.surface)).join('');
    const kana = grp.map(t => t.kana || t.surface).join('');
    const gloss = grp.map(t => t.gloss || t.word?.meaning || '').filter(Boolean).join(' · ');
    const kind = isEngine ? 'engine' : (hasTopic ? 'flag' : 'car');
    return { surface, kana, gloss, kind };
  });

  const unspaced = chunks.map(c => c.surface).join('');
  const chars = [...unspaced];
  const cutIndices = [];
  let cursor = 0;
  for (let i = 0; i < chunks.length - 1; i++) {
    cursor += [...chunks[i].surface].length;
    cutIndices.push(cursor);
  }

  const tokList = polite && puzzle.politeTokens?.length ? puzzle.politeTokens : puzzle.tokens;
  const words = tokList.filter(t => t.word).map(t => t.word);

  return {
    english: puzzle.english,
    lesson: puzzle.lesson,
    explanation: puzzle.explanation,
    spokenKana: polite ? (puzzle.politeKana || puzzle.fullKana) : puzzle.fullKana,
    unspaced,
    chars,
    cutIndices,
    chunks,
    words,
    polite
  };
}

// =========================================================================
// v0.4.0: SWITCHYARD — Interleaved Minimal-Pair Contrast & Circuit-Debug Game
// =========================================================================

export const SWITCHYARD_FAMILIES = [
  { id: 'all', label: 'All · Interleaved' },
  { id: 'ni_de', label: 'に vs で' },
  { id: 'aru_iru', label: 'ある vs いる' },
  { id: 'wa_ga', label: 'は vs が / も' },
  { id: 'ga_wo', label: 'が vs を · 自他' },
  { id: 'adj_copula', label: 'い-Adj & だ' },
  { id: 'engine_shift', label: 'Engine Shift' },
  { id: 'questions', label: 'Questions · こそあど' }
];

function makeSwitchChoice(surface, kana, label, isDeletion = false) {
  return { surface, kana: kana || surface, label: label || surface, isDeletion };
}

function finalizeSwitchyardPuzzle(spec, kanaOnly = false) {
  const renderTok = (t) => ({
    ...t,
    display: kanaOnly ? (t.kana || t.surface) : t.surface
  });
  const tokens = spec.tokens.map(renderTok);
  const fixedTokens = spec.fixedTokens.map(renderTok);
  const beforeJp = tokens.map(t => t.display).join(' ');
  const beforeKana = tokens.map(t => t.kana || t.surface).join('');
  const afterJp = fixedTokens.map(t => t.display).join(' ');
  const afterKana = fixedTokens.map(t => t.kana || t.surface).join('');
  const choices = shuffle(spec.choices).map(c => ({
    ...c,
    display: c.isDeletion ? c.label : (kanaOnly ? (c.kana || c.surface) : c.surface)
  }));
  const answer = {
    ...spec.answer,
    display: spec.answer.isDeletion ? spec.answer.label : (kanaOnly ? (spec.answer.kana || spec.answer.surface) : spec.answer.surface)
  };
  const words = [];
  const seenW = new Set();
  for (const t of [...tokens, ...fixedTokens]) {
    if (t.word && t.word.id && !seenW.has(t.word.id)) {
      seenW.add(t.word.id);
      words.push(t.word);
    }
  }
  return {
    ...spec,
    tokens,
    fixedTokens,
    beforeJp,
    beforeKana,
    afterJp,
    afterKana,
    choices,
    answer,
    words
  };
}

export function buildSwitchyardPuzzle(pool, allDictionary, { polite = false, kanaOnly = false, family = 'all', lastFamily = null } = {}) {
  const universe = [...(pool || []), ...(allDictionary || []).slice(0, 140)];
  const findM = (fn) => {
    const pHit = (pool || []).filter(fn);
    if (pHit.length) return pick(pHit);
    const uHit = universe.filter(fn);
    if (uHit.length) return pick(uHit);
    return pick((allDictionary || []).filter(fn));
  };
  const byKana = (k) => universe.find(w => w.kana === k) || (allDictionary || []).find(w => w.kana === k);
  const vTok = (verb, form = 'plain') => {
    const c = conjugateVerb(verb, form, polite);
    return {
      word: verb,
      surface: c ? c.jp : verb.kanji,
      kana: c ? c.kana : verb.kana,
      role: 'engine',
      gloss: getGloss(verb)
    };
  };
  const nTok = (w, role = 'car') => ({
    word: w,
    surface: w.kanji,
    kana: w.kana,
    role,
    gloss: getGloss(w)
  });
  const pTok = (p, gloss = 'particle') => ({
    surface: p,
    kana: p,
    role: 'particle',
    gloss
  });

  const builders = {
    ni_de: () => {
      const variant = pick(['arena_read', 'arena_buy', 'exist_pin', 'dest_pin']);
      if (variant === 'arena_read') {
        const place = findM(isReadArena) || byKana('カフェ') || byKana('いえ');
        const book = findM(isReadable) || byKana('ほん');
        const readV = byKana('よむ');
        if (!place || !book || !readV) return null;
        const vt = vTok(readV, 'plain');
        const loc = formatEnLocation(place);
        return {
          kind: 'fault',
          family: 'ni_de',
          familyLabel: 'に vs で · Arena/Pinpoint',
          badge: 'Signal Fault',
          lesson: 6,
          contextCue: 'Action unfolding inside a place boundary',
          beforeEnglish: null,
          targetEnglish: `I read ${formatEnNounPhrase(book, 'indef')} ${loc}.`,
          prompt: 'One bolt on this track breaks the grammar. Tap the faulty bolt, then flip it.',
          tokens: [nTok(place), pTok('に', 'pinpoint'), nTok(book), pTok('を', 'target'), vt],
          fixedTokens: [nTok(place), pTok('で', 'arena'), nTok(book), pTok('を', 'target'), vt],
          faultIndex: 1,
          answer: makeSwitchChoice('で', 'で', 'で · action arena'),
          choices: [
            makeSwitchChoice('で', 'で', 'で · action arena'),
            makeSwitchChoice('を', 'を', 'を · direct target'),
            makeSwitchChoice('が', 'が', 'が · subject')
          ],
          deltaSummary: `Reading (${readV.kanji}) is an active event unfolding inside ${place.kanji}, so the arena marker must be で (not pinpoint に).`
        };
      }
      if (variant === 'arena_buy') {
        const shop = findM(isShopPlace) || byKana('みせ');
        const item = findM(isBuyableObject) || byKana('ほん');
        const buyV = byKana('かう');
        if (!shop || !item || !buyV) return null;
        const vt = vTok(buyV, 'plain');
        const loc = formatEnLocation(shop);
        return {
          kind: 'fault',
          family: 'ni_de',
          familyLabel: 'に vs で · Arena/Pinpoint',
          badge: 'Signal Fault',
          lesson: 6,
          contextCue: 'Active shopping event inside a store',
          beforeEnglish: null,
          targetEnglish: `I buy ${formatEnNounPhrase(item, 'indef')} ${loc}.`,
          prompt: 'Locate the mismatched particle bolt on this track and switch it.',
          tokens: [nTok(shop), pTok('に', 'pinpoint'), nTok(item), pTok('を', 'target'), vt],
          fixedTokens: [nTok(shop), pTok('で', 'arena'), nTok(item), pTok('を', 'target'), vt],
          faultIndex: 1,
          answer: makeSwitchChoice('で', 'で', 'で · action arena'),
          choices: [
            makeSwitchChoice('で', 'で', 'で · action arena'),
            makeSwitchChoice('は', 'は', 'は · topic flag'),
            makeSwitchChoice('の', 'の', 'の · modifier')
          ],
          deltaSummary: `Buying (${buyV.kanji}) happens actively inside ${shop.kanji}, which requires arena marker で rather than static に.`
        };
      }
      if (variant === 'exist_pin') {
        const room = findM(isRoomExistPlace) || byKana('へや') || byKana('いえ');
        const item = findM(isExistableInRoom) || byKana('ほん');
        const existV = byKana('ある');
        if (!room || !item || !existV) return null;
        const vt = vTok(existV, 'plain');
        const isPl = getSem(item)?.article === 'plural';
        return {
          kind: 'fault',
          family: 'ni_de',
          familyLabel: 'に vs で · Arena/Pinpoint',
          badge: 'Signal Fault',
          lesson: 5,
          contextCue: 'Static existence (no action happening)',
          beforeEnglish: null,
          targetEnglish: `There ${isPl ? 'are' : 'is'} ${formatEnNounPhrase(item, 'indef')} ${formatEnLocation(room, 'in')}.`,
          prompt: 'Static existence uses a pinpoint, not an action arena. Tap the faulty bolt.',
          tokens: [nTok(room), pTok('で', 'arena'), nTok(item), pTok('が', 'subject'), vt],
          fixedTokens: [nTok(room), pTok('に', 'pinpoint'), nTok(item), pTok('が', 'subject'), vt],
          faultIndex: 1,
          answer: makeSwitchChoice('に', 'に', 'に · static pinpoint'),
          choices: [
            makeSwitchChoice('に', 'に', 'に · static pinpoint'),
            makeSwitchChoice('を', 'を', 'を · direct target'),
            makeSwitchChoice('の', 'の', 'の · modifier')
          ],
          deltaSummary: `Static existence (${existV.kanji}) pins location with に — never で, because nothing is being actively performed.`
        };
      }
      const dest = findM(isRealDestPlace) || byKana('えき');
      const goV = byKana('いく');
      if (!dest || !goV) return null;
      const vt = vTok(goV, 'plain');
      return {
        kind: 'fault',
        family: 'ni_de',
        familyLabel: 'に vs で · Arena/Pinpoint',
        badge: 'Signal Fault',
        lesson: 5,
        contextCue: 'Pinpoint destination of motion',
        beforeEnglish: null,
        targetEnglish: `I'm going ${formatEnDest(dest)}.`,
        prompt: 'Motion toward a destination needs a pinpoint bolt. Find and flip the fault.',
        tokens: [nTok(dest), pTok('で', 'arena'), vt],
        fixedTokens: [nTok(dest), pTok('に', 'pinpoint'), vt],
        faultIndex: 1,
        answer: makeSwitchChoice('に', 'に', 'に · destination'),
        choices: [
          makeSwitchChoice('に', 'に', 'に · destination'),
          makeSwitchChoice('を', 'を', 'を · direct target'),
          makeSwitchChoice('が', 'が', 'が · subject')
        ],
        deltaSummary: `${goV.kanji} points at a destination (${dest.kanji}), so it locks onto pinpoint に instead of action-arena で.`
      };
    },

    aru_iru: () => {
      const room = findM(isRoomExistPlace) || byKana('へや') || byKana('いえ');
      const aruV = byKana('ある');
      const iruV = byKana('いる');
      const suruV = byKana('する');
      const miruV = byKana('みる');
      if (!room || !aruV || !iruV) return null;
      const aruTok = vTok(aruV, 'plain');
      const iruTok = vTok(iruV, 'plain');
      const suruTok = suruV ? vTok(suruV, 'plain') : null;
      const miruTok = miruV ? vTok(miruV, 'plain') : null;

      if (Math.random() < 0.55) {
        const living = findM(w => isAnimalSubject(w) || (isHumanSubject(w) && w.kana !== 'わたし')) || byKana('ねこ');
        if (!living) return null;
        return {
          kind: 'fault',
          family: 'aru_iru',
          familyLabel: 'ある vs いる · Existence',
          badge: 'Signal Fault',
          lesson: 5,
          contextCue: 'Living / animate existence engine',
          beforeEnglish: null,
          targetEnglish: `There is ${formatEnNounPhrase(living, 'indef')} ${formatEnLocation(room, 'in')}.`,
          prompt: 'The cargo is a living being, but the existence engine is mismatched. Tap & fix it.',
          tokens: [nTok(room), pTok('に', 'pinpoint'), nTok(living), pTok('が', 'subject'), aruTok],
          fixedTokens: [nTok(room), pTok('に', 'pinpoint'), nTok(living), pTok('が', 'subject'), iruTok],
          faultIndex: 4,
          answer: makeSwitchChoice(iruTok.surface, iruTok.kana, `${iruTok.surface} · living exists`),
          choices: [
            makeSwitchChoice(iruTok.surface, iruTok.kana, `${iruTok.surface} · living exists`),
            ...(miruTok ? [makeSwitchChoice(miruTok.surface, miruTok.kana, `${miruTok.surface} · sees`)] : []),
            ...(suruTok ? [makeSwitchChoice(suruTok.surface, suruTok.kana, `${suruTok.surface} · does`)] : [])
          ],
          deltaSummary: `${living.kanji} is animate (living), so existence requires ${iruTok.surface} — never inanimate ${aruTok.surface}.`
        };
      }
      const item = findM(isExistableInRoom) || byKana('ほん');
      if (!item) return null;
      const isPl = getSem(item)?.article === 'plural';
      return {
        kind: 'fault',
        family: 'aru_iru',
        familyLabel: 'ある vs いる · Existence',
        badge: 'Signal Fault',
        lesson: 5,
        contextCue: 'Inanimate object existence engine',
        beforeEnglish: null,
        targetEnglish: `There ${isPl ? 'are' : 'is'} ${formatEnNounPhrase(item, 'indef')} ${formatEnLocation(room, 'in')}.`,
        prompt: 'The cargo is an inanimate object, but the engine expects a living being. Fix it.',
        tokens: [nTok(room), pTok('に', 'pinpoint'), nTok(item), pTok('が', 'subject'), iruTok],
        fixedTokens: [nTok(room), pTok('に', 'pinpoint'), nTok(item), pTok('が', 'subject'), aruTok],
        faultIndex: 4,
        answer: makeSwitchChoice(aruTok.surface, aruTok.kana, `${aruTok.surface} · thing exists`),
        choices: [
          makeSwitchChoice(aruTok.surface, aruTok.kana, `${aruTok.surface} · thing exists`),
          ...(miruTok ? [makeSwitchChoice(miruTok.surface, miruTok.kana, `${miruTok.surface} · sees`)] : []),
          ...(suruTok ? [makeSwitchChoice(suruTok.surface, suruTok.kana, `${suruTok.surface} · does`)] : [])
        ],
        deltaSummary: `${item.kanji} is inanimate, so existence locks onto ${aruTok.surface} rather than living-thing ${iruTok.surface}.`
      };
    },

    wa_ga: () => {
      const subj = findM(w => isHumanSubject(w) && w.kana !== 'わたし') || byKana('ともだち') || byKana('ねこ');
      const isDrink = Math.random() < 0.5;
      const item = isDrink ? (findM(isDrinkable) || byKana('コーヒー')) : (findM(isEdible) || byKana('パン'));
      const verb = byKana(isDrink ? 'のむ' : 'たべる');
      if (!subj || !item || !verb) return null;
      const vt = vTok(verb, 'plain');
      const subjStr = formatEnSubject(subj);
      const vBase = getVerbBase(verb);
      const v3 = subjStr === 'I' ? vBase : thirdPersonVerb(vBase);
      const itemNp = formatEnNounPhrase(item, 'indef');
      const variant = pick(['wa_to_ga', 'ga_to_wa', 'wa_to_mo']);

      if (variant === 'wa_to_ga') {
        return {
          kind: 'shift',
          family: 'wa_ga',
          familyLabel: 'は vs が / も · Spotlight',
          badge: 'Meaning Shift',
          lesson: 3,
          contextCue: `New context: Answering "WHO ${thirdPersonVerb(vBase)} ${itemNp}?" ← spotlight backward`,
          beforeEnglish: `As for ${subjStr.toLowerCase()}, they ${vBase} ${itemNp}.`,
          targetEnglish: `${subjStr.toUpperCase()} ${v3} ${itemNp} (identifying who).`,
          prompt: 'Flip the spotlight backward onto the doer. Tap the bolt that must shift.',
          tokens: [nTok(subj), pTok('は', 'topic flag'), nTok(item), pTok('を', 'target'), vt],
          fixedTokens: [nTok(subj), pTok('が', 'subject'), nTok(item), pTok('を', 'target'), vt],
          faultIndex: 1,
          answer: makeSwitchChoice('が', 'が', 'が · spotlight backward'),
          choices: [
            makeSwitchChoice('が', 'が', 'が · spotlight backward'),
            makeSwitchChoice('も', 'も', 'も · also / too'),
            makeSwitchChoice('を', 'を', 'を · direct target')
          ],
          deltaSummary: `Switching は → が pulls the spotlight backward onto ${subj.kanji} to answer "Who?" rather than setting a general topic.`
        };
      }
      if (variant === 'ga_to_wa') {
        return {
          kind: 'shift',
          family: 'wa_ga',
          familyLabel: 'は vs が / も · Spotlight',
          badge: 'Meaning Shift',
          lesson: 3,
          contextCue: `New context: General statement about ${subjStr.toLowerCase()} → spotlight forward`,
          beforeEnglish: `${subjStr.toUpperCase()} ${v3} ${itemNp} (identifying who).`,
          targetEnglish: `As for ${subjStr.toLowerCase()}, ${subjStr === 'I' ? 'I' : subjStr.toLowerCase()} ${v3} ${itemNp}.`,
          prompt: 'Shift the spotlight forward onto what happens next. Tap the bolt to flip.',
          tokens: [nTok(subj), pTok('が', 'subject'), nTok(item), pTok('を', 'target'), vt],
          fixedTokens: [nTok(subj), pTok('は', 'topic flag'), nTok(item), pTok('を', 'target'), vt],
          faultIndex: 1,
          answer: makeSwitchChoice('は', 'は', 'は · topic flag'),
          choices: [
            makeSwitchChoice('は', 'は', 'は · topic flag'),
            makeSwitchChoice('も', 'も', 'も · also / too'),
            makeSwitchChoice('に', 'に', 'に · pinpoint')
          ],
          deltaSummary: `Switching が → は turns ${subj.kanji} into the outer topic banner so the spotlight lands forward on ${item.kanji}を${vt.surface}.`
        };
      }
      return {
        kind: 'shift',
        family: 'wa_ga',
        familyLabel: 'は vs が / も · Spotlight',
        badge: 'Meaning Shift',
        lesson: 14,
        contextCue: 'Inclusive shift ("also / too")',
        beforeEnglish: `${subjStr} ${v3} ${itemNp}.`,
        targetEnglish: `${subjStr} ALSO ${v3} ${itemNp}.`,
        prompt: 'Make this an inclusive "ALSO" statement with one bolt switch.',
        tokens: [nTok(subj), pTok('は', 'topic flag'), nTok(item), pTok('を', 'target'), vt],
        fixedTokens: [nTok(subj), pTok('も', 'also'), nTok(item), pTok('を', 'target'), vt],
        faultIndex: 1,
        answer: makeSwitchChoice('も', 'も', 'も · also / too'),
        choices: [
          makeSwitchChoice('も', 'も', 'も · also / too'),
          makeSwitchChoice('が', 'が', 'が · subject'),
          makeSwitchChoice('と', 'と', 'と · and')
        ],
        deltaSummary: `も ("also / too") replaces は or が directly in a single slot without stacking.`
      };
    },

    ga_wo: () => {
      const variant = pick(['obj_ga_to_wo', 'exist_wo_to_ga', 'intrans_stop', 'trans_stop']);
      if (variant === 'intrans_stop' || variant === 'trans_stop') {
        const car = byKana('くるま');
        const stopIn = byKana('とまる');
        const stopTr = byKana('とめる');
        if (car && stopIn && stopTr) {
          const inTok = vTok(stopIn, 'plain');
          const trTok = vTok(stopTr, 'plain');
          if (variant === 'intrans_stop') {
            return {
              kind: 'fault',
              family: 'ga_wo',
              familyLabel: 'が vs を · Role & Agency',
              badge: 'Signal Fault',
              lesson: 20,
              contextCue: 'Intransitive self-move engine (止まる)',
              beforeEnglish: null,
              targetEnglish: 'The car stops (on its own).',
              prompt: 'This self-move engine cannot take a direct-target を bolt. Locate & fix the fault.',
              tokens: [nTok(car), pTok('を', 'target'), inTok],
              fixedTokens: [nTok(car), pTok('が', 'subject'), inTok],
              faultIndex: 1,
              answer: makeSwitchChoice('が', 'が', 'が · self-move subject'),
              choices: [
                makeSwitchChoice('が', 'が', 'が · self-move subject'),
                makeSwitchChoice('に', 'に', 'に · pinpoint'),
                makeSwitchChoice('で', 'で', 'で · arena')
              ],
              deltaSummary: `${stopIn.kanji} is intransitive (the car itself stops), so ${car.kanji} must be the subject with が, not target を.`
            };
          }
          const openV = byKana('あける');
          const miruV = byKana('みる');
          const altTok = openV ? vTok(openV, 'plain') : (miruV ? vTok(miruV, 'plain') : null);
          return {
            kind: 'fault',
            family: 'ga_wo',
            familyLabel: 'が vs を · Role & Agency',
            badge: 'Signal Fault',
            lesson: 20,
            contextCue: 'Transitive agency (someone acts on 車)',
            beforeEnglish: null,
            targetEnglish: 'I stop the car.',
            prompt: '車 is already marked as the target (を), so the engine must be transitive. Fix the bolt.',
            tokens: [nTok(car), pTok('を', 'target'), inTok],
            fixedTokens: [nTok(car), pTok('を', 'target'), trTok],
            faultIndex: 2,
            answer: makeSwitchChoice(trTok.surface, trTok.kana, `${trTok.surface} · stop something`),
            choices: [
              makeSwitchChoice(trTok.surface, trTok.kana, `${trTok.surface} · stop something`),
              ...(altTok ? [makeSwitchChoice(altTok.surface, altTok.kana, `${altTok.surface} · ${getGloss(altTok.word)}`)] : [])
            ],
            deltaSummary: `When 車 takes を ("stop the car"), you need transitive ${trTok.surface} (other-move) instead of intransitive ${inTok.surface}.`
          };
        }
      }
      if (variant === 'exist_wo_to_ga') {
        const room = findM(isRoomExistPlace) || byKana('へや') || byKana('いえ');
        const item = findM(isExistableInRoom) || byKana('ほん');
        const aruV = byKana('ある');
        if (!room || !item || !aruV) return null;
        const vt = vTok(aruV, 'plain');
        const isPl = getSem(item)?.article === 'plural';
        return {
          kind: 'fault',
          family: 'ga_wo',
          familyLabel: 'が vs を · Role & Agency',
          badge: 'Signal Fault',
          lesson: 1,
          contextCue: 'Existence engine takes a subject (が), never を',
          beforeEnglish: null,
          targetEnglish: `There ${isPl ? 'are' : 'is'} ${formatEnNounPhrase(item, 'indef')} ${formatEnLocation(room, 'in')}.`,
          prompt: 'Existence is not an action done to an object. Tap & fix the broken particle bolt.',
          tokens: [nTok(room), pTok('に', 'pinpoint'), nTok(item), pTok('を', 'target'), vt],
          fixedTokens: [nTok(room), pTok('に', 'pinpoint'), nTok(item), pTok('が', 'subject'), vt],
          faultIndex: 3,
          answer: makeSwitchChoice('が', 'が', 'が · existing subject'),
          choices: [
            makeSwitchChoice('が', 'が', 'が · existing subject'),
            makeSwitchChoice('で', 'で', 'で · arena'),
            makeSwitchChoice('に', 'に', 'に · pinpoint')
          ],
          deltaSummary: `${aruV.kanji} means "${item.kanji} exists", so ${item.kanji} is the grammatical subject (が), never a direct object (を).`
        };
      }
      const subj = byKana('わたし');
      const item = findM(isEdible) || byKana('パン');
      const eatV = byKana('たべる');
      if (!subj || !item || !eatV) return null;
      const vt = vTok(eatV, 'plain');
      return {
        kind: 'fault',
        family: 'ga_wo',
        familyLabel: 'が vs を · Role & Agency',
        badge: 'Signal Fault',
        lesson: 4,
        contextCue: 'Direct recipient of an active verb',
        beforeEnglish: null,
        targetEnglish: `I eat ${formatEnNounPhrase(item, 'indef')}.`,
        prompt: 'One particle bolt marks the food as the doer instead of the target. Find & flip it.',
        tokens: [nTok(subj), pTok('は', 'topic flag'), nTok(item), pTok('が', 'subject'), vt],
        fixedTokens: [nTok(subj), pTok('は', 'topic flag'), nTok(item), pTok('を', 'target'), vt],
        faultIndex: 3,
        answer: makeSwitchChoice('を', 'を', 'を · direct target'),
        choices: [
          makeSwitchChoice('を', 'を', 'を · direct target'),
          makeSwitchChoice('に', 'に', 'に · pinpoint'),
          makeSwitchChoice('で', 'で', 'で · arena')
        ],
        deltaSummary: `${item.kanji} is what gets eaten (not the one eating!), so it must connect to ${vt.surface} via target bolt を.`
      };
    },

    adj_copula: () => {
      if (!polite && Math.random() < 0.55) {
        const adj = findM(w => w.pos === 'i_adj' && ['food', 'quality', 'size', 'age', 'price'].includes(getSem(w)?.adjClass)) || byKana('おいしい');
        const thing = adj ? findM(w => isAdjCompatibleWithNoun(adj, w, { allowDemonstrative: false })) : null;
        if (adj && thing) {
          const ts = getSem(thing);
          const isPl = ts?.article === 'plural';
          const noThis = ts?.article === 'proper' || ts?.domain === 'language' || ts?.domain === 'time';
          const cg = ts.gloss.charAt(0).toUpperCase() + ts.gloss.slice(1);
          const targetEn = noThis
            ? `${cg} is ${getGloss(adj)}.`
            : (isPl ? `These ${ts.gloss} are ${getGloss(adj)}.` : `This ${ts.gloss} is ${getGloss(adj)}.`);
          return {
            kind: 'fault',
            family: 'adj_copula',
            familyLabel: 'い-Adj & だ · Engines',
            badge: 'Signal Fault',
            lesson: 8,
            contextCue: 'Cure Dolly Core #8 · Self-powered い-adjective',
            beforeEnglish: null,
            targetEnglish: targetEn,
            prompt: 'An extra bolt was illegally welded onto this い-adjective engine. Tap & remove it.',
            tokens: [nTok(thing), pTok('が', 'subject'), { word: adj, surface: adj.kanji, kana: adj.kana, role: 'engine', gloss: getGloss(adj) }, pTok('だ', 'copula')],
            fixedTokens: [nTok(thing), pTok('が', 'subject'), { word: adj, surface: adj.kanji, kana: adj.kana, role: 'engine', gloss: getGloss(adj) }],
            faultIndex: 3,
            answer: makeSwitchChoice('', '', '∅ Remove だ (self-powered)', true),
            choices: [
              makeSwitchChoice('', '', '∅ Remove だ (self-powered)', true),
              makeSwitchChoice('を', 'を', 'を · direct target'),
              makeSwitchChoice('に', 'に', 'に · pinpoint')
            ],
            deltaSummary: `True い-adjectives like ${adj.kanji} already carry "is" inside their final い — never attach だ to them.`
          };
        }
      }
      const kore = byKana('これ');
      const item = findM(isCopulaObject) || byKana('ほん');
      if (!kore || !item) return null;
      const isPl = getSem(item)?.article === 'plural';
      const np = formatEnNounPhrase(item, 'indef');
      const posCop = polite ? pTok('です', 'is [everyday]') : pTok('だ', 'is [copula]');
      const negCop = polite ? pTok('じゃないです', 'is not [everyday]') : pTok('じゃない', 'is not [neg]');
      const pastCop = polite ? makeSwitchChoice('でした', 'でした', 'でした · was') : makeSwitchChoice('だった', 'だった', 'だった · was');
      return {
        kind: 'shift',
        family: 'adj_copula',
        familyLabel: 'い-Adj & だ · Engines',
        badge: 'Meaning Shift',
        lesson: 29,
        contextCue: 'Copula engine negation (Core #7 → #29)',
        beforeEnglish: `${isPl ? 'These are' : 'This is'} ${np}.`,
        targetEnglish: `${isPl ? 'These are' : 'This is'} NOT ${np}.`,
        prompt: 'Negate this noun identity engine by tapping and flipping one bolt.',
        tokens: [nTok(kore), pTok('は', 'topic flag'), nTok(item), posCop],
        fixedTokens: [nTok(kore), pTok('は', 'topic flag'), nTok(item), negCop],
        faultIndex: 3,
        answer: makeSwitchChoice(negCop.surface, negCop.kana, `${negCop.surface} · is not`),
        choices: [
          makeSwitchChoice(negCop.surface, negCop.kana, `${negCop.surface} · is not`),
          pastCop,
          makeSwitchChoice('から', 'から', 'から · because')
        ],
        deltaSummary: `Flipping ${posCop.surface} → ${negCop.surface} negates a Noun copula engine cleanly.`
      };
    },

    engine_shift: () => {
      const pairOptions = [
        { verb: byKana('のむ'), obj: findM(isDrinkable) || byKana('コーヒー') },
        { verb: byKana('たべる'), obj: findM(isEdible) || byKana('パン') },
        { verb: byKana('よむ'), obj: findM(isReadable) || byKana('ほん') },
        { verb: byKana('かう'), obj: findM(isBuyableObject) || byKana('ほん') }
      ].filter(p => p.verb && p.obj);
      const chosenPair = pick(pairOptions);
      if (!chosenPair) return null;
      const { verb, obj } = chosenPair;
      const timeW = findM(w => TIME_ANCHOR_KANA.has(w.kana)) || byKana('きょう');
      const targetForm = pick(['negative', 'past', 'te_iru', 'tai']);
      const plainTok = vTok(verb, 'plain');
      const targetConj = conjugateVerb(verb, targetForm, polite);
      if (!targetConj) return null;
      const shiftedTok = {
        word: verb,
        surface: targetConj.jp,
        kana: targetConj.kana,
        role: 'engine',
        gloss: getGloss(verb)
      };

      const vBase = getVerbBase(verb);
      const np = formatEnNounPhrase(obj, 'indef');
      const timeGloss = timeW ? getGloss(timeW) : 'today';
      const targetEnMap = {
        negative: `(${timeGloss}) I do NOT ${vBase} ${np}.`,
        past: `(${timeGloss}) I ${formatVerbPastEn(vBase)} ${np}.`,
        te_iru: `(${timeGloss}) I am ${formatVerbIngEn(vBase)} ${np}.`,
        tai: `(${timeGloss}) I WANT to ${vBase} ${np}.`
      };
      const formLabels = {
        negative: 'negative',
        past: 'past tense',
        te_iru: 'ongoing state',
        tai: 'desire (want to)'
      };

      const altForms = shuffle(['negative', 'past', 'te_iru', 'tai'].filter(f => f !== targetForm)).slice(0, 2);
      const choiceObjs = [makeSwitchChoice(shiftedTok.surface, shiftedTok.kana, `${shiftedTok.surface} · ${formLabels[targetForm]}`)];
      for (const af of altForms) {
        const ac = conjugateVerb(verb, af, polite);
        if (ac && ac.jp !== shiftedTok.surface && ac.jp !== plainTok.surface) {
          choiceObjs.push(makeSwitchChoice(ac.jp, ac.kana, `${ac.jp} · ${formLabels[af]}`));
        }
      }

      const preToks = timeW ? [nTok(timeW), nTok(obj), pTok('を', 'target')] : [nTok(obj), pTok('を', 'target')];
      return {
        kind: 'shift',
        family: 'engine_shift',
        familyLabel: `Engine Shift · ${formLabels[targetForm]}`,
        badge: 'Meaning Shift',
        lesson: targetConj.lesson || 10,
        contextCue: `Live sentence mutation (${polite ? 'Everyday · です/ます' : 'Casual · タメ口'})`,
        beforeEnglish: `(${timeGloss}) I ${vBase} ${np}.`,
        targetEnglish: targetEnMap[targetForm],
        prompt: 'Tap the sentence engine at the end of the train, then mutate it to match the shift.',
        tokens: [...preToks, plainTok],
        fixedTokens: [...preToks, shiftedTok],
        faultIndex: preToks.length,
        answer: choiceObjs[0],
        choices: choiceObjs,
        deltaSummary: `${plainTok.surface} → ${shiftedTok.surface}: ${targetConj.shift}.`
      };
    },

    questions: () => {
      const pairOptions = [
        { verb: byKana('のむ'), obj: findM(isDrinkable) || byKana('コーヒー') },
        { verb: byKana('たべる'), obj: findM(isEdible) || byKana('パン') },
        { verb: byKana('よむ'), obj: findM(isReadable) || byKana('ほん') }
      ].filter(p => p.verb && p.obj);
      const chosenPair = pick(pairOptions);
      if (!chosenPair) return null;
      const { verb, obj } = chosenPair;
      const vt = vTok(verb, 'plain');
      const vBase = getVerbBase(verb);
      const np = formatEnNounPhrase(obj, 'indef');
      const variant = pick(polite ? ['stmt_to_q', 'inplace_what', 'inplace_where', 'kono_vs_kore'] : ['stmt_to_q', 'casual_ka_trap', 'inplace_what', 'inplace_where', 'kono_vs_kore']);

      if (variant === 'kono_vs_kore') {
        const noun = findM(w => isReadable(w) || isBuyableObject(w)) || byKana('ほん');
        const adj = byKana('おもしろい') || byKana('いい') || byKana('あたらしい');
        if (noun && adj) {
          const nGloss = getGloss(noun);
          const aGloss = getGloss(adj);
          const isPl = getSem(noun)?.article === 'plural';
          const adjTok = polite
            ? { word: adj, surface: `${adj.kanji}です`, kana: `${adj.kana}です`, role: 'engine', gloss: aGloss }
            : { word: adj, surface: adj.kanji, kana: adj.kana, role: 'engine', gloss: aGloss };
          return {
            kind: 'fault',
            family: 'questions',
            familyLabel: 'こそあど · この vs これ',
            badge: 'Pointer Fault',
            lesson: 7,
            contextCue: 'Prenominal modifier (この + noun) vs standalone これ',
            beforeEnglish: null,
            targetEnglish: `${isPl ? 'These' : 'This'} ${nGloss} ${isPl ? 'are' : 'is'} ${aGloss}.`,
            prompt: 'これ stands alone — it cannot sit directly before a noun. Tap & flip the pointer bolt.',
            tokens: [{ surface: 'これ', kana: 'これ', role: 'car', gloss: 'this thing' }, nTok(noun), pTok('は', 'topic flag'), adjTok],
            fixedTokens: [{ surface: 'この', kana: 'この', role: 'car', gloss: 'this (+noun)' }, nTok(noun), pTok('は', 'topic flag'), adjTok],
            faultIndex: 0,
            answer: makeSwitchChoice('この', 'この', 'この · this (+ noun)'),
            choices: [
              makeSwitchChoice('この', 'この', 'この · this (+ noun)'),
              makeSwitchChoice('ここ', 'ここ', 'ここ · here (place)'),
              makeSwitchChoice('こう', 'こう', 'こう · like this (manner)')
            ],
            deltaSummary: `これ means "this thing" on its own. Directly in front of a noun (${noun.kanji}), switch to prenominal この (${noun.kanji}) — never これ${noun.kanji}.`
          };
        }
      }

      if (variant === 'casual_ka_trap' && !polite) {
        return {
          kind: 'fault',
          family: 'questions',
          familyLabel: 'Questions · か vs の？',
          badge: 'Register Fault',
          lesson: 13,
          contextCue: 'Friendly casual question (avoid rough タメ口 + か)',
          beforeEnglish: null,
          targetEnglish: `Are you going to ${vBase} ${np}? (friendly casual)`,
          prompt: 'Casual verb + か sounds gruff in タメ口. Tap the harsh question bolt & soften it.',
          tokens: [nTok(obj), pTok('を', 'target'), vt, pTok('か', 'rough Q')],
          fixedTokens: [nTok(obj), pTok('を', 'target'), vt, pTok('の？', 'casual Q')],
          faultIndex: 3,
          answer: makeSwitchChoice('の？', 'の', 'の？ · natural casual question'),
          choices: [
            makeSwitchChoice('の？', 'の', 'の？ · natural casual question'),
            makeSwitchChoice('だ', 'だ', 'だ · copula (invalid on verb)'),
            makeSwitchChoice('から', 'から', 'から · because')
          ],
          deltaSummary: `In casual speech (タメ口), attaching か directly to a root verb (${vt.surface}か) sounds blunt or gruff — use ${vt.surface}の？ (or Everyday ${conjugateVerb(verb, 'plain', true)?.jp || vt.surface}か？).`
        };
      }

      if (variant === 'inplace_where') {
        const place = findM(isReadArena) || byKana('カフェ') || byKana('いえ');
        const book = findM(isReadable) || byKana('ほん');
        const readV = byKana('よむ');
        if (place && book && readV) {
          const rvt = vTok(readV, 'plain');
          const qEnd = polite ? pTok('か？', 'everyday Q') : pTok('の？', 'casual Q');
          const bNp = formatEnNounPhrase(book, 'indef');
          const loc = formatEnLocation(place);
          return {
            kind: 'shift',
            family: 'questions',
            familyLabel: 'Questions · In-Place Slot',
            badge: 'Question Shift',
            lesson: 6,
            contextCue: 'Japanese never scrambles word order — drop どこ right into the place slot',
            beforeEnglish: `You read ${bNp} ${loc}.`,
            targetEnglish: `WHERE do you read ${bNp}?`,
            prompt: 'Replace the place carriage in-place with the question word for "where".',
            tokens: [nTok(place), pTok('で', 'arena'), nTok(book), pTok('を', 'target'), rvt, qEnd],
            fixedTokens: [{ surface: 'どこ', kana: 'どこ', role: 'car', gloss: 'where' }, pTok('で', 'arena'), nTok(book), pTok('を', 'target'), rvt, qEnd],
            faultIndex: 0,
            answer: makeSwitchChoice('どこ', 'どこ', 'どこ · where'),
            choices: [
              makeSwitchChoice('どこ', 'どこ', 'どこ · where'),
              makeSwitchChoice('だれ', 'だれ', 'だれ · who'),
              makeSwitchChoice('何', 'なに', '何 · what')
            ],
            deltaSummary: `Japanese questions keep identical word order: swap ${place.kanji} directly for どこ right before で (${place.kanji}で → どこで).`
          };
        }
      }

      if (variant === 'inplace_what') {
        const qEnd = polite ? pTok('か？', 'everyday Q') : pTok('の？', 'casual Q');
        return {
          kind: 'shift',
          family: 'questions',
          familyLabel: 'Questions · In-Place Slot',
          badge: 'Question Shift',
          lesson: 4,
          contextCue: 'Drop 何 right into the を target slot without moving the verb',
          beforeEnglish: `You ${vBase} ${np}.`,
          targetEnglish: `WHAT will you ${vBase}?`,
          prompt: 'Swap the target noun in-place for the question word "what".',
          tokens: [nTok(obj), pTok('を', 'target'), vt, qEnd],
          fixedTokens: [{ surface: '何', kana: 'なに', role: 'car', gloss: 'what' }, pTok('を', 'target'), vt, qEnd],
          faultIndex: 0,
          answer: makeSwitchChoice('何', 'なに', '何 · what'),
          choices: [
            makeSwitchChoice('何', 'なに', '何 · what'),
            makeSwitchChoice('どこ', 'どこ', 'どこ · where'),
            makeSwitchChoice('だれ', 'だれ', 'だれ · who')
          ],
          deltaSummary: `Swap ${obj.kanji} directly for 何 right before を — no word-order scrambling or "do/does" helper needed.`
        };
      }

      // Default: Statement -> Question mutation on the engine
      const qMarker = polite ? 'か？' : 'の？';
      const qKana = polite ? 'か' : 'の';
      const qSurface = `${vt.surface}${qMarker}`;
      const qFullKana = `${vt.kana}${qKana}`;
      const negConj = conjugateVerb(verb, 'negative', polite);
      const pastConj = conjugateVerb(verb, 'past', polite);
      const qTok = { ...vt, surface: qSurface, kana: qFullKana };

      return {
        kind: 'shift',
        family: 'questions',
        familyLabel: `Questions · ${polite ? 'Everyday か？' : 'Casual の？'}`,
        badge: 'Question Shift',
        lesson: polite ? 9 : 13,
        contextCue: `Turn statement into a question (${polite ? 'Everyday ます + か？' : 'Casual タメ口 + の？'})`,
        beforeEnglish: `You will ${vBase} ${np}.`,
        targetEnglish: `Will you ${vBase} ${np}?`,
        prompt: 'Keep the exact word order — tap the engine and clip on the question ending.',
        tokens: [nTok(obj), pTok('を', 'target'), vt],
        fixedTokens: [nTok(obj), pTok('を', 'target'), qTok],
        faultIndex: 2,
        answer: makeSwitchChoice(qSurface, qFullKana, `${qSurface} · question`),
        choices: [
          makeSwitchChoice(qSurface, qFullKana, `${qSurface} · question`),
          ...(negConj ? [makeSwitchChoice(negConj.jp, negConj.kana, `${negConj.jp} · negative`)] : []),
          ...(pastConj ? [makeSwitchChoice(pastConj.jp, pastConj.kana, `${pastConj.jp} · past`)] : [])
        ],
        deltaSummary: polite
          ? `In Everyday Japanese (丁寧), adding か？ straight to the end of ${vt.surface} turns any statement into a question without moving a single word.`
          : `In friendly casual Japanese (タメ口), adding の？ (or rising tone) to ${vt.surface} turns a statement into a warm question without sounding rough.`
      };
    }
  };

  const allFamilyKeys = Object.keys(builders);
  let orderedKeys;
  if (family && family !== 'all' && builders[family]) {
    orderedKeys = [family, ...allFamilyKeys.filter(k => k !== family)];
  } else {
    const avoidLast = allFamilyKeys.filter(k => k !== lastFamily);
    orderedKeys = [...shuffle(avoidLast), ...(lastFamily && builders[lastFamily] ? [lastFamily] : [])];
  }

  for (const key of orderedKeys) {
    const spec = builders[key]();
    if (spec && spec.tokens && spec.faultIndex >= 0 && spec.faultIndex < spec.tokens.length && spec.choices.length >= 2) {
      return finalizeSwitchyardPuzzle(spec, kanaOnly);
    }
  }
  const fallbackSpec = builders.ni_de() || builders.aru_iru() || builders.wa_ga();
  return finalizeSwitchyardPuzzle(fallbackSpec, kanaOnly);
}
