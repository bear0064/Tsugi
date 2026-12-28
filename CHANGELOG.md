# Changelog

All notable changes to **Tsugi (継ぎ)** are documented in this file following [Semantic Versioning](https://semver.org/).

## [0.5.6] - 2026-12-27

### Fixed
- **Clause Weaver `isKanaOnly` ReferenceError (`modes/clause-weaver.js`):** Defined `isKanaOnly` from `ctx.state.settings.scriptMode === 'kana'` inside `render()` so completing a clause no longer throws `Uncaught ReferenceError: isKanaOnly is not defined`.

## [0.5.5] - 2026-12-27

### Fixed
- **Clause Weaver Solved-Banner `ReferenceError` (`modes/clause-weaver.js`):** Defined `activeTokens` in `render()` before the solved-clause token loop so completing a clause no longer throws `Uncaught ReferenceError: activeTokens is not defined` or locks tiles in place.

## [0.5.4] - 2026-12-27

### Removed
- **Legacy `Expand Dictionary (IndexedDB)` UI (`engine/app.js`):** Removed the `+ Add / Import` button, single-word form, and bulk CSV/paste importer from the **Dictionary** tab now that modular Dictionary Packs (`data/packs.json`) handle expansion cleanly. Search now sits full-width across the Dictionary tab, while existing IndexedDB saves/hydration remain 100% backwards-compatible.

## [0.5.3] - 2026-12-27

### Fixed
- **Multi-Pack Game Layout Spacing (`styles/theme.css`):** Styled `#mode-mount-host` as a vertical flex stack (`gap: 12px`) so Snap, Weaver, Pulse, and Lab preserve full spacing when 2+ dictionaries are active.
- **Dynamic Multi-Pack Hero Bar (`engine/app.js`):** Set `.band-bar` grid columns dynamically to `bands.length` so 2- or 3-pack `All` views span full card width without dead space.
- **Single-Pack Stats Footer (`engine/app.js`):** Replaced misleading global Day-0 `Δ` comparisons on single-pack Stats panes (`Freq 1`, `N5`, `Freq 2`) with clean pack-specific completion & frontier summaries while keeping multi-day `Δ` on the `All` pane.
- **Manual Pin & Re-Practice Persistence (`engine/app.js`):** Added `syncCurrentPackBench()` so pinning/unpinning or re-practicing words persists cleanly in `packBenches` across pane switches.

### Changed
- **Pack-Local Number Badges Everywhere (`engine/app.js`, `modes/snap-run.js`, `modes/focus-pulse.js`, `modes/joinery-lab.js`):** Exposed `ctx.formatWordBadge()` so Bench cards, Dictionary rows, Session Receipts, graduation toasts, Snap & Run, Focus Pulse, and Engine Shift consistently display `N5 #...` / `#501+` badges for the active pane.
- **Dense Footprint Mosaic Scaling (`styles/theme.css`, `engine/app.js`):** Added `.heatmap-grid.is-dense` (32 columns, `max-height: 220px` scrollable) when viewing 697–1,165 word panes so the Active 12 list stays immediately reachable.
- **58-Point Automated Self-Test (`engine/app.js`):** Added check `#58` verifying pack-local badge formatting and `packBenches` pin persistence (`Run Self-Test (58)`), and bumped SW cache to `tsugi-jp-0.5.3`.

## [0.5.2] - 2026-12-27

### Fixed
- **Mixed `ん`/`ン` Sound Decode Solvability (`engine/kana.js`, `modes/snap-run.js`):** Added `matchesMoraTile()` comparing normalized hiragana so mixed-script readings (`電気スタンド` `でんきスタンド`, `電子レンジ` `でんしレンジ`) never deadlock when `ん`/`ン` deduplicate onto one keypad button.
- **Solo-Pack Grammar & Self-Test Resilience (`engine/app.js`, `modes/snap-run.js`, `modes/clause-weaver.js`, `modes/joinery-lab.js`):** Exposed read-only `ctx.glueDictionary` (`this.allPacksDictionary`) for clause/Switchyard/Slicer fallbacks, Engine Shift verb fallbacks, Why? schematic linking, tap-to-inspect lookups, and self-test anchors so running **Frequency List 2** solo (with `Freq 1` unchecked) never stalls or throws `TypeError`s.
- **Focus Pulse `Sweep` Pack-Pane Isolation (`modes/focus-pulse.js`):** Filtered `selectPulseWord()` sweep candidates through `getWordsForPackScope()` so locking the pack pane to `N5` or `Freq 2` sweeps strictly within that dictionary.
- **57-Point Automated Self-Test (`engine/app.js`):** Added checks `#55–#57` verifying mixed `ん`/`ン` Sound Decode solvability, solo `Freq 2` grammar resilience, and Focus Pulse Sweep pack-pane isolation (`Run Self-Test (57)`).

## [0.5.1] - 2026-12-27

### Fixed
- **Compound `〜する` & `来る` 6-Step Conjugation (`engine/grammar.js`, `engine/bricks.js`):** Extended `conjugateVerb()`, `buildVerbShiftChoices()`, and `buildInflectedKanjiForms()` to support all compound `〜する` verbs (`結婚する`, `散歩する`, `確認する`, `予約する`, `注文する`, etc.) plus `conditional` (`したら`/`来たら`) and `te_miru` (`してみる`/`来てみる`) across Engine Shift, Verb X-Ray, and Tap-to-Inspect.
- **Large Appliance `canBuy` Context Guard (`data/freq-500.json`, `data/jlpt-n5.json`, `data/freq-2.json`):** Set `canBuy: false` on large `fixture` items (`冷蔵庫`, `洗濯機`, `電子レンジ`, `ベッド`, `本棚`, `机`, `椅子`, `テーブル`) while preserving `canExistInRoom: true` and `canBeCopula: true`, preventing awkward convenience-store prompts.

### Changed
- **Renamed `500 Ladder` → `Dictionary` with Dynamic Pack Band Chips (`index.html`, `engine/app.js`):** Updated the drawer tab and Home manage-deck button to `Dictionary`, and wired the band filter chips dynamically per active pack pane (`B1–B5`, `N5-1–N5-5`, `B6–B10`) while keeping `+ Add / Import` Custom Words tucked cleanly inside.
- **54-Point Automated Self-Test (`engine/app.js`):** Added checks `#53–#54` verifying compound `〜する` 6-step Engine Shift conjugation/choices and the large-fixture `canBuy` guard (`Run Self-Test (54)`).

## [0.5.0] - 2026-12-27

### Added
- **Modular Dictionary Packs (`data/packs.json`, `data/jlpt-n5.json`, `data/freq-2.json`):** Shipped 3 installable Dictionary Packs totaling **1,165 unique canonical words** with Schema v2 semantics:
  - **Frequency List 1 (`freq-1`):** `#1–#500` Core Everyday Japanese (default ON).
  - **JLPT N5 Core (`jlpt-n5`):** `N5 #1–N5 #697` curated modern N5 list (412 auto-linked to `Freq 1` + 285 net-new N5 words covering days of the week, dates/counters, question words, and missing transitive/intransitive verb twins like `開く`/`閉まる`/`消える`/`つく`; 1990s exam fossils excluded).
  - **Frequency List 2 (`freq-2`):** `#501–#1,000` Modern Everyday Japanese (500 net-new words across Bands `B6–B10`, zero overlap with `Freq 1`, 120 auto-linked with `JLPT N5`).
- **Canonical Memory + Pack-Local Numbering (`engine/semantics.js`):** Upgraded `mergeLexiconPacks()` to link overlapping words across packs by homophone-safe `kanji|kana` (so `猫` shares one FSRS record across `#7` and `N5 #12` with instant cross-pack mastery credit, while `花` and `鼻` stay isolated) and exported pack-scope formatting/filtering helpers.
- **Settings → Active Dictionaries & Dedicated Per-Pack Panes (`engine/app.js`, `engine/fsrs.js`, `engine/store.js`, `styles/theme.css`):**
  - Multi-select checkboxes for every installed dictionary pack + 1-tap **Select All / Core Only** toggle in Settings.
  - Automatic **Pack Pane Switcher** (`All | Freq 1 | N5 | Freq 2`) across **Bench**, **Footprint**, **Library**, **Stats**, and all **4 game modes** (auto-hidden when only 1 pack is active so fresh users see zero clutter).
  - Scoped Active 12 benches (`packBenches` + `switchPackScope()`) preserve your 12-word working cap per dictionary without multiplying review debt.
  - Word Joinery inspection sheets now display every pack badge a word belongs to (e.g., `#7 · N5 #12`).
- **52-Point Automated Self-Test (`engine/app.js`):** Expanded to `Run Self-Test (52)`, adding checks `#48–#52` for 3-pack loading, canonical cross-pack linking & homophone isolation, scoped Active 12 auto-crediting, full 1,165-word Schema v2 validation, and per-pack pane isolation.

## [0.4.0] - 2026-12-27

### Added
- **Switchyard — Interleaved Contrast & Circuit-Debug Game (`engine/grammar.js`, `modes/joinery-lab.js`, `styles/theme.css`):** Added a 3rd Joinery Lab mode built specifically for systems thinkers to close the word-bank elimination loophole:
  - **Phase 1 (Zero-Bank Diagnosis):** Tap the exact faulty or shifting bolt directly on the live Japanese track with no multiple-choice clues.
  - **Phase 2 (Contrast or Blind Recall):** Flip the joint using 2–3 razor-sharp minimal-pair switches, or toggle **Blind Recall** to produce the fix unaided from memory before revealing.
  - **6 Interleaved Contrast Families:** `に vs で` (pinpoint vs. action arena), `ある vs いる` (inanimate vs. living existence), `は vs が / も` (spotlight & inclusive shifts), `が vs を · 自他` (role & transitive/intransitive agency), `い-Adj & だ` (self-powered い-adj trap & copula negation), and `Engine Shift` (live sentence polarity/aspect mutations).
  - **Before → After Track Delta:** Side-by-side comparison with audio, universal tap-to-inspect word links, Cure Dolly **Why?** schematic lookup, and shared FSRS grammar + pattern credit.
- **Canonical Multi-Pack Word-Set Architecture (`data/packs.json`, `engine/semantics.js`, `engine/app.js`, `scripts/validate-lexicon.mjs`):** Added `data/packs.json` pack manifest and `mergeLexiconPacks()` with ID-collision guards and automatic Schema v2 normalization so future `#501–1,000` or JLPT N5/N4 packs merge seamlessly into the single shared Active 12 ladder without fragmenting SRS queues.
- **48-Point Automated Self-Test (`engine/app.js`):** Added checks `#46–#48` verifying 60x Switchyard multi-family generation, multi-pack ID deduplication, and pack manifest loading (`Run Self-Test (48)`).

## [0.3.4] - 2026-12-27

### Added
- **Universal Tap-to-Inspect Japanese Words (`engine/bricks.js`, `engine/app.js`, `styles/theme.css`):** Added `linkifyJapaneseWordsHTML()` and `findWordForToken()` (supporting kanji, katakana, kana-only dictionary words, and conjugated kanji verb forms like `買った`, `読んだ`, `買わない`, `食べて` without false-matching particles) wired through a single global delegated `[data-inspect-word]` listener opening `openWordInspectSheet()` on top of any mode or modal.
- **Solved & Reference Surfaces Made Inspectable (`modes/clause-weaver.js`, `modes/snap-run.js`, `modes/focus-pulse.js`, `modes/joinery-lab.js`, `engine/app.js`):**
  - **Clause Weaver (solved/walkthrough):** Tappable word tokens in the solved banner, explanation blurb, and carriage cards (while card edges still play chunk audio).
  - **Why? Structural Schematic modal:** Every Japanese example word in the summary blurb, tip box, and example train cars opens the Word Joinery sheet on top of the schematic without losing your place.
  - **Snap & Run (Beat 1 Repair & Beat 3 Read):** 1st tap on kanji peeks furigana inline; 2nd tap (or 1st tap on kana/katakana words) opens the full Word Joinery sheet; explanation blurbs, A/B dialogue tokens, and homophones are all tappable.
  - **Focus Pulse & Joinery Lab:** Post-reveal/post-miss words, homophones, Engine Shift base verbs, and solved Unspaced Slicer chunks/explanations are inspectable without spoiling active quizzes.
- **45-Point Automated Self-Test (`engine/app.js`):** Fixed the Settings button count label (`Run Self-Test (45)`) and added checks `#44–#45` verifying Japanese word linking and token resolution.

## [0.3.3] - 2026-12-27

### Added
- **Expandable Semantics Engine (`engine/semantics.js`):** Schema v2 (`SEMANTICS_SCHEMA_VERSION = 2`) with homophone-safe `kanji|kana` overrides, plural/mass/proper/location/subject English formatters, `adjClass` × `domain` compatibility matrix (`isAdjCompatibleWithNoun()`), hard invariant guards, and runtime normalization for future 500–1,000 word packs and custom words.
- **Lexicon CLI Validator & Fuzz Harness (`scripts/validate-lexicon.mjs`):** Zero-dependency Node script that validates/migrates any frequency JSON (`--write`) and runs a 500-iteration Clause Weaver & Snap & Run semantic coherence fuzz check.
- **43-Point Automated Self-Test (`engine/app.js`):** Added checks `#41–#43` verifying homophone isolation (`花` vs `鼻`), full 500-word schema validation, and a 120-iteration Clause Weaver fuzz check.

### Changed
- **Complete `data/freq-500.json` Metadata Audit:** Rebuilt all 500 entries cleanly from canonical tags with Schema v2 `semantics` metadata, fixing homophone collisions (`花`/`鼻`, `箸`/`橋`), plural/mass articles (`眼鏡`, `服`, `靴`, `箸`, `野菜`, `ラーメン`, `ケーキ`, `ネット`), non-buyable/non-room items (`太陽`, `月`, `電車`, `飛行機`, `メール`, `レシート`), and explicit `adjClass` labels on all 59 adjectives.
- **Zero-Fallback Clause Weaver Gating (`engine/grammar.js`, `modes/clause-weaver.js`):** Replaced all unfiltered object fallbacks and raw `.meaning` string leaks across every template, fixed the `existObj` breakdown/opener mismatch, removed `でんしゃ` from read arenas, restored `日本` as a proper-noun destination (`"to Japan"`), and enforced `adjClass` compatibility on all `i_adj` clauses.
- **Runtime Normalization & Offline Cache (`engine/app.js`, `sw.js`):** Normalized base + custom dictionaries in `rebuildDictionary()` and added `./engine/semantics.js` to `CORE_ASSETS` under `tsugi-jp-0.3.3`.

## [0.3.2] - 2026-12-27

### Added
- **Initial Lexicon `semantics` Metadata (`data/freq-500.json`, `engine/grammar.js`):** Embedded per-entry `semantics` flags and initial overrides for `おかね`, `じかん`, `ことば`, `なまえ`, `にほんご`, `にほん`, and `でんしゃ`.

## [0.3.1] - 2026-12-27

### Fixed
- **Proper-Noun & Predicate Gloss Guards (`engine/grammar.js`, `data/freq-500.json`):** Added initial `proper_noun` handling for `日本` and parenthetical stripping for adjective glosses.

## [0.3.0] - 2026-12-27

### Changed
- **Initial Lexicon Semantic Re-Tagging (`data/freq-500.json`, `engine/grammar.js`):** Split generic noun `object` tags into semantic role buckets (`tangible`, `mass`, `abstract`, `pronoun`, `number`, `body`, `color`, `event`).

## [0.2.5] - 2026-12-27

### Fixed
- **Initial Article & Clause Formatting Pass (`engine/grammar.js`):** Added initial uncountable noun article suppression and `買う`/`ある` checks.

## [0.2.4] - 2026-12-27

### Fixed
- **Focus Pulse Transition Pacing (`modes/focus-pulse.js`):** Extended post-answer reveal pause (1,250ms Ear / 800ms visual) with clean timer cancellation.

## [0.2.3] - 2026-12-27

### Fixed
- **Bench Rotation & Telemetry Guards (`engine/fsrs.js`):** Prevented axis-balance zero-collapse during full bench rotation, clamped legacy `avgMs`, and protected same-day daily snapshots.

## [0.2.2] - 2026-12-27

### Added
- **Clause Weaver Drag & Tap-to-Move Reordering (`modes/clause-weaver.js`, `styles/theme.css`):** Added pointer/touch + HTML5 drag-and-drop reordering, tap-to-select/move swapping, and per-tile `×` removal so learners can fix a single carriage without clearing the whole train.

## [0.2.1] - 2026-12-27

### Added
- **First-Run "How Tsugi Works" Card (`engine/app.js`, `engine/store.js`, `styles/theme.css`):** Displays a compact, dismissible 3-bullet overview on Bench for brand-new learners (`totalReps < 15`) explaining Active 12, 3-pip graduation, and the 4 shared modes, then retires automatically after burst #1.
- **Plain-English Learning Snapshot & `?` Metric Guide (`engine/app.js`, `styles/theme.css`):** Renamed researcher labels for public clarity (`Learning Snapshot`, `Current 12 Stability`, `Tricky / Slow Words`, `lower = more balanced`), added a 1-tap `?` metric legend inside the Stats card, and added a local-device storage note.
- **40-Point Automated Self-Test (`engine/app.js`):** Added checks `#39–#40` verifying AFK latency caps and `introDismissed` state hydration.

### Fixed
- **AFK Latency Cap (`engine/fsrs.js`):** Capped single-card `responseMs` fed into `avgMs` at `15s` for word recall and `35s` for clause assembly so distracted/paused cards no longer distort pace medians or trigger false slow-word flags.
- **Session Receipt Bench-Rotation Clarity (`engine/app.js`, `styles/theme.css`):** Suppressed misleading negative stability deltas (`-17%` / `-33%`) on Session Receipts whenever mastered words graduate and rotate fresh `0%` words onto the bench, displaying a clean `bench rotated` chip instead.

## [0.2.0] - 2026-12-27

### Added
- **Cure Dolly Stage 4–5 Expansion (`data/structural-notes.json`, `engine/grammar.js`, `modes/joinery-lab.js`):** Expanded the Mechanics Pattern Log from 20 → **30 schematics**, adding 10 high-ROI Lessons 21–40 structures (`#21 ては/ても`, `#22 から/ので`, `#23 そうだ/らしい`, `#24 ように`, `#25 Conditional たら`, `#26 Trial てみる/ておく`, `#27 ていく/てくる`, `#28 ところ`, `#29 じゃない/ではない`, `#30 Embedded か`). Extended **Engine Shift** to a 6-step mutation ladder (`Negative` → `Past` → `Ongoing` → `Potential` → `If たら` → `Try みる`).
- **Dynamic Hero CTA & Sub-Mode Router (`engine/fsrs.js`, `engine/app.js`):** Replaced the static `Start Snap & Run Circuit` hero button with `getSmartModeRoute()`, dynamically routing straight into the exact sub-mode your stats call for (`Sweep Rusty Words · Pulse`, `Train Verb Stems · Lab`, `Build Clauses · Weaver`, `Blind Ear Drill · Pulse`, `Kanji Reflex · Pulse`, or `Start Snap & Run Circuit`).
- **Spotlight Context Tags on `は`/`が` Clauses (`engine/grammar.js`, `modes/clause-weaver.js`, `styles/theme.css`):** Displays a pragmatic context cue above `は`/`が` Weaver prompts and provides spotlight-shift coaching (plus Core `#3` credit) when swapping Topic `は` vs. Subject `が`.
- **Pattern-Level Grammar Tracking (`IMP-03`) & Independent Ear Stats (`engine/fsrs.js`, `engine/store.js`, `modes/*.js`):** Tracks FSRS stability per structural grammar pattern (`state.grammarPatterns`) and tracks blind auditory comprehension separately (`state.earStats`) without breaking `v0.1.x` saves.
- **38-Point Automated Self-Test (`engine/app.js`):** Added checks `#33–#38` verifying 30 schematics, Smart Mode routing, `Grad+Rusty` accounting, split Word/Clause pace, `IMP-03` pattern tracking, `たら`/`てみる` Engine Shift, and `は`/`が` Spotlight coaching.

### Fixed
- **Killed the `見る` Catch-All & Unblocked Starved Core Lessons (`engine/grammar.js`):** Added natural object-verb templates (`使う`, `買う`, `持つ`, `ある`) and explicit lesson triggers for Core `#2` (`∅が`), `#7` (`だ/です`), `#14` (`も`), `#18` (`と`), and `#20` (Transitive/Intransitive), plus Stage 5 `#29` (`じゃない`).
- **Total `Grad` + `Rusty` Subset Accounting (`engine/fsrs.js`, `engine/app.js`):** `Grad` now reports total graduated words (matching Bench) with `Rusty` as a tracked subset, normalizing legacy `v0.1.x` baselines so `Δ Grad` never reads negative from normal decay.
- **Split Word Recall Pace vs. Clause Assembly Pace (`IMP-02`, `engine/fsrs.js`, `engine/app.js`):** Separates Word Recall median latency (`sound`/`meaning`/`kanji`) from Clause Assembly latency (`grammar`) and applies relative `1.5×` median latency cutoffs for Friction Outliers.
- **Playtest UI Polish (`styles/theme.css`, `engine/grammar.js`, `engine/fsrs.js`, `engine/app.js`):** Fixed Beat 3 stepper pill contrast (`3 · Read` now stands out cleanly over completed pills), added `ね`/`よ` nuance glosses to Beat 3 conversational B-lines, and separated true zero-mistake `✓ clean` counts from retried solves in Mechanics.

## [0.1.6] - 2026-12-25

### Fixed
- **Clause Weaver Repetitive `見る` Loop (`BUG-08`, `modes/clause-weaver.js`):** Added `buildWeaverPool()` (blending Active 12 with up to 8 rotating already-graduated verb/noun/adjective anchors) and `selectDiverseWeaverPuzzle()` (6-clause anti-repeat ring buffer + back-to-back Engine verb suppression while preferring clauses containing an Active 12 word). Eliminates repetitive `[Subject] が [Item] を 見る` runs when Active 12 is heavy on katakana objects, without altering FSRS math.
- **32-Point Automated Self-Test (`engine/app.js`):** Added check #32 verifying graduated anchor blending and anti-repeat Engine filtering.

## [0.1.5] - 2026-12-25

### Fixed
- **Clause Weaver Hint Help-Abuse (`BUG-07`, `modes/clause-weaver.js`, `styles/theme.css`):** Replaced unlimited auto-placing Hint taps with a 3-stage scaffolding contract:
  1. **Tap 1 (`Hint`):** Shows a Cure Dolly grammatical role cue (e.g., *"Next: the arena / location-of-action particle"*) and spotlights the relevant dock without giving away the character; solving from a role cue caps FSRS at Grade 3 (`Good`).
  2. **Tap 2 (`Place 1 Tile`):** Places at most **1 tile per clause** (persisting across Undo/Clear) and marks the solve assisted (`peeked: true` → Grade 2 `Hard` cap; lesson logged `unassisted: false`).
  3. **Tap 3 (`Reveal`):** Opens a full **Guided Walkthrough** (audio, tappable carriages, Plain/Polite, `"Why?"` schematic) with **0 positive FSRS credit**, no `clausesBuilt` or `solvedLessons` increment, and 1 honest grammar lapse on the primary engine word.
- **31-Point Automated Self-Test (`engine/app.js`):** Added check #31 verifying `describeWeaverCue()` non-leakage and all 4 `resolveWeaverCredit()` states (`clean`, `cued`, `assisted`, `revealed`).

## [0.1.4] - 2026-12-25

### Added
- **Live Graduation Callouts (`engine/app.js`):** Automatically detects when words graduate off Active 12 during play and fires a concise competence callout naming both the mastered word and the new rank joining the bench (silenced cleanly on app boot, sync/JSON restores, and resets).
- **Session Receipt on Bench (`engine/fsrs.js`, `engine/app.js`, `styles/theme.css`):** Added read-only `computeSessionReceipt()` tracking burst attempts, accuracy, clauses built, axes moved, and graduations across study modes; returning to **Bench** after ≥ 3 attempts renders a dismissible finish-line recap with a 1-tap **Open Stats →** link.
- **Weakest-Axis Mode Nudge (`engine/fsrs.js`, `engine/app.js`, `styles/theme.css`):** Added read-only `getWeakestAxisNudge()` tagging the Bench mode card feeding your lowest-stability axis (when axis spread ≥ 10 pts) with a `Focus` pill while preserving full mode autonomy.
- **30-Point Automated Self-Test (`engine/app.js`):** Added checks #29–#30 verifying weakest-axis nudge logic and Session Receipt delta/suppression math. Zero changes to FSRS scheduling, weights, or graduation criteria so the Week-1 control stays pure.

### Fixed
- **Stats Tab Color Token (`styles/theme.css`):** Normalized `var(--text)` references in `.stats-*` to the palette token `var(--ink)` for consistent light/dark contrast.

## [0.1.3] - 2026-12-25

### Added
- **Screenshot-Ready `Stats` Tab (`index.html`, `styles/theme.css`, `engine/app.js`):** Added a 5th read-only Library drawer tab (**Stats**) displaying a single-screen $N=1$ telemetry card: version/skin/cohort header, 4 KPI tiles (`Global Accuracy`, `Active 12 Pace`, `Axis Spread`, `Structure`), 4-Axis Stability vs. Effort table (`%`, `Reps`, `Miss`), normalized Friction outliers (`×` median latency), and 1-tap `Copy Telemetry JSONL` + `Export Full JSON` buttons.
- **Automatic Daily Checkpoints (`engine/fsrs.js`, `engine/store.js`):** Added `recordDailySnapshot()` storing up to 30 compact local-day entries in `state.dailySnapshots[]` (~220 bytes/day) to power automatic multi-day deltas (`Δ vs Day 0`) without touching FSRS weights or gameplay.
- **28-Point Automated Self-Test (`engine/app.js`):** Added check #28 verifying same-day snapshot upserts and multi-day delta preservation.

## [0.1.2] - 2026-12-25

### Fixed
- **Critical Boot SyntaxError (`engine/app.js`):** Renamed duplicate `const r1` in Check #27 of `runSelfTest()` (`tr0`/`tr1`/`tr2`) that collided with `const r1` earlier in the same function (L1401), preventing `engine/app.js` from parsing in `v0.1.1`.
- **Silent Boot Failure Guard (`index.html`):** Added an inline `window` error fallback so any module parse/load error prints the exact filename and line number on screen instead of leaving a blank stage.

## [0.1.1] - 2026-12-25

### Added
- **Tightened Telemetry JSONL Snapshot (`engine/fsrs.js`, `engine/app.js`):** Extracted pure read-only `buildTelemetrySnapshot()` adding cumulative `reps` per axis (volume denominator), global `totalLapses`, Active 12 `medianMs` (bench baseline speed), and `axisSpread` (`max - min`) to the 1-tap **Copy Telemetry JSONL** output—zero changes to FSRS math or UI so the Week-1 control stays pure.
- **27-Point Automated Self-Test (`engine/app.js`):** Added check #27 verifying `buildTelemetrySnapshot()` math (`reps`, `totalLapses`, `medianMs`, and `axisSpread`).

## [0.1.0] - 2026-12-25

### Fixed
- **BUG-01 · Zero Duplicate-Glyph Mora Tiles (`engine/kana.js`):** Removed the kanji `'一'` distractor from `CONFUSABLES['ー']` (which rendered as an identical second dash on katakana words like `スプーン`) and enforced strict `kana` + `hira` + `romaji` deduplication in `buildSoundTiles()` so identical tiles (`-`/`-`, `っ`/`っ`) never collide.
- **BUG-02 · Circuit Pill Single-Line Truncation (`modes/snap-run.js`, `styles/theme.css`):** Added `.rail-word` nowrap ellipsis and pinned `.rail-rank` with `flex-shrink: 0` so Active 12 circuit chips never wrap mid-word (`スプー` / `ン`).
- **BUG-03 · Demonstrative Gloss Guard (`engine/grammar.js`):** Fixed Template G demonstrative handling so `あれ` + `いい` renders cleanly as `"That over there is good."` instead of `"This that over there is good."`.
- **BUG-04 · Yoon Pitch Contour Width (`engine/kana.js`, `styles/theme.css`):** Dynamically widens pitch grid columns (`--mora-step: 28px`) with `white-space: nowrap` whenever a word contains a 2-character yoon mora (e.g., `きょ` in `#26 今日`).
- **BUG-05 · Friendly `TSUGI1:` Truncation Guard (`engine/store.js`):** Validates base64 length/charset and wraps decoding in a friendly error pointing to **Export JSON** instead of surfacing a raw `atob()` exception when chat apps clip long sync strings.
- **BUG-06 · Release Hygiene & PWA Polish (`manifest.json`, `README.md`, `THIRD_PARTY_NOTICES.md`, `engine/version.js`, `sw.js`, `index.html`):** Cut clean `v0.1.0` SemVer + Service Worker cache key (`tsugi-jp-0.1.0`), added `"id": "./"` and `"any maskable"` icons to `manifest.json`, and synced docs to all 4 modes.

### Added
- **1-Tap Telemetry JSONL Snapshot (`engine/app.js`):** Added **Copy Telemetry JSONL** in Settings to copy a compact 1-line longitudinal snapshot (version, style/theme, mosaic counts, 4-axis balance, clauses built, solved lessons, and friction items) for external `$N=1$` tracking.
- **26-Point Automated Self-Test (`engine/app.js`):** Added checks #23–#26 verifying Sound Decode glyph deduplication, yoon pitch width, demonstrative gloss clean-up, and truncated `TSUGI1:` error handling.

## [0.1.0-beta.11] - 2026-12-25

### Added
- **Joinery Lab Mode (`modes/joinery-lab.js`, `engine/grammar.js`, `index.html`, `sw.js`):** Adds a 5th bottom-nav tab (`Lab`) housing two deterministic micro-drills on your Active 12 pool:
  - **Engine Shift:** 4-step Cure Dolly verb-stem mutator (`Negative` → `Past` → `Ongoing` → `Potential`, Plain/Polite, Quiz with morphological stem-trap distractors or zero-choice Recall) with live Stem-Shift X-Ray and automatic Mechanics log tracking.
  - **Unspaced Slicer (`wakachigaki`):** Tap between characters of natural unspaced Japanese clauses to slice logical carriages (`カフェで | 本を | 読む`), revealing color-coded tappable audio carriages on solve.
- **Quiet Tokyo Transit Board UI Style (`styles/theme.css`, `engine/app.js`):** Adds **`Transit`** (`Editorial | Braun | Transit | Classic`) in Settings → Appearance with JR East/Tokyo Metro signage geometry, left station-line accent bars, and 5 Tokyo-line colors across the Band 1–5 coverage bar.
- **Word Inspector Verb Engine X-Ray (`engine/app.js`, `styles/theme.css`):** Tapping any verb in Active 12 or the 500 Ladder now unfolds an interactive Plain/Polite stem-shift table (`Neg`, `Past`, `Doing`, `Want`, `Can`) with 1-tap audio.
- **22-Point Automated Self-Test (`engine/app.js`):** Adds checks #21 (Engine Shift 4-choice morphological distractors) and #22 (15x Unspaced Slicer cut-index boundary verification).

## [0.1.0-beta.10] - 2026-12-25

### Fixed
- **Cross-Theme 500-Word Mosaic Contrast (`styles/theme.css`, `engine/app.js`):** Separated `Active 12` (secondary accent with crisp inset outline) from `Graduated` (emerald `--ok`) so Matcha Grove cells never collide, and added `Seen` (`--muted`) to the legend with tooltips so every color is accounted for.

### Added
- **Auto-Tracked Cure Dolly Pattern Log (`engine/store.js`, `engine/fsrs.js`, `modes/snap-run.js`, `modes/clause-weaver.js`, `engine/app.js`):** Quietly logs each of the 20 structural lessons solved in Snap & Run and Clause Weaver (distinguishing clean unassisted solves from hinted/retried rounds) and renders live mastery progress inside the **Mechanics** drawer tab.
- **Tactile `Braun` Hardware UI Style (`styles/theme.css`, `engine/app.js`):** Added a Dieter Rams-inspired **Braun** visual mode (inset telemetry wells, monospaced numeric labels, crisp 6px tactile hardware keys) alongside **Editorial** and **Classic** in Settings → Appearance, plus `@media (prefers-reduced-motion: reduce)` support.
- **Kanji-Zero Actionable Nudge (`engine/app.js`, `styles/theme.css`):** Surfaces a 1-tap `Text Pulse` shortcut inside the Progress Snapshot when `Kanji` sits at 0% alongside strong `Sound`/`Meaning` scores.
- **20-Point Automated Self-Test (`engine/app.js`):** Adds checks #19 (Cure Dolly pattern log tracking) and #20 (heatmap `seen` accounting & UI style tokens).

## [0.1.0-beta.9] - 2026-12-25

### Added
- **Editorial Visual Style & Switcher (`styles/theme.css`, `engine/store.js`, `engine/app.js`):** Introduces an architectural **Editorial** default style (1px hairlines, crisp radii, flat studio surfaces, tabular numerals on timers/ranks/stats) with a 1-tap `Editorial | Classic` toggle in Settings → Appearance.
- **Segmented 5-Band Coverage Bar (`engine/fsrs.js`, `engine/app.js`, `styles/theme.css`):** Replaces the single flat coverage sliver on Home with 5 independent Band segments (`B1`–`B5`) so early Band 1 mastery fills visibly.
- **True SVG Pitch-Accent Contours (`engine/kana.js`, `styles/theme.css`):** Replaces CSS border pitch lines with scaled inline SVG contour curves, mora dots, and downstep highlights.
- **Drawer Progress Snapshot (`engine/fsrs.js`, `engine/app.js`, `styles/theme.css`):** Adds a tappable **500-Word Micro-Heatmap** (25×20 mosaic), **4-Axis Balance Strip** (`Sound`, `Meaning`, `Kanji`, `Grammar`), and **Friction / Leech Callout** inside the Active 12 drawer tab without cluttering the Home screen.
- **Tactile Web Haptics (`engine/audio.js`, `engine/store.js`, `engine/app.js`):** Fires subtle Android vibration patterns on snaps, joins, misses, and graduations (toggleable in Settings, safe no-op on unsupported devices).
- **18-Point Automated Self-Test (`engine/app.js`):** Adds checks #17 (SVG pitch contour rendering) and #18 (5-band coverage & 500-word diagnostics).

## [0.1.0-beta.8] - 2026-12-25

### Changed
- **Persisted `Bench | Sweep` Pool Scope (`engine/store.js`, `modes/focus-pulse.js`):** Saved `pulsePoolScope` in `state.settings` so your Bench/Sweep preference survives tab switches and reloads.
- **Strict-by-Default `Ear` Mode (`modes/focus-pulse.js`):** Turning `Ear` ON automatically switches Focus Pulse to `Recall` (zero multiple-choice elimination crutches), while still allowing manual `Quiz` mode with a 1-tap `try Recall` shortcut.
- **Cleaner 2-Row Mobile Pulse Bar (`modes/focus-pulse.js`, `styles/theme.css`):** Split Pulse controls into two balanced compact rows (`.pulse-controls` / `.pulse-ctrl-row`) so toggles never crowd narrow phone screens.
- **16-Point Automated Self-Test (`engine/app.js`, `modes/focus-pulse.js`):** Exported `selectPulseWord()` and added checks #15 and #16 verifying `Sweep` `<4`-word Bench fallback and `>=4`-word weighted selection.

## [0.1.0-beta.7] - 2026-12-25

### Fixed
- **Focus Pulse Sweep Guard & Offline Ear Fallback (`modes/focus-pulse.js`):** Automatically falls back to `Bench` if fewer than 4 words have been seen yet, and marks `peeked = true` when offline TTS fallback reveals the script.
- **README & Version Sync:** Removed the bottom GitHub Pages blurb from `README.md` and synced version/cache identifiers to `0.1.0-beta.7`.

## [0.1.0-beta.6] - 2026-12-25

### Changed
- **Focus Pulse `Bench | Sweep` Pool Toggle (`modes/focus-pulse.js`):** Keeps Snap & Run and Clause Weaver locked to the Active 12 while letting Focus Pulse optionally blend seen/graduated words for breadth.
- **Honest `Ear` Controls (`modes/focus-pulse.js`):** Surfaces both `kanji · kana` on `peek script` and a 1-tap `try Recall` shortcut during `Ear` + `Quiz` rounds.
- **Home Readout Polish (`engine/app.js`):** Relabels `Frontier` to `Max Rank` with a tooltip and gives the coverage bar a cleaner minimum visible fill once words graduate.

## [0.1.0-beta.5] - 2026-12-24

### Fixed
- **Gemini 3.8 TTS Migration & WAV Header Guard (`engine/audio.js`):** Replaced deprecated `gemini-2.5-flash-preview-tts` with `gemini-3.8-flash-lite-tts` → `gemini-3.8-flash-tts` on `v1beta`, stripped the English instruction prefix so Gemini 3.8 receives strictly the verbatim Japanese transcript with `languageCode: 'ja-JP'`, and added explicit RIFF/WAV header detection so complete WAV responses decode cleanly without double-wrapping headers or popping on byte 0.
- **Permanent Graduation Deadlock in `kana` Mode (`engine/fsrs.js`, `modes/snap-run.js`, `engine/app.js`):** Guarded `kanjiMet`, `weakestAxis()`, and `getWordMasteryPips()` against `scriptMode === 'kana'` so learners practicing in Kana-only mode can earn all 3 pips and graduate Kanji words normally.
- **Duplicate Tokens From Clause Weaver `Hint` (`engine/grammar.js`, `modes/clause-weaver.js`):** Added `getNextWeaverHint()` to parse already-placed carriages (including valid reordered carriages and `は`/`が` topic swaps) and suggest the true next missing piece with zero duplicates.

### Added
- **Tap-to-Peek Furigana on Snap & Run Beat 2 (`modes/snap-run.js`, `engine/grammar.js`):** Turned every Beat 2 clause token (`pre`, `post`, `prefixTokens`, and kanji verb stems) into an interactive tap-to-peek furigana button so Stage 4 modifiers and unfamiliar kanji never stall particle coupling.
- **Re-Practice / Un-Graduate & Guarded Reset Progress (`engine/app.js`):** Added a 1-tap **Re-Practice** button on Mastered words in the 500 Ladder and Shared Brick Sheet to return rusty words to your Active 12, plus a confirmation-guarded **Reset Progress** button in Settings (keeping your optional Gemini API key intact).
- **Hands-Free Update Ready Banner (`engine/app.js`, `styles/theme.css`):** Added Service Worker `updatefound` / `controllerchange` listeners to display a crisp **"New Tsugi version ready → Reload"** banner automatically after GitHub Pages deploys.
- **14-Point Automated Self-Test (`engine/app.js`):** Added automated checks verifying `kana`-mode graduation non-deadlock and post-reorder duplicate-free Clause Weaver hints.

## [0.1.0-beta.4] - 2026-12-24

### Added & Fixed
- Fixed unsolvable `好きだ` Clause Weaver puzzle, fixed FSRS axis starvation and 1-rep instant graduation, replaced Beat 3 exchange text with interactive tap-to-peek ruby tokens, added Stage 4 Potential Form & Direct Noun Modifiers, added 3 varied A-line openers per template, and added semantic Category tagging to `+ Add / Import`.

## [0.1.0-beta.3] - 2026-12-24

### Added
- Semantic Clause Engine with `Plain ↔ Polite` toggle and 2-line conversational micro-exchanges, Focus Pulse `Text | Ear` & `Quiz | Recall`, Snap & Run `EN → JP` Active Output & same-POS distractors, flexible Clause Weaver grading, `Spaced | Natural` unspaced reading, Bulk CSV/TSV/Paste importer, OS storage persistence, `TSUGI1:` Clipboard Sync Codes, and hardened mobile audio.

## [0.1.0-beta.2] - 2026-12-24

### Added & Fixed
- Interactive Kanji Joinery (`engine/bricks.js`), Bench Word Inspector, homophone callouts, `+ Add Word`, tappable carriage audio, Focus Pulse pause, Clause Weaver slot dots & Peek Glosses, desktop keyboard shortcuts, verified Cure Dolly & `cure-script` links, and `〜ている` `て`-stem fix.

## [0.1.0-beta.1] - 2026-12-24

### Added
- Initial modular zero-build ES Module PWA release with Active 12 Frequency Ladder (500 words), Snap & Run, Clause Weaver, Focus Pulse, invisible 4-axis FSRS in IndexedDB, and 20 original structural schematics.
