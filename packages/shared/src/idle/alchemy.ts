// Luyện Đan Phòng (P7-2): hàng đợi 3 mẻ idle, Dược Liệu + Linh Thạch → đan chiến (buff đúng MỘT trận Ải Chủ/Tháp/Tông Môn).
// Đan KHÔNG dùng ở cày/Thu Hoạch và KHÔNG dùng ở Luận Đạo (PvP công bằng, snapshot không đổi); không có đan nhảy cấp (Q10/Q11).
// Hàm thuần theo `IdleCharState`: server quyết định mọi thứ. SSOT: docs/handbook/idle-design.md mục 6.4.
import { realmOfLevel, type IdleCharState } from './economy';
import { questGold } from './quest';
import { capStats } from './formulas';
import type { IdleBuild } from './simtypes';
import type { IdleData } from './validate';

/** Dược Liệu 3 bậc theo nhóm cảnh giới (0–2 → bậc 1, 3–5 → bậc 2, 6–8 → bậc 3). Nguyên liệu `hb_*` trong bảng `materials`. */
export const HERB_IDS = ['hb_thanh_diep_thao', 'hb_ngoc_tuy_chi', 'hb_tu_ha_lien_tam'] as const;
export const herbTierOf = (level: number): number => Math.min(2, Math.floor(realmOfLevel(level) / 3));
/** Xác suất rơi 1 Dược Liệu mỗi trận cày thắng (≈ 0,15). */
export const HERB_DROP_RATE = 0.15;

export const ALCH_SLOTS = 3;
export const ALCH_BATCH_MAX = 3;
/** Tồn tối đa mỗi loại đan. */
export const PILL_STOCK_MAX = 20;
/** Một lượt đánh dùng tối đa bấy nhiêu loại đan khác nhau. */
export const PILLS_PER_BATTLE = 2;
/** Đan sư: −20% thời gian mẻ, 15% cơ hội +1 viên. */
export const ALCH_DANSU_TIME = 0.8;
export const ALCH_DANSU_BONUS = 0.15;
export const ALCH_DANSU_PATH = 'dan_su';

export type PillStat = 'atk' | 'def' | 'crit';
export interface PillDef {
  id: string;
  stat: PillStat;
  /** Bậc 1..3. */
  tier: number;
  /** atk/def: nhân (+pct); crit: cộng thẳng vào tỉ lệ chí mạng. */
  pct: number;
}
const PILL_KINDS: { key: string; stat: PillStat; pct: [number, number, number] }[] = [
  { key: 'dan_manh_luc', stat: 'atk', pct: [0.03, 0.05, 0.06] },
  { key: 'dan_kim_cuong', stat: 'def', pct: [0.06, 0.09, 0.12] },
  { key: 'dan_bao_huyet', stat: 'crit', pct: [0.03, 0.05, 0.06] },
];
export const PILLS: readonly PillDef[] = PILL_KINDS.flatMap((k) => k.pct.map((pct, i) => ({ id: `${k.key}_${i + 1}`, stat: k.stat, tier: i + 1, pct })));
export const pillDef = (id: string): PillDef | undefined => PILLS.find((p) => p.id === id);

export interface AlchRecipeDef {
  id: string;
  pill: string;
  tier: number;
  /** Dược Liệu bậc `tier` mỗi viên. */
  herbPerPill: number;
  /** Phút cày tương đương (Linh Thạch) mỗi viên. */
  goldMinutes: number;
  /** Thời gian một mẻ (giây). */
  sec: number;
}
const TIER_SEC = [600, 1800, 3600];
const TIER_HERB = [2, 2, 3];
const TIER_GOLD_MIN = [2, 4, 8];
export const ALCH_RECIPES: readonly AlchRecipeDef[] = PILLS.map((p) => ({ id: 'rc_' + p.id, pill: p.id, tier: p.tier, herbPerPill: TIER_HERB[p.tier - 1] as number, goldMinutes: TIER_GOLD_MIN[p.tier - 1] as number, sec: TIER_SEC[p.tier - 1] as number }));
export const alchRecipe = (id: string): AlchRecipeDef | undefined => ALCH_RECIPES.find((r) => r.id === id);
export const herbOfTier = (tier: number): string => HERB_IDS[tier - 1] as string;

export interface AlchJob {
  recipe: string;
  /** Số viên khi thu (đã gồm +1 của Đan sư, chốt lúc bắt đầu để xác định). */
  count: number;
  readyAt: number;
}
export interface IdleAlchState {
  slots: (AlchJob | null)[];
}
export const newAlchState = (): IdleAlchState => ({ slots: Array.from({ length: ALCH_SLOTS }, () => null) });

/** Luyện Đan Phòng mở sau khi hạ Ải Chủ đầu tiên. */
export const alchUnlocked = (st: Pick<IdleCharState, 'bossDone'>): boolean => st.bossDone.length > 0;
export const pillStock = (st: Pick<IdleCharState, 'bag'>, id: string): number => st.bag?.[id] ?? 0;
/** Bậc tối đa luyện được ở cảnh giới hiện tại (bậc công thức ≤ bậc Dược Liệu của cảnh giới). */
export const alchMaxTier = (level: number): number => herbTierOf(level) + 1;

export type AlchErr = 'alch_locked' | 'alch_bad' | 'alch_busy' | 'alch_herb' | 'alch_gold' | 'alch_cap' | 'alch_wait' | 'alch_empty';

export function alchCost(data: Pick<IdleData, 'stages'>, level: number, r: AlchRecipeDef, count: number): { herb: string; herbN: number; gold: number } {
  return { herb: herbOfTier(r.tier), herbN: r.herbPerPill * count, gold: questGold(data, level, r.goldMinutes * count) };
}

/** Bắt đầu mẻ: trừ Dược Liệu + Linh Thạch ngay, đặt giờ xong. `rng` chỉ dùng cho +1 viên của Đan sư. */
export function alchStart(st: IdleCharState, data: Pick<IdleData, 'stages'>, now: number, slot: number, recipeId: string, count: number, rng: () => number): 'ok' | AlchErr {
  if (!alchUnlocked(st)) return 'alch_locked';
  const r = alchRecipe(recipeId);
  if (!r || !Number.isInteger(slot) || slot < 0 || slot >= ALCH_SLOTS || !Number.isInteger(count) || count < 1 || count > ALCH_BATCH_MAX || r.tier > alchMaxTier(st.level)) return 'alch_bad';
  const a = (st.alch ??= newAlchState());
  while (a.slots.length < ALCH_SLOTS) a.slots.push(null);
  if (a.slots[slot]) return 'alch_busy';
  const dan = st.path === ALCH_DANSU_PATH;
  const bonus = dan && rng() < ALCH_DANSU_BONUS ? 1 : 0;
  const total = count + bonus;
  // Tồn + mẻ đang chờ + mẻ này không vượt trần (khỏi mất đan khi thu).
  const pending = a.slots.reduce((n, j) => n + (j && j.recipe === recipeId ? j.count : 0), 0);
  if (pillStock(st, r.pill) + pending + total > PILL_STOCK_MAX) return 'alch_cap';
  const c = alchCost(data, st.level, r, count);
  const bag = (st.bag ??= {});
  if ((bag[c.herb] ?? 0) < c.herbN) return 'alch_herb';
  if (st.linhThach < c.gold) return 'alch_gold';
  bag[c.herb] = (bag[c.herb] ?? 0) - c.herbN;
  if (bag[c.herb] === 0) delete bag[c.herb];
  st.linhThach -= c.gold;
  a.slots[slot] = { recipe: recipeId, count: total, readyAt: now + Math.round(r.sec * (dan ? ALCH_DANSU_TIME : 1) * 1000) };
  return 'ok';
}

/** Thu mẻ đã xong: cộng đan vào túi. Trả số viên và id đan. Mẻ chưa xong → `alch_wait`. Không hết hạn dù offline lâu. */
export function alchClaim(st: IdleCharState, now: number, slot: number): { pill: string; n: number } | AlchErr {
  const job = Number.isInteger(slot) ? st.alch?.slots[slot] : null;
  if (!job) return 'alch_empty';
  if (now < job.readyAt) return 'alch_wait';
  const r = alchRecipe(job.recipe);
  if (!r || !st.alch) return 'alch_bad';
  const bag = (st.bag ??= {});
  const have = bag[r.pill] ?? 0;
  const n = Math.max(0, Math.min(job.count, PILL_STOCK_MAX - have));
  bag[r.pill] = have + n;
  st.alch.slots[slot] = null;
  return { pill: r.pill, n };
}

export const alchReadyCount = (st: Pick<IdleCharState, 'alch'>, now: number): number => (st.alch?.slots ?? []).filter((j) => j && now >= j.readyAt).length;

/** Kiểm danh sách đan của một lượt đánh: tối đa 2 loại khác nhau, đúng id, có trong túi. Trả 'ok' hoặc 'no_pill'. */
export function pillsValid(st: Pick<IdleCharState, 'bag'>, pills: readonly string[] | undefined): 'ok' | 'no_pill' {
  if (!pills || pills.length === 0) return 'ok';
  if (pills.length > PILLS_PER_BATTLE || new Set(pills).size !== pills.length) return 'no_pill';
  // Hai viên cùng một chỉ số (vd. hai đan Mãnh Lực khác bậc) không cộng dồn: chặn để buff nhỏ, dễ đoán.
  const stats = pills.map((p) => pillDef(p)?.stat);
  if (stats.some((s) => !s) || new Set(stats).size !== stats.length) return 'no_pill';
  return pills.every((p) => pillStock(st, p) >= 1) ? 'ok' : 'no_pill';
}

/** Trừ đan đã dùng khỏi túi (gọi sau `pillsValid`). */
export function consumePills(st: IdleCharState, pills: readonly string[] | undefined): void {
  const bag = (st.bag ??= {});
  for (const p of pills ?? []) {
    bag[p] = (bag[p] ?? 0) - 1;
    if (bag[p] === 0) delete bag[p];
  }
}

/** Buff của đan lên build (chỉ trận được yêu cầu), chịu `capStats`. */
export function applyPills(build: IdleBuild, pills: readonly string[] | undefined): IdleBuild {
  if (!pills || pills.length === 0) return build;
  const s = { ...build.stats };
  for (const id of pills) {
    const d = pillDef(id);
    if (!d) continue;
    if (d.stat === 'atk') s.atk *= 1 + d.pct;
    else if (d.stat === 'def') s.def *= 1 + d.pct;
    else s.critChance += d.pct;
  }
  return { ...build, stats: capStats(s) };
}

export interface AlchRecipeView {
  id: string;
  pill: string;
  tier: number;
  herb: string;
  herbN: number;
  gold: number;
  sec: number;
  stock: number;
}
export interface AlchSlotView {
  recipe: string;
  count: number;
  readyAt: number;
  ready: boolean;
}
export interface IdleAlchView {
  unlocked: boolean;
  slots: (AlchSlotView | null)[];
  /** Công thức luyện được ở cảnh giới này (cost cho 1 viên). */
  recipes: AlchRecipeView[];
  cap: number;
  batchMax: number;
}

export function alchView(st: Pick<IdleCharState, 'alch' | 'bag' | 'level' | 'bossDone' | 'path'>, data: Pick<IdleData, 'stages'>, now: number): IdleAlchView {
  const slots = Array.from({ length: ALCH_SLOTS }, (_, i): AlchSlotView | null => {
    const j = st.alch?.slots[i];
    return j ? { recipe: j.recipe, count: j.count, readyAt: j.readyAt, ready: now >= j.readyAt } : null;
  });
  const dan = st.path === ALCH_DANSU_PATH;
  const recipes = ALCH_RECIPES.filter((r) => r.tier <= alchMaxTier(st.level)).map((r): AlchRecipeView => {
    const c = alchCost(data, st.level, r, 1);
    return { id: r.id, pill: r.pill, tier: r.tier, herb: c.herb, herbN: c.herbN, gold: c.gold, sec: Math.round(r.sec * (dan ? ALCH_DANSU_TIME : 1)), stock: pillStock(st, r.pill) };
  });
  return { unlocked: alchUnlocked(st), slots, recipes, cap: PILL_STOCK_MAX, batchMax: ALCH_BATCH_MAX };
}
