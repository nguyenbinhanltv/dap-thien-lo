// Nối lớp "nhịp sướng tay" của Biển Quái (`hordeFeel.ts`, thuần) vào engine: tiếng qua `sfx()` (tự im khi `?mute=1`), động tác vung của nhân vật,
// sợi kim tuyến chí mạng (`CritThreads`, một draw call, biên dịch trước lúc nạp), cờ giảm chuyển động, khựng hình THUẦN HÌNH (`VisualStop`: sân khấu
// lấy `dt` hình qua `stopDt`, engine chậm lớp trình diễn qua `fxSlow`; mô phỏng không dừng) và rung camera (`CameraShake`, nguồn rung duy nhất của chiêu vùng). Nạp lười từ `ActionStage` chỉ khi kế hoạch
// là Biển Quái: chế độ chơi tay mặc định không tải file này. Chỉ là trình bày ở máy mình.
import type { HordePlan, HordeSim } from '@dtl/shared';
import { SKILL } from '@dtl/content';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import { CritThreads } from '../../render/crowd/critThreads';
import { sfx } from '../audio/audio';
import { poseOf } from '../combat/skillPose';
import { MOVE_MIN } from '../character/states';
import { v4KeyOf } from '../character/tripoV4';
import type { PerformOpts } from '../character/view';
import type { Game } from '../engine';
import { hitStopScale } from '../fx/fxSettings';
import { castHoldSec } from '../idle/clipApi';
import type { Cue } from '../idle/replay';
import { HordeFeel, type FeelHooks } from './hordeFeel';
import { VisualStop } from './visualStop';

/** Hệ số thời gian trình diễn của engine (animation nhân vật mình, VFX, hạt) trong lúc khựng: gần đứng, như khựng cut-in (`fxMsgs`). */
const STOP_FX_SCALE = 0.04;

/**
 * Nhịp vung kiếm của Biển Quái (#C53): đòn thường `skl_phi_kiem` (chuỗi 3 đòn, khóa 0,42 s mỗi đòn như chơi tay) phát bằng `perform` — lớp THÂN TRÊN
 * khi đang chạy (chân giữ vòng chạy), cả thân khi đứng. Trước đây hook gọi `attack()` (clip `attack` cả thân, phát lại mỗi 0,3 s) nên người chơi
 * trượt trong tư thế vung 98% số khung đang chạy.
 */
const SWING_SKILL = SKILL.get('skl_phi_kiem');
/**
 * Cách nhau tối thiểu giữa hai nhát vung (giây thật): khóa đòn chuỗi của `skl_phi_kiem` (0,42 s), đủ để khung trúng của nhát trước (0,26 s) diễn xong.
 * Hook `swing` của `hordeFeel` gọi tối đa mỗi `FEEL.swingGapSec` (0,3 s) nên nhịp thật 0,42–0,6 s (đo ở harness: ~0,43 s).
 */
const SWING_CHAIN_SEC = 0.42;
/** Quá lâu không vung thì chuỗi về đòn đầu (cửa sổ chuỗi của `skl_phi_kiem`). */
const SWING_RESET_SEC = 2;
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
  /** Hướng tu của mình (chọn clip chiêu như `clipApi`). */
  path(): string | undefined;
}

export class HordeFeelFx {
  feel: HordeFeel;
  private readonly hooks: FeelHooks;
  private readonly threads = new CritThreads(32);
  private readonly at = { x: 0, z: 0 };
  private readonly opts = { rate: 1, delay: 0 };
  /** Lần chậm trình diễn của engine do khựng hình (dùng lại một đối tượng). */
  private readonly slow = { scale: STOP_FX_SCALE, until: 0, keepMover: true };
  /**
   * Nhịp vung: lúc vung gần nhất (giây, `performance.now`/1000), đòn thứ mấy của chuỗi; giây animation còn lại của clip chiêu vừa ra (đếm bằng
   * đồng hồ animation của mình nên khựng / chậm trình diễn kéo dài đúng như clip) và pose perform của chiêu đó.
   */
  private swingAt = -1;
  private swingN = 0;
  private castLeft = 0;
  private castPose: string | undefined;
  /** Tùy chọn `perform` của nhát vung (dùng lại; `startPerform` chép trường ngay nên không giữ tham chiếu). */
  private readonly swingOpts: PerformOpts = { combo: 0, skill: 'skl_phi_kiem', lunge: true };
  /** Khựng hình thuần hình: sân khấu đọc `stopDt` mỗi khung. */
  readonly stop = new VisualStop();
  private disposed = false;

  constructor(
    private readonly eng: Game,
    plan: HordePlan,
    private readonly link: FeelLink,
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
      // đòn thường liên hoàn bằng động tác chiêu (thân trên khi chạy); không đổi hướng nhân vật: mô phỏng tự quay mặt khi đứng yên
      swing: () => this.swing(),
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
    this.swingAt = -1;
    this.swingN = 0;
    this.castLeft = 0;
    this.castPose = undefined;
    this.threads.clear();
    this.stop.clear();
    this.endSlow();
  }

  /**
   * Một nhát vung theo nhịp bắn của Biển Quái. Bỏ qua khi động tác chiêu (có `timing`) hoặc clip chiêu vừa ra còn đang diễn, hoặc nhát trước
   * chưa qua khóa chuỗi. Model không có pose đòn thường thì lùi về `attack()` (clip cả thân) như cũ.
   */
  private swing(): void {
    const m = this.eng.ents?.players.get(this.eng.sid)?.model;
    if (!m) return;
    const now = performance.now() / 1000;
    if (this.castLeft > 0 || m.performClock?.() || (this.castPose && m.performing?.(this.castPose))) return;
    if (this.swingAt >= 0 && now - this.swingAt < SWING_CHAIN_SEC) return;
    if (this.swingAt < 0 || now - this.swingAt > SWING_RESET_SEC) this.swingN = 0;
    const n = this.swingN % 3;
    const pose = SWING_SKILL?.pose && m.perform ? poseOf(SWING_SKILL, n, this.eng.methodOfPlayer(this.eng.sid)) : undefined;
    // không truyền `timing`: nhịp Biển Quái đã có tiếng / khựng / VFX riêng, sự kiện chiêu (windup/hit) của động tác sẽ phát trùng
    const o = this.swingOpts;
    o.combo = n;
    // đang chạy: thân đã đi theo mô phỏng, không lao thân tới thêm (lớp `lungeBody` của bộ kt tắt luôn dáng nghiêng chạy ~0,9 s mỗi nhát)
    o.lunge = this.eng.speed <= MOVE_MIN;
    if (pose && m.perform!(pose, o)) {
      if (!m.performing?.(pose)) return; // bay / trên không / chết: không phát gì
    } else m.attack();
    this.swingAt = now;
    this.swingN = n + 1;
  }

  /** Cue `cast` của mình: giữ chỗ cho động tác chiêu (clip `pose_kt_*` qua `clipApi`, hoặc perform) để nhát vung kế không cắt ngang. */
  private noteCasts(cues: readonly Cue[]): void {
    // clip chiêu đã chạy thêm một khung animation (khung trước của mình)
    if (this.castLeft > 0) this.castLeft = Math.max(0, this.castLeft - this.eng.selfAnimDt);
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i]!;
      if (c.k !== 'cast' || c.idx !== 0) continue;
      const def = SKILL.get(c.skill);
      const path = this.link.path() ?? 'kiem_tu';
      const g = v4KeyOf(path === 'tuyet_thuc' ? 'lt' : this.eng.me()?.g === 'f' ? 'f' : 'm');
      this.castLeft = castHoldSec(c.skill, path, g, !!def?.ult, FLAGS.animx);
      this.castPose = def?.pose ? poseOf(def, 0, this.eng.methodOfPlayer(this.eng.sid)) : undefined;
    }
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
    this.noteCasts(cues);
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
