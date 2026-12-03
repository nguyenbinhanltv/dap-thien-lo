import { describe, expect, it } from 'vitest';
import { castKiem } from '../../game/fx/kiemSkills';
import { KiemFx, kiemTheme, setKiemSwordStyle } from './kiemFx';
import { JIAN } from './jian';
import { LONG_UYEN_STYLE_KEYS } from '../weapons/longUyen/styles';
import { VanKiemFx, VK_SWORDS, VK_T, getVanKiemStyle, longUyenAuraSwordGeometry, vanKiemJianGeometry, vanKiemSwordGeometry } from './vanKiemFx';

describe('Vạn Kiếm Quy Tông (port demo 02/12)', () => {
  it('cổ kiếm: đủ 5 phần, mũi +Y', () => {
    const g = vanKiemSwordGeometry();
    const part = g.getAttribute('aPart');
    expect(new Set(Array.from(part.array as Float32Array))).toEqual(new Set([0, 1, 2, 3, 4]));
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(3.18, 2);
  });

  it('phi kiếm dùng chung: cùng hình, đặt theo hệ +Z của jian (mũi 1,42; tua lụa dưới đốc)', () => {
    const g = vanKiemJianGeometry();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.z).toBeCloseTo(JIAN.tipZ, 3);
    expect(b.min.z).toBeLessThan(JIAN.pommelZ);
    expect(Math.abs(b.max.y)).toBeLessThan(0.3);
    expect(g.getAttribute('aPart').count).toBe(vanKiemSwordGeometry().getAttribute('aPart').count);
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

  it('đồng bộ đủ 4 phong cách Long Uyên (thuymac, donghua, khackim, uminh) cho cả KiemFx và VanKiemFx', () => {
    for (const k of LONG_UYEN_STYLE_KEYS) {
      setKiemSwordStyle(k);
      expect(getVanKiemStyle()).toBe(k);
      expect(kiemTheme().isInk).toBe(k === 'thuymac');
    }
    setKiemSwordStyle('thuymac');
  });

  it('longUyenAuraSwordGeometry: chuẩn hóa dọc +Z, UV v trong [0, 1], tương thích FxBatch (không aPart, có index)', () => {
    const g = longUyenAuraSwordGeometry();
    expect(longUyenAuraSwordGeometry()).toBe(g);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    expect(pos.count).toBeGreaterThan(200);
    expect([...pos.array].every(Number.isFinite)).toBe(true);
    expect(g.getAttribute('aPart')).toBeUndefined();
    expect(g.index?.count).toBe(pos.count);
    let maxZ = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      maxZ = Math.max(maxZ, pos.getZ(i));
      expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getY(i)).toBeLessThanOrEqual(1);
    }
    expect(maxZ).toBeGreaterThan(0.8);
    expect(maxZ).toBeLessThan(1.2);
  });
});
