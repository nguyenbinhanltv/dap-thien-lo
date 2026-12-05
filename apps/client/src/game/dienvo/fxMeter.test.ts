import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DvFxMeter, attachMeterProbe, type MeterDeps } from './fxMeter';
import { Probe, type FrameClock } from './probe';

// Bộ đọc điểm ảnh với canvas giả (môi trường node không có DOM): "khung" của canvas nguồn là một mảng luma; canvas mẫu chép theo vùng + tỉ lệ
// điểm gần nhất như `drawImage` không làm mượt. Kiểm: nhịp đọc, vùng ô sân, đỉnh + ảnh thu nhỏ, dự phòng khi đen tuyền, kênh của bộ đo chỉ đọc khi cần.

interface Src {
  width: number;
  height: number;
  /** luma từng điểm của khung hiện tại (hàng nối hàng). */
  px: Uint8ClampedArray;
  getBoundingClientRect(): DOMRect;
}

const rect = (l: number, t: number, w: number, h: number): DOMRect => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t, toJSON: () => ({}) }) as DOMRect;

let draws = 0;
class FakeCtx {
  imageSmoothingEnabled = true;
  data = new Uint8ClampedArray(0);
  constructor(readonly cv: { width: number; height: number }) {}
  drawImage(src: Src | { width: number; height: number; ctx?: FakeCtx }, ...a: number[]): void {
    draws++;
    const [sx, sy, sw, sh, dx, dy, dw, dh] = a.length === 8 ? a : [0, 0, src.width, src.height, a[0] ?? 0, a[1] ?? 0, src.width, src.height];
    const out = new Uint8ClampedArray(this.cv.width * this.cv.height * 4);
    for (let y = 0; y < dh!; y++)
      for (let x = 0; x < dw!; x++) {
        const ix = Math.floor(sx! + ((x + 0.5) * sw!) / dw!);
        const iy = Math.floor(sy! + ((y + 0.5) * sh!) / dh!);
        const v = 'px' in src ? src.px[iy * src.width + ix]! : (src.ctx?.data[(iy * src.width + ix) * 4] ?? 0);
        const o = ((dy! + y) * this.cv.width + dx! + x) * 4;
        out.set([v, v, v, 255], o);
      }
    this.data = out;
  }
  getImageData(): { data: Uint8ClampedArray } {
    return { data: this.data };
  }
}

function fakeDoc(): void {
  (globalThis as { document?: unknown }).document = {
    createElement: () => {
      const cv: { width: number; height: number; ctx?: FakeCtx; getContext(): FakeCtx; toDataURL(): string } = {
        width: 0,
        height: 0,
        getContext() {
          return (cv.ctx ??= new FakeCtx(cv));
        },
        toDataURL: () => 'data:image/jpeg;base64,AAAA',
      };
      return cv;
    },
  };
}

/** Khung 20×10: nền 190, `hot` điểm 240, `white` điểm 255 ở hàng 4–5 (giữa). */
function frame(src: Src, hot: number, white: number): void {
  src.px.fill(190);
  for (let i = 0; i < hot; i++) src.px[4 * 20 + i] = 240;
  for (let i = 0; i < white; i++) src.px[5 * 20 + i] = 255;
}

describe('DvFxMeter', () => {
  let src: Src;
  let deps: MeterDeps;
  let cell: DOMRect | null;
  let drawNow: number;
  beforeEach(() => {
    fakeDoc();
    draws = 0;
    cell = null;
    drawNow = 50;
    src = { width: 20, height: 10, px: new Uint8ClampedArray(200), getBoundingClientRect: () => rect(0, 0, 20, 10) };
    deps = { canvas: src as unknown as HTMLCanvasElement, cell: () => cell, draws: () => drawNow, tris: () => 1000 };
  });
  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('không ai cần thì không đọc (không chép canvas)', () => {
    const m = new DvFxMeter(deps);
    m.post(0);
    m.post(100);
    expect(draws).toBe(0);
    expect(m.armed).toBe(false);
  });

  it('đọc lẻ đủ điểm ảnh ở khung kế: % chói đúng với dữ liệu biết trước', async () => {
    const m = new DvFxMeter(deps);
    frame(src, 10, 4); // 10 + 4 điểm ≥ 235, 4 điểm ≥ 250 trên 200
    const p = m.read({ scale: 1, region: 'full' });
    m.post(0);
    const r = await p;
    expect(r).toMatchObject({ n: 200, w: 20, h: 10, path: 'sync' });
    expect(r!.l235).toBeCloseTo(7, 6);
    expect(r!.l250).toBeCloseTo(2, 6);
    expect(m.last.seq).toBe(1);
  });

  it('vùng ô sân: chỉ đếm phần canvas dưới ô (theo tỉ lệ điểm canvas / CSS)', async () => {
    const m = new DvFxMeter(deps);
    frame(src, 0, 0);
    src.px.fill(255, 0, 10); // 10 điểm trắng ở hàng 0, ngoài ô
    cell = rect(0, 2, 20, 8);
    const r = await (() => {
      const p = m.read({ scale: 1, region: 'cell' });
      m.post(0);
      return p;
    })();
    expect(r).toMatchObject({ n: 160, l250: 0 });
  });

  it('lần đo: mẫu theo nhịp, draw đỉnh từng khung, đỉnh + mốc + ảnh thu nhỏ ở mẫu chói nhất', () => {
    const m = new DvFxMeter(deps);
    let t = 0;
    m.scale = 1;
    const end = m.begin(() => t, { everyMs: 50 });
    const steps: [number, number, number][] = [
      [0, 0, 0],
      [0.1, 10, 0],
      [0.2, 20, 6],
      [0.3, 20, 2],
    ];
    let now = 0;
    for (const [tt, hot, white] of steps) {
      t = tt;
      frame(src, hot, white);
      m.post(now);
      // khung lẻ giữa hai mẫu: draw vọt lên rồi về (phải giữ được đỉnh)
      drawNow = tt === 0.2 ? 140 : 50;
      m.post(now + 16);
      drawNow = 50;
      now += 50;
    }
    const r = end();
    expect(r.samples).toHaveLength(4);
    expect(r.peak.l250).toBeCloseTo(3, 6);
    expect(r.peak.l235).toBeCloseTo(13, 6);
    expect(r.peak.at).toBeCloseTo(0.2, 6);
    expect(r.peak.draw).toBe(140);
    expect(r.peak.draw0).toBe(50);
    expect(r.thumb).toMatch(/^data:image\/jpeg/);
    expect(r.path).toBe('sync');
    expect(m.armed).toBe(false);
  });

  it('đọc lẻ không có khung nào vẽ → hết hạn trả null; chi phí đọc chỉ tính cho khung có đọc (frameMs)', async () => {
    vi.useFakeTimers();
    try {
      const m = new DvFxMeter(deps);
      const p = m.read({ timeoutMs: 50 });
      vi.advanceTimersByTime(60);
      expect(await p).toBeNull();
      expect(m.armed).toBe(false);
    } finally {
      vi.useRealTimers();
    }
    const m = new DvFxMeter(deps);
    frame(src, 0, 0);
    const q = m.read({ scale: 1, region: 'full' });
    m.post(0);
    await q;
    expect(m.frameMs).toBeGreaterThanOrEqual(0);
    m.frameMs = 5;
    m.post(16);
    expect(m.frameMs).toBe(0);
  });

  it('lần đo mặc định lấy MỖI khung, ảnh mẫu bị chặn bề rộng; đọc lẻ giữa lần đo không lẫn vùng vào dãy mẫu; giữ mức đồ họa suốt lần đo', async () => {
    const hold = vi.fn();
    const release = vi.fn();
    hold.mockReturnValue(release);
    const m = new DvFxMeter({ ...deps, holdQuality: hold });
    frame(src, 0, 0);
    src.px.fill(255, 0, 10);
    cell = rect(0, 2, 20, 8);
    let t = 0;
    const end = m.begin(() => t);
    expect(hold).toHaveBeenCalledTimes(1);
    const q = m.read({ scale: 1, region: 'full' });
    for (let i = 0; i < 3; i++) {
      t = i / 60;
      m.post(i * 16);
    }
    expect((await q)!.l250).toBeCloseTo(5, 6); // cả khung: 10 / 200
    const r = end();
    expect(release).toHaveBeenCalledTimes(1);
    expect(r.samples).toHaveLength(3);
    expect(r.region).toBe('cell');
    expect(r.samples.every((x) => x.l250 === 0)).toBe(true); // ô sân: hàng trắng nằm ngoài
  });

  it('khung đen tuyền hai lần liền (canvas không đọc được) → sang đường bất đồng bộ createImageBitmap', async () => {
    const m = new DvFxMeter(deps);
    src.px.fill(0);
    const bmp = vi.fn(async () => ({ width: 10, height: 5, ctx: undefined, close: () => undefined }));
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = bmp;
    try {
      const a = m.read({ scale: 0.5, region: 'full' });
      m.post(0);
      expect(await a).toBeNull();
      expect(m.path).toBe('sync');
      const b = m.read({ scale: 0.5, region: 'full' });
      m.post(16);
      await b;
      expect(m.path).toBe('bitmap');
      expect(bmp).toHaveBeenCalledTimes(1);
    } finally {
      delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
    }
  });
});

describe('attachMeterProbe', () => {
  function clock(): { c: FrameClock; tick(dt: number): void } {
    let now = 0;
    let cb: ((t: number) => void) | null = null;
    return {
      c: { request: (f) => ((cb = f), 1), cancel: () => (cb = null), now: () => now },
      tick: (dt) => {
        now += dt;
        const f = cb;
        cb = null;
        f?.(now);
      },
    };
  }

  beforeEach(() => fakeDoc());
  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('chỉ bật đọc khi bộ đo chạy VÀ đang ở mô-đun Chiêu; kênh chói là kênh thưa (NaN khi không đo)', () => {
    const src = { width: 4, height: 2, px: new Uint8ClampedArray(8).fill(255), getBoundingClientRect: () => rect(0, 0, 4, 2) };
    const m = new DvFxMeter({ canvas: src as unknown as HTMLCanvasElement, cell: () => null, draws: () => 0, tris: () => 0 });
    const k = clock();
    const p = new Probe(k.c, 16);
    let skill = false;
    const off = attachMeterProbe(p, m, () => skill, () => 7);
    expect(p.channels().map((c) => c.name)).toEqual(['fx.l235', 'fx.l250', 'fx.kfBusy', 'fx.kfJobs', 'fx.kfDrop', 'tris']);
    p.start();
    expect(m.armed).toBe(false);
    k.tick(16);
    k.tick(16);
    p.stop();
    expect(Array.from(p.b!.data['fx.l250']!).every(Number.isNaN)).toBe(true);
    expect(Array.from(p.b!.data['tris']!)).toEqual([7]);
    skill = true;
    p.start();
    expect(m.armed).toBe(true);
    m.post(0);
    k.tick(16);
    k.tick(16);
    p.stop();
    expect(m.armed).toBe(false);
    expect(Array.from(p.b!.data['fx.l250']!)).toEqual([100]);
    off();
    expect(p.channels()).toHaveLength(0);
  });

  it('đổi mô-đun giữa một lần chạy: bật/tắt đọc ngay (không chờ sự kiện của bộ đo)', () => {
    const src = { width: 4, height: 2, px: new Uint8ClampedArray(8), getBoundingClientRect: () => rect(0, 0, 4, 2) };
    const m = new DvFxMeter({ canvas: src as unknown as HTMLCanvasElement, cell: () => null, draws: () => 0, tris: () => 0 });
    const p = new Probe(clock().c, 16);
    let skill = false;
    let fire: (() => void) | null = null;
    const off = attachMeterProbe(p, m, () => skill, () => 0, (f) => ((fire = f), () => (fire = null)));
    p.start();
    expect(m.armed).toBe(false);
    skill = true;
    fire!();
    expect(m.armed).toBe(true);
    skill = false;
    fire!();
    expect(m.armed).toBe(false);
    p.stop();
    off();
    expect(fire).toBeNull();
  });
});
