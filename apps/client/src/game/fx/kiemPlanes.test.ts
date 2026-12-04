// #C79: pool tấm `KF.planes` của VFX Kiếm tu. Trước đây `plane()` lặng lẽ bỏ khi đầy (32 ô): Lôi Đình Nhất Kiếm bỏ 12 tấm ở Kiếm Ý 0 và 20 ở
// Kiếm Ý 5 (thiên lôi thêm của #C76 tranh ô với tia dư chấn), Kiếm Ảnh Bộ bỏ 3. Đếm đỉnh ô bận ở tầng tối đa, đòi 0 lần bỏ và còn khoảng trống.
import { describe, expect, it } from 'vitest';
import { castKiem, KIEM_KEYS, type KiemKey } from './kiemSkills';
import { KF, KiemFx } from '../../render/vfx/kiemFx';

const base = { actor: { x: 0, y: 0, z: 0 }, tx: 0, ty: 0, tz: 9 };
const MAX = { marks: 9, kiemY: 5, mine: true };
/** Khoảng trống tối thiểu (ô) ở đỉnh của chiêu nặng nhất đứng một mình. */
const HEADROOM = 32;

/** Phát `key` (và `then` sau `gap` giây nếu có), chạy 8 s, trả đỉnh ô bận + số lần bỏ; cuối cùng pool phải trả sạch. */
function peak(key: KiemKey, stacks: boolean, then?: { key: KiemKey; gap: number }): { planes: number; drops: number } {
  const fx = new KiemFx();
  const c = { ...base, ...(stacks ? MAX : {}) };
  castKiem(fx, key, c);
  let planes = 0;
  let second = !then;
  for (let t = 0; t < 8; t += 1 / 60) {
    if (!second && then && t >= then.gap) {
      castKiem(fx, then.key, c);
      second = true;
    }
    fx.update(1 / 60);
    planes = Math.max(planes, fx.planeBusy());
  }
  expect(fx.planeBusy()).toBe(0);
  expect(fx.jobBusy()).toBe(0);
  return { planes, drops: fx.drops.planes + fx.drops.jobs + fx.drops.later };
}

describe('Kiếm tu: pool tấm KF.planes', () => {
  it('mọi chiêu ở tầng tối đa: 0 lần bỏ tấm, còn khoảng trống', () => {
    for (const key of KIEM_KEYS) {
      const p = peak(key, true);
      expect(p.drops, key).toBe(0);
      expect(p.planes, key).toBeLessThanOrEqual(KF.planes - HEADROOM);
    }
  });
  it('Lôi Đình Nhất Kiếm Kiếm Ý 5: đủ ô cho 5 thiên lôi thêm + tia dư chấn', () => {
    const p0 = peak('loi_dinh_nhat_kiem', false);
    const p5 = peak('loi_dinh_nhat_kiem', true);
    expect(p0.drops).toBe(0);
    expect(p5.drops).toBe(0);
    expect(p5.planes).toBeGreaterThan(p0.planes);
    expect(p5.planes).toBeLessThanOrEqual(KF.planes - HEADROOM);
  });
  it('hai chiêu nặng chồng nhau (Luận Đạo: hai Kiếm tu cùng lúc) vẫn không bỏ tấm', () => {
    for (const [a, b] of [
      ['loi_dinh_nhat_kiem', 'kiem_anh_bo'],
      ['loi_dinh_nhat_kiem', 'ngu_kiem_tran'],
      ['kiem_anh_bo', 'loi_dinh_nhat_kiem'],
      ['thien_kiem_vu', 'loi_dinh_nhat_kiem'],
    ] as const)
      for (const gap of [0.1, 0.2, 0.3, 0.4]) {
        const p = peak(a, true, { key: b, gap });
        expect(p.drops, `${a}→${b} +${gap}s`).toBe(0);
        expect(p.planes, `${a}→${b} +${gap}s`).toBeLessThanOrEqual(KF.planes - 8);
      }
  });
  it('chiêu người khác (mine: false) không nhiều tấm hơn; clear() giữa lúc trúng trả sạch pool, không còn tấm sau đó', () => {
    const fx = new KiemFx();
    castKiem(fx, 'loi_dinh_nhat_kiem', { ...base, kiemY: 5, mine: false });
    let other = 0;
    for (let t = 0; t < 8; t += 1 / 60) {
      fx.update(1 / 60);
      other = Math.max(other, fx.planeBusy());
    }
    // phần thêm của người khác có trần 2 (#C76): đỉnh không vượt bản của mình (đỉnh rơi lúc trúng 0,30 s, trước khi thiên lôi thêm chồng lên)
    expect(other).toBeLessThanOrEqual(peak('loi_dinh_nhat_kiem', true).planes);
    castKiem(fx, 'loi_dinh_nhat_kiem', { ...base, ...MAX });
    for (let t = 0; t < 0.32; t += 1 / 60) fx.update(1 / 60);
    expect(fx.planeBusy()).toBeGreaterThan(0);
    fx.clear();
    expect(fx.planeBusy()).toBe(0);
    expect(fx.jobBusy()).toBe(0);
    for (let t = 0; t < 2; t += 1 / 60) {
      fx.update(1 / 60);
      expect(fx.planeBusy()).toBe(0);
    }
    expect(fx.drops).toEqual({ planes: 0, jobs: 0, later: 0 });
  });
});
