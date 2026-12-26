import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import {
  DEMO_ROOT,
  harness,
  showIntroSplash,
  showOutroSplash,
} from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the Squirrely difficulty calibration report. A fair Playwright bot crosses the reactive 3D highway using real keyboard hops, human reaction delay, and timing jitter.",
  grade3:
    "At Grade 3, slower lanes, wider gaps, and extra lives give an average player room to time crossings and reach tree hollows.",
  normal:
    "At Grade 10 Normal, highway density and driver speeds tighten to the standard arcade baseline, rewarding patient gap reading.",
  insane:
    "At Insane difficulty, fast platoons, tighter stamina, and a single life punish any mistimed hop.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface SquirrelyVisibleState {
  player: {
    row: number;
    x: number;
    z: number;
    state: string;
    stamina: number;
    alive: boolean;
    cooldown: number;
  } | null;
  rows: Array<{
    index: number;
    type: string;
    zCenter: number;
    dir: number;
    speedLimit: number;
  }>;
  vehicles: Array<{
    row: number;
    x: number;
    v: number;
    dir: number;
    length: number;
    state: string;
  }>;
  hollows: Array<{ x: number; filled: boolean }>;
}

function seedToUint(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return String((h >>> 0) || 1);
}

function isRowSafeAt(
  state: SquirrelyVisibleState,
  rowIdx: number,
  x: number,
  lookaheadSec: number,
  margin: number,
): boolean {
  const row = state.rows[rowIdx];
  if (!row || row.type !== "lane") return true;
  for (const v of state.vehicles) {
    if (v.row !== rowIdx) continue;
    const halfLen = v.length * 0.5 + margin;
    const xNow = v.x;
    const xFuture = v.x + v.dir * v.v * lookaheadSec;
    const lo = Math.min(xNow, xFuture) - halfLen;
    const hi = Math.max(xNow, xFuture) + halfLen;
    if (x >= lo && x <= hi) return false;
  }
  return true;
}

/**
 * Fair human-like Squirrely player:
 * - Reads ONLY visible road lanes, vehicles, hollows, and player state.
 * - Buffers observations by SKILL_PROFILES[skill].reactionMs.
 * - Adds deterministic gap-judgment jitter and presses real Arrow / Space keys.
 */
async function runSquirrelyTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const numericSeed = seedToUint(`${difficultyId}:${seed}`);
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed: numericSeed,
    extraParams: { autostart: 1 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean((window as any).__cognotikPlaytest), {
    timeout: 20_000,
  });

  // If title overlay is still visible, click Start cleanly
  const startBtn = page.locator("#overlay button", { hasText: /^Start$/ });
  if (await startBtn.isVisible().catch(() => false)) {
    await startBtn.click().catch(() => {});
  }
  await page.waitForTimeout(220);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  const history: Array<{ at: number; state: SquirrelyVisibleState }> = [];
  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let lastActionAt = 0;

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as SquirrelyVisibleState,
      };
    });
    if (!snap) break;

    if (snap.phase === "won") {
      outcome = "won";
      break;
    }
    if (snap.phase === "lost") {
      outcome = "lost";
      break;
    }

    const now = Date.now();
    history.push({ at: now, state: snap.visible });
    while (history.length > 24 && now - history[0].at > profile.reactionMs + 400) {
      history.shift();
    }

    let perceived = history[0].state;
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (now - history[i].at >= profile.reactionMs) {
        perceived = history[i].state;
        break;
      }
    }

    const p = perceived.player;
    const minCadence = 150 + Math.round(rng() * 60);
    if (p && p.alive && p.state === "idle" && now - lastActionAt >= minCadence) {
      const nextRowIdx = p.row + 1;
      const lastRowIdx = perceived.rows.length - 1;
      const margin = Math.max(0.8, 2.2 + (rng() - 0.5) * 2.0 * profile.jitter * 3);
      const lookahead = 0.42 + (rng() - 0.5) * 0.16 * profile.jitter;

      let key: string | null = null;
      if (nextRowIdx === lastRowIdx) {
        // Align toward nearest unfilled hollow before jumping into goal row
        const openHollows = perceived.hollows.filter((h) => !h.filled);
        if (openHollows.length > 0) {
          openHollows.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
          const targetX = openHollows[0].x;
          if (Math.abs(targetX - p.x) > 1.8) {
            key = targetX > p.x ? "ArrowRight" : "ArrowLeft";
          } else {
            key = "ArrowUp";
          }
        } else {
          key = "ArrowUp";
        }
      } else if (nextRowIdx < perceived.rows.length) {
        const nextSafe = isRowSafeAt(perceived, nextRowIdx, p.x, lookahead, margin);
        const curSafe = isRowSafeAt(perceived, p.row, p.x, 0.35, 1.4);
        if (nextSafe) {
          // Occasional dash when two lanes ahead are clear and stamina is high
          const twoClear =
            p.stamina > 0.65 &&
            nextRowIdx + 1 < lastRowIdx &&
            isRowSafeAt(perceived, nextRowIdx + 1, p.x, lookahead + 0.2, margin);
          key = twoClear && rng() < 0.25 ? "Space" : "ArrowUp";
        } else if (!curSafe) {
          // Sidestep or step back if current lane is threatened
          const leftSafe = isRowSafeAt(perceived, p.row, p.x - 2.4, 0.35, 1.4);
          const rightSafe = isRowSafeAt(perceived, p.row, p.x + 2.4, 0.35, 1.4);
          if (leftSafe && !rightSafe) key = "ArrowLeft";
          else if (rightSafe && !leftSafe) key = "ArrowRight";
          else if (p.row > 0 && isRowSafeAt(perceived, p.row - 1, p.x, 0.35, 1.4)) {
            key = "ArrowDown";
          }
        }
      }

      if (key) {
        await page.keyboard.press(key);
        lastActionAt = now;
      }
    }

    if (
      !capturedMid &&
      options?.captureMid &&
      watchdog.elapsedMs() >= Math.min(3500, maxMs * 0.45)
    ) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.metrics.lives}:${snap.visible.player?.row ?? 0}:${Math.round((snap.visible.player?.x ?? 0) * 2)}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }

    await page.waitForTimeout(55);
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "squirrely",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "L1",
    seed: numericSeed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed: numericSeed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Squirrely — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Squirrely — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Squirrely — Difficulty Playtest & Calibration Report",
      projectName: "Squirrely",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Squirrely",
        subtitle: "Fair Simulated Player · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runSquirrelyTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot highway crossing at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runSquirrelyTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "squirrely",
        gameTitle: "Squirrely",
        archetype: "3D Highway Arcade",
        scoringMode: "endless-score",
        notes: [
          `Fair keyboard-driven bot (average profile: ${SKILL_PROFILES.average.reactionMs}ms reaction latency, ${Math.round(SKILL_PROFILES.average.jitter * 100)}% gap-judgment jitter).`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
