import { describe, expect, it } from 'vitest';
import { C80_REF, C80_TOL, FX_DRAW_BUDGET, GLARE_LIMIT, c80Check, curve, emptyCount, fxFlags, lumaCount, pct, peakOf, sampleStats, type FxSample } from './fxMeterData';
import { DV_BUDGET } from './meters';

/** Dãy RGBA từ danh sách màu xám (r = g = b = v) và màu đủ (r, g, b). */
function rgba(px: readonly (number | readonly [number, number, number])[]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px.length * 4);
  px.forEach((p, i) => {
    const [r, g, b] = typeof p === 'number' ? [p, p, p] : p;
    out.set([r, g, b, 255], i * 4);
  });
  return out;
}

const S = (t: number, l235: number, l250: number, o: Partial<FxSample> = {}): FxSample => ({ t, l235, l250, mean: 190, draw: 60, tris: 1e5, busy: 0, jobs: 0, drops: 0, ...o });

describe('lumaCount (luma Rec.709 trên sRGB 8 bit, như harness #C80)', () => {
  it('đếm đúng ngưỡng 235 / 250 trên dữ liệu biết trước', () => {
    // 10 điểm: 4 tối, 2 ở 240 (nóng), 1 ở 235 đúng ngưỡng (nóng), 1 ở 250 đúng ngưỡng (trắng), 2 trắng tinh
    const c = lumaCount(rgba([0, 30, 100, 234, 240, 240, 235, 250, 255, 255]));
    expect(c).toMatchObject({ n: 10, hot: 6, white: 3 });
    expect(c.sum).toBeCloseTo(0 + 30 + 100 + 234 + 240 + 240 + 235 + 250 + 255 + 255, 6);
  });

  it('hệ số kênh: xanh lá nặng nhất, xanh dương nhẹ nhất (vàng chói ≥ 235 thì không phải lam)', () => {
    // (255, 255, 0): 0,2126·255 + 0,7152·255 = 236,6 → nóng, chưa trắng; (0, 0, 255) = 18,4
    const c = lumaCount(rgba([[255, 255, 0], [0, 0, 255], [255, 255, 200]]));
    expect(c.hot).toBe(2);
    expect(c.white).toBe(1); // (255, 255, 200): 251,0
  });

  it('ghi vào object có sẵn (không cấp phát), bước lấy mẫu, dãy rỗng', () => {
    const out = emptyCount();
    const r = lumaCount(rgba([255, 0, 255, 0]), out, 2);
    expect(r).toBe(out);
    expect(out).toMatchObject({ n: 2, hot: 2, white: 2 });
    expect(lumaCount(new Uint8ClampedArray(0))).toMatchObject({ n: 0, hot: 0, white: 0, sum: 0 });
    expect(pct(3, 0)).toBe(0);
    expect(pct(1, 8)).toBe(12.5);
  });
});

describe('peakOf / fxFlags / curve', () => {
  it('đỉnh: lấy max từng trường, mốc = mẫu chói nhất (≥ 250, hòa thì ≥ 235)', () => {
    const p = peakOf([S(0.1, 1, 0), S(0.36, 5.5, 0.44, { draw: 80, busy: 49 }), S(0.4, 6, 0.44), S(0.7, 2, 0.3, { tris: 2e5, drops: 2 })], 50, 9e4);
    expect(p).toMatchObject({ l235: 6, l250: 0.44, at: 0.4, draw: 80, tris: 2e5, busy: 49, drops: 2, draw0: 50, tris0: 9e4, b235: 1, b250: 0 });
    // nền = mẫu đầu, không phải thấp nhất (FX làm tối khung không kéo nền xuống)
    expect(peakOf([S(0, 60, 0.1), S(0.2, 10, 0)])).toMatchObject({ b235: 60, b250: 0.1, l235: 60 });
    expect(peakOf([], 3, 4)).toMatchObject({ l235: 0, l250: 0, at: 0, draw0: 3, tris0: 4, b235: 0, b250: 0 });
  });

  it('cờ theo ngưỡng (chói > 0,5 %, nóng > 6 %, bỏ ô, draw > 300, không đọc)', () => {
    expect(FX_DRAW_BUDGET).toBe(DV_BUDGET.drawCalls);
    const base = { ...peakOf([S(0.3, 1, 0.1)]), b235: 0, b250: 0 };
    expect(fxFlags(base, 1)).toEqual([]);
    expect(fxFlags({ ...base, l250: GLARE_LIMIT.white + 0.01 }, 1)).toEqual(['glare']);
    expect(fxFlags({ ...base, l250: GLARE_LIMIT.white }, 1)).toEqual([]);
    expect(fxFlags({ ...base, l235: 6.5, drops: 1, draw: 301 }, 1)).toEqual(['hot', 'drop', 'draw']);
    expect(fxFlags(base, 0)).toEqual(['noread']);
    // nền sáng sẵn (sân giấy, khung tự canh): cờ xét phần FX thêm = đỉnh − nền
    const bright = peakOf([S(0, 80, 0.3), S(0.2, 84, 0.6), S(0.4, 12, 0)]);
    expect(bright).toMatchObject({ b235: 80, b250: 0.3 });
    expect(fxFlags(bright, 3)).toEqual([]);
    expect(fxFlags(peakOf([S(0, 80, 0), S(0.2, 87, 0.9)]), 2)).toEqual(['glare', 'hot']);
  });

  it('đồ thị: ít mẫu giữ nguyên, nhiều mẫu thu về n điểm bằng max theo ô (không mất đỉnh)', () => {
    const xs = Array.from({ length: 300 }, (_, i) => S(i / 100, i === 137 ? 9 : 1, 0));
    const c = curve(xs, 'l235', 30);
    expect(c).toHaveLength(30);
    expect(Math.max(...c.map((p) => p[1]))).toBe(9);
    expect(c.find((p) => p[1] === 9)![0]).toBeCloseTo(1.37, 6);
    expect(curve(xs.slice(0, 5), 'l235')).toHaveLength(5);
    expect(sampleStats([S(0, 1, 0), S(0.1, 3, 0)], 'l235')).toMatchObject({ n: 2, mean: 2, max: 3 });
  });
});

describe('kiểm khớp #C80', () => {
  it('số tham chiếu đúng POLISH_LOG #C80 (Ngân Long, Kiếm Ý 5, đỉnh ở 0,36 s)', () => {
    expect(C80_REF.skill).toBe('loi_dinh_nhat_kiem');
    expect(C80_REF.kiemY).toBe(5);
    expect(C80_REF.webgpu.l250).toBeCloseTo(0.44, 2);
    expect(C80_REF.webgl2.l250).toBeCloseTo(0.41, 2);
  });

  it('trong sai số thì khớp, ngoài thì lệch (từng ngưỡng)', () => {
    expect(c80Check('webgpu', { l250: 0.46, l235: 5.3 }).ok).toBe(true);
    expect(c80Check('webgpu', { l250: C80_REF.webgpu.l250 + C80_TOL.l250 + 0.01, l235: 5.54 }).ok).toBe(false);
    expect(c80Check('webgl2', { l250: 0.41, l235: C80_REF.webgl2.l235 - C80_TOL.l235 - 0.01 }).ok).toBe(false);
    const r = c80Check('webgl2', { l250: 0.5, l235: 5.7 });
    expect(r.d250).toBeCloseTo(0.088, 6);
  });
});
