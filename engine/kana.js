const HIRA_MAP = {
  'あ':'a','い':'i','う':'u','え':'e','お':'o',
  'か':'ka','き':'ki','く':'ku','け':'ke','こ':'ko',
  'さ':'sa','し':'shi','す':'su','せ':'se','そ':'so',
  'た':'ta','ち':'chi','つ':'tsu','て':'te','と':'to',
  'な':'na','に':'ni','ぬ':'nu','ね':'ne','の':'no',
  'は':'ha','ひ':'hi','ふ':'fu','へ':'he','ほ':'ho',
  'ま':'ma','み':'mi','む':'mu','め':'me','も':'mo',
  'や':'ya','ゆ':'yu','よ':'yo',
  'ら':'ra','り':'ri','る':'ru','れ':'re','ろ':'ro',
  'わ':'wa','を':'wo','ん':'n',
  'が':'ga','ぎ':'gi','ぐ':'gu','げ':'ge','ご':'go',
  'ざ':'za','じ':'ji','ず':'zu','ぜ':'ze','ぞ':'zo',
  'だ':'da','ぢ':'ji','づ':'zu','で':'de','ど':'do',
  'ば':'ba','び':'bi','ぶ':'bu','べ':'be','ぼ':'bo',
  'ぱ':'pa','ぴ':'pi','ぷ':'pu','ぺ':'pe','ぽ':'po',
  'きゃ':'kya','きゅ':'kyu','きょ':'kyo',
  'しゃ':'sha','しゅ':'shu','しょ':'sho',
  'ちゃ':'cha','ちゅ':'chu','ちょ':'cho',
  'にゃ':'nya','にゅ':'nyu','にょ':'nyo',
  'ひゃ':'hya','ひゅ':'hyu','ひょ':'hyo',
  'みゃ':'mya','みゅ':'myu','みょ':'myo',
  'りゃ':'rya','りゅ':'ryu','りょ':'ryo',
  'ぎゃ':'gya','ぎゅ':'gyu','ぎょ':'gyo',
  'じゃ':'ja','じゅ':'ju','じょ':'jo',
  'びゃ':'bya','びゅ':'byu','びょ':'byo',
  'ぴゃ':'pya','ぴゅ':'pyu','ぴょ':'pyo',
  'ふぁ':'fa','ふぃ':'fi','ふぇ':'fe','ふぉ':'fo',
  'てぃ':'ti','でぃ':'di','うぃ':'wi','うぇ':'we','うぉ':'wo',
  'ヴぁ':'va','ヴぃ':'vi','ヴ':'vu','ヴぇ':'ve','ヴぉ':'vo',
  'ちぇ':'che','しぇ':'she','じぇ':'je','つぁ':'tsa'
};

export function kataToHira(str) {
  return [...str].map(ch => {
    const code = ch.charCodeAt(0);
    if (code >= 0x30A1 && code <= 0x30F6) return String.fromCharCode(code - 0x60);
    return ch;
  }).join('');
}

export function hiraToKata(str) {
  return [...str].map(ch => {
    const code = ch.charCodeAt(0);
    if (code >= 0x3041 && code <= 0x3096) return String.fromCharCode(code + 0x60);
    return ch;
  }).join('');
}

const SMALL_GLIDES = new Set(['ゃ','ゅ','ょ','ぁ','ぃ','ぅ','ぇ','ぉ','ャ','ュ','ョ','ァ','ィ','ゥ','ェ','ォ']);

/**
 * Splits Hiragana or Katakana into playable mora tokens:
 * [{ kana, hira, romaji }]
 */
export function parseMorae(rawKana) {
  const chars = [...rawKana];
  const out = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Small tsu (geminate consonant)
    if (ch === 'っ' || ch === 'ッ') {
      out.push({ kana: ch, hira: 'っ', romaji: 'っ' });
      i += 1;
      continue;
    }

    // Katakana long vowel bar
    if (ch === 'ー') {
      out.push({ kana: 'ー', hira: 'ー', romaji: 'ー' });
      i += 1;
      continue;
    }

    // Two-character glide (きゃ, シャ, ファ, ティ, etc.)
    if (next && SMALL_GLIDES.has(next)) {
      const pair = ch + next;
      const hiraPair = kataToHira(pair);
      const romaji = HIRA_MAP[hiraPair] || HIRA_MAP[kataToHira(ch)] || pair;
      out.push({ kana: pair, hira: hiraPair, romaji });
      i += 2;
      continue;
    }

    const hira = kataToHira(ch);
    const romaji = HIRA_MAP[hira] || ch;
    out.push({ kana: ch, hira, romaji });
    i += 1;
  }
  return out;
}

export function wordToRomaji(rawKana) {
  const morae = parseMorae(rawKana);
  let res = '';
  for (let i = 0; i < morae.length; i++) {
    const m = morae[i];
    if (m.hira === 'っ') {
      const next = morae[i + 1];
      res += next ? next.romaji[0] : '';
    } else if (m.kana === 'ー') {
      const prev = res.slice(-1);
      res += 'aeiou'.includes(prev) ? '̄' : '-';
    } else {
      res += m.romaji;
    }
  }
  return res;
}

const CONFUSABLES = {
  'シ': ['ツ', 'ソ', 'ン'],
  'ツ': ['シ', 'ソ', 'ン'],
  'ソ': ['ン', 'シ', 'ツ'],
  'ン': ['ソ', 'ツ', 'シ'],
  'ぬ': ['め', 'ね', 'わ'],
  'め': ['ぬ', 'の', 'あ'],
  'わ': ['れ', 'ね', 'る'],
  'れ': ['わ', 'ね', 'る'],
  'ね': ['わ', 'れ', 'ぬ'],
  'る': ['ろ', 'ら', 'そ'],
  'ろ': ['る', 'そ', 'ち'],
  'は': ['ほ', 'ま', 'よ'],
  'ほ': ['は', 'ま', 'な'],
  'き': ['さ', 'ち', 'ま'],
  'さ': ['き', 'ち', 'ら'],
  'ク': ['ケ', 'タ', 'ワ'],
  'ケ': ['ク', 'タ', 'チ'],
  'タ': ['ク', 'ヌ', 'メ'],
  'ア': ['マ', 'ム', 'ヤ'],
  'マ': ['ア', 'ム', 'ヤ'],
  'コ': ['ユ', 'ヨ', 'ニ'],
  'ユ': ['コ', 'ヨ', 'エ'],
  'っ': ['つ', 'う', 'く'],
  'ッ': ['ツ', 'シ', 'ー'],
  'ー': ['一', 'ッ', 'ン'],
};

const POOL_HIRA = ['あ','い','う','え','お','か','き','く','け','こ','さ','し','す','せ','そ','た','ち','つ','て','と','な','に','ぬ','ね','の','は','ひ','ふ','へ','ほ','ま','み','む','め','も','ら','り','る','れ','ろ','わ','ん'];
const POOL_KATA = ['ア','イ','ウ','エ','オ','カ','キ','ク','ケ','コ','サ','シ','ス','セ','ソ','タ','チ','ツ','テ','ト','ナ','ニ','ヌ','ネ','ノ','ハ','ヒ','フ','ヘ','ホ','マ','ミ','ム','メ','モ','ラ','リ','ル','レ','ロ','ン','ー'];

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a frozen 10-tile sound keypad with confusable distractors
 * so choices NEVER shuffle mid-word and lookalikes get deliberately drilled.
 */
export function buildSoundTiles(rawKana, tileCount = 10) {
  const morae = parseMorae(rawKana);
  const isKata = /^[ァ-ヶー]+$/.test(rawKana);
  const byKey = new Map();

  for (const m of morae) {
    if (!byKey.has(m.kana)) byKey.set(m.kana, m);
  }

  // Inject targeted lookalike distractors first
  const lookalikes = [];
  for (const m of morae) {
    const list = CONFUSABLES[m.kana];
    if (list) {
      for (const c of list) {
        if (!byKey.has(c) && !lookalikes.includes(c)) lookalikes.push(c);
      }
    }
  }
  for (const c of shuffle(lookalikes)) {
    if (byKey.size >= tileCount) break;
    const parsed = parseMorae(c)[0];
    if (parsed && !byKey.has(parsed.kana)) byKey.set(parsed.kana, parsed);
  }

  // Fill remaining slots from matching script pool
  const pool = shuffle(isKata ? POOL_KATA : POOL_HIRA);
  for (const c of pool) {
    if (byKey.size >= tileCount) break;
    if (!byKey.has(c)) {
      const parsed = parseMorae(c)[0];
      if (parsed) byKey.set(parsed.kana, parsed);
    }
  }

  return shuffle([...byKey.values()]);
}

/**
 * Renders an inline pitch accent contour HTML snippet over morae.
 * pitch === 0 -> Heiban (L H H H...)
 * pitch === 1 -> Atamadaka (H L L...)
 * pitch >= 2  -> Nakadaka/Odaka (L H...H↓ L...)
 */
export function renderPitchHTML(rawKana, pitch = 0) {
  const morae = parseMorae(rawKana);
  if (!morae.length) return '';
  return `<span class="pitch-track" aria-label="Pitch accent ${pitch}">${morae.map((m, idx) => {
    const pos = idx + 1;
    let high = false;
    let drop = false;
    if (pitch === 0) {
      high = pos >= 2;
    } else if (pitch === 1) {
      high = pos === 1;
      drop = pos === 1;
    } else {
      high = pos >= 2 && pos <= pitch;
      drop = pos === pitch;
    }
    return `<span class="pitch-mora ${high ? 'is-high' : 'is-low'} ${drop ? 'has-drop' : ''}">${m.kana}</span>`;
  }).join('')}</span>`;
}
