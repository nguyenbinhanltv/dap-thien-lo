// Lõi chiến đấu dùng chung giữa mô phỏng idle theo tick (`sim.ts`) và mô phỏng chơi tay từng bước (`../action/sim.ts`).
// Hàm thuần trên "chỉ số chiến đấu" của một thực thể: tính một đòn (giáp, khắc hệ, chí mạng tích lũy, kháng hệ, hộ thân, Đoạn Thế, ấn),
// điều kiện Pháp Lệnh, hồi chiêu, chiêu sẵn sàng, cơ chế Ải Chủ đến hạn. KHÔNG đổi thứ tự phép tính: test vàng
// (`packages/content/src/idleGolden.test.ts`) khóa nhật ký của `simulateBattle` từng byte.
import { counterMul, elemCounter } from '../elements';
import { armorFactor } from './formulas';
import { TICKS_PER_SEC, ULT_DEFAULT_CD_SEC, type IdleMarkRule, type IdleSkill } from './simtypes';
import type { IdleBossMechanicDef, IdleTacticCond } from './types';

/** Ấn đang mang: số tầng và mốc hết hạn (đơn vị thời gian của bộ mô phỏng gọi). */
export type MarkMap = Map<string, { n: number; until: number }>;

/** Phần chỉ số một thực thể cần để ra/nhận đòn. `critAcc` là bộ tích lũy chí mạng (bị `rollHit` đổi). */
export interface CombatStats {
  team: 0 | 1;
  level: number;
  atk: number;
  def: number;
  critChance: number;
  critMul: number;
  critAcc: number;
  dmgPct: number;
  atkMul: number;
  elem?: string;
  resElem: Partial<Record<string, number>>;
  guardReduce: number;
  guardUntil: number;
  exposedUntil: number;
  exposedAmp: number;
  marks: MarkMap;
}

/** Số tầng ấn `id` còn hiệu lực ở thời điểm `t`; ấn quá hạn bị xóa khỏi bản đồ. */
export function idleMarkCount(e: { marks: MarkMap }, id: string, t: number): number {
  const m = e.marks.get(id);
  if (!m) return 0;
  if (m.until <= t) {
    e.marks.delete(id);
    return 0;
  }
  return m.n;
}

export interface HitCtx {
  /** Thời điểm hiện tại (cùng đơn vị với `guardUntil`/`exposedUntil`/mốc hết hạn ấn). */
  t: number;
  /** Luật ấn của trận (khuếch đại `amp` mỗi tầng khi phe người chơi đánh). */
  marks: ReadonlyMap<string, IdleMarkRule>;
  /** Hệ số cuồng nộ của bên ra đòn (1 khi chưa cuồng nộ). */
  enrageMul: number;
}

/**
 * Tung một đòn `power × ATK` từ `src` lên `dst` (chưa trừ khiên): cộng bộ tích lũy chí mạng, nhân các hệ số theo đúng thứ tự của
 * mô phỏng idle, sàn 1. Đổi `src.critAcc` (và xóa ấn quá hạn trên `dst`).
 */
export function rollHit(src: CombatStats, dst: CombatStats, power: number, elem: string | undefined, extraMul: number, ctx: HitCtx): { dmg: number; crit: boolean } {
  const r = rollHitRaw(src, dst, power, elem, extraMul, ctx);
  return { dmg: Math.max(1, Math.floor(r.raw)), crit: r.crit };
}

/** Như `rollHit` nhưng trả sát thương CHƯA làm tròn / chưa có sàn 1 (Biển Quái cộng dồn phần lẻ của cú cắn quái lính). Cùng tác dụng phụ (tích chí mạng). */
export function rollHitRaw(src: CombatStats, dst: CombatStats, power: number, elem: string | undefined, extraMul: number, ctx: HitCtx): { raw: number; crit: boolean } {
  src.critAcc += src.critChance;
  const crit = src.critAcc >= 1;
  if (crit) src.critAcc -= 1;
  const el = elem ?? src.elem;
  let m = extraMul * (1 + src.dmgPct) * counterMul(elemCounter(el, dst.elem)) * ctx.enrageMul * src.atkMul;
  // ấn trên mục tiêu: người đặt (phe người chơi) gây thêm theo `amp` mỗi tầng
  if (src.team === 0) for (const [id, rule] of ctx.marks) if (rule.amp) m *= 1 + rule.amp * idleMarkCount(dst, id, ctx.t);
  if (el && dst.resElem[el]) m *= 1 - (dst.resElem[el] ?? 0);
  if (dst.guardUntil > ctx.t) m *= 1 - dst.guardReduce;
  if (dst.exposedUntil > ctx.t) m *= 1 + dst.exposedAmp;
  const raw = src.atk * power * m * (crit ? src.critMul : 1) * armorFactor(dst.def, src.level);
  return { raw, crit };
}

/** Hồi chiêu gốc (giây): tuyệt chiêu không khai `cd` dùng `ULT_DEFAULT_CD_SEC`. */
export const baseCdSec = (sk: Pick<IdleSkill, 'cd' | 'ult'>): number => (sk.ult && sk.cd <= 0 ? ULT_DEFAULT_CD_SEC : sk.cd);

/** Hồi chiêu sau giảm hồi chiêu `cdr`, tính bằng giây. */
export const cdSec = (sk: Pick<IdleSkill, 'cd' | 'ult'>, cdr: number): number => baseCdSec(sk) * (1 - cdr);

/** Hồi chiêu sau `cdr`, làm tròn LÊN theo nhịp `tps` (mặc định tick idle 0,1 s). */
export const cdTicks = (sk: Pick<IdleSkill, 'cd' | 'ult'>, cdr: number, tps: number = TICKS_PER_SEC): number => Math.ceil(baseCdSec(sk) * tps * (1 - cdr));

/** Số mục tiêu tối đa mặc định của chiêu đánh: `aoe` 5, `line` 3, còn lại 1. */
export const skillMaxTargets = (sk: Pick<IdleSkill, 'kind' | 'maxTargets'>): number => sk.maxTargets ?? (sk.kind === 'aoe' ? 5 : sk.kind === 'line' ? 3 : 1);

/** Thực thể có hồi chiêu/linh lực/tư thế để xét chiêu sẵn sàng. */
export interface CasterState {
  mp: number;
  readyAt: Map<string, number>;
  stanceId?: string;
  stanceUntil: number;
}

/** Đang trong tư thế `id` (còn hạn) ở thời điểm `t`. */
export const stanceOn = (e: CasterState, id: string | undefined, t: number): boolean => !!id && e.stanceId === id && e.stanceUntil > t;

/** Chiêu hồi xong, đủ linh lực và (nếu là chiêu tư thế) đang trong tư thế. */
export const skillReady = (e: CasterState, sk: IdleSkill, t: number): boolean => (e.readyAt.get(sk.id) ?? 0) <= t && e.mp >= sk.mp && (!sk.stanceOf || stanceOn(e, sk.stanceOf, t));

/** Thực thể dùng cho điều kiện Pháp Lệnh. */
export interface CondSubject {
  hp: number;
  hpMax: number;
  mp: number;
  mpMax: number;
}

/**
 * Điều kiện Pháp Lệnh. `foes` = địch còn sống đang có mặt; `primary()` = mục tiêu chính (chỉ gọi với `mark_has`);
 * `marksOf(prim, id)` = số tầng ấn hiện có trên mục tiêu chính.
 */
export function condOk<F extends { elite: boolean; boss: boolean }>(
  e: CondSubject,
  c: IdleTacticCond,
  foes: readonly F[],
  primary: () => F | undefined,
  marksOf: (f: F, id: string) => number,
): boolean {
  switch (c.kind) {
    case 'ready':
      return foes.length > 0;
    case 'targets_gte':
      return foes.length >= (c.n ?? 2);
    case 'target_elite':
      return foes.some((f) => f.elite || f.boss);
    case 'hp_below':
      return e.hp / e.hpMax < (c.n ?? 0);
    case 'mp_gte':
      return e.mpMax > 0 && e.mp / e.mpMax >= (c.n ?? 0);
    case 'mark_has': {
      const prim = primary();
      return !!prim && !!c.mark && marksOf(prim, c.mark) > 0;
    }
    default:
      return false;
  }
}

/** Cơ chế Ải Chủ đến hạn: theo ngưỡng HP (`atHpFrac`) hoặc theo thời gian (`atSec`, so ở nhịp `tps`, `t` là số nhịp đã qua). */
export const bossMechDue = (m: Pick<IdleBossMechanicDef, 'atHpFrac' | 'atSec'>, hpFrac: number, t: number, tps: number = TICKS_PER_SEC): boolean =>
  m.atHpFrac !== undefined ? hpFrac <= m.atHpFrac : t >= Math.round((m.atSec ?? Number.POSITIVE_INFINITY) * tps);
