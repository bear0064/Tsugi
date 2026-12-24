# Changelog

All notable changes to **Tsugi (継ぎ)** are documented in this file following [Semantic Versioning](https://semver.org/).

## [0.1.0-beta.2] - 2026-12-24

### Added
- **Interactive Kanji Joinery (`engine/bricks.js`):** Tapping a kanji to peek its reading in Snap & Run or Focus Pulse now reveals its component bricks in place. Every kanji/component piece inside any word's breakdown is tappable, opening a lightweight **Shared Brick Sheet** listing all words in your 500-word ladder sharing that exact piece.
- **Bench Word Inspector:** Tapping any word on your Home **Active 12 Bench** opens a crisp Word Joinery sheet displaying pitch accent, interactive Kanji bricks, sound-alike alerts, and 4-axis FSRS progress bars.
- **Homophone Disambiguation Callouts:** Automatically detects sound-alikes inside the dictionary (e.g., `はな` 花/鼻, `かえる` 帰る/変える, `ふく` 服/吹く, `はし` 箸/橋) on Repair cards and in the Library.
- **"+ Add Word" Form:** Collapsible custom word entry inside the **500 Ladder** tab saved locally in IndexedDB/localStorage with 1-tap pinning into your Active 12.
- **Tap-to-Hear Carriage Chunks:** Every non-ghost carriage pill (`猫 が`, `パン を`, `駅 に`) across Snap & Run, Clause Weaver, and "Why?" schematics is now tappable to speak just that chunk.
- **UX & Polish:** Pause/Resume control in Focus Pulse, piece-count slot dots + optional **Peek Glosses** toggle in Clause Weaver, global `0.75× / 1.0×` speech speed toggle in Settings, desktop keyboard shortcuts (`1–4`, `P`, `Enter`, `Space`, `Backspace`, `Esc`), and glassmorphic M3 Expressive UI refinements.

### Fixed
- **Verified Cure Dolly & `cure-script` Links:** Replaced the broken YouTube handle with the permanent channel ID (`UCkdmU8hGK4Fg3LghTVtKltQ`), wired every **"Why?"** schematic's **Read Matching Lesson ↗** button directly to its exact verified `kellenok.github.io/cure-script/` lesson page, and added full credits in `THIRD_PARTY_NOTICES.md`.
- **Helper-Chain `〜ている` Stem Display:** Fixed Beat 2 in `engine/grammar.js` so ongoing-state prompts show the true shifted `て`-stem (e.g., `読んで + ?`) alongside a verb-group badge (`Ichidan` / `Godan` / `Irregular`).

## [0.1.0-beta.1] - 2026-12-24

### Added
- Initial modular zero-build ES Module PWA release with Active 12 Frequency Ladder (500 words), Snap & Run, Clause Weaver, Focus Pulse, invisible 4-axis FSRS in IndexedDB, and 20 original structural schematics.
