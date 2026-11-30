# A-pose bind rig + C2 mesh split: per-set parameters

All configuration lives in ONE file `tools/blender/skins/v3sets/<set>.json` (templates `_template_ao_dai.json`, `_template_giap.json`, `_template_de_tu.json`; names starting with `_` are ignored). `run.mjs` (`v3SetEntries`) generates the job `chr_v3_<set>_<gender>` and passes flags: `--bind-a` (when `bindA` includes that gender). **`--keep-original`, `--split-cloth`, `--c2` (and `--tris`) sit in the same `bindA` branch**: they are passed only for a gender listed in `bindA`; setting `keepOriginal`/`splitCloth`/`c2`/`tris` for a gender not in `bindA` (e.g. male when `bindA` is `["nu"]`) still runs the job but **does not keep the original, does not split, and does not warn**. To enable a gender, add it to `bindA`. A worked example: the female Tinh Khuyết file `tinh_khuyet.json`.

## Config blocks
| Key | Meaning |
|---|---|
| `raw`, `height`, `bindA` | source GLB (`{g}` = nam/nu), height in m per gender, which gender uses A-bind (`["nu"]`) |
| `keepOriginal`, `splitCloth` | original LOD0; split off the `_oldsleeve` extra mesh (the client uses it only when trying `?cloth`) |
| `groups`, `robe`, `sleeve`, `limbs` | skirt/hair/tassel springs, front/back skirt weights, sleeve veil (geodesic), forearm springs (numbers as fractions of height) |
| `anatomy` | anatomy landmarks in m (model 1.7 tall): `shoulderDz` (lowered shoulder), `shoulderX`, `ankleX` (ankle inset), `spine3Z` (lowers `spine_03`), `smoothIters`/`smoothAlpha` (edge-graph smoothing), `finalSmooth` |
| `c2` | mesh split (below) |

## Anatomy landmarks
`--auto` estimates from Mannequin 8-head proportions; big-head/crowned models get shoulders ~12 cm off, ankles ~8 cm, and a `spine_03→neck_01` span of 5 cm instead of ~18 cm. Procedure: build → bone-over-mesh image (front and side, measure in cm) → set `anatomy` → rebuild. Tuning landmarks does not cut cloth errors enough (Idle 3.3% → 1.6%); the side mask + smoothing + mesh split are mandatory.

## `c2` block (defaults in the `chr_v3_c2.py` script, overridden by JSON)
| Key | Default | Notes |
|---|---|---|
| `lavLum` | 0.42 | minimum texel brightness of the veil (with B > G + 0.06) |
| `veilX`, `armKeep` | 0.12; 0.045 | the veil lies farther than `veilX` from the body axis and farther than `armKeep` from the arm axis (fraction of the 1.7 m height) |
| `veilXLow`, `veilZLow` | 0.20; 0.9 | below `veilZLow` anything beyond `veilXLow` is veil (lavender hem mixed with gold lace) |
| `waistZ` | 0.96 | above is torso, below is skirt (front/back by the hip's y) |
| `legR`, `legZ` | 0.065; 0.30 | legs/boots: within this radius around shin/foot and below this height |
| `seamTie` | 0.3 | weight blend of the two copies at the cut |
| `veilStrips`, `veilLinks` | 3; 2 | extra veil bone chains per side (keep total bones ≤ 128) |
| `veilParent`, `veilChain`, `veilPelvis`, `veilArmR`, `veilTop`, `veilHem` | `pelvis`; 0.45; 0.7; 0.10; 1.05; 0.08 | chain parent, weight share to the chain, share to the hips, arm influence radius, upper/lower veil marks |
| `skirtThighK` | 0.5 | fraction kept of skirt weight following thigh/shin/foot |
| `smooth` | 12 | per-region smoothing iterations |
| `armTube`, `legTube` | false | arm/leg tubes of the under-robe body (they poke out of the cloth) |
| `underScale`, `underColor` | 0.85; `[0.25,0.20,0.34]` | torso tube size; base texel colour (takes the UV of a vertex whose texel is close to this colour) |

Try values without editing files: env var `C2_JSON='{"seamTie":0}'` (merged over the `c2` block); `C2_DUMP2=<file.npz>` writes positions, region labels and weights so you can draw the partition image with numpy/matplotlib (run that Python **outside** any folder holding a file whose name clashes with a standard-library module such as `inspect.py`).

## Order inside `chr_v3.py` (worth knowing when editing)
1. Import template + model, KEEP: no welding/decimation. 2. Skeleton frame F from the landmarks, distance weights + side mask + 40 smoothing iterations. 3. A-bind: keep the A mesh, place the skeleton by the mesh. 4. Game bones, twist, springs (`groups`, `robe`, `sleeve`, `limbs`). 5. **The C2 stage is inserted right before creating vertex groups** (after springs, before `finalSmooth`): after it every per-vertex array (`W`, `VP`, `adj`, `RIGID`, `SLEEVE`, `TEXEL`) has been rebuilt for the new mesh. 6. Vertex groups + export; patch bone-node rest angles to the template.

## Checks after a build
- The log has `C2 bridging edges after cut: {… 0 …}` (the Vietnamese log line `C2 cạnh cầu nối sau cắt`), `C2 xong` (done), `xuất … bones ≤ 128` (export).
- `Traceback` = error; `run.mjs` still exits 0.
- Preservation proof: compare the set of (position×1000, UV×1000) of the original mesh with every mesh of the resulting GLB (except LODs): a few dozen missing from rounding at most; faces = original + 2 × (number of under-robe body cells). Before/after images from the same camera, **drop the Armature modifier** when building still images (bone nodes are patched back to template rest angles, so importing into Blender looks distorted).
