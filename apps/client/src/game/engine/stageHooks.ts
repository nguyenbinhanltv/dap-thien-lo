// Móc sân khấu cho trang công cụ dev (trang quản trị Diễn Võ Trường `/dienvo`, entry `apps/client/dienvo.html`).
// Game KHÔNG biết ai gắn móc: entry của trang công cụ gọi `setStageHooks` trước khi nối server; trang game không gọi, móc là null.
// Mọi chỗ đọc móc trong game nằm sau `import.meta.env.DEV` nên bản build loại bỏ cả nhánh lẫn module này.
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';
import type { ActionStage } from '../action/actionStage';

export interface StageHooks {
  /**
   * true: sân khấu luôn dựng TRẬN THỬ CỤC BỘ (cần `FLAGS.idleMock`): phát lại = `mockLab` theo tham số URL (`path`, `level`, `lab`, `dummies`, `stage`,
   * `tier`, `seed`), chơi tay = `localPlan` (như `?idle=mock` có tham số thử). Không server, không thưởng.
   */
  localLab: boolean;
  /** Sân khấu phát lại vừa dựng (`IdleStage`). */
  onIdleStage?(eng: Game, stage: IdleStage): void;
  /** Sân khấu chơi tay cục bộ vừa dựng (`ActionStage` của `startActionLab`). */
  onActionStage?(eng: Game, stage: ActionStage): void;
}

let hooks: StageHooks | null = null;

/** Gắn móc (chỉ trang công cụ dev gọi, một lần, trước `Game.connect`). */
export function setStageHooks(h: StageHooks | null): void {
  hooks = h;
}

/** Móc hiện tại; null ở trang game. Chỉ đọc sau `import.meta.env.DEV`. */
export function stageHooks(): StageHooks | null {
  return hooks;
}
