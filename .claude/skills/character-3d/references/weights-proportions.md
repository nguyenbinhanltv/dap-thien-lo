# Proportions, weights, cloth: extra tips for v3 characters

Ideas adapted from `character-artist`, `rigging`, `cloth-sim` (blender-skills, MIT, see `assets/LICENSES.md`), rewritten for the project. Remember the base constraints: **Tripo's original mesh/UV/texture are kept** (`SKILL.md` section 2), the skeleton is the **UE5 Mannequin** (keep bone names), headless bpy via `node tools/blender/run.mjs --only chr_v3_<set>_<gender>`, a 128-bone cap (`player_v3_hi` in `assets/budgets.json`), max 4 bones per vertex. Below are checklists and hints for review, not a replacement for the procedure in `SKILL.md`. (For the v4 Tripo characters see `docs/handbook/chr-v4.md`.)

## 1. Proportions (review Tripo input and anatomy landmarks)

Use when receiving a Tripo GLB and when setting the `anatomy` block (`shoulderDz`, `ankleX`, `spine3Z`) to see which landmark is suspect:

| Type | Heads tall | Notes |
| --- | --- | --- |
| Realistic adult | 7.5–8 | realistic characters |
| Heroic | 8–9 | tall build, suits sword cultivators |
| Stylised | 4–6 | a head too big against the sleeves makes cloth distort when amplitude is reduced |

Landmarks in head units from the top of the head (an 8-head person): chin 1; chest 2; navel 3; **crotch 4**; mid-thigh 5; **knee 6**; mid-shin 7; feet 8. Shoulder width ~2–2.5 heads (male), hips 1.5–2 heads; fingertips reach mid-thigh with arms down. A deviation of **any landmark by more than ~10%** from the table means `height` or `anatomy` is wrong (the bone-over-mesh image will show it).

Extra face checks (only to compare against the multiview image, not to rebuild faces): distance between the eyes ≈ the nose-bridge width; brow–nose base–ear aligned; lower lip fuller than the upper.

## 2. Weights: order and checklist

The `chr_v3.py` procedure (distance + side mask + smoothing) already runs; when debugging or doing a new set, review in this order:

1. **Normalise the sum to 1, ≤ 4 bones per vertex** (glTF only has `JOINTS_0`/`WEIGHTS_0`; a 5th bone is silently cut). Count vertices over 4 and vertices whose sum ≠ 1 in the report.
2. **Smooth transitions at joints**: no weight jump 1.0 → 0.0 right at the elbow/knee/hip centre; region smoothing (exists, section 5), head and hands stay **rigid**.
3. **Twist bones**: UAL has no twist; the project added `<x>_twist_<l|r>` mid-segment (`chr_v3.py` ~line 809). Split hint: vertices near the shoulder/hip follow the upper bone, the first ~1/3 of the segment follows the twist bone, the last ~2/3 shifts to the lower bone; do not add bones just for twist if already at the 128 cap.
4. **Test extreme poses (static)** beyond the 15 rigstretch clips: arms fully raised, deep squat, maximum neck turn, torso twist. Capture with the viewer or `pnpm shots v3views`; inspect armpits, hips, neck, cloth folds.
5. **Never** scale bones at the bind pose, **never** lock scale in clips; bone names stay Mannequin, no two root bones.
6. IK (foot planting, look-at) is done by the client (`ikpose.ts`); add no control/pole bones to the GLB.
7. Review with numbers **and** images: the edge metric cannot see gaps at the cut (see `SKILL.md` section 7).

"Don't" summary: raw auto-weights for the main character; running weights before the mesh stops changing; leaving bone rest positions off the UAL template (clips play directly).

## 3. Face and hands (when the original mesh has problems)

The project does **not retopologise** Tripo meshes, so this section only explains **why faces/hands break with soft weights** and serves as a yardstick if the user later allows a custom head:

- An expressive face needs edge loops around the eyes (≥ 1 eye-socket loop + 2 over the lids), around the mouth (≥ 3 lip loops, a mouth-corner loop running down to the jaw), the nose–lip–chin line; 3-edge poles must sit outside the mouth corners, inside the eye corners, mid-lip, the nose tip (put them under hair, at the nape or inside the mouth).
- Shoulder/elbow/knee/hip joints need ≥ 3 edge loops to bend without collapsing volume.
- Game minimum: jaw bone, blink (eyelid bone or morph), brow up/down; the v3 sets currently keep the head rigid (rigid head/hand weights, `SKILL.md` section 5).
- Clothes/accessories are **separate pieces** (already: C2 splits veil/skirt/legs); do not share UV with the body; copy weights from the body then adjust.

## 4. Cloth: what to use from simulation

Existing lesson (`SKILL.md` section 8): rebuilding cloth by simulation failed (boxy shapes, CPU ×8); `?cloth` was only for experiments and has been removed. From `cloth-sim` take only what helps **tune springs/clips**, and never put simulation in the shipped build:

- **Soft pinning**: vertex groups with gradually decreasing weights (shoulders, collar, hip belt), no binary pins (ugly folds).
- **Collide with simple bodies** (capsules/boxes per bone), not fine meshes; enable self-collision only when needed.
- **Pre-roll 20–60 frames** so cloth settles into the rest pose before sampling; apply scale before simulating.
- To use simulation results in game, **bake into extra bone chains/clips** (like `dtl_o_sleeve_*` + `anim_robe`), never bake shape keys or raw caches.
- Stiffness per cloth type to choose spring factors: soft skirt (low bend), cloak/flag (low bend, high air damping), stiff coat (high bend). Use as a starting point for the `sleeve`/`robe` spring groups, then measure with `rigstretch`.
