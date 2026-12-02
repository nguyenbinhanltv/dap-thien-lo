// Điều khiển thời gian của phòng tập: tốc độ hình 100/50/25/10 %, dừng, bước 1 khung, lặp, phát lại.
// Dùng sẵn `eng.timeScale`/`eng.stepLeft` của vòng khung (frameLoop.runFrame): dt của sân khấu, hạt, VFX, animation đều nhân theo, nên chiêu chậm đúng từng khung.
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';

export const DV_RATES = [1, 0.5, 0.25, 0.1] as const;
export type DvRate = (typeof DV_RATES)[number];

export class Transport {
  rate: DvRate = 1;
  paused = false;
  /** false = không có trận cục bộ để dựng lại (chế độ `?dienvo=gm`: sân khấu phát trận của server): ẩn/vô hiệu Phát lại. */
  restartable = true;
  /** Phòng tập gán: dựng lại kịch bản hiện tại (mặc định: `stage.next`). */
  onRestart: (() => Promise<void>) | null = null;
  private readonly subs = new Set<() => void>();

  /** `stage` null = sân khấu chơi tay (Đ3): không có Lặp; Phát lại đi qua `onRestart`. */
  constructor(
    private readonly eng: Game,
    private readonly stage: Pick<IdleStage, 'loop' | 'next' | 'start'> | null,
  ) {}

  /** Có nút Lặp (chỉ sân khấu phát lại). */
  get hasLoop(): boolean {
    return this.stage !== null;
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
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
    this.apply();
  }

  toggle(): void {
    this.setPaused(!this.paused);
  }

  /** Chạy thêm `n` khung 1/60 s (tự dừng nếu đang chạy, như trình gỡ lỗi). */
  step(n = 1): void {
    if (!this.paused) this.setPaused(true);
    this.eng.stepLeft += Math.max(1, Math.floor(n));
  }

  get loop(): boolean {
    return this.stage?.loop ?? false;
  }

  setLoop(on: boolean): void {
    if (!this.stage) return;
    this.stage.loop = on;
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
  }
}
