# Changelog

All notable changes to **Tsugi (継ぎ)** are documented in this file following [Semantic Versioning](https://semver.org/).

## [0.1.0-beta.1] - 2026-12-24

### Added
- Modular, zero-build ES Module PWA architecture (`index.html`, `manifest.json`, `sw.js`, isolated `engine/`, `modes/`, `data/`, and `styles/`).
- **Active 12 Frequency Ladder** backed by a curated 500-word everyday Hiragana, Katakana, and Kanji dataset (`data/freq-500.json`) with Kanji component breakdowns, pitch accent drop indices, and grammatical tags.
- Three complementary practice modes sharing one Active 12 pool:
  - **Snap & Run**: 3-beat circuit (Charge 3 words → Couple missing particle/verb helper → Read clean with tap-to-peek furigana and "Why?" schematic).
  - **Clause Weaver**: Tactile 6-tile word board + particle dock for active Japanese clause construction.
  - **Focus Pulse**: Center-locked contracting SVG focus ring for calm, collision-free reflex recall.
- Invisible 4-axis FSRS-inspired memory tracking (`Sound`, `Meaning`, `Kanji`, `Grammar`) persisted locally in **IndexedDB** with `localStorage` fallback and a pluggable `syncAdapter` hook.
- 20 original concise structural schematics (`data/structural-notes.json`) accessible via on-demand "Why?" drawers.
- Material 3 Expressive dynamic themes (`Kintsugi Indigo`, `Matcha Grove`, `Sakura Dusk`, `Amber Forge` × Dark/Light), JSON backup/restore, UTF-8 Anki CSV export, built-in Self-Test, and 1-tap PWA Force Update.
