// Chế độ camera của phòng tập: Toàn cảnh / Đạo diễn (do Director của game, ép qua `stage.camForce`) hoặc Tự do (`FreeCam` qua `camOverride`).
// Đ3: cùng lớp cho sân khấu phát lại (`IdleStage`) và sân khấu chơi tay (`ActionStage`: chỉ Tự do, `FollowCam` là gốc) qua mặt `DvCamHost`.
import type { Game } from '../engine';
import type { DirectorPose } from '../idle/director';
import type { IdleStage } from '../idle/stage';
import type { ActionStage } from '../action/actionStage';
import { bindFreeCam, FreeCam } from './freeCam';

export type DvCamMode = 'overview' | 'director' | 'free';
export const DV_CAM_MODES: readonly DvCamMode[] = ['overview', 'director', 'free'];

/** Sân khấu mà camera phòng tập điều khiển. */
export interface DvCamHost {
  /** Chế độ có được (chơi tay: chỉ Tự do; Về gốc = camera bám theo của game). */
  readonly modes: readonly DvCamMode[];
  /** Tư thế camera gốc của game (điểm xuất phát của camera tự do). */
  basePose(): DirectorPose;
  setOverride(f: ((p: DirectorPose) => DirectorPose) | null): void;
  setForce(m: 'overview' | 'director' | null): void;
}

export function idleCamHost(stage: IdleStage): DvCamHost {
  return {
    modes: DV_CAM_MODES,
    basePose: () => stage.director.pose,
    setOverride: (f) => void (stage.camOverride = f),
    setForce: (m) => void (stage.camForce = m),
  };
}

export function actionCamHost(stage: ActionStage): DvCamHost {
  return {
    modes: ['free'],
    basePose: () => stage.cam.pose,
    setOverride: (f) => void (stage.camOverride = f),
    setForce: () => undefined,
  };
}

export class DvCamera {
  mode: DvCamMode | null = null;
  /** Kéo trái = tịnh tiến (công cụ Di chuyển của ô sân); false = kéo trái xoay (công cụ Xoay, mặc định). */
  leftPan = false;
  private free: FreeCam | null = null;
  private readonly unbind: () => void;

  constructor(
    eng: Game,
    private readonly host: DvCamHost,
  ) {
    this.unbind = bindFreeCam(eng.renderer.domElement, () => this.free, () => this.leftPan);
  }

  get modes(): readonly DvCamMode[] {
    return this.host.modes;
  }

  /** Chế độ đang dùng (null = theo Cài đặt/`?cam=` như game thường). */
  set(m: DvCamMode | null): void {
    if (m && !this.host.modes.includes(m)) return;
    this.mode = m;
    if (m === 'free') {
      this.free = new FreeCam(this.host.basePose());
      this.host.setOverride(() => this.free!.pose);
    } else {
      this.free = null;
      this.host.setOverride(null);
      this.host.setForce(m);
    }
  }

  /** Chuyển sang camera tự do, nhìn cận vào điểm `p` (mét thế giới; độ cao điểm nhìn tính ngang ngực). */
  focus(p: { x: number; z: number }, dist = 5): void {
    this.set('free');
    const f = this.free!;
    f.pose.tx = p.x;
    f.pose.tz = p.z;
    f.pose.ty = 1;
    f.pose.dist = dist;
    f.pose.pitch = 0.3;
  }

  /** Về tư thế hiện tại của Director (chế độ tự do) hoặc về mặc định của Cài đặt. */
  reset(): void {
    if (this.mode === 'free' && this.host.modes.length > 1) this.free = new FreeCam(this.host.basePose());
    else this.set(null);
  }

  get freeCam(): FreeCam | null {
    return this.free;
  }

  dispose(): void {
    this.unbind();
    this.host.setOverride(null);
    this.host.setForce(null);
  }
}
