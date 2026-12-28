import fs from 'node:fs';
import path from 'node:path';
import { mergeLexiconPacks, validateLexiconSemantics } from '../engine/semantics.js';
import { buildWeaverPuzzle, buildClauseFromWords, buildSwitchyardPuzzle, SWITCHYARD_FAMILIES } from '../engine/grammar.js';

const args = process.argv.slice(2);
const packsIdx = args.indexOf('--packs');
let normalized = [];
let rawSingle = null;
let targetPath = 'data/freq-500.json';

if (packsIdx >= 0 && args[packsIdx + 1]) {
  const manifestPath = args[packsIdx + 1];
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const baseDir = path.dirname(path.dirname(path.resolve(manifestPath)));
  const packs = (manifest.packs || []).filter(p => p.enabled !== false).map(p => {
    const fp = path.resolve(baseDir, p.path.replace(/^\.\//, ''));
    const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return { ...p, words: Array.isArray(data) ? data : (data.words || []) };
  });
  const merged = mergeLexiconPacks(packs, []);
  if (merged.duplicateIds.length) {
    console.error('Cross-pack duplicate IDs found:', merged.duplicateIds.join(', '));
    process.exit(1);
  }
  normalized = merged.words;
  targetPath = manifestPath;
} else {
  targetPath = args.find(a => !a.startsWith('--')) || 'data/freq-500.json';
  rawSingle = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const words = Array.isArray(rawSingle) ? rawSingle : rawSingle.words;
  if (!Array.isArray(words)) {
    console.error('Invalid lexicon format: expected words array');
    process.exit(1);
  }
  normalized = mergeLexiconPacks([{ id: 'core', rankOffset: 0, words }], []).words;
}

const validation = validateLexiconSemantics(normalized);
if (!validation.ok) {
  console.error('Lexicon validation failed:\n - ' + validation.issues.join('\n - '));
  process.exit(1);
}

const badPromptRe = /(?:\s\/\s|\((?:things|my|weather|to touch|weight|polite|intrans\.)\)|\bthe Japan\b|\b(?:a|an) (?:glasses(?!\s+case)|clothes|shoes|chopsticks|vegetables|earphones|water|coffee|bread|ramen|rice(?!\s+ball|bowl|\s+bowl)|money|time|Japanese|English)\b|\b(?:buy|hold) (?:time|money|word|name|Japanese|English|sun|moon|train|airplane)\b|\buse (?:time|name|word|Japanese|English)\b|\bThis is (?:time|money|name|word)\b|\bat the train(?!\s+station)\b)/i;

for (let i = 0; i < 500; i++) {
  const start = (i * 7) % Math.max(1, normalized.length - 12);
  const bench = normalized.slice(start, start + 12);
  const puz = buildWeaverPuzzle(bench, normalized);
  const cl = buildClauseFromWords(bench.slice(0, 4), bench, normalized);
  for (const text of [puz?.english, cl?.english]) {
    if (!text || badPromptRe.test(text)) {
      console.error(`Weaver/Clause fuzz leak on iteration ${i}: "${text}"`);
      process.exit(1);
    }
  }
}

const famIds = SWITCHYARD_FAMILIES.map(f => f.id).filter(id => id !== 'all');
for (let i = 0; i < 300; i++) {
  const start = (i * 11) % Math.max(1, normalized.length - 12);
  const bench = normalized.slice(start, start + 12);
  const sw = buildSwitchyardPuzzle(bench, normalized, { polite: i % 2 === 1, family: famIds[i % famIds.length] });
  if (!sw || sw.beforeJp === sw.afterJp || !sw.targetEnglish || badPromptRe.test(sw.targetEnglish)) {
    console.error(`Switchyard fuzz leak on iteration ${i}: "${sw?.targetEnglish}"`);
    process.exit(1);
  }
}

if (args.includes('--write') && rawSingle) {
  const out = Array.isArray(rawSingle) ? normalized : { ...rawSingle, words: normalized };
  fs.writeFileSync(targetPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(`Wrote normalized semantics for ${normalized.length} entries to ${targetPath} (0 issues · 500 Weaver + 300 Switchyard fuzz OK)`);
} else {
  console.log(`Validated ${normalized.length} canonical entries from ${targetPath} (0 issues · 500 Weaver + 300 Switchyard fuzz OK)`);
}
