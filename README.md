# Tsugi · 継ぎ

> **Status:** `v0.5.12` (Zero-English Ear Sound → Script, Blind Clause Listening, Audio Kana Spell & Fair Grammar Attribution)

**Tsugi** (from *tsugi / kintsugi*, meaning *joinery*) is a lightweight, offline-first Progressive Web App (PWA) built to bridge the gap between **kanji recognition**, **everyday frequency vocabulary**, and **mechanical Japanese sentence structure**.

Instead of isolating vocabulary, reading, and grammar into separate flashcard chores—or burying you under an Anki review backlog—Tsugi locks practice to a calm **Active 12** bench drawn from modular dictionary packs and lets you switch sideways across four short complementary modes whenever your focus shifts.

---

## Use in Browser & Install on Your Device

- **Launch in Browser:** [https://bear0064.github.io/Tsugi/](https://bear0064.github.io/Tsugi/) (source repo: [github.com/bear0064/Tsugi](https://github.com/bear0064/Tsugi))
- **iPhone / iPad (Safari):** Open the link in Safari → tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open the link in Chrome → tap **⋮ (Menu)** → **Install app** (or **Add to Home screen**).
- **Desktop (Chrome / Edge):** Click the **Install** icon in the address bar (or **Menu → Cast, save, and share → Install page as app**).
- **Keep Offline Cache Fresh & Backed Up:** After an update, open **Settings → Diagnostics & Developer Tools → Force Update App** once. All progress lives locally on-device in IndexedDB; export a JSON backup or Sync Code from **Stats / Settings** before clearing browser data or switching devices.

---

## Core Design Principles

- **Active 12 Bench (No Vocabulary Firehose):** Works through modular Frequency (`Freq 1`, `Freq 2`) and `JLPT N5` dictionaries 12 words at a time, automatically graduating stabilized words and pulling in the next rank while cross-linking shared words to a single FSRS record.
- **Interactive Kanji Joinery (No 214-Radical Bloat):** Peeking a kanji reveals its component breakdown in place, and tapping any kanji piece cross-links every other word in your ladder sharing that exact component.
- **Four Complementary Modes on One Shared Pool:**
  1. **Snap & Run (3-Beat Circuit):** Charge 3 Active 12 words → immediately couple them into a live clause with a missing logical particle or verb helper brick → read the finished sentence with tap-to-peek furigana, tappable carriage audio, and a 1-tap **"Why?"** schematic.
  2. **Clause Weaver:** A tactile 6-word tile board + particle dock where you actively assemble Japanese clauses from your current Active 12 with a 1-tile hint cap and drag/tap reordering.
  3. **Focus Pulse:** A calm center-locked contracting focus ring with **Bench | Sweep | Rusty** scopes and Text or blind **Ear** mode; misses unfold Kanji component bricks, homophones, and pitch accent in place.
  4. **Joinery Lab:** Deterministic **Engine Shift** 6-step verb-stem mutation chains, **Unspaced Slicer** (`wakachigaki`) carriage-boundary drills, **Switchyard** minimal-pair contrast debugging, and **Blind Clause Listen** audio-first sentence comprehension.
- **Invisible Memory Math & Cognitive Hygiene:** Tracks 4 independent axes (`Sound`, `Meaning`, `Kanji`, `Grammar`) silently in **IndexedDB** using FSRS-inspired stability math—featuring legacy AFK latency clamping, Slip vs. Gap error tagging, and a gentle 5-rep post-break warm-up buffer.
- **Zero-Build Native Modules:** Pure browser ES Modules (`<script type="module">`) with no bundlers, build pipelines, or required backend.

---

## Project Architecture

```text
tsugi-jp/
├── index.html                   # Lightweight PWA shell + fast editorial boot splash
├── manifest.json                # Add-to-Home-Screen PWA manifest (maskable white marble kyusu icons)
├── sw.js                        # Versioned offline Service Worker
├── assets/                      # Consistent white marble kintsugi kyusu brand assets
│   ├── icon.svg                 # Header/favicon emblem
│   ├── icon-192.png             # Maskable PWA icon (192x192)
│   ├── icon-512.png             # Maskable PWA icon (512x512)
│   ├── logo-lockup.png          # Editorial kyusu + Tsugi wordmark lockup
│   └── mark-transparent.png     # Standalone transparent kyusu mark
├── styles/
│   └── theme.css                # Material 3 Expressive tokens (4 themes × Dark/Light, 4 visual styles)
├── data/                        # Read-only static data modules
│   ├── packs.json               # Modular dictionary pack manifest
│   ├── freq-500.json            # Frequency List 1 (#1–500)
│   ├── jlpt-n5.json             # JLPT N5 Core (N5 #1–697)
│   ├── freq-2.json              # Frequency List 2 (#501–1,000)
│   ├── joinery-glue.json        # Joinery Glue (G #1–60: Ko-So-A-Do, 5 W's & Connectors)
│   └── structural-notes.json    # 30 original concise structural schematics (Core #1–20 + Stage 4–5 #21–30)
├── engine/                      # Isolated core logic
│   ├── version.js               # Single source of truth for SemVer & cache keys
│   ├── kana.js                  # Mora parser, pitch contours & confusable distractors
│   ├── bricks.js                # Interactive Kanji component cross-linker & homophone index
│   ├── fsrs.js                  # 4-axis FSRS math, smart router, Rusty triage, warm-up & slip/gap taxonomy
│   ├── semantics.js             # Schema v2 semantic role engine & canonical multi-pack merger
│   ├── grammar.js               # Deterministic clause, Switchyard & verb helper-chain engine
│   ├── audio.js                 # Web Audio chimes + ja-JP speech (+ optional local TTS key)
│   ├── store.js                 # IndexedDB persistence, latency sanitization & sync codes
│   └── app.js                   # Main UI shell, boot probe, library drawer & 80-point self-test runner
└── modes/                       # Interchangeable practice modes
    ├── snap-run.js              # Mode 1: Snap & Run (3-Beat Circuit)
    ├── clause-weaver.js         # Mode 2: Clause Weaver (Board Builder)
    ├── focus-pulse.js           # Mode 3: Focus Pulse (Bench | Sweep | Rusty Radar)
    └── joinery-lab.js           # Mode 4: Joinery Lab (Shift | Slicer | Switchyard)
```

---

## Automated Testing & CI

Tsugi ships with a zero-bundler 2-layer test suite that runs locally in Codespaces and automatically on GitHub Actions (`.github/workflows/test.yml`):

```bash
# 1. Fast unit & real-backup regression tests (zero npm dependencies, Node 20+)
npm run test:unit

# 2. Full Playwright headless Chromium click-through E2E tests
npm install
npx playwright install --with-deps chromium
npm run test:e2e

# Run both layers
npm test
```

- **`tests/unit/engine.test.mjs`**: Replays a real multi-day backup fixture (`tests/fixtures/backup-0.5.6.json`) through `store.importJSON()`, verifying legacy `avgMs` outlier sanitization, Rusty-axis auto-Ear healing outcomes, pattern-based Grammar health, unified Hero CTA routing, stability-weighted Bench Pulse selection, and 1,165-word Schema v2 + 120× Clause Weaver / 60× Switchyard fuzz checks.
- **`tests/e2e/app.spec.mjs`**: Boots a local HTTP server and drives real Chromium across the boot splash, all 4 practice modes (including Clause Weaver solved state and Kanji Brick Sheet), real backup import + reload persistence, Rusty triage auto-Ear, and the full 74-point in-app Self-Test — failing immediately on any uncaught `pageerror` or `console.error`.

---

## Acknowledgments & Licensing

Tsugi is released under the [MIT License](./LICENSE).

Special thanks to **Organic Japanese with Cure Dolly** for the structural perspective on Japanese grammar that inspired this project's mechanical approach, to the `Kellenok/cure-script` community contributors, and to the open-source **FSRS**, **Google Fonts**, and **Material Symbols** projects. See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for full credits, verified links, and copyright boundaries.


