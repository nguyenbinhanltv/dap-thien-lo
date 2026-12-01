// Chế độ camera của phòng tập: Toàn cảnh / Đạo diễn (do Director của game, ép qua `stage.camForce`) hoặc Tự do (`FreeCam` qua `stage.camOverride`).
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';
import { bindFreeCam, FreeCam } from './freeCam';

export type DvCamMode = 'overview' | 'director' | 'free';
export const DV_CAM_MODES: readonly DvCamMode[] = ['overview', 'director', 'free'];

export class DvCamera {
  mode: DvCamMode | null = null;
  private free: FreeCam | null = null;
  private readonly unbind: () => void;

  constructor(
    eng: Game,
    private readonly stage: IdleStage,
  ) {
    this.unbind = bindFreeCam(eng.renderer.domElement, () => this.free);
  }

  /** Chế độ đang dùng (null = theo Cài đặt/`?cam=` như game thường). */
  set(m: DvCamMode | null): void {
    this.mode = m;
    if (m === 'free') {
      this.free = new FreeCam(this.stage.director.pose);
      this.stage.camOverride = () => this.free!.pose;
    } else {
      this.free = null;
      this.stage.camOverride = null;
      this.stage.camForce = m;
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
    if (this.mode === 'free') this.free = new FreeCam(this.stage.director.pose);
    else this.set(null);
  }

  get freeCam(): FreeCam | null {
    return this.free;
  }

  dispose(): void {
    this.unbind();
    this.stage.camOverride = null;
    this.stage.camForce = null;
  }
}
