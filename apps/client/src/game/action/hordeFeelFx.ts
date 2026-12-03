// Nối lớp "nhịp sướng tay" của Biển Quái (`hordeFeel.ts`, thuần) vào engine: tiếng qua `sfx()` (tự im khi `?mute=1`), động tác vung của nhân vật,
// sợi kim tuyến chí mạng (`CritThreads`, một draw call, biên dịch trước lúc nạp), cờ giảm chuyển động. Nạp lười từ `ActionStage` chỉ khi kế hoạch
// là Biển Quái: chế độ chơi tay mặc định không tải file này. Chỉ là trình bày ở máy mình.
import type { HordePlan, HordeSim } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import { CritThreads } from '../../render/crowd/critThreads';
import { sfx } from '../audio/audio';
import type { Game } from '../engine';
import type { Cue } from '../idle/replay';
import { HordeFeel, type FeelHooks } from './hordeFeel';

/** Giảm chuyển động: cờ của app (`data-reduce-motion` trên <html>, ui/u2/shell/motion.ts) hoặc hệ điều hành. Đọc mỗi bước nên không cấp phát. */
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export function calmMotion(): boolean {
  const f = document.documentElement.dataset.reduceMotion;
  if (f === '1' || f === 'true') return true;
  if (f === '0' || f === 'false') return false;
  return !!mq?.matches;
}

export interface FeelLink {
  /** Khựng hình (`LiveSource.hold`). */
  hold(sec: number): void;
  /** Nảy camera (`FollowCam.punch`). */
  punch(amp: number): void;
}

export class HordeFeelFx {
  feel: HordeFeel;
  private readonly hooks: FeelHooks;
  private readonly threads = new CritThreads(32);
  private readonly at = { x: 0, z: 0 };
  private readonly opts = { rate: 1, delay: 0 };
  private disposed = false;

  constructor(
    eng: Game,
    plan: HordePlan,
    link: FeelLink,
  ) {
    const hooks: FeelHooks = {
      hold: link.hold,
      punch: link.punch,
      sfx: (name, vol, x, z, rate, delay) => {
        this.at.x = x;
        this.at.z = z;
        // `sfx` đọc vị trí và tùy chọn ngay trong lời gọi: dùng lại hai đối tượng nháp
        this.opts.rate = rate;
        this.opts.delay = delay;
        sfx(name, vol, this.at, false, this.opts);
      },
      // clip đánh thường của model (không đổi hướng nhân vật: mô phỏng tự quay mặt khi đứng yên); model đang diễn chiêu thì tự bỏ qua
      swing: () => eng.ents?.players.get(eng.sid)?.model.attack(),
      crit: (x, z, dx, dz) => this.threads.spawn(x, groundAt(x, z), z, dx, dz),
      calm: calmMotion,
    };
    this.hooks = hooks;
    this.feel = new HordeFeel(plan, hooks);
    // biên dịch trước pipeline của sợi kim tuyến (lưới hiện, mọi sợi trong suốt) để cú chí mạng đầu tiên không khựng khung
    const mesh = this.threads.mesh;
    this.threads.warm();
    void eng.warmObject(mesh).then(() => {
      if (this.disposed || eng.disposed) return;
      this.threads.warmed();
      eng.scene.add(mesh);
    });
  }

  /** Trận Biển Quái kế tiếp: lớp nhịp mới trên cùng bể sợi kim tuyến (không dựng lại lưới / pipeline, HUD không chớp về bố cục thường). */
  reset(plan: HordePlan): void {
    this.feel = new HordeFeel(plan, this.hooks);
    this.threads.clear();
  }

  onStep(sim: HordeSim): void {
    this.feel.onStep(sim);
  }

  frame(dt: number, cues: readonly Cue[], sim: HordeSim): void {
    this.feel.frame(dt, cues, sim);
    this.threads.update(dt);
  }

  stats(): HordeFeel['stats'] & { threads: number } {
    return { ...this.feel.stats, threads: this.threads.live };
  }

  dispose(): void {
    this.disposed = true;
    this.feel.dispose();
    this.threads.dispose();
  }
}
