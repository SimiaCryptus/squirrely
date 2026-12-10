import { test, expect } from "@playwright/test";
import {
  defineEpisode,
  demoPressKey,
  getGameSnapshot,
  hopForwardSafely,
  showIntroSplash,
  showOutroSplash,
  startFromTitle,
  waitForGameReady,
  waitUntilHopReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "By Level Six, Red Alert, all six driver temperaments share the highway — from steady White commuters to panicked Yellow, raging Green, swerving Blue, and hunting Red.",
  legendAndTaunt:
    "Watch the live driver legend in the bottom right light up as each color enters view. Pressing T lets you taunt nearby drivers, rattling Yellow and Green while boosting your score multiplier.",
  smokeBomb:
    "Acorns lying on the asphalt refill stamina and boost your multiplier, while smoke bombs can be carried and dropped with E to throw up a plume that halts approaching traffic.",
  firstPerson:
    "Want an adrenaline rush? Tap V at any time to drop into First-Squirrel view right down at bumper height, reading headlights and swerves face to face.",
  closing:
    "Reading driver intentions — and knowing when to taunt, crouch, or pop smoke — turns chaotic highway traffic into a tactical playground.",
} as const;

defineEpisode(
  test,
  {
    slug: "02-driver-personalities-hazards",
    title: "Episode 2 — Driver Personalities, Smoke Bombs & 1st-Squirrel View",
    testTitle:
      "Episode 2: Reactive traffic personalities, taunt, smoke plume, and 1st-Squirrel camera",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await showIntroSplash(page, narrator, {
      badge: "Episode 2",
      title: "Reactive Traffic & Tactics",
      subtitle:
        "Read six AI driver personalities, taunt traffic, deploy smoke plumes, and flip to 1st-Squirrel view.",
      commands: ["T Taunt", "E Smoke Bomb", "V 1st-Squirrel"],
    });

    // Level 6 (Red Alert) introduces all six driver personalities
    await page.goto(`${appUrl}?level=6&seed=202`);
    await waitForGameReady(page);
    await startFromTitle(page, paced);

    const startSnap = await getGameSnapshot(page);
    expect(startSnap.levelLabel).toContain("Red Alert");
    expect(startSnap.vehicleCount).toBeGreaterThan(0);

    await narrator.say(page, NARRATION.intro);
    await demo.capture(
      page,
      "red-alert-traffic",
      "Level 6 (Red Alert) with all six driver personalities active on a multi-lane highway.",
    );

    // Hop onto the first safe lane and taunt nearby traffic
    let afterTaunt: Awaited<ReturnType<typeof getGameSnapshot>> | undefined;
    await narrator.speakDuring(page, NARRATION.legendAndTaunt, async () => {
      await hopForwardSafely(page, 1, paced);
      await waitUntilHopReady(page);
      await demoPressKey(page, "KeyT", paced, paced ? 600 : 180);
      await page.waitForFunction(
        () => {
          const w = (window as any).__game?.game?.world;
          return Boolean(w && w.scoring.score > 0 && w.scoring.multiplier > 1);
        },
        { timeout: 4000 },
      );
      afterTaunt = await getGameSnapshot(page);
      if (paced) await page.waitForTimeout(500);
    });

    expect(afterTaunt?.score).toBeGreaterThan(0);
    expect(afterTaunt?.multiplier).toBeGreaterThan(1);

    await demo.capture(
      page,
      "taunt-and-legend",
      "Active squirrel in traffic after taunting nearby drivers, with score and bottom-right driver legend illuminated.",
    );

    // Give the squirrel a smoke bomb pickup in its mouth (if none was on the tile)
    // and deploy it with real key E so the smoke plume halts oncoming traffic cleanly
    await narrator.speakDuring(page, NARRATION.smokeBomb, async () => {
      await waitUntilHopReady(page);
      await page.evaluate(() => {
        const w = (window as any).__game?.game?.world;
        if (w && w.player.mouth.length === 0) {
          w.player.mouth.push("smoke");
        }
      });
      await page.waitForTimeout(paced ? 400 : 80);
      await demoPressKey(page, "KeyE", paced, paced ? 900 : 200);
      await page.waitForFunction(
        () => {
          const w = (window as any).__game?.game?.world;
          return Boolean(w && w.items.smokes.length >= 1);
        },
        { timeout: 4000 },
      );
      if (paced) await page.waitForTimeout(800);
    });

    const afterSmoke = await getGameSnapshot(page);
    expect(afterSmoke.smokesCount).toBeGreaterThanOrEqual(1);

    await demo.capture(
      page,
      "smoke-plume-active",
      "Smoke bomb deployed on the asphalt, throwing up a dense plume that stops approaching traffic.",
    );

    // Toggle 1st-Squirrel view with V
    await narrator.speakDuring(page, NARRATION.firstPerson, async () => {
      await demoPressKey(page, "KeyV", paced, paced ? 900 : 180);
      await page.waitForFunction(
        () => Boolean((window as any).__game?.game?.graphics?.firstPerson),
        { timeout: 5000 },
      );
      if (paced) await page.waitForTimeout(900);
    });

    await demo.capture(
      page,
      "first-squirrel-view",
      "1st-Squirrel camera perspective down at bumper height facing oncoming highway traffic.",
    );

    // Return to overhead camera
    await demoPressKey(page, "KeyV", paced, paced ? 300 : 80);
    await page.waitForFunction(
      () => !(window as any).__game?.game?.graphics?.firstPerson,
      { timeout: 5000 },
    );

    await narrator.say(page, NARRATION.closing);
    expect(pageErrors).toEqual([]);
    await showOutroSplash(page, narrator);
  },
);
