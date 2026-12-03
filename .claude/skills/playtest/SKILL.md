---
name: playtest
description: "Run Đạp Thiên Lộ locally (Colyseus server + Vite client) on a private port pair, play the idle game or the Sandbox in a browser, run headless bots for load tests, take screenshots and read logs. Use to confirm a change works for real, when the user says 'run it', or before reporting a feature done."
---

# Playtest and load test

Current state (2026-12): `pnpm dev` opens the **idle game** directly; it is the only game (the Sandbox server, `?game=sandbox`/`old`, `?vfxlab`, `?animlab`, the Lab overlay and the F3 GM panel were removed in W3/W4). For testing skills and bosses use the client-only lab below. Default style is Thủy Mặc; `?style=goc` is the unstyled original. Tables are created when the server starts (no migrate step needed). Test accounts are any display name.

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
- Auto-login: `http://localhost:5173/?mute=1&auto=<name>` (`&debug=1` only shows the in-page FPS/draw-call readout; the F3 GM panel was removed). `window.__game` exists in the console (`__game.info()`); the idle UI is React, so most checks are visual.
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
- Keyboard in idle belongs to the UI (since 01/12): `Tab` moves focus, `Enter`/`Space` activate, `Esc` closes the open page.
- Memory/leak checks: sample `performance.memory.usedJSHeapSize` after forcing GC through CDP (`HeapProfiler.collectGarbage`); an idle battle must stay flat. Never keep debug references to game objects on `window` while measuring (they keep the objects alive and fake a leak).
- UI without a server: `?ui=idle` uses a fake API (no login); `pnpm shots idleui [--only home,forge,upgrade,stage,arena,shop,kit] [--fallback 1]` screenshots every idle page at 1280×720 and 390×844.
- Two tabs with different accounts to test PvP/gift/sect; read the browser console and server log; any red error must be explained or fixed before reporting done.
- Idle simulations without a browser: `pnpm idle:balance|progress|report` (skill `game-content`).

## Horde mode (Biển Quái)

- Real run through the server (token, reward): `http://localhost:5197/?mute=1&auto=<name>&play=horde`. Local preview with the reference build (no reward, HUD shows "Chơi thử, chưa nhận thưởng"): `...&idle=mock&play=horde[&level=&stage=&tier=&path=]`. Diễn Võ: `...&dienvo=1&play=horde`, tab Chơi tay → **Mốc thử** (new / mid / high rows of `pnpm idle:balance --horde`).
- Console (dev): `__action.report()` (server token or preview, seconds, kills/total, minions alive/peak, lowest HP, winner, reward), `__action.autopilot(true)`.
- Scripted real-server check: `PORT=27xx CLIENT_PORT=51xx pnpm shots idlestage --mode action --server 1 --query "play=horde&style=thuymac" --secs 120 --out <dir>` starts its own dev server with a temp DB, plays a level-1 run on autopilot and writes `reports` / `runEnds` (with `previewLabel` and `reward`) to `perf-action.json`.
- The user playtest checklist (G2) is in `docs/handbook/horde.md`.

## Testing skills and bosses (client-only lab)

Dev build only, no Sandbox server needed (it replays a deterministic idle battle on the real idle stage, so VFX/clips/telegraphs/damage numbers use the game's own pipeline; nothing is sent to the server). Details: `docs/handbook/dien-vo-truong.md`.

- Cast a skill on dummies: `http://localhost:5197/?mute=1&idle=mock&lab=<skillId>&path=kiem_tu|tuyet_thuc&level=60&dummies=3`.
- Look at a boss (model, skills, telegraphs): `...&idle=mock&lab=boss&stage=<stageId>&tier=<tier>` (for example `lab=boss&stage=ai_nk_1&tier=10`).
- Console: `__idleLab.skills('kiem_tu')` lists skills; `__idleLab.run({ skill, path, level, dummies, boss, stage, tier, seed, secs })` switches the experiment in place.
- Screenshots: `pnpm shots idlestage --out <dir> --query "idle=mock&lab=..."` (add `--renderer webgl2` to check the fallback renderer; the console must stay clean and the frame must not go black).
- `__game.info()` returns `{ backend, drawCalls, triangles, geometries, textures, frames, ... }`; draw calls and triangles are those of the last frame summed over all passes (`renderer.info.autoReset = false`, reset at the start of `frame()`); 0 while loading.

## Load test

- `pnpm bots --count 100 --duration 300` runs headless idle bots (`apps/bot-client`; flags: `--prefix`, `--url`, `--verbose`, `--gm-idle` with `IDLE_DEV_GM=1`). Check the server log for 0 `refId` lines, then `pnpm ledger:check`. Use a private port pair and `RATE_LIMIT_EXEMPT=loopback` (100 bots share one IP).
- Bots share one IP and hit the `/matchmake` limit (40 burst, 20/min per IP): start the load server with `RATE_LIMIT_EXEMPT=loopback`. The `security` test is the opposite: run it against a server WITHOUT the exemption.
- While running, read `tick_ms` p95, memory and messages/second from the server log (threshold: tick p95 under 25 ms) and `/health` (`idle.pump` for the idle hub). Server tick gate: `pnpm perf:server`.
- Afterwards run `pnpm ledger:check`: no item/currency may appear without a ledger row. `pnpm bots --count 100` must print 0 `refId` lines.

## Reporting

- State what you checked by eye, what by numbers, and what you could not check (e.g. no Safari, no GPU on the machine).
- Attach screenshots when the change is visual (artifacts directory, never the git workspace).

## URL flags and logs

- Every client URL parameter is declared in `apps/client/src/base/flags.ts` (`FLAG_DOCS` lists flag, scope, meaning); test-only parameters: `docs/handbook/commands.md`. Removed flags (`?trees ?outfit ?p2e ?e4 ?swords ?ground ?beacons ?props ?preview=2d ?k6 ?fxtl ?monfx ?ngj ?kiemfx`) do nothing; `?cine=0` stays for measuring tools.
- Server logs go through `apps/server/src/log.ts`: set `LOG_LEVEL=debug|info|warn|error|silent` (also in `apps/server/.env.local`) to filter.
