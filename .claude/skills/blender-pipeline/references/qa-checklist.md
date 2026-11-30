# Asset QA checklist before export

Run it after modelling and **before** `pnpm assets:build`/PR. Measurable parts are already in `pnpm assets:validate` (see `tools/asset-pipeline/src/validate.ts`, marked below); the rest is manual review and images. End with a **clear verdict** (SHIP / SHIP WITH NOTES / NO SHIP).

Ideas adapted from `qa-review`, `asset-optimization`, `lod-pipeline`, `collision-proxy` (blender-skills, MIT, see `assets/LICENSES.md`), rewritten for project conventions.

## 1. Geometry (inside the bpy script, before export)

| Check | How | Automatic in validate? |
| --- | --- | --- |
| LOD0 triangles within the budget class | `assets/budgets.json` (class derived from the id prefix) | yes |
| Scale/rotation applied (scale 1,1,1) | `transform_apply` before export | partly (raw/build height differing > 1%) |
| Origin at the feet, 1 unit = 1 m, Y up | `export_yup` | height |
| Non-manifold edges, stray inner faces, loose vertices | bmesh (sample below) | no |
| Duplicate vertices (weld) | `remove_doubles` with a small distance; **do not weld** Tripo's original mesh (`character-3d` section 2) | no |
| Normals face outward, none flipped | `recalc_face_normals`; look for abnormal dark faces in the images | no |
| Node/mesh/material names without diacritics or spaces | `blender-pipeline` convention | warning |
| Live modifiers (mirror, boolean, bevel...) | apply all before export unless deliberate | no |

Quick audit snippet (paste into a job script, **no standalone file yet**):

```python
import bmesh, bpy
def audit(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    nm = sum(1 for e in bm.edges if not e.is_manifold)
    loose = sum(1 for v in bm.verts if not v.link_edges)
    ngons = sum(1 for f in bm.faces if len(f.verts) > 4)
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    bm.free()
    return dict(name=ob.name, tris=tris, nonmanifold=nm, loose=loose, ngons=ngons,
                scale=tuple(round(s, 4) for s in ob.scale), mats=len(ob.material_slots))
```

Non-manifold on **deliberately open** objects (leaves, flags, veils, single-sided planes) is acceptable; record the reason in the verdict. A solid closed block that is open is a blocker.

## 2. UV and textures

- UV packing efficiency > 75% for self-built assets (Tripo assets keep their original UV, do not force it).
- Even texel density across parts of one asset (compare with a checker-grid image), especially face and hands versus the body.
- No unintended UV overlap (deliberate mirrored symmetry is fine).
- Textures per budget class and KTX2 (`blender-pipeline` step 2); validate already blocks budget overruns.

## 3. Materials and draw calls

- **Material count = draw calls per piece**: merge duplicate materials, share atlas/trim sheets where possible (whole-scene budget < 300 draw calls, `CLAUDE.md`).
- No empty/unused slots. Every LOD has the same slot order.
- **Emissive parts are per-object materials**; never share one structural material where the glow must flicker or change intensity (changing it once whitens the whole body). Flicker belongs in a shader/client side, not by flipping `emission` on a shared material.
- Colours come from `assets/palette.json`; the default Thủy Mặc look uses the hand-painted palette (`docs/handbook/hand-painted-standard.md`, `pnpm sbx:check`); no red/orange outside enemy telegraphs.

## 4. Organisation and export

- Asset name uses the type prefix (`chr_`, `mon_`, `prop_`, `arch_`...); `assets/source/<type>/<id>/meta.json` exists and a row in `assets/LICENSES.md`.
- Collision shapes (if needed) follow the project's **COL-1** system, not Unreal's UCX: see `lod-collision.md`.
- Custom properties the game needs (`extras`) are present; build-only nodes (boolean cutters, helpers, cameras, lights) do not leak into the GLB.
- Build result: **grep `Traceback` in the log** (run.mjs still returns 0 when a script fails and keeps the old asset, `character-3d` section 7).

## 5. Required images

| # | Image | When |
| --- | --- | --- |
| 1 | Main 3/4 (front) | always |
| 2 | Opposite 3/4 or back | always |
| 3 | Side profile, or straight views at every 45° | when proportions matter; check the silhouette at each 45° |
| 4 | Wireframe or triangle-density image | optional, useful when over budget |
| 5 | **At the play distance in game** (`pnpm shots ...` or the asset viewer `?mute=1&viewer=asset`) | always: a close-up Blender render proves nothing about how it reads in game |
| 6 | Versus the reference image | when a reference exists (`reference-match.md`) |

The asset viewer has a 1.7 m reference person for scale.

## 6. Severity

| Level | Meaning | Example |
| --- | --- | --- |
| Blocker | cannot enter the game | wrong scale/orientation, broken normals, far over budget, missing LICENSES/meta, LOD lost skin |
| Major | reads poorly, easy to see | wrong silhouette, wrong origin, visible gaps, distorted face/hands |
| Minor | polish | non-standard name, small shading mismatch |
| Note | optional | polish ideas |

## 7. Verdict template (paste into the PR description)

```markdown
## QA: <asset id>
**Result:** SHIP / SHIP WITH NOTES / NO SHIP
**Budget:** <triangles LOD0/1/2, textures, bones> versus class `<class>`
**Images:** <angles captured, and whether there is one at the play distance>
**Blocker:** ...
**Major:** ...
**Minor:** ...
**Re-check after:** <which changes need re-verification>
```

Rules: never stamp SHIP on visual work without images; after every fix re-verify before changing the verdict; over budget without the user's permission is not SHIP (`perf-budget`: never lower thresholds to pass).
