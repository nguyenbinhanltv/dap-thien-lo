// Dữ liệu idle auto-battler (P1): Khoáng Thạch, Đồ Phổ, Ải, Ải Chủ, Pháp Lệnh mẫu. Schema: `@dtl/shared` (idle/types.ts).
// SSOT thiết kế: docs/handbook/idle-design.md. Chưa có logic mô phỏng (P2). Import: `@dtl/content/idle`.
import type { HordeKitSkill, IdleBlueprintDef, IdleBossDef, IdleData, IdleOreDef, IdleStageDef, IdleTacticPreset } from '@dtl/shared';
import blueprintsJson from '../data/idle/blueprints.json';
import bossesJson from '../data/idle/bosses.json';
import hordeKitJson from '../data/idle/hordeKit.json';
import oresJson from '../data/idle/ores.json';
import stagesJson from '../data/idle/stages.json';
import tacticsJson from '../data/idle/tactics.json';

export const IDLE_ORES = oresJson as unknown as IdleOreDef[];
export const IDLE_BLUEPRINTS = blueprintsJson as unknown as IdleBlueprintDef[];
export const IDLE_STAGES = stagesJson as unknown as IdleStageDef[];
export const IDLE_BOSSES = bossesJson as unknown as IdleBossDef[];
export const IDLE_TACTICS = tacticsJson as unknown as IdleTacticPreset[];
/** Bộ chiêu vùng của Biển Quái theo hướng tu (docs/handbook/horde.md, mục H4): chiêu của build có trong bảng thì dùng hình riêng khi đánh bầy. */
export const HORDE_KITS = hordeKitJson as unknown as { path: string; skills: HordeKitSkill[] }[];

export const IDLE_DATA: IdleData = {
  ores: IDLE_ORES,
  blueprints: IDLE_BLUEPRINTS,
  stages: IDLE_STAGES,
  bosses: IDLE_BOSSES,
  tactics: IDLE_TACTICS,
};
