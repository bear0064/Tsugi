# Changelog

All notable changes to **Tsugi (継ぎ)** are documented in this file following [Semantic Versioning](https://semver.org/).

## [0.1.0-beta.4] - 2026-12-24

### Fixed
- **Unsolvable Clause Weaver Puzzle (`好きだ` Trap — `engine/grammar.js`):** Split `好き` and `だ` into separate tokens, added dynamic 6-slot particle/copula dock generation (always including `だ` whenever a copula clause loads), upgraded `validateWeaverBuild()` to anchor 2-token `な-Adj + だ` engines cleanly, and added a strict solvability invariant guaranteeing 100% of generated Weaver puzzles are solvable.
- **FSRS Axis Starvation & 1-Rep Instant Graduation (`engine/fsrs.js`, `modes/focus-pulse.js`):** Capped rep #1 stability so a single fast tap never graduates a word prematurely, enforced `>= 2` reps and `>= 1.5d` stability on core axes (plus Kanji stability for Kanji words), and cross-credited `meaning` whenever you correctly identify a Kanji word or answer in Focus Pulse `Ear` mode so unlocking Kanji never starves `meaning`.
- **Untappable Kanji in Beat 3 Micro-Exchanges (`engine/grammar.js`, `modes/snap-run.js`):** Replaced static text in A/B conversational exchanges with ruby-parsed interactive tokens (`parseRubyTokens()`) so every kanji in both the A-line and B-line supports tap-to-peek furigana and `Spaced | Natural` toggling.

### Added
- **Stage 4 Grammar Expansion (`engine/grammar.js`):** Added **Potential Form** (`え-stem + る` / `られる`, polite `ます` / `られます`, with doable `が` object — Core #19) to Beat 2 Helper Chains, added **Direct Noun-Modifying Clauses** (`[昨日 買った] 本 が 面白い`, `[今日 作った] 料理 が おいしい` — Core #17), and expanded every template to **3 randomized A-line conversation openers** to eliminate repetition across a week of play.
- **Semantic Category Tags on `+ Add / Import` (`engine/store.js`, `engine/app.js`):** Added a 1-tap Category selector (`Auto-Detect`, `Food`, `Drink`, `Place`, `Person`, `Readable`, `Time`, `Taste Adj`) in Single Add Word and optional 6th CSV column support in Bulk Import with automatic English keyword inference so mined custom words slot directly into Beat 2’s natural clauses.
- **12-Point Automated Self-Test (`engine/app.js`):** Expanded Settings Self-Test to verify Potential conjugation, ruby exchange tokens, a 30-puzzle Clause Weaver solvability stress test, and FSRS cross-crediting + anti-instant-graduation math live on device.

## [0.1.0-beta.3] - 2026-12-24

### Added
- Semantic Clause Engine with `Plain ↔ Polite` toggle and 2-line conversational micro-exchanges, Focus Pulse `Text | Ear` blind listening & `Quiz | Recall` zero-choice modes, Snap & Run `EN → JP` Active Output & same-POS distractors (emoji crutches off by default), flexible set-based Clause Weaver grading, `Spaced | Natural` unspaced reading, Bulk CSV/TSV/Paste importer, OS storage persistence, `TSUGI1:` Clipboard Sync Codes, and hardened mobile audio.

## [0.1.0-beta.2] - 2026-12-24

### Added & Fixed
- Interactive Kanji Joinery (`engine/bricks.js`), Bench Word Inspector, homophone callouts, `+ Add Word`, tappable carriage audio, Focus Pulse pause, Clause Weaver slot dots & Peek Glosses, desktop keyboard shortcuts, verified Cure Dolly & `cure-script` links, and `〜ている` `て`-stem fix.

## [0.1.0-beta.1] - 2026-12-24

### Added
- Initial modular zero-build ES Module PWA release with Active 12 Frequency Ladder (500 words), Snap & Run, Clause Weaver, Focus Pulse, invisible 4-axis FSRS in IndexedDB, and 20 original structural schematics.
