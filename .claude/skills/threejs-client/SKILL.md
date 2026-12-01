---
name: threejs-client
description: "Client conventions for Đạp Thiên Lộ (Three.js, WebGPU/WebGL2, React UI): layering of apps/client/src, idle stage + HUD, client-only test lab, asset loading, memory, camera, input, UI kit, URL flags. Use when writing or editing code in apps/client that touches rendering, the 3D scene, characters, camera, the game loop or the UI."
---

# Three.js client

Current state (2026-12): the client is the idle game (`pnpm dev`, `?game=` was removed): React screens in `ui/idle/` (home, Ải stage, upgrade, forge/Luyện Bảo, Thí Luyện, arena Luận Đạo, shop, settings) plus a battle "stage" scene (`game/idle/`: `stage.ts`, `replay.ts`, `director.ts`, `cutin.ts`, `mechFx.ts`; docs `docs/handbook/idle-ui.md`, `idle-replay.md`) that only **replays the battle log the server produced**. The stage is driven by `game/engine.ts` (`Game`) on a thin server room; the Sandbox practice room, its hand-control HUD (WASD/Tab-target, bag, character panel, F3 Lab) and `?vfxlab` were removed in W3/W4 (01/12). Test skills/bosses with the client-only lab (`?idle=mock&lab=…`). The open-world map, tile streaming of big terrains, NPCs, chapter cutscenes and the map/minimap UI were removed (X1–X5).

## Layering (`apps/client/src/`)

- `base/`: lowest layer: `flags.ts` (every typed URL flag), `levelCtx.ts` (current level), `quality.ts`, `groundTextures.ts`, `testLevel.ts`. `render/` (TSL, materials, VFX, `render/style/thuymac/`) **never imports `game/` or `ui/`** (ESLint enforces). `base/` neither.
- `game/{core,world,entities,combat,fx,audio,camera,net,debug,idle,character}/` by domain; `game/engine.ts` (class `Game`: state and API) + `game/engine/*.ts` (each function takes `eng: Game`: `fxMsgs`, `frameLoop`, `levelLoad`, `input`, `hudSync`, `cine`, `room`, `lab`, `thuyMacMood`...). Add new code in the right domain, not to `engine.ts`; no file over 1200 lines; madge 0 cycles. `Game.frame()`/`Game.onFx()` stay thin methods because measuring tools (`shots idlestage`, `bench:load`, `compat`) wrap `__game.frame`/`__game.onFx`.
- `ui/` React (idle screens in `ui/idle/`, UI kit in `ui/u2/`), `input/` (bindings, keyboard, touch), `viewer/` (asset viewer).
- WebGPU: never replace `geometry.index` with a new buffer after it was drawn: overwrite the old buffer's contents and use `setDrawRange`.

## Renderer

- Use `WebGPURenderer` from `three/webgpu`; it falls back to WebGL2 by itself. Never create a separate `WebGLRenderer`.
- `await renderer.init()` before the first frame. During the loading screen call `renderer.compileAsync(scene, camera)` to precompile shaders (see "Loading order").
- `renderer.setPixelRatio(Math.min(devicePixelRatio, preset.maxPixelRatio))`: Low = 1, Medium = 1.5, High = 2.
- Pin the `three` version in package.json; upgrade deliberately (WebGPU/TSL APIs still change between releases; the project is on r178).
- Default look is Thủy Mặc (`?style=thuymac`); `?style=goc` for comparison (no night scene, no `?mood=`/`?night=`, removed 01/12). New render code branches on `FLAGS.thuymac`/`FLAGS.painted`/`FLAGS.da`, never by comparing `style` strings. Shaders and VFX: skill `tsl-shaders-vfx`.

## Game loop

- A single `renderer.setAnimationLoop(tick)`. Order inside the tick: input → send network commands → apply server snapshot + interpolation → predict own movement → systems → camera → render.
- Entities are plain objects in `game/entities/entities.ts` (`PlayerVis`/`MonVis` in `entityVis.ts`); state comes from the server and `Object3D` is only the display layer. No ECS. No game logic in `Object3D.userData` or React components.
- Idle stage: the replay is driven by the battle log (`game/idle/replay.ts`); it must never decide outcomes. Tearing down a stage disposes every mesh/texture it created.

## Assets and loading

- Load GLBs through `assets` (`AssetCache` in `game/core/assets.ts`: GLTFLoader + MeshoptDecoder + KTX2Loader with a local transcoder, driven by `public/assets/manifest.json`, distance-prioritised queue, reference counting). Files are hashed, so the browser/CDN caches them forever; binaries live on R2 (`VITE_ASSET_BASE`). Parsing runs on the main thread (only the KTX2 transcoder is in a worker).
- Loading order "first frame first" (`game/core/preload.ts`): HTML with title + background; JS builds procedural scenery without waiting for files; `prefetchWorldAssets()` (called in `Game.connect`) prefetches GLB bytes by priority. A GLB needed at entry goes into `prefetchWorldAssets` on the same priority scale. Music/ambience load only after the first user gesture (AudioContext). Never block entry on a GLB: use a box model until it arrives.
- Precompile: `Game.start` calls `vfx.update(0)` then `PostPipeline.compileScene()` (`renderer.compileAsync` with the real render target + MRT of the scene pass, frustum culling temporarily off) before the first draw. Always compile the whole scene (compiling a sub-tree that is not in the scene yields different shaders: the cache key includes the scene). While compiling (`Game.compiling > 0`) `frame()` skips: three r178 draws with a half-built WebGPU pipeline is an error. Measure with `pnpm bench:load` (skill `perf-budget`).
- Crowds of monsters/NPCs use budgeted `SkinnedMesh`: `applyLodBudget` in `entities.ts` gives at most `LOD0_MAX` nearest bodies in view LOD0 (and shadows), the rest LOD1+, out of view skips the mixer. Vertex Animation Textures are an option only if `pnpm shots idlestage --perf 1` reports an overrun.
- Hand-painted/Thủy Mặc environment assets obey `docs/handbook/hand-painted-standard.md` (`pnpm sbx:check`).

## Freeing memory

- When removing an entity, scene or stage: `geometry.dispose()`, `material.dispose()`, `texture.dispose()` for everything not shared. Shared resources go through the ref-counted `AssetCache`.
- No new `Vector3`/`Matrix4` inside the tick; use module-level temporaries.

## Camera and input

- Locked diagonal ("Thiên Nhãn") camera is the stage camera: `game/camera/iso.ts` + `isoRig.ts`, fixed direction (`ISO_YAW`), fixed distance, no rotation, no zoom, occluders fade via `withSightFade`/`archWrap` (`game/world/occlusion.ts`): new props/walls must enable `sight`. The old orbit/FPS-style camera is gone; cutscenes (`cine`, `game/camera/cutscene.ts`) set their own camera and are skippable. The idle stage has its own director camera (`game/idle/director.ts`, `stageLayout.ts`).
- Keys: in idle the UI owns the keyboard (`Tab`/`Enter`/`Space`/`Esc`); the hand-control key bindings (WASD, Tab-target, skill bar) were removed in W4.

## UI

- UI is React over the canvas, reads state through stores (zustand), strings through i18n. Do not re-render React every frame; update only on state change.
- **UI Kit 2.0 "Mặc Kim Giản"** (`apps/client/src/ui/u2/`, preview `?mute=1&ui=kit`) is the only frame for new panels/HUD: import from `ui/u2` (Panel, Tabs, Button, Badge, Bar, Slot/IconFrame, Tooltip, Dialog, SkillButton, SysGlyph...). Colours/spacing/fonts are **only** `--u-*` variables in `apps/client/src/ui/u2/tokens.css`; **no** hex/rgb in new TSX or CSS (ESLint `UI_STYLE_RULES`, `ui/u2/tokens.test.ts` and Stylelint block it; only the 3 canvas-2D files in `CANVAS_UI_STYLE` are exempt, add no more). Shapes: chamfered corners `--u-cut-*` via `clip-path`, no `border-radius` except circles. HUD = dark lacquer, windows = ivory paper; item/skill icons via `ContentIcon`/`UiIcon` (atlas, frameless: frame and quality border come from `IconFrame`/`Slot`), system icons are `SysGlyph` (`ui/u2/sysGlyphs.ts`, generated by `tools/icons/sheets/sysicons.py`).
- Idle UI uses the Thủy Mặc kit "tm" and the 5-tab navigation (`docs/handbook/idle-ui.md`); screens must work at 1280×720 and 390×844 without horizontal overflow (`pnpm shots idleui`).
- New panel: use `PanelWindow`/`Panel` (U2 shell), size by design zone (`ui/u2/hud/layout.ts`, divided by `--ui-scale` because `zoom` multiplies vw/vh), do not overlap the skill cluster/hub area. Full-screen views have their own store and block game keys while open (`game/engine/input.ts`).
- Title/loading screens use layered ink-wash art (`ui/u2/boot/`), lazy-loaded through `art.json`; always honour Reduce motion (`data-reduce-motion`).
- UI check: `pnpm shots idleui [--only home,forge,upgrade,stage,arena,shop,kit] --out <dir>` (1280×720 and 390×844 per idle page); compare two runs with `node tools/ui/compare.mjs <before> <after> <out> [--min 0.2]`. (The old `shots ui` HUD/panel scenario was removed in W4e.)
- Names and health bars over characters are drawn in WebGL (sprite/SDF text), not DOM.

## URL flags and lint

- URL parameters are read only through `base/flags.ts` (`FLAGS`, `FLAG_DOCS`); never `new URLSearchParams(location.search)` elsewhere. New flag: add to `Flags`, `readFlags`, `FLAG_DOCS` (scope `user|diag|test|viewer`). Flags that change defaults must keep the fallback (`?room=v1`, `?tmActor=1`, `?fxsh=0`, `?chr=v3`, `?style=goc`).
- `pnpm lint` (ESLint): no cross-package relative imports, `render/`/`base/` do not import `game/`/`ui/`, the client does not import `@dtl/content/loot` (`no-server-data.test.ts` guards `monsters.json`). TypeScript has `noUnusedLocals`, `noUnusedParameters`, `noImplicitOverride` (intentionally unused parameters are named `_x`).

## Before you finish

- Run skill `perf-budget` if the change affects rendering (`pnpm shots idlestage --perf 1` is the reference measurement).
- Open the game with skill `playtest` and look at it yourself (always `?mute=1`); do not rely on typecheck alone.
- Painted pipeline notes (`?style=painted` is a component of Thủy Mặc/Dạ Họa): `docs/handbook/painted.md`; near-ring-only detailed grass, far scenery painted once, comparisons via `?paintedlab=1` and `tools/painted-compare` (SSIM, ΔE).
