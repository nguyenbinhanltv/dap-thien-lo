# LOD and collision shapes in Blender

Ideas adapted from `lod-pipeline`, `asset-optimization` and `collision-proxy` (blender-skills, MIT, see `assets/LICENSES.md`), taking only what fits the project. Do **not** apply Unreal-style `LOD0/UCX_` names; the project has its own mechanism.

## LOD

LODs are **not** built by hand in Blender: `tools/asset-pipeline/src/optimize.ts` creates LOD1/LOD2 with `simplify` using `lods[].ratio` and `maxTriangles` of the class in `assets/budgets.json` (e.g. `player_v3_hi`: LOD1 ≤ 24,000, LOD2 ≤ 8,000). The modeller's job is to make LOD0 **easy to simplify**:

- **Protect the silhouette before discussing triangle counts.** Remove excess detail at the source (hidden inner faces, tiny bevels, screws/greeble smaller than a few cm out of view) instead of hoping `simplify` picks right.
- After optimising, **rotate 360° against LOD0** (asset viewer `viewer=asset`, or `pnpm shots asset --ids <id>`): if the object loses identity at the LOD switch distance, fix the source or set a different `budgetClass`/ratio; do not just squeeze harder.
- **Same material slot count and order at every LOD**; keep attributes the shader needs (UV, vertex colour). Losing skin/`JOINTS_0`/`WEIGHTS_0` on a LOD is an error (validate blocks it).
- Skinned meshes: **no quantize**, no heavy decimation around the head/hands (`character-3d` sections 2 and 8).
- Far trees/rocks: use impostors (`tools/blender/bake_impostor.py`, `pnpm assets:impostor`), no geometric LOD3. Foliage drops triangles faster than hard surfaces; flat hard surfaces hold silhouette better when handled per plane.
- Many repeats (tiles, columns, steps, lanterns): build one piece and **instance it** in the client (`propScatter`, the `thien_cong_kit.py` kit), never duplicate geometry into one big GLB.

Common mistakes: blind decimation until unrecognisable; LODs with different material slot counts; a LOD without the UV/vertex colour the shader needs.

## Collision shapes (COL-1)

Collision shapes are generated from the optimised GLB along two **different** paths:

- **Library props** (`prop_*`, `pnpm colliders:lib`, `collider.ts`): the **only path that reads `COL_*` nodes**.
- **Architecture** (`arch_*`, `colliders:arch (removed in D4)`, archcollider CLI (removed in D4)): **discards** every `COL_*` node and generates boxes from the visible LOD0 triangles. Placing `COL_*` in an architecture GLB **has no effect**; to change collision, change the visible geometry or the `colliders:arch` parameters (`--cell`, `--shift`, `--place`...).

The rest of this section (the `COL_*` table and rules 1–5) **applies to library props only**. For a prop, from Blender you only need to **place a mesh block (box/cylinder mesh, scale applied) with the right name, never an Empty** when a shape inferred from the bounding box is not enough. `colShapes()` in `tools/asset-pipeline/src/collider.ts` ignores `COL_*` nodes without a mesh (an Empty exports a mesh-less node that is silently dropped, so the collider falls back to auto-inference) and takes the shape from the mesh bounding box:

| Node name in the GLB | Shape | Notes |
| --- | --- | --- |
| `COL_box_*` | box (bounding box of the mesh node) | box rotates with yaw; its top can be stood on |
| `COL_cyl_*` | cylinder | round columns, tree trunks |
| `COL_ramp_*` | box sloped along local z (low at −z, high at +z) | bridges, ladders, ramps |

`COL_*` nodes ship with the asset **but are not drawn**; the optimise step removes them from the scene. Without `COL_*` nodes `collider.ts` infers (tree = trunk cylinder ~60% tall with a pass-through canopy, objects < 0.6 m ignored...); things that must be walk-through are marked `"none"` in `packages/content/data/colliders/overrides.json`. Note: the Sandbox rooms use these collider tables; the removed open-world maps no longer need new collision work.

Rules adapted from `collision-proxy`, applied to COL-1 **for props** (architecture: only rules 5–6, and collision follows the visible geometry):

1. **Few simple shapes beat one complex mesh.** Recipes (check `COL_*` against them): chest = 1 box; chair/table = top + a few legs; stairs = one box per step or one `COL_ramp_*` (max step-up `STEP_UP` 0.5 m); column = `COL_cyl_*`; gate/pavilion = a box per column + a beam high enough for a person to walk under.
2. **Never use the display mesh as the collision shape.** A solid block you cannot pass is left to auto-inference; hollow/curved blocks need a hand-made shape.
3. **Pull in a few cm** where players tend to snag (wall corners, narrow gaps) so they slide past instead of sticking.
4. The shape must be closed (no holes), scale applied, **origin equal to the display mesh origin**.
5. No "invisible walls" bigger than the visible model; sword-flight passes through canopies (`fly: 'pass'`), architecture blocks (`block`).
6. Verify with `pnpm colliders:lib --check`/`colliders:arch --check` (the anti-drift test in `archcollider.test.ts`) and `pnpm map:report` (scans for snags/fall-through), not by eye alone.
