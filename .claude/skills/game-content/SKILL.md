---
name: game-content
description: "Add and balance game content for Đạp Thiên Lộ as data in packages/content (realms per Tiên Nghịch, monsters, skills, items, idle stages/bosses/tactics, glossary) and run the idle balance simulators. Use when creating or editing content, stat formulas, or any player-facing text. Display text in the game stays Vietnamese."
---

# Content and balance

Current state (2026-12): the game is an idle auto-battler (SSOT `docs/handbook/idle-design.md`) plus the client-only test lab (`?idle=mock&lab=…`). Quests, NPCs, chapters, dungeons (bí cảnh), maps and the party system were removed (archive branch `archive/mmorpg-2026-11-30`, old design docs in `docs/archive/mmorpg/`); do not add them back.

**Language rule:** these instructions are English, but every string shown to players is Vietnamese with full diacritics, classical-leaning but readable tone, living in `packages/content/data/i18n/vi.json` / `vi.ui.json` (never hard-coded in components).

## Where data lives

```
packages/content/data/
  glossary.json      canonical terms: realms, stats, item types (vi + i18n key)
  realms.json        realm ladder, cultivation needed, base stats, unlocked skills
  paths.json         cultivation paths (hướng tu)    origins.json  Bản Nguyên + five-element roots
  methods.json       công pháp                        skills.json   skills
  monsters.json      monsters (NO drops/gold: client bundle)   loot.json   drop tables + gold (server only, via @dtl/content/loot)
  items.json  itemsources.json  artifacts.json  alchemy.json  recipes.json  equipment/ (templates, sets, setItems, forge, qualities, affixes, slots, outfits)
  idle/              blueprints.json  bosses.json  ores.json  stages.json  tactics.json   (idle game: Ải stages, Ải Chủ, ore, Đồ Phổ, Pháp Lệnh)
  levels/*.json      stage level (dien_vo_v2) + terrain/colliders still used by the idle stage; fx/ VFX timelines; poses/ IK poses
  i18n/vi.json, vi.ui.json   display strings
```

- Code in `packages/content/src/`: `check.ts` (+ `checkparts/`, validates by code, no zod schema), `idle*.ts` (generators, balance, progression, PvP, sect, companion), `lore.ts` (`BANNED_NAMES`), `loot.ts`. `pnpm content:check` also runs `icons:check` and `i18n:orphans`. Run it after every change.
- Ids: `snake_case`, no diacritics, with a prefix (`mon_soi_xam`, `skl_kiem_khi_tram`, `itm_truc_co_dan`). Never rename a released id; change the display name through i18n.
- Idle generated data (`stages.json`, `bosses.json`, `tactics.json`...) comes from `pnpm idle:gen`; edit the generator/table in `idle*.ts` and regenerate rather than hand-editing.

## Realm ladder (after Tiên Nghịch)

| Step | Realm | Status |
| --- | --- | --- |
| 1 | Ngưng Khí (levels 1–15, Qi Condensation) → Trúc Cơ (Foundation) | in game |
| 1 | Kết Đan → Nguyên Anh → Hóa Thần → Anh Biến → Vấn Đỉnh | in game (idle ladder runs level 1–47, Ngưng Khí → Dương Thực) |
| 2 | Âm Hư → Dương Thực → Khuy Niết → Tịnh Niết → Toái Niết, via Thiên Nhân Ngũ Suy | long-term |
| 3 | Không Niết → Không Linh → Không Huyền → Không Kiếp | long-term |
| 4 | Đạp Thiên | final goal |

- From Trúc Cơ up: early / middle / late / great-perfection stage (sơ kỳ / trung kỳ / hậu kỳ / đại viên mãn).
- Names were written from memory of the Vietnamese translation; when the user corrects one, `realms.json` and `glossary.json` are the truth.
- Tiên Nghịch boundary (`docs/handbook/lore-boundary.md`): the realm ladder, concepts (Bản Nguyên, Huyền Kiếp, Cửu Kiều, Cổ Thần...) and original **skill names** may be borrowed because the game is private and non-commercial; mechanics and descriptions are original. Sect, country, character, NPC and place names, artefacts and plot must be invented; never copy plot, characters or wording. A borrowed name must be in `glossary.json` before use; `pnpm content:check` fails on banned names in data or i18n (`BANNED_NAMES` in `packages/content/src/lore.ts`).
- World: Huyền Linh Giới. Starting sect: Lạc Kiếm Tông (sword cultivators) as lore only; the maps are gone.

## Balance

- Formulas (damage, defence, cultivation needed per level, breakthrough rate, DPS/EHP/combat power) are pure functions + tests in `packages/shared/src/` (`idle/formulas.ts`, `idle/economy.ts`, `idle/gear.ts`, `idle/tower.ts`, `idle/pvp/`, and for Sandbox `formulas.ts`, `upgrade.ts`, `sets.ts`). The battle itself is the deterministic `simulateBattle` (`packages/shared/src/idle/sim.ts`).
- **Idle simulators (headless):**
  - `pnpm idle:gen` regenerates Ải / Ải Chủ / Pháp Lệnh / Đồ Phổ data
  - `pnpm idle:balance` win/loss per Ải
  - `pnpm idle:progress --path=<path> --profile=vua|cham|luoi --days=N` levelling pace
  - `pnpm idle:report --out=<file.md>` number tables
  - `pnpm idle:pvp` PvP matrix (Luận Đạo), `pnpm idle:sect`, `pnpm idle:comp` (Linh Bạn companions)
  - Run them after changing XP, rewards, prices, stats or the simulation. Number table approved as G2 (2026-11-30); changing the XP curve or reward scale is the user's decision.
- Skill/boss feel check without a server: the client-only lab (`?idle=mock&lab=<skillId>` / `lab=boss&stage=…&tier=…`, `docs/handbook/dien-vo-truong.md`); numbers come from `pnpm idle:balance|progress|report` (the Sandbox `/gm` bench and `fight:check` were removed in W3).
- No selling stats for real money (the game is free, but keep the rule if it ever expands).
- Every item/currency grant in idle goes through the server ledger (`colyseus-server`); do not add content that bypasses it.

## Display text

- All display text lives in `i18n/vi.json` (and `vi.ui.json`): Vietnamese with diacritics, moderate classical tone, readable.
- After adding content with proper names, call the `lore-keeper` subagent to check terminology and consistency.
- Concept/art for new content: every plan gets Codex concept images (see `docs/handbook/vfx-forge.md` and `docs/codex-assets/`); character/monster 3D goes through the `character-3d` / `blender-pipeline` skills.
