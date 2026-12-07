// Điều khiển thời gian của phòng tập: tốc độ hình 200/100/50/25/10 %, dừng, bước 1 khung, lặp, phát lại, đồng hồ phòng tập.
// Dùng sẵn `eng.timeScale`/`eng.stepLeft` của vòng khung (frameLoop.runFrame): dt của sân khấu, hạt, VFX, animation đều nhân theo, nên chiêu chậm đúng từng khung.
// Đồng hồ shader (`time` TSL) cũng đứng khi Dừng và cộng đúng dt mỗi Bước (shaderClock.ts, DV2-6a); tốc độ hình < 100 % không làm chậm shader.
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';
import { holdShaderTime, shaderFrameOf } from './shaderClock';

/** Tốc độ hình (DV2-0c: thêm 200 %; `labTimeScale` của frameLoop kẹp [0, 2]). */
export const DV_RATES = [2, 1, 0.5, 0.25, 0.1] as const;
export type DvRate = (typeof DV_RATES)[number];
/** Một khung của nút Bước (giây). */
export const STEP_SEC = 1 / 60;

/** Nơi giữ cờ Lặp khi không phải `stage.loop` (chế độ Soi: Lặp = chiêu/clip lặp lại). */
export interface LoopCtl {
  get(): boolean;
  set(on: boolean): void;
}

export class Transport {
  rate: DvRate = 1;
  paused = false;
  /** false = không có trận cục bộ để dựng lại (chế độ `/dienvo?gm=1`: sân khấu phát trận của server): ẩn/vô hiệu Phát lại. */
  restartable = true;
  /** Phòng tập gán: dựng lại kịch bản hiện tại (mặc định: `stage.next`). */
  onRestart: (() => Promise<void>) | null = null;
  /** Chế độ Soi gán: Lặp điều khiển chiêu/clip đang soi thay `stage.loop`. */
  loopCtl: LoopCtl | null = null;
  /** Đồng hồ phòng tập (giây hình đã chạy: nhân tốc độ, đứng yên khi Dừng, +1/60 mỗi Bước) và số khung đã chạy. Mount gọi `tick` mỗi khung. */
  clock = 0;
  frames = 0;
  /** Số khung Bước còn chờ vòng khung chạy (đồng hồ chỉ đếm khung bước, không đếm dt rất nhỏ lúc Dừng). */
  private stepsDue = 0;
  private readonly subs = new Set<() => void>();
  /** Giờ shader giữ lúc Dừng (null = chạy theo giờ thật) + hàm gỡ móc `NodeFrame.update` (gắn lần Dừng đầu: lúc dựng Transport renderer có thể chưa init). */
  private shaderAt: number | null = null;
  private unhookShader: (() => void) | null = null;

  /** `stage` null = sân khấu chơi tay (Đ3): Lặp chỉ có khi có `loopCtl`; Phát lại đi qua `onRestart`. */
  constructor(
    private readonly eng: Game,
    private readonly stage: Pick<IdleStage, 'loop' | 'next' | 'start'> | null,
  ) {}

  /** Có nút Lặp (sân khấu phát lại, hoặc chế độ Soi). */
  get hasLoop(): boolean {
    return this.stage !== null || this.loopCtl !== null;
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  emit(): void {
    for (const f of this.subs) f();
  }

  private apply(): void {
    this.eng.timeScale = this.paused ? 0 : this.rate;
    this.emit();
  }

  setRate(r: DvRate): void {
    this.rate = r;
    this.apply();
  }

  setPaused(p: boolean): void {
    this.paused = p;
    if (!p) this.stepsDue = 0;
    this.holdShader(p);
    this.apply();
  }

  /** Dừng: giữ giờ shader ở giá trị hiện tại; bỏ Dừng: trả về giờ thật (three cộng tiếp từ giá trị đang giữ, không nhảy). */
  private holdShader(p: boolean): void {
    if (!p) {
      this.shaderAt = null;
      return;
    }
    const frame = shaderFrameOf(this.eng.renderer);
    if (!frame) return;
    if (!this.unhookShader) this.unhookShader = holdShaderTime(frame, () => this.shaderAt);
    if (this.shaderAt === null) this.shaderAt = frame.time;
  }

  toggle(): void {
    this.setPaused(!this.paused);
  }

  /** Chạy thêm `n` khung 1/60 s (tự dừng nếu đang chạy, như trình gỡ lỗi). */
  step(n = 1): void {
    if (!this.paused) this.setPaused(true);
    const k = Math.max(1, Math.floor(n));
    this.eng.stepLeft += k;
    this.stepsDue += k;
  }

  /** Mỗi khung (sau khi vòng khung đã chạy dt): cộng đồng hồ. Lúc Dừng chỉ khung Bước được tính. */
  tick(dt: number): void {
    if (this.paused) {
      if (this.stepsDue <= 0) return;
      this.stepsDue--;
      if (this.shaderAt !== null) this.shaderAt += dt;
    }
    this.clock += dt;
    this.frames++;
  }

  get loop(): boolean {
    return this.loopCtl ? this.loopCtl.get() : (this.stage?.loop ?? false);
  }

  setLoop(on: boolean): void {
    if (this.loopCtl) this.loopCtl.set(on);
    else if (this.stage) this.stage.loop = on;
    else return;
    this.emit();
  }

  /** Phát lại từ đầu: dựng lại thử nghiệm hiện tại (cùng hạt giống thì cùng trận). Cần `stage.next` (phòng tập gán). */
  async restart(): Promise<void> {
    if (!this.restartable) return;
    if (this.onRestart) return this.onRestart();
    const next = this.stage?.next;
    if (!next) return;
    this.stage!.start(await next(undefined as never));
  }

  dispose(): void {
    this.eng.timeScale = 1;
    this.eng.stepLeft = 0;
    this.shaderAt = null;
    this.unhookShader?.();
    this.unhookShader = null;
  }
}
