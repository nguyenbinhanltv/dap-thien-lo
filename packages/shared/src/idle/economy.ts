// Trạng thái nhân vật idle và kinh tế (rèn Luyện Bảo, phần thưởng, trang bị rơi, Kinh Mạch, lên cấp). Hàm thuần theo `IdleCharState`:
// các hàm đổi trực tiếp `st` (server clone trước khi gọi để commit nguyên tử). Dùng chung server (chính thức) và `idle:progress`.
// SSOT: docs/handbook/idle-design.md mục 7, 8, 10.
import { xpNeed } from '../formulas';
import type { Quality } from '../itemtypes';
import { itemPoints, IDLE_GEAR_SLOTS, type GearItem, type GearSys, type IdleMeridian } from './gear';
import type { IdleData } from './validate';
import type { IdleBlueprintDef, IdleBossDef, IdleRewardDef, IdleStageDef, IdleTacticRule } from './types';
import type { IdleBuild } from './simtypes';
import type { IdleTowerState } from './tower';
import type { IdleQuestState } from './quest';
import type { IdleAlchState } from './alchemy';
import type { IdleCompanionState } from './companion';
import type { IdleShopState } from './shop';

/** Cấp đầu của từng đại cảnh giới (khớp `REALM_MUL` ở formulas.ts). */
export const IDLE_REALM_START = [1, 16, 20, 24, 28, 32, 36, 40, 44] as const;
export const realmOfLevel = (lv: number): number => {
  let r = 0;
  for (let i = 0; i < IDLE_REALM_START.length; i++) if (lv >= (IDLE_REALM_START[i] as number)) r = i;
  return r;
};
export const realmStartLevel = (r: number): number => IDLE_REALM_START[r] ?? 1;
/** Trần cấp mô phỏng/dữ liệu mẫu hiện có (P2: tới Dương Thực 47). */
export const IDLE_SIM_MAX_LEVEL = 47;

/**
 * Tu Vi cần mỗi cấp trong game idle. Như `xpNeed`, trừ Anh Biến 32–35: bảng game cũ chỉ ~55 nghìn/cấp (0,5 giờ/cấp của chương cũ) làm cảnh giới này
 * qua trong nửa ngày; idle nối tiếp Hóa Thần (257 nghìn cấp 31) để nhịp liền mạch.
 */
const IDLE_XP_ANH_BIEN = [265_000, 272_000, 279_000, 286_000] as const;
export const idleXpNeed = (level: number): number => (level >= 32 && level <= 35 ? (IDLE_XP_ANH_BIEN[level - 32] as number) : xpNeed(level));

export const KM_COST0 = 60;
export const KM_GROWTH = 1.1;
export const IDLE_FORGE_QUEUE_MAX = 3;
/** Khoáng nhận lại khi phân giải món rơi không mặc. */
export const SALVAGE_ORE = 3;

export type IdleStats = { atk: number; def: number; hp: number; mp: number };

/** Trạng thái lưu của một nhân vật idle (JSON được). */
export interface IdleCharState {
  v: 1;
  /** Phiên bản trạng thái: tăng 1 mỗi lần commit; store từ chối commit lệch `seq` (chống áp hai lần). */
  seq: number;
  /** `reqId` lớn nhất đã áp (chống gửi lại sau khi rớt kết nối); client phải đánh số tăng dần. */
  lastReq: number;
  path: string;
  level: number;
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
  items: Record<string, GearItem>;
  km: IdleMeridian;
  /** Model nhân vật (chỉ hình): không có = Kiếm tu theo giới; `lam_thon` = Lâm Thồn (cấp ≥ `IDLE_LT_UNLOCK_LEVEL`). Lưu trong `characters.idle_state`. */
  model?: 'lam_thon';
  /** Pháp Lệnh người chơi chỉnh; rỗng = dùng mẫu của hướng tu. */
  tactics: IdleTacticRule[];
  ult?: IdleBuild['ult'];
  /** Tầng cao nhất đã thắng theo Ải. */
  best: Record<string, number>;
  bossDone: string[];
  farm: { stage: string; tier: number; batch: number } | null;
  /** Đạp Thiên Tháp: kỷ lục mùa và toàn thời (không có = chưa leo). */
  tower?: IdleTowerState;
  /** Tự Đẩy Tầng (U3): công tắc + số thắng/thua liên tiếp. Không có = bật mặc định, chuỗi 0. */
  auto?: { push: boolean; w: number; l: number };
  /** Mốc Thưởng đã nhận (`<Ải>:<t10|t20|boss>`), mỗi mốc một lần. */
  claimed?: string[];
  /** Vé Quét Ải (nguyên liệu `ve_quet` trong DB). */
  tickets?: number;
  /** Nguyên liệu "túi" (Tín Vật, Đạo Bài, Dược Liệu, đan…): id → số lượng, bảng `materials` trong DB. */
  bag?: Record<string, number>;
  /** Nhật Khóa / Tuần Khóa (P7-1): tiến độ nhiệm vụ và rương đã nhận. */
  quest?: IdleQuestState;
  /** Luyện Đan Phòng (P7-2): 3 khe mẻ đan. */
  alch?: IdleAlchState;
  /** Linh Bạn (P7-3). */
  companion?: IdleCompanionState;
  /** Bảo Các (U8 thật): đã mua trong ngày, số lần Đổi Khoáng, Gói Đạo Hữu Mới. */
  shop?: IdleShopState;
  /** Đồ Phổ mở khóa mà người chơi đã xem (tắt chấm báo "Đồ Phổ mới"). */
  bpSeen?: string[];
  /**
   * Mốc chốt sổ (ms, giờ server; cột `characters.last_settle_ts`): thưởng theo thời gian đã trả tới mốc này. Thu Hoạch offline tính từ đây; trận cày idle
   * thắng trả trước cả chu kỳ phía sau nên đẩy mốc tới cuối chu kỳ (có thể nằm trong tương lai gần), trận chơi tay chỉ tính thời gian sau mốc (`actionPaidFrom`).
   */
  lastSettleTs: number;
}

/**
 * Mốc chốt sổ của commit kế: tăng chặt (so sánh-và-đặt `expectSettleTs` của DB), không lùi dưới `now`, và không trước `paidUntil` (cuối phần thời gian
 * vừa được trả trước). Lưu vào DB cùng commit nên sống qua rời hub lẫn khởi động lại server.
 */
export const nextSettleTs = (now: number, prev: number, paidUntil = 0): number => Math.max(now, prev + 1, paidUntil);

export function newCharState(path: string, now: number): IdleCharState {
  return {
    v: 1,
    seq: 0,
    lastReq: -1,
    path,
    level: 1,
    tuVi: 0,
    linhThach: 0,
    ores: {},
    shards: {},
    items: Object.fromEntries(IDLE_GEAR_SLOTS.map((slot) => [slot, { slot, q: 0 as Quality, ilvl: 1, bp: 1 }])),
    km: { cong: 0, thu: 0, menh: 0 },
    tactics: [],
    best: {},
    bossDone: [],
    farm: null,
    lastSettleTs: now,
  };
}

export const rewardScale = (stage: IdleStageDef, tier: number): number => Math.pow(stage.rewardGrowth, tier - 1);

/** Cấp Đồ Phổ từ số mảnh: 0 = chưa mở; k ≥ 1 theo `unlockShards` và `levelShards`. */
export function bpLevel(bp: IdleBlueprintDef, shards: number): number {
  if (shards < bp.unlockShards) return 0;
  let left = shards - bp.unlockShards;
  let lv = 1;
  for (const need of bp.levelShards) {
    if (left < need) break;
    left -= need;
    lv++;
  }
  return lv;
}

/** Chi phí rèn một món theo cấp nhân vật (idle-design mục 7): bậc = 1 + cấp − cấp đầu cảnh giới của Đồ Phổ. */
export function forgeCost(bp: IdleBlueprintDef, level: number): { ore: number; linhThach: number } {
  const step = Math.max(1, level - realmStartLevel(bp.realm) + 1);
  return {
    ore: Math.ceil(bp.oreCost.base * Math.pow(bp.oreCost.growth, step - 1)),
    linhThach: Math.ceil(bp.linhThachCost.base * Math.pow(bp.linhThachCost.growth, step - 1)),
  };
}

/** Trọng số phẩm chất khi rèn ở cấp Đồ Phổ `lv`: `qualityWeights[q] × exp(qualityShiftPerLevel × (lv−1) × q)`. */
function forgeWeights(bp: IdleBlueprintDef, lv: number): number[] {
  return bp.qualityWeights.map((x, q) => x * Math.exp(bp.qualityShiftPerLevel * Math.max(0, lv - 1) * q));
}

/** Xác suất từng phẩm chất khi rèn (chuẩn hóa về tổng 1). Client dùng để hiển thị; `pickForgeQuality` rút từ cùng phân phối. */
export function forgeQualityOdds(bp: IdleBlueprintDef, lv: number): number[] {
  const w = forgeWeights(bp, lv);
  const sum = w.reduce((a, c) => a + c, 0) || 1;
  return w.map((x) => x / sum);
}

export function pickForgeQuality(bp: IdleBlueprintDef, lv: number, rng: () => number): Quality {
  const w = forgeWeights(bp, lv);
  const sum = w.reduce((a, c) => a + c, 0);
  let r = rng() * sum;
  for (let q = 0; q < w.length; q++) {
    r -= w[q] as number;
    if (r <= 0) return q as Quality;
  }
  return 0;
}

/** Giá trị so sánh một món (tổng điểm chỉ số quy đổi). */
export function itemValue(sys: GearSys, it: GearItem, level: number): number {
  const p = itemPoints(sys, it, level);
  return p.atk + p.def + p.hp / 8 + p.mp / 4;
}

/** Đồ Phổ dùng cho ô: cảnh giới hiện tại nếu đã mở, không thì cảnh giới thấp hơn gần nhất đã mở. */
export function bestBlueprint(st: IdleCharState, data: Pick<IdleData, 'blueprints'>, slot: string): { bp: IdleBlueprintDef; lv: number } | null {
  for (let r = realmOfLevel(st.level); r >= 0; r--) {
    const bp = data.blueprints.find((b) => b.slot === slot && b.realm === r);
    const lv = bp ? bpLevel(bp, st.shards[bp.id] ?? 0) : 0;
    if (bp && lv > 0) return { bp, lv };
  }
  return null;
}

export type ForgeResult = { ok: true; item: GearItem; equipped: boolean; ore: number; linhThach: number } | { ok: false; err: 'slot' | 'locked' | 'ore' | 'linhThach' };

/** Rèn một món vào ô `slot`: tiêu nguyên liệu, roll phẩm chất, mặc nếu tốt hơn món đang mặc. */
export function forgeOnce(st: IdleCharState, data: Pick<IdleData, 'blueprints'>, sys: GearSys, slot: string, rng: () => number): ForgeResult {
  if (!(IDLE_GEAR_SLOTS as readonly string[]).includes(slot)) return { ok: false, err: 'slot' };
  const b = bestBlueprint(st, data, slot);
  if (!b) return { ok: false, err: 'locked' };
  const c = forgeCost(b.bp, st.level);
  if ((st.ores[b.bp.ore] ?? 0) < c.ore) return { ok: false, err: 'ore' };
  if (st.linhThach < c.linhThach) return { ok: false, err: 'linhThach' };
  st.ores[b.bp.ore] = (st.ores[b.bp.ore] ?? 0) - c.ore;
  st.linhThach -= c.linhThach;
  const item: GearItem = { slot, q: pickForgeQuality(b.bp, b.lv, rng), ilvl: st.level, bp: b.lv };
  const cur = st.items[slot];
  const equipped = !cur || itemValue(sys, item, st.level) > itemValue(sys, cur, st.level);
  if (equipped) st.items[slot] = item;
  return { ok: true, item, equipped, ...c };
}

/** Rèn tự động: ô yếu nhất trước; dừng khi hết nguyên liệu/Linh Thạch hoặc đủ `max` món. Trả số món rèn. */
export function forgeAll(st: IdleCharState, data: Pick<IdleData, 'blueprints'>, sys: GearSys, rng: () => number, max = 400): number {
  let n = 0;
  for (let guard = 0; guard < max; guard++) {
    const slots = IDLE_GEAR_SLOTS.slice().sort((a, b) => itemValue(sys, st.items[a] as GearItem, st.level) - itemValue(sys, st.items[b] as GearItem, st.level));
    let did = false;
    for (const slot of slots) {
      if (forgeOnce(st, data, sys, slot, rng).ok) {
        n++;
        did = true;
        break;
      }
    }
    if (!did) break;
  }
  return n;
}

/** Trang bị rơi: mặc nếu tốt hơn, không thì phân giải ra Khoáng của cảnh giới `oreByRealm`. Trả số món mặc. */
export function rollDrops(
  st: IdleCharState,
  sys: GearSys,
  drop: { chance: number; weights: number[] },
  times: number,
  rng: () => number,
  oreByRealm: readonly string[],
): number {
  const e = drop.chance * times;
  const n = Math.floor(e) + (rng() < e - Math.floor(e) ? 1 : 0);
  const sum = drop.weights.reduce((a, c) => a + c, 0);
  let worn = 0;
  for (let i = 0; i < n; i++) {
    let r = rng() * sum;
    let q = 0;
    for (let k = 0; k < drop.weights.length; k++) {
      r -= drop.weights[k] as number;
      if (r <= 0) {
        q = k;
        break;
      }
    }
    const slot = IDLE_GEAR_SLOTS[Math.floor(rng() * IDLE_GEAR_SLOTS.length)] as string;
    const cand: GearItem = { slot, q: q as Quality, ilvl: st.level, bp: 1 };
    if (itemValue(sys, cand, st.level) > itemValue(sys, st.items[slot] as GearItem, st.level)) {
      st.items[slot] = cand;
      worn++;
    } else {
      const ore = oreByRealm[realmOfLevel(st.level)];
      if (ore) st.ores[ore] = (st.ores[ore] ?? 0) + SALVAGE_ORE;
    }
  }
  return worn;
}

/** Làm tròn ngẫu nhiên: floor(x) + (rng() < phần lẻ ? 1 : 0). */
export function stochRound(x: number, rng: () => number): number {
  const f = Math.floor(x);
  return f + (rng() < x - f ? 1 : 0);
}

/** Cộng phần thưởng `times` lần (khoảng khoáng lấy trung bình, mảnh Đồ Phổ lấy mẫu có hạt). */
export function applyReward(
  st: IdleCharState,
  sys: GearSys,
  r: IdleRewardDef,
  times: number,
  scale: number,
  rng: () => number,
  oreByRealm: readonly string[],
): void {
  if (r.drop) rollDrops(st, sys, r.drop, times, rng, oreByRealm);
  // Mọi số dư là SỐ NGUYÊN (DB/sổ cái chỉ nhận nguyên): làm tròn ngẫu nhiên có hạt, kỳ vọng giữ nguyên (0,18 Tu Vi = 18% cơ hội +1).
  st.tuVi += stochRound((r.tuVi ?? 0) * scale * times, rng);
  st.linhThach += stochRound((r.linhThach ?? 0) * scale * times, rng);
  for (const [id, [lo, hi]] of Object.entries(r.ores ?? {})) st.ores[id] = (st.ores[id] ?? 0) + stochRound(((lo + hi) / 2) * times, rng);
  for (const [id, p] of Object.entries(r.shards ?? {})) {
    const e = p * times;
    st.shards[id] = (st.shards[id] ?? 0) + Math.floor(e) + (rng() < e - Math.floor(e) ? 1 : 0);
  }
}

/** Ải Chủ Đột Phá chặn cấp cuối mỗi đại cảnh giới: trả (cấp bị chặn → id Ải Chủ). */
export function levelGates(data: Pick<IdleData, 'bosses' | 'stages'>): Map<number, string> {
  const gates = new Map<number, string>();
  for (const b of data.bosses) {
    if (!b.breakthrough) continue;
    const st = data.stages.find((s) => s.id === b.stage);
    if (st) gates.set(realmStartLevel(st.realm + 1) - 1, b.id);
  }
  return gates;
}

/** Lên cấp bằng Tu Vi; dừng ở cấp bị chặn khi chưa qua Ải Chủ Đột Phá. Trả true nếu lên ít nhất một cấp. */
export function levelUp(st: IdleCharState, gates: ReadonlyMap<number, string>): boolean {
  let up = false;
  for (;;) {
    const gate = gates.get(st.level);
    const blocked = st.level >= IDLE_SIM_MAX_LEVEL || (gate !== undefined && !st.bossDone.includes(gate));
    const need = idleXpNeed(st.level);
    if (blocked) {
      // Ở cổng: Tu Vi dừng ở mức đầy (khớp `addTuVi` của offline).
      if (st.tuVi > need) st.tuVi = need;
      break;
    }
    if (st.tuVi < need) break;
    st.tuVi -= need;
    st.level++;
    up = true;
  }
  return up;
}

export const kmCap = (st: Pick<IdleCharState, 'level'>): number => 10 * (realmOfLevel(st.level) + 1);
/** Hướng tu (SSOT cho server, client, bot): từ 08/12 chỉ còn MỘT lối chơi, Kiếm tu (Lạc Kiếm Quyết). Lâm Thồn chỉ còn là model (`IDLE_MODELS`). */
export const IDLE_PATHS = ['kiem_tu'] as const;
export type IdlePathId = (typeof IDLE_PATHS)[number];
/**
 * Model nhân vật (CHỈ hình, không đổi chiêu/chỉ số/Pháp Lệnh): `kiem_tu` = Kiếm tu nam/nữ theo giới lúc tạo nhân vật (`appearance.g`),
 * `lam_thon` = Lâm Thồn, mở từ cấp `IDLE_LT_UNLOCK_LEVEL`. Đổi qua lại tự do bằng `idle.model` (server kiểm cấp).
 */
export const IDLE_MODELS = ['kiem_tu', 'lam_thon'] as const;
export type IdleModelId = (typeof IDLE_MODELS)[number];
export const IDLE_LT_MODEL = 'lam_thon' satisfies IdleModelId;
export const IDLE_LT_UNLOCK_LEVEL = 30;
export const isIdleModel = (v: unknown): v is IdleModelId => typeof v === 'string' && (IDLE_MODELS as readonly string[]).includes(v);
/** Model đang dùng (không khai = Kiếm tu). */
export const modelOf = (st: { model?: string }): IdleModelId => (st.model === IDLE_LT_MODEL ? IDLE_LT_MODEL : 'kiem_tu');
/** Đủ cấp dùng model `m` (Kiếm tu luôn dùng được). */
export const modelUnlocked = (level: number, m: IdleModelId): boolean => m !== IDLE_LT_MODEL || level >= IDLE_LT_UNLOCK_LEVEL;

export const kmCost = (k: number): number => Math.ceil(KM_COST0 * Math.pow(KM_GROWTH, k));

/** Nâng một tuyến Kinh Mạch một cấp. */
export function kmUpgrade(st: IdleCharState, line: keyof IdleMeridian): 'ok' | 'cap' | 'linhThach' {
  if (st.km[line] >= kmCap(st)) return 'cap';
  const c = kmCost(st.km[line]);
  if (st.linhThach < c) return 'linhThach';
  st.linhThach -= c;
  st.km[line]++;
  return 'ok';
}

/** Kinh Mạch tự động (công cụ mô phỏng): tiêu Linh Thạch dư, giữ dự trữ cho lần rèn kế. */
export function kmAuto(st: IdleCharState): boolean {
  let changed = false;
  for (let guard = 0; guard < 500; guard++) {
    const line = (['cong', 'thu', 'menh'] as const).slice().sort((a, b) => st.km[a] - st.km[b]).find((l) => st.km[l] < kmCap(st));
    if (!line) break;
    const reserve = 150 * Math.pow(1.15, Math.max(0, st.level - realmStartLevel(realmOfLevel(st.level))));
    if (st.linhThach - kmCost(st.km[line]) < reserve) break;
    kmUpgrade(st, line);
    changed = true;
  }
  return changed;
}

/** Ải đã mở: không yêu cầu, hoặc Ải Chủ của Ải `requires` đã qua. */
export function stageUnlocked(st: IdleCharState, data: Pick<IdleData, 'bosses'>, s: IdleStageDef): boolean {
  if (!s.requires) return true;
  return data.bosses.some((b) => b.stage === s.requires && st.bossDone.includes(b.id));
}

/** Có được vào Tầng `tier` của Ải không: Ải đã mở và tầng ≤ tầng cao nhất đã thắng + 1. */
export function canEnter(st: IdleCharState, data: Pick<IdleData, 'bosses'>, s: IdleStageDef, tier: number): boolean {
  return Number.isInteger(tier) && tier >= 1 && tier <= s.tiers && stageUnlocked(st, data, s) && tier <= (st.best[s.id] ?? 0) + 1;
}

export const bossAt = (data: Pick<IdleData, 'bosses'>, stage: string, tier: number): IdleBossDef | undefined => data.bosses.find((b) => b.stage === stage && b.tier === tier);
