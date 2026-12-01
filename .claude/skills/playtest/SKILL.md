---
name: playtest
description: "Run Đạp Thiên Lộ locally (Colyseus server + Vite client) on a private port pair, play the idle game or the Sandbox in a browser, run headless bots for load tests, take screenshots and read logs. Use to confirm a change works for real, when the user says 'run it', or before reporting a feature done."
---

# Playtest and load test

Current state (2026-12): `pnpm dev` opens the **idle game** directly (`?game=sandbox` enters the Sandbox; `game=old` is a legacy alias). The Sandbox "Đài Thí Luyện" (`dien_vo_v2`) is the only Sandbox room (`?room=v1` was removed on 01/12); it admits only test/GM accounts, and `?dvt=<key>` lets several people or bots share a room. Default style is Thủy Mặc; `?style=goc` is the unstyled original, `?style=dahoa` the painted night look. Tables are created when the server starts (no migrate step needed). Test accounts are any display name.

## Always mute

The user works next to the test machine; game audio is noise. Every time you open the game or the asset viewer to play, screenshot or eyeball:

- The URL always has `mute=1`, joined to other parameters with `&`: `?mute=1&auto=<name>`, `?mute=1&viewer=asset&file=...`. The client reads it in `apps/client/src/game/audio/audio.ts` and silences everything (music, ambience, SFX) from the start.
- This also applies to the Orchestrator Browser panel (`ao browser open`): the URL carries `?mute=1`.
- Launching Chromium/Playwright yourself: add `--mute-audio` (e.g. `chromium.launch({ args: ['--mute-audio'] })`).
- If a tab of yours is already playing sound, close it or reload with `?mute=1`.
- Bots (`apps/bot-client`) only open WebSockets, so they need nothing extra.

## Start

- First time: `pnpm install`, `pnpm content:check`.
- Whole stack: `pnpm dev` (server 2567, client 5173 by default; **use a private port pair**, see below). `.claude/launch.json` starts the two for the Orchestrator browser at the fixed main-worktree ports 2567/5173.
- Dev login: `AUTH_DEV_BYPASS=1` in `apps/server/.env.local` (or in the environment) gives fake accounts, no Google needed. Never enable it on the VPS; it turns itself off when `NODE_ENV=production` or `GOOGLE_CLIENT_ID` is set.
- Auto-login: `http://localhost:5173/?mute=1&auto=<name>` (add `&debug=1` for the F3 panel with FPS/draw calls). `window.__game` exists in the console (`__game.info()`); the idle UI is React, so most checks are visual.
- When the embedded browser is hidden, `requestAnimationFrame` does not run: pump frames with `setInterval(() => { __game.renderer._nodes.nodeFrame.update(); __game.frame(); }, 16)` before screenshots (without `nodeFrame.update()` the scene pass does not redraw and the screenshot is a stale frame).

## Private ports (several worktrees / agents at once)

Many worktrees can run `pnpm dev` together, but each needs its own port pair. Never use or kill another session's server.

- Variables: `PORT` (server, default 2567), `CLIENT_PORT` (Vite, default 5173; preview default 4173), `VITE_SERVER_URL` (full WebSocket URL, overrides the client's inferred `ws://<host>:$PORT`; set it in the environment or `apps/client/.env.local`, never in `apps/server/.env*`, and never leave it set for a production build), `SERVER_URL` (server address for bots and the security check; inferred from `PORT` otherwise). `vite preview` serves a build and does not know `PORT`/`CLIENT_PORT`: for another pair, build with `VITE_SERVER_URL=ws://localhost:2597 pnpm build`.
- Pick a pair: the main worktree uses 2567/5173; others use `2500+N`/`5100+N` (e.g. `three-game-tu-tien-10` → 2510/5110; the docs example is 2597/5197). Idle workers take the 2xxx/5xxx pair assigned in their task brief.
- Check both ports are free first:
  - Git Bash: `netstat -ano | grep LISTENING | grep -E ":(2597|5197)\b"`
  - PowerShell: `Get-NetTCPConnection -State Listen -LocalPort 2597,5197`
  A busy port belongs to another worktree: pick another pair. Vite uses `strictPort` and errors instead of jumping ports.
- Run:
  - Git Bash: `AUTH_DEV_BYPASS=1 PORT=2597 CLIENT_PORT=5197 pnpm dev`
  - PowerShell: `$env:AUTH_DEV_BYPASS=1; $env:PORT=2597; $env:CLIENT_PORT=5197; pnpm dev`
  - or write `PORT=`/`CLIENT_PORT=` into the worktree's `apps/server/.env.local` (server, Vite and bots all read it; real environment variables win).
  Each worktree has its own DB (`apps/server/data/game.db`); two stacks in one worktree need distinct `DB_FILE=`.
- Open `http://localhost:5197/?mute=1&auto=<name>` and confirm the client joined YOUR server: the server log must show `[join] <name>`, or `curl localhost:2597/health` shows `online` growing. Use a distinct display name per worktree; a foreign name in your log means another session's browser or bot hit your port, so do not trust `online` then.
- Bots and security check: `SERVER_URL=ws://localhost:2597 pnpm bots --count 10 --duration 60` (or `--url ws://localhost:2597`); `PORT=2597 pnpm --filter @dtl/bot-client security` (or pass `http://localhost:2597`). Test 13 (`?god`/`?at`) spins up two temporary servers on random free ports with a temp DB and tears them down.
- Stop your own servers when done. On Windows, killing the parent `pnpm dev` can leave child node processes holding the ports (and `tsx watch` parents respawn them): note the listening PIDs of your two ports right after start (`netstat -ano`), then at the end kill exactly those PIDs, including the watch parent (`taskkill //PID <pid> //T //F` in Git Bash), and re-check both ports are free. Never kill by image name (`node.exe`): that kills other worktrees' servers.

## Playing the idle game

- Open `http://localhost:5197/?mute=1&auto=<name>`; wait for loading, screenshot to confirm the scene.
- Quick path: home → start/advance an Ải (stage) battle → watch the replay → collect → upgrade/gear/Luyện Bảo tabs → reload and check progress persisted → open Luận Đạo (arena).
- **Dev GM** (QA only): server `IDLE_DEV_GM=1`, client `?gm=1`, then in the console `window.__idleGm('level', 30)`, `('gold', 5000)`, `('ore', 100, 'kt_thanh_mach')`, `('tower', 20)`, `('pvp', 1200)`. When off the server answers `gm_off`; every change is written to the ledger with kind `gm`.
- Keyboard in idle belongs to the UI (since 01/12): `Tab` moves focus, `Enter`/`Space` activate, `Esc` closes the open page; the engine only listens to keys in the Sandbox or while the Lab overlay is open.
- Memory/leak checks: sample `performance.memory.usedJSHeapSize` after forcing GC through CDP (`HeapProfiler.collectGarbage`); an idle battle must stay flat. Never keep debug references to game objects on `window` while measuring (they keep the objects alive and fake a leak).
- UI without a server: `?ui=idle` uses a fake API (no login); `pnpm shots idleui [--only home,forge,upgrade,stage,arena,shop,kit] [--fallback 1]` screenshots every idle page at 1280×720 and 390×844.
- Two tabs with different accounts to test PvP/gift/sect; read the browser console and server log; any red error must be explained or fixed before reporting done.
- Idle simulations without a browser: `pnpm idle:balance|progress|report` (skill `game-content`).

## Playing the Sandbox (Đài Thí Luyện)

- `http://localhost:5197/?mute=1&idle=mock&lab=<skillId>&dummies=3` (client-only test room since W2c/W3a, dev build; see docs/handbook/dien-vo-truong.md; the old `?game=sandbox` was removed with SandboxSim). GM commands: `/gm level|realm|xp|gold|give|plus|tp|god|heal|die|killall|hurt|spawn|dps|dummy|boss|phase|hp|cast|preset…` (full list in `docs/archive/sandbox-2026-12/dien-vo-can-bang.md` and `apps/server/src/game/gm `).
- Test URL parameters (only for test accounts; server validates in `apps/server/src/testflags.ts`; a real Google account asking for them is ignored and told `sys.test_denied`; production has no dev login so no shortcut exists): `?god` (invulnerable but still hit-reacts; `/gm god [on|off]`), `?realm=<code>` (`nk1`…`nk15`, `tc`, `tc1`…`tc3`, or a level 1…47), `?at=<place>`/`?at=x,z` (place table `packages/content/data/places.json`, server-only; unknown id → no teleport and the chat lists valid ids), `?debug=1` (opens the F3 panel in a build; every button is a `/gm` command), `?show=<asset id>` (asset viewer, `?show=char` = player model). Full table: `docs/handbook/commands.md`.
- `__game.info()` returns `{ backend, drawCalls, triangles, geometries, textures, frames, room, x, y, z, hp, players, monsters, lod, particles }`; draw calls and triangles are those of the last frame summed over all passes (`renderer.info.autoReset = false`, reset at the start of `frame()`); 0 while loading.

## Load test

- `pnpm bots --count 100 --duration 300` runs headless bots (`apps/bot-client`). Flags: `--crowd x,z[,r]`, `--fight x,z[,r]`, `--level N`, `--tp`, `--set a,b --genders m,f`. Type `quit` on stdin for a clean exit. Client performance in a crowd: `pnpm bench:crowd` (skill `perf-budget`).
- Bots share one IP and hit the `/matchmake` limit (40 burst, 20/min per IP): start the load server with `RATE_LIMIT_EXEMPT=loopback`. The `security` test is the opposite: run it against a server WITHOUT the exemption.
- While running, read `tick_ms` p95, memory and messages/second from the server log (threshold: tick p95 under 25 ms) and `/health` (`idle.pump` for the idle hub). Server tick gate: `pnpm perf:server`.
- Afterwards run `pnpm ledger:check`: no item/currency may appear without a ledger row. `pnpm bots --count 100` must print 0 `refId` lines.

## Reporting

- State what you checked by eye, what by numbers, and what you could not check (e.g. no Safari, no GPU on the machine).
- Attach screenshots when the change is visual (artifacts directory, never the git workspace).

## URL flags and logs

- Every client URL parameter is declared in `apps/client/src/base/flags.ts` (`FLAG_DOCS` lists flag, scope, meaning); test-only parameters: `docs/handbook/commands.md`. Removed flags (`?trees ?outfit ?p2e ?e4 ?swords ?ground ?beacons ?props ?preview=2d ?k6 ?fxtl ?monfx ?ngj`) do nothing; `?cine=0` stays for measuring tools.
- Server logs go through `apps/server/src/log.ts`: set `LOG_LEVEL=debug|info|warn|error|silent` (also in `apps/server/.env.local`) to filter.
