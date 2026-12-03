// Biển Quái: dựng kế hoạch trận từ CÙNG dữ liệu đợt quái idle của Ải. Quái thường → bầy quái lính (số lượng × `SEA_MUL`, máu sao cho một đòn thường
// của build tham chiếu là chết, sinh theo thủy triều liên tục chia `SEA_PEAKS` pha), tinh anh → vài con ở đỉnh mỗi pha (đường thực thể của `ActionSim`),
// Ải Chủ giữ nguyên kế hoạch chơi tay. Hàm thuần, dữ liệu ra thuần JSON (H5 sẽ để server dựng và gửi kèm token; hiện chỉ client dùng, trận không nhận thưởng).
import { counterMul, elemCounter } from '../../elements';
import { armorFactor, capStats } from '../../idle/formulas';
import type { IdleBuild, IdleEnemy } from '../../idle/simtypes';
import { makeActionPlan, type ActionPlanInput } from '../plan';
import type { ActionWave } from '../types';
import {
  clampHordeShape,
  SEA_KIT_MAX,
  SEA_ALIVE_MAX,
  SEA_BITE_MUL,
  SEA_ELITE_HP_MUL,
  SEA_ELITE_SPECIAL,
  SEA_ELITES_PER_PEAK,
  SEA_HP_OF_HIT,
  SEA_MAX_SEC,
  SEA_MINION_R,
  SEA_MINION_SPEED,
  SEA_MUL,
  SEA_PACK,
  SEA_PEAK_AT,
  SEA_PEAKS,
  SEA_PHASE_SHARE,
  SEA_SPAWN_RING,
  SEA_SWORD,
  SEA_TIDE_RISE,
  SEA_TIDE_SEC,
  SEA_TOTAL_CLAMP,
  type HordeKitSkill,
  type HordeMinionType,
  type HordePlan,
  type HordeSpec,
  type HordeTide,
} from './types';

/** Sát thương một đòn thường YẾU NHẤT, không chí mạng, của build `ref` lên quái `en` (cùng công thức `rollHit`). */
export function hordeRefHit(ref: IdleBuild, en: Pick<IdleEnemy, 'def' | 'element'>): number {
  const s = capStats(ref.stats);
  let power = Number.POSITIVE_INFINITY;
  for (const h of ref.basic) if (h.power > 0 && h.power < power) power = h.power;
  if (!Number.isFinite(power)) power = 1;
  const raw = s.atk * power * (1 + s.dmgPct) * counterMul(elemCounter(ref.element, en.element)) * armorFactor(en.def, s.level);
  return Math.max(1, Math.floor(raw));
}

export interface HordePlanInput extends ActionPlanInput {
  /** Build tham chiếu của Ải/Tầng: máu quái lính đặt theo một đòn thường của build này. */
  ref: IdleBuild;
  /** Bộ chiêu vùng của bầy theo hướng tu (dữ liệu `packages/content/data/idle/hordeKit.json`); không khai = mọi chiêu đi đường `reach` mặc định. */
  kit?: HordeKitSkill[];
}

/** Tổng quái lính, tinh anh, Ải Chủ và tổng chung của kế hoạch (không gồm quái Ải Chủ triệu tập). */
export function hordeTotals(plan: Pick<HordePlan, 'waves' | 'horde'>): { total: number; minions: number; elites: number; bosses: number } {
  let elites = 0;
  let bosses = 0;
  let ents = 0;
  for (const w of plan.waves) {
    for (const g of w.groups) {
      ents += g.count;
      if (g.enemy.elite) elites += g.count;
      if (g.enemy.boss) bosses += g.count;
    }
  }
  return { total: ents + plan.horde.total, minions: plan.horde.total, elites, bosses };
}

/** Bộ chiêu ở dạng chuẩn cho kế hoạch: hình đã kẹp (`clampHordeShape`, bỏ trường lạ), bỏ mục hỏng / trùng chiêu, tối đa `SEA_KIT_MAX` mục. */
function cleanKit(kit: HordeKitSkill[]): HordeKitSkill[] {
  const out: HordeKitSkill[] = [];
  const seen = new Set<string>();
  for (const k of kit) {
    if (out.length >= SEA_KIT_MAX) break;
    if (!k || typeof k.skill !== 'string' || seen.has(k.skill)) continue;
    const shape = clampHordeShape(k.shape);
    if (!shape) continue;
    seen.add(k.skill);
    out.push({ skill: k.skill, shape });
  }
  return out;
}

const emptySpec = (low: boolean, kit?: HordeKitSkill[]): HordeSpec => ({
  v: 1,
  types: [],
  tides: [],
  aliveMax: low ? SEA_ALIVE_MAX.low : SEA_ALIVE_MAX.desktop,
  total: 0,
  phases: [],
  sword: { ...SEA_SWORD },
  ...(kit && kit.length > 0 ? { kit: cleanKit(kit) } : {}),
});

export function makeHordePlan(i: HordePlanInput): HordePlan {
  // Ải Chủ: giữ nguyên kế hoạch chơi tay (boss + quái triệu tập đi đường thực thể); chỉ đổi đòn thường sang kiếm bay
  // (không mang bộ chiêu bầy: trận Ải Chủ không có lớp vẽ bầy quái, chiêu giữ hình và VFX của chế độ chơi tay)
  if (i.mode === 'boss') return { ...makeActionPlan(i), horde: emptySpec(!!i.low) };

  const kinds: { enemy: IdleEnemy; count: number }[] = [];
  let elite: IdleEnemy | undefined;
  let strongest: IdleEnemy | undefined;
  let normals = 0;
  for (const w of i.waves) {
    for (const g of w.groups) {
      if (g.enemy.boss) continue;
      if (g.enemy.elite) {
        elite ??= g.enemy;
        continue;
      }
      normals += g.count;
      if (!strongest || g.enemy.hp > strongest.hp) strongest = g.enemy;
      const k = kinds.find((x) => x.enemy.id === g.enemy.id);
      if (k) k.count += g.count;
      else kinds.push({ enemy: g.enemy, count: g.count });
    }
  }
  const total = normals > 0 ? Math.min(SEA_TOTAL_CLAMP[1], Math.max(SEA_TOTAL_CLAMP[0], normals * SEA_MUL)) : 0;
  const types: HordeMinionType[] = kinds.map((k) => ({
    enemy: {
      id: k.enemy.id,
      level: k.enemy.level,
      hp: Math.min(0x7fffffff, Math.max(1, Math.floor(hordeRefHit(i.ref, k.enemy) * SEA_HP_OF_HIT))),
      atk: k.enemy.atk > 0 ? Math.max(1, Math.round(k.enemy.atk * SEA_BITE_MUL)) : 0,
      def: k.enemy.def,
      ...(k.enemy.element ? { element: k.enemy.element } : {}),
      attackCd: k.enemy.attackCd,
    },
    r: SEA_MINION_R,
    speed: SEA_MINION_SPEED,
  }));

  const phaseLen = SEA_TIDE_SEC / SEA_PEAKS;
  const phases = Array.from({ length: SEA_PEAKS }, (_, p) => p * phaseLen);
  const tides: HordeTide[] = [];
  let left = total;
  for (let p = 0; p < SEA_PEAKS; p++) {
    const phaseTotal = p === SEA_PEAKS - 1 ? left : Math.round(total * (SEA_PHASE_SHARE[p] ?? 1 / SEA_PEAKS));
    left -= phaseTotal;
    let rest = phaseTotal;
    kinds.forEach((k, ti) => {
      const count = ti === kinds.length - 1 ? rest : Math.min(rest, Math.round((phaseTotal * k.count) / normals));
      rest -= count;
      if (count > 0) tides.push({ type: ti, fromSec: phases[p]!, toSec: phases[p]! + phaseLen * SEA_TIDE_RISE, count, pack: SEA_PACK });
    });
  }

  // tinh anh: quái tinh anh của Ải (không có thì nâng quái thường khỏe nhất), mỏng hơn, luôn có một đòn đặc biệt báo trước
  const eliteBase = elite ?? (strongest ? { ...strongest, hp: strongest.hp * 6, atk: Math.round(strongest.atk * 1.5) } : undefined);
  const groups: ActionWave['groups'] = [];
  if (eliteBase) {
    const en: IdleEnemy = { ...eliteBase, elite: true, hp: Math.max(1, Math.round(eliteBase.hp * SEA_ELITE_HP_MUL)), special: eliteBase.special ?? { ...SEA_ELITE_SPECIAL } };
    for (let p = 0; p < SEA_PEAKS; p++) {
      groups.push({ enemy: en, count: Math.min(8, Math.max(3, SEA_ELITES_PER_PEAK[p] ?? 3)), ring: SEA_SPAWN_RING[0], delaySec: phases[p]! + phaseLen * SEA_PEAK_AT });
    }
  }
  const base = makeActionPlan({ ...i, waves: [], maxSec: i.maxSec ?? SEA_MAX_SEC });
  return {
    ...base,
    waves: [{ trickleSec: 0.5, groups }],
    horde: { ...emptySpec(!!i.low, i.kit), types, tides, total, phases },
  };
}
