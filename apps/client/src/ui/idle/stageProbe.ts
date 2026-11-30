// Cầu nối sân khấu 3D → HUD trận (ui/idle/BattleHud): HUD dùng ĐỒNG HỒ của sân khấu (thời gian phát lại, tốc độ, hit-stop) thay vì tự chạy đồng hồ riêng,
// để thanh máu/đợt/nhật ký của HUD khớp cảnh đang xem. Không có sân khấu (trang xem, test) thì HUD tự chạy như cũ.
export interface StageProbe {
  /** `IdleBattleMsg.id` của trận đang phát (trận thử/Luận Đạo: undefined). */
  battleId(): number | undefined;
  /** Giây phát lại hiện tại của trận. */
  time(): number;
  speed(): 1 | 2 | 4;
  setSpeed(s: 1 | 2 | 4): void;
  skip(): void;
  /** Đang phát lại một trận mà kết quả không được lộ trước (Ải Chủ, Luận Đạo; Tháp có màn riêng): UI giữ số cũ tới khi sân khấu phát xong. */
  replaying?(): boolean;
}

let probe: StageProbe | null = null;

export function setStageProbe(p: StageProbe | null): void {
  probe = p;
}

export const getStageProbe = (): StageProbe | null => probe;

/**
 * Vùng màn hình bị cột trang tab che (U1/U3): sân khấu dời tâm nhìn khỏi vùng này. `null` = không che (trang chủ, đóng trang, <= 700 px).
 * UI gọi `setStageInset`; sân khấu (game/idle) đăng ký `subscribeStageInset`. Chi tiết hành vi: ghi chú u3-proto.md mục 4.
 */
export interface StageInset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
let inset: StageInset | null = null;
const insetSubs = new Set<(r: StageInset | null) => void>();
export function setStageInset(r: StageInset | null): void {
  const same = r === inset || (!!r && !!inset && r.left === inset.left && r.right === inset.right && r.top === inset.top && r.bottom === inset.bottom);
  if (same) return;
  inset = r;
  insetSubs.forEach((f) => f(r));
}
export const getStageInset = (): StageInset | null => inset;
export function subscribeStageInset(fn: (r: StageInset | null) => void): () => void {
  insetSubs.add(fn);
  return () => insetSubs.delete(fn);
}
