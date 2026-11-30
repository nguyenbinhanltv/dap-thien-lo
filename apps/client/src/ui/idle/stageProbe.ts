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
