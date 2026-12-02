import { IDLE_GEAR_SLOTS, TOWER_MIN_LEVEL, bestBlueprint, forgeCost, kmCap, kmCost, stageUnlocked, type IdleCharState, type IdleViewState } from '@dtl/shared';
import type { ToastIn } from '../u2/tm';
import { IDLE_DATA, stageOf } from './model';

/**
 * Vỏ HUD idle (U1, đề xuất UI/UX 30/11): thuần, không React. Năm tab thanh dưới, cờ Chấm Báo, thanh Khoáng luôn hiện, khóa tab,
 * và toast phát sinh khi một việc "vừa trở nên làm được". Mọi số lấy từ `IdleViewState` + dữ liệu nội dung (client không tự quyết kết quả).
 */
export type ShellTab = 'cultivate' | 'challenge' | 'forge' | 'trial' | 'shop';
export const SHELL_TABS: ShellTab[] = ['cultivate', 'challenge', 'forge', 'trial', 'shop'];

/** Tên tab cũ của `?tab=` (trang xem, công cụ chụp) → tab mới + trang con. */
export type LegacyTab = 'upgrade' | 'build' | 'forge' | 'stage' | 'arena' | 'home' | 'shop' | 'settings';
export function fromLegacyTab(t: LegacyTab): { tab: ShellTab; sub?: 'up' | 'build'; page?: 'stage' | 'home' | 'settings' } {
  switch (t) {
    case 'shop':
      return { tab: 'shop' };
    case 'settings':
      return { tab: 'trial', page: 'settings' };
    case 'home':
      return { tab: 'trial', page: 'home' };
    case 'upgrade':
      return { tab: 'cultivate', sub: 'up' };
    case 'build':
      return { tab: 'cultivate', sub: 'build' };
    case 'forge':
      return { tab: 'forge' };
    case 'stage':
      return { tab: 'trial', page: 'stage' };
    case 'arena':
      return { tab: 'challenge' };
  }
}

/** Việc đang chờ người chơi (nguồn của Chấm Báo và toast). */
export interface ShellFlags {
  /** Đủ Linh Thạch nâng ít nhất một tuyến Kinh Mạch chưa tới trần. */
  km: boolean;
  /** Đủ Khoáng + Linh Thạch luyện ít nhất một ô. */
  forge: boolean;
  /** Có Ải Chủ đủ điều kiện thách và chưa hạ. */
  boss: boolean;
}

const asState = (v: IdleViewState): IdleCharState => v as unknown as IdleCharState;

/** Chi phí luyện rẻ nhất trong các ô có Đồ Phổ, kèm Khoáng cần và đã đủ chưa. */
export interface OreMeter {
  ore: string;
  have: number;
  need: number;
  /** Đủ cả Khoáng và Linh Thạch cho ít nhất một ô. */
  ready: boolean;
}

export function oreMeter(v: IdleViewState): OreMeter | null {
  const st = asState(v);
  let best: { ore: string; need: number; linh: number } | null = null;
  let ready = false;
  for (const slot of IDLE_GEAR_SLOTS) {
    const b = bestBlueprint(st, IDLE_DATA, slot);
    if (!b) continue;
    const c = forgeCost(b.bp, v.level);
    if (!c) continue;
    if ((v.ores[b.bp.ore] ?? 0) >= c.ore && v.linhThach >= c.linhThach) ready = true;
    if (!best || c.ore < best.need) best = { ore: b.bp.ore, need: c.ore, linh: c.linhThach };
  }
  if (!best) return null;
  return { ore: best.ore, have: Math.floor(v.ores[best.ore] ?? 0), need: best.need, ready };
}

export function shellFlags(v: IdleViewState): ShellFlags {
  const cap = kmCap(v);
  const km = (['cong', 'thu', 'menh'] as const).some((k) => v.km[k] < cap && v.linhThach >= kmCost(v.km[k]));
  const st = asState(v);
  const boss = IDLE_DATA.bosses.some((b) => {
    if (v.bossDone.includes(b.id)) return false;
    const stage = stageOf(b.stage);
    return stageUnlocked(st, IDLE_DATA, stage) && (v.best[stage.id] ?? 0) >= b.tier;
  });
  const b = v.badges; // server là nguồn sự thật khi có (idle.badges); cục bộ/mock tự suy
  return { km: b ? b.km : km, forge: b ? b.forge : (oreMeter(v)?.ready ?? false), boss };
}

/** Chấm Báo từng tab (tab đang mở và tab khóa do thành phần tự ẩn). */
export function tabDots(f: ShellFlags, v?: Pick<IdleViewState, 'badges'>): Record<ShellTab, boolean> {
  // Server: Mốc Thưởng nhận được → chấm ở Thí Luyện; Đồ Phổ mới chưa xem → chấm ở Luyện Bảo.
  const b = v?.badges;
  return { cultivate: f.km, challenge: f.boss, forge: f.forge || (b?.newBp.length ?? 0) > 0, trial: (b?.milestone ?? 0) > 0, shop: false };
}

export type LockReason = 'level' | 'stage1';

/** Tab khóa theo tiến trình: Thiên Thử tới cấp 16 (cổng Tháp/Luận Đạo), Bảo Các sau khi hạ Ải Chủ đầu. */
export function tabLock(tab: ShellTab, v: IdleViewState): { reason: LockReason; n?: number } | null {
  // Server là nguồn sự thật (view.locks: Thiên Thử từ cấp 16, Bảo Các sau khi hạ Ải Chủ đầu); không có thì suy cùng luật (mock).
  const L = v.locks;
  if (tab === 'challenge' && !(L ? L.thienThu.open : v.level >= TOWER_MIN_LEVEL)) return { reason: 'level', n: L?.thienThu.minLevel ?? TOWER_MIN_LEVEL };
  if (tab === 'shop' && !(L ? L.baoCac.open : v.bossDone.length > 0)) return { reason: 'stage1' };
  return null;
}

/** Khóa toast + tab đích khi bấm. */
export const TOAST_TARGET: Record<string, ShellTab | 'stage'> = { forge: 'forge', boss: 'stage', km: 'cultivate' };

/**
 * Toast khi một cờ chuyển sang bật (`prev` null = lần đầu vào: chỉ nhắc việc ưu tiên cao nhất). `text` do màn dịch theo `key`
 * (mô tả ở i18n `idle.toast.<key>`); ưu tiên: Luyện Bảo (vòng lặp chính) > Ải Chủ > Kinh Mạch.
 */
export function diffToasts(prev: ShellFlags | null, next: ShellFlags, text: (key: keyof ShellFlags) => string): ToastIn[] {
  const out: ToastIn[] = [];
  const prio: Record<keyof ShellFlags, number> = { forge: 3, boss: 2, km: 1 };
  for (const k of ['forge', 'boss', 'km'] as const) {
    if (next[k] && !(prev?.[k] ?? false)) out.push({ key: k, text: text(k), prio: prio[k] });
  }
  // Lần đầu vào chỉ nhắc MỘT việc (ưu tiên cao nhất); các lần sau mỗi cờ vừa bật một toast.
  return prev === null ? out.slice(0, 1) : out;
}
