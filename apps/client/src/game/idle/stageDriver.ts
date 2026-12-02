// Mặt giao tiếp mà vòng khung của engine (`engine/frameLoop.ts`, `engine/fxMsgs.ts`) dùng với sân khấu trận đang chạy (`eng.idle`):
// `IdleStage` (phát lại nhật ký server) hoặc `ActionStage` (chế độ chơi tay, game/action/actionStage.ts). Mỗi lúc chỉ MỘT sân khấu sống
// (cả hai cùng giữ một `StagePresenter`, mà presenter đụng `LEGACY_FX_SKIP` toàn cục).
import type { WorldView } from '../entities/entities';
import type { DirectorPose } from './director';

export interface StageDriver {
  /** 'replay' = IdleStage, 'action' = ActionStage. */
  readonly mode: 'replay' | 'action';
  /** `WorldView` giả cho `ents.update` (presenter dựng mỗi khung). */
  readonly view: WorldView;
  /** Tư thế camera khung này (frameLoop đọc `fov`). */
  readonly pose: DirectorPose;
  /** Camera đứng yên tuyệt đối (bỏ rung/nảy FOV). */
  readonly fixedCam: boolean;
  /** Mỗi khung, trước `ents.update`; `dt` giây thật. */
  update(dt: number): void;
  /** Đặt nhân vật của mình vào chỗ của phe ta (sau khi engine tính `renderPos`). */
  syncLocal(): void;
  /** Vị trí + điểm nhìn camera cho `updateCamera`. */
  camera(): { x: number; y: number; z: number; tx: number; ty: number; tz: number };
  /** Hướng tu theo sid hiển thị (chọn VFX đòn thường); undefined với quái. */
  pathOfSid(sid: string): string | undefined;
  dispose(): void;
}
