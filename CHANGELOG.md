# Changelog

All notable changes to **Tsugi (継ぎ)** are documented in this file following [Semantic Versioning](https://semver.org/).

## [0.5.16] - 2027-01-01

### Added
- **Ko-So-A-Do Pointer Joinery Strip (`engine/fsrs.js`, `modes/snap-run.js`, `modes/focus-pulse.js`, `engine/app.js`, `styles/theme.css`):** Added deterministic `getKosoadoJoinery()` and `renderKosoadoJoineryHTML()` covering all 28 `ko-so-a-do` pointers (`これ/ここ/この/こんな/こう/こちら/こっち` families), reusing the empty Kanji Bricks slot on **New Word · Seed**, **Missed / Join Repair**, and **Word Joinery Inspector** to show the `prefix (zone) + tail` split and 4-way compass (`こ me · そ you · あ far · ど ?`) with zero pre-solve spoilers.
- **Library `Rusty:` Scope Chips (`engine/app.js`, `styles/theme.css`):** Added a conditional **`Rusty:`** chip row directly beneath **`Friction:`** in Tsugi Library's Active 12 tab showing each decaying word and its rusty axis (`Sound` / `Meaning` / `Kanji`) as a tappable pill—eliminating the need to thumb-snipe microscopic mosaic dots—and updated the mosaic caption accordingly.

### Fixed
- **Same-Family Charge Rail Spacing Guard (`modes/snap-run.js`):** Extracted `selectChargeQueue()` to prevent loading two words from the same `getWordDistractorFamily()` (such as `あっち` + `こっち` or `こんな` + `どんな`) into the same 3-card Charge Rail whenever alternative bench words exist.
- **Conditional (`〜たら`) Everyday A+B Close (`engine/grammar.js`):** Replaced mismatched timing openers (`いつ休みますか？` / `いつにしますか？`) with natural planning openers (`どうしましょうか？` / `何かいい考えはありますか？`) and closed Casual/Everyday conditional B-lines cleanly with `どう？` / `どうですか？` (*"How about if I…?"*).
- **`今` + Non-Past English & Opener Alignment (`engine/grammar.js`):** Updated `今` + non-past clauses to render natural near-future English (*"I'm about to…"*) paired with a matched `今は何をしますか？` opener instead of habitual *"Right now, I…"* clashing with `これから`.

### Changed
- **92-Point In-App Self-Test & CI Coverage (`engine/app.js`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`, `sw.js`, `engine/version.js`, `package.json`):** Added Self-Test checks `#89–#92` plus matching `v0.5.16` unit tests and E2E assertions; bumped SemVer and offline cache (`tsugi-jp-0.5.16`).

## [0.5.15] - 2027-01-01

### Added
- **Inline First-Contact Seed Card in Snap Beat 1 (`engine/fsrs.js`, `modes/snap-run.js`, `styles/theme.css`):** Unintroduced `0`-rep words now open with a calm in-place **New Word · Seed** card (kanji + furigana, pitch contour, `Hear` / `0.75×`, meaning + POS, kanji bricks, and sound-alikes) before entering quiz recall. Dismissing sets `rec.introduced = true` with **zero FSRS mastery credit**.
- **Tappable Charged Rail Chips with Dwell-Time Offset (`modes/snap-run.js`, `engine/app.js`, `styles/theme.css`):** Already-charged Beat 1 chips (`is-charged`) in the top Charge Rail now open the Word Joinery Inspector on tap so you can pause and consolidate a recent word without leaving the circuit—while active (`is-focus`) and pending (`???`) chips stay strictly locked and inspector dwell time is excluded from the active card's response timer.

### Fixed
- **Premature `ladder` Kanji Shock (`engine/fsrs.js`):** Tightened `shouldShowKanji()` in `ladder` mode from `(sound.reps + meaning.reps) >= 2` to `sound.reps >= 2 && meaning.reps >= 2 && sound.s >= 1.1 && meaning.s >= 1.1` so `1`-rep cold words stay in kana until both sound and meaning have footing.
- **Focus Pulse Cold-Start Guard (`modes/focus-pulse.js`):** `pickWeightedBenchWord()` now prefers already-introduced bench words when available (falling back gracefully on Day 0), preventing blind timed ambushes on freshly rotated `0`-rep words.
- **Mobile Long-Press Selection & OS Lookup Hygiene (`styles/theme.css`):** Locked accidental text selection and OS Look Up / Translate callouts strictly on active gameplay surfaces (`.stage-card`, `.choice-btn`, `.tile-btn`, `.rail-chip`, `.pulse-core`, `.read-tok`, etc.) while keeping Settings, sync codes, and the Word Inspector copyable, and increased bottom scroll clearance above the floating navigation bar.
- **`Lab · Listen` 1-Tap `Got It` Advance (`modes/joinery-lab.js`):** Tapping **`Got It`** on an already-revealed `Self-Check` clause now advances immediately to the next blind clause (removing the redundant post-grade hold), while **`Missed`** retains the review hold (`Next Clause →`).
- **Joinery Glue Question & Dialogue Pragmatics (`engine/grammar.js`):** Fixed `どんな / どの + 好き` to emit natural Casual (`好き？`) and Everyday polite (`好きですか？`) questions with zero orphan `です` wrap and zero duplicate punctuation, corrected `どんな [noun] が` carriage glosses from `[target]` to `[subject]`, restricted `好き` nouns to preference categories (blocking absurd collocations like `パスポート + 好き`), and fixed `こんな / この + が` A+B openers to ask backward-spotlight questions (`どんな…がですか？` / `どの…がですか？`) so B's `が` answer is pragmatically natural.

### Changed
- **88-Point In-App Self-Test & CI Coverage (`engine/app.js`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`, `sw.js`, `engine/version.js`, `package.json`):** Added Self-Test checks `#85–#88` plus matching unit and Playwright E2E assertions; bumped SemVer and offline cache (`tsugi-jp-0.5.15`).

## [0.5.14] - 2026-12-31

### Added
- **True Live Register Inputs in Clause Weaver & Snap Beat 2 (`engine/grammar.js`, `modes/clause-weaver.js`, `modes/snap-run.js`):** Displayed the `タメ口 · Casual` / `丁寧 · Everyday (です/ます)` context badge *before* solving and served matching `です`/`ます` tiles, verb forms, and Everyday helper choices natively—eliminating the post-solve `だ → です` bait-and-switch.
- **Opt-In `Quiz | Recall` Toggle on Snap Beat 1 Meaning Recall (`engine/store.js`, `modes/snap-run.js`):** Added a persistent `snapMeaningInput` (`Quiz` / `Recall`) switch matching Focus Pulse so learners can stay on fast 1-tap family-tight `Quiz` or flip to zero-choice free recall anytime.
- **Joinery Glue & Intransitive Beat 2 Templates (`engine/grammar.js`):** Added dedicated Beat 2 templates for `Glue` prenominal pointers (`この/その/あの/どの`, `こんな/そんな/あんな/どんな`) and intransitive verbs (`休む`, `寝る`, `走る`, etc.), and prioritized your 3 charged words when picking Beat 2 circuits.

### Fixed
- **Joinery Glue Bench Rank-Flooding & Queue Balance (`engine/fsrs.js`, `modes/snap-run.js`):** Capped Glue-only words at 3 concurrent Active 12 slots in `All` scope (mirroring the Katakana Fast Lane; solo `Glue` scope still fills all 12) and reserved at least 1 content noun/verb/adj in Snap's 3-card Charge Rail.
- **Family-Matched Glue Distractors & Accurate POS Labels (`engine/fsrs.js`, `modes/snap-run.js`, `modes/focus-pulse.js`, `engine/app.js`):** Added `getWordDistractorFamily()` and `getWordPosLabel()` so `あの` fights `この/その/どの` (and `どんな` fights `こんな/そんな/あんな`) with accurate labels (`pointer (+ noun)`, `connector`, `question`, `manner`) instead of generic `adverb`.
- **Zero Visual Spoilers Across Snap, Weaver & Switchyard (`engine/grammar.js`, `modes/snap-run.js`, `modes/joinery-lab.js`):** Scrubbed all 7 Beat 2 prompts that printed the answer particle, masked pending Charge Rail slots (`i > chargeIdx`) until unlocked, removed literal `は`/`が` from pre-solve Weaver spotlight pills, and hid the Switchyard fault family badge in `All · Interleaved` until solved.
- **Natural Japanese Dialogues, Everyday Copula Note & Comparator Resets (`engine/grammar.js`, `modes/snap-run.js`, `modes/clause-weaver.js`, `modes/joinery-lab.js`):** Fixed Everyday copula notes ending in `です.`, added verb-matched `potential` openers, anchored bare intransitive helper clauses (`今日は休める` / `家で休めます`), matched 3rd-person Food/Drink openers (`先生は何を飲みますか？`), fixed `も` Everyday A-lines (`みなさんも使いますか？`), humanized English time anchors (`In the morning, I…`), kept loose food out of `持つ`, and restored real social-distance hints when flipping a card comparator back to its initial register.
- **On-Demand Weaver Kanji-Tile Kana & Tightened `Kun vs. On` Strip (`modes/clause-weaver.js`, `engine/app.js`):** Hid kana under Weaver kanji tiles by default when `Hide Romaji` is active (cycling `Kana → Meanings → Hide Hints`), fixed Active Output peek hints on pure-kana/failed cards, and required ≥1 mastered/active word before surfacing the softened `Reading Tendency · Kun vs. On` Shared Brick card.
- **Joinery Lab Mobile Layout & Global Unspaced Typography (`modes/joinery-lab.js`, `styles/theme.css`):** Fixed `.stage-head` alignment across all 4 Lab tabs, enlarged `Engine Shift` hero verb text (`.hero-word-main`), moved `Lab · Listen` grading controls above the fold (`Self-Check`), restored `Slicer`'s inline cue, positioned `.tok-furi` out of horizontal flow to eliminate phantom gaps in `Natural` mode, tightened Weaver unspaced tokens, and removed horizontal `.jp-word-link` padding for flush punctuation.

### Changed
- **84-Point In-App Self-Test & CI Coverage (`engine/app.js`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`):** Added checks `#81–#84` plus dedicated `v0.5.14` unit tests; bumped SemVer and offline cache (`tsugi-jp-0.5.14`).

## [0.5.13] - 2026-12-30

### Fixed
- **Cumulative Grammar & Clause Weaver Sync (`engine/grammar.js`, `modes/clause-weaver.js`):** Bundled the updated Everyday (`丁寧`) `politeExplanation` builder (`buildPoliteClauseExplanation()`) and aligned Casual/Everyday labels into the release package so `buildWeaverPuzzle()` always attaches Everyday explanation bridges and all `11/11` Node unit tests pass cleanly.

### Changed
- **Version & Service Worker Cache Bump (`engine/version.js`, `sw.js`, `index.html`, `package.json`, `README.md`, `tests/`):** Bumped SemVer and offline cache key to `v0.5.13` (`tsugi-jp-0.5.13`) so installed PWAs cleanly pull the fixed build without cache collisions.

## [0.5.12] - 2026-12-30

### Added
- **Zero-English `Ear + Quiz` (Sound → Japanese Script) (`modes/focus-pulse.js`, `engine/fsrs.js`, `styles/theme.css`):** Replaced the 4 English multiple-choice buttons in `Ear + Quiz` with uniform-script Japanese choices (`Kanji` / `Kana`), eliminating reverse-translation crutches while reinforcing no-Romaji reading speed. Added a `0.75×` slow-replay control, a brief `word · reading — meaning` confirmation beat on hits, and an FSRS safeguard (`earScriptQuiz`) that prevents false `meaning` graduation while cross-crediting `kanji` when tapped in kanji (`Ear + Recall` keeps full `sound` + `meaning` credit).
- **Blind Clause Listening — `Joinery Lab → Listen` (`modes/joinery-lab.js`, `engine/fsrs.js`, `engine/store.js`, `styles/theme.css`):** Added a 4th Lab submode (`Shift | Slicer | Switchyard | Listen`) in a clean 2-row mobile header that generates unseen sentences from your active and graduated words in your `Casual | Mix | Everyday` style with all text masked. Includes **`Hear`**, **`0.75×`**, **`Reveal Clause`**, local **`Casual | Everyday`** comparison, tappable carriages + **Hear A+B** micro-exchanges, silent-device auto-reveal fallback, and standalone `recordEarPractice()` tracking.
- **Audio Kana Spell When `Hide Romaji` Is ON (`modes/snap-run.js`, `styles/theme.css`):** Pure-kana `Sound Decode` cards (katakana, hiragana, and pre-kanji words) now mask the hero kana and top Charge Rail (`???`), auto-play Japanese audio with `0.75×` slow replay and optional peek, and have you spell the morae by ear instead of visually copying kana off the screen.

### Fixed
- **Homophone Distractor Collisions (`modes/focus-pulse.js`, `modes/snap-run.js`):** Excluded identical-`kana` words (`帰る`/`変える`, `花`/`鼻`, `着る`/`切る`, `雨`/`飴`, etc.) from Quiz distractors in both Focus Pulse and Snap & Run, with a same-script cascade and full-dictionary fallback for small packs like `Joinery Glue`.
- **Inflated Clause Grammar Lapses & Word Double-Counting (`modes/snap-run.js`, `modes/joinery-lab.js`):** Deduplicated clause words before FSRS grading and isolated grammar lapses so self-corrected 1-slip solves in Snap Beat 2, Slicer, and Switchyard grade sentence words at Hard (Grade 2) instead of blasting innocent nouns with Grade-1 lapses (while keeping honest pattern tracking in `grammarPatterns`).
- **Ear Countdown Fairness, Rusty Override & Web Speech Watchdog (`modes/focus-pulse.js`, `engine/audio.js`):** Delayed the Ear Pulse countdown ring until playback completes (capped at `1.8s` with stale-card guards so buttons stay instant), stopped force-flipping `Quiz → Recall` when enabling Ear, rebuilt choices cleanly on mid-card Rusty `Ear ↔ Text` overrides, hid the `peek script` spoiler during `Ear + Quiz`, and scaled `_speakWebSpeech()` watchdog dynamically up to `12s` for slow full clauses.
- **80-Point Self-Test & CI Coverage (`engine/app.js`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`):** Added checks `#77–#80`, new Node unit coverage for homophone/tiny-pack distractors and FSRS safeguards, Playwright E2E walks of `Pulse → Ear + Quiz` and `Lab → Listen`, and bumped SemVer/Service Worker cache to `v0.5.12`.

## [0.5.11] - 2026-12-30

### Added
- **3-Way Speech Style (`Casual` | `Mixed` | `Everyday`) (`engine/fsrs.js`, `engine/store.js`, `engine/app.js`, `modes/joinery-lab.js`):** Retired the misleading English `Plain` / `Polite` labels in favor of social-distance labels backed by validated `'plain' | 'mixed' | 'polite'` state in `hydrate()`. **Casual** (`タメ口`) stays anchored to dictionary-root mechanics and inner-circle speech, **Mixed** alternates Casual & Everyday (`丁寧 · です/ます`) deterministically across Read, Weaver, and Lab, and **Everyday** sets standard `です/ます` as the default.
- **Native Social-Distance Context Cues (`modes/snap-run.js`, `modes/clause-weaver.js`, `modes/joinery-lab.js`, `styles/theme.css`):** Added a compact `.register-context-bar` labeling each clause as **`タメ口 · Casual`** (*Friends, family & grammar roots (普通形)*) vs. **`丁寧 · Everyday (です/ます)`** (*Standard speech with strangers, staff & acquaintances*) so learners map register to real Japanese social distance.
- **Local Per-Card Comparators (`modes/snap-run.js`, `modes/clause-weaver.js`, `engine/app.js`):** Demoted the `Casual | Everyday` pills on Snap Beat 3 and Clause Weaver solved banners to card-local comparators (speaking the flipped form without mutating your global setting) and added an in-place `Casual | Everyday` comparator directly inside the Word Inspector's **Verb Engine X-Ray**.

### Changed
- **Reframed Milestone 2 — `Register Expansion` with Post-Romaji Breathing Room (`engine/fsrs.js`, `engine/store.js`, `engine/app.js`):** Removed `"Training Wheels Off"` from Everyday speech (Casual/root form is the morphological engine, not training wheels), raised the gate from `60+` to `110+` mastered words plus a `+15`-word buffer after dropping Romaji (`romajiDroppedAtGraduated`), and updated the CTA to **Enable Mixed Style**.
- **Consistent Grammar & Switchyard Labels (`engine/grammar.js`):** Aligned verb-engine shift notes (`Root engine (普通形)`, `Everyday です (丁寧)`), Switchyard prompts (`Everyday · です/ます`, `Casual · タメ口`, `Questions · Everyday か？ / Casual の？`), and added automatic Everyday (`丁寧`) grammar-note bridges (`politeExplanation`) on particle clauses and Clause Weaver puzzles.
- **76-Point In-App Self-Test & CI Coverage (`engine/app.js`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`):** Added checks `#75–#76` covering 3-way speech-style resolution, `タメ口`/`丁寧` context cues, `+15`-word post-Romaji breathing room, and Everyday Weaver explanations; updated Node unit and Playwright E2E suites and synced SemVer/Service Worker cache to `v0.5.11`.

### Fixed
- **Joinery Lab Mix-Mode Context-Bar Flip (`modes/joinery-lab.js`):** Snapshotted per-puzzle register (`shiftRegister`, `slicerRegister`, `swRegister`) on puzzle load so solving a Slicer or Switchyard puzzle in **Mix** mode never flips its `.register-context-bar` to the opposite style before advancing.
- **Engine Shift `Hide Romaji` Leak (`modes/joinery-lab.js`):** Suppressed the parenthetical romaji reading on resolved Engine Shift cards when **Hide Romaji** is enabled.
- **Clause Weaver Everyday Explanation Bridge (`engine/grammar.js`, `modes/clause-weaver.js`):** Solved Weaver cards now receive and display `politeExplanation` when viewing the Everyday (`です/ます`) form.

## [0.5.10] - 2026-12-30

### Added
- **New Modular Dictionary Pack — `Joinery Glue` (`data/joinery-glue.json`, `data/packs.json`, `sw.js`, `engine/fsrs.js`):** Added a 60-word backfill pack (`G #1–60`, short pane pill `Glue`) across 3 thematic bands—**Band 1 (Full Ko-So-A-Do Grid: `これ/ここ/この/こんな/こう/こちら/こっち` series)**, **Band 2 (Complete 5 W's + H & Indefinites: `何/誰/どなた/いつ/なぜ/どうして/なんで/いくつ/いくら/どのぐらい/いかが`)**, and **Band 3 (18 Everyday Conversational Connectors & Adverbs: `でも/だから/それから/それに/けど/しかし/まだ/もう/ちょっと/すぐ/たぶん/やっぱり/もちろん/いつも/よく/ときどき`)**. Shared entries auto-link to existing FSRS records (zero re-learning).
- **"Training Wheels Off" Progression Milestones (`engine/fsrs.js`, `engine/store.js`, `engine/app.js`, `styles/theme.css`):** Added gentle, dismissible Bench milestone cards that surface one at a time as your fluency grows—first suggesting **Hide Romaji & Use Kana** at `30+` mastered words (or `150+` reps), and then suggesting **Switch Default to Polite (`です / ます`)** at `60+` mastered words.
- **Global `Hide Romaji` Anti-Crutch Toggle (`engine/store.js`, `engine/app.js`, `modes/snap-run.js`, `modes/focus-pulse.js`):** Added a Settings toggle that hides romaji readings across Join Repair, Focus Pulse Recall, Output hints, and the Word Inspector while locking Sound Decode to pure Kana tiles.
- **Switchyard 7th Family — `Questions · こそあど` (`engine/grammar.js`):** Added interactive question drills to Switchyard covering Statement → Question shifts (`食べますか？` / `食べるの？`), the rough casual `か` trap (`食べるか` → `食べるの？`), and in-place question words (`どこ` / `何`) with zero word-order scrambling, plus the prenominal `この 本` vs. standalone `これ 本` pointer fault.
- **Passive Kun'yomi vs. On'yomi Insight (`engine/app.js`, `styles/theme.css`):** Tapping any kanji in the **Shared Brick** sheet now displays a quiet **Reading Pattern · Kun vs. On** comparison whenever your dictionary contains both solo/okurigana words and 2+ kanji compounds using that character—zero drills or extra workload.

### Fixed
- **Helper Chain English Inflection & Phrasal Verbs (`engine/grammar.js`):** Added `formatHelperClauseEnglish()` and upgraded `formatVerbIngEn()` / `formatVerbPastEn()` to handle silent-`e` drops, CVC doubling, irregular past forms, multi-word phrasal verbs, and natural `出る` (`go out`) / non-past `行く` (`I'll go`) glosses—fixing `"I takeing right now."` → `"I am taking right now."` and `"I if I return home."` → `"If I return home…"`.
- **Helper Chain Conversation Coherence (`engine/grammar.js`, `modes/snap-run.js`):** Replaced generic `今 する の？` openers on negative/past/trial helper chains with verb-matched A-line questions (`今 出る の？` → `出ない よ。`), changed conditional `〜たら` exchanges to trail naturally with `…` instead of ungrammatical `帰ったら よ。`, and switched the Beat 3 grammar note dynamically between Plain and Polite.
- **Redundant Katakana Bricks Box on Join Repair (`modes/snap-run.js`, `modes/focus-pulse.js`):** Suppressed the Kanji-bricks puzzle row (`cho-ko · chocolate`) for katakana loanwords on Join Repair and Recall cards.
- **Self-Test & Playwright CI Stability (`engine/app.js`, `tests/e2e/app.spec.mjs`):** Fixed self-test assertion typos in Check `#38` (`v2_l6b.count === 2` instead of stale `v2_l6a`) and Check `#65` (balanced active bench axes so 1 sound-rusty word routes cleanly to Ear Pulse), and switched Playwright `.brand-lockup-img` / image checks to auto-retrying `expect.poll()` to eliminate cold-cache decode flakes.

### Changed
- **74-Point In-App Self-Test & CI Coverage (`engine/app.js`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`):** Added checks `#69–#74` plus Node real-backup milestone/questions tests and Playwright E2E milestone interaction assertions; synced SemVer & Service Worker cache to `v0.5.10`.

## [0.5.9] - 2026-12-28

### Added
- **Ceremonial 60fps Pouring *Kyusu* Boot Splash (`index.html`, `styles/theme.css`, `engine/app.js`):** Replaced the static boot splash with a continuous ~1.55s `requestAnimationFrame` pour animation using the transparent white marble kintsugi *kyusu* (`assets/mark-transparent.png`), dynamically locking a curved amber-gold tea stream to the rotated spout tip as it smoothly fills the recessed progress vessel and lights up all 4 live boot-probe pips (`Dictionaries`, `Schematics`, `Active 12`, `Storage`) without pauses or step-choppiness.
- **Zero-Friction Escape Hatches:** Tapping anywhere on the splash (or `Tap to skip`) dismisses it immediately once ready, and `prefers-reduced-motion: reduce` bypasses the animation entirely.

### Changed
- **Version, Cache & CI Sync (`engine/version.js`, `sw.js`, `package.json`, `tests/unit/engine.test.mjs`, `tests/e2e/app.spec.mjs`):** Bumped SemVer and Service Worker cache to `v0.5.9` (`tsugi-jp-0.5.9`) and updated Node unit + Playwright E2E version checks.

## [0.5.8] - 2026-12-28

### Fixed
- **Rusty-Axis Auto-Matching in Focus Pulse (`engine/fsrs.js`, `modes/focus-pulse.js`, `engine/app.js`):** `getRustyWords()` now tags each decaying word with `rustyAxis` (`'sound'` or `'meaning'`), and both Focus Pulse (`nextCard()`) and the Hero CTA / Stats `N Rusty →` shortcuts automatically switch to **Ear** mode for sound-rusty words and **Text** mode for meaning-rusty words—fixing the loop where sound-only rusty words could not be refreshed in Text mode.
- **Pattern-Based Grammar Health & Graduation-Blocker Routing (`engine/fsrs.js`):** `getProgressDiagnostics()` now computes `axisBalance.grammar` from `state.grammarPatterns` (once `>= 3` patterns are tracked) instead of letting freshly rotated 0-grammar nouns drag Grammar to `0%`. Added `getBenchGraduationBlocker()` so `getSmartModeRoute()` prioritizes unblocking `>= 3` bench words stalled on a single core axis (`Sound`, `Kanji`, or `Meaning`) before nagging about Clause Weaver.
- **Unified Hero CTA & Mode-Card Highlight (`engine/fsrs.js`, `engine/app.js`):** `getSmartModeRoute()` now returns the canonical highlight `pill`, `secondaryMode`, and `secondaryLabel` used directly by Bench mode cards, eliminating contradictions between the Hero CTA and the highlighted card.

### Improved
- **Stability-Weighted Bench Selection in Focus Pulse (`modes/focus-pulse.js`):** Replaced uniform shuffling in default `Bench` scope with inverse-square-root stability weighting (`1 / sqrt(s)`), a `1.45×` graduation-push bonus for 2-pip words, a `2.2×` recent-miss boost, and an anti-immediate-repeat dampener so short bursts push weak bench slots forward faster.
- **68-Point Automated Self-Test (`engine/app.js`):** Added checks `#65–#68` verifying Rusty-axis auto-Ear healing outcomes, pattern-based Grammar health + graduation-blocker routing, unified Hero CTA/card highlighting, and stability-weighted Bench Pulse selection.

### Added
- **Real Automated CI Safety Net (`package.json`, `playwright.config.mjs`, `.github/workflows/test.yml`, `tests/`):**
  - **`node --test` Unit & Real-Backup Regression Suite (`tests/unit/engine.test.mjs`):** Replays `tests/fixtures/backup-0.5.6.json` against the live dictionary packs to assert real outcomes (latency clamping, sound-rusty healing `2 → 1`, pattern Grammar health, weighted Pulse distribution, and full 3-pack fuzzing).
  - **Playwright Headless Browser E2E Suite (`tests/e2e/app.spec.mjs`):** Clicks through the boot splash, all 4 modes (including Clause Weaver solved banner and Kanji Brick Sheet), real backup import + IndexedDB reload persistence, Rusty auto-Ear launch, and all 68 in-app self-tests—failing immediately on any `pageerror` or `console.error`.
  - **GitHub Actions CI (`.github/workflows/test.yml`):** Automatically runs unit + Playwright E2E tests on every push and pull request to `main` (auto-detecting whether `index.html` sits at repo root or `tsugi-jp/`).

## [0.5.7] - 2026-12-28

### Added
- **Consistent White Marble Kintsugi Brand Identity (`assets/icon.svg`, `assets/icon-192.png`, `assets/icon-512.png`, `assets/logo-lockup.png`, `assets/mark-transparent.png`, `manifest.json`, `index.html`, `sw.js`):** Replaced the old icons with a unified white marble *kyusu* teapot with pale cool-grey veining and warm amber-gold kintsugi seams across the top bar, favicon, maskable PWA icons, and Settings brand card.
- **Fast Editorial Boot Splash & Sub-Millisecond Boot Probe (`index.html`, `styles/theme.css`, `engine/app.js`):** Displays the white marble **Tsugi** lockup on `#1B1C20` during live initialization (`Initializing Tsugi…` → `Loading dictionaries…` → `Hydrating FSRS engine…` → `Engine OK · v0.5.7`) and runs a fast 4-point boot probe without blocking startup with heavy simulations.
- **Hidden Diagnostics & Developer Tools (`engine/app.js`, `styles/theme.css`):** Tucked the full 64-point Self-Test runner, boot-probe status badge, JSONL telemetry copy, and Force Update button inside a collapsed **Diagnostics & Developer Tools** disclosure at the bottom of Settings.
- **On-Demand `Rusty` Triage Scope in Focus Pulse (`engine/fsrs.js`, `modes/focus-pulse.js`, `engine/app.js`):** Exported `getRustyWords()` and added a 3-way **`Bench | Sweep | Rusty (N)`** scope toggle in Focus Pulse, plus a 1-tap clickable `N Rusty →` pill inside the Stats tab so lone decaying words can be cleared immediately.
- **Post-Freeze Warm-Up Buffer & Slip vs. Gap Error Taxonomy (`engine/fsrs.js`, `engine/store.js`, `modes/focus-pulse.js`, `engine/app.js`):** Returning after `>= 18h` away arms a gentle 5-rep warm-up buffer (`Warm-Up · N` pill) that softens `Again` decay while shaking off cold-start rust; fast accidental misses (`< 1.1s` on already-stable words) are classified as `slip` rather than conceptual `gap` and tracked in `errorTelemetry`.
- **64-Point Automated Self-Test (`engine/app.js`):** Expanded from 58 → **64 checks** (`#59–#64`) verifying legacy `avgMs` sanitization, `Rusty` triage selection/fallback, upgraded Smart Hero CTA routing, 18h warm-up arming, Slip vs. Gap classification, and the fast boot probe.

### Fixed
- **Shared Kanji Brick Sheet `ReferenceError` (`engine/app.js`):** Defined `paneScope` in `openBrickSheet()` so tapping any glowing kanji brick no longer throws an uncaught `ReferenceError`.
- **Self-Test Fallback TDZ Typo (`engine/app.js`):** Fixed `const testDict = ... : this.dictionary` inside `runSelfTest()`.
- **Legacy `avgMs` Outlier Leak (`engine/fsrs.js`, `engine/store.js`):** Added `sanitizeStateLatencies()` on `hydrate()` and clamped `prevAvg` in `updateAxis()` so historical multi-minute tab-open `grammar.avgMs` spikes no longer persist in saves or skew pace telemetry.
- **Smarter Hero CTA Router (`engine/fsrs.js`):** `getSmartModeRoute()` now seeds fresh `0`-rep Active 12 rotations in **Snap & Run** first, deep-links Rusty words directly to **Focus Pulse · Rusty**, and routes high-lapse Grammar benches to **Switchyard** before **Clause Weaver**.
- **Session Receipt Mobile Padding & Safe-Area Top (`styles/theme.css`):** Added `env(safe-area-inset-top)` clearance on `.app-shell` and polished `.receipt-card` / `.receipt-grads` spacing so the top `Mastered:` line never clips on mobile.
- **Bulk-Importer Emoji Mojibake (`engine/store.js`):** Restored `'🔖'` in `parseBulkWords()`.

## [0.5.6] - 2026-12-27

### Fixed
- **Clause Weaver `isKanaOnly` ReferenceError (`modes/clause-weaver.js`):** Defined `isKanaOnly` from `ctx.state.settings.scriptMode === 'kana'` inside `render()` so completing a clause no longer throws `Uncaught ReferenceError: isKanaOnly is not defined`.

## [0.5.5] - 2026-12-27

### Fixed
- **Clause Weaver Solved-Banner `ReferenceError` (`modes/clause-weaver.js`):** Defined `activeTokens` in `render()` before the solved-clause token loop so completing a clause no longer throws `Uncaught ReferenceError: activeTokens is not defined` or locks tiles in place.

## [0.5.4] - 2026-12-27

### Removed
- **Legacy `Expand Dictionary (IndexedDB)` UI (`engine/app.js`):** Removed the `+ Add / Import` button, single-word form, and bulk CSV/paste importer from the **Dictionary** tab now that modular Dictionary Packs (`data/packs.json`) handle expansion cleanly.

## [0.5.3] - 2026-12-27

### Fixed
- **Multi-Pack Game Layout Spacing (`styles/theme.css`):** Styled `#mode-mount-host` as a vertical flex stack (`gap: 12px`) so Snap, Weaver, Pulse, and Lab preserve full spacing when 2+ dictionaries are active.
- **Dynamic Multi-Pack Hero Bar (`engine/app.js`):** Set `.band-bar` grid columns dynamically to `bands.length`.
- **Single-Pack Stats Footer (`engine/app.js`):** Replaced misleading global Day-0 `Δ` comparisons on single-pack Stats panes with pack-specific completion & frontier summaries.
- **Manual Pin & Re-Practice Persistence (`engine/app.js`):** Added `syncCurrentPackBench()` so pinning/unpinning or re-practicing words persists cleanly in `packBenches`.

### Changed
- **Pack-Local Number Badges Everywhere (`engine/app.js`, `modes/snap-run.js`, `modes/focus-pulse.js`, `modes/joinery-lab.js`):** Exposed `ctx.formatWordBadge()` across Bench, Dictionary, Receipts, and modes.
- **Dense Footprint Mosaic Scaling (`styles/theme.css`, `engine/app.js`):** Added `.heatmap-grid.is-dense` (32 columns, `max-height: 220px` scrollable) for 697–1,165 word panes.
- **58-Point Automated Self-Test (`engine/app.js`):** Added check `#58` verifying pack-local badge formatting and `packBenches` pin persistence.

## [0.5.2] - 2026-12-27

### Fixed
- **Mixed `ん`/`ン` Sound Decode Solvability (`engine/kana.js`, `modes/snap-run.js`):** Added `matchesMoraTile()` comparing normalized hiragana.
- **Solo-Pack Grammar & Self-Test Resilience (`engine/app.js`, `modes/*.js`):** Exposed read-only `ctx.glueDictionary` (`this.allPacksDictionary`) so running `Freq 2` solo never stalls.
- **Focus Pulse `Sweep` Pack-Pane Isolation (`modes/focus-pulse.js`):** Filtered `selectPulseWord()` sweep candidates through `getWordsForPackScope()`.

## [0.5.1] - 2026-12-27

### Fixed
- **Compound `〜する` & `来る` 6-Step Conjugation (`engine/grammar.js`, `engine/bricks.js`):** Extended conjugation and inflected link matching across all compound `〜する` verbs plus `conditional` and `te_miru`.
- **Large Appliance `canBuy` Context Guard (`data/*.json`):** Excluded large fixtures from shop `canBuy`.

## [0.5.0] - 2026-12-27

### Added
- **Modular Dictionary Packs (`data/packs.json`, `data/jlpt-n5.json`, `data/freq-2.json`):** Shipped 3 installable Dictionary Packs totaling **1,165 unique canonical words** with Schema v2 semantics and canonical cross-pack linking.

## [0.4.0] - 2026-12-27

### Added
- **Switchyard — Interleaved Contrast & Circuit-Debug Game (`engine/grammar.js`, `modes/joinery-lab.js`, `styles/theme.css`):** Added a 3rd Joinery Lab mode covering 6 contrast families with Contrast and Blind Recall phases.

## [0.3.4] - 2026-12-27

### Added
- **Universal Tap-to-Inspect Japanese Words (`engine/bricks.js`, `engine/app.js`, `styles/theme.css`):** Tappable Japanese word links across solved clauses, schematics, and explanations.

## [0.3.3] - 2026-12-27

### Added
- **Expandable Semantics Engine (`engine/semantics.js`) & Schema v2 Lexicon Audit.**

## [0.2.0] - 2026-12-27

### Added
- **Cure Dolly Stage 4–5 Expansion (30 Schematics), Smart Mode Router, Pattern-Level Grammar Tracking (`IMP-03`), Independent Ear Stats, and Spotlight Context Tags.**

## [0.1.0] - 2026-12-25

### Added
- **Initial SemVer PWA release with Active 12 Frequency Ladder, Snap & Run, Clause Weaver, Focus Pulse, Joinery Lab, and 4-axis FSRS in IndexedDB.**
