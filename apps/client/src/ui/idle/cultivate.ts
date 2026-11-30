import { kmCap, kmCost, type IdleErr, type IdleMeridian, type IdleViewState } from '@dtl/shared';
import type { IdleApi } from './api';
import { buildOfState, powerOf } from './model';

/**
 * Dữ liệu thuần cho trang Tu Luyện (U4, đề xuất UI/UX 30/11): kế hoạch nâng Kinh Mạch ×1/×10/Tối Đa, xem trước → sau (+ Δ lực chiến),
 * gom chỉ số theo nhóm. Client chỉ tính để hiển thị; mỗi cấp vẫn là một lệnh `api.km` để server kiểm lại và trừ Linh Thạch.
 */
export type KmMode = 1 | 10 | 'max';
export const KM_LINES: (keyof IdleMeridian)[] = ['cong', 'thu', 'menh'];

export interface KmPlan {
  /** Số cấp sẽ nâng (0 = không nâng được). */
  n: number;
  /** Tổng Linh Thạch của `n` cấp. */
  cost: number;
}

/** Nâng tối đa `mode` cấp (hoặc hết tiền/tới trần với `max`) cho một tuyến đang ở cấp `lv`. */
export function kmPlan(lv: number, cap: number, linhThach: number, mode: KmMode): KmPlan {
  const want = mode === 'max' ? Infinity : mode;
  let n = 0;
  let cost = 0;
  while (n < want && lv + n < cap) {
    const c = kmCost(lv + n);
    if (cost + c > linhThach) break;
    cost += c;
    n++;
  }
  return { n, cost };
}

/** Chi phí cấp kế (để hiện khi chưa đủ tiền cho cấp nào). */
export const kmNextCost = (lv: number): number => kmCost(lv);

export interface KmRowInfo {
  line: keyof IdleMeridian;
  lv: number;
  cap: number;
  full: boolean;
  plan: KmPlan;
}

export function kmRows(v: IdleViewState, mode: KmMode): KmRowInfo[] {
  const cap = kmCap(v);
  return KM_LINES.map((line) => {
    const lv = v.km[line];
    return { line, lv, cap, full: lv >= cap, plan: kmPlan(lv, cap, v.linhThach, mode) };
  });
}

/** Chỉ số chính mỗi tuyến hiển thị trước → sau. */
export const KM_STAT: Record<keyof IdleMeridian, 'atk' | 'def' | 'hp'> = { cong: 'atk', thu: 'def', menh: 'hp' };

export interface KmPreview {
  stat: 'atk' | 'def' | 'hp';
  before: number;
  after: number;
  /** Chênh lực chiến do bộ mô phỏng tính (vài ms). */
  dLc: number;
}

export function kmPreview(v: IdleViewState, line: keyof IdleMeridian, n: number): KmPreview | null {
  if (n <= 0) return null;
  const stat = KM_STAT[line];
  const before = buildOfState(v).stats[stat];
  const next = { ...v, km: { ...v.km, [line]: v.km[line] + n } };
  const b2 = buildOfState(next);
  return { stat, before, after: b2.stats[stat], dLc: powerOf(b2).lc - v.lc.lc };
}

/** Nâng `n` cấp bằng MỘT lệnh `api.km(line, n)` (server nâng tới khi hết Linh Thạch/chạm trần, trả số cấp thật). `done` = số cấp đã nâng. */
export async function buyKm(api: IdleApi, line: keyof IdleMeridian, n: number): Promise<{ done: number; err: IdleErr | null }> {
  if (n <= 0) return { done: 0, err: null };
  const r = await Promise.resolve(api.km(line, n));
  if (!r.ok) return { done: 0, err: r.err };
  return { done: Math.min(n, r.levels ?? n), err: null };
}

export type StatGroupId = 'atk' | 'def' | 'misc';
export const STAT_GROUPS: { id: StatGroupId; keys: string[] }[] = [
  { id: 'atk', keys: ['atk', 'crit', 'critmul', 'cdr'] },
  { id: 'def', keys: ['def', 'hp', 'ehp', 'lifesteal'] },
  { id: 'misc', keys: ['mp', 'dps'] },
];

/** Gom các dòng `[khóa, giá trị]` (từ `statRows`) theo nhóm; khóa lạ rơi vào nhóm Phụ để không mất dòng nào. */
export function groupStats(rows: readonly [string, string][]): { id: StatGroupId; rows: [string, string][] }[] {
  const known = new Set(STAT_GROUPS.flatMap((g) => g.keys));
  return STAT_GROUPS.map((g) => ({
    id: g.id,
    rows: rows.filter(([k]) => g.keys.includes(k) || (g.id === 'misc' && !known.has(k))),
  }));
}

/** Nâng Tối Đa gộp ba tuyến: lần lượt nâng tuyến có cấp kế rẻ nhất tới khi hết tiền/đủ trần. Trả số cấp mỗi tuyến và tổng chi phí. */
export function kmGreedy(v: IdleViewState): { counts: Record<keyof IdleMeridian, number>; cost: number; total: number } {
  const cap = kmCap(v);
  const lv = { ...v.km };
  const counts: Record<keyof IdleMeridian, number> = { cong: 0, thu: 0, menh: 0 };
  let money = v.linhThach;
  let cost = 0;
  for (;;) {
    const cand = KM_LINES.filter((k) => lv[k] < cap).sort((a, b) => kmCost(lv[a]) - kmCost(lv[b]))[0];
    if (!cand) break;
    const c = kmCost(lv[cand]);
    if (c > money) break;
    money -= c;
    cost += c;
    lv[cand]++;
    counts[cand]++;
  }
  return { counts, cost, total: counts.cong + counts.thu + counts.menh };
}
