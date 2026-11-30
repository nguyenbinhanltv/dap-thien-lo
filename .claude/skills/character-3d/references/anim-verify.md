# Robe clips, measuring and submitting results

## Clips: `anim_robe.py`
The `anim_robe` job in `tools/blender/run.mjs` (sources UAL1 + UAL2). Each clip has a profile (`base`, `amp`) per bone group:

| Profile | arms | hands | legs | torso/head |
|---|---|---|---|---|
| IDLE | 1.0 / 0.9 | 1.0 / 0.9 | 1.0 / 0.9 | 1.0 / 0.9 |
| LOCO (walk, run, jump) | 1.0 / 0.55 | 1.0 / 0.7 | 1.0 / 0.7 | 1.0 / 0.75 |
| SWORD | 1.0 / 0.65 | 1.0 / 0.8 | 1.0 / 0.8 | 1.0 / 0.85 |
| ROLL | 1.0 / 0.5 | 1.0 / 0.6 | 1.0 / 0.55 | 1.0 / 0.5 |
| HURT | 1.0 / 0.6 | 1.0 / 0.7 | 1.0 / 0.65 | 1.0 / 0.7 |
(pairs are `base / amp`). Formula per rotation key: `q' = slerp(1, q̄, base) · slerp(1, q̄⁻¹·q, amp)` where `q̄` = the hemisphere-aligned mean of all the bone's keys in the clip.
Rule: **never `slerp(1, q, k)` with k < 1** (pulls toward the identity quaternion = the template's T-pose: Idle arms spread 36°, Jog 75°, the veil flares like wings). Angle check: import `anim_robe.glb` into Blender and measure the `upperarm_l` angle against straight down at 4 moments Idle/Jog/Roll/Sword (Idle must be ≈ 20–26°, equal to bind A).
Clips missing from UAL1/UAL2 (Walk_Bwd, Jog_Bwd, Jog_Strafe*, Walk_Strafe*) are skipped with a message: they live in the K-3 library (`anim_human_k3`).
Client: `ROBE_LIB = 'anim_robe'` overrides same-name clips only for assets in `KEEP_ORIGINAL_ASSETS` (`apps/client/src/game/character/mannequin.ts`); `?norobeanim` turns it off.

## Measuring: `rigstretch` and `v3views`
- `pnpm shots rigstretch --out <absolute dir> [--clips a,b] [--frames 12]`: in game, the `m.lods[0]` build at every frame of every clip, comparing each edge length with bind. Wrong-edge thresholds: stretch > 1.8× or squash < 0.55×. Outputs `rigstretch.json` (`perFrame`: `nStretch`, `nSquash`, `p99`, `max`; `nEdges`; `regions`, `pairs` = dominant bone pairs of broken edges), `rigstretch-worst-<clip>.json` (ratios + position of the worst frame, for drawing a heatmap), `rest.json` (bind positions + bone groups, from Idle). The per-clip number = the per-frame `max` of `nStretch + nSquash`; p99 = per-frame max; % = number / `nEdges`. It does **not** yet include live springs/collision and the sword.
- `pnpm shots v3views --out <dir> --sets <set> --genders f|m`: standing at 4 angles at 720p/1080p beside the Thiên Giải multiview image + a 15-cell motion sheet (stand, run 1-2, back, strafe right/left, slash 1-3, dash, light/heavy hit, meditation sit, sword flight, flying forward). Needs `V3_REF_DIR` if the multiview lives elsewhere.
- Denominator: the original female Tinh Khuyết mesh has 161,432 unique edges (counted via `me.edges` in Blender); C2 has 163,760 (measured in game). The old README's "~190k" was a wrong estimate.

## Reference numbers (female Tinh Khuyết; wrong edges original → C4 → C2)
Idle 6220 → 3090 → 626; Jog_Fwd 13891 → 5891 → 2086; Jog_Bwd 14137 → 6975 → 3008; Walk 7955 → 4042 → 835; Sword_Attack 17223 → 8756 → 4146; Sword_Regular_A 14323 → 6334 → 2962; B 16749 → 8959 → 3822; C 17124 → 10340 → 3745; Roll 17194 → 20014 → 3679; Hit_Chest 6113 → 3035 → 766; Hit_Knockback 14881 → 8602 → 2961; Sitting 9288 → 6255 → 2551; Jump 10920 → 5850 → 2638; Spell 8094 → 3656 → 1826; Death01 12982 → 6549 → 4813. Raw data and images: the NV3-B session artifact (not committed).

## Runtime cost
12 extra veil spring bones ≈ 0.02 ms/frame/character (sleeve group); all 53 spring bones ≈ 0.085 ms (upper bound, measured by calling `update` 3000 times). Only a few characters are at LOD0 at once; other LODs turn springs off.

## Package submitted for user review (images are not committed)
Artifact `thi-nghiem-<name>/`: `README.md` (result against the criteria, what was done, risks stated plainly), `bang-so.md` (15 clips, three columns original/before/after), `4-goc-1080p_*.png`, `15-khung_*.png`, `heatmap_<clip>_*.png`, mesh partition image, before/after detail images. Send a short checkpoint with numbers.
