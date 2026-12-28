import fs from 'node:fs';
import { normalizeLexiconSemantics, validateLexiconSemantics } from '../engine/semantics.js';
import { buildWeaverPuzzle, buildClauseFromWords } from '../engine/grammar.js';

const targetPath = process.argv[2] || 'data/freq-500.json';
const raw = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
const words = Array.isArray(raw) ? raw : raw.words;
if (!Array.isArray(words)) {
  console.error('Invalid lexicon format: expected words array');
  process.exit(1);
}

const normalized = normalizeLexiconSemantics(words);
const validation = validateLexiconSemantics(normalized);
if (!validation.ok) {
  console.error('Lexicon validation failed:\n - ' + validation.issues.join('\n - '));
  process.exit(1);
}

const badPromptRe = /(?:\s\/\s|\((?:things|my|weather|to touch|weight|polite|intrans\.)\)|\bthe Japan\b|\b(?:a|an) (?:glasses|clothes|shoes|chopsticks|vegetables|earphones|water|coffee|bread|ramen|rice|money|time|Japanese|English)\b|\b(?:buy|hold) (?:time|money|word|name|Japanese|English|sun|moon|train|airplane)\b|\buse (?:time|name|word|Japanese|English)\b|\bThis is (?:time|money|name|word)\b|\bat the train(?!\s+station)\b)/i;
for (let i = 0; i < 500; i++) {
  const start = (i * 7) % Math.max(1, normalized.length - 12);
  const bench = normalized.slice(start, start + 12);
  const puz = buildWeaverPuzzle(bench, normalized);
  const cl = buildClauseFromWords(bench.slice(0, 4), bench, normalized);
  for (const text of [puz?.english, cl?.english]) {
    if (!text || badPromptRe.test(text)) {
      console.error(`Semantic fuzz leak on iteration ${i}: "${text}"`);
      process.exit(1);
    }
  }
}

if (process.argv.includes('--write')) {
  const out = Array.isArray(raw) ? normalized : { ...raw, words: normalized };
  fs.writeFileSync(targetPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(`Wrote normalized semantics for ${normalized.length} entries to ${targetPath} (0 issues · 500/500 fuzz OK)`);
} else {
  console.log(`Validated ${normalized.length} entries in ${targetPath} (0 issues · 500/500 fuzz OK)`);
}
