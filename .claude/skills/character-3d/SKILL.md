---
name: character-3d
description: "Player-character pipeline for Đạp Thiên Lộ - the three Tripo low-poly models (Kiếm tu male/female, Lâm Thồn) and their one shared 37-clip library: Tripo text_to_motion → retarget onto the rig → KT_EXTRA_CLIPS → pnpm chr:build → acceptance gates → Diễn Võ checks. Use when adding or fixing a player clip, a skill's clip mapping (SKILL_CLIP_BORROW), the sword on back/hand, direction locomotion, or a player model."
---

# Player characters (Tripo models + one clip library)

SSOT: `docs/handbook/nhan-vat.md` (Vietnamese). Read it before touching player models or clips. Works with `blender-pipeline` (asset optimise, KTX2, validate), `tsl-shaders-vfx` (skill FX timed to `hitAt`), `perf-budget`, `playtest`.

## What exists
- **Three models**, 78-bone Tripo biped rigs, ~5k triangles each, 3 × 2048² KTX2 textures: `chr_kiem_tu_nam` (`HeroKey` `m`), `chr_kiem_tu_nu` (`f`), `chr_lam_thon` (`lt`). Lâm Thồn is only a model (unlocked at level 30, `IDLE_MODELS`) on the single path `kiem_tu`: same skills, same clips.
- **One clip set**: three libraries `anim_kiem_tu_nam`, `anim_kiem_tu_nu`, `anim_lam_thon`, each with exactly the same 37 clip names (each rig has its own bone frames, so each model gets its own retargeted copy). Names are `<group>_<name>` (`base_`, `atk_`, `move_`, `skill_`, `ult_`, `react_`, `cue_`). 5 clips are shared ("chung", retargeted from the donor rig `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/rig_v04.glb` via `tools/asset-pipeline/data/chr-clips.json`), 32 are Kiếm tu's own Tripo clips (`KT_EXTRA_CLIPS`; female has her own `base_idle` in `NU_EXTRA_CLIPS`).
- **Client**: `apps/client/src/game/character/heroModels.ts` (`HERO_MODELS`, `HERO_LIBS`, `heroKeyOf`, `HeroPlayers`, `PlayerSkins`, `templateOf`, `clipMapOf`), `heroClips.json` (generated: duration, `hitAt`, `refSpeed`, `steps`, `own`, sword cues), `skillClips.ts` (`BASIC_MOVES`, `DASH_CLIP`, `ULT_CLIP`, `SKILL_CLIP_DEFAULT`, `SKILL_CLIP_BORROW`, `DIR_LOCO_CLIPS`, `TURN_CLIPS`), `idleClips.ts` (battle event → clip), `game/idle/clipApi.ts` (`castClipOf`). Every animation is a Tripo clip; there are no IK-baked poses, outfits, dye or wardrobe.
- **Look**: original Tripo material (metalness 0, roughness ≥ 0.8, flat shading, rim light); no ink outline on characters. Kiếm tu holds the procedural Long Uyên sword, Lâm Thồn the procedural jian (bone `dtl_sword` on Spine02; fingers are closed around the grip in code because Tripo hands have no finger channels).

## Adding or replacing a clip
1. **Ask the user before any Tripo call** (text_to_motion and retarget cost credits; results are not deterministic, every rerun is paid). Prompts, segment plans and Codex key-frame sheets: `docs/prompts/kiem-tu-anim.md`, `tools/codex-assets/motions.json`.
2. Tripo Studio MCP: `tripo_text_to_motion` (stable idempotency key `dtl-kt-<clip>-v01`) → `tripo_retarget_model` onto the Kiếm tu male rig model (female-only motion: the female rig, id in `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nu/tripo/lp_tasks.txt`). Download to `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/clips/<file>.glb` (female: `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nu/tripo/clips/`), record the task id in `<DTL_ASSET_SOURCE>/3d/nhan-vat/chr_kiem_tu_nam/tripo/clips/tasks.txt`. The source tree only grows; never overwrite, move rejected takes to `<DTL_ASSET_SOURCE>/luu-tru/nhan-vat/` with a row in `_nhat-ky-sap-xep.csv`.
3. Declare it in `tools/asset-pipeline/src/chr-build.ts`: `KT_EXTRA_CLIPS` entry (`file`, `from`/`to`, `noRoot`, `hitMin`/`hitMax`, `rate`, `unYaw`, `leadFrom`/`leadSec`), plus `HIT_CLIPS`, `TWO_HAND_HITS` (peak on the left hand), `LOOP_CLIPS`, `KT_SWORD_CUES` as needed. A clip that replaces an existing role uses exactly the shared clip's name.
4. `pnpm chr:build` (models + three libraries + `heroClips.json`). Read the report: measured `hitAt`, loop seam, G-khớp per own clip. Trim `from`/`to` until the measured hit frame equals the skill's simulation `hitAt` ± 1/30 s at rate 1. The pipeline exports the clip to all three libraries and **fails if the libraries' clip lists differ** (`clipSetErrors`).
5. `pnpm assets:optimize --only <id>` for the six ids, `pnpm assets:push`, commit `heroClips.json` + `manifest.json` + `assets/asset-lock.json` (push rewrites the lock from what is on disk: keep only your own lines).
6. Client: for a skill, change exactly ONE line of `SKILL_CLIP_BORROW`; base/react/cue roles need no code (same name replaces in the library).

## Pipeline facts that bite
- Tripo rigs face +X at bind; `bakeFacing` (`chr-tripo-facing.ts`) turns the root −90° about Y for model and library alike. Own-clip source rigs must be loaded with `loadSource(doc, TRIPO_FACE_DEG)`; without it every bend/swing rotates about the wrong axis ("deformed" clips).
- Hip translation of own clips is scaled by the world hip-height ratio (`hipWorldRatio`): Tripo keeps height in `BoneRoot`, the local ratio is noise and makes the female / Lâm Thồn sink through the floor when lying or sitting. Shared clips still use the old local ratio (known, separate PR).
- `noRoot` locks horizontal Hip drift to frame t = 0 of the SOURCE clip, not of the cut window.
- Loop clips are closed (last 25% slides to frame 0); `refSpeed` = grounded-foot speed; play rate = speed / `refSpeed`, capped at 2.2 in `states.ts`.
- `pnpm chr:build -- --list` lists distinct donor clips (bit-identical `.001` copies merged) with name hints from `PROMPT_PREFIX`.

## Acceptance gates (every clip PR)
| Gate | Check | Pass |
|---|---|---|
| G-nhịp | `heroClips.json`, `clipApi.test.ts`, `idleClips.test.ts` | clip hit frame − skill `hitAt` ≤ 1/30 s on every model; `castClipOf().rate` 1.00 ± 0.05 |
| G-khớp | `chr:build` report + Diễn Võ Inspector | mean bone deviation of first/last frame vs `base_guard` ≤ 15°; loop Hip seam ≤ 5° |
| Clip set | `clipSetErrors`, `chr-build-clipset.test.ts` | three libraries, same 37 names, no duplicates |
| Hip scale | `chr-retarget.test.ts`, 8-frame strip in Diễn Võ | nobody sinks into the floor on `react_knockdown` / `react_getup` / `react_death` |
| Height | `pnpm assets:validate --only <id>` | raw ↔ build height within 1% at rest and at clip start/middle/end |
| G-ngắm | `pnpm shots dienvo --suite` | foot drift / lean not worse than baseline (`REGRESS_TOL`) |
| G-hình | peak frame at the diagonal 720p camera, `pnpm shots idlestage --playclip <clip>`, `pnpm shots ktstage` | readable arm/sword/strike direction, no sword through the body, no visible foot slide |
| Clean | console, `pnpm test` (area), `pnpm typecheck`, `pnpm lint` | 0 errors |

## Diễn Võ Trường checks (`/dienvo`, `pnpm dev` only)
- **Clip view** (`sel=clip:<name>`, `__dienvo.pick.clip`): the three models side by side on one playhead (`ClipLab`), hit/foot-contact marks, blend two clips, reverse, frame step. Review an 8-frame strip of every new clip on all three models.
- **Clip catalogue**: Inspector + Library list all 37 clips per model (`game/dienvo/clipCatalog.ts`).
- **Gait room** (action / horde mode): `__dienvo.loco.runAll()` measures foot drift, lean, chest/blade vs target on deterministic scripts; A/B any `anim.*` knob (e.g. `anim.dirLoco`, default on) with the A/B rig (`__dienvo.run.locoAb`).
- **Layers**: toggle each post-mixer layer (`ANIM_LAYER_IDS`: ground, footPin, hipDrop, twist, spring, body, lean, chest) to separate clip defects from code-layer defects.
Details: `docs/handbook/dien-vo-truong.md` section "Mô-đun Nhân vật".

## Readability rules (diagonal camera)
- Silhouette first: at the diagonal 720p camera the peak frame must still show arm, sword and strike direction.
- Anticipation → peak → recovery; the clip's `hitAt` coincides with the skill's `hitAt` and FX timeline time 0.
- No foot sliding, no blade through the body; secondary motion comes from springs (`overlap.ts`), not cloth simulation.
- Budget: total CPU < 8 ms/frame; measure the `anim` entry of `FrameBudget` before/after (standing and running).

Proportion and face/limb review checklists: `.claude/skills/character-3d/references/weights-proportions.md`.
