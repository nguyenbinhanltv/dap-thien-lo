# Input: images, Tripo, naming, A-pose check

## User-side procedure (Tripo web, no API/credits)
1. Approved A-pose concept and 4-angle images: `<set>_<nam|nu>_front|left|right|back.png` (`nam` = male, `nu` = female; flat grey background, same framing).
2. Tripo web → **Multiview to 3D**. Slot mapping: Front = front view; Left = the character faces the LEFT of the frame (you see the body's left side); Right = faces the RIGHT of the frame; Back = behind. If Tripo's slot labels use a different order, follow the **slot labels**. If the result is left/right mirrored (jade pendant, shoulder armour on the wrong side): swap the left and right images and rebuild.
3. Model H3.1, PBR on, highest detail, **no Auto Rig** (rigging is done by `chr_v3.py`), turn off the auto re-pose option. Do not use Segment "Auto Detailed" (78 meaningless `tripo_part_N` pieces, tried in the Thiên Y pilot).
4. Download the **GLB** and drop it at `3d/nhan-vat/set_<set>/tripo/raw_v3_<set>_<nam|nu>.glb` in `dtl-asset-source` (the source tree outside the repo; pointed to by `DTL_ASSET_SOURCE`). Set names are lowercase with underscores, matching `set` in the set JSON. Guardian/alchemist sets follow the same rule (e.g. `set_dia_long_ho_giap`; for a few sets the folder differs from `set`: look the set up in `tools/codex-assets/v3-sets-plan.mjs`).
5. Concepts are generated with `tools/codex-assets/chr-v3-sets-gen.mjs` (Codex); per-set Tripo instructions are generated with `tools/codex-assets/v3-sets-doc.mjs`.

## A-pose check by W/H measurement (the agent does it, before importing)
Read the bbox from the `POSITION` `accessors[].min/max` in the GLB (no Blender needed): `W/H` = width X / height Y.
- The 27 approved v3 models: W/H = **0.49 – 0.68** (usually 0.50–0.60; Liệt Mạch 0.68 because of wide sleeves). Depth Z/H 0.17–0.40.
- A T-pose (arms horizontal) gives clearly higher W/H (estimated ≥ ~0.8, **not measured on a real T-pose sample**): above that treat it as Tripo re-posing on its own, look at the images and rebuild (the first test batch of Kính Quang/Liệt Mạch came out in T-pose).
- Normalised height: the Tripo file is ~1.0 tall; `chr_v3.py` scales it to `height` in the set JSON (female 1.70 m, male 1.84 m).
Visual checks (4 angles in Blender/a glTF viewer):
- arms ~45° apart, legs slightly apart; **no weapon in hand** (sword and scabbard are attached separately in game);
- **no cast shadow**/background stuck to the feet, no "disc" under the boots;
- skirt panels and silk ribbons not fused to the legs (if fused, C2 can split them but detail may be lost); long hair a separate mass, not fused to the robe;
- no holes in face or hands; textures have basecolor + normal + rm (KTX2 after optimise).
If it fails: tell the user to rebuild (with images); never repair the raw mesh yourself.

## After receiving the file
1. `node tools/blender/v3-newset.mjs <set>` (creates `meta.json` and the `assets/LICENSES.md` row).
2. Build: `DTL_ASSET_SOURCE=… node tools/blender/run.mjs --only chr_v3_<set>_<gender> --force`; if the source GLB is missing the job is skipped with a warning, **read the log**.
3. The cache is keyed by the source file: changing the set JSON needs `--force`.
