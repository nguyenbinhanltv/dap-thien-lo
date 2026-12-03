// Nối lớp "nhịp sướng tay" của Biển Quái (`hordeFeel.ts`, thuần) vào engine: tiếng qua `sfx()` (tự im khi `?mute=1`), động tác vung của nhân vật,
// sợi kim tuyến chí mạng (`CritThreads`, một draw call, biên dịch trước lúc nạp), cờ giảm chuyển động, khựng hình THUẦN HÌNH (`VisualStop`: sân khấu
// lấy `dt` hình qua `stopDt`, engine chậm lớp trình diễn qua `fxSlow`; mô phỏng không dừng) và rung camera (`CameraShake`, nguồn rung duy nhất của chiêu vùng). Nạp lười từ `ActionStage` chỉ khi kế hoạch
// là Biển Quái: chế độ chơi tay mặc định không tải file này. Chỉ là trình bày ở máy mình.
import type { HordePlan, HordeSim } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import { CritThreads } from '../../render/crowd/critThreads';
import { sfx } from '../audio/audio';
import type { Game } from '../engine';
import { hitStopScale } from '../fx/fxSettings';
import type { Cue } from '../idle/replay';
import { HordeFeel, type FeelHooks } from './hordeFeel';
import { VisualStop } from './visualStop';

/** Hệ số thời gian trình diễn của engine (animation nhân vật mình, VFX, hạt) trong lúc khựng: gần đứng, như khựng cut-in (`fxMsgs`). */
const STOP_FX_SCALE = 0.04;

/** Giảm chuyển động: cờ của app (`data-reduce-motion` trên <html>, ui/u2/shell/motion.ts) hoặc hệ điều hành. Đọc mỗi bước nên không cấp phát. */
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export function calmMotion(): boolean {
  const f = document.documentElement.dataset.reduceMotion;
  if (f === '1' || f === 'true') return true;
  if (f === '0' || f === 'false') return false;
  return !!mq?.matches;
}

export interface FeelLink {
  /** Dí camera (`FollowCam.punch`). */
  punch(amp: number): void;
}

export class HordeFeelFx {
  feel: HordeFeel;
  private readonly hooks: FeelHooks;
  private readonly threads = new CritThreads(32);
  private readonly at = { x: 0, z: 0 };
  private readonly opts = { rate: 1, delay: 0 };
  /** Lần chậm trình diễn của engine do khựng hình (dùng lại một đối tượng). */
  private readonly slow = { scale: STOP_FX_SCALE, until: 0 };
  /** Khựng hình thuần hình: sân khấu đọc `stopDt` mỗi khung. */
  readonly stop = new VisualStop();
  private disposed = false;

  constructor(
    private readonly eng: Game,
    plan: HordePlan,
    link: FeelLink,
  ) {
    const hooks: FeelHooks = {
      hold: (sec) => {
        const s = this.stop.request(sec, hitStopScale());
        // lớp trình diễn của engine (animation nhân vật mình, kiếm bay Long Uyên, hạt) đứng cùng nhịp; giữ lần chậm dài hơn đang có (cut-in)
        const until = performance.now() + s * 1000;
        if (s > 0 && (!eng.fxSlow || eng.fxSlow.until < until)) {
          this.slow.until = until;
          eng.fxSlow = this.slow;
        }
      },
      punch: link.punch,
      shake: (level) => eng.shake.kick(level),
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
    this.stop.clear();
    this.endSlow();
  }

  /** Bỏ lần chậm trình diễn của mình nếu còn (trận mới / hủy); lần chậm của cut-in thì giữ. */
  private endSlow(): void {
    if (this.eng.fxSlow === this.slow) this.eng.fxSlow = null;
  }

  /** `dt` của lớp hình khung này (giây thật trừ phần đang khựng). Gọi ĐÚNG MỘT lần mỗi khung, trước khi cập nhật lớp hình. */
  stopDt(dt: number): number {
    return this.stop.step(dt);
  }

  onStep(sim: HordeSim): void {
    this.feel.onStep(sim);
  }

  /** `dt` = giây thật (nhịp tiếng, chuỗi Trảm, HUD), `vdt` = giây của lớp hình (`stopDt`). */
  frame(dt: number, cues: readonly Cue[], sim: HordeSim, vdt = dt): void {
    this.feel.frame(dt, cues, sim);
    this.threads.update(vdt);
  }

  stats(): HordeFeel['stats'] & { threads: number; vstops: number; vstopSec: number } {
    return { ...this.feel.stats, threads: this.threads.live, vstops: this.stop.stats.stops, vstopSec: this.stop.stats.sec };
  }

  dispose(): void {
    this.disposed = true;
    this.endSlow();
    this.feel.dispose();
    this.threads.dispose();
  }
}
