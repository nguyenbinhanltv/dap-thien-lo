import { describe, expect, it } from 'vitest';
import {
  HP_LIMITS, HP_PALETTE, HP_SPECS, checkDims, hexToRgb, isRedOrangeRgb, judgeScan, paletteDistance, rgbToLab, scanPixels, validateHpMeta, deltaE76,
} from './handpaint';
import { isRedOrange } from './vfxcard';

function fill(w: number, h: number, f: (x: number, y: number) => [number, number, number, number]): Uint8Array {
  const a = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(f(x, y), (y * w + x) * 4);
  return a;
}

describe('màu', () => {
  it('Lab: trắng L=100, đen L=0; ΔE cùng màu = 0', () => {
    expect(rgbToLab(255, 255, 255)[0]).toBeCloseTo(100, 0);
    expect(rgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 1);
    const a = rgbToLab(10, 20, 30);
    expect(deltaE76(a, a)).toBe(0);
  });

  it('năm màu palette và màu pha giữa chúng có khoảng cách ≈ 0; đỏ tươi rất xa', () => {
    for (const hex of Object.values(HP_PALETTE)) expect(paletteDistance(...hexToRgb(hex))).toBeLessThan(0.5);
    const [pr, pg, pb] = hexToRgb(HP_PALETTE.paper);
    const [ir, ig, ib] = hexToRgb(HP_PALETTE.ink);
    expect(paletteDistance((pr + ir) >> 1, (pg + ig) >> 1, (pb + ib) >> 1)).toBeLessThan(HP_LIMITS.paletteDeltaE);
    expect(paletteDistance(255, 31, 61)).toBeGreaterThan(40);
    expect(paletteDistance(0, 160, 255)).toBeGreaterThan(30);
  });

  it('isRedOrangeRgb khớp isRedOrange (vfxcard) trên lưới màu', () => {
    for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
      const hex = ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
      expect(isRedOrangeRgb(r, g, b), hex).toBe(isRedOrange(hex));
    }
    expect(isRedOrangeRgb(...hexToRgb('#FF1F3D'))).toBe(true);
    expect(isRedOrangeRgb(...hexToRgb(HP_PALETTE.gold))).toBe(false);
  });
});

describe('meta', () => {
  const ok = { id: 'sbx_ground_giay_v01', kind: 'ground_tile', source: 'codex', promptHash: 'a1b2c3d4e5', license: 'dự án sở hữu', date: '2026-11-29' };
  it('meta hợp lệ không lỗi', () => expect(validateHpMeta(ok)).toEqual([]));
  it('codex thiếu promptHash, id sai, license lạ bị chặn', () => {
    expect(validateHpMeta({ ...ok, promptHash: undefined })).toEqual(expect.arrayContaining([expect.stringContaining('promptHash')]));
    expect(validateHpMeta({ ...ok, id: 'Giay-1' }).length).toBeGreaterThan(0);
    expect(validateHpMeta({ ...ok, license: 'MIT' }).length).toBeGreaterThan(0);
    expect(validateHpMeta({ ...ok, date: '29/11/2026' }).length).toBeGreaterThan(0);
  });
  it('màu thật (hero) chỉ cho id vfx_*', () => {
    expect(validateHpMeta({ ...ok, color: 'hero' }).length).toBe(1);
    expect(validateHpMeta({ ...ok, id: 'vfx_kiem_ult_v01', kind: 'vfx_atlas', color: 'hero' })).toEqual([]);
  });
});

describe('kích thước', () => {
  it('atlas VFX: 4 cột, ≤ 8 hàng, ô 512', () => {
    expect(checkDims('vfx_atlas', 2048, 4096)).toEqual([]);
    expect(checkDims('vfx_atlas', 1024, 2048).some((e) => e.includes('4 cột'))).toBe(true);
    expect(checkDims('vfx_atlas', 2048, 5120).some((e) => e.includes('tối đa 8 hàng'))).toBe(true);
    expect(checkDims('vfx_atlas', 2048, 4100).length).toBeGreaterThan(0);
  });
  it('sàn 1024², phông 4096×768, dải 1024×256', () => {
    expect(checkDims('ground_tile', 1024, 1024)).toEqual([]);
    expect(checkDims('ground_tile', 512, 512).length).toBeGreaterThan(0);
    expect(checkDims('backdrop', 4096, 768)).toEqual([]);
    expect(checkDims('strip', 1024, 256)).toEqual([]);
    expect(checkDims('albedo', 2048, 2048)).toEqual([]);
    expect(checkDims('albedo', 3000, 3000).length).toBeGreaterThan(0);
  });
  it('mọi kind có spec', () => expect(Object.keys(HP_SPECS).length).toBe(10));
});

describe('quét điểm ảnh', () => {
  it('sàn giấy đúng palette, đục: đạt', () => {
    const [r, g, b] = hexToRgb(HP_PALETTE.paper);
    const s = scanPixels(fill(64, 64, () => [r, g, b, 255]), 64, 64, 'ground_tile');
    expect(s.paletteShare).toBe(1);
    expect(judgeScan('ground_tile', {}, s)).toEqual([]);
  });

  it('đỏ cam bị chặn ở môi trường, được phép ở vạch báo', () => {
    const px = fill(64, 64, (x) => (x < 8 ? [255, 31, 61, 255] : [...hexToRgb(HP_PALETTE.paper), 255] as [number, number, number, number]));
    const s = scanPixels(px, 64, 64, 'ground_tile');
    expect(s.redOrangeShare).toBeGreaterThan(0.1);
    expect(judgeScan('ground_tile', { role: 'env' }, s).some((e) => e.includes('đỏ/cam'))).toBe(true);
    expect(judgeScan('ground_tile', { role: 'telegraph' }, s).some((e) => e.includes('đỏ/cam'))).toBe(false);
  });

  it('ảnh xanh lam lệch palette bị chặn', () => {
    const s = scanPixels(fill(32, 32, () => [0, 120, 255, 255]), 32, 32, 'ground_tile');
    expect(judgeScan('ground_tile', {}, s).some((e) => e.includes('bảng màu'))).toBe(true);
  });

  it('thiếu alpha ở loại cần alpha; có alpha ở loại đục', () => {
    const solid = scanPixels(fill(32, 32, () => [128, 128, 128, 255]), 32, 32, 'vfx_decal');
    expect(judgeScan('vfx_decal', {}, solid).some((e) => e.includes('alpha'))).toBe(true);
    const holes = scanPixels(fill(32, 32, (x) => [200, 200, 200, x < 4 ? 0 : 255]), 32, 32, 'ground_tile');
    expect(judgeScan('ground_tile', {}, holes).some((e) => e.includes('đục'))).toBe(true);
  });

  it('sprite VFX phải xám; màu thật chỉ khi color=hero', () => {
    const px = fill(32, 32, (x) => (x < 16 ? [30, 140, 220, 255] : [0, 0, 0, 0]));
    const s = scanPixels(px, 32, 32, 'vfx_decal');
    expect(judgeScan('vfx_decal', {}, s).some((e) => e.includes('xám'))).toBe(true);
    expect(judgeScan('vfx_decal', { color: 'hero' }, s).some((e) => e.includes('xám'))).toBe(false);
    const gray = scanPixels(fill(32, 32, (x) => (x < 16 ? [120, 120, 120, 255] : [0, 0, 0, 0])), 32, 32, 'vfx_decal');
    expect(judgeScan('vfx_decal', {}, gray)).toEqual([]);
  });

  it('lề ô atlas phải trong suốt', () => {
    const size = 512;
    const bad = scanPixels(fill(size, size, () => [128, 128, 128, 255]), size, size, 'vfx_atlas');
    expect(bad.paddingClear).toBe(0);
    expect(judgeScan('vfx_atlas', {}, bad).some((e) => e.includes('lề'))).toBe(true);
    const good = scanPixels(fill(size, size, (x, y) => (x >= 16 && x < size - 16 && y >= 16 && y < size - 16 ? [128, 128, 128, 255] : [0, 0, 0, 0])), size, size, 'vfx_atlas');
    expect(good.paddingClear).toBe(1);
    expect(judgeScan('vfx_atlas', {}, good)).toEqual([]);
  });
});
