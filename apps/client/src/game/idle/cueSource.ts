// Nguồn cue của sân khấu: mặt giao tiếp hẹp mà `StagePresenter` đọc để biến trận thành hình.
// Hiện có `ReplayPlayer` (phát lại nhật ký server, `replay.ts`); chế độ chơi tay sẽ thêm nguồn trận sống phát ĐÚNG kiểu `Cue` này.
// Nguồn chỉ mô tả trạng thái + sự kiện; mọi FxMsg/DmgMsg, thanh máu, cut-in, VFX kéo dài do presenter lo.
import type { RenderPose } from '../action/renderLerp';
import type { Cue, StageEnt } from './replay';

export interface CueSource {
  /** Mọi thực thể của trận (idx = vị trí trong mảng): phe ta, quái mọi đợt, Ải Chủ. Presenter đọc x/z/yaw/hp/alive/visible/moving/deadFor. */
  readonly ents: readonly StageEnt[];
  ent(idx: number): StageEnt | undefined;
  /** Giây trận (đã tính tốc độ và hit-stop): nhịp xoay hiện thân, hạn ấn. */
  readonly time: number;
  readonly ended: boolean;
  /** 'A' | 'B' | 'timeout' khi đã hết; '' khi chưa. */
  readonly winner: string;
  /** Đợt hiện tại (từ 1) và tổng số đợt (banner `Đợt n/m`). */
  readonly wave: number;
  readonly waveCount: number;
  /** Tài nguyên HUD (Kiếm Ý) của thực thể; `hasResource` = mô phỏng đã ghi tài nguyên cho nó (Lâm Thồn không có). */
  resource(idx: number): number;
  hasResource(idx: number): boolean;
  /** Số tầng ấn `id` (vd `kiem_an`) đang có trên thực thể. */
  markStacks(idx: number, id: string): number;
  /** Tiến `dt` giây thật, trả cue phát ra trong khoảng đó (theo thứ tự). */
  advance(dt: number): Cue[];
  /**
   * Tư thế VẼ đã nội suy giữa hai bước của nguồn bước cố định (trận sống, `LiveSource`, vòng #C51): ghi vào `out`, false nếu không có thực thể.
   * Không có (phát lại) thì presenter đọc thẳng x/z của `StageEnt`.
   */
  renderPose?(idx: number, out: RenderPose): boolean;
}
