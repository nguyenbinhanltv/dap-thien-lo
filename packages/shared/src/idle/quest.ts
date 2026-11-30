// Nhật Khóa / Tuần Khóa (P7-1): nhiệm vụ ngày/tuần chọn xác định theo (ngày|tuần, nhân vật, cảnh giới), tiến độ do SỰ KIỆN SERVER cộng,
// Điểm Khóa mở rương Tín Vật. Hàm thuần theo `IdleCharState`: server quyết định, client chỉ đọc view. SSOT: docs/handbook/idle-design.md (P7).
// Điểm Khóa và tiến độ không phải tiền (không ledger); phần thưởng (Linh Thạch, Tín Vật, vé Quét) đi qua commit như mọi đổi kinh tế.
import { realmOfLevel, rewardScale, type IdleCharState } from './economy';
import { hashSeed, makeRng } from './rng';
import { PVP_EPOCH } from './pvp/season';
import { TOWER_MIN_LEVEL } from './tower';
import type { IdleData } from './validate';

export const QUEST_DAY_MS = 86_400_000;
/** Ngày UTC (00:00 UTC = 07:00 giờ Việt Nam), như PvP/Tháp. Tuần = 7 ngày liền từ `PVP_EPOCH`. */
export const questDayOf = (now: number): number => Math.max(0, Math.floor((now - PVP_EPOCH) / QUEST_DAY_MS));
export const questWeekOf = (now: number): number => Math.floor(questDayOf(now) / 7);
export const questDayEnd = (day: number): number => PVP_EPOCH + (day + 1) * QUEST_DAY_MS;
export const questWeekEnd = (week: number): number => PVP_EPOCH + (week + 1) * 7 * QUEST_DAY_MS;

/** Nguyên liệu Tín Vật (bảng `materials`, sổ cái `mat`). */
export const TIN_VAT_ID = 'tin_vat';
/** Id nguyên liệu "túi" (ngoài Khoáng `kt_*` và vé Quét): Tín Vật, Đạo Bài, Dược Liệu, đan, mảnh Linh Bạn. */
export const BAG_MAT_RE = /^(tin_vat|dao_bai|hb_|dan_|lb_)/;
export const isBagMat = (id: string): boolean => BAG_MAT_RE.test(id);

/** Sự kiện server cộng tiến độ. Hệ sau (đan, Nhật Ải Chủ, Tông Môn…) thêm kind và mẫu nhiệm vụ mới. */
export type QuestEvent = 'farm_win' | 'forge' | 'km' | 'tower_floor' | 'pill_use' | 'alch_claim';
export type QuestKind = 'daily' | 'weekly';

export interface QuestDef {
  id: string;
  kind: QuestKind;
  event: QuestEvent;
  target: number;
  /** Cấp tối thiểu để được chọn. */
  minLevel: number;
}

export const QUEST_DEFS: readonly QuestDef[] = [
  { id: 'dq_farm_10', kind: 'daily', event: 'farm_win', target: 10, minLevel: 1 },
  { id: 'dq_farm_30', kind: 'daily', event: 'farm_win', target: 30, minLevel: 1 },
  { id: 'dq_forge_2', kind: 'daily', event: 'forge', target: 2, minLevel: 1 },
  { id: 'dq_km_5', kind: 'daily', event: 'km', target: 5, minLevel: 1 },
  { id: 'dq_tower_3', kind: 'daily', event: 'tower_floor', target: 3, minLevel: TOWER_MIN_LEVEL },
  { id: 'dq_pill_1', kind: 'daily', event: 'pill_use', target: 1, minLevel: 10 },
  { id: 'dq_alch_1', kind: 'daily', event: 'alch_claim', target: 1, minLevel: 10 },
  { id: 'wq_pill_3', kind: 'weekly', event: 'pill_use', target: 3, minLevel: 10 },
  { id: 'wq_farm_100', kind: 'weekly', event: 'farm_win', target: 100, minLevel: 1 },
  { id: 'wq_forge_10', kind: 'weekly', event: 'forge', target: 10, minLevel: 1 },
  { id: 'wq_km_20', kind: 'weekly', event: 'km', target: 20, minLevel: 1 },
  { id: 'wq_tower_10', kind: 'weekly', event: 'tower_floor', target: 10, minLevel: TOWER_MIN_LEVEL },
];

export const QUEST_PER_PERIOD = 3;
/** Điểm Khóa mỗi nhiệm vụ xong. */
export const QUEST_POINTS: Record<QuestKind, number> = { daily: 20, weekly: 50 };
/** Ngưỡng rương = 1/2/3 nhiệm vụ xong. */
export const questChestNeed = (kind: QuestKind, tier: number): number => QUEST_POINTS[kind] * tier;
export const QUEST_CHEST_TIERS = [1, 2, 3] as const;

/** Phần thưởng một rương, tính theo số phút cày tương đương (Linh Thạch), Tín Vật, vé Quét, Đạo Bài. */
export interface QuestChestDef {
  minutes: number;
  tinVat: number;
  tickets: number;
  daoBai: number;
}
export const QUEST_CHESTS: Record<QuestKind, readonly QuestChestDef[]> = {
  daily: [
    { minutes: 1.5, tinVat: 1, tickets: 0, daoBai: 0 },
    { minutes: 1.5, tinVat: 1, tickets: 0, daoBai: 0 },
    { minutes: 2, tinVat: 2, tickets: 1, daoBai: 0 },
  ],
  weekly: [
    { minutes: 5, tinVat: 2, tickets: 0, daoBai: 0 },
    { minutes: 8, tinVat: 3, tickets: 1, daoBai: 1 },
    { minutes: 12, tinVat: 4, tickets: 2, daoBai: 1 },
  ],
};

/** Một trận cày ≈ bấy nhiêu giây (đổi "phút cày" sang số trận). */
const FARM_CYCLE_SEC = 45;

export interface IdleQuestState {
  day: number;
  week: number;
  /** Tiến độ theo id nhiệm vụ (chặn ở `target`). */
  d: Record<string, number>;
  w: Record<string, number>;
  /** Bậc rương đã nhận (1..3). */
  dc: number[];
  wc: number[];
}

export const newQuestState = (now: number): IdleQuestState => ({ day: questDayOf(now), week: questWeekOf(now), d: {}, w: {}, dc: [], wc: [] });

/** Chọn xác định `QUEST_PER_PERIOD` nhiệm vụ cho (kỳ, nhân vật, cảnh giới): cùng đầu vào → cùng bộ ở mọi thiết bị. */
export function questPick(kind: QuestKind, period: number, charKey: number, level: number): QuestDef[] {
  const pool = QUEST_DEFS.filter((q) => q.kind === kind && q.minLevel <= level);
  const rng = makeRng(hashSeed('quest', kind, period, charKey, realmOfLevel(level)));
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as QuestDef, a[i] as QuestDef];
  }
  return a.slice(0, QUEST_PER_PERIOD);
}

/** Sang ngày/tuần mới thì xóa tiến độ và rương đã nhận của kỳ đó. Trả true nếu có đổi. */
export function questRoll(q: IdleQuestState, now: number): boolean {
  let changed = false;
  const day = questDayOf(now);
  const week = questWeekOf(now);
  // Đồng hồ lùi không mở lại kỳ cũ: chỉ tiến.
  if (day > q.day) {
    q.day = day;
    q.d = {};
    q.dc = [];
    changed = true;
  }
  if (week > q.week) {
    q.week = week;
    q.w = {};
    q.wc = [];
    changed = true;
  }
  return changed;
}

/** Bản đã `questRoll` (không đổi đầu vào) để đọc view. */
export function questCurrent(st: Pick<IdleCharState, 'quest'>, now: number): IdleQuestState {
  const q = st.quest ? structuredClone(st.quest) : newQuestState(now);
  questRoll(q, now);
  return q;
}

/** Cộng tiến độ cho sự kiện `event` (+n). Trả true nếu có nhiệm vụ nào đổi (cần commit). Gọi trên bản `next` của commit. */
export function questEvent(st: IdleCharState, charKey: number, now: number, event: QuestEvent, n = 1): boolean {
  if (n <= 0) return false;
  const rolled = st.quest ? questRoll(st.quest, now) : false;
  const q = (st.quest ??= newQuestState(now));
  let changed = rolled;
  for (const kind of ['daily', 'weekly'] as const) {
    const prog = kind === 'daily' ? q.d : q.w;
    for (const def of questPick(kind, kind === 'daily' ? q.day : q.week, charKey, st.level)) {
      if (def.event !== event) continue;
      const cur = prog[def.id] ?? 0;
      if (cur >= def.target) continue;
      prog[def.id] = Math.min(def.target, cur + Math.floor(n));
      changed = true;
    }
  }
  return changed;
}

export interface QuestRow {
  id: string;
  event: QuestEvent;
  progress: number;
  target: number;
  done: boolean;
}
export interface QuestChestRow {
  tier: number;
  need: number;
  claimed: boolean;
  ready: boolean;
  reward: { linhThach: number; tinVat: number; tickets: number; daoBai: number };
}
export interface QuestPeriodView {
  quests: QuestRow[];
  points: number;
  chests: QuestChestRow[];
  endsAt: number;
}
export interface IdleQuestView {
  daily: QuestPeriodView;
  weekly: QuestPeriodView;
}

/** Linh Thạch tương đương `minutes` phút cày ở cảnh giới của người chơi (Ải đầu cảnh giới, Tầng 10). */
export function questGold(data: Pick<IdleData, 'stages'>, level: number, minutes: number): number {
  const realm = realmOfLevel(level);
  const stage = data.stages.filter((s) => s.realm === realm).sort((a, b) => a.order - b.order)[0] ?? data.stages[0];
  if (!stage) return 0;
  const runs = (minutes * 60) / FARM_CYCLE_SEC;
  return Math.round(runs * (stage.reward.linhThach ?? 0) * rewardScale(stage, Math.min(10, stage.tiers)));
}

export function questChestReward(data: Pick<IdleData, 'stages'>, level: number, kind: QuestKind, tier: number): QuestChestRow['reward'] | null {
  const c = QUEST_CHESTS[kind][tier - 1];
  return c ? { linhThach: questGold(data, level, c.minutes), tinVat: c.tinVat, tickets: c.tickets, daoBai: c.daoBai } : null;
}

export function questPeriodView(data: Pick<IdleData, 'stages'>, q: IdleQuestState, level: number, charKey: number, kind: QuestKind): QuestPeriodView {
  const prog = kind === 'daily' ? q.d : q.w;
  const claimed = kind === 'daily' ? q.dc : q.wc;
  const period = kind === 'daily' ? q.day : q.week;
  const quests: QuestRow[] = questPick(kind, period, charKey, level).map((d) => {
    const p = Math.min(d.target, prog[d.id] ?? 0);
    return { id: d.id, event: d.event, progress: p, target: d.target, done: p >= d.target };
  });
  const points = quests.filter((r) => r.done).length * QUEST_POINTS[kind];
  const chests: QuestChestRow[] = QUEST_CHEST_TIERS.map((tier) => ({
    tier,
    need: questChestNeed(kind, tier),
    claimed: claimed.includes(tier),
    ready: !claimed.includes(tier) && points >= questChestNeed(kind, tier),
    reward: questChestReward(data, level, kind, tier) as QuestChestRow['reward'],
  }));
  return { quests, points, chests, endsAt: kind === 'daily' ? questDayEnd(q.day) : questWeekEnd(q.week) };
}

export function questView(data: Pick<IdleData, 'stages'>, st: Pick<IdleCharState, 'quest' | 'level'>, charKey: number, now: number): IdleQuestView {
  const q = questCurrent(st, now);
  return { daily: questPeriodView(data, q, st.level, charKey, 'daily'), weekly: questPeriodView(data, q, st.level, charKey, 'weekly') };
}

/** Số rương nhận được (chấm báo). */
export function questReadyCount(data: Pick<IdleData, 'stages'>, st: Pick<IdleCharState, 'quest' | 'level'>, charKey: number, now: number): number {
  const v = questView(data, st, charKey, now);
  return [...v.daily.chests, ...v.weekly.chests].filter((c) => c.ready).length;
}

export type QuestClaimErr = 'q_bad' | 'q_claimed' | 'q_unmet';

/** Nhận rương: kiểm điều kiện rồi ghi thẳng vào `st` (Linh Thạch, Tín Vật, vé Quét, Đạo Bài, bậc đã nhận). */
export function questClaim(st: IdleCharState, data: Pick<IdleData, 'stages'>, charKey: number, now: number, kind: QuestKind, tier: number): 'ok' | QuestClaimErr {
  if (!Number.isInteger(tier) || tier < 1 || tier > QUEST_CHEST_TIERS.length) return 'q_bad';
  const q = (st.quest ??= newQuestState(now));
  questRoll(q, now);
  const claimed = kind === 'daily' ? q.dc : q.wc;
  if (claimed.includes(tier)) return 'q_claimed';
  const row = questPeriodView(data, q, st.level, charKey, kind).chests[tier - 1];
  if (!row || !row.ready) return 'q_unmet';
  claimed.push(tier);
  st.linhThach += row.reward.linhThach;
  const bag = (st.bag ??= {});
  if (row.reward.tinVat) bag[TIN_VAT_ID] = (bag[TIN_VAT_ID] ?? 0) + row.reward.tinVat;
  if (row.reward.daoBai) bag.dao_bai = (bag.dao_bai ?? 0) + row.reward.daoBai;
  if (row.reward.tickets) st.tickets = (st.tickets ?? 0) + row.reward.tickets;
  return 'ok';
}
