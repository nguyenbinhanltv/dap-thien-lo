---
name: threejs-debug-profiler
description: "Debug and profile Three.js browser games: blank canvases, HDR bloom NaN blackouts, composer/depth feedback bugs, render and runtime errors, asset and audio loading, animation/retargeting bugs, resize, mobile input, plus performance profiling of draw calls, triangles, textures, memory, shader/VFX/post-processing cost, and bundle size. Use when diagnosing defects or optimizing frame times; not for greenfield feature authoring."
---

> Source: https://github.com/majidmanzarpour/threejs-game-skills (MIT, © 2026 Majid Manzarpour; licence in the adjacent `LICENSE`). Copied 2026-11-28 with every external-API / credential-reading part removed. Translated notes below are the project's own.

## Applying this skill to Đạp Thiên Lộ

- Project conventions WIN over this skill wherever they conflict (the original targets a single-file WebGLRenderer + GLSL game). The full list lives in one place: the section "Conventions for the third-party threejs-* skills" in `.claude/skills/tsl-shaders-vfx/SKILL.md`. Read it first.
- In short: `WebGPURenderer` + TSL (never raw `ShaderMaterial`/GLSL; GLSL in `assets/vfx-kit/` is reference only, port it to TSL under `apps/client/src/render/vfx/`), project perf budget (under 300 draw calls, CPU under 8 ms/frame) replaces the original numbers, existing post stack in `render/post.ts` (no EffectComposer/UnrealBloomPass), red/orange only for enemy telegraphs, strings via i18n, server decides everything (VFX is display only), playtest always `?mute=1`.
- Do not use `threejs-3d-generator`, `threejs-audio-generator`, `threejs-image-generator`, `probe_asset_credentials.sh` or anything that calls an external API or reads keys; references to `threejs-qa-release`, `threejs-gameplay-systems`, `threejs-game-director` map to the project skills `playtest`, `perf-budget`, `threejs-client`.
- Measure with `pnpm shots idlestage --perf 1`, `pnpm shots … --fxperf 1`, `idlestage --perf 1`; when diagnosing bloom NaN/black frames remember the project post stack is `render/post.ts`. Mixamo/Blender pitfall tables are reference only (the project uses the v4 Tripo characters, see `character-3d`).

# Three.js Debug Profiler

Find root causes and optimize measured bottlenecks without breaking playability.

Resolve `<this-skill-dir>` from the actual loaded skill file; resolve sibling skills beside it before runner-discovered alternatives.

Follow the changed behavior's scope. Reuse the lead's existing reproduction and evidence; verify the affected path after a fix. A passing focused check only needs broader testing when shared behavior changed or an unresolved risk warrants it. Return measurements and defects to the lead for the consolidated verification pass.

## Reference

`references/debug-playbook.md` — ordered triage for blank canvas, asset and audio loading, loop/animation/physics, input and mobile, the profiling sequence, and the `__THREE_GAME_DIAGNOSTICS__` shape. Read it when debugging or profiling anything non-obvious.

## Debug

Reproduce first, with the same command and URL the user had, and read the console, page, and network errors. Find the module that owns the failure (renderer, loop, camera, scene, assets, audio, input, physics, UI, or base path), fix the root cause there, and retest the exact broken path. The playbook's triage order covers the common causes, such as more than one active loop, a canvas whose display size doesn't match its drawing buffer, and wrong delta units.

## Profile

Profile the production preview when user-facing performance matters. Baseline one fixed scenario, classify the bottleneck (CPU, GPU draw, fragment, vertex, memory, or network), change one thing, and re-measure the same scenario, confirming visuals and playability held. The playbook lists the metrics to baseline and the optimizations in order of payoff.

## Report

Lead with the root cause or the measured bottleneck. Then files changed, baseline and post metrics, commands, screenshots, the broken path retested, and residual risks.
