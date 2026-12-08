import { test, expect } from '@playwright/test';

function attachAudioErrorTrackers(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const failedResponses = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') {
      consoleErrors.push(text);
    } else if (msg.type() === 'warning' && text.includes('Tartlet worker unavailable')) {
      consoleErrors.push(text);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });
  return { pageErrors, consoleErrors, failedResponses };
}

test('Tartlet soundtrack loads cleanly, Synth drawer and Mute toggle work', async ({ page }) => {
  const { pageErrors, consoleErrors, failedResponses } = attachAudioErrorTrackers(page);
  await page.goto('/');

  // User gesture unlocks Web Audio and starts soundtrack
  await page.locator('#overlay button', { hasText: 'Start' }).click();

  // Open Synth drawer and verify <tartlet-player>
  await page.locator('#btn-audio-drawer').click();
  await expect(page.locator('#audio-drawer')).toBeVisible();
  await expect(page.locator('#soundtrack-player')).toBeVisible();

  await page.waitForFunction(() => {
    const p = document.getElementById('soundtrack-player');
    return p && p.source && p.source.includes('setcpm');
  });

  const diagErrors = await page.evaluate(() => {
    const p = document.getElementById('soundtrack-player');
    return (p.diagnostics || []).filter((d) => d.severity === 'error');
  });
  expect(diagErrors).toEqual([]);

  // Toggle Mute off and back on
  await page.locator('#btn-mute').click();
  await expect(page.locator('#btn-mute')).toHaveText('Sound: Off');
  await page.locator('#btn-mute').click();
  await expect(page.locator('#btn-mute')).toHaveText('Sound: On');

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});

test('AudioManager batches steady-state params and SfxEngine handles bursts cleanly', async ({
  page,
}) => {
  const { pageErrors, consoleErrors, failedResponses } = attachAudioErrorTrackers(page);
  await page.goto('/');
  await page.locator('#overlay button', { hasText: 'Start' }).click();

  await page.waitForFunction(() => {
    const p = document.getElementById('soundtrack-player');
    return p && p.playing;
  });

  const report = await page.evaluate(() => {
    const { audio } = window.__game;
    const before = audio.paramFlushCount;
    for (let i = 0; i < 12; i++) {
      audio.update(0.016, { combo: 0, danger: 0, slowMo: false });
    }
    const steadyFlushes = audio.paramFlushCount - before;

    // Escalate telemetry and verify params respond
    for (let i = 0; i < 8; i++) {
      audio.update(0.05, { combo: 6, danger: 0.85, slowMo: false, ambientBoost: 0.6 });
    }
    const highParams = audio.getLastParams();

    // Smoke-test rapid SFX burst across Squirrely cues (voice cap + cooldowns must not throw)
    for (let i = 0; i < 16; i++) {
      audio.sfx.playHop(i / 15);
      audio.sfx.playHorn({ driverId: ['red', 'green', 'yellow', 'white'][i % 4], pan: i / 15 });
    }
    audio.sfx.playDash(0.5);
    audio.sfx.playBump({ pan: 0.4 });
    audio.sfx.playCrash({ severity: 'wreck', pan: 0.6 });
    audio.sfx.playNearMiss({ multiplier: 3.5, pan: 0.5 });
    audio.sfx.playTaunt();
    audio.sfx.playNudge();
    audio.sfx.playPickup({ kind: 'acorn' });
    audio.sfx.playPickup({ kind: 'smoke' });
    audio.sfx.playSmokeLit();
    audio.sfx.playHollow({ remaining: 2 });
    audio.sfx.playLevelClear();
    audio.sfx.playPlayerDeath({ cause: 'hit' });
    audio.sfx.playPlayerDeath({ cause: 'timer' });
    audio.sfx.playGameOver();
    audio.sfx.playUiClick();

    return { steadyFlushes, highParams };
  });

  expect(report.steadyFlushes).toBeLessThanOrEqual(2);
  expect(report.highParams.cutoff).toBeGreaterThan(2000);
  expect(report.highParams.tension).toBeGreaterThan(0.5);

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(failedResponses).toEqual([]);
});
