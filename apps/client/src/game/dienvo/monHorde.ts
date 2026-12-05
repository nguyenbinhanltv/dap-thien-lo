// Bầy Biển Quái trong mô-đun Quái (DV2-4b): sinh bầy của CHÍNH quái đang soi bằng đường bầy có sẵn (`DvCrowd`: `crowdKit` dùng chung với sân khấu Biển Quái,
// VAT + một draw call) quanh bệ Soi, rồi đo cổng G1 của kế hoạch Biển Quái ngay trong phòng qua bộ đo (`probe.ts`: kênh `cpu` = ms CPU của `Game.frame()`,
// `draw`, `crowd` = số quái của bầy). Ngưỡng G1 (docs/handbook/horde.md): desktop 300 con < 150 draw và CPU p95 < 8 ms; phone 150 con CPU p95 < 12 ms.
// Đây là số đo nhanh trong phòng (bầy giả của spike H0, không có `HordeSim`); cổng thật vẫn là `pnpm shots horde --mode sim`.
// Không gửi gì lên server, không đổi packages/shared.
import type { Game } from '../engine';
import { stats } from './probe';

/** Ngưỡng cổng G1 (cùng số với `tools/perf/src/lib/horde.ts`). */
export const G1_GATE = {
  desktop: { crowd: 300, draw: 150, cpuMs: 8 },
  phone: { crowd: 150, cpuMs: 12 },
} as const;

export type G1View = 'desktop' | 'phone';

export interface G1Result {
  view: G1View;
  mon: string;
  /** Số quái của bầy lúc đo (nhỏ nhất trong lần đo) và số khung đã lấy. */
  crowd: number;
  frames: number;
  drawP95: number;
  drawMax: number;
  cpuAvg: number;
  cpuP95: number;
  /** Từng tiêu chí; `draw` = null ở phone (G1 không xét draw cho phone). */
  pass: { crowd: boolean; draw: boolean | null; cpu: boolean };
  ok: boolean;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** Xét G1 từ mẫu khung (thuần, test được). `crowd` = mẫu số quái mỗi khung (lấy nhỏ nhất: bầy phải đủ suốt lần đo). */
export function g1Verdict(view: G1View, mon: string, cpu: ArrayLike<number>, draw: ArrayLike<number>, crowd: ArrayLike<number>): G1Result {
  const c = stats(cpu);
  const d = stats(draw);
  const n = crowd.length ? stats(crowd).min : 0;
  const g = G1_GATE[view];
  const pass = {
    crowd: n >= g.crowd,
    draw: view === 'desktop' ? d.p95 < G1_GATE.desktop.draw : null,
    cpu: c.n > 0 && c.p95 < g.cpuMs,
  };
  return { view, mon, crowd: Math.round(n), frames: c.n, drawP95: Math.round(d.p95), drawMax: Math.round(d.max), cpuAvg: r2(c.mean), cpuP95: r2(c.p95), pass, ok: pass.crowd && pass.draw !== false && pass.cpu };
}

/**
 * Đồng hồ CPU từng khung của `Game.frame()` (cùng cách `pnpm shots horde` đo): bọc phương thức của chính đối tượng engine (vòng vẽ gọi `eng.frame()` mỗi
 * khung nên bản bọc có hiệu lực ngay). Chỉ phòng tập dev gắn. `dispose()` trả lại hàm gốc nếu chưa ai bọc chồng lên.
 */
export function frameCpuMeter(eng: Pick<Game, 'frame'>): { last(): number; dispose(): void } {
  const orig = eng.frame;
  let last = 0;
  const wrapped = function (this: unknown): void {
    const t0 = performance.now();
    orig.call(eng);
    last = performance.now() - t0;
  };
  eng.frame = wrapped;
  return {
    last: () => last,
    dispose: () => {
      if (eng.frame === wrapped) eng.frame = orig;
    },
  };
}

export interface MonHordeHost {
  /** Bầy (DvCrowd): `set(n, mon)`, `n`, `error`, `loading`. */
  crowd: { n: number; mon: string; error: string | null; loading: boolean; set(n: number, mon?: string): Promise<void>; onChange(f: () => void): () => void };
  /** Bộ đo: `run(ms)` trả mẫu từng kênh. */
  probe: { running: boolean; run(ms: number): Promise<{ data: Record<string, Float32Array> }> };
  /** Id quái đang soi (null = không soi quái). */
  mon(): string | null;
  view(): G1View;
}

/** Cỡ bầy của nút sinh bầy ở Thanh tra (0 = tắt). */
export const MON_HORDE_SIZES = [0, 150, 300] as const;

/** Trạng thái bầy + kết quả G1 của mô-đun Quái. */
export class DvMonHorde {
  result: G1Result | null = null;
  measuring = false;
  private readonly subs = new Set<() => void>();
  private readonly off: () => void;

  constructor(private readonly host: MonHordeHost) {
    this.off = host.crowd.onChange(() => this.emit());
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  get n(): number {
    return this.host.crowd.n;
  }
  get mon(): string {
    return this.host.crowd.mon;
  }
  get error(): string | null {
    return this.host.crowd.error;
  }
  get loading(): boolean {
    return this.host.crowd.loading;
  }

  /** Sinh bầy `n` con của quái đang soi (không soi quái: giữ loại quái của bầy hiện tại); 0 = tắt. Kết quả G1 cũ bị xóa. */
  async spawn(n: number, mon = this.host.mon() ?? this.host.crowd.mon): Promise<boolean> {
    this.result = null;
    await this.host.crowd.set(n, mon);
    this.emit();
    return !this.host.crowd.error;
  }

  /** Đo G1 `ms` mili giây qua bộ đo (lần chạy thành B của bộ đo, so A/B được ở mục Số đo). null khi bộ đo đang bận. */
  async measure(ms = 3000): Promise<G1Result | null> {
    if (this.measuring || this.host.probe.running) return null;
    this.measuring = true;
    this.emit();
    try {
      const run = await this.host.probe.run(ms);
      const z = new Float32Array(0);
      this.result = g1Verdict(this.host.view(), this.host.crowd.mon, run.data.cpu ?? z, run.data.draw ?? z, run.data.crowd ?? z);
      return this.result;
    } finally {
      this.measuring = false;
      this.emit();
    }
  }

  dispose(): void {
    this.off();
    this.subs.clear();
  }
}
