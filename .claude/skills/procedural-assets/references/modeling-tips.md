# Modelling tips: architecture, hard surface, organic, procedural

Ideas adapted from `hard-surface`, `procedural-modeling` and `sculpting` (blender-skills, MIT, see `assets/LICENSES.md`), rewritten for this project: headless bpy scripts via `tools/blender/run.mjs`, no GUI, no Blender MCP, no mandatory Geometry Nodes (the current kit uses plain bpy/bmesh with seeds).

## Build, sculpt or bake?

| Job | How it is done here |
| --- | --- |
| Architecture, steps, columns, roofs, plinths | **Procedural build** (bpy), following the modular kit (`thien_cong_kit.py`) |
| Large readable organic forms (statues, roots, cracked rock) | One-piece procedural build (section "Organic" below), or Tripo when detailed faces/hands are needed |
| Characters, monsters, bosses, detailed props | Tripo (`docs/tripo-runbook.md`); **no hand sculpting, no in-game sculpt** |
| Fine detail (cracks, wear, pores) | texture/normal map (`render/` TSL), never extra triangles |
| Flat objects far from view | impostor or drop entirely; add no geometry |

From `sculpting`: high-frequency detail should **move to texture** (baked normal), not geometry; dyntopo is never the final mesh; every detail must suit the **camera distance** (the play camera is far, so an engraving under a few cm is wasted).

## Architecture and hard surface (classical Chinese style)

The "manufacturing logic" of sci-fi hard surface becomes **classical structural logic**: every cut sits where it really would (column-beam joints, bracket sets "đấu củng", steps, mortises, tile overlaps); never decorate with panels for looks.

- **Tier order**: (1) primary mass, silhouette readable from afar; (2) cut rhythm (ridges, steps, recesses, chamfers); (3) small detail (tiles, nails, motifs); (4) micro detail left to textures. Check the silhouette every **45°** around the object.
- **Break 90° corners**: use chamfers/bevels or tubes instead of bare boxes. Bevel by tier, **not uniformly over the whole mesh**: main edges 0.5–2 cm for human-sized objects, grooves 0.1–0.3 cm, micro left to the normal map. Scale to the asset's metre size.
- **Modifier order**: Mirror → Boolean → Bevel → Weighted Normal (a bevel before a boolean gets destroyed by the boolean). Keep modifiers live while building, **apply them all on export**.
- **Boolean**: use the exact solver; cutters are named (`cutter_<feature>`), extend past both ends of the cut object, have scale applied, and live in their own **non-exported** collection; combine several cutters with one Union, then Difference. Avoid booleans on curved faces that are not subdivided enough. Common faults: coincident faces (z-fighting) → weld vertices; missing faces → cutter does not pass through / flipped normals; shading streaks → Weighted Normal + mark sharp edges.
- **Sharp edges**: mark sharp edges or bevel weights; Weighted Normal with Keep Sharp (~30°). The auto-smooth API changed between Blender versions (the machine uses 5.3): check an attribute exists before assigning, never hard-code.
- **Repeated pieces (tiles, nails, railings)**: build one sample piece and **multiply by instance/array**; do not model each uniquely (except the hero piece). Scatter nails/motifs **rotated about the face normal**, dense where the play camera looks close, off at low LOD. Greeble must not take most of the triangles.
- Budget: the 76 sect kit pieces exist; before adding a new piece check the total triangles of `arch_*` in `assets/budgets.json` before adding small detail.

## One-piece organic forms (no glued primitives)

Taken from the Thiên Khuyết statue work (the script was removed with the map; the lesson stays) and `reference-match.md` of skill `blender-pipeline`:

- Arms, legs, fingers, roots, ribbons: **one continuous mesh** swept along a curve (Catmull-Rom/Bezier) with radius varying along it; round or broken-flat ends with noise. **Every tube has a closed hemispherical cap**, never show gaps between segments.
- Large masses from a fine-enough sphere/ellipsoid, then **displace vertices with multi-octave noise** (large → small, same seed); deep hollows where shadow is wanted (eye sockets, cloth folds), ridges where light is wanted.
- Weathering: vary colour by height/slope/curvature (lighter peaks, darker hollows) in vertex colour or shader; add no triangles.
- Always check at the **play distance** with `pnpm shots`, never by close-up inspection in Blender.

## Controlled procedurals (seed, bounds, realisation)

- **Explicit seed** for all noise/randomness (the skill's general rule); never unseeded `random`.
- **Test the bounds**: min/max of size, density, noise; and at least three seeds (e.g. 0, 42, 9999) to prove repeatability and that no seed is broken.
- Write the **valid parameter range** in the script docstring (min/max/default) and the triangle count at both bounds.
- **Realise** (apply modifiers, realise instances) before GLB export; then `pnpm assets:build` and QA (`blender-pipeline/references/qa-checklist.md`).
- Plan UVs for procedural output (prefix, trim sheet, or triplanar in the shader) before writing the generator; UV is not something to do afterwards.
- Each variant is an asset with its own id or a `meta.json` parameter; no "infinite variants" without measuring performance and draw calls.
- Zone-scattered rocks/cliffs: coordinate with `propScatter.ts` (density by region) instead of building one giant scene.
