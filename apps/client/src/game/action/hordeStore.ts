// Kho nhỏ nối lớp "nhịp sướng tay" của Biển Quái (game/action/hordeFeel.ts) với HUD React (ui/idle/action/HordeHud.tsx): KHÔNG phụ thuộc React.
// Hai kênh để HUD không vẽ lại thừa:
//  - `snap`: thủy triều + thanh máu tinh anh (đã lượng tử hóa, chỉ báo khi khác: vài lần mỗi giây là nhiều nhất);
//  - `tram`: chuỗi "Trảm ×N" (đổi mỗi loạt hạ, tối đa ~11 lần/giây): HUD ghi THẲNG vào DOM, không qua React.
// Lớp nhịp ghi vào một đối tượng nháp dùng lại mỗi khung; kho chỉ sao chép (cấp phát) khi giá trị thật sự đổi.
// Chỉ là hiển thị ở máy mình; mọi con số đọc từ `HordeSim`, không quyết định gì.

/** Pha của thủy triều: đang dâng (quái lính đổ vào), đang rút, hoặc đỉnh (tinh anh / Ải Chủ còn sống). */
export type TideMode = 'rise' | 'ebb' | 'peak';

export interface HordeHudSnap {
  /** Trận Biển Quái đang chạy (HUD chơi tay đổi sang bố cục Biển Quái). */
  live: boolean;
  /** Pha hiện tại (từ 0) và tổng số pha (0 = trận không có thủy triều, vd. Ải Chủ). */
  phase: number;
  phases: number;
  /** Tiến độ của pha hiện tại, 0..1 (lượng tử 1/25). */
  frac: number;
  mode: TideMode;
  /** Mốc tinh anh tới của từng pha (0..1 trong pha; −1 = pha không có tinh anh). Mảng cố định của trận, so theo tham chiếu. */
  peaks: readonly number[];
  /** Tinh anh / Ải Chủ đang sống: số con, tổng máu còn lại trên thang 200 (lượng tử 1/50) của tổng máu đợt tinh anh đó. */
  elites: number;
  eliteHp: number;
  /** Có Ải Chủ trong số đó (đổi nhãn thanh máu). */
  boss: boolean;
}

const NO_PEAKS: readonly number[] = [];
export const EMPTY_HORDE_SNAP: HordeHudSnap = { live: false, phase: 0, phases: 0, frac: 0, mode: 'ebb', peaks: NO_PEAKS, elites: 0, eliteHp: 0, boss: false };

export interface TramSnap {
  /** Chuỗi hạ hiện tại (0 = ẩn). */
  n: number;
  /** Tăng mỗi loạt hạ đủ lớn để chữ "nảy"; `size` = số quái của loạt đó. */
  seq: number;
  size: number;
}
export const EMPTY_TRAM: TramSnap = { n: 0, seq: 0, size: 0 };

export function sameHordeSnap(a: HordeHudSnap, b: HordeHudSnap): boolean {
  return a.live === b.live && a.phase === b.phase && a.phases === b.phases && a.frac === b.frac && a.mode === b.mode && a.elites === b.elites && a.eliteHp === b.eliteHp && a.boss === b.boss && a.peaks === b.peaks;
}

export interface HordeStore {
  /** Báo ảnh chụp mới; `s` có thể là đối tượng nháp dùng lại (kho tự sao chép khi khác). */
  publish(s: HordeHudSnap): void;
  snap(): HordeHudSnap;
  subscribe(fn: () => void): () => void;
  setTram(n: number, seq: number, size: number): void;
  tram(): TramSnap;
  subscribeTram(fn: () => void): () => void;
  reset(): void;
}

export function createHordeStore(): HordeStore {
  let cur = EMPTY_HORDE_SNAP;
  let tram = EMPTY_TRAM;
  const subs = new Set<() => void>();
  const tramSubs = new Set<() => void>();
  const call = (f: () => void): void => f();
  const setTram = (n: number, seq: number, size: number): void => {
    if (n === tram.n && seq === tram.seq && size === tram.size) return;
    tram = { n, seq, size };
    tramSubs.forEach(call);
  };
  const publish = (s: HordeHudSnap): void => {
    if (sameHordeSnap(cur, s)) return;
    cur = { ...s };
    subs.forEach(call);
  };
  return {
    publish,
    snap: () => cur,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    setTram,
    tram: () => tram,
    subscribeTram(fn) {
      tramSubs.add(fn);
      return () => tramSubs.delete(fn);
    },
    reset() {
      publish(EMPTY_HORDE_SNAP);
      setTram(0, 0, 0);
    },
  };
}

/** Kho dùng chung của trang (một sân khấu chơi tay tại một thời điểm). */
export const hordeStore: HordeStore = createHordeStore();
