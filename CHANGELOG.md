# Changelog

All notable changes to **Tsugi (継ぎ)** are documented in this file following [Semantic Versioning](https://semver.org/).

## [0.1.0-beta.3] - 2026-12-24

### Added
- **Semantic Clause Engine + Plain/Polite Toggle (`engine/grammar.js`):** Eliminated unnatural Mad-Libs pairings with strict human/animal/destination semantic guards, added time anchors, expanded patterns (`は` Topic Flag, `の` possessive & action nominalizer, `から` logical reason), added deterministic `Plain ↔ Polite` (`ます/ません/ました/ています/たいです/です`) conjugation, and added a **2-Line Conversational Micro-Exchange** with sequential A+B audio on Snap & Run Beat 3.
- **Listening-First ("Ear") Mode & Zero-Choice Active Recall (`modes/focus-pulse.js`):** Added **`Text | Ear`** blind listening mode (with auto-play, tap-to-replay, and anti-softlock fallback) and **`Quiz | Recall`** zero-choice active recall directly in Focus Pulse.
- **Active Output (EN → JP) & Anti-Crutch Distractors (`modes/snap-run.js`):** Mixed reverse EN → JP mora construction into Beat 1 for words past initial exposure, switched quiz distractors to **same Part of Speech**, and disabled emoji choice crutches by default (still toggleable in Settings).
- **Flexible Set-Based Clause Weaver Grading (`modes/clause-weaver.js`):** Upgraded Clause Weaver validation to accept any valid pre-engine Japanese carriage ordering (`カフェで本を読む` === `本をカフェで読む`) and flexible `は`/`が` topic swaps with Cure Dolly nuance notes, plus live `Plain | Polite` and `Spaced | Natural` toggles.
- **Natural Unspaced Reading (`wakachigaki`):** Added a 1-tap **`Spaced | Natural`** toggle on Beat 3, Clause Weaver, and Settings to practice authentic unspaced Japanese while keeping invisible tap-to-peek furigana hitboxes intact.
- **Bulk CSV/TSV/Paste Importer + Custom Delete (`engine/store.js`, `engine/app.js`):** Added multi-line paste and `.csv/.tsv` file import inside **Library → Ladder → `+ Add / Import`** (breaking the 500-word ceiling via IndexedDB) plus delete controls for custom words.
- **Storage Persistence & Clipboard Sync Codes:** Added `navigator.storage.persist()` protection, 1-tap **Copy / Paste Sync Code (`TSUGI1:...`)** for 5-second phone ↔ PC transfers, a gentle backup nudge, hardened Android Chrome Web Speech GC protection + RIFF/WAVE TTS fallback, and a 10-point automated Self-Test.

## [0.1.0-beta.2] - 2026-12-24

### Added & Fixed
- Added interactive Kanji Joinery (`engine/bricks.js`), Bench Word Inspector, homophone callouts, `+ Add Word`, tappable carriage audio, Focus Pulse pause, Clause Weaver slot dots & Peek Glosses, desktop keyboard shortcuts, verified Cure Dolly & `cure-script` links, and fixed `〜ている` `て`-stem display.

## [0.1.0-beta.1] - 2026-12-24

### Added
- Initial modular zero-build ES Module PWA release with Active 12 Frequency Ladder (500 words), Snap & Run, Clause Weaver, Focus Pulse, invisible 4-axis FSRS in IndexedDB, and 20 original structural schematics.
