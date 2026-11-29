/**
 * Mô hình idle phía client (P3-UI): dựng build + lực chiến từ `IdleCharState`, lấy thông tin hiển thị. KHÔNG đụng DOM/React.
 * Logic kinh tế (rèn, thưởng, Kinh Mạch, cổng cấp) nằm ở `@dtl/shared` (idle/economy.ts); đây chỉ ghép dữ liệu nội dung vào.
 * Lớp "máy chủ giả" cục bộ ở api.ts dùng file này; khi server P4 xong, chỉ `remoteIdleApi` thay thế, màn không đổi.
 */
import {
  bpLevel,
  ehp,
  levelGates,
  idleCombatPower,
  simulateBattle,
  type IdleBattleResult,
  type IdleBlueprintDef,
  type IdleBuild,
  type IdleCharState,
  type IdleStageDef,
  type IdleTacticCond,
  type IdleTacticRule,
  type GearItem,
} from '@dtl/shared';
import { IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_DATA, IDLE_STAGES } from '@dtl/content/idle';
import { IDLE_MARK_RULES, bossBattle, refBuild, stageBattle } from '@dtl/content/idle-build';
import { ITEM_SYS } from '@dtl/content';

export { ITEM_SYS, IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_DATA, IDLE_STAGES };

/** Khoáng theo đại cảnh giới (cho rơi/phân giải). */
export const ORE_BY_REALM = IDLE_DATA.ores.slice().sort((a, b) => a.realm - b.realm).map((o) => o.id);
export const OFFLINE_CAP_SEC = 8 * 3600;
export const RUN_OVERHEAD_SEC = 3;

export const stageOf = (id: string): IdleStageDef => {
  const st = IDLE_STAGES.find((x) => x.id === id);
  if (!st) throw new Error(`Ải ${id} không tồn tại`);
  return st;
};

/** Tầng tối đa của Ải chọn được (tầng đã thắng + 1, kẹp theo số Tầng) — khớp `canEnter` ở shared. */
export const nextTier = (st: Pick<IdleCharState, 'best'>, s: IdleStageDef): number => Math.min(s.tiers, (st.best[s.id] ?? 0) + 1);

/** Pháp Lệnh đang dùng: của người chơi nếu đã chỉnh, không thì mẫu hướng tu (do `refBuild` dựng). */
export type BuildSource = Pick<IdleCharState, 'path' | 'level' | 'km' | 'tactics'> & { items: Record<string, GearItem>; ult?: IdleBuild['ult'] };
export function buildOfState(st: BuildSource): IdleBuild {
  const b = refBuild(st.path, st.level, { items: Object.values(st.items) }, st.km);
  if (st.tactics.length > 0) {
    const known = new Set(b.skills.map((s) => s.id));
    const tactics = st.tactics.filter((r) => known.has(r.skill));
    return { ...b, tactics, ...(st.ult && known.has(st.ult.skill) ? { ult: st.ult } : {}) };
  }
  return b;
}

export interface Power {
  dps: number;
  ehp: number;
  lc: number;
}

/** DPS tham chiếu (30 s vào bù nhìn, như `idleBalance.dpsRef`) + EHP + lực chiến. Vài ms. */
export function powerOf(b: IdleBuild): Power {
  const dummy = { id: 'dummy', level: b.stats.level, hp: 1e12, atk: 0, def: 5 * b.stats.level, attackCd: 2 };
  const r = simulateBattle({
    seed: 1,
    maxSec: 30,
    sideA: b,
    sideB: { waves: [{ groups: [{ enemy: dummy, count: 1, row: 'front', arriveSec: 0 }] }] },
    marks: IDLE_MARK_RULES,
    noEvents: true,
  });
  const dps = r.stats.dmgDealtA / 30;
  const e = ehp(b.stats, b.stats.level);
  return { dps, ehp: e, lc: idleCombatPower(dps, e) };
}

/** Chạy một trận Ải (`boss` = Ải Chủ). `null` nếu Tầng không có Ải Chủ. */
export function runBattle(st: IdleCharState, stage: string, tier: number, boss: boolean, seed: number): IdleBattleResult | null {
  const build = buildOfState(st);
  if (!boss) return stageBattle(build, stage, tier, seed, { noEvents: false });
  const sb = bossBattle(stage, tier);
  if (!sb) return null;
  return simulateBattle({ seed, sideA: build, sideB: sb, marks: IDLE_MARK_RULES, maxSec: 120, noEvents: false });
}

/** Hồ sơ cày: N trận có hạt → tỉ lệ thắng + chu kỳ trận (giây). */
export function farmProfile(st: IdleCharState, stage: string, tier: number, seedBase: number, n = 8): { win: number; cycle: number } {
  const build = buildOfState(st);
  let wins = 0;
  let secs = 0;
  for (let i = 0; i < n; i++) {
    const r = stageBattle(build, stage, tier, seedBase + i * 7919);
    if (r.winner === 'A') wins++;
    secs += r.seconds;
  }
  return { win: wins / n, cycle: secs / n + RUN_OVERHEAD_SEC };
}

export interface HarvestReport {
  seconds: number;
  capped: boolean;
  runs: number;
  stage: string;
  tier: number;
  /** Đã tự lùi Tầng vì thua nhiều. */
  fellBack: boolean;
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
  levelsGained: number;
}

/** Điều kiện Pháp Lệnh có thể chọn trong bộ chỉnh (kèm tham số mặc định hợp lệ theo `parseCond`). */
export const COND_CHOICES: readonly IdleTacticCond[] = [
  { kind: 'ready' },
  { kind: 'targets_gte', n: 3 },
  { kind: 'target_elite' },
  { kind: 'hp_below', n: 0.5 },
  { kind: 'mp_gte', n: 0.5 },
];

/** Hoán hai khe (đổi ưu tiên) và đánh lại số khe 0..n-1. */
export function swapSlots(rules: readonly IdleTacticRule[], i: number, j: number): IdleTacticRule[] {
  const a = rules.slice().sort((x, y) => x.slot - y.slot);
  if (i < 0 || j < 0 || i >= a.length || j >= a.length) return a;
  [a[i], a[j]] = [a[j]!, a[i]!];
  return a.map((r, k) => ({ ...r, slot: k }));
}

/** Cấp nhân vật bị chặn ở cuối đại cảnh giới → id Ải Chủ Đột Phá (nếu có). */
export const GATES = levelGates(IDLE_DATA);

/** Xác suất phẩm chất khi rèn (khớp `pickForgeQuality` ở shared; chuẩn hóa về tổng 1). TODO: dùng hàm shared khi có. */
export function forgeQualityOdds(bp: IdleBlueprintDef, lv: number): number[] {
  const w = bp.qualityWeights.map((x, q) => x * Math.exp(bp.qualityShiftPerLevel * Math.max(0, lv - 1) * q));
  const sum = w.reduce((a, c) => a + c, 0) || 1;
  return w.map((x) => x / sum);
}

/** Tiến độ mảnh Đồ Phổ trong mốc hiện tại. `need` = 0 khi đã tối đa. */
export function bpProgress(bp: IdleBlueprintDef, shards: number): { level: number; have: number; need: number; maxed: boolean } {
  const level = bpLevel(bp, shards);
  if (level === 0) return { level, have: shards, need: bp.unlockShards, maxed: false };
  let left = shards - bp.unlockShards;
  const steps = Math.min(level - 1, bp.levelShards.length);
  for (let i = 0; i < steps; i++) left -= bp.levelShards[i]!;
  const need = bp.levelShards[level - 1];
  if (need === undefined || level >= bp.maxLevel) return { level, have: 0, need: 0, maxed: true };
  return { level, have: left, need, maxed: false };
}
