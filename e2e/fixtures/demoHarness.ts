import path from "node:path";
import { expect, type Page } from "@playwright/test";
import {
  createDemoHarness,
  createThreeVendorConfig,
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from "@cognotik/e2e-demo-kit";

export {
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(E2E_ROOT, "..");

export const harness = createDemoHarness({
  projectName: "Squirrely",
  brandLabel: "Squirrely · Reactive 3D Highway",
  repoRoot: REPO_ROOT,
  repoUrl: "https://games.cognotik.com/games/squirrely/",
  installCmd: "npx serve games/squirrely",
  tokensCssPath: path.join(REPO_ROOT, "tokens.css"),
  defaultTheme: "mainMenu",
  server: createThreeVendorConfig(E2E_ROOT, "https://unpkg.com/three@0.160.0/"),
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

// --- Game-specific helpers ---

export interface GameSnapshot {
  score: number;
  multiplier: number;
  lives: number;
  hollowsFilled: number;
  levelLabel: string;
  playerRow: number;
  totalRows: number;
  playerX: number;
  playerState: string;
  playerStamina: number;
  mouthCount: number;
  vehicleCount: number;
  smokesCount: number;
  paused: boolean;
  status: string;
  firstPerson: boolean;
  theme: string | null;
}

/**
 * Wait until the Three.js WebGL canvas is mounted, `window.__game` is ready,
 * and at least two animation frames have painted.
 */
export async function waitForGameReady(page: Page): Promise<void> {
  await page.locator("#game").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForFunction(() => Boolean((window as any).__game?.game), {
    timeout: 20000,
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/**
 * Click the Start button on the title overlay and wait for active gameplay.
 */
export async function startFromTitle(
  page: Page,
  paced: boolean,
): Promise<void> {
  const startBtn = page.locator("#overlay button", { hasText: /^Start$/ });
  await expect(startBtn).toBeVisible({ timeout: 15000 });
  await demoClick(page, startBtn, paced, { postPauseMs: 350 });
  await page.waitForFunction(
    () => {
      const g = (window as any).__game?.game;
      return Boolean(g?.world && g.world.status === "playing" && !g.paused);
    },
    { timeout: 15000 },
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/**
 * Read a live snapshot of Squirrely's world and UI state.
 */
export async function getGameSnapshot(page: Page): Promise<GameSnapshot> {
  return page.evaluate(() => {
    const g = (window as any).__game?.game;
    const w = g?.world;
    return {
      score: w ? w.scoring.score : 0,
      multiplier: w ? w.scoring.multiplier : 1,
      lives: w ? w.lives : 0,
      hollowsFilled: w ? w.hollowsFilled : 0,
      levelLabel: document.getElementById("level")?.textContent?.trim() ?? "",
      playerRow: w ? w.player.row : 0,
      totalRows: w ? w.road.rows.length : 0,
      playerX: w ? w.player.x : 0,
      playerState: w ? w.player.state : "none",
      playerStamina: w ? w.player.stamina : 1,
      mouthCount: w ? w.player.mouth.length : 0,
      vehicleCount: w ? w.vehicles.length : 0,
      smokesCount: w ? w.items.smokes.length : 0,
      paused: Boolean(g?.paused),
      status: w ? w.status : "title",
      firstPerson: Boolean(g?.graphics?.firstPerson),
      theme: document.documentElement.getAttribute("data-theme"),
    };
  });
}

/**
 * Wait until the squirrel is idle with hop cooldown ready.
 */
export async function waitUntilHopReady(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const p = (window as any).__game?.game?.world?.player;
      return Boolean(p && p.state === "idle" && p.cooldown <= 0.02);
    },
    { timeout: 8000 },
  );
}

/**
 * Wait for `targetRow` to be clear, hop forward with `ArrowUp`, and wait until
 * the squirrel actually lands on `targetRow`.
 */
export async function hopForwardSafely(
  page: Page,
  targetRow: number,
  paced: boolean,
): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt++) {
    await waitUntilHopReady(page);
    const curRow = await page.evaluate(
      () => (window as any).__game?.game?.world?.player?.row ?? 0,
    );
    if (curRow >= targetRow) return;
    await waitForSafeRow(page, targetRow);
    await demoPressKey(page, "ArrowUp", paced, paced ? 260 : 80);
    const landed = await page
      .waitForFunction(
        (expectedRow) => {
          const p = (window as any).__game?.game?.world?.player;
          return Boolean(p && p.row >= expectedRow && p.state === "idle");
        },
        targetRow,
        { timeout: 2500 },
      )
      .then(() => true)
      .catch(() => false);
    if (landed) return;
  }
}

/**
 * Wait until a target row is clear around `x` (or up to `timeoutMs`) so a hop
 * lands cleanly without getting clipped by oncoming traffic.
 */
export async function waitForSafeRow(
  page: Page,
  targetRow: number,
  targetX?: number,
  timeoutMs = 6000,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const safe = await page.evaluate(
      ({ rowIdx, tx }) => {
        const w = (window as any).__game?.game?.world;
        if (!w || !w.player.alive) return false;
        const row = w.road.rows[rowIdx];
        if (!row) return false;
        if (row.type !== "lane") return true;
        const px = tx ?? w.player.x;
        const z = row.zCenter;
        for (const v of w.vehicles) {
          if (Math.abs(v.z - z) > row.width * 0.65) continue;
          const halfLen = (v.length ?? 4.5) * 0.5;
          const dx = px - v.x;
          // Vehicle moving in v.dir: check if already overlapping or approaching within ~0.9s
          const ahead = dx * v.dir;
          const speed = Math.max(Math.abs(v.v), 6);
          if (ahead > -(halfLen + 2.5) && ahead < halfLen + speed * 0.95 + 3.0) {
            return false;
          }
        }
        return true;
      },
      { rowIdx: targetRow, tx: targetX },
    );
    if (safe) return true;
    await page.waitForTimeout(80);
  }
  return false;
}

/**
 * Deterministically guide the squirrel across the highway using real keyboard
 * inputs (`ArrowUp`, `ArrowLeft`, `ArrowRight`, `Space`) until it fills an
 * open tree hollow. Returns true once `hollowsFilled` increments.
 */
export async function crossAndFillHollow(
  page: Page,
  paced: boolean,
  options: { useDash?: boolean } = {},
): Promise<boolean> {
  const { useDash = true } = options;
  const initialFilled = (await getGameSnapshot(page)).hollowsFilled;

  // Choose the closest unfilled hollow x coordinate
  const targetHollowX = await page.evaluate(() => {
    const w = (window as any).__game?.game?.world;
    if (!w) return 0;
    const open = w.hollows.filter((h: any) => !h.filled);
    if (!open.length) return 0;
    open.sort(
      (a: any, b: any) =>
        Math.abs(a.x - w.player.x) - Math.abs(b.x - w.player.x),
    );
    return open[0].x as number;
  });

  let dashed = false;
  for (let attempt = 0; attempt < 45; attempt++) {
    const snap = await getGameSnapshot(page);
    if (snap.hollowsFilled > initialFilled) return true;
    if (snap.status !== "playing") return false;
    if (snap.playerState === "squashed" || snap.playerState === "goal") {
      await page.waitForTimeout(150);
      continue;
    }

    await waitUntilHopReady(page);
    const cur = await getGameSnapshot(page);
    if (cur.hollowsFilled > initialFilled) return true;

    // Align horizontally while on a safe verge/median (row 0 or median) before entering final lane
    const onSafeRow = await page.evaluate(() => {
      const w = (window as any).__game?.game?.world;
      const r = w?.road?.rows?.[w.player.row];
      return Boolean(r && r.type !== "lane");
    });

    if (onSafeRow && Math.abs(cur.playerX - targetHollowX) > 2.2) {
      const dirKey = cur.playerX < targetHollowX ? "ArrowRight" : "ArrowLeft";
      await demoPressKey(page, dirKey, paced, paced ? 200 : 30);
      continue;
    }

    // Check if we can safely dash 2 rows when standing on a safe row with plenty of stamina
    const nextRow = cur.playerRow + 1;
    const dashRow = Math.min(cur.totalRows - 1, cur.playerRow + 2);
    if (
      useDash &&
      !dashed &&
      cur.playerRow > 0 &&
      onSafeRow &&
      cur.playerStamina >= 0.45 &&
      dashRow < cur.totalRows - 1 &&
      (await waitForSafeRow(page, nextRow, cur.playerX, 400)) &&
      (await waitForSafeRow(page, dashRow, cur.playerX, 400))
    ) {
      dashed = true;
      await demoPressKey(page, "Space", paced, paced ? 280 : 50);
      continue;
    }

    // Wait for next row to be clear, then hop forward
    if (nextRow < cur.totalRows) {
      await waitForSafeRow(page, nextRow, cur.playerX, 4000);
      await demoPressKey(page, "ArrowUp", paced, paced ? 220 : 40);
    } else {
      // Already on goal row — nudge sideways into the hollow if needed
      const dx = targetHollowX - cur.playerX;
      if (Math.abs(dx) > 1.5) {
        await demoPressKey(
          page,
          dx > 0 ? "ArrowRight" : "ArrowLeft",
          paced,
          paced ? 180 : 30,
        );
      } else {
        await page.waitForTimeout(120);
      }
    }
  }

  return (await getGameSnapshot(page)).hollowsFilled > initialFilled;
}

/**
 * Open the ThemeCAD theme drawer if closed, then select a theme by ID.
 */
export async function selectTheme(
  page: Page,
  themeId: string,
  paced: boolean,
): Promise<void> {
  const drawer = page.locator("#theme-drawer");
  if (!(await drawer.isVisible())) {
    await demoClick(page, page.locator("#btn-theme-drawer"), paced, {
      postPauseMs: 250,
    });
    await expect(drawer).toBeVisible();
  }
  const chip = page.locator(`#theme-grid button[data-theme-id="${themeId}"]`);
  await expect(chip).toBeVisible();
  await demoClick(page, chip, paced, { postPauseMs: 350 });
  await expect(page.locator("html")).toHaveAttribute("data-theme", themeId);
}
