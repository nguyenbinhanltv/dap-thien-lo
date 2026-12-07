// HUD / khoảnh khắc của phòng tập (DV-7): bắn số sát thương qua đường ống thật, banner sân khấu, cut-in thử, bỏ qua tới hết trận.
// Chỉ hiển thị ở client: không ghi gì lên server hay nhân vật thật.
import { t } from '@dtl/content';
import type { Game } from '../engine';
import { dmgMsg, type DmgShot } from './dmgShot';
import { applyDmgMsg } from '../idle/bridge';
import { cutinArtUrl } from '../idle/cutin';
import { StageOverlay, type BannerKind } from '../idle/overlay';
import type { IdleStage } from '../idle/stage';
import type { StageDriver } from '../idle/stageDriver';

export class DvHud {
  private ov: StageOverlay | null = null;

  constructor(
    private readonly eng: Game,
    /** Sân khấu đang chạy: phát lại (`IdleStage`) hoặc chơi tay (`ActionStage`, Đ3: không có cut-in thật/Tới hết trận). */
    private readonly stage: StageDriver,
    /** Hướng tu đang chọn ở phòng tập (nhóm Cảnh; `/dienvo?gm=1` = hướng của nhân vật thật). */
    private readonly path: () => string = () => 'kiem_tu',
  ) {}

  /** Id thực thể địch đầu tiên trên sân (khóa `view.monsters` của sân khấu). */
  private foeId(): string | undefined {
    for (const k of this.stage.view.monsters.keys()) return k;
    return undefined;
  }

  /** Bắn một con số; false nếu chưa có mục tiêu trên sân. */
  fire(shot: DmgShot): boolean {
    const m = dmgMsg(shot, { me: this.eng.sid, foe: this.foeId() });
    if (!m) return false;
    applyDmgMsg(this.eng, m);
    return true;
  }

  /** Bắn `count` số cách nhau `gapMs` (kiểm chồng chéo/dọn số). */
  burst(shot: DmgShot, count = 10, gapMs = 120): void {
    for (let i = 0; i < count; i++) window.setTimeout(() => this.fire({ ...shot, n: shot.n + i * 37, crit: shot.crit || i % 4 === 3 }), i * gapMs);
  }

  private overlay(): StageOverlay {
    return (this.ov ??= new StageOverlay(this.eng.stage));
  }

  banner(kind: BannerKind): void {
    const text = kind === 'wave' ? t('idle.banner.wave', { n: 2, max: 5 }) : kind === 'boss' ? t('idle.banner.boss') : kind === 'win' ? t('idle.banner.win') : t('idle.banner.lose');
    this.overlay().show(text, kind, t('dienvo.hud.banner_sub'));
  }

  /** Cut-in thử (tranh 2D, bản đầy đủ hoặc gọn) của hướng tu đang chọn; hướng không có tranh (Kiếm tu) thì chỉ có dải mực + tên. */
  cutin(mode: 'full' | 'compact', path = this.path()): void {
    this.overlay().showCutin(mode, t('dienvo.hud.cutin_title'), mode === 'full' ? 2 : 0.6, cutinArtUrl(path));
  }

  /** Cut-in thật của sân khấu như lúc ra tuyệt kỹ (Kiếm tu: camera 3D; Lâm Thồn: tranh 2D); theo nút Cut-in ở Thiết Lập. */
  realCutin(): ReturnType<IdleStage['devCutin']> {
    return this.replay?.devCutin() ?? 'none';
  }

  /** Sân khấu phát lại (null ở chơi tay). */
  get replay(): IdleStage | null {
    return this.stage.mode === 'replay' ? (this.stage as IdleStage) : null;
  }

  /** Bỏ qua tới hết trận (cue còn lại bắn một loạt, hiện kết quả). */
  finish(): void {
    this.replay?.skip();
  }

  dispose(): void {
    this.ov?.dispose();
    this.ov = null;
  }
}
