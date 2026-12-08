---
name: tsl-shaders-vfx
description: "Project conventions for shaders and VFX in TSL (Three Shading Language): Thủy Mặc ink-wash style, skill FX timelines (JSON), shader-first FX (fxsh), GPU particles, telegraphs, bloom/HDR budget, checks. Use when creating or editing materials, post-processing, particle systems or any skill/monster/boss/idle-stage effect. Also the single home of the conventions that override the third-party threejs-* skills."
---

# Shaders and VFX with TSL

Read in order: principles → style → VFX architecture → adding an effect → spec template → budget → traps → checks.

Current state (2026-12): the game is an idle auto-battler (battle replays on the idle stage, `apps/client/src/game/` + `ui/idle`) plus the client-only test lab (`?idle=mock&lab=…`). Default style is **Thủy Mặc** (ink-wash, `?style=thuymac`); characters, monsters and bosses render their original materials with no ink treatment (no ink hulls, banding or dissolve; removed 2026-12-01, see `docs/handbook/nhan-vat.md`); the **shader-first FX path (`fxsh`) is on by default** (`?fxsh=0` falls back to sprites). VFX only draws what the server/battle log already decided.

Companion skills (third-party, English, MIT, copied 2026-11-28): `threejs-aaa-vfx-builder` (5-beat timing, SDF rings/flashes/sigils, fbm smoke + erosion, ribbons, optical post; `.claude/skills/threejs-aaa-vfx-builder/assets/vfx-kit/*.ts` is GLSL, reference only), `threejs-aaa-graphics-builder` (materials, 10-category scorecard), `threejs-debug-profiler` (NaN/black bloom, measuring). This file owns the project conventions; those skills only add technique.

## Conventions for the third-party threejs-* skills

Wherever they conflict with the original text, these win:

- Renderer is `WebGPURenderer` (falls back to WebGL2); shaders are **TSL** (`three/tsl`) with `NodeMaterial`. Never raw `ShaderMaterial`/GLSL/WGSL. GLSL in `.claude/skills/threejs-aaa-vfx-builder/assets/vfx-kit/` is reference: port the technique into `apps/client/src/render/vfx/`, do not import it. Shaders must not read `positionLocal` (merged instanced meshes).
- Budget: the project's desktop budget (under 300 draw calls, CPU under 8 ms/frame, see `perf-budget`) replaces the original's "VFX budget" numbers. Post stack is `render/post.ts` (selective bloom, VFX mask); do not add EffectComposer/UnrealBloomPass.
- **HPL2:** red/orange is ONLY for enemy attack telegraphs; monster FX bodies and player skills use element/branch colours (`render/vfx/palette.ts`); Thủy Mặc ink seals use no red.
- Strings through i18n; the server (battle simulation) decides everything, VFX is display only; playtest always `?mute=1`.
- No external generator/API/credential tools (`threejs-3d-generator`, `threejs-audio-generator`, `threejs-image-generator`, `probe_asset_credentials.sh`). `threejs-qa-release`, `threejs-gameplay-systems`, `threejs-game-director` → use `playtest`, `perf-budget`, `threejs-client`.
- VFX check (manual; the automatic per-skill gate of the removed `dienvo` scenario — readability, body occlusion, pop, `--fx/--gate/--repeat/--fxperf` — does NOT exist any more): open the client-only lab `/?mute=1&idle=mock&lab=<skillId>&dummies=3` (see `docs/handbook/dien-vo-truong.md`), look at it at 720p and 1080p, and capture with `pnpm shots idlestage --out <dir> --query "idle=mock&lab=<skillId>&dummies=3" --perf 1` (flags that exist: `--query`, `--perf`, `--secs`, `--view`, `--gender`, `--floor`). Judge readability/occlusion by eye until an automatic gate is rebuilt for idle.
- Measuring glare/draw/pool and tuning FX numbers (instead of the old #C79/#C80 `loidinh.mjs` harness): use the Diễn Võ Trường practice room (its own dev-only page `/dienvo?mute=1`, skill module, `__dienvo.run.skill()`, knobs `vfx.kiem`, FX event editor, `pnpm shots dienvo --suite`), see `docs/handbook/dien-vo-truong.md` section "Polish dùng phòng tập".

## Principles

- Write TSL (`three/tsl`) with `NodeMaterial`: one source runs on WebGPU and WebGL2. No raw GLSL/WGSL.
- Shared materials live in `apps/client/src/render/materials/`. Never create a material per mesh or per cast.
- Tunable parameters are `uniform()`.
- Shader noise: `vnoise`/`hash21` in `render/vfx/common.ts`. A vec2 has only x and y: reading `.z` breaks WGSL and TypeScript will not catch it.

## Style

Two layers, do not mix.

1. **World** (ground, characters, fog, grading): default **Thủy Mặc Kim Tuyến** (`render/style/thuymac/`, SSOT `docs/archive/sandbox-2026-12/sandbox-v2.md` and `docs/handbook/da-canh.md`): ink-wash background, 3-band toon + dry-brush ink outline on characters (`toonBands`, `createInkHullMaterial` + `game/character/inkHull.ts`), enemies as ink-smoke beasts. `?style=dahoa` (painted night, shared pipeline) and `?style=goc` (original semi-realistic misty dawn, `docs/art-bible.md` v3) remain for comparison; a render change must be checked on the default and on `?style=dahoa`. Fog is `scene.fogNode` in `render/atmosphere.ts`; grading in `render/grading.ts`, `render/post.ts`.
2. **Skill VFX** (approved at V1, now brush/ink flavoured): hand-drawn "2D in 3D" stylised, **high contrast**.
   - Three colour tiers: dark core, body, bright rim; underneath a dark shadow layer so it reads on light backgrounds.
   - Torn edges (`jaggedCut`), crystal spikes, two-tone crescents, seal strokes generated from hashes (never legible characters, art bible 8.11).
   - The effect grows along the swing path and dissolves with a bright edge (`dissolve`). Short aftermath.
   - Branch colours in `render/vfx/palette.ts`: Kiếm tu jade-blue + white with a gold accent; Hộ pháp amber/gold; Đan sư jade green; lightning violet-white (`loi`).
   - Monsters have their own "danger" palette (`mon_<element>`, `mon_boss_<element>`: vermilion/crimson accents, gold rim for bosses), separate from the player palette: colour tells the player whose attack it is.
   - Ink blots (`render/vfx/ink.ts`, brush strokes `brush.ts`) and fog are the ink-wash vocabulary.

## VFX architecture

**Pool and materials** (`render/materials/vfx.ts`)
- `FxPool` hands out meshes per `FxKind`: `glow` (additive, bloom), `flat` (additive, no bloom, telegraph areas), `solid`, `shade`, `slash`, `ink`, `sigil`, `bolt`, `vortex`, `trail`, `beam`, `dome`, `inkpool`, `toon`, `crystal`, `burst`, `decal`, `card`.
- One `MeshBasicNodeMaterial` per kind for the whole game. Colour, opacity and progress are per-mesh uniforms; extra parameters go through `fxA`/`fxB` (vec4, reset to 0 by the pool).
- Emit with `vfx.fx(geo, colour, opacity, kind)` and return the handle with `vfx.drop(m)` (`game/fx/vfx.ts`). Never `new MeshBasicMaterial`.
- HDR peak clamped at `FX_MAX_HDR` = 2.4. Materials use `forceSinglePass`.
- Draw-call batching (`render/materials/fxBatch.ts`, `FxBatcher`): meshes with the same shape + layer become one `InstancedMesh`. `FxMesh` is only a handle; shaders do not read `positionLocal` (three reassigns it per instance), use `uv()`. `sigil`/`sigilTop` (formations, telegraphs) batch since B4. A new kind that should batch goes into `BATCH_KINDS` and `warmBatches`.

**Stylised shaders** (`render/vfx/stylized.ts`): `ramp3` (three tiers), `jaggedCut`, `dissolve`, `flowNoise`, `fresnelRim`; builders `toonNodes`, `crystalNodes`, `burstNodes`, `decalNodes` (cracks, seal rings, scorch, smoke), `cardNodes`. Base shapes in `render/vfx/fxShapes.ts` (`crescentGeometry`, `crystalGeometry`, `rippleGeometry`, `helixGeometry`, `dragonGeometry`, `shapeGeometry`, `shapeKind`).

**Per-skill timeline**
- One `packages/content/data/fx/<skill id>.json` per skill. Types and validation: `packages/shared/src/fxtimeline.ts` (`FxTimeline`, `validateFxTimeline`, `fxDrawCount`, `fxParticleCount`).
- Events: `mesh`, `particles`, `decal`, `trail`, `hitstop`, `shake`, `flash`, `sound`, `bolt`, `camera`. Anchors `self|target|ahead|ground|area|origin`.
- `t` is seconds relative to `hitAt` (negative = before); `from: "start"` counts from the button press. Changing a skill's timing in `skills.json` moves the effect with it.
- Extensions: `combo` (per strike), `variants` (A/B variants), `hit` (per hit milestone), `trigger: "fx"` + `fxKind`/`method`/`when` (skills without a motion: dash, breakthrough), `replaces` (drops an old `S.FX` shape).
- Runner: `FxRunner` in `game/fx/fxTimeline.ts` (`start`, `startFx`, `startAt` for monsters/scenes without a skill), called from `game/fx/skillFx.ts` via `Game.onSkillEvent`. Monsters: `game/fx/monFx.ts` + `fx/mon_*.json`. High-tier skills/methods: `game/fx/methodFx.ts`.
- Quality: `game/fx/fxSettings.ts` (`fxQuality`, `particleScale`, hit-stop). Each event has `tier` 0/1/2 (from Low/Medium/High); other players' skills drop one tier (`fxTierFor`).
- Three K-6 phases (gather → burst at `hitAt` → fade): `render/vfx/phases.ts` (`phaseAt`, `HDR_*`, `CAPS_*`, `hazardStyle`). Bone-bound blade trails: `render/vfx/bladeTrail.ts`. Monster bolts: `render/vfx/projectile.ts` (`BoltFx`). Avatar cards: `render/vfx/cards.ts`.
- Most JSON files are **generated**: `python tools/vfx/gen-fx-kiem.py` (recipes `tools/vfx/recipes_b|c|d|e.py`), monsters `python tools/vfx/gen-fx-mon.py`. Edit the recipe and regenerate; hand edits are for tiny tweaks (the next generation overwrites them).

**Shader-first FX (`fxsh`, default on since 2026-12-01)**: since R-10 the main timeline `<id>` of a converted skill uses shapes generated in TSL (the old `<id>__sh` was renamed; `fxsh` flag removed) (SDF + fbm) instead of sprite flipbooks (`render/vfx/shaderFx.ts`, the single-quad lab `shaderFxLab.ts` was removed 2026-12-01). Skills listed in `tools/vfx-forge/fxsh-keep-sprite.json` always use sprites. Procedural sprites (`render/vfx/procSprites.ts`) must pass the same quality gate as Codex-forged sprites (`docs/handbook/vfx-forge.md`).

**Standalone systems**
- GPU particles `render/vfx/particles.ts` (`PARTICLES`): two layers `glow`/`dust` = 2 draw calls. Trajectories are computed in the vertex shader; `PARTICLE_BUDGET` 5,000/12,000/20,000 (Low/Medium/High).
- Sword rain `swordRain.ts`, lightning `lightning.ts` (shape from the server seed `sd`, every client sees the same bolt; full-screen flash through `vfx.onFlash` → `PostPipeline.flash`), character trail `trail.ts`, loot `loot.ts`, ink `ink.ts`, formations/telegraphs `sigil.ts` + `game/fx/telegraph.ts`, sword-qi slash `slash.ts`.
- Warm-up for merged groups: `warmKinds`/`warmBatches` in `game/fx/vfx.ts` precompile so nothing hitches mid-fight. `?vfxwarm=0` disables (measurement comparison only).
- Crowd shedding: `game/fx/fxBudget.ts` (`skipOthersFx`: when live meshes ≥ `OTHERS_FX_LIVE_MAX` or beyond `OTHERS_FX_DIST`, others' decoration is skipped; your own, attacks aimed at you, monster/boss skills and telegraphs are always kept).
- URL flags for before/after: `?batch=0` (no batching), `?fxq=low|medium|high`, `?vfxwarm=0`, `?fxq=0` (drop AAA layer).

## Adding an effect for a new skill

1. The skill must exist in `skills.json`/`methods.json` with `hitAt`, `windup`, `recovery`. The character move is a Tripo clip (no dedicated clip yet: add a line to `SKILL_CLIP_BORROW` in `apps/client/src/game/character/skillClips.ts`, otherwise it plays `atk_1` (`SKILL_CLIP_DEFAULT`); every character has the same clip set; clip names follow `<group>_<name>`, see `docs/handbook/nhan-vat.md` section "Tên clip").
2. Write a one-paragraph spec using the template below. Do it before writing JSON.
3. Create `packages/content/data/fx/<skill id>.json`. For a skill family, add a recipe in `tools/vfx/recipes_*.py` then run `python tools/vfx/gen-fx-kiem.py`.
4. Build in order: telegraph (if any) → gather → burst at `t: 0` → aftermath. Give decorative parts a `tier` (1–2) so the Low preset keeps only the readable part.
5. Pick the right branch `palette`. A missing shape goes into `fxShapes.ts` and `shapeKind`; do not create a material.
6. Dash/breakthrough/scene effects: `trigger: "fx"`, `fxKind` matching `S.FX`, `replaces` to drop the old shape.
7. `pnpm content:check` (≤ 12 draws, ≤ 1,500 particles per skill, ≤ 400 per event; hit-stop 40–80 ms; shake ≤ 0.6; flash ≤ 0.3; decal `dur` ≤ 8 s; ≤ 4 lightning bolts). Burst < 120 ms is a self-check convention, not in the check.
8. Record and review: see Checks.
9. Update the wave note under `docs/archive/` or the matching `docs/handbook/vfx-*.md` (short: look identity, numbers, limits).

Display only: who is hit, damage and cooldowns stay with the server.

## "Họa Pháp Lô 2" standard (2026-11-24, mandatory for new and redone VFX)

Details and the automatic check list: `docs/handbook/vfx-forge.md` (section "Chuẩn Họa Pháp Lô 2"). Summary when building a skill: Codex concept first; every skill its own silhouette (no star bursts, no rune circle under the feet, no plain crescent as the main shape); ≥ 1 material layer (Codex flipbook, smoke/particles, cracks, distortion); dark core/ink + bright rim so it reads on a bright background (not just additive glow); three beats telegraph → hit (+30 ms accent) → aftershock; colour per cultivation path, no red/orange; coverage ≤ 0.2 (ultimate ≤ 0.35). Enable the check in the skill card with `"standard": 2` (+ `silhouette`, `materials`). Thủy Mặc pilot (approved 2026-11-30): brush/ink VFX, ink seals without red.

## Per-effect spec template

Keep it short, include every line. Do not write a shader while a line is missing.

- **Owner and trigger**: who casts (you, others, monster, boss, system) and which message/event triggers it (`onSkillEvent`, `S.FX`, `S.HAZARD`, `S.BOLT`, idle battle-log event).
- **Duration**: each phase and total. Every effect has a clear end.
- **Gameplay meaning**: what the player must read (dodge, was hit, skill succeeded, interrupted).
- **Separate phases**: telegraph, hit, success, failure, lingering. A different shape per phase. The telegraph lives exactly until detonation.
- **Shape at camera distance**: readable at 12–16 m (default camera) and 24 m. It does not cover enemy bodies, telegraphs or your character.
- **Colour hierarchy**: core / body / rim / shadow, branch colour, the monster-only danger colour.
- **Spawn limits**: mesh count, particle count, cap per quality level, others' version one tier lower.
- **Cleanup rules**: at the end of the phase `drop` every mesh, particles expire by themselves, decals have a lifetime; death, scene change, cancel and disconnect all clean up.
- **Reduced-motion variant**: drop shake, hit-stop, flash; keep static shapes and telegraphs. Today the game only has the "Hit-stop" and "Screen shake" toggles (`game/fx/fxSettings.ts`, Settings). The "Reduce motion" toggle (`ui/u2/shell/motion.ts`) applies to the UI only, **not yet** to in-scene VFX; wiring it is an open direction.

## Budget (desktop)

- Whole game: under 300 draw calls, CPU under 8 ms/frame (skill `perf-budget`). Measured: single-player skill VFX 120–150 draws.
- Per skill: ≤ 12 draws (counted by merged group), ≤ 1,500 particles (`content:check`).
- Live particles in a scene: 5,000 / 12,000 / 20,000 (Low/Medium/High). Others' effects use half the particles; nothing spawns beyond 60–70 m (`monFx`, `trail`).
- Per-skill caps: `CAPS_MINE` 60 particles/4 meshes, `CAPS_OTHER` 30/2; ultimates 400/150 and 150/150.
- **HDR**: `FX_MAX_HDR` 2.4; burst peak `HDR_BURST` 2.3. Bloom only picks up things that called `markBloom`, threshold ~1.0. Stacked effects must not blow out the frame. `maxRadiusFor` keeps a shape under 25% of the screen.
- Ink blots at most `MAX_INK` 14. Decals at most `DECAL_MAX` 6 at once.
- Full-screen flash < 120 ms; hit-stop ≤ 90 ms (`hitStopOf`, `game/combat/hitjuice.ts`).

## three r178 / TSL traps

- `InstanceNode` builds the matrix UBO from `InstancedMesh.count` at the first draw. Do not lower `count` to hide instances; keep `count` = capacity and set the drawn number with `instanceCount`. A merged chunk declares `BATCH_CHUNK` instances in its first frame, or instances added later lose their shape.
- Per-instance parameters use `InstancedBufferAttribute` + `instancedBufferAttribute()`. Never `DynamicDrawUsage` (r178 re-uploads the whole buffer; the `no-dynamic-usage` test blocks it).
- The shader cache (`Nodes.nodeBuilderCache`) is keyed by material, not by MRT, so switching presets at runtime picked the wrong shader: `render/nodeCacheFix.ts` (`patchNodeCacheKey`) patches it. Do not remove. Verify by switching presets at runtime while casting FX and checking for console errors and stable `renderer.info.memory`.
- `rtt()` does not free its render target; `PostPipeline.dispose()` must call `renderTarget.dispose()`.
- Multiple passes: `renderer.info.autoReset = false` and reset at frame start, otherwise draw calls are mis-measured.
- Double-sided transparency costs 2 draw calls: keep `forceSinglePass`.
- First compile of a new effect kind hitches: add it to `warmKinds`/`warmBatches`.
- The two backends can differ slightly in texture colour (WebGPU has no BC7, see `docs/archive/ktx2/`): compare screenshots on both.
- **`.toVar()` outside `Fn` is only emitted at its first use, which may sit inside an `if` branch of `select()`.** `select(c, a, b)` compiles to `if/else`; a variable built at global scope (outside `Fn`) whose first use is inside one branch is only computed in that branch, and the other branch reads an uncomputed value (0): most painted grass blades vanished. No compile error, just a wrong picture. Correct: wrap the whole vertex computation in `Fn(() => { ... })` (inside `Fn` every `.toVar()` is emitted in statement order), return `world`, and pass values to the fragment with `varyingProperty('vec3')` + `.assign(...)` inside the `Fn` (not `.toVarying()` outside `Fn`). Inspect generated code: `renderer.debug.getShaderAsync(scene, camera, object)` returns vertex/fragment WGSL (see trang painted lab (đã gỡ ở D5), công cụ painted-compare (đã gỡ ở D5)).
- **An expression reused many times without `.toVar()` gets inlined repeatedly**: self-referencing graphs (loops like `d1 = select(d < d1, d, d1)`) explode exponentially (shader compiles for tens of seconds, frame stuck at 0 fps, looks like GPU device loss). Put `.toVar()` after every step of a chain and after every value used twice or more (including `texture()` reads of `m.g`, `m.r`...).
- **Debugging a TSL shader**: add a `?dbg=` mode (colour intermediate values, force branches, drop warps) and read pixels with `readRenderTargetPixelsAsync` (not `page.screenshot` when frames are heavy); simulate the formula on CPU with the same hash/map to learn whether the bug is in the data or the shader.

## Checks

Checklist before reporting done:

- Stacked effects: two or three skills in a row do not blow out the frame or hide telegraphs/enemy bodies.
- Many targets: an area skill hitting 3+ monsters has a correct hit beat on each.
- Mashing: spamming skills and basic attacks does not grow the live mesh count forever (`__game.info()`, F3 panel).
- Pause/resume: switching tabs or losing the connection does not freeze the effect then fire a burst.
- Death, respawn, scene change, cancelled skill: no leftover mesh, particle or decal. Idle stage: leaving/restarting a battle replay leaves nothing behind.
- Low preset: the readable part (telegraph, hit) remains.
- Both WebGPU and WebGL2 (`?renderer=webgl2`); state the backend (`__game.info().backend`).
- Others' skills: lighter, not covering.
- Default style (Thủy Mặc, daytime only: night scene removed 01/12); `?fxq=0` vs default when touching shader FX.
- Playtest always `?mute=1`.

Commands:

- Effect preview: the client-only lab (`/?mute=1&idle=mock&lab=<skillId>&dummies=3`) and `pnpm shots idlestage --out <dir> --query "idle=mock&lab=<skillId>" --perf 1` (draw calls/triangles). The old `shots vfx`/`?vfxlab` slow-mo strip tool was removed in W4/W4e (history: `git show archive/mmorpg-2026-11-30:tools/perf/src/scenarios/vfx.ts`).
- Budget numbers: `pnpm shots idlestage --perf 1` (add `--query "idle=mock&lab=<skillId>"` for one skill; skill `perf-budget`).
- `pnpm test` (includes `phases.test.ts`, `fxShapes.test.ts`, `fxTimeline.test.ts`, `fxBudget.test.ts`, `fxBatch.test.ts`, `shaderFx.test.ts`), `pnpm content:check`.
- After editing VFX, call the `vfx-reviewer` subagent.

## Painted layer (`?style=painted`, component of Thủy Mặc/Dạ Họa)

When writing shaders for the painted pipeline, follow `docs/handbook/painted.md`: two hand-mixed light/dark tones from one shared palette (`cel2`, `meadowGreen`), no noise or photo textures, detail only up close; translate painted-valley (MIT, © 2026 Patch; the source is credited in the file header) LINE BY LINE, keep the constants, do not "eyeball" it; post only Kuwahara (skipping sky and VFX HDR highlights), no ACES or film grain. HPL2 VFX keep their own standard.
