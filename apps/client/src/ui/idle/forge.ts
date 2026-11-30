import { IDLE_GEAR_SLOTS, bestBlueprint, bpLevel, forgeCost, realmOfLevel, type IdleBlueprintDef, type IdleCharState, type IdleErr, type IdleViewState } from '@dtl/shared';
import { IDLE_DATA, bpProgress, forgeQualityOdds } from './model';

/**
 * Dữ liệu thuần cho trang Luyện Bảo (U2, đề xuất UI/UX 30/11): mỗi ô một "ngăn" băng chuyền với Đồ Phổ tốt nhất đã mở,
 * chi phí, lý do chưa luyện được, tiến mảnh, xác suất phẩm chất; và Đồ Phổ Lục (bộ sưu tập). Client không quyết kết quả rèn: số liệu ở đây chỉ để hiển thị,
 * server vẫn kiểm lại khi `api.forge`.
 */
export interface SlotForge {
  slot: string;
  bp: IdleBlueprintDef | null;
  /** Cấp Đồ Phổ (0 khi chưa mở). */
  lv: number;
  cost: { ore: number; linhThach: number } | null;
  progress: ReturnType<typeof bpProgress> | null;
  /** Xác suất mỗi phẩm chất (cùng thứ tự `qualityName`), rỗng khi chưa có Đồ Phổ. */
  odds: number[];
  /** Lý do chưa luyện được (khớp `IdleErr` để dùng lại khóa i18n `err.*`), null = luyện được. */
  why: IdleErr | null;
}

const SLOT_ORDER: readonly string[] = IDLE_GEAR_SLOTS;
const asState = (v: IdleViewState): IdleCharState => v as unknown as IdleCharState;

export function slotForge(v: IdleViewState, slot: string): SlotForge {
  const best = bestBlueprint(asState(v), IDLE_DATA, slot);
  if (!best) return { slot, bp: null, lv: 0, cost: null, progress: null, odds: [], why: 'locked' };
  const cost = forgeCost(best.bp, v.level) ?? null;
  const why: IdleErr | null = !cost ? 'locked' : (v.ores[best.bp.ore] ?? 0) < cost.ore ? 'ore' : v.linhThach < cost.linhThach ? 'linh_thach' : null;
  return { slot, bp: best.bp, lv: best.lv, cost, progress: bpProgress(best.bp, v.shards[best.bp.id] ?? 0), odds: forgeQualityOdds(best.bp, best.lv), why };
}

export function forgeSlots(v: IdleViewState): SlotForge[] {
  return IDLE_GEAR_SLOTS.map((s) => slotForge(v, s));
}

/** Ô chọn sẵn khi mở trang: ô luyện được đầu tiên, không có thì ô có Đồ Phổ đầu tiên, không nữa thì ô đầu. */
export function defaultSlot(list: readonly SlotForge[]): string {
  return (list.find((s) => !s.why) ?? list.find((s) => s.bp) ?? list[0])?.slot ?? IDLE_GEAR_SLOTS[0]!;
}

/** Đoạn thanh phẩm chất: bỏ phẩm < 0,5% để thanh đọc được; tổng còn lại chuẩn hóa về 1. */
export function oddsSegments(odds: readonly number[]): { q: number; p: number; w: number }[] {
  const seg = odds.map((p, q) => ({ q, p })).filter((x) => x.p >= 0.005);
  const sum = seg.reduce((a, x) => a + x.p, 0) || 1;
  return seg.map((x) => ({ ...x, w: x.p / sum }));
}

export interface CodexEntry {
  bp: IdleBlueprintDef;
  unlocked: boolean;
  level: number;
  progress: ReturnType<typeof bpProgress>;
}

/** Đồ Phổ Lục: mọi Đồ Phổ tới cảnh giới hiện tại + một cảnh giới kế (để thấy mục tiêu), theo ô rồi theo cảnh giới. */
export function codexEntries(v: IdleViewState): CodexEntry[] {
  const realm = realmOfLevel(v.level);
  return IDLE_DATA.blueprints
    .filter((b) => b.realm <= realm + 1)
    .map((bp) => {
      const sh = v.shards[bp.id] ?? 0;
      const level = bpLevel(bp, sh);
      return { bp, unlocked: level >= 1, level, progress: bpProgress(bp, sh) };
    })
    .sort((a, b) => SLOT_ORDER.indexOf(a.bp.slot) - SLOT_ORDER.indexOf(b.bp.slot) || a.bp.realm - b.bp.realm);
}
