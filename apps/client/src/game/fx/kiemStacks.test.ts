// #C76: Kiếm Ấn / Kiếm Ý giờ thật sự tới kịch bản Kiếm tu (trước đó timeline `__kiem` tra theo khóa `~mon<N>` nên luôn 0). Phần thêm theo tầng phải hiện,
// có trần, chiêu của người khác ít hơn, và pool vẫn trả sạch ở mức tối đa.
import { describe, expect, it } from 'vitest';
import { castKiem, type KiemCtx, type KiemKey } from './kiemSkills';
import { KF, KiemFx } from '../../render/vfx/kiemFx';

const base = { actor: { x: 0, y: 0, z: 0 }, tx: 0, ty: 0, tz: 9 };

/** Đỉnh của từng chỉ số pool trong suốt một lượt phát; kết thúc kiểm pool sạch. */
function peaks(key: KiemKey, c: Partial<KiemCtx>): { swords: number; rings: number; sparks: number } {
  const fx = new KiemFx();
  castKiem(fx, key, { ...base, ...c });
  const p = { swords: 0, rings: 0, sparks: 0 };
  for (let t = 0; t < 12; t += 1 / 60) {
    fx.update(1 / 60);
    const st = fx.stats();
    p.swords = Math.max(p.swords, st.swords);
    p.rings = Math.max(p.rings, st.rings);
    p.sparks = Math.max(p.sparks, st.sparks);
    expect(st.swords).toBeLessThanOrEqual(KF.swords + KF.deco);
    expect(st.planes).toBeLessThanOrEqual(KF.planes);
  }
  expect(fx.stats()).toMatchObject({ swords: 0, rings: 0, sparks: 0, planes: 0, draws: 0 });
  return p;
}

describe('Kiếm tu: hình theo Kiếm Ấn / Kiếm Ý', () => {
  it('Phi Kiếm Truy Hồn: mỗi tầng Kiếm Ấn một phi kiếm thêm (trần 3; người khác trần 1)', () => {
    const s0 = peaks('phi_kiem_truy_hon', { marks: 0, mine: true }).swords;
    expect(peaks('phi_kiem_truy_hon', { marks: 3, mine: true }).swords).toBe(s0 + 3);
    expect(peaks('phi_kiem_truy_hon', { marks: 9, mine: true }).swords).toBe(s0 + 3);
    expect(peaks('phi_kiem_truy_hon', { marks: 3, mine: false }).swords).toBe(s0 + 1);
    expect(peaks('phi_kiem_truy_hon', {}).swords).toBe(s0);
  });
  it('Lôi Đình Nhất Kiếm: Kiếm Ý thêm thiên lôi + vòng chấn (trần 5; người khác trần 2)', () => {
    const r0 = peaks('loi_dinh_nhat_kiem', { kiemY: 0, mine: true }).rings;
    const r5 = peaks('loi_dinh_nhat_kiem', { kiemY: 5, mine: true }).rings;
    const r2 = peaks('loi_dinh_nhat_kiem', { kiemY: 5, mine: false }).rings;
    expect(r5).toBeGreaterThan(r2);
    expect(r2).toBeGreaterThan(r0);
    expect(peaks('loi_dinh_nhat_kiem', { kiemY: 50, mine: true }).rings).toBe(r5);
  });
});
