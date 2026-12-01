---
name: character-3d
description: "Character pipeline for Đạp Thiên Lộ - v4 Tripo male/female (default) and the v3 outfit-set workflow (Tripo → Blender → game: keep original mesh/UV/texture, A-pose bind on the UE5 Mannequin rig, mesh splitting, robe clips, rigstretch measurement, defect table) plus the 'Thân Pháp' animation standard. Use when adding or fixing a character set, when cloth tears or veils flare, when face/hands break, or when applying the workflow to a new set."
---

# 3D characters: from image to game

**Which pipeline?** The only player model is **v4 Tripo** (male/female, 78 bones). The v3 client path (`?chr=v3`, `mannequin.ts`, `setAccessories.ts`) was **removed in D6 (2026-12-01)**; the v3 sections below are historical (`tools/blender/chr_v3.py` is still used to build monsters). For v4 (generating a new clip, per-gender clip libraries, sword on back/hand, `chr-v4`/`chr-v4-stretch` scripts, the `chrv4` shots scenario) read `docs/handbook/chr-v4.md` first. This skill documents the **v3 outfit-set workflow** (still the way to build a dressed set on the Mannequin rig) and the animation standard (sections 12) that applies to both. Idle-stage heroes, companions (Linh Bạn) and monsters use the same Tripo → Blender → game chain; the Thủy Mặc ink look is a render layer on top (`render/style/thuymac/actor*.ts`), not a model change.

The v3 workflow ran end to end for the female `Tinh Khuyết Kiếm Bào` set (NV3-B, way 1 = rig + weights, way 2 = mesh split, 2026-11-20). **The achieved level is a baseline, not the goal**: the user rated it "better but not wow"; next steps in section 10. Applied in wave 1 (Kiếm tu, 5 models) and wave 2 (Hộ pháp, 6 models, section 11); further waves need the user to approve images per wave.

Details per stage (commands, parameters, measurements): `.claude/skills/character-3d/references/input-tripo.md`, `rig-split.md`, `anim-verify.md`, `weights-proportions.md` (head-unit proportion table, weight/twist/extreme-pose checks, cloth hints). History and numbers of waves N-0…N-9: docs/archive/chr-v3/README.md (đã xóa khỏi main, xem tag archive/mmorpg-2026-11-30). Works with `blender-pipeline` (headless Blender, LOD, KTX2), `tsl-shaders-vfx` (materials), `perf-budget`, `playtest`.

## 1. Input (the user does the Tripo part: **no API, no credits**)
1. Codex generates an **A-pose** concept + **4-angle multiview** `<set>_<male|female>_{front,left,right,back}.png` into `2d/hoa-truc/thien_giai/` in `dtl-asset-source` (outside the repo, `../dtl-asset-source` or `DTL_ASSET_SOURCE`).
2. The user builds it on **Tripo web → Multiview to 3D** (H3.1, PBR, highest detail, **no Auto Rig**, auto re-pose off) and downloads the GLB.
3. Fixed name and folder: `3d/nhan-vat/set_<set>/tripo/raw_v3_<set>_<nam|nu>.glb` (`nam` = male, `nu` = female). A wrong path makes the build job skip with a warning.
4. Check before accepting: **A-pose** (arms ~45° apart, legs slightly apart) by bbox width/height ratio; **no weapon** (the sword is attached separately in game); **no shadow/background** stuck to the feet; skirt panels not fused to the legs, long hair a separate mass. Details in `input-tripo.md`.

## 2. Never damage the model (invariants)
- **LOD0 = Tripo's ORIGINAL mesh, UV, texture, normals** (`--keep-original`: no vertex welding, no decimation, no texture downscale). Blender **only adds** bones, weights, and (C2) cuts edges + adds an under-robe body. Prove it by comparing (position, UV) pairs original/after: all present, no original vertex moved.
- **LOD1/LOD2 come from `tools/asset-pipeline`** by the `player_v3_hi` class in `assets/budgets.json` (LOD0 max 110k triangles, LOD1 24k, LOD2 8k, texture 4096); protect face and hands (soft head weights + heavy decimation once broke faces, section 8).
- The server still decides everything; this is display only. Display strings go through i18n.

## 3. Rig: A-pose bind, keep UE5 Mannequin names
- Run `tools/blender/chr_v3.py` via `node tools/blender/run.mjs --only chr_v3_<set>_<gender>` (the job is generated from `tools/blender/skins/v3sets/<set>.json`: `bindA`, `keepOriginal`, `splitCloth`, `height`, `groups`, `robe`, `sleeve`, `anatomy`).
- `--bind-a`: **do not force a T-pose** (T deformation distorts skirt panels and sleeves). The skeleton frame follows the A mesh; after export the local rest angle of bone nodes = the UAL template so clips play directly.
- **Anatomy landmarks measured on the mesh** (`anatomy` block: `shoulderDz`, `ankleX`, `spine3Z`, smoothed) replace the `--auto` estimate; verify with a bone-over-mesh image (a few cm of error). Good landmarks help but are **not enough** to cut cloth errors (section 8).
- Bone names stay Mannequin (shared UAL clips); add `dtl_sword`, `dtl_scabbard`, `dtl_head_acc`, twist, springs `dtl_o_*`. **128-bone cap** (`player_v3`); max 4 bones per vertex.

## 4. Mesh split (C2): script `chr_v3_c2.py`, enabled by the `c2` block in the set JSON
1. **Vertex partition**: body/head/arms/shoulder armour (0), left/right veil (1, 2), front/back skirt panels (3, 4), legs/boots (5). Veil = the light-lavender layer outside the body axis (texel colour threshold + `veilX`, `veilXLow`, `veilZLow`, `armKeep`) then a majority filter over the edge graph; skirt = below `waistZ`; legs = inside `legR` around shin/foot bones and below `legZ`. **Thresholds are per set**: tune them and look at the partition image before continuing.
2. **Cut**: `bmesh.ops.split_edges` on every edge between two different regions: vertices on the seam are duplicated (same position/UV/normal). Goal: bridging edges veil–other and leg–other go to 0 (before ~1,249 and ~2,325).
3. **Soft seam** `seamTie` 0.3: the two copies on the seam blend 30% of their weights toward the average. 0 barely harms the numbers but opens seams; 0.5 drags boots with the hips.
4. **Under-robe body**: an elliptical hip/torso tube (radius ≈ 0.85 × the 10th percentile of cloth vertex distance), UV pointing at an existing robe-base texel (same material, **no extra draw call**), hard weights to the core bones. Thigh/shin/arm tubes are **off** (they poke out of the cloth like sticks): `legTube`, `armTube`.
5. **Assert** in the script: no original vertex moved; counts go to `--report`.

## 5. Layer weights + extra bones
- **Veil**: the upper part follows the arm bone by closeness to the arm axis, the lower part goes to the hips; a **separate extra bone chain** `dtl_o_sleeve_veil_<l|r>_<k>_<j>` (3 strips × 2 segments per side) with **parent = `pelvis`** (parent = forearm throws the hem with the arm). The `dtl_o_sleeve_*` names let the client apply the stiff, narrow-angle "sleeve" spring group.
- **Skirt**: `skirtThighK` 0.5 reduces influence from thigh/shin/foot (two skirt halves each following a leg tear when walking), pushing weight to the hips; **legs/boots** follow only same-side leg bones; **side mask** (a left vertex never follows right bones).
- **Region smoothing** (12 iterations, only across same-region edges), then cap at 4 bones. Head and hands stay rigid.
- Budget: 115 bones (C4) + 12 = **127**; 4 strips × 3 segments = 139 exceeds the 128 cap (validate errors).

## 6. Robe clips: script `anim_robe.py` → asset `anim_robe`
- Keep UAL **clip and bone names**; the client uses it only for assets that keep the original mesh (`KEEP_ORIGINAL_ASSETS` in `mannequin (đã gỡ ở D6)`; `?norobeanim` to compare).
- **Keep the clip's mean pose, shrink only the amplitude around it**: `q' = slerp(1, q̄, base) · slerp(1, q̄⁻¹·q, amp)`, arms `base` = 1.0. **Never** slerp toward the identity quaternion (= T-pose): the original UAL Idle lowers arms ~23°, bind A is 26°; pulling toward T spreads arms 36° (Jog 75°) and the veil flares like wings.
- Factors: arms `amp` 0.5–0.65, legs 0.55–0.8, torso 0.5–0.85 (Roll smallest). 15 clips: Idle, Spell_Simple_Idle, Sitting_Idle, Sword_Idle, Walk, Jog_Fwd, Sprint, Jump_Loop, Sword_Attack, Sword_Regular_A/B/C, Roll, Hit_Chest, Hit_Knockback. Backward/strafe jog (K-3) live in another library and have no robe version yet.

## 7. Measuring and pass criteria
Run with **`?mute=1`/`--mute-audio`** (skill `playtest`). One build + optimise + measure round takes ~2 minutes:
- `node tools/blender/run.mjs --only chr_v3_<set>_<gender> --force`. **Check the log has no `Traceback`: run.mjs still returns 0 when the Python script fails and keeps the old asset.**
- `pnpm --filter @dtl/asset-pipeline exec tsx src/cli.ts optimize --only <id> --force` (add `--no-ktx` for fast iteration; the final build must have KTX2).
- `pnpm shots rigstretch --out <dir>` (edge stretch/compress over the 15 clips), `pnpm shots v3views --out <dir> --sets <set> --genders f` (4 angles + a 15-frame motion sheet), `pnpm assets:validate --only <id>`.

| Criterion | Threshold | C2 Tinh Khuyết female |
|---|---|---|
| Idle wrong edges (stretch >1.8× or squash <0.55×) | < 1% | 0.4% (original 3.9%) |
| Jog, slash reduction vs original | ≥ 70% | −85%, −79% |
| p99 edge ratio (max over frames) | < 3 | 1.4–2.5 (15 clips) |
| Roll | no worse than original | −79% |
| Sharp slivers in 15 frames | none left | almost none; small white slivers at the edge |
| Bones / LOD0 | ≤ 128 / `player_v3_hi` | 127 / 99,518 |
| Console, validate | 0 errors | pass |

Submitted images: 4 angles 1080p, 15 frames, edge heatmap (Idle, Jog, slash, Roll), **three columns original / previous / new**; before/after detail of face, hands, patterns. **The edge metric cannot see gaps at the cut** (the edge is already cut): always look at images.

## 8. Defects met and how to avoid them
| Defect | Consequence | Avoidance |
|---|---|---|
| Forcing the model to T-pose to rig | skirt/sleeves distort, double "wings" | `--bind-a`, keep A-pose |
| Decimate 99k → 23k + soft head weights | broken face, hands | LOD0 keeps the original; LOD1/2 from optimize, rigid head/hands |
| UAL Idle clip lowers the head ~13° | looks down | tilt the head back to compensate (neck 40%, head 60%) for original-keeping models |
| Look-at on a wrong bone name (`Head` case) | head does not turn | use the Mannequin's exact `Head`, `neck_01` |
| Tripo material metallic = 1 (missing factor), low hair roughness | skin/hair shiny like plastic | force skin/hair metallic/roughness in `mannequin.ts` |
| Back scabbard hilt (`dtl_scabbard`) pokes through the head | sword cuts through the head | lower the hilt (`posScab`) for original-keeping models |
| Only fixing anatomy landmarks | Idle only 3.3% → 1.6%, Jog/slash not enough | landmarks + side-masked weights + **mesh split** together |
| Clip pulls arms toward T (slerp from identity) | veil flares like wings at rest | keep the mean pose (section 6) |
| Veil chain parented to the forearm | veil hem flies with the arm | parent = `pelvis` |
| Adding arm/leg tubes to the under-robe body | dark green sticks poke out | only torso/hip tubes |
| 4 strips × 3 segments of veil | 139 bones > 128 | 3 × 2 (127) |
| `run.mjs` returns 0 on Python failure | measuring the old asset, thinking the change did nothing | grep `Traceback` every build |
| Tripo Segment "Auto Detailed" (78 `tripo_part_N` pieces) | meaningless pieces, cloth cannot be separated | do not use; split regions by geometry + colour |
| Rebuilding cloth by simulation, shoulders stopped | boxy shapes, CPU ×8 | keep the original mesh, rig only (`?cloth` simulation removed 2026-11-28) |
| The old "through-body" metric mis-ranked twist/spring columns | phantom numbers (−73%) | use in-game `rigstretch` |

## 9. Checklist for a new set
Estimate ~0.5–1 day per model when the configuration exists, 2–3 days for unusual cloth.
1. **[user]** Approved multiview → Tripo build → GLB with the exact name/folder.
2. Measure the A-pose; create `tools/blender/skins/v3sets/<set>.json` from the `_template_ao_dai.json` or `_template_giap.json` template; run `node tools/blender/v3-newset.mjs <set>`.
3. Set `bindA`, `keepOriginal`, `anatomy`; build; look at the bone-over-mesh image.
4. Enable `c2`; tune thresholds; look at the partition image; build; confirm 0 bridging edges.
5. Add/check `anim_robe` for the set (the asset name belongs in `KEEP_ORIGINAL_ASSETS`).
6. Measure per section 7, iterate until pass; submit original/before/after images. **[user approves the images]** before the PR.
7. `assets:validate`, `pnpm lint`, `pnpm typecheck`; small PRs per set.

## 10. Toward "wow" (not done)
Wrong edges dropped 80–90% yet the user still did not see "wow" ⇒ the bottleneck moved from deformation to **imagery**. Ranked by impact/cost (proposals, unverified); always compare against the Thiên Giải multiview image and let the user score.

| # | Item | Why | How to measure |
|---|---|---|---|
| 1 | Character lighting (own key/rim, exposure; also in the character panel/preview) | biggest difference between the approved image and in game | 4-angle images at 3 moods + character panel beside the multiview; user scores |
| 2 | Skin/hair material: fake SSS (wrap light at ears/nose), cloth sheen (veil, silk), anisotropic hair | plastic skin, flat cloth | close-ups of face/shoulder at 3 moods; CPU not above ~0.3 ms per character (`pnpm shots roomperf`) |
| 3 | White-edged veil on slashes/dashes | small bright slivers look "torn" | 15-frame images (slashes 1–3, dash); count alpha-edge vertices; tune the `sleeve` spring group and edges |
| 4 | Robe backward/strafe clips (K-3: Jog_Bwd, Strafe) | currently using large-amplitude originals | add these clips to `rigstretch`, criteria as section 7 |
| 5 | Long hair: springs for hanging hair (5–10% wrong edges in `lo_xo_toc`) | stiff/torn hair | the `lo_xo_toc` row in rigstretch; run/turn video |
| 6 | Push the skirt by footsteps (force along the step direction) | skirt only sways passively | straight/sideways run video; compare skirt offset with step direction |

Each item: one small PR, original/before/after images, budget (`perf-budget`) and 0 console errors.

## 11. Guardian (Hộ pháp) / armour (NV3-ROLL wave 2): how it differs from Kiếm tu
Applies to Cổ Thành, Địa Long, Vạn Kinh (male + female; config `v3sets/{co_thanh,dia_long,van_kinh}.json`, same `c2` as Kiếm tu). The armour is really a robe with veil + shoulder plates + bracers, so it shares `chr_v3_c2.py`, with three specific tunings:
| Symptom (rigstretch) | Real cause | Fix (config keys) |
|---|---|---|
| p99 > 3 on slash/fall while the total wrong-edge count dropped well (poor p99, not poor %) | Sleeve veil hanging at hand/hip height: vertices 6–12 cm from the hand follow `pelvis`, those touching the hand follow `hand`, so weights change within a few cm and a raised hand stretches edges >4× (measured: ~640 `pelvis` vertices around each hand) | **Arm influence decays with distance ALONG the cloth (Dijkstra over intra-veil edges), not Euclidean**: `c2.armFall` `"geo"`, `armGeoR` 0.5, `geoSeed` 0.08 (fractions of the 1.7 m height). Euclid + narrow Gaussian, bigger `smooth`, changing `veilChain/veilArmR`, `headR`, `headBandLow` only cut the edge count and left p99 nearly unchanged (4.34 → 4.14); geodesic brought male Vạn Kinh to 2.2–3.2 in one step |
| Rigid hands dragged, 63–66% of `hand_*` vertices have edge ratio >3 | The bracer sits right at the wrist: the rigid hand starts at the wrist so bracer ↔ hand edges carry the whole wrist rotation | `anatomy.handBlend` (m, ≈0.025): the rigid hand starts only from +hb, within ±hb blend linearly from the arm weights |
| Suspected high collar/dragon shoulder | Wrong: the `Head | clavicle` edge is just the dominant pair; widening the collar band (`anatomy.headBandLow`) and limiting the rigid head by x (`headR`) did not change the numbers | keep defaults; only use when images show a torn neck |
Measure the right place before tuning: run `pnpm shots rigstretch … --clips Idle_Loop,Sword_Attack`, then aggregate `rigstretch-worst-*.json` + `rest.json` by dominant bone and height (where the bad vertices cluster) instead of guessing. `ANAT_JSON='{"handBlend":0.025}'` and `C2_JSON='{"armFall":"geo"}'` try values without editing files; `V3_NO_C2=1` builds the C4 version to get the "original" numbers.
When importing a new set: `v3-newset.mjs` creates `meta.json` but change `budgetClass` by hand to `player_v3_hi` (110k triangles, 4096 textures); add the id to `V3_OWN_SETS` (set `set_dia_giap` → `dia_long`; set id ≠ asset name), `KEEP_ORIGINAL_ASSETS`, `SKIRT_TUNE`, `ARM_FIT` in `mannequin.ts`; measuring scripts must pass the right set id (measuring `set_dia_long` by mistake falls back to the default model and gives phantom numbers). Male models are 1.84 m tall: recompute landmarks (`anatomy.nam`), `handKeep` for hands hanging below the waist, per-gender overrides `c2.nam|nu`, `anatomy.nam|nu`. LOD2 can exceed the cap during optimise (female Vạn Kinh 8,489): the LOD acceptance threshold in `optimize.ts` is 1.04× the target (it was 1.10×, which slipped past `validate`'s 1.05×).

## 12. "Thân Pháp" standard (character animation for the diagonal camera; like HPL2 for VFX)
Original plan: phases TP-0..TP-6 (artifact "nhan-vat-animation" of the Chân Cảnh session). The diagonal camera makes characters far and small: what reads is **silhouette, rhythm, colour**, not faces and patterns. Every animation PR passes six gates:
1. **Readable silhouette at the diagonal 720p angle**: a peak-of-strike frame at the diagonal camera (cropped mid-frame) still clearly shows arm, sword, strike direction.
2. **Three key poses + hold frames**: anticipation → strike peak HELD 2–4 frames anime-style (keys `ease: "linear"` with two consecutive frames in the same pose, or `stepped`) → recovery. Fast transitions between poses. Data in `packages/content/data/poses/<id>.json` (IK keys), never hard-coded.
3. **No foot sliding, no weapon through the body** (foot IK `mannequinFeet`, `rigstretch`, close-up images).
4. **Secondary motion present**: hair, sword tassel, silk ribbons on springs (`spring.ts`) (the Thiên Y cloth simulation `?cloth=1` was removed 2026-11-28).
5. **Match VFX rhythm and hit-stop**: the peak frame coincides with the pose's `hit[0]`, the skill's `hitAt` and timeline FX time 0; smear/afterimages in sync.
6. **Within budget**: total CPU < 8 ms/frame, the `anim` entry of `FrameBudget` measured before/after (standing and running); animation LOD for far characters (sparse bones at 15–30 Hz, spring bones only at LOD0); a new layer sits behind `?thanphap=1` until the user approves.

Tools: the **`?animlab=1`** lab (dev only; `window.__animlab`: `pause/step/scale`, `cam('iso'|'close'|'front'|'side')`, `perform(pose)`, `moments(pose)`, `cpu()`, `fx({...})`) and `pnpm shots animlab --out <dir> [--pose a,b] [--cams iso,close] [--sizes 720p,1080p] [--thanphap 0|1] [--ref <image>] [--clip 1] [--cpu 1] [--gender m|f]`: it captures the four key frames (anticipation / peak / +30 ms / recovery), comparison strips, bone CPU while standing and running, and records a real clip. Submit: four frames at the diagonal + close camera, 720p and 1080p, before (`--thanphap 0`) and after (`1`), the CPU table. Reference images/videos go to session artifacts, never committed.
- Exaggeration layer T1 (`apps/client/src/game/character/animFx.ts`): amplifies arm/shoulder/hip deviation from the rest pose by +15–30% (`EXAG_GAIN`, only while running), step bounce (`bobOf`), stronger lean when turning (`leanBoost`).
- T2 start/stop/pivot (`LocoImpulse` in `animFx.ts`): a decaying spring impulse added to the torso (pitch/lean, tilt, hip drop) when passing 0.8 m/s, dropping under 0.6 m/s from ≥ 2.5 m/s, or turning ≥ 5 rad/s while running; standing/turning feet are already handled by `mannequinFeet` (NV3-A2). A/B each layer: `pnpm shots animlab --thanphap 1 --fx impulse=0,smear=0`.
- Extra bones on v3 models: Tinh Khuyết has `dtl_o_tassel` (8), `dtl_o_sleeve_veil` (12), `dtl_o_hair` (9); the default model `chr_v3b2_lac_kiem` has only `dtl_o_hair`, `dtl_o_skirt`, `dtl_o_sleeve_lowerarm`. Check by reading node names in the GLB.
- v3 default-model note: new v3 players wear `chr_v3_de_tu_*` (Đồ Đệ Tử: only `dtl_o_skirt` + `dtl_o_hair`), NOT Lạc Kiếm; Lạc Kiếm (`chr_v3b2_lac_kiem_*`) shows only when wearing `set_lac_kiem` and its branch sets (`gm outfit set_lac_kiem f` to test). `chr_v3b3_lac_kiem_*` = b2 + a `tassel` spring group (belt/jade pendant, `springs3.json`, vertex filter with `xRelMin/xRelMax` marks) is the DEFAULT for Lạc Kiếm and its branch sets since 2026-11-24 (user approved); `?v3model=b2` returns to b2 for image comparison. The `tassel` group has its own spring (`TASSEL_MAX_ANGLE` 20° in `mannequin.ts`: peak ≈ 0.75 rad on run→stop, hair 0.62); the dye table `v3dye.ts` has the key `chr_v3b3_lac_kiem`. Build: `DTL_ASSET_SOURCE=<path to dtl-asset-source> node tools/blender/run.mjs --only chr_v3b3_lac_kiem_nu --force` then `optimize --only`; check images: `pnpm shots animlab --stills b3 --stills-size 720p|1080p --gender f [--query v3model=b2]` (do not set `VITE_ASSET_BASE` when capturing: R2 CORS allows only the standard dev port).
- Final-skill cut-in per WORN SET (TP-3): `v3SetKeyOf(look.set)` → painting `assets/cutin/<set>_<m|f>.webp` (painted by Codex, WebP with alpha, pushed to R2 with `pnpm assets:push`); the sets with a painting = `CUTIN_SETS` in `animFx.ts` (currently: de_tu, lac_kiem, tinh_khuyet, co_thanh, dia_long, kinh_quang, liet_mach, luu_ly, phuc_mach, than_tang, van_kinh; missing: huyen_giap, dan_tam, hoan); a set without one keeps the old short card. Add a set: `node tools/codex-assets/cutin-gen.mjs <set>_<m|f>` (ONE painting at a time, with a timeout and self-rescue of images from the Codex store; for a set with no multiview image, capture a reference with `pnpm shots animlab --stills ref --stills-size 1080p --set <gm outfit> --gender m|f` and copy it to `dtl-asset-source/2d/cutin/ref/<set>_<m|f>.png`), `--pack`, `assets:push`, add the key to `CUTIN_SETS`; the `animFx.test.ts` test catches a painting missing from the lock. Review images: `pnpm shots animlab --cutin <skill id> --set <gm outfit> --gender f --sizes 720p,1080p`.
