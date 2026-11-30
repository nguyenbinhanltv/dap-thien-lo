# "Match the reference image" loop (headless)

Use when the user supplies a concept/multiview/sample image and wants the asset to **look like the image**, especially organic objects or anything with a face/hands/statue (a deity statue, a head, a relief). The goal is **converging by eye, round by round**, not pixel matching.

> Origin lesson: the Thiên Khuyết (Heaven's Gate) deity statue was built by gluing primitives (boxes, tubes, spheres) over many versions and the face still did not read from 100–200 m (the old map was removed in X5; history in git). Two things saved it: (1) **measure from a fixed camera at the real play distance** instead of inspecting up close in Blender; (2) build **one continuous mass** (a single mesh swept along a curve, round ends/closed hemispherical caps) instead of joining loose tubes. The loop below turns both into a procedure.

Ideas adapted from `reference-image-match` + `visual-match-checklist` (blender-skills, MIT, see `assets/LICENSES.md`), rewritten for project conventions (headless bpy via `tools/blender/run.mjs`, no GUI operations, no Blender MCP).

## Rules

1. **Write the image analysis before building anything** (table below). No analysis, no start.
2. **Match the camera first**: a wrong frame makes every later round look wrong.
3. Build **three tiers, large to small**: silhouette/proportion → planes and cut rhythm (ridges, steps, recesses, chamfers) → small detail and identity features (motifs, crown, fingers). Do not start a tier before the previous one is done. A bare 90° box means tier 2 is missing.
4. **Capture a comparison after every tier**, not all at the end.
5. **At most 3 rounds** per target. If after 3 rounds "readable at play distance" is still Miss, **change the design** (pose, angle, feature proportion) and tell the user; do not keep grinding (the fallen-forward statue is the example).
6. Edit in place when a source script exists (`tools/blender/*.py`): add/adjust by parameter, do not rewrite from scratch unless the user asks.

## Step 0: image analysis (write it out, short)

| Item | What to write |
| --- | --- |
| Subject | asset type, which way is "front", role (hero/backdrop) |
| Silhouette | major masses, slender/wide, protruding points |
| Proportions | length:width:height; for people/statues use "head units" (see `character-3d/references/weights-proportions.md`) |
| Camera | angle (3/4, level, low, top-down), lens (wide/normal/tele), % of frame the subject fills |
| Lighting | key direction, fill, rim light, ambient colour |
| Material | stone/metal/wood/cloth/skin; rough–glossy; weathering level |
| Colour | 5–8 hex codes, checked against `assets/palette.json` and the mood in `docs/art-bible.md` section 4 (default Thủy Mặc: `docs/handbook/hand-painted-standard.md`) |
| Identity features | things whose absence makes it "the wrong person" (face, crown, hairpin, motifs) |
| Emotion | majestic, desolate, serene... |

## Step 1: match the camera (headless)

Use the **same camera format as `shots`**: `{ name, eye:[x,y,z], at:[x,y,z], fov }` (game world coordinates, Y up, vertical fov). One declaration serves both places: Blender (the build image) and in game (`__game.freeCam`, only works when the URL has `?debug=1`; always add `?mute=1`).

Converting to Blender (glTF import maps game `(x, y, z)` → Blender `(x, -z, y)`):

```python
import math, bpy
from mathutils import Vector

def game_to_bl(p):                    # game (x,y,z) → Blender
    return Vector((p[0], -p[2], p[1]))

def make_cam(eye, at, fov_deg, aspect_w=16, aspect_h=9):
    cam = bpy.data.cameras.new('cam')
    cam.sensor_fit = 'VERTICAL'       # the game's fov is VERTICAL
    cam.sensor_height = 24.0
    cam.lens = 12.0 / math.tan(math.radians(fov_deg) / 2)
    ob = bpy.data.objects.new('cam', cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = game_to_bl(eye)
    d = game_to_bl(at) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob
```

If the reference frame is not 16:9, state `--size` and crop the reference to the same ratio. If the reference gives only a general viewpoint (no numbers), try 3 lenses (28/40/60 mm equivalent) and pick the framing where the subject's frame % is closest; record the choice in the analysis.

Lighting and render setup: reuse `tools/blender/thien_cong_preview.py` (Cycles CPU, few samples, no GPU needed). There is no dedicated `refmatch` script: when needed, add `tools/blender/refmatch.py` (taking `--glb`, `--views <json>`, `--out`) and a matching job; do not paste loose commands into the skill.

## Step 2: comparison captures

Each round produces **three images**:

1. **The build image** at the exact camera (Blender), and the **in-game image** at the same camera (`pnpm shots <scenario> --out <absolute dir>`; add the view to an existing scenario such as `chrv4`/`asset`/`sbxdirect`, or a new one under `tools/perf/src/scenarios/`, never a loose capture script). The Blender image is for fast iteration; the in-game image is the final evidence (fog, mood and bloom change how it reads).
2. **A side-by-side composite**: reference | build | outline overlay (silhouettes of the two on contrasting backgrounds). Compose with numpy inside the bpy script (Blender ships numpy) or Pillow if available.
3. **Silhouette metric** (if the reference can be background-separated): IoU of the two masks. Only for tracking the trend between rounds, **not** a pass criterion; the pass criterion is the scoring table below.

Images for the human reviewer go to the session artifacts, not the repo (`docs/<topic>/README.md` holds notes only).

## Step 3: score and list the gaps

Score each item **Match / Close / Miss**; pass at ≥ 8/10 items Match or Close and no Miss in items 1–2.

| # | Item | Ask |
| --- | --- | --- |
| 1 | Camera/frame | same direction, same angle, subject fills a similar %? |
| 2 | Silhouette/proportions | major masses in the right place, nothing missing/extra versus the image? |
| 3 | **Readable at play distance** | from 100–200 m (or the real play camera distance) are the main features (face, hands, crown) still recognisable? |
| 4 | Depth | ridges, steps, recesses; chamfers/cylinders breaking 90° where the image has them? |
| 5 | Detail density | the same scale as the image (not empty, not noisy)? |
| 6 | Material | light–dark value range, rough/glossy right for the type? |
| 7 | Colour | matches the mood palette, nothing blown to white? |
| 8 | Lighting | key direction right, shadows not pitch black unless the image is? |
| 9 | Identity features | every "identity feature" in the analysis is present? |
| 10 | Budget | triangles/draw calls/texture within `assets/budgets.json`? |

Each Miss gets **one** concrete fix, at most 5 items, in the order of the items above (camera first, micro last).

**Automatic fail, fix before submitting**: the camera looks at the wrong face/direction; the subject is too small in frame; an emissive part whitens the whole body (shared emissive material); a joining piece "floats" off the surface; the mesh shows gaps between loose tubes.

## Building organic forms without glued primitives

(More detail in `procedural-assets/references/modeling-tips.md`.)

- Limbs, fingers, tails, ribbons: **one continuous mesh** swept along a curve (Catmull-Rom or Bezier) with radius varying along it; ends are closed round caps or a noisy broken face. Never join tubes with spheres.
- Face/head: skull mass → eye-socket hollows → brow ridge → nose bridge → lips with **a few low-frequency noisy displacements** on a fine-enough sphere, judged from a far angle, not up close.
- Each identity feature (crown, hairpin, ring) is its own named piece attached to the surface (not dropped to the origin).
- Every generator takes a seed; never commit a generated asset without its script + seed (general rule of `procedural-assets`).
