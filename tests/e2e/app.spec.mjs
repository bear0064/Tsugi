import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

function buildTimeShiftedBackupBuffer() {
  const raw = JSON.parse(fs.readFileSync(path.resolve('tests/fixtures/backup-0.5.6.json'), 'utf8'));
  const shift = Date.now() - raw.updatedAt;
  const shiftTs = (v) => (typeof v === 'number' && v > 1_000_000_000_000 ? v + shift : v);

  raw.updatedAt = shiftTs(raw.updatedAt);
  raw.lastBackupAt = shiftTs(raw.lastBackupAt);
  if (raw.lastActiveAt) raw.lastActiveAt = shiftTs(raw.lastActiveAt);

  for (const rec of Object.values(raw.progress || {})) {
    rec.firstSeen = shiftTs(rec.firstSeen);
    for (const ax of Object.values(rec.axes || {})) {
      ax.last = shiftTs(ax.last);
    }
  }
  for (const pat of Object.values(raw.grammarPatterns || {})) {
    pat.last = shiftTs(pat.last);
  }
  for (const sl of Object.values(raw.solvedLessons || {})) {
    sl.lastAt = shiftTs(sl.lastAt);
  }
  if (raw.earStats) raw.earStats.last = shiftTs(raw.earStats.last);

  return Buffer.from(JSON.stringify(raw), 'utf8');
}

function attachErrorGuard(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(txt)) {
        errors.push(`console.error: ${txt}`);
      }
    }
  });
  return errors;
}

test('boots cleanly with editorial splash, brand assets & Active 12 bench', async ({ page }) => {
  const errors = attachErrorGuard(page);
  await page.goto('/');

  await expect(page.locator('#boot-splash')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('#version-badge')).toHaveText('v0.5.15');
  await expect(page.locator('.bench-chip')).toHaveCount(12);

  await expect.poll(async () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).filter(img => !img.complete || img.naturalWidth === 0).map(i => i.src)
    )
  ).toEqual([]);
  expect(errors, `Uncaught runtime errors: ${errors.join('\n')}`).toEqual([]);
});

test('walks all 4 practice modes including Clause Weaver solved banner & Kanji Brick Sheet', async ({ page }) => {
  const errors = attachErrorGuard(page);
  await page.goto('/');
  await expect(page.locator('#boot-splash')).toHaveCount(0, { timeout: 10_000 });

  // 1. Snap & Run (Cold-Start Seed Card -> Beat 1 Quiz)
  await page.click('.nav-btn[data-mode="snap"]');
  await expect(page.locator('#sr-seed-card')).toBeVisible();
  await page.click('#sr-seed-continue');
  await expect(page.locator('.stage-card')).toBeVisible();
  const tileBtn = page.locator('.tile-btn').first();
  const choiceBtn = page.locator('.choice-btn').first();
  if (await tileBtn.isVisible()) await tileBtn.click();
  else if (await choiceBtn.isVisible()) await choiceBtn.click();

  // 2. Clause Weaver — Hint -> Place 1 Tile -> Reveal (exercises solved banner, activeTokens & isKanaOnly)
  await page.click('.nav-btn[data-mode="weaver"]');
  await expect(page.locator('#cw-hint')).toBeVisible();
  await page.click('#cw-hint');
  await expect(page.locator('.weaver-cue')).toBeVisible();
  await page.click('#cw-hint');
  await page.click('#cw-hint');
  await expect(page.locator('.cw-solved-wrap')).toBeVisible();
  await expect(page.locator('#cw-next')).toBeVisible();
  await page.click('[data-cw-reg="polite"]');
  await expect(page.locator('#cw-reg-context.is-polite')).toBeVisible();
  await page.click('[data-cw-reg="plain"]');
  await expect(page.locator('#cw-reg-context.is-plain')).toBeVisible();
  await page.click('#cw-why');
  await expect(page.locator('#schematic-sheet.is-open')).toBeVisible();
  await page.click('#btn-close-schematic');
  await page.click('#cw-next');

  // 3. Focus Pulse (Ear + Quiz Sound->Japanese Script -> Recall -> Rusty)
  await page.click('.nav-btn[data-mode="pulse"]');
  await expect(page.locator('.pulse-ring-wrap')).toBeVisible();
  await page.click('#fp-ear-toggle');
  await expect(page.locator('.choice-grid[data-ear-script="1"] .ear-script-btn')).toHaveCount(4);
  await page.click('[data-pinput="recall"]');
  await page.click('#fp-reveal');
  await page.click('#fp-grade-good');
  await page.click('[data-scope="rusty"]');

  // 4. Joinery Lab (Shift -> Slicer -> Switchyard -> Blind Clause Listen)
  await page.click('.nav-btn[data-mode="lab"]');
  await expect(page.locator('.stage-card')).toBeVisible();
  await page.click('[data-lab="slicer"]');
  await expect(page.locator('#sl-strip')).toBeVisible();
  await page.click('#sl-hint');
  await page.click('[data-lab="switchyard"]');
  await expect(page.locator('#sw-track')).toBeVisible();
  await page.locator('[data-sw-bolt]').first().click();
  await page.click('[data-lab="listen"]');
  await expect(page.locator('#ls-stage-card')).toBeVisible();
  const lsRead = page.locator('#ls-read-tokens');
  const lsReveal = page.locator('#ls-reveal');
  await expect(lsRead.or(lsReveal)).toBeVisible();
  if (!(await lsRead.isVisible())) {
    // Headless Chromium has no ja-JP TTS voice, so fireListenAudio() may auto-reveal
    // and detach #ls-reveal right as we attempt to click it.
    await lsReveal.click({ timeout: 2500 }).catch(() => {});
  }
  await expect(lsRead).toBeVisible();
  await page.click('#ls-grade-good');
  await expect(page.locator('.circuit-badge')).toContainText('Heard 1');
  const lsRead2 = page.locator('#ls-read-tokens');
  const lsReveal2 = page.locator('#ls-reveal');
  await expect(lsRead2.or(lsReveal2)).toBeVisible();
  if (!(await lsRead2.isVisible())) {
    await lsReveal2.click({ timeout: 2500 }).catch(() => {});
  }
  await expect(lsRead2).toBeVisible();
  await page.click('#ls-grade-miss');
  await expect(page.locator('#ls-next')).toBeVisible();

  // 5. Kanji Brick Sheet (catches openBrickSheet paneScope crash) & Library Tabs
  await page.click('.nav-btn[data-mode="home"]');
  await page.click('#btn-open-drawer');
  await expect(page.locator('#drawer-modal.is-open')).toBeVisible();
  const brickBtn = page.locator('#drawer-body .brick-chip').first();
  if (await brickBtn.isVisible()) {
    await brickBtn.click();
    await expect(page.locator('#brick-sheet.is-open')).toBeVisible();
    await expect(page.locator('#brick-body .word-row').first()).toBeVisible();
    await page.click('#btn-close-brick');
  }
  for (const tab of ['ladder', 'mechanics', 'stats', 'settings']) {
    await page.click(`.drawer-tab[data-tab="${tab}"]`);
    await expect(page.locator('#drawer-body')).not.toBeEmpty();
  }
  await expect(page.locator('.brand-lockup-img')).toBeVisible();
  await expect.poll(async () =>
    page.locator('.brand-lockup-img').evaluate((img) => img.complete && img.naturalWidth > 0)
  ).toBe(true);

  expect(errors, `Uncaught runtime errors: ${errors.join('\n')}`).toEqual([]);
});

test('imports real backup, persists across reload, auto-matches Rusty Ear, and passes 88/88 in-app Self-Test', async ({ page }) => {
  const errors = attachErrorGuard(page);
  await page.goto('/');
  await expect(page.locator('#boot-splash')).toHaveCount(0, { timeout: 10_000 });

  await page.click('#btn-open-settings');
  await expect(page.locator('#drawer-modal.is-open')).toBeVisible();
  await page.locator('#import-json-file').setInputFiles({
    name: 'backup-0.5.6.json',
    mimeType: 'application/json',
    buffer: buildTimeShiftedBackupBuffer()
  });
  await expect(page.locator('#toast')).toContainText('Backup restored cleanly');

  await page.reload();
  await expect(page.locator('#boot-splash')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('.coverage-ring strong')).toHaveText('105');

  // Training Wheels milestone card appears for 105-mastered Romaji user -> dropping Romaji leaves breathing room (no immediate Polite nag at 105)
  await expect(page.locator('#training-wheels-card[data-milestone="drop_romaji"]')).toBeVisible();
  await page.click('#btn-apply-milestone');
  await expect(page.locator('#training-wheels-card')).toHaveCount(0);

  // Unified Hero CTA & Mode-Card highlight both agree on Rusty (Ear)
  await expect(page.locator('#home-launch-snap')).toContainText(/Rusty.*Ear Pulse/i);
  await expect(page.locator('.mode-card[data-go="pulse"].is-nudged')).toBeVisible();

  // Stats tab Rusty shortcut launches Focus Pulse in Rusty scope with Auto Ear active
  await page.click('#btn-open-drawer');
  await page.click('.drawer-tab[data-tab="stats"]');
  await expect(page.locator('#btn-stats-clear-rusty')).toContainText('2 Rusty');
  await page.click('#btn-stats-clear-rusty');
  await expect(page.locator('[data-scope="rusty"].is-active')).toBeVisible();
  await expect(page.locator('#fp-ear-toggle')).toContainText('Auto Ear');

  // Verify 3-way Speech Style control (Casual | Mixed | Everyday) & run full 80-point in-app Self-Test
  await page.click('#btn-open-settings');
  await page.click('#drawer-body [data-reg="mixed"]');
  await expect(page.locator('#drawer-body [data-reg="mixed"].is-active')).toBeVisible();
  await page.click('#diag-disclosure summary');
  await page.click('#btn-self-test');
  const logText = await page.locator('#self-test-log').textContent();
  const lines = (logText || '').trim().split('\n').filter(Boolean);
  const failed = lines.filter(l => l.startsWith('✗'));
  const passed = lines.filter(l => l.startsWith('✓'));

  expect(failed, `Self-test failures:\n${failed.join('\n')}`).toEqual([]);
  expect(passed.length).toBe(88);
  expect(errors, `Uncaught runtime errors: ${errors.join('\n')}`).toEqual([]);
});
