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
