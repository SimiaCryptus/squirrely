import { test, expect } from "@playwright/test";
import {
  defineEpisode,
  demoClick,
  selectTheme,
  showIntroSplash,
  showOutroSplash,
  startFromTitle,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Squirrely pairs perceptual color themes with a live procedural soundtrack — so both the visual palette and the music adapt seamlessly as you play.",
  themes:
    "Open the Theme drawer in the bottom left to switch between seven perceptual themes. Choosing New Game flips both the HUD and the three-D sky, road, and verges into crisp daylight.",
  synthwaveAndJungle:
    "Switching to Synthwave bathes the highway in neon twilight, while Jungle Biome brings rich emerald verges — every driver color stays distinct and readable across every palette.",
  tartletSynth:
    "Next, open the Synth drawer to inspect the live Tartlet adaptive soundtrack. Its cutoff and tension parameters morph in real time with traffic density, danger, and near-miss combos.",
  muteAndClosing:
    "You can toggle Sound on or off at any moment, and both your audio and theme preferences stay synced across Cognotik Games. Thanks for watching Squirrely!",
} as const;

defineEpisode(
  test,
  {
    slug: "04-themes-and-audio",
    title: "Episode 4 — Perceptual Themes & Adaptive Soundtrack",
    testTitle:
      "Episode 4: ThemeCAD live 3D/HUD themes and Tartlet Synth drawer audio",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await showIntroSplash(page, narrator, {
      badge: "Episode 4",
      title: "Themes & Adaptive Audio",
      subtitle:
        "Switch perceptual ThemeCAD palettes across DOM and 3D WebGL, and explore the live Tartlet Synth drawer.",
      commands: ["Theme Drawer", "Synth Drawer", "Sound Toggle"],
    });

    await page.goto(`${appUrl}?level=6&seed=404`);
    await waitForGameReady(page);
    await startFromTitle(page, paced);

    await narrator.say(page, NARRATION.intro);

    // Open Theme drawer and select New Game (light theme)
    await narrator.speakDuring(page, NARRATION.themes, async () => {
      await selectTheme(page, "newGame", paced);
      if (paced) await page.waitForTimeout(600);
    });

    await demo.capture(
      page,
      "theme-new-game",
      "Theme drawer open with the New Game light theme updating both HUD tokens and the 3D highway scene.",
    );

    // Cycle to Synthwave, then Jungle Biome
    await narrator.speakDuring(page, NARRATION.synthwaveAndJungle, async () => {
      await selectTheme(page, "synthwave", paced);
      if (paced) await page.waitForTimeout(700);
    });

    await demo.capture(
      page,
      "theme-synthwave",
      "Synthwave theme transforming the 3D sky, road markings, verges, and UI chrome.",
    );

    await selectTheme(page, "jungleBiome", paced);
    if (paced) await page.waitForTimeout(450);

    await demo.capture(
      page,
      "theme-jungle-biome",
      "Jungle Biome theme showcasing emerald verges and high-contrast driver readability.",
    );

    // Return to default Main Menu theme and open Tartlet Synth drawer
    await selectTheme(page, "mainMenu", paced);

    await narrator.speakDuring(page, NARRATION.tartletSynth, async () => {
      await demoClick(page, page.locator("#btn-audio-drawer"), paced, {
        postPauseMs: 350,
      });
      await expect(page.locator("#audio-drawer")).toBeVisible();
      await expect(page.locator("#soundtrack-player")).toBeVisible();

      await page.waitForFunction(
        () => {
          const p = document.getElementById("soundtrack-player") as any;
          return Boolean(p && p.source && p.source.includes("setcpm"));
        },
        { timeout: 10000 },
      );

      const diagErrors = await page.evaluate(() => {
        const p = document.getElementById("soundtrack-player") as any;
        return (p?.diagnostics || []).filter(
          (d: any) => d.severity === "error",
        );
      });
      expect(diagErrors).toEqual([]);
      if (paced) await page.waitForTimeout(700);
    });

    await demo.capture(
      page,
      "tartlet-synth-drawer",
      "Tartlet Adaptive Soundtrack drawer open with the live procedural score loaded and zero diagnostics errors.",
    );

    // Toggle Mute off and back on
    await narrator.speakDuring(page, NARRATION.muteAndClosing, async () => {
      const muteBtn = page.locator("#btn-mute");
      await demoClick(page, muteBtn, paced, { postPauseMs: 350 });
      await expect(muteBtn).toHaveText("Sound: Off");
      await demoClick(page, muteBtn, paced, { postPauseMs: 350 });
      await expect(muteBtn).toHaveText("Sound: On");
    });

    expect(pageErrors).toEqual([]);
    await showOutroSplash(page, narrator);
  },
);
