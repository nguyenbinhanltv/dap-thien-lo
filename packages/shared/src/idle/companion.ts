// Linh Bạn (P7-3): một đồng hành "hiện thân thường trực" cạnh người chơi — KHÔNG có HP, không bị địch nhắm, không chết (Q3), nên không đổi
// logic chọn mục tiêu/hàng của mô phỏng và giữ bất biến "xác định theo (đầu vào, hạt)". Chỉ số suy ra từ chủ (ATK/HP chủ × hệ số cấp Linh Bạn),
// không có trang bị riêng. Không vào snapshot Luận Đạo ở v1 (Q1). SSOT: docs/handbook/idle-design.md mục 6.5.
import type { IdleCharState } from './economy';
import { questGold } from './quest';
import type { IdleData } from './validate';
import type { Element } from '../elements';

export const COMPANION_UNLOCK_LEVEL = 24;
export const COMPANION_MAX_LEVEL = 10;
/** Sau khi đổi Linh Bạn đi cùng, khóa đổi tiếp bấy nhiêu ms (khỏi lách PvP/Tháp). */
export const COMPANION_SWITCH_LOCK_MS = 10 * 60_000;
/** Công tắc tắt nhanh toàn hệ (rủi ro R1). */
export const COMPANION_ENABLED = true;

export type CompanionRole = 'strike' | 'guard' | 'support';

export interface CompanionDef {
  id: string;
  role: CompanionRole;
  element?: Element;
  /** Chu kỳ ra tay (giây). */
  every: number;
  /** Hệ số cơ sở: strike = × ATK chủ mỗi nhịp; guard = khiên × HP tối đa chủ; support = hồi × HP tối đa chủ. */
  power: number;
  /** Mẫu nhận miễn phí ở cấp 24 (chọn 1 trong các mẫu `free`); mẫu còn lại mở bằng mảnh `lb_<id>`. */
  free: boolean;
  /** Mảnh `lb_<id>` để nâng từ cấp k lên k+1 (độ dài `COMPANION_MAX_LEVEL - 1`) và Linh Thạch tương đương (phút cày). */
  shardCost: number[];
  goldMinutes: number[];
  /** Dạ Đăng Linh: giảm sát thương nhận 10% trong 3 s mỗi khi chủ rơi dưới 50% HP (hồi chiêu 10 s). */
  guardOnLow?: boolean;
}

const SHARDS = [1, 1, 2, 2, 3, 3, 4, 4, 5];
const GOLD_MIN = [3, 4, 6, 8, 11, 14, 18, 24, 30];

export const COMPANIONS: readonly CompanionDef[] = [
  { id: 'lb_tuyet_vi_ho', role: 'strike', element: 'thuy', every: 1.6, power: 0.175, free: true, shardCost: SHARDS, goldMinutes: GOLD_MIN },
  { id: 'lb_moc_giap_khoi', role: 'guard', every: 8, power: 0.07, free: true, shardCost: SHARDS, goldMinutes: GOLD_MIN },
  { id: 'lb_thanh_phong_kiem_dong', role: 'strike', element: 'kim', every: 1.1, power: 0.108, free: false, shardCost: SHARDS, goldMinutes: GOLD_MIN },
  { id: 'lb_da_dang_linh', role: 'support', every: 1, power: 0.009, free: false, shardCost: SHARDS, goldMinutes: GOLD_MIN, guardOnLow: true },
];
export const companionDef = (id: string): CompanionDef | undefined => COMPANIONS.find((c) => c.id === id);

/** Mỗi cấp Linh Bạn cộng bấy nhiêu vào hệ số công suất (cấp 1 = 1,0). Trần ≈ +8% LC ở cấp tối đa, kiểm bằng `pnpm idle:comp`. */
export const COMPANION_LEVEL_STEP = 0.14;
export const companionLevelMul = (level: number): number => 1 + COMPANION_LEVEL_STEP * (Math.max(1, Math.min(COMPANION_MAX_LEVEL, level)) - 1);

/** Dạng gọn gắn vào `IdleBuild.companion` cho mô phỏng (đã nhân hệ số cấp). */
export interface IdleCompanionSim {
  id: string;
  role: CompanionRole;
  element?: Element;
  every: number;
  power: number;
  guardOnLow?: boolean;
}

/**
 * Phần EHP cộng thêm của Linh Bạn hộ/trợ khi tính Lực chiến (LC chỉ để so sánh): khiên/hồi duy trì trong 30 s, nhân hệ số giảm 0,25 vì
 * trận thật không luôn ở mức nguy hiểm. Linh Bạn xung đã nằm trong DPS đo bằng mô phỏng.
 */
export const COMPANION_SUSTAIN_DAMP = 0.25;
export function companionSustain(c: Pick<IdleCompanionSim, 'role' | 'power' | 'every' | 'guardOnLow'> | undefined): number {
  if (!c) return 0;
  const per30 = c.role === 'guard' ? (c.power * 30) / Math.max(0.1, c.every) : c.role === 'support' ? c.power * 30 : 0;
  return per30 * COMPANION_SUSTAIN_DAMP + (c.guardOnLow ? 0.02 : 0);
}

export function companionSim(def: CompanionDef, level: number): IdleCompanionSim {
  return { id: def.id, role: def.role, ...(def.element ? { element: def.element } : {}), every: def.every, power: def.power * companionLevelMul(level), ...(def.guardOnLow ? { guardOnLow: true } : {}) };
}

export interface IdleCompanionState {
  /** Mẫu đã có → cấp (1..`COMPANION_MAX_LEVEL`). */
  owned: Record<string, number>;
  /** Linh Bạn đi cùng. */
  active?: string;
  /** Giờ đổi Linh Bạn lần cuối (ms; 0 = chưa đổi). */
  switchedAt: number;
}
export const newCompanionState = (): IdleCompanionState => ({ owned: {}, switchedAt: 0 });

export type CompanionErr = 'comp_locked' | 'comp_bad' | 'comp_have' | 'comp_none' | 'comp_lock' | 'comp_max' | 'comp_shard' | 'comp_gold';

export const companionUnlocked = (st: Pick<IdleCharState, 'level'>): boolean => COMPANION_ENABLED && st.level >= COMPANION_UNLOCK_LEVEL;

/** Linh Bạn đang đi cùng, dạng mô phỏng (null nếu chưa có/không bật). */
export function activeCompanionSim(st: Pick<IdleCharState, 'companion' | 'level'>): IdleCompanionSim | null {
  if (!companionUnlocked(st)) return null;
  const id = st.companion?.active;
  const def = id ? companionDef(id) : undefined;
  const lv = id ? st.companion?.owned[id] : undefined;
  return def && lv ? companionSim(def, lv) : null;
}

/** Nhận mẫu đầu miễn phí (chọn 1 trong các mẫu `free`), một lần; tự đặt làm Linh Bạn đi cùng. */
export function companionClaimFirst(st: IdleCharState, id: string): 'ok' | CompanionErr {
  if (!companionUnlocked(st)) return 'comp_locked';
  const def = companionDef(id);
  if (!def || !def.free) return 'comp_bad';
  const c = (st.companion ??= newCompanionState());
  if (Object.keys(c.owned).length > 0) return 'comp_have';
  c.owned[id] = 1;
  c.active = id;
  return 'ok';
}

/** Đặt Linh Bạn đi cùng; khóa 10 phút sau mỗi lần đổi sang bạn khác. */
export function companionSet(st: IdleCharState, id: string, now: number): 'ok' | CompanionErr {
  if (!companionUnlocked(st)) return 'comp_locked';
  const c = st.companion;
  if (!c || !c.owned[id]) return 'comp_none';
  if (c.active === id) return 'ok';
  if (c.active && now - c.switchedAt < COMPANION_SWITCH_LOCK_MS) return 'comp_lock';
  c.active = id;
  c.switchedAt = now;
  return 'ok';
}

export function companionUpgradeCost(id: string, level: number): { shards: number; minutes: number } | null {
  const def = companionDef(id);
  if (!def || level < 1 || level >= COMPANION_MAX_LEVEL) return null;
  return { shards: def.shardCost[level - 1] as number, minutes: def.goldMinutes[level - 1] as number };
}

/** Mảnh `lb_<mẫu>` nằm trong `bag`. Mẫu chưa có: 1 mảnh mở khóa (mẫu không `free`), nâng cấp: theo `shardCost`. `gold` do server tính (quest.questGold). */
export function companionUp(st: IdleCharState, id: string, gold: (minutes: number) => number): 'ok' | CompanionErr {
  if (!companionUnlocked(st)) return 'comp_locked';
  const def = companionDef(id);
  if (!def) return 'comp_bad';
  const c = (st.companion ??= newCompanionState());
  const have = c.owned[id] ?? 0;
  const bag = (st.bag ??= {});
  if (have === 0) {
    // Mở khóa mẫu bằng mảnh (mẫu `free` chỉ nhận qua companionClaimFirst).
    if (def.free) return 'comp_bad';
    if ((bag[id] ?? 0) < 1) return 'comp_shard';
    bag[id] = (bag[id] ?? 0) - 1;
    if (bag[id] === 0) delete bag[id];
    c.owned[id] = 1;
    if (!c.active) c.active = id;
    return 'ok';
  }
  const cost = companionUpgradeCost(id, have);
  if (!cost) return 'comp_max';
  const g = gold(cost.minutes);
  if ((bag[id] ?? 0) < cost.shards) return 'comp_shard';
  if (st.linhThach < g) return 'comp_gold';
  bag[id] = (bag[id] ?? 0) - cost.shards;
  if (bag[id] === 0) delete bag[id];
  st.linhThach -= g;
  c.owned[id] = have + 1;
  return 'ok';
}

export interface CompanionModelView {
  id: string;
  /** 0 = chưa có. */
  level: number;
  /** Mảnh `lb_<id>` đang có. */
  shards: number;
  /** Chi phí nâng/mở tiếp (null = tối đa hoặc mẫu miễn phí chưa nhận). */
  next: { shards: number; gold: number } | null;
  free: boolean;
  role: CompanionRole;
}
export interface IdleCompanionView {
  unlocked: boolean;
  unlockLevel: number;
  /** Chưa có Linh Bạn nào: được nhận miễn phí một mẫu `free`. */
  canClaimFirst: boolean;
  active?: string;
  /** ms còn khóa đổi bạn (0 = đổi được). */
  switchLeftMs: number;
  models: CompanionModelView[];
}

export function companionView(st: Pick<IdleCharState, 'companion' | 'bag' | 'level'>, data: Pick<IdleData, 'stages'>, now: number): IdleCompanionView {
  const c = st.companion;
  const unlocked = companionUnlocked(st);
  const models = COMPANIONS.map((d): CompanionModelView => {
    const level = c?.owned[d.id] ?? 0;
    const cost = level > 0 ? companionUpgradeCost(d.id, level) : d.free ? null : { shards: 1, minutes: 0 };
    return { id: d.id, level, shards: st.bag?.[d.id] ?? 0, next: cost ? { shards: cost.shards, gold: questGold(data, st.level, cost.minutes) } : null, free: d.free, role: d.role };
  });
  return { unlocked, unlockLevel: COMPANION_UNLOCK_LEVEL, canClaimFirst: unlocked && Object.keys(c?.owned ?? {}).length === 0, ...(c?.active ? { active: c.active } : {}), switchLeftMs: c?.active ? Math.max(0, COMPANION_SWITCH_LOCK_MS - (now - c.switchedAt)) : 0, models };
}
