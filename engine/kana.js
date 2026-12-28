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
  'ッ': ['ツ', 'シ', 'ソ'],
  'ー': ['ウ', 'ア', 'ン'],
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
/**
 * Compares a tapped keypad tile against an expected mora token using normalized
 * hiragana so mixed hiragana/katakana readings (e.g. でんきスタンド, でんしレンジ)
 * never deadlock when deduplicated tiles collapse ん/ン into one key.
 */
export function matchesMoraTile(tileKana, expectedMora) {
  if (!tileKana || !expectedMora) return false;
  return tileKana === expectedMora.kana || kataToHira(tileKana) === expectedMora.hira;
}

export function buildSoundTiles(rawKana, tileCount = 10) {
  const morae = parseMorae(rawKana);
  const isKata = /^[ァ-ヶー]+$/.test(rawKana);
  const byKey = new Map();
  const seenRomaji = new Set();
  const seenHira = new Set();

  const tryAdd = (m) => {
    if (!m || !m.kana) return false;
    if (byKey.has(m.kana) || seenRomaji.has(m.romaji) || seenHira.has(m.hira)) return false;
    byKey.set(m.kana, m);
    seenRomaji.add(m.romaji);
    seenHira.add(m.hira);
    return true;
  };

  for (const m of morae) {
    tryAdd(m);
  }

  // Inject targeted lookalike distractors first (strictly distinct kana, hira & romaji glyphs)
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
    tryAdd(parseMorae(c)[0]);
  }

  // Fill remaining slots from matching script pool
  const pool = shuffle(isKata ? POOL_KATA : POOL_HIRA);
  for (const c of pool) {
    if (byKey.size >= tileCount) break;
    tryAdd(parseMorae(c)[0]);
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
  const hasWideMora = morae.some(m => [...m.kana].length > 1);
  const step = hasWideMora ? 28 : 22;
  const n = morae.length;
  const hasParticleTail = pitch === 0 || pitch === n;
  const totalSlots = n + (hasParticleTail ? 1 : 0);
  const w = totalSlots * step;
  const yHigh = 4;
  const yLow = 14;

  const points = [];
  let dropIdx = -1;
  for (let i = 0; i < n; i++) {
    const pos = i + 1;
    let high = false;
    if (pitch === 0) high = pos >= 2;
    else if (pitch === 1) high = pos === 1;
    else high = pos >= 2 && pos <= pitch;
    if (pitch > 0 && pos === pitch) dropIdx = i;
    points.push({ x: i * step + step / 2, y: high ? yHigh : yLow, high, drop: pos === pitch && pitch > 0 });
  }
  if (hasParticleTail) {
    const tailHigh = pitch === 0;
    points.push({ x: n * step + step / 2, y: tailHigh ? yHigh : yLow, high: tailHigh, tail: true });
  }

  const d = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const dots = points.map(p =>
    p.tail
      ? `<circle class="pitch-dot is-tail" cx="${p.x}" cy="${p.y}" r="2.2"></circle>`
      : `<circle class="pitch-dot ${p.drop ? 'is-drop' : p.high ? 'is-high' : 'is-low'}" cx="${p.x}" cy="${p.y}" r="${p.drop ? 3 : 2.3}"></circle>`
  ).join('');

  return `<span class="pitch-wrap" aria-label="Pitch accent ${pitch}" style="--mora-count:${totalSlots};--mora-step:${step}px">` +
    `<svg class="pitch-svg" viewBox="0 0 ${w} 18" width="${w}" height="18" aria-hidden="true">` +
    `<path class="pitch-line" d="${d}"></path>${dots}` +
    `</svg>` +
    `<span class="pitch-morae">${morae.map((m, idx) => `<span class="pitch-cell ${idx === dropIdx ? 'has-drop' : ''}">${m.kana}</span>`).join('')}${hasParticleTail ? '<span class="pitch-cell is-tail">·</span>' : ''}</span>` +
    `</span>`;
}
