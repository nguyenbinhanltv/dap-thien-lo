import { fold } from '../palette';

/** Lõi thuần của labui v2 (không DOM, không engine) để kiểm bằng vitest. */

export interface LabEvent {
  at: number;
  kind: 'hit' | 'cast' | 'gcd' | 'sound' | 'wave';
  note: string;
}
export const EVENT_CAP = 40;

/** Thêm sự kiện, giữ tối đa `EVENT_CAP` dòng mới nhất. */
export function pushEvent(list: readonly LabEvent[], e: LabEvent): LabEvent[] {
  const out = [...list, e];
  return out.length > EVENT_CAP ? out.slice(out.length - EVENT_CAP) : out;
}

/** DPS trượt trong `winMs` và `bins` cột đều nhau (cũ → mới). Đầu vào: mốc thời gian (ms) + sát thương. */
export function dpsWindow(hits: readonly { at: number; n: number }[], now: number, winMs: number, bins: number): { dps: number; cols: number[] } {
  const start = now - winMs;
  const cols = new Array<number>(bins).fill(0);
  let sum = 0;
  for (const h of hits) {
    if (h.at < start || h.at > now) continue;
    sum += h.n;
    cols[Math.min(bins - 1, Math.floor(((h.at - start) / winMs) * bins))]! += h.n;
  }
  const binSec = winMs / bins / 1000;
  return { dps: Math.round(sum / (winMs / 1000)), cols: cols.map((c) => Math.round(c / binSec)) };
}

/** Chiều cao cột (0..1) theo cột cao nhất; dãy rỗng trả toàn 0. */
export function norm(cols: readonly number[]): number[] {
  const m = Math.max(0, ...cols);
  return cols.map((c) => (m > 0 ? c / m : 0));
}

/** Lọc không dấu, mọi từ phải khớp (theo thứ tự bất kỳ). Rỗng = giữ hết. */
export function matchAll<T>(items: readonly T[], q: string, text: (x: T) => string): T[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((x) => {
    const h = fold(text(x));
    return words.every((w) => h.includes(w));
  });
}

/** Mức đo so với trần: ok / near (≥ 80%) / over. Chữ báo luôn kèm nhãn, không dựa riêng vào màu. */
export function budgetTone(v: number, max: number): 'ok' | 'near' | 'over' {
  return v > max ? 'over' : v > max * 0.8 ? 'near' : 'ok';
}

/** Một mốc trên dòng thời gian (giây) và hàng của nó. */
export interface TlMark {
  t: number;
  track: 'fx' | 'sound' | 'hit';
  label: string;
}
/** Chia sự kiện của một timeline VFX thành ba hàng: hiệu ứng, âm thanh, mốc trúng (hitstop/impact). `len` = độ dài trục (s, tối thiểu 0,5). */
export function timelineMarks(events: readonly { type: string; t?: number; id?: string }[], poseLen = 0): { marks: TlMark[]; len: number } {
  const marks: TlMark[] = events.map((e) => {
    const t = typeof e.t === 'number' ? e.t : 0;
    if (e.type === 'sound' || e.type === 'soundAt') return { t, track: 'sound', label: e.id ?? e.type };
    if (e.type === 'hitstop' || e.type === 'impact') return { t, track: 'hit', label: e.type };
    return { t, track: 'fx', label: e.type };
  });
  const len = Math.max(0.5, poseLen, ...marks.map((m) => m.t + 0.05));
  return { marks, len };
}
/** Vị trí 0..1 của mốc `t` trên trục dài `len`, kẹp trong khoảng. */
export const tlPos = (t: number, len: number): number => Math.max(0, Math.min(1, len > 0 ? t / len : 0));

/**
 * SỐ BƯỚC (bấm/chọn/gõ) để làm một việc từ lúc bảng đóng, đếm theo bố cục: `old` = F3 hiện tại (bảng + mục + nhóm con + ô chọn),
 * `v2` = labui v2. Đây là bảng ghi chép có kiểm (test chặn v2 > old); số `old` đếm trên `DebugPanel.tsx` + kịch bản `labui` (F3 mở = 1 bước).
 */
/** Tổng máu một phe (hp/mhp) và tỉ lệ 0..1; phe rỗng = 0/0. */
export function sideHp(units: readonly { hp: number; mhp: number }[]): { hp: number; mhp: number; frac: number } {
  let hp = 0;
  let mhp = 0;
  for (const u of units) {
    hp += Math.max(0, u.hp);
    mhp += Math.max(0, u.mhp);
  }
  return { hp, mhp, frac: mhp > 0 ? Math.min(1, hp / mhp) : 0 };
}
/** Tiến trình đợt ước từ số quái còn sống so với đỉnh của đợt (0..1); chưa có quái = 0. Chỉ là số hiện thị, không phải logic trận. */
export const waveProgress = (peak: number, alive: number): number => (peak > 0 ? Math.max(0, Math.min(1, 1 - alive / peak)) : 0);
/** Tốc độ phát của trận tự động (nút x1/x2/x4): phần trăm timeScale. */
export const PLAY_SPEEDS: readonly number[] = [100, 200, 400];

export const STEP_TASKS: readonly { id: string; old: number; v2: number }[] = [
  { id: 'spawn', old: 6, v2: 3 }, // F3, Thử chiến đấu, Quái trong phòng, chọn quái, chọn số, Gọi  → F3, tìm+chọn (một ô), Gọi
  { id: 'fxplay', old: 5, v2: 3 }, // F3, mục, nhóm Hiệu ứng, chọn id, Phát → F3, chọn id ở Dòng thời gian, Phát
  { id: 'floor', old: 4, v2: 2 }, // F3, Cảnh và HUD, Nền và màu, nền → F3, thẻ nền ở Phòng
  { id: 'outfit', old: 5, v2: 3 }, // F3, Kỹ thuật, nhóm Trang phục, chọn bộ, Mặc → F3, bấm ô bộ, Mặc
  { id: 'pause', old: 4, v2: 2 }, // F3, Cảnh và HUD, Thời gian, Dừng → F3 (hoặc HUD thử), Dừng ở thanh dòng thời gian
  { id: 'dps', old: 5, v2: 2 }, // F3, Thử chiến đấu, Cân bằng, Bắt đầu đo, Xem → HUD thử luôn hiện DPS: F3, Bắt đầu đo
  { id: 'trial', old: 8, v2: 3 }, // F3, mục, Cân bằng, chọn hình nộm, gọi, bắt đầu đo, xem, dừng → F3, tab Build, Thử 30 s
  { id: 'budget', old: 2, v2: 1 }, // F3, Kỹ thuật → chân bảng luôn hiện số đo
];
