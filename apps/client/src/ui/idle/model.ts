/**
 * Mô hình idle phía client (P3-UI): dữ liệu thuần + công thức hiển thị, KHÔNG đụng DOM/React.
 * Đây là lớp "máy chủ giả" cục bộ: trước P4 các màn đọc/ghi qua `IdleApi` (api.ts), và api.ts gọi các hàm ở đây.
 * Khi P4 xong, chỉ cần viết `remoteIdleApi` cùng giao diện; màn không phải sửa. Con số cuối cùng LUÔN do server quyết định.
 */
import {
  IDLE_QUALITY_COUNT,
  MERIDIAN_LINES,
  TICKS_PER_SEC,
  hashSeed,
  idleCombatPower,
  ehp,
  makeRng,
  majorRealmOf,
  simulateBattle,
  xpNeed,
  type IdleBattleResult,
  type IdleBlueprintDef,
  type IdleBuild,
  type IdleRewardDef,
  type IdleStageDef,
  type MeridianLine,
  type Quality,
} from '@dtl/shared';
import { IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_STAGES } from '@dtl/content/idle';
import { IDLE_MARK_RULES, bossBattle, refBuild, stageBattle, type GearItem, type RefMeridian } from '@dtl/content/idle-build';

/** Ô mặc trong game idle (8 ô có chỉ số; `artifact` không dùng). */
export const IDLE_SLOTS = ['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade', 'ring', 'head'] as const;
export type IdleSlot = (typeof IDLE_SLOTS)[number];

/** Cấp đầu mỗi đại cảnh giới (0..8). */
export const REALM_START = [1, 16, 20, 24, 28, 32, 36, 40, 44] as const;
export const MAX_LEVEL = 47;
/** Cấp bị chặn ở cuối đại cảnh giới tới khi qua Ải Chủ Đột Phá. */
export const LEVEL_GATE: Readonly<Record<number, string>> = { 15: 'ac_nk_7', 19: 'ac_tc_2' };
export const OFFLINE_CAP_SEC = 8 * 3600;
const RUN_OVERHEAD_SEC = 3;
const KM_COST0 = 60;
const KM_GROWTH = 1.1;

export interface OwnedItem extends GearItem {
  uid: string;
  slot: IdleSlot;
  bp: number;
  plus: number;
  /** id Đồ Phổ đã rèn ra món này. */
  from: string;
}

export interface BlueprintState {
  shards: number;
}

export interface FarmTarget {
  stage: string;
  tier: number;
}

/** Tình trạng toàn bộ người chơi. Thuần JSON được: server P4 trả đúng hình này. */
export interface IdleSave {
  path: string;
  level: number;
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  meridian: Record<MeridianLine, number>;
  gear: Partial<Record<IdleSlot, OwnedItem>>;
  bag: OwnedItem[];
  blueprints: Record<string, BlueprintState>;
  /** Tầng cao nhất đã thắng của từng Ải (0 = chưa). */
  clears: Record<string, number>;
  bossesDone: string[];
  farm: FarmTarget;
  /** Mốc thu hoạch cuối (ms). */
  lastSettleTs: number;
  /** Bộ đếm cho id món rèn / hạt giống. */
  counter: number;
}

export const realmOfLevel = (level: number): number => {
  let r = 0;
  for (let i = 0; i < REALM_START.length; i++) if (level >= REALM_START[i]!) r = i;
  return r;
};

/** Cấp tối đa Kinh Mạch mỗi tuyến: `10 × (đại cảnh giới + 1)`. */
export const meridianCap = (level: number): number => 10 * (majorRealmOf(level) + 1);
/** Linh Thạch để mua cấp `k` → `k+1` (k tính từ 0). */
export const meridianCost = (k: number): number => Math.ceil(KM_COST0 * Math.pow(KM_GROWTH, k));

export const bpDef = (id: string): IdleBlueprintDef => {
  const b = IDLE_BLUEPRINTS.find((x) => x.id === id);
  if (!b) throw new Error(`Đồ Phổ ${id} không tồn tại`);
  return b;
};

/** Cấp Đồ Phổ theo số mảnh: 0 = chưa mở; 1..maxLevel. */
export function bpLevel(def: IdleBlueprintDef, shards: number): number {
  if (shards < def.unlockShards) return 0;
  let lv = 1;
  let left = shards - def.unlockShards;
  for (const need of def.levelShards) {
    if (left < need || lv >= def.maxLevel) break;
    left -= need;
    lv++;
  }
  return lv;
}

/** Mảnh còn thiếu cho mốc kế (mở khóa hoặc lên cấp) và tiến độ trong mốc hiện tại. */
export function bpProgress(def: IdleBlueprintDef, shards: number): { level: number; have: number; need: number; maxed: boolean } {
  const level = bpLevel(def, shards);
  if (level === 0) return { level, have: shards, need: def.unlockShards, maxed: false };
  if (level >= def.maxLevel) return { level, have: 0, need: 0, maxed: true };
  let left = shards - def.unlockShards;
  for (let i = 0; i < level - 1; i++) left -= def.levelShards[i]!;
  return { level, have: left, need: def.levelShards[level - 1]!, maxed: false };
}

/** ilvl khi rèn = cấp người chơi, kẹp trong cảnh giới của Đồ Phổ. */
export const forgeIlvl = (def: IdleBlueprintDef, level: number): number => Math.max(REALM_START[def.realm] ?? 1, level);

export function forgeCost(def: IdleBlueprintDef, level: number): { ore: number; linhThach: number; ilvl: number } {
  const ilvl = forgeIlvl(def, level);
  const step = 1 + (ilvl - (REALM_START[def.realm] ?? 1));
  return {
    ilvl,
    ore: Math.ceil(def.oreCost.base * Math.pow(def.oreCost.growth, step - 1)),
    linhThach: Math.ceil(def.linhThachCost.base * Math.pow(def.linhThachCost.growth, step - 1)),
  };
}

/** Trọng số phẩm chất sau khi cộng dịch theo cấp Đồ Phổ; chuẩn hóa về tổng 1. */
export function qualityOdds(def: IdleBlueprintDef, level: number): number[] {
  const w = def.qualityWeights.map((x, q) => x * Math.exp(def.qualityShiftPerLevel * Math.max(0, level - 1) * q));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  return w.map((x) => x / sum);
}

export function pickQuality(odds: readonly number[], r: number): Quality {
  let acc = 0;
  for (let q = 0; q < odds.length; q++) {
    acc += odds[q]!;
    if (r < acc) return q as Quality;
  }
  return (IDLE_QUALITY_COUNT - 1) as Quality;
}

export const gearList = (s: IdleSave): OwnedItem[] => IDLE_SLOTS.map((k) => s.gear[k]).filter((x): x is OwnedItem => !!x);
export const meridianOf = (s: IdleSave): RefMeridian => ({ cong: s.meridian.cong, thu: s.meridian.thu, menh: s.meridian.menh });

export function buildOf(s: IdleSave, items: readonly GearItem[] = gearList(s)): IdleBuild {
  return refBuild(s.path, s.level, { items: [...items] }, meridianOf(s));
}

export interface Power {
  dps: number;
  ehp: number;
  lc: number;
}

/** DPS tham chiếu (30 s vào bù nhìn, như `idleBalance.dpsRef`) + EHP + lực chiến. Chạy ~vài ms. */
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

/** Chênh lệch (mới − cũ) dùng cho tooltip so sánh. */
export const deltaPower = (a: Power, b: Power): Power => ({ dps: b.dps - a.dps, ehp: b.ehp - a.ehp, lc: b.lc - a.lc });

/** Δ lực chiến khi đeo `item` vào ô của nó (thay món đang mặc nếu có). */
export function swapDelta(s: IdleSave, item: OwnedItem, now: Power = powerOf(buildOf(s))): Power {
  const items = gearList(s).filter((g) => g.slot !== item.slot);
  items.push(item);
  return deltaPower(now, powerOf(buildOf(s, items)));
}

// ---- Rèn ----

export type ForgeError = 'locked' | 'ore' | 'linhThach' | 'bag';
export const BAG_SIZE = 60;

export function forgeCheck(s: IdleSave, id: string): ForgeError | null {
  const def = bpDef(id);
  const lv = bpLevel(def, s.blueprints[id]?.shards ?? 0);
  if (lv === 0) return 'locked';
  const c = forgeCost(def, s.level);
  if ((s.ores[def.ore] ?? 0) < c.ore) return 'ore';
  if (s.linhThach < c.linhThach) return 'linhThach';
  if (s.bag.length >= BAG_SIZE) return 'bag';
  return null;
}

/** Rèn một món. Trả (save mới, món) hoặc lỗi. Xác định theo `counter` (server thật dùng seed `forge:<slot>:<n>`). */
export function forgeOnce(s: IdleSave, id: string): { save: IdleSave; item: OwnedItem } | { error: ForgeError } {
  const err = forgeCheck(s, id);
  if (err) return { error: err };
  const def = bpDef(id);
  const lv = bpLevel(def, s.blueprints[id]!.shards);
  const c = forgeCost(def, s.level);
  const q = pickQuality(qualityOdds(def, lv), makeRng(hashSeed('forge', id, s.counter))());
  const item: OwnedItem = { uid: `it${s.counter}`, slot: def.slot as IdleSlot, q, ilvl: c.ilvl, bp: lv, plus: 0, from: id };
  return {
    item,
    save: { ...s, counter: s.counter + 1, ores: { ...s.ores, [def.ore]: (s.ores[def.ore] ?? 0) - c.ore }, linhThach: s.linhThach - c.linhThach, bag: [...s.bag, item] },
  };
}

// ---- Ải ----

export const stageOf = (id: string): IdleStageDef => {
  const st = IDLE_STAGES.find((x) => x.id === id);
  if (!st) throw new Error(`Ải ${id} không tồn tại`);
  return st;
};

export const bossAt = (stageId: string, tier: number) => IDLE_BOSSES.find((b) => b.stage === stageId && b.tier === tier) ?? null;

export const stageUnlocked = (s: IdleSave, st: IdleStageDef): boolean => !st.requires || (s.clears[st.requires] ?? 0) >= stageOf(st.requires).tiers;

/** Tầng cao nhất được chọn: tầng đã thắng + 1, nhưng bị chặn bởi Ải Chủ chưa hạ ở tầng bội số. */
export function maxTier(s: IdleSave, st: IdleStageDef): number {
  let top = Math.min(st.tiers, (s.clears[st.id] ?? 0) + 1);
  for (const b of IDLE_BOSSES) if (b.stage === st.id && b.tier < top && !s.bossesDone.includes(b.id)) top = b.tier;
  return Math.max(1, top);
}

/** Phần thưởng một trận thắng ở `tier` (kỳ vọng, đã nhân `rewardGrowth^(tier−1)`). */
export function rewardAt(st: IdleStageDef, tier: number): Required<Pick<IdleRewardDef, 'tuVi' | 'linhThach'>> & { ores: Record<string, [number, number]> } {
  const m = Math.pow(st.rewardGrowth, tier - 1);
  const ores: Record<string, [number, number]> = {};
  for (const [k, [a, b]] of Object.entries(st.reward.ores ?? {})) ores[k] = [Math.max(1, Math.round(a * m)), Math.max(1, Math.round(b * m))];
  return { tuVi: Math.round((st.reward.tuVi ?? 0) * m), linhThach: Math.round((st.reward.linhThach ?? 0) * m), ores };
}

export interface FightSummary {
  winner: IdleBattleResult['winner'];
  seconds: number;
  waves: number;
  wavesTotal: number;
  hpFrac: number;
}

export function fight(s: IdleSave, stageId: string, tier: number, boss: boolean, keepEvents = false): { result: IdleBattleResult; summary: FightSummary } | null {
  const build = buildOf(s);
  const seed = hashSeed('fight', stageId, tier, s.counter);
  let result: IdleBattleResult;
  if (boss) {
    const sb = bossBattle(stageId, tier);
    if (!sb) return null;
    result = simulateBattle({ seed, sideA: build, sideB: sb, marks: IDLE_MARK_RULES, maxSec: 120, noEvents: !keepEvents });
  } else {
    result = stageBattle(build, stageId, tier, seed, { noEvents: !keepEvents });
  }
  const wavesTotal = boss ? 1 : stageOf(stageId).waves.length;
  return { result, summary: { winner: result.winner, seconds: result.seconds, waves: result.wavesCleared, wavesTotal, hpFrac: result.stats.hpFracA } };
}

// ---- Thu Hoạch offline ----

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

/** Hồ sơ cày: N trận có hạt → tỉ lệ thắng + chu kỳ trận. */
export function farmProfile(s: IdleSave, stage: string, tier: number, n = 8): { win: number; cycle: number } {
  const build = buildOf(s);
  let wins = 0;
  let secs = 0;
  for (let i = 0; i < n; i++) {
    const r = stageBattle(build, stage, tier, hashSeed('profile', stage, tier, i));
    if (r.winner === 'A') wins++;
    secs += r.seconds;
  }
  return { win: wins / n, cycle: secs / n + RUN_OVERHEAD_SEC };
}

/** Cộng thưởng kỳ vọng của `runs` trận thắng vào save (Tu Vi → lên cấp nếu không bị cổng chặn). */
export function applyRewards(s: IdleSave, stage: string, tier: number, runs: number): { save: IdleSave; rep: Omit<HarvestReport, 'seconds' | 'capped' | 'fellBack'> } {
  const st = stageOf(stage);
  const rw = rewardAt(st, tier);
  const ores: Record<string, number> = {};
  for (const [k, [a, b]] of Object.entries(rw.ores)) ores[k] = Math.floor(((a + b) / 2) * runs);
  const shards: Record<string, number> = {};
  for (const [k, p] of Object.entries(st.reward.shards ?? {})) {
    const n = Math.floor(p * runs);
    if (n > 0) shards[k] = n;
  }
  const next: IdleSave = { ...s, ores: { ...s.ores }, blueprints: { ...s.blueprints } };
  for (const [k, v] of Object.entries(ores)) next.ores[k] = (next.ores[k] ?? 0) + v;
  for (const [k, v] of Object.entries(shards)) next.blueprints[k] = { shards: (next.blueprints[k]?.shards ?? 0) + v };
  next.linhThach += rw.linhThach * runs;
  next.tuVi += rw.tuVi * runs;
  const before = next.level;
  while (next.level < MAX_LEVEL) {
    const gate = LEVEL_GATE[next.level];
    if (gate && !next.bossesDone.includes(gate)) {
      next.tuVi = Math.min(next.tuVi, xpNeed(next.level));
      break;
    }
    const need = xpNeed(next.level);
    if (next.tuVi < need) break;
    next.tuVi -= need;
    next.level++;
  }
  return { save: next, rep: { runs, stage, tier, tuVi: rw.tuVi * runs, linhThach: rw.linhThach * runs, ores, shards, levelsGained: next.level - before } };
}

export function harvest(s: IdleSave, now: number): { save: IdleSave; report: HarvestReport } {
  const raw = Math.max(0, (now - s.lastSettleTs) / 1000);
  const seconds = Math.min(raw, OFFLINE_CAP_SEC);
  let { stage, tier } = s.farm;
  let prof = farmProfile(s, stage, tier);
  let fellBack = false;
  // thua nhiều: lùi về tầng thấp nhất còn thắng ≥ 90%
  while (prof.win < 0.5 && tier > 1) {
    tier = Math.max(1, tier - 1);
    fellBack = true;
    prof = farmProfile(s, stage, tier);
    if (prof.win >= 0.9) break;
  }
  const runs = prof.win > 0 ? Math.floor(seconds / prof.cycle) : 0;
  const { save, rep } = applyRewards(s, stage, tier, Math.floor(runs * prof.win));
  return { save: { ...save, lastSettleTs: now, counter: save.counter + 1 }, report: { ...rep, runs, seconds, capped: raw > OFFLINE_CAP_SEC, fellBack } };
}

export const MERIDIAN_KEYS = MERIDIAN_LINES;
export const TICKS = TICKS_PER_SEC;

/** Save khởi đầu cho người mới: cấp 1, đủ Khoáng/Đồ Phổ để rèn món đầu ngay trong phiên đầu. */
export function newSave(now: number, path = 'kiem_tu'): IdleSave {
  const blueprints: Record<string, BlueprintState> = {};
  for (const b of IDLE_BLUEPRINTS) if (b.realm === 0) blueprints[b.id] = { shards: b.unlockShards };
  return {
    path,
    level: 1,
    tuVi: 0,
    linhThach: 600,
    ores: { kt_thanh_mach: 600 },
    meridian: { cong: 0, thu: 0, menh: 0 },
    gear: {},
    bag: [],
    blueprints,
    clears: {},
    bossesDone: [],
    farm: { stage: IDLE_STAGES[0]!.id, tier: 1 },
    lastSettleTs: now,
    counter: 1,
  };
}
