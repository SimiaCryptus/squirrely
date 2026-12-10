import { test, expect } from "@playwright/test";
import {
  crossAndFillHollow,
  defineEpisode,
  demoPressKey,
  getGameSnapshot,
  showIntroSplash,
  showOutroSplash,
  startFromTitle,
  waitForGameReady,
  waitForSafeRow,
  waitUntilHopReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  title:
    "Welcome to Squirrely — a three-D highway crossing game where every vehicle is driven by an AI personality, not a fixed rail pattern.",
  start:
    "Let's jump into Level One, Quiet Road. Steady White drivers hold predictable lanes, giving you space to learn the rhythm of hopping across traffic.",
  hopAndCrouch:
    "Every hop spends stamina on the top-left bar. Resting on the grassy median — or holding Shift to crouch low — refills your energy quickly.",
  dashAndHollow:
    "Pressing Space launches a two-row dash across open asphalt. Guide your squirrel to the far verge and hop into an open tree hollow to score!",
  closing:
    "One tree hollow filled and the score climbs! Fill all four hollows before the timer runs out to advance to the next highway.",
} as const;

defineEpisode(
  test,
  {
    slug: "01-highway-crossing",
    title: "Episode 1 — Crossing the Highway & Tree Hollows",
    testTitle: "Episode 1: Core highway crossing, stamina, dash, and tree hollows",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await showIntroSplash(page, narrator, {
      badge: "Episode 1",
      title: "Crossing the Highway",
      subtitle:
        "Hop across living three-D traffic, manage stamina, dash over gaps, and fill tree hollows.",
      commands: ["Arrows / WASD", "Shift Crouch", "Space Dash"],
    });

    await page.goto(`${appUrl}?level=1&seed=101`);
    await waitForGameReady(page);
    await expect(page.locator("#overlay h1")).toHaveText("Squirrely");

    await narrator.say(page, NARRATION.title);
    await demo.capture(
      page,
      "title-screen",
      "Title screen introducing the six driver personalities, keyboard controls, and game modes.",
    );

    await narrator.speakDuring(page, NARRATION.start, async () => {
      await startFromTitle(page, paced);
      if (paced) await page.waitForTimeout(700);
    });

    const initialSnap = await getGameSnapshot(page);
    expect(initialSnap.status).toBe("playing");
    expect(initialSnap.levelLabel).toContain("Quiet Road");

    await demo.capture(
      page,
      "level-one-start",
      "Level 1 (Quiet Road) active on the 3D highway with steady White traffic and HUD indicators.",
    );

    // Hop onto the first lanes and onto the median, then demonstrate crouching
    await narrator.speakDuring(page, NARRATION.hopAndCrouch, async () => {
      // Hop across the first two lanes onto the median (row 3 in Quiet Road)
      for (let targetRow = 1; targetRow <= 3; targetRow++) {
        await waitUntilHopReady(page);
        await waitForSafeRow(page, targetRow);
        await demoPressKey(page, "ArrowUp", paced, paced ? 260 : 50);
      }
      await waitUntilHopReady(page);

      // Hold Shift briefly to crouch and recover stamina
      await page.keyboard.down("ShiftLeft");
      await page.waitForTimeout(paced ? 900 : 180);
      await page.keyboard.up("ShiftLeft");
    });

    await demo.capture(
      page,
      "median-crossing",
      "Mid-highway crossing on the median with stamina bar, timer, and oncoming traffic in view.",
    );

    // Cross the remaining lane(s) and fill a tree hollow
    let filled = false;
    await narrator.speakDuring(page, NARRATION.dashAndHollow, async () => {
      filled = await crossAndFillHollow(page, paced, { useDash: true });
      if (paced) await page.waitForTimeout(700);
    });

    expect(filled).toBe(true);
    const afterHollow = await getGameSnapshot(page);
    expect(afterHollow.hollowsFilled).toBeGreaterThanOrEqual(1);
    expect(afterHollow.score).toBeGreaterThan(0);

    await demo.capture(
      page,
      "hollow-filled",
      "First tree hollow filled, lighting up the bottom-center hollow tracker and awarding crossing points.",
    );

    await narrator.say(page, NARRATION.closing);
    expect(pageErrors).toEqual([]);
    await showOutroSplash(page, narrator);
  },
);
