---
name: perf-budget
description: "Measure and hold the performance budget for Đạp Thiên Lộ: draw calls, triangles, texture/heap memory, CPU/GPU frame time, first-load size, server tick time. Use after changing rendering, assets, VFX, the idle stage or heavy server logic, and before reporting a feature done."
---

# Performance budget

Current state (2026-12): the game is an idle auto-battler whose stage scene replays battles, plus the Sandbox "Đài Thí Luyện". The old open-world measuring scripts (`bench:client`, `bench:crowd`, `bench:switch`, `perf:iso`, `terrainflow`) measured the removed Vân Lam map and were retired in X3/X-15 (history in git); **Sandbox and idle are measured with `pnpm shots roomperf|dienvo|sbxdirect|idlestage`** (below). The latest recorded numbers are in `docs/perf-report.md` and `docs/logs/` (e.g. `2026-11-30-sandbox-m0b-baseline-vram.md`); dated numbers there are history, not targets.

## Thresholds

| Metric | Desktop | Mobile (later) |
| --- | --- | --- |
| Draw calls | under 300 | under 150 |
| Triangles per frame | 1–2 million | 300–500 thousand |
| Texture memory | 512 MB | 256 MB |
| JS heap | under 500 MB | under 300 MB |
| First load before entering the game | under 30 MB | under 20 MB |
| CPU per frame | under 8 ms | under 16 ms |
| Server tick (p95) | under 25 ms with 100 bots | |

Target machine: a 2022 integrated-GPU laptop (Intel Iris Xe / Radeon 680M) holds 60 fps at the Medium preset.

### Ultra preset budget

Ultra is for discrete GPU + strong CPU only (WebGPU, `deviceMemory` ≥ 8 GB, ≥ 8 threads); it is **not** part of the general thresholds (the default stays Medium). Its own budget: triangles ≤ 2.5 million, textures ≤ 400 MB (including the background hi-res tier `game/hires/`, capped at 180 MB), CPU p95 per frame ≤ 12 ms (also the auto-downgrade threshold).

Auto-downgrade (`base/quality.ts` `AutoQuality`, wired in `game/engine/frameLoop.ts`) is on by default and lowers ONE step (Ultra → High → Medium → Low) on sustained slowness: Ultra CPU p95 > 12 ms or fps < 40 for 10 s (cooldown 15 s); High/Medium CPU p95 > 14 ms or fps < 45 for 20 s (cooldown 30 s). A toast announces it and `dtl.quality` stores it; frames more than 1 s apart (hidden tab, loading) restart the window; `dtl.qualityLock=1` (the "Lock graphics level" toggle in Settings) disables it. Measuring tools always set the lock (`initScript`, `tools/perf/src/lib/game.ts`) so the preset is exact.

## How to measure

Coordination: measuring turns are exclusive on a shared machine (take the perf lock from the shared worker rules before ms-level measuring; draw-call/triangle counts are deterministic and need no lock). Use a private port pair and `?mute=1` / `--mute-audio` (skill `playtest`); never use or kill a busy port.

- **F3 panel in game** (ui/lab/v2/LabV2.tsx (đã gỡ W4)): add `?debug=1` (dev builds do not need it) and press F3: FPS and backend, CPU time of `Game.frame()` (avg and max over ~100 ms; amber from 80%, red above 8 ms), draw calls and triangles of the last frame over all passes (vs 300 / 2 million), geometry/texture counts from `renderer.info.memory`, entity counts, LOD, live VFX meshes and particles, ping. `?debug=1` also shows a compact corner line (`ms · draw · tri`).
- **Sandbox/room budget**: `pnpm shots roomperf --out <dir> [--query style=thuymac] [--seconds 3] [--bots 8] [--only id1,id2] [--quality high]` measures every scene in `packages/content/data/lab/scenes.json` (scenes with `act` are measured WHILE fighting) and a crowded scene (client + N bots sharing the room, a monster pack, you fighting): draw calls, triangles, CPU `Game.frame()` avg/p95, GPU (timestamp query, `?gputime=1`), texture memory estimate (size/format/mips, includes render targets), JS heap, against the budget (<300 draws, ≤ 2 M triangles, ≤ 512 MB textures, CPU < 8 ms). Runs on Vite dev, so CPU is higher than a build; relative A/B on the same machine only. `pnpm shots sbxdirect|dienvo` give the direct-entry and VFX views (`dienvo --fx <id|prefix*> --fxperf 1 --repeat 3` = per-skill frame/draw cost, `--perf`, `--crowd 50`).
- **Idle stage**: `pnpm shots idlestage --out <dir> [--boss 1] [--secs 40] [--speed 1|2|4] [--perf 1] [--view 720p|1080p|390]` captures milestone frames of a battle replay and draw calls/triangles; ms numbers come from `roomperf`. Idle UI screens: `pnpm shots idleui` (layout/overflow at 1280×720 and 390×844).
- **Load time/order**: `pnpm bench:load` (`tools/perf/src/load.ts`): builds the real client into a temp dir, serves it with gzip like a CDN (defaults 2655/5155), Chrome headless `--mute-audio` at 20 Mbps / 5 up / 20 ms with a cold cache. Scenarios `login` (HTML title FCP, JS arrival, form, background scene) and `game` (`?auto=`: first game frame, entry = title fades out, per-GLB arrival order; then long frames > 50 ms: "load hitch" is hidden by the loading screen, "post-entry hitch" the player sees). Goal: first game frame < 2 s after JS arrives (exit 1 otherwise). Saves `bench/results/load-<date>.json`. Flags: `--runs 2`, `--scenarios login,game`, `--renderer webgpu|webgl2`, `--mbps 20`, `--latency 20`, `--no-build`, `--headed`. Results swing ±0.4 s between runs: compare A/B with several interleaved runs.
- **Download size**: `pnpm size` (`tools/perf/src/size.ts`; builds if `apps/client/dist` is missing, `--build` to force) sums what must load before standing in the game: HTML, JS/CSS in `index.html` (gzip 9), fonts, `public/assets/manifest.json` + every asset passed to `assets.acquire('<id>')` as a literal in `apps/client/src`, UI icon sheet, `public/audio/manifest.json` + non-`lazy` SFX sprites. Reports the after-entry part separately. Saves `bench/results/size-<date>.json`, exits 1 above 30 MB (`--budget-mb`). If you add an asset loaded another way than `assets.acquire` with a literal id, update `size.ts`.
- **Browsers**: `pnpm compat` (`tools/perf/src/compat.ts`; defaults 2645/5145): per browser (`--browsers chrome,msedge,firefox,webkit`) probes WebGPU/WebGL2/compression/`canPlayType`, decodes every audio file with `OfflineAudioContext`, enters the game at 3 presets (+ forced WebGL2 on Chromium), compares same-angle screenshots against Chrome WebGPU, loads every GLB through `AssetCache`, parses a sample KTX2, tests input. Limits of Playwright WebKit (no Web Audio/WebGPU): `docs/compat.md`.
- **Server**: `pnpm perf:server [--count 100] [--warm 60] [--seconds 60] [--tick-ms 8]` runs its own game server on 2725/5225 (temp DB, `MAX_CLIENTS=128`) and reports tick p95 under N bots; `pnpm bench:aoi` measures server→client bandwidth; idle hub pump time is in `/health` → `idle.pump`. `TICK_PROF=1` enables the tick profiler (apps/server/src/game/tickprof.ts (đã gỡ W3a), p50/p95/max per system in `/health`), `CPU_PROF=<file.cpuprofile>` writes a CPU profile. Then `pnpm ledger:check` after bot runs.
- Do not use `DynamicDrawUsage`/`StreamDrawUsage`/`dynamicBufferAttribute`: three r178 re-uploads the whole array each draw, ignoring `version` and update ranges (`src/no-dynamic-usage.test.ts` blocks it). Update with `needsUpdate = true` + `addUpdateRange`.

### Counting notes (still valid)

- `engine.ts` sets `renderer.info.autoReset = false` and calls `renderer.info.reset()` at the start of `frame()`, so overlay numbers cover the **whole frame** (scene pass + every post pass). When measuring yourself, read `renderer.info` right after `frame()`; never reset in between.
- Hand-pumping frames (animation loop off) must call `renderer._nodes.nodeFrame.update()` before each `__game.frame()`, as three's loop does. Otherwise `frameId` stalls, the scene `PassNode` (updated per FRAME) does not redraw: stale image and only the 2 draw calls of the post quad.
- Tools wrap `__game.frame`/`__game.onFx` and `backend.createTexture/destroyTexture` (three r178 has no texture bytes in `renderer.info`): keep those two methods on `Game` (`apps/client/src/game/engine.ts`; the rest is in `game/engine/*.ts`). Texture MB is an estimate from size/format/mips including post render targets, excluding the canvas.
- Anti-aliasing and render-target memory: Low none, Medium FXAA, High pixelRatio 2 + FXAA (no MSAA: 4× MSAA multiplies four HalfFloat colour targets + bloom + depth, 89 B/px); WebGPU supports only 1 or 4 samples. Internal pixel budget (`QUALITY.maxPixels` in `engine.ts`): Low 2 M, Medium 4 M, High 8 M; above it pixelRatio drops. B/px: Low 24, Medium/High 33. At 1600×900: Low 35 MB, Medium 107 MB, High 190 MB.
- Draw calls swing about ±15 between runs when content streams in; do not blame the last change for noise: compare draw-call and triangle counts, which are deterministic, and A/B CPU with ≥ 5 interleaved runs (shared machines swing ±2 ms).
- First-frame facts from the M6-1 load work: on WebGL2 `compileAsync` precompilation helps; on WebGPU TSL node building is still synchronous and Chrome compiles pipelines in the GPU process, so it only delays the first frame. About 150–300 ms of post-quad node building (grading, bloom, FXAA) remains and sits under the loading screen.

## Check assets before measuring

Draw calls mostly come from material count: merge duplicate slots, use atlases/trim sheets, instance instead of copying geometry (details: `.claude/skills/blender-pipeline/references/qa-checklist.md` section 3 and `lod-collision.md`). Glowing parts get their own material per object.

## When over budget

Try in order, re-measure after each step:

1. Merge draw calls: instancing, `BatchedMesh`, shared atlas materials (VFX: `FxBatcher`, see `tsl-shaders-vfx`).
2. Stronger LOD, smaller load radius, more fog/ink haze.
3. Lower texture resolution or switch to KTX2 if not yet.
4. Fewer VFX particles, drop some post-processing on the low preset (check `?fxq=low`).
5. Profile CPU with Chrome DevTools Performance for hot functions; avoid allocation in the tick.

Never lower the budget thresholds to pass. If it genuinely cannot pass, tell the user with the numbers and the options.

## Reporting

When reporting finished work that affects performance, give before/after numbers (FPS p95, draw calls, triangles) in the message. For style/rendering changes, give them on the default (Thủy Mặc) and on `?style=dahoa`, on both WebGPU and WebGL2.

## Painted pipeline note

The painted layers (`?style=painted`, component of Thủy Mặc/Dạ Họa) hold the same budget (under 300 draws, under 2 M triangles, CPU under 8 ms): far scenery painted once must cost nothing per frame. Compare quality with numbers in the isolated lab scene (`tools/painted-compare`: SSIM, ΔE). See `docs/handbook/painted.md`.
