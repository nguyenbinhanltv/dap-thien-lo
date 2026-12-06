// "Phát lần lượt" của danh mục clip (Diễn Võ Trường, mô-đun Nhân vật): soi lần lượt mọi clip của MỘT nhân vật trên hàng soi `ClipLab`, mỗi clip chạy hết
// một lượt theo playhead của phòng tập (nên Dừng / tốc độ / Bước của Thanh thời gian vẫn áp dụng) rồi sang clip kế. Chọn clip qua `select` của phòng tập
// (Thư viện + Thanh tra đi theo), hàng soi chỉ hiện model đó. Chỉ phòng tập dev.
import type { LabModel, LabShow } from './clipLab';

/** Phần của `ClipLab` mà vòng phát cần (test dùng bản giả). */
export interface TourLab {
  readonly t: number;
  readonly show: LabShow;
  duration(): number;
  setShow(s: LabShow): void;
  state(): { models: { g: LabModel; ready: boolean; hasA: boolean }[] };
}

export interface TourDeps {
  /** Soi clip `name` của chủ `owner` (kind `clip`); xong khi hàng soi đã nhận clip. */
  select(name: string, owner: string): Promise<unknown>;
  lab: TourLab;
}

export interface TourStep {
  name: string;
  /** Model có clip này (không có: bỏ qua sau `MISS_SEC`). */
  played: boolean;
  /** Giây playhead đã chạy cho clip này. */
  sec: number;
}

export interface TourState {
  running: boolean;
  model: LabModel | null;
  /** Chỉ số clip đang phát (0..n-1) và tổng. */
  i: number;
  n: number;
  clip: string;
  steps: TourStep[];
}

/** Model chưa nạp / không có clip: chờ tối đa chừng này giây (đồng hồ thật) rồi sang clip kế. */
const MISS_SEC = 6;
/** Nhịp hỏi playhead (ms, đồng hồ thật). */
const POLL_MS = 100;

export class ClipTour {
  state: TourState = { running: false, model: null, i: 0, n: 0, clip: '', steps: [] };
  private readonly subs = new Set<() => void>();
  private stopFlag = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  stop(): void {
    this.stopFlag = true;
  }

  /** Phát lần lượt `names` của model `model` (chủ mục `owner`); trả danh sách đã phát khi xong hoặc khi `stop()`. */
  async start(model: LabModel, owner: string, names: readonly string[], deps: TourDeps): Promise<TourStep[]> {
    if (this.state.running) this.stop();
    while (this.state.running) await wait(POLL_MS);
    this.stopFlag = false;
    const prevShow = deps.lab.show;
    this.state = { running: true, model, i: 0, n: names.length, clip: '', steps: [] };
    this.emit();
    try {
      for (let i = 0; i < names.length && !this.stopFlag; i++) {
        const name = names[i]!;
        this.state = { ...this.state, i, clip: name };
        this.emit();
        await deps.select(name, owner);
        deps.lab.setShow(model);
        const step = await this.playOne(deps.lab, model);
        this.state.steps.push({ name, ...step });
        this.emit();
      }
    } finally {
      deps.lab.setShow(prevShow);
      this.state = { ...this.state, running: false, clip: '' };
      this.emit();
    }
    return this.state.steps;
  }

  /** Chờ clip đang soi chạy hết một lượt (cộng dồn bước playhead, tính cả khi vòng lặp quay về đầu). */
  private playOne(lab: TourLab, model: LabModel): Promise<{ played: boolean; sec: number }> {
    return new Promise((resolve) => {
      let prev = lab.t;
      let acc = 0;
      let waited = 0;
      const done = (played: boolean): void => {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        resolve({ played, sec: +acc.toFixed(3) });
      };
      this.timer = setInterval(() => {
        if (this.stopFlag) return done(acc > 0);
        const m = lab.state().models.find((x) => x.g === model);
        if (!m?.ready || !m.hasA) {
          waited += POLL_MS / 1000;
          if (waited >= MISS_SEC || (m?.ready && !m.hasA && waited >= 0.5)) done(false);
          prev = lab.t;
          return;
        }
        const total = lab.duration();
        const t = lab.t;
        acc += t >= prev ? t - prev : t + (total - prev);
        prev = t;
        if (acc >= total - 1e-3) done(true);
      }, POLL_MS);
    });
  }
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
