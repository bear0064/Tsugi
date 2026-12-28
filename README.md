# Tsugi · 継ぎ

> **Status:** `v0.5.0` (Modular Dictionary Packs: Frequency List 1, JLPT N5 Core & Frequency List 2 with Separate Panes)

**Tsugi** (from *tsugi / kintsugi*, meaning *joinery*) is a lightweight, offline-first Progressive Web App (PWA) built to bridge the gap between **kanji recognition**, **everyday frequency vocabulary**, and **mechanical Japanese sentence structure**.

Instead of isolating vocabulary, reading, and grammar into separate flashcard chores—or burying you under an Anki review backlog—Tsugi locks practice to a calm **Active 12** bench drawn in frequency order and lets you switch sideways across four short complementary modes whenever your focus shifts.

---

## Use in Browser & Install on Your Device

- **Launch in Browser:** [https://bear0064.github.io/Tsugi/](https://bear0064.github.io/Tsugi/) (source repo: [github.com/bear0064/Tsugi](https://github.com/bear0064/Tsugi))
- **iPhone / iPad (Safari):** Open the link in Safari → tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open the link in Chrome → tap **⋮ (Menu)** → **Install app** (or **Add to Home screen**).
- **Desktop (Chrome / Edge):** Click the **Install** icon in the address bar (or **Menu → Cast, save, and share → Install page as app**).
- **Keep Offline Cache Fresh & Backed Up:** After an update, open **Settings → Force Update App** once. All progress lives locally on-device in IndexedDB; export a JSON backup or Sync Code from **Stats / Settings** before clearing browser data or switching devices.

---

## Core Design Principles

- **Active 12 Bench (No Vocabulary Firehose):** Works through a 500-word everyday Hiragana, Katakana, and Kanji frequency ladder 12 words at a time, automatically graduating stabilized words and pulling in the next rank.
- **Interactive Kanji Joinery (No 214-Radical Bloat):** Peeking a kanji reveals its component breakdown in place, and tapping any kanji piece cross-links every other word in your 500-word ladder sharing that exact component.
- **Four Complementary Modes on One Shared Pool:**
  1. **Snap & Run (3-Beat Circuit):** Charge 3 Active 12 words → immediately couple them into a live clause with a missing logical particle or verb helper brick → read the finished sentence with tap-to-peek furigana, tappable carriage audio, and a 1-tap **"Why?"** schematic.
  2. **Clause Weaver:** A tactile 6-word tile board + particle dock where you actively assemble Japanese clauses from your current Active 12.
  3. **Focus Pulse:** A calm center-locked contracting focus ring for quick reflex recall with zero falling clutter; misses unfold Kanji component bricks, homophones, and pitch accent in place.
  4. **Joinery Lab:** Deterministic **Engine Shift** verb-stem mutation chains (`Negative` → `Past` → `Ongoing` → `Potential`) and **Unspaced Slicer** (`wakachigaki`) carriage-boundary drills.
- **Invisible Memory Math:** Tracks 4 independent axes (`Sound`, `Meaning`, `Kanji`, `Grammar`) silently in **IndexedDB** using FSRS-inspired stability math—smoothly blending rusty words back into sessions without stressful "Due Reviews" walls.
- **Zero-Build Native Modules:** Pure browser ES Modules (`<script type="module">`) with no bundlers, build pipelines, or required backend. Edit one module without risking the rest of the app.

---

## Project Architecture

```text
tsugi-jp/
├── index.html                  # Lightweight PWA shell (relative paths only)
├── manifest.json               # Add-to-Home-Screen PWA manifest
├── sw.js                       # Versioned offline Service Worker
├── styles/
│   └── theme.css               # Material 3 Expressive tokens (4 themes × Dark/Light)
├── data/                       # Read-only static data modules
│   ├── freq-500.json           # 500 frequency-ranked everyday words + kanji bricks + tags
│   └── structural-notes.json   # 30 original concise structural schematics (Core #1–20 + Stage 4–5 #21–30)
├── engine/                     # Isolated core logic
│   ├── version.js              # Single source of truth for SemVer & cache keys
│   ├── kana.js                 # Mora parser, pitch contours & confusable distractors
│   ├── bricks.js               # Interactive Kanji component cross-linker & homophone index
│   ├── fsrs.js                 # Invisible 4-axis memory math + Active 12 progression
│   ├── grammar.js              # Deterministic clause & verb helper-chain engine
│   ├── audio.js                # Web Audio chimes + ja-JP speech (+ optional local TTS key)
│   ├── store.js                # IndexedDB persistence + Firebase-ready syncAdapter hook
│   └── app.js                  # Main UI shell, library drawer & self-test runner
└── modes/                      # Interchangeable practice modes
    ├── snap-run.js             # Mode 1: Snap & Run (3-Beat Circuit)
    ├── clause-weaver.js        # Mode 2: Clause Weaver (Board Builder)
    ├── focus-pulse.js          # Mode 3: Focus Pulse (Calm Radar)
    └── joinery-lab.js          # Mode 4: Joinery Lab (Engine Shift + Unspaced Slicer)
```

---

## Acknowledgments & Licensing

Tsugi is released under the [MIT License](./LICENSE).

Special thanks to **Organic Japanese with Cure Dolly** for the structural perspective on Japanese grammar that inspired this project's mechanical approach, to the `Kellenok/cure-script` community contributors, and to the open-source **FSRS**, **Google Fonts**, and **Material Symbols** projects. See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for full credits, verified links, and copyright boundaries.
