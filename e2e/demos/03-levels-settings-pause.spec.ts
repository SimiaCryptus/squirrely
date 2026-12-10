import { test, expect } from "@playwright/test";
import {
  defineEpisode,
  demoClick,
  demoPressKey,
  getGameSnapshot,
  showIntroSplash,
  showOutroSplash,
  startFromTitle,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  nightShift:
    "Later levels layer on atmospheric hazards — and every level, seed, and custom setup syncs right into the URL. Here is Level Nine, Night Shift, where headlights pierce the dark.",
  blackIce:
    "Level Twelve, Black Ice, turns the asphalt into a slick winter highway where braking distances stretch and nobody stops in time.",
  pauseDossier:
    "Pressing Escape pauses the simulation and opens the full Driver Dossier, letting you review every personality rule mid-run.",
  settingsCustom:
    "From Pause or the Title screen, Settings exposes every tuning knob — physics, driver temperaments, and a Custom Game builder with your own lanes, speed limits, and weather.",
  customRun:
    "One click launches your custom highway immediately, and pausing lets you return cleanly to the Title screen whenever you are ready for a fresh run.",
} as const;

defineEpisode(
  test,
  {
    slug: "03-levels-settings-pause",
    title: "Episode 3 — Weather Hazards, Pause Dossier & Custom Highway",
    testTitle:
      "Episode 3: Night & winter levels, pause dossier, settings customizer, and reset",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await showIntroSplash(page, narrator, {
      badge: "Episode 3",
      title: "Levels, Weather & Custom Roads",
      subtitle:
        "Explore Night Shift, Black Ice winter traction, the Pause Driver Dossier, and the Custom Game builder.",
      commands: ["?level=9", "?level=12", "Esc Pause", "Settings"],
    });

    // Level 9: Night Shift
    await page.goto(`${appUrl}?level=9&seed=303`);
    await waitForGameReady(page);
    await startFromTitle(page, paced);

    const nightSnap = await getGameSnapshot(page);
    expect(nightSnap.levelLabel).toContain("Night Shift");

    await narrator.say(page, NARRATION.nightShift);
    await demo.capture(
      page,
      "night-shift",
      "Level 9 (Night Shift) with vehicle headlights illuminating the dark multi-lane highway.",
    );

    // Level 12: Black Ice (winter)
    await page.goto(`${appUrl}?level=12&seed=304`);
    await waitForGameReady(page);
    await startFromTitle(page, paced);

    const iceSnap = await getGameSnapshot(page);
    expect(iceSnap.levelLabel).toContain("Black Ice");

    await narrator.say(page, NARRATION.blackIce);
    await demo.capture(
      page,
      "black-ice",
      "Level 12 (Black Ice) winter highway with reduced braking traction and snowy verges.",
    );

    // Pause to inspect Driver Dossier
    await narrator.speakDuring(page, NARRATION.pauseDossier, async () => {
      await demoPressKey(page, "Escape", paced, paced ? 450 : 100);
      await expect(page.locator("#overlay h1")).toHaveText("Paused");
      if (paced) await page.waitForTimeout(500);
    });

    const pausedSnap = await getGameSnapshot(page);
    expect(pausedSnap.paused).toBe(true);

    await demo.capture(
      page,
      "pause-dossier",
      "Pause overlay displaying the complete six-driver behavioral dossier and menu controls.",
    );

    // Open Settings and expand Custom game section
    await narrator.speakDuring(page, NARRATION.settingsCustom, async () => {
      await demoClick(
        page,
        page.locator("#overlay button", { hasText: "Settings" }),
        paced,
        { postPauseMs: 350 },
      );
      const settingsEl = page.locator(".overlay.settings");
      await expect(settingsEl).toBeVisible();

      const customSummary = settingsEl.locator("summary", {
        hasText: "Custom game",
      });
      await demoClick(page, customSummary, paced, { postPauseMs: 300 });

      // Toggle Rain on in Custom game
      const rainField = settingsEl
        .locator("label.field", { hasText: /^Rain$/ })
        .locator('input[type="checkbox"]');
      await demoClick(page, rainField, paced, { postPauseMs: 250 });
      await expect(rainField).toBeChecked();
    });

    await demo.capture(
      page,
      "settings-custom-game",
      "Settings panel with the Custom Game section expanded and Rain modifier enabled.",
    );

    // Launch the Custom game, then pause and reset to Title
    await narrator.speakDuring(page, NARRATION.customRun, async () => {
      const startCustomBtn = page.locator(".overlay.settings button", {
        hasText: "Start custom game",
      });
      await demoClick(page, startCustomBtn, paced, { postPauseMs: 450 });
      await page.waitForFunction(
        () => Boolean((window as any).__game?.game?.custom),
        { timeout: 10000 },
      );
      await expect(page.locator("#level")).toContainText("Custom", {
        timeout: 10000,
      });
      if (paced) await page.waitForTimeout(700);
    });

    const customSnap = await getGameSnapshot(page);
    expect(customSnap.levelLabel).toContain("Custom");

    await demo.capture(
      page,
      "custom-highway-live",
      "Custom rainy highway running live with URL-synced custom parameters.",
    );

    // Pause and quit back to Title cleanly
    await demoPressKey(page, "Escape", paced, paced ? 250 : 60);
    await expect(page.locator("#overlay h1")).toHaveText("Paused");
    await demoClick(
      page,
      page.locator("#overlay button", { hasText: "Quit to title" }),
      paced,
      { postPauseMs: 300 },
    );
    await expect(page.locator("#overlay h1")).toHaveText("Squirrely");

    expect(pageErrors).toEqual([]);
    await showOutroSplash(page, narrator);
  },
);
