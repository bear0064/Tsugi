// Curated meanings for high-frequency visual components / radicals
const COMPONENT_LABELS = {
  '人':'person', '亻':'person', '水':'water', '氵':'water', '木':'tree / wood',
  '日':'sun / day', '月':'moon / flesh', '口':'mouth', '目':'eye', '耳':'ear',
  '手':'hand', '扌':'hand', '足':'foot / leg', '心':'heart / mind', '忄':'heart',
  '言':'words', '食':'eat / food', '車':'vehicle / wheel', '金':'metal / money',
  '土':'earth', '火':'fire', '灬':'fire / tail', '雨':'rain', '山':'mountain',
  '川':'river', '田':'rice field', '力':'power', '女':'woman', '子':'child',
  '大':'big', '小':'small', '立':'stand', '止':'stop', '走':'run',
  '見':'see', '行':'go', '門':'gate', '宀':'roof', '广':'building',
  '艹':'grass / plant', '辶':'road / motion', '糸':'thread', '竹':'bamboo',
  '貝':'shell / money', '禾':'grain', '米':'rice', '石':'stone', '魚':'fish',
  '鳥':'bird', '馬':'horse', '犭':'beast', '疒':'illness', '阝':'hill / village',
  '彳':'step', '冫':'ice', '攵':'strike / action', '頁':'head / page',
  '十':'ten', '一':'one', '八':'eight / divide', '刀':'sword', '刂':'knife',
  '弓':'bow', '矢':'arrow', '白':'white', '青':'blue / green', '生':'life / grow',
  '先':'ahead', '今':'now', '毎':'every', '気':'spirit / air', '電':'electric',
  '時':'time', '間':'between', '本':'root / book', '新':'new', '古':'old',
  '高':'tall', '安':'calm', '明':'bright', '楽':'fun / music', '学':'study',
  '会':'meet', '社':'shrine / society', '館':'hall', '屋':'roof / shop',
  '音':'sound', '色':'color', '書':'write / book', '話':'talk', '聞':'hear',
  '買':'buy', '売':'sell', '飲':'drink', '住':'live', '休':'rest'
};

// Regex matching CJK Unified Ideographs & common radical forms used in bricks strings
const BRICK_CHAR_RE = /([\u4E00-\u9FFF\u3400-\u4DBF\u2E80-\u2EFF\u2F00-\u2FDF々])/g;

/**
 * Extracts unique tappable Kanji/component characters from a word's bricks & kanji fields.
 */
export function extractBrickChars(word) {
  if (!word) return [];
  const seen = new Set();
  const out = [];
  const sources = [word.bricks || '', word.kanji || ''];
  for (const src of sources) {
    let m;
    BRICK_CHAR_RE.lastIndex = 0;
    while ((m = BRICK_CHAR_RE.exec(src)) !== null) {
      const ch = m[1];
      if (!seen.has(ch)) {
        seen.add(ch);
        out.push(ch);
      }
    }
  }
  return out;
}

export function getBrickLabel(ch) {
  return COMPONENT_LABELS[ch] || '';
}

/**
 * Finds all words in the dictionary sharing a given kanji/component brick.
 */
export function findWordsByBrick(ch, dictionary) {
  if (!ch || !Array.isArray(dictionary)) return [];
  return dictionary.filter(w =>
    (w.kanji && w.kanji.includes(ch)) || (w.bricks && w.bricks.includes(ch))
  );
}

/**
 * Renders a word's bricks text with every kanji/component turned into a tappable button.
 */
export function renderInteractiveBricksHTML(word) {
  if (!word || !word.bricks) return '';
  if (word.script === 'katakana') {
    return `<span class="bricks-plain">${escapeHtml(word.bricks)}</span>`;
  }
  const safe = escapeHtml(word.bricks);
  return safe.replace(BRICK_CHAR_RE, (ch) =>
    `<button type="button" class="brick-chip jp-font" data-brick="${ch}" title="See words sharing ${ch}">${ch}</button>`
  );
}

/**
 * Finds other words in the dictionary with the exact same kana reading (homophones).
 */
export function findHomophones(word, dictionary) {
  if (!word || !word.kana || !Array.isArray(dictionary)) return [];
  return dictionary.filter(d => d.id !== word.id && d.kana === word.kana);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const GODAN_A_LINK = { 'う':'わ','く':'か','ぐ':'が','す':'さ','つ':'た','ぬ':'な','ぶ':'ば','む':'ま','る':'ら' };
const GODAN_I_LINK = { 'う':'い','く':'き','ぐ':'ぎ','す':'し','つ':'ち','ぬ':'に','ぶ':'び','む':'み','る':'り' };
const GODAN_E_LINK = { 'う':'え','く':'け','ぐ':'げ','す':'せ','つ':'て','ぬ':'ね','ぶ':'べ','む':'め','る':'れ' };
const HAS_KANJI_LINK_RE = /[\u4E00-\u9FFF々]/;
const wordLookupCache = new WeakMap();

function buildInflectedKanjiForms(w) {
  const pos = w?.pos;
  const surf = w?.kanji || w?.kana || '';
  const kana = w?.kana || '';
  if (!['ichidan', 'godan', 'irregular'].includes(pos) || surf.length < 2 || !HAS_KANJI_LINK_RE.test(surf)) {
    return [];
  }
  const stem = surf.slice(0, -1);
  const last = kana.slice(-1);
  const out = [];
  if (pos === 'ichidan') {
    for (const s of ['ます', 'ません', 'ました', 'ない', 'なかった', 'た', 'て', 'ている', 'ていた', 'たい', 'られる', 'れば', 'たら', 'てみる', 'てみた', 'てる']) {
      out.push(stem + s);
    }
    if (stem.length >= 2) out.push(stem);
  } else if (pos === 'godan') {
    const a = GODAN_A_LINK[last] || '';
    const i = GODAN_I_LINK[last] || '';
    const e = GODAN_E_LINK[last] || '';
    if (a) {
      out.push(stem + a + 'ない', stem + a + 'なかった', stem + a);
    }
    if (i) {
      out.push(stem + i + 'ます', stem + i + 'ません', stem + i + 'ました', stem + i + 'たい');
    }
    if (e) {
      out.push(stem + e + 'る', stem + e + 'ます', stem + e + 'ば');
    }
    let te = '';
    let ta = '';
    if (kana === 'いく' || last === 'う' || last === 'つ' || last === 'る') {
      te = stem + 'って'; ta = stem + 'った';
    } else if (last === 'む' || last === 'ぶ' || last === 'ぬ') {
      te = stem + 'んで'; ta = stem + 'んだ';
    } else if (last === 'く') {
      te = stem + 'いて'; ta = stem + 'いた';
    } else if (last === 'ぐ') {
      te = stem + 'いで'; ta = stem + 'いだ';
    } else if (last === 'す') {
      te = stem + 'して'; ta = stem + 'した';
    }
    if (te) {
      out.push(te, te + 'いる', te + 'いた', te + 'みる', te + 'みた', te + 'る');
    }
    if (ta) {
      out.push(ta, ta + 'ら');
    }
  } else if (pos === 'irregular' && kana === 'くる') {
    out.push('来ます', '来ない', '来た', '来て', '来たら', '来てみる');
  } else if (pos === 'irregular' && kana.endsWith('する') && surf.endsWith('する') && surf.length > 2) {
    const pre = surf.slice(0, -2);
    for (const s of ['します', 'しません', 'ました', 'しない', 'した', 'して', 'している', 'したい', 'できる', 'したら', 'してみる']) {
      out.push(pre + s);
    }
  }
  return out;
}

function escapeRegexLiteral(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getWordLookup(dictionary) {
  if (!Array.isArray(dictionary) || !dictionary.length) {
    return { map: new Map(), kanaMap: new Map(), regex: null };
  }
  const cached = wordLookupCache.get(dictionary);
  if (cached && cached.size === dictionary.length) return cached;

  const map = new Map();
  const kanaCounts = new Map();
  const kanaMap = new Map();

  for (const w of dictionary) {
    if (!w || !w.id) continue;
    const surf = w.kanji || w.kana || '';
    if (surf && !(surf.length === 1 && !HAS_KANJI_LINK_RE.test(surf))) {
      if (!map.has(surf)) map.set(surf, w);
    }
    for (const form of buildInflectedKanjiForms(w)) {
      if (!map.has(form)) map.set(form, w);
    }
    if (w.kana && w.kana.length >= 2) {
      kanaCounts.set(w.kana, (kanaCounts.get(w.kana) || 0) + 1);
      if (!kanaMap.has(w.kana)) kanaMap.set(w.kana, w);
    }
  }
  // Remove ambiguous bare-kana homophones from fallback kanaMap
  for (const [k, cnt] of kanaCounts.entries()) {
    if (cnt > 1) kanaMap.delete(k);
  }

  const keys = [...map.keys()].sort((a, b) => b.length - a.length);
  const regex = keys.length ? new RegExp(keys.map(escapeRegexLiteral).join('|'), 'g') : null;
  const entry = { size: dictionary.length, map, kanaMap, regex };
  wordLookupCache.set(dictionary, entry);
  return entry;
}

/**
 * Resolves a clause/dialogue token ({ word, surface, kana }) to its dictionary entry.
 */
export function findWordForToken(token, dictionary) {
  if (!token || !Array.isArray(dictionary)) return null;
  if (token.word && token.word.id) {
    return dictionary.find(d => d.id === token.word.id) || token.word;
  }
  const surf = String(token.surface || '').replace(/[。！？、,.!?\s]/g, '');
  if (!surf) return null;
  const { map, kanaMap } = getWordLookup(dictionary);
  if (map.has(surf)) return map.get(surf);
  const cleanKana = String(token.kana || '').replace(/[。！？、,.!?\s]/g, '');
  if (cleanKana && kanaMap.has(cleanKana)) return kanaMap.get(cleanKana);
  return null;
}

/**
 * Safely escapes text and wraps matched Japanese dictionary words (kanji, katakana,
 * kana-only dictionary words, and conjugated kanji verb forms) in tappable inspect links.
 */
export function linkifyJapaneseWordsHTML(text, dictionary, extraClass = '') {
  const raw = String(text ?? '');
  if (!raw || !Array.isArray(dictionary) || !dictionary.length) {
    return escapeHtml(raw);
  }
  const { map, regex } = getWordLookup(dictionary);
  if (!regex) return escapeHtml(raw);

  const cls = extraClass ? `jp-word-link jp-font ${extraClass}` : 'jp-word-link jp-font';
  let out = '';
  let lastIdx = 0;
  regex.lastIndex = 0;
  let m;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > lastIdx) {
      out += escapeHtml(raw.slice(lastIdx, m.index));
    }
    const matched = m[0];
    const w = map.get(matched);
    if (w) {
      out += `<button type="button" class="${cls}" data-inspect-word="${escapeHtml(w.id)}" title="Inspect ${escapeHtml(w.kanji)} (${escapeHtml(w.kana)})">${escapeHtml(matched)}</button>`;
    } else {
      out += escapeHtml(matched);
    }
    lastIdx = m.index + matched.length;
  }
  if (lastIdx < raw.length) {
    out += escapeHtml(raw.slice(lastIdx));
  }
  return out;
}
