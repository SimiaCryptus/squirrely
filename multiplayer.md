# Squirrely — Multiplayer Design

> **Pattern:** 4. Seeded Race (parallel deterministic runs + live telemetry)
> **Players:** 2–8 (default 2–4; hard server cap 16)
> **Server Primitives Used:** Monotonic `seq`, ring buffer (`?since=seq` replay), atomic `claimKey` (optional first-clear / first-hollow split badges); `turnMode: false`
> **Hosting / Origin:** Same-origin on `games.cognotik.com` (`/api/mp/*`, `/ws/mp/*` via CloudFront → ALB → Rust server); zero CSP changes required

---

## 1. Concept & Player Experience

Friends share a single `?room=<serverTag>-<roomCode>` link, pick a highway (Campaign level, Custom road, or Classic 2D mode), and launch together after a synchronized 3-second countdown. Everyone faces the **exact same warmed-up highway**, driver mix, weather modifiers, traffic arrival schedule, and acorn/smoke-bomb drops.

As you dart between Red hunters, Panicked yellows, and chain-reaction pileups, a compact rival standings strip shows each friend's live score, multiplier, remaining lives, and filled tree hollows (`● ● ○ ○`). Toast cards celebrate milestones (_"Alex filled Hollow #3!"_, _"Sam was squashed by a Red Hunter!"_), creating tense, arcadey head-to-head races without ever feeling laggy or desynced.

**Explicitly NOT synced:**

- 60 Hz squirrel coordinates, hop animations, or Three.js camera state (each player controls their own view, including `V` 1st-Squirrel mode).
- Vehicle positions, IDM/MOBIL physics, lane changes, wrecks, or smoke plumes (drivers react locally to each player's squirrel, so traffic naturally diverges after the identical starting state).
- Near-miss slow-motion (`slowMoTimer`) or Tartlet audio state (strictly local).

---

## 2. Codebase Readiness Audit

| Area                         | Current Implementation                                                                                                                                                                                    | Multiplayer Readiness                                                                                                                                                                                                                                                                                                                                                                                                            |
| :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Loop & Bootstrap**    | `src/main.js` (`Game` class), `src/core/loop.js` (`createLoop` fixed `TUNING.dt`), `src/core/events.js` (`EventBus`)                                                                                      | **Ready**, with 3 small gaps: (1) `autoStart` (`src/main.js:100–103`) currently starts immediately when `rawParams.has('room')`, which must instead wait for `applyRoomConfig` + `match:start`; (2) `visibilitychange` (`src/main.js:212–215`) auto-pauses on tab hide; (3) `onComplete()` / `onGameOver()` show single-player retry menus.                                                                                      |
| **Pure Simulation**          | `src/sim/world.js` (`World`), `spawner.js`, `items.js`, `scoring.js`, `player.js`, `collision.js`, `idm.js`, `mobil.js`                                                                                   | **Excellent.** Zero DOM, zero Three.js, zero wall clock, zero `Math.random()`. Already exposes `World.hash()` and `World.warmUp(tuning.warmUpSeconds)`.                                                                                                                                                                                                                                                                          |
| **RNG & Determinism**        | `src/core/rng.js` (`splitmix32`, `makeRng` mulberry32 + `.fork()`), verified by `test/determinism.test.js`                                                                                                | **Fully seeded.** Every stream is derived from `World.seed`: `spawner` (`rng.fork(0x51)`), `items` (`rng.fork(0xac)`), per-vehicle RNG (`splitmix32(seed ^ Math.imul(id, 0x9e3779b9))`), and per-level seed `(baseSeed + Math.imul(index + 1, 0x9e3779b9)) >>> 0` (`src/main.js:585`). Only `Math.random()` in `src/` is fallback `baseSeed` (`src/main.js:192`) and visual-only camera shake (`src/render/cameraRig.js:64–65`). |
| **Game Modes & Levels**      | `src/data/levels.js`: 13 campaign levels (`LEVELS`), `endlessLevel(n)`, `customLevel(c, n)`, and `toClassicLevel(base)` (`?classic=1` Frogger-style 2D view)                                              | **Ready.** All four level generators are pure functions of config + level index.                                                                                                                                                                                                                                                                                                                                                 |
| **URL Settings**             | `src/urlSettings.js` (`createUrlSettings`) wired in `src/main.js:34–94`: `level`, `seed`, `view`, `mode` (`campaign`/`custom`), `classic`, `lanes`, `speed`, `density`, `night`, `rain`, `winter`, `rush` | **Ready.** Preserves unknown query params (including `?room=`), omits defaults.                                                                                                                                                                                                                                                                                                                                                  |
| **Local Settings Isolation** | `src/core/settings.js` (`Settings` persisted to `localStorage`) overrides `tuning.*` and `drivers.*` in `Game.applySettings()`                                                                            | **Gap to fix:** Multiplayer rooms must force canonical `TUNING` & `DRIVERS` defaults (ignoring local `localStorage` tuning/driver cheats) while still allowing local `graphics.*` prefs.                                                                                                                                                                                                                                         |
| **Local 2P / AI Hooks**      | None (`World` models a single `this.player` + 6 AI traffic driver personalities)                                                                                                                          | N/A — Seeded Race runs one `World` per client, so no multi-player physics refactor is needed.                                                                                                                                                                                                                                                                                                                                    |
| **CSP & Origin**             | `index.html:8`: `connect-src 'self'`                                                                                                                                                                      | **Zero changes needed.** `/api/mp/*` and `/ws/mp/*` are same-origin on `games.cognotik.com`.                                                                                                                                                                                                                                                                                                                                     |
| **HUD & Bar Clearance**      | `src/ui/hud.js`, `styles/hud.css`, `tokens.css` (ThemeCAD OKLCH tokens)                                                                                                                                   | **Ready.** `.hud-tl` and `.hud-tr` already offset by `var(--cognotik-bar-height, 0px)` and `var(--cognotik-safe-left, 0px)`.                                                                                                                                                                                                                                                                                                     |

---

## 3. Multiplayer Modes & Rules

Both modes run with `turnMode: false`, canonical `TUNING` / `DRIVERS`, and pausing disabled during an active race.

### Mode 1: Crossing Race (`crossing-race` — Default, 2–8 players)

- **Setup:** Single level (selected Campaign level 1–13, Custom road, or Classic mode) on the room's shared `seed`.
- **Start:** Host clicks **Start Race** (or auto-starts when all joined players click Ready) → emits `match:start` with `{ startAtMs }` (3-second countdown).
- **Objective:** Fill all 4 tree hollows (`hollowsFilled === 4`).
- **Finish & Grace Window:** When the first player emits `level:complete`, a **15-second grace timer** starts for remaining alive players so they can finish their current crossing or bank points. The match ends immediately once all players have emitted `level:complete` or `player:gameover`, or when the grace timer expires.
- **Ranking:** (1) Most hollows filled (4 down to 0), (2) Highest `Scoring.score` (rewards acorns, near-miss multipliers, chaos, and time-remaining hollow bonus), (3) Fastest `world.time` to complete.
- **Split Bonus Badges (optional):** First player to fill each hollow slot `0..3` claims `claimKey: "hollow:<slot>"` for a visual "First!" badge on the scoreboard.

### Mode 2: Endless Gauntlet (`gauntlet` — 2–8 players)

- **Setup:** Multi-level endurance run starting at `settings.level` (default 1) and advancing through `LEVELS` → `endlessLevel(n)` (or ramping `customLevel(c, n)`), with per-level seed `(roomSeed + Math.imul(index + 1, 0x9e3779b9)) >>> 0`.
- **Rules:** Standard `TUNING.lives` (3 lives, +1 every 2 levels per `Game.onComplete()`). No "Next level" pause gate — completing a level auto-advances after a 2-second celebration banner.
- **First-Clear Splits:** First player to clear level `k` claims `claimKey: "clear:<k>"` to broadcast a room-wide split banner.
- **Win Condition:** Match ends when every player has reached `game:over` (or after an optional 5-minute match cap). Ranked by **Highest Total Score**, tie-broken by **Highest Level Reached**.

---

## 4. Room Settings, Determinism & URL Format

### `getSettings()` Schema

Only gameplay-affecting settings are serialized into the room config (`view` / `graphics.*` stay local per player):

```js
{
  mode: 'campaign' | 'custom',  // maps to URL ?mode=
  classic: false,               // maps to URL ?classic=1
  level: 1,                     // 1..99 (starting level index + 1)
  // Included when mode === 'custom' (validated via customLevel + validateLevel):
  lanes: 3,                     // custom.lanesEach (1..6)
  speed: 14,                    // custom.baseSpeed (6..40)
  density: 24,                  // custom.density (4..80)
  night: false,
  rain: false,
  winter: false,
  rush: false,
}
```

### How `seed` Ensures Fairness

1. The Rust server generates an authoritative `seed` (`u64`, truncated to `seed >>> 0` for `makeRng`) at room creation (`POST /api/mp/rooms`).
2. `applyRoomConfig` sets `game.explicitSeed = game.baseSeed = seed >>> 0` and resets `this.tuning = deepClone(TUNING)` and `this.profiles = deepClone(DRIVERS)` so no local `Settings` overrides leak in.
3. Every client runs `World.warmUp(TUNING.warmUpSeconds)` with the exact same `seed` and `level`, producing bit-identical initial traffic, lane phases (`Spawner`), and item timers (`Items`).

### Example Share URL

```text
https://games.cognotik.com/games/squirrely/?level=6&room=k4x9m2-7p2q8r
https://games.cognotik.com/games/squirrely/?mode=custom&lanes=4&speed=18&winter=1&room=k4x9m2-7p2q8r
```

_(Note: `?seed=` is omitted from the share URL because the authoritative `seed` is delivered by the room handshake, preventing manual URL tampering.)_

---

## 5. Event Bus Protocol

All payloads are flat JSON objects well under the 4 KB limit (typical size: 60–180 bytes). Peak per-client rate is ~1.5 events/sec (far below the 10 events/sec sustained cap).

| Event `type`      | Direction     | `claimKey` / `turnMode`                                                                                                     | Payload JSON                                                                                            | Rate / Frequency       |
| :---------------- | :------------ | :-------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ | :--------------------- |
| `match:ready`     | Client → Room | none                                                                                                                        | `{ "ready": true }`                                                                                     | On lobby toggle        |
| `match:start`     | Host → Room   | `claimKey: "start:<round>"`                                                                                                 | `{ "round": 1, "seed": 2841901234, "startAtMs": 1765396520000, "graceSec": 15 }`                        | Once per round         |
| `score:update`    | Client → Room | none                                                                                                                        | `{ "round": 1, "level": 1, "score": 1450, "mult": 2.4, "hollows": 2, "lives": 3, "row": 5, "t": 18.4 }` | **1 Hz** while playing |
| `hollow:filled`   | Client → Room | optional `claimKey: "r<round>:h<slot>"` (first-claim badge only; event still accepted without claim if split already taken) | `{ "round": 1, "level": 1, "slot": 2, "filled": 3, "score": 1820, "t": 22.1 }`                          | Max 4 / level          |
| `player:death`    | Client → Room | none                                                                                                                        | `{ "round": 1, "level": 1, "cause": "hit", "driverId": "red", "livesLeft": 2 }`                         | Discrete (≤ 3–6 / run) |
| `level:complete`  | Client → Room | optional `claimKey: "r<round>:clear:<level>"` for first-clear split                                                         | `{ "round": 1, "level": 1, "score": 3240, "t": 34.8, "lives": 3 }`                                      | Once per level         |
| `player:gameover` | Client → Room | none                                                                                                                        | `{ "round": 1, "level": 4, "score": 8910, "hollows": 2, "t": 142.3 }`                                   | Once per match         |
| `match:rematch`   | Host → Room   | `claimKey: "start:<round+1>"`                                                                                               | `{ "round": 2, "seed": 918273645, "startAtMs": 1765396600000 }`                                         | On host rematch        |

_(Note: For `hollow:filled` and `level:complete`, send the milestone event without `claimKey` so every player's completion always broadcasts; optionally fire a companion `split:claim` event with `claimKey: "r<round>:clear:<level>"` whose `409` rejection is silently ignored if a rival already claimed the split.)_

### Reconnect & Replay (`?since=seq`)

- The client tracks `lastSeq` and reconnects with `/ws/mp/rooms/:roomId?since=<lastSeq>`.
- Replayed `match:start`, `hollow:filled`, `level:complete`, `player:gameover`, and the latest `score:update` per `senderId` deterministically rebuild the rival standings table and active round number.
- Because a round is short (~45–180s), a player who refreshes mid-race rejoins as a **spectator** for the active round (seeing live rival standings) and automatically re-enters on the next `match:rematch`.

---

## 6. Client Integration Plan

### Files to Add / Modify

1. **Add `games/squirrely/src/mp/multiplayerAdapter.js`** (~130 lines): Registers with `window.CognotikMultiplayer`, manages lobby/countdown/grace timers, throttles 1 Hz `score:update`, and maintains the rival standings state map.
2. **Modify `games/squirrely/src/main.js`**:
   - Guard `this.autoStart` (`lines 100–103`): when `rawParams.has('room')`, do not auto-start locally; instead await `applyRoomConfig` and show the room waiting overlay.
   - Add `startMultiplayerRound({ settings, seed, mode, round, startAtMs })` that resets `tuning`/`profiles` to canonical `TUNING`/`DRIVERS`, applies room settings, and starts `World` when the countdown hits 0.
   - In `visibilitychange` (`lines 212–215`) and `togglePause()` (`lines 632–641`): skip pausing when `this.mp?.inMatch` is true.
   - In `start()` (`lines 593–601`): forward `World` `EventBus` events (`hollow`, `player:death`, `level:complete`, `game:over`) to `this.mp`.
   - In `onComplete()` / `onGameOver()`: route to `this.mp` (show standings / auto-advance in `gauntlet`) when in a room.
3. **Modify `games/squirrely/src/ui/hud.js` & `games/squirrely/styles/hud.css`**:
   - Add `#mp-standings` panel anchored directly below `.hud-tr` (`top: calc(var(--cognotik-bar-height, 0px) + 104px + env(safe-area-inset-top, 0px)); right: calc(16px + env(safe-area-inset-right, 0px));`), hidden when single-player.
   - Style strictly with existing ThemeCAD tokens (`--hud-bg`, `--color-border`, `--color-brand`, `--color-hollow-filled`, `--color-danger`, `--color-text`, `--color-text-muted`) so all 8+ themes and `<cognotik-game-bar>` top-left clearance remain intact.
4. **Modify `games/squirrely/index.html`**: Add `<div id="mp-standings" class="hud-mp" hidden aria-label="Rival standings"></div>` inside `#hud`. (`js/multiplayer.js` is lazy-loaded by `<cognotik-game-bar>`.)

### Registration Sketch (`src/mp/multiplayerAdapter.js`)

```js
export function initMultiplayer(game) {
  const mp = window.CognotikMultiplayer;
  if (!mp) return null;

  const adapter = {
    active: false,
    inMatch: false,
    mode: 'crossing-race',
    round: 0,
    rivals: new Map(),
  };

  mp.registerGame({
    gameId: 'squirrely',
    modes: [
      { id: 'crossing-race', label: 'Crossing Race', minPlayers: 2, maxPlayers: 8 },
      { id: 'gauntlet', label: 'Endless Gauntlet', minPlayers: 2, maxPlayers: 8 },
    ],
    getSettings: () => {
      const c = game.settings.build('custom');
      const isCustom = Boolean(game.custom);
      return {
        mode: isCustom ? 'custom' : 'campaign',
        classic: game.classicMode,
        level: isCustom ? 1 : game.world ? game.levelIndex + 1 : game.startLevelIndex + 1,
        ...(isCustom
          ? {
              lanes: c.lanesEach,
              speed: c.baseSpeed,
              density: c.density,
              night: Boolean(c.night),
              rain: Boolean(c.rain),
              winter: Boolean(c.winter),
              rush: Boolean(c.rushHour),
            }
          : {}),
      };
    },
    applyRoomConfig: ({ settings, seed, mode }) => {
      adapter.active = true;
      adapter.mode = mode;
      game.applyMultiplayerConfig(settings, seed >>> 0);
    },
    onPresence: (players) => {
      game.hud.renderStandings(players, adapter.rivals);
    },
    onEvent: (ev) => {
      if (ev.type === 'match:start' || ev.type === 'match:rematch') {
        adapter.round = ev.payload.round;
        adapter.inMatch = true;
        adapter.rivals.clear();
        game.startMultiplayerRound(ev.payload);
      } else if (
        ev.type === 'score:update' ||
        ev.type === 'hollow:filled' ||
        ev.type === 'level:complete' ||
        ev.type === 'player:gameover'
      ) {
        adapter.rivals.set(ev.senderId, {
          ...adapter.rivals.get(ev.senderId),
          ...ev.payload,
          lastType: ev.type,
        });
        game.hud.renderStandings(null, adapter.rivals);
      }
    },
  });

  return adapter;
}
```

---

## 7. Edge Cases & Verification

### Edge Cases

- **Disconnects / Tab Refresh:** If a rival drops mid-race, `onPresence` marks them `offline` (dimmed row in `#mp-standings`) while preserving their last recorded score/hollows. Reconnecting with `?since=seq` replays the event log and puts them into spectator view until the next `match:rematch`.
- **Host Leaving:** `<cognotik-game-bar>` / server promotes the lowest-seat remaining player to host (or ends the lobby if empty); the promoted host gets the **Start Race** / **Rematch** button.
- **Simultaneous Hollow / Level-Clear Races:** Each player's own `hollow:filled` / `level:complete` always broadcasts without `claimKey`; first-to-clear split badges use `split:claim` with `claimKey`, where the server's atomic `409` resolves ties cleanly.
- **Clock Skew on `startAtMs`:** Clients clamp `delay = clamp(startAtMs - Date.now(), 0, 5000)` so minor system clock drift never stalls a player's start.
- **Single-Player Offline Isolation:** When no `?room=` param is present and the user does not open Multiplayer, `js/multiplayer.js` is never loaded, `#mp-standings` stays `hidden`, local `Settings` (`localStorage`) work normally, and `visibilitychange` auto-pause remains active.

### 2-Player Playwright E2E Test Plan

Add `games/squirrely/e2e/multiplayer.spec.ts` (against a local mock/staging Rust relay or in-memory WS fixture):

1. **Room Creation & Seed Determinism:** Context A signs in, hosts a `crossing-race` room on Level 1 (`?level=1`), copies the invite URL, and Context B opens it. Assert both pages do **not** auto-start before `match:start`, both receive the same `window.__game.game.world.seed` on start, and both `World` instances produce identical initial `world.hash()` after `warmUp` before any input.
2. **Local Settings Isolation:** Set a custom `localStorage` override (`tuning.lives = 9`) in Context B before joining; assert Context B still starts the multiplayer round with canonical `TUNING.lives` (3).
3. **Live Event Propagation & Standings:** Drive Context A's squirrel across to Hollow #0 (or invoke `world.tryHollow()` via test harness) and assert Context B's `#mp-standings` updates within 1.5s to show `1/4` hollows and updated score.
4. **Finish & Grace Window:** Complete all 4 hollows in Context A (`level:complete`), verify Context B receives the 15s grace timer banner and final ranked scoreboard once Context B finishes or busts.
5. **Reconnect Replay:** Reload Context B mid-round, verify reconnect with `?since=` restores Context A's current hollow/score count in `#mp-standings` without errors.
6. **Single-Player Regression:** Open `/games/squirrely/` without `?room=`, verify zero `/api/mp/` or `/ws/mp/` network requests and `#mp-standings` remains `hidden`.
