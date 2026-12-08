# Proportions and skin review: checklists for Tripo characters

Ideas adapted from `character-artist` and `rigging` (blender-skills, MIT, see `assets/LICENSES.md`), rewritten for the project. Player models keep Tripo's own mesh, UV, texture and skin (78-bone Tripo biped, max 4 bones per vertex); the pipeline only bakes the facing and trims triangles (`docs/handbook/nhan-vat.md`). Use these lists to review a new Tripo model or concept, not to re-rig it.

## 1. Proportions (review a concept or a Tripo GLB)

| Type | Heads tall | Notes |
| --- | --- | --- |
| Realistic adult | 7.5–8 | realistic characters |
| Heroic | 8–9 | tall build, suits sword cultivators |
| Stylised | 4–6 | big head: reads well from the diagonal camera, but sleeves and skirt deform more in wide poses |

Landmarks in head units from the top of the head (an 8-head person): chin 1; chest 2; navel 3; **crotch 4**; mid-thigh 5; **knee 6**; mid-shin 7; feet 8. Shoulder width ~2–2.5 heads (male), hips 1.5–2 heads; fingertips reach mid-thigh with arms down. A landmark off by more than ~10% means the concept or the multiview input is inconsistent: fix it before spending Tripo credits.

Extra face checks (only to compare against the concept, not to rebuild faces): distance between the eyes ≈ the nose-bridge width; brow–nose base–ear aligned; lower lip fuller than the upper.

## 2. Skin review (Tripo auto-rig result)

1. **≤ 4 bones per vertex, weights sum to 1** (glTF only has `JOINTS_0`/`WEIGHTS_0`; a 5th bone is silently cut).
2. **Smooth transitions at joints**: no 1.0 → 0.0 jump right at the elbow/knee/hip centre; head and hands rigid.
3. **Extreme poses**: arms fully raised, deep squat, maximum neck turn, torso twist, sitting on the ground. Measure with `chr-stretch.ts` (edge stretch/squash per clip frame) and look at 8-frame strips in Diễn Võ; inspect armpits, hips, neck, skirt panels.
4. **Never** scale bones at the bind pose, never key scale in clips; no second root bone.
5. IK (foot planting, chest aim) and secondary springs are client code (`ikpose.ts`, `footPin`, `overlap.ts`); add no control/pole bones to the GLB.
6. Review with numbers **and** images: an edge metric cannot see a seam that is already cut.

## 3. Face and hands

The project does **not retopologise** Tripo meshes, so this only explains why faces/hands break and serves as a yardstick if the user later wants a custom head:

- An expressive face needs edge loops around the eyes and mouth and a nose–lip–chin line; shoulder/elbow/knee/hip joints need ≥ 3 edge loops to bend without collapsing volume.
- Tripo hands have no finger animation channels: the client closes the fingers around the sword grip in code (`HeroPlayer`), so do not expect finger poses from clips.
