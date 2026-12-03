// Biển Quái: dựng kế hoạch trận từ CÙNG dữ liệu đợt quái idle của Ải. Quái thường → bầy quái lính (số lượng × `SEA_MUL`, máu sao cho một đòn thường
// của build tham chiếu là chết, sinh theo thủy triều liên tục chia `SEA_PEAKS` pha), tinh anh → vài con ở đỉnh mỗi pha (đường thực thể của `ActionSim`),
// Ải Chủ giữ nguyên kế hoạch chơi tay. Hàm thuần, dữ liệu ra thuần JSON (H5: server dựng và gửi kèm token; `hordeSchedule`/`hordeMinDurMs` cho thời lượng tối thiểu theo lịch sinh).
import { counterMul, elemCounter } from '../../elements';
import { armorFactor, capStats } from '../../idle/formulas';
import type { IdleBuild, IdleEnemy } from '../../idle/simtypes';
import { ACTION_MIN_BASE_MS, makeActionPlan, type ActionPlanInput } from '../plan';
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
  SEA_MIN_SLACK_MS,
  SEA_MINION_R,
  SEA_MINION_SPEED,
  SEA_MUL,
  SEA_NEW,
  SEA_ONBOARD_KIT,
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

/**
 * Mức "nhập môn" của bầy 0..1 theo số chiêu của bộ chiêu bầy mà build tham chiếu dùng (Pháp Lệnh + tuyệt chiêu): 0 = bộ số `SEA_NEW`, 1 = đủ.
 * Không khai bộ chiêu (hướng tu chưa có hình bầy: chiêu chỉ quét lính theo `reach` × `SEA_TARGET_MUL`) thì 0.
 */
export function hordeOnboard(ref: IdleBuild, kit: readonly HordeKitSkill[] | undefined): number {
  if (!kit || kit.length === 0) return 0;
  const ids = new Set(kit.map((k) => k.skill));
  let n = 0;
  for (const t of ref.tactics) if (t.slot >= 0 && ids.has(t.skill)) n++;
  if (ref.ult && ids.has(ref.ult.skill)) n++;
  const [lo, hi] = SEA_ONBOARD_KIT;
  return Math.min(1, Math.max(0, (n - lo) / (hi - lo)));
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

/**
 * Lịch sinh SỚM NHẤT của một kế hoạch Biển Quái (server giữ trong trận sống để kiểm thời lượng tối thiểu): các lượt thủy triều
 * `[từ giây, tới giây, số con]` và mốc sinh từng thực thể địch (tinh anh / quái thường của đợt) tính từ đầu trận.
 * Trần sống (`aliveMax`) chỉ làm quái sinh MUỘN hơn lịch, không bao giờ sớm hơn, nên lịch này là chặn dưới cho mọi client hợp lệ dù bộ chiêu mạnh tới đâu.
 */
export interface HordeSchedule {
  tides: [number, number, number][];
  /** Giây sinh sớm nhất của từng thực thể địch (tăng dần) và cờ tinh anh tương ứng. */
  ents: number[];
  elite: boolean[];
}

export function hordeSchedule(plan: Pick<HordePlan, 'waves' | 'horde'>): HordeSchedule {
  const tides: [number, number, number][] = [];
  for (const t of plan.horde.tides) {
    const count = Math.floor(t.count);
    if (count > 0 && plan.horde.types[t.type]) tides.push([t.fromSec, t.toSec, count]);
  }
  const ents: { at: number; elite: boolean }[] = [];
  // đợt sau chỉ bắt đầu khi đợt trước sạch (luôn ≥ 0 giây) nên mốc tính từ đầu trận là chặn dưới
  for (const w of plan.waves) for (const g of w.groups) for (let k = 0; k < g.count; k++) ents.push({ at: g.delaySec + k * w.trickleSec, elite: !!g.enemy.elite });
  ents.sort((a, b) => a.at - b.at);
  return { tides, ents: ents.map((e) => e.at), elite: ents.map((e) => e.elite) };
}

/** Số quái (tổng, tinh anh) có thể đã sinh ở giây `t` theo lịch sớm nhất (quái lính sinh theo `floor(count × tiến độ)` như `HordeSim.runTides`). */
function spawnedBy(s: HordeSchedule, t: number): { all: number; elites: number } {
  let all = 0;
  for (const [from, to, count] of s.tides) {
    if (t < from) continue;
    all += to > from ? Math.floor(count * Math.min(1, (t - from) / (to - from))) : count;
  }
  let elites = 0;
  for (let i = 0; i < s.ents.length; i++) {
    if (s.ents[i]! > t) break;
    all++;
    if (s.elite[i]) elites++;
  }
  return { all, elites };
}

/**
 * Thời lượng tối thiểu (ms) server chấp nhận cho trận Biển Quái báo `kills` quái hạ (gồm `elites` tinh anh): mốc sớm nhất mà lịch sinh đã đủ chừng ấy
 * quái, trừ `SEA_MIN_SLACK_MS` (làm tròn bước / mốc ms), không dưới `ACTION_MIN_BASE_MS`. Không phụ thuộc tốc độ diệt: một bước mô phỏng có thể hạ
 * hơn 100 con nhưng không hạ được con chưa sinh. Báo nhiều hơn tổng của lịch thì trả `Infinity` (server đã chặn trước bằng `hordeTotals`).
 */
export function hordeMinDurMs(s: HordeSchedule, kills: number, elites: number): number {
  const end = spawnedBy(s, Number.POSITIVE_INFINITY);
  if (kills > end.all || elites > end.elites) return Number.POSITIVE_INFINITY;
  let lo = 0;
  let hi = 0;
  for (const [, to] of s.tides) hi = Math.max(hi, to);
  if (s.ents.length > 0) hi = Math.max(hi, s.ents[s.ents.length - 1]!);
  // tìm nhị phân tới 1 ms: số quái đã sinh tăng đơn điệu theo thời gian
  while (hi - lo > 0.001) {
    const mid = (lo + hi) / 2;
    const n = spawnedBy(s, mid);
    if (n.all >= kills && n.elites >= elites) hi = mid;
    else lo = mid;
  }
  return Math.max(ACTION_MIN_BASE_MS, Math.floor(hi * 1000) - SEA_MIN_SLACK_MS);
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
  const ob = hordeOnboard(i.ref, i.kit);
  const lerp = (a: number, b: number): number => a + (b - a) * ob;
  const total = normals > 0 ? Math.min(SEA_TOTAL_CLAMP[1], Math.max(SEA_TOTAL_CLAMP[0], Math.round(normals * lerp(SEA_NEW.mul, SEA_MUL)))) : 0;
  const hpOfHit = lerp(SEA_NEW.hpOfHit, SEA_HP_OF_HIT);
  const biteMul = lerp(SEA_NEW.biteMul, SEA_BITE_MUL);
  const rise = lerp(SEA_NEW.rise, SEA_TIDE_RISE);
  const types: HordeMinionType[] = kinds.map((k) => ({
    enemy: {
      id: k.enemy.id,
      level: k.enemy.level,
      hp: Math.min(0x7fffffff, Math.max(1, Math.floor(hordeRefHit(i.ref, k.enemy) * hpOfHit))),
      // ATK cú cắn giữ phần lẻ (hai chữ số): cú cắn không có sàn sát thương, phần lẻ cộng dồn ở `HordeSim`; 0 = quái không cắn
      atk: k.enemy.atk > 0 ? Math.max(0.01, Math.round(k.enemy.atk * biteMul * 100) / 100) : 0,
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
      if (count > 0) tides.push({ type: ti, fromSec: phases[p]!, toSec: phases[p]! + phaseLen * rise, count, pack: SEA_PACK });
    });
  }

  // tinh anh: quái tinh anh của Ải (không có thì nâng quái thường khỏe nhất), mỏng hơn, luôn có một đòn đặc biệt báo trước
  const eliteBase = elite ?? (strongest ? { ...strongest, hp: strongest.hp * 6, atk: Math.round(strongest.atk * 1.5) } : undefined);
  const groups: ActionWave['groups'] = [];
  if (eliteBase) {
    const en: IdleEnemy = { ...eliteBase, elite: true, hp: Math.max(1, Math.round(eliteBase.hp * lerp(SEA_NEW.eliteHp, SEA_ELITE_HP_MUL))), special: eliteBase.special ?? { ...SEA_ELITE_SPECIAL } };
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
