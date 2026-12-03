// Phần thuần của `pnpm shots horde` (Biển Quái H0, cổng G1): gộp mẫu khung thành số đo và xét ngưỡng. Kiểm bằng lib/horde.test.ts.

export interface HordeView {
  name: string;
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
  quality: string;
  /** Mức LOD của lưới bầy (`?crowdLod=`). */
  lod: number;
}

export interface HordeSummary {
  frames: number;
  cpuAvgMs: number;
  cpuP95Ms: number;
  cpuMaxMs: number;
  drawMax: number;
  drawMedian: number;
  trisMax: number;
  fps: number;
}

export interface HordeRow extends HordeSummary {
  renderer: string;
  /** Backend trang thật sự dùng (lùi WebGL2 im lặng không được tính cho dòng WebGPU). */
  backend: string;
  view: string;
  viewport: string;
  quality: string;
  crowd: number;
  /** Hệ số bóp CPU của lượt đo chậm (1 = không đo). */
  throttle: number;
  slowCpuAvgMs: number | null;
  slowCpuP95Ms: number | null;
  slowFps: number | null;
  /** Chi phí riêng của bầy mỗi khung (lái + ghi bộ đệm), ms. */
  crowdTickMs: number;
  lod: number;
  crowdTris: number;
  bakeMs: number | null;
  loadMs: number | null;
  vat: { width: number; height: number; bytes: number; normals: boolean; frames: number; verts: number } | null;
  uploadBytes: number;
  file: string;
  lum: number;
  std: number;
  black: string | null;
  errors: string[];
  /** Chỉ ở `--mode sim` (H2, trận Biển Quái thật): quái lính sống trong lúc đo, số hạ, bản thể/draw call của lớp vẽ bầy, sự kiện bị bỏ. */
  sim?: { aliveMin: number; aliveAvg: number; kills: number; drawn: number; draws: number; kits: number; dropped: number };
}

/** Ngưỡng cổng G1 của kế hoạch Biển Quái. */
export const G1 = {
  desktop: { crowd: 300, draw: 150, cpuMs: 8 },
  phone: { crowd: 150, cpuMs: 12 },
} as const;

const r2 = (v: number): number => Math.round(v * 100) / 100;

/** `f`: mỗi khung [ms, draw, tam giác]; `raf`: số rAF trong `secs` giây. */
export function summarize(f: readonly (readonly number[])[], raf: number, secs: number): HordeSummary {
  const cpu = f.map((x) => x[0]!).sort((a, b) => a - b);
  const draws = f.map((x) => x[1]!).sort((a, b) => a - b);
  const n = cpu.length;
  return {
    frames: n,
    cpuAvgMs: r2(cpu.reduce((a, b) => a + b, 0) / Math.max(1, n)),
    cpuP95Ms: r2(cpu[Math.min(n - 1, Math.floor(n * 0.95))] ?? 0),
    cpuMaxMs: r2(cpu[n - 1] ?? 0),
    drawMax: draws[n - 1] ?? 0,
    drawMedian: draws[Math.floor(n / 2)] ?? 0,
    trisMax: f.reduce((m, x) => Math.max(m, x[2]!), 0),
    fps: r2(raf / Math.max(0.001, secs)),
  };
}

export interface GateResult {
  name: string;
  pass: boolean;
  /** Dòng tham khảo (không làm hỏng lần chạy): số bóp CPU làm đại diện điện thoại tầm trung. */
  info?: boolean;
  detail: string;
}

/**
 * Xét G1 cho từng (renderer, khung nhìn) có dòng đúng cỡ bầy của ngưỡng: desktop 300 con < 150 draw và CPU p95 < 8 ms;
 * phone (preset 390×844, low, cảm ứng) 150 con CPU p95 < 12 ms. Không có dòng đúng cỡ thì không xét (không tính là đạt).
 * Nếu có lượt bóp CPU: thêm dòng THAM KHẢO với cùng ngưỡng 12 ms và phần bầy cộng thêm so với dòng 0 con cùng (renderer, khung nhìn),
 * để thấy trượt là do bầy hay do sân khấu sẵn có.
 */
export function hordeGate(rows: readonly HordeRow[]): GateResult[] {
  const out: GateResult[] = [];
  for (const x of rows) {
    if (x.view === 'desktop' && x.crowd === G1.desktop.crowd) {
      const pass = x.drawMax < G1.desktop.draw && x.cpuP95Ms < G1.desktop.cpuMs;
      out.push({ name: `${x.backend} desktop ${x.crowd} con`, pass, detail: `draw ${x.drawMax} (< ${G1.desktop.draw}), CPU p95 ${x.cpuP95Ms} ms (< ${G1.desktop.cpuMs})` });
    }
    if (x.view === 'phone' && x.crowd === G1.phone.crowd) {
      out.push({ name: `${x.backend} phone ${x.crowd} con (preset)`, pass: x.cpuP95Ms < G1.phone.cpuMs, detail: `CPU p95 ${x.cpuP95Ms} ms (< ${G1.phone.cpuMs}), draw ${x.drawMax}` });
      if (x.slowCpuP95Ms !== null) {
        const base = rows.find((b) => b.renderer === x.renderer && b.view === x.view && b.crowd === 0);
        const delta = base && base.slowCpuAvgMs !== null && x.slowCpuAvgMs !== null ? `; 0 con: p95 ${base.slowCpuP95Ms} ms, bầy cộng thêm ${r2(x.slowCpuAvgMs - base.slowCpuAvgMs)} ms trung bình` : '';
        out.push({
          name: `${x.backend} phone ${x.crowd} con (tham khảo, CPU bóp ×${x.throttle})`,
          pass: x.slowCpuP95Ms < G1.phone.cpuMs,
          info: true,
          detail: `CPU p95 ${x.slowCpuP95Ms} ms (< ${G1.phone.cpuMs})${delta}`,
        });
      }
    }
  }
  return out;
}
