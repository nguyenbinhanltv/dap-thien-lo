import { describe, expect, it } from 'vitest';
import { castKiem } from '../../game/fx/kiemSkills';
import { KiemFx } from './kiemFx';
import { VanKiemFx, VK_SWORDS, VK_T, vanKiemSwordGeometry } from './vanKiemFx';

describe('Vạn Kiếm Quy Tông (port demo 02/12)', () => {
  it('cổ kiếm: đủ 5 phần, mũi +Y', () => {
    const g = vanKiemSwordGeometry();
    const part = g.getAttribute('aPart');
    expect(new Set(Array.from(part.array as Float32Array))).toEqual(new Set([0, 1, 2, 3, 4]));
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(3.18, 2);
  });

  it('cự kiếm chạm đúng VK_T.impact (khớp mốc impact của timeline), hết lượt thì ẩn, 0 draw', () => {
    const vk = new VanKiemFx();
    let hitAt = -1;
    let t = 0;
    vk.play(1, 0, 2, () => (hitAt = t));
    let maxDraws = 0;
    for (; t < VK_T.end + 0.5; t += 1 / 60) {
      vk.update(1 / 60);
      maxDraws = Math.max(maxDraws, vk.draws());
    }
    expect(hitAt).toBeGreaterThanOrEqual(VK_T.impact - 1 / 60);
    expect(hitAt).toBeLessThan(VK_T.impact + 2 / 60);
    expect(maxDraws).toBeLessThanOrEqual(8);
    expect(vk.active).toBe(false);
    expect(vk.draws()).toBe(0);
    expect(VK_SWORDS).toBeLessThanOrEqual(800);
  });

  it('kịch bản chiêu dùng bộ mới; clear() dừng giữa chừng', () => {
    const fx = new KiemFx();
    castKiem(fx, 'van_kiem_quy_tong', { actor: { x: 0, y: 0, z: 0 }, tx: 0, ty: 0, tz: 9 });
    fx.update(0.5);
    expect(fx.vanKiem().active).toBe(true);
    expect(fx.stats().draws).toBeGreaterThan(0);
    fx.clear();
    expect(fx.vanKiem().active).toBe(false);
    expect(fx.stats().draws).toBe(0);
  });
});
