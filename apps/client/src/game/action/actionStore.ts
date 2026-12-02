// Kho nhỏ nối sân khấu chơi tay (game/action) với HUD React (ui/idle/action): KHÔNG phụ thuộc React.
//  - Chiều UI → sân khấu: cần ảo (`setStick`), nút chiêu (`pressSlot`), công tắc Tự động (`setAuto`).
//  - Chiều sân khấu → UI: ảnh chụp HUD ít đổi (`publish`, báo `subscribe` CHỈ khi khác: máu làm tròn, quái đã hạ, đợt, kết quả) và
//    hồi chiêu đọc mỗi khung qua `onFrame` (thanh kỹ năng ghi biến CSS `--cd` trực tiếp, không render lại React).
// Chỉ hiển thị/ý định ở máy mình; kết quả trận do `ActionSim` (và PR8: server cấp thưởng) quyết.
import type { ActionCooldown, IdleBattleMsg, IdleErr } from '@dtl/shared';
import type { ScreenIntent } from './actionInput';

export interface ActionSlotInfo {
  /** id chiêu ở ô (rỗng = ô trống). */
  id: string;
  /** Ô tuyệt chiêu (ô thứ 5). */
  ult: boolean;
}

export interface ActionHudSnap {
  /** Sân khấu chơi tay đang chạy. */
  live: boolean;
  hp: number;
  hpMax: number;
  mp: number;
  mpMax: number;
  kills: number;
  total: number;
  wave: number;
  waveCount: number;
  aliveFoes: number;
  ended: boolean;
  /** 'A' thắng | 'B' thua | 'timeout' | '' chưa xong. */
  winner: string;
  mode: 'farm' | 'boss';
  stage: string;
  tier: number;
  slots: readonly ActionSlotInfo[];
}

/** Trạng thái phía server của trận chơi tay (vòng `action.start/finish`, game/action/actionLoop.ts) cho HUD. */
export interface ActionNote {
  /** Trận có token server: thưởng thật (tắt dòng "Chơi thử"). */
  server: boolean;
  /** Đã hết trận, đang chờ đủ thời lượng tối thiểu / server ghi nhận. */
  settling: boolean;
  /** Thưởng server tính cho trận vừa xong (undefined = chưa có; null = không có thưởng). */
  reward?: IdleBattleMsg['reward'];
  /** Mã lỗi gần nhất (`IdleErr`, hiển thị qua `idle.err.*`); rỗng = không lỗi. */
  err: string;
  /** Đang chờ vào Ải Chủ sau khi chốt trận cày hiện tại. */
  bossQueued: boolean;
}
export const EMPTY_NOTE: ActionNote = { server: false, settling: false, err: '', bossQueued: false };

export const EMPTY_SNAP: ActionHudSnap = { live: false, hp: 0, hpMax: 1, mp: 0, mpMax: 0, kills: 0, total: 0, wave: 0, waveCount: 0, aliveFoes: 0, ended: false, winner: '', mode: 'farm', stage: '', tier: 1, slots: [] };

/** So hai ảnh chụp theo những gì HUD vẽ (máu/linh lực làm tròn theo phần trăm để không báo mỗi khung). */
export function sameSnap(a: ActionHudSnap, b: ActionHudSnap): boolean {
  const pct = (v: number, m: number): number => Math.round((v / Math.max(1, m)) * 200);
  return (
    a.live === b.live &&
    pct(a.hp, a.hpMax) === pct(b.hp, b.hpMax) &&
    a.hpMax === b.hpMax &&
    pct(a.mp, a.mpMax) === pct(b.mp, b.mpMax) &&
    a.kills === b.kills &&
    a.total === b.total &&
    a.wave === b.wave &&
    a.waveCount === b.waveCount &&
    a.aliveFoes === b.aliveFoes &&
    a.ended === b.ended &&
    a.winner === b.winner &&
    a.mode === b.mode &&
    a.stage === b.stage &&
    a.tier === b.tier &&
    a.slots.length === b.slots.length &&
    a.slots.every((s, i) => s.id === b.slots[i]!.id && s.ult === b.slots[i]!.ult)
  );
}

export interface ActionStore {
  // ---- UI → sân khấu ----
  setStick(i: ScreenIntent | null): void;
  stick(): ScreenIntent | null;
  /** Bấm ô chiêu (0..3 Pháp Lệnh, 4 tuyệt chiêu): giữ tới bước mô phỏng kế tiếp. */
  pressSlot(slot: number): void;
  /** Nghe mỗi lần bấm ô hợp lệ (chuột, chạm, phím 1–5): chỉ để UI phản hồi hình (ô lún, mực bắn), không ảnh hưởng mô phỏng. */
  onPress(fn: (slot: number) => void): () => void;
  /** Lấy và xóa ô chiêu đang chờ (−1 = không có). */
  takeCast(): number;
  setAuto(on: boolean): void;
  auto(): boolean;
  // ---- sân khấu → UI ----
  publish(s: ActionHudSnap): void;
  snap(): ActionHudSnap;
  subscribe(fn: () => void): () => void;
  /** Mỗi khung: hồi chiêu 5 ô (mảng dùng lại, đừng giữ tham chiếu). */
  frame(cds: readonly ActionCooldown[]): void;
  onFrame(fn: (cds: readonly ActionCooldown[]) => void): () => void;
  cooldowns(): readonly ActionCooldown[];
  // ---- vòng server → UI ----
  /** Gộp vào ghi chú server (báo `subscribe`); `reset` = bắt đầu từ ghi chú rỗng. */
  setNote(patch: Partial<ActionNote>, reset?: boolean): void;
  note(): ActionNote;
}

export function createActionStore(): ActionStore {
  let stick: ScreenIntent | null = null;
  let cast = -1;
  let auto = true;
  let cur = EMPTY_SNAP;
  let cds: readonly ActionCooldown[] = [];
  let note: ActionNote = EMPTY_NOTE;
  const subs = new Set<() => void>();
  const frames = new Set<(c: readonly ActionCooldown[]) => void>();
  const presses = new Set<(slot: number) => void>();
  const notify = (): void => subs.forEach((f) => f());
  return {
    setStick: (i) => (stick = i),
    stick: () => stick,
    pressSlot(slot) {
      if (!(Number.isInteger(slot) && slot >= 0 && slot <= 4)) return;
      cast = slot;
      presses.forEach((f) => f(slot));
    },
    onPress(fn) {
      presses.add(fn);
      return () => presses.delete(fn);
    },
    takeCast() {
      const c = cast;
      cast = -1;
      return c;
    },
    setAuto(on) {
      if (auto === on) return;
      auto = on;
      notify();
    },
    auto: () => auto,
    publish(s) {
      if (sameSnap(cur, s)) return;
      cur = s;
      notify();
    },
    snap: () => cur,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    frame(c) {
      cds = c;
      frames.forEach((f) => f(c));
    },
    onFrame(fn) {
      frames.add(fn);
      return () => frames.delete(fn);
    },
    cooldowns: () => cds,
    setNote(patch, reset = false) {
      note = { ...(reset ? EMPTY_NOTE : note), ...patch };
      notify();
    },
    note: () => note,
  };
}

/** Kho dùng chung của trang (một sân khấu chơi tay tại một thời điểm). */
export const actionStore: ActionStore = createActionStore();

/** Kết quả lệnh vào Ải Chủ ở chế độ chơi tay (mã lỗi là `IdleErr`, hiển thị qua `idle.err.*`). */
export type ActionBossResult = { ok: true } | { ok: false; err: IdleErr };
/**
 * Nút "Khiêu chiến Ải Chủ" của UI ở chế độ chơi tay: vòng server (`ActionLoop`) đăng ký hàm này khi sân khấu chơi tay chạy;
 * vắng thì UI gọi `IdleApi.boss` (phát lại) như cũ.
 */
export const actionBoss: { handler: ((stage: string, tier: number, pills?: string[]) => Promise<ActionBossResult>) | null } = { handler: null };
