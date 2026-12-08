import { describe, expect, it } from 'vitest';
import { cameraPosition, Director, poseFromCamera } from './director';
import { CUTIN_3D, CUTIN_ART } from './cutin';

const SUBJ = [
  { x: 0, z: 0, w: 1.2 },
  { x: 8, z: 0, w: 1 },
];
const settle = (d: Director, sec = 2) => {
  for (let i = 0; i < sec * 60; i++) d.update(1 / 60, SUBJ);
};

describe('cut-in camera 3D', () => {
  it('poseFromCamera là nghịch đảo của cameraPosition', () => {
    const d = new Director();
    settle(d);
    const cam = cameraPosition(d.pose);
    const back = poseFromCamera(cam, { x: d.pose.tx, y: d.pose.ty, z: d.pose.tz }, d.pose);
    expect(back.yaw).toBeCloseTo(d.pose.yaw, 5);
    expect(back.pitch).toBeCloseTo(d.pose.pitch, 5);
    expect(back.dist).toBeCloseTo(d.pose.dist, 5);
  });

  it('bay tới điểm giữa rồi trả lại đúng khung đạo diễn, không giật', () => {
    const d = new Director();
    settle(d);
    const rest = { ...d.pose };
    const mid = { x: -3, y: 2.2, z: 8 };
    const midTgt = { x: 8, y: 6, z: 0 };
    expect(d.cutin3d(mid, midTgt, 1.2)).toBe(true);
    expect(d.cutting).toBe(true);
    let maxStep = 0;
    let last = cameraPosition(d.pose);
    let reachedMid = Infinity;
    for (let i = 0; i < 90; i++) {
      d.update(1 / 60, SUBJ);
      const c = cameraPosition(d.pose);
      maxStep = Math.max(maxStep, Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z));
      last = c;
      reachedMid = Math.min(reachedMid, Math.hypot(c.x - mid.x, c.y - mid.y, c.z - mid.z));
    }
    expect(reachedMid).toBeLessThan(1.0);
    expect(maxStep).toBeLessThan(2.5); // mỗi khung 1/60 s không nhảy quá 2,5 m
    expect(d.cutting).toBe(false);
    settle(d, 1);
    expect(d.pose.tx).toBeCloseTo(rest.tx, 1);
    expect(d.pose.dist).toBeCloseTo(rest.dist, 1);
    expect(d.pose.yaw).toBeCloseTo(rest.yaw, 3);
  });

  it('đang cut-in thì từ chối cut-in mới và cận cảnh ult; Ải Chủ vẫn được ưu tiên', () => {
    const d = new Director();
    settle(d);
    d.cutin3d({ x: 0, y: 3, z: 5 }, { x: 5, y: 5, z: 0 }, 1);
    expect(d.cutin3d({ x: 0, y: 3, z: 5 }, { x: 5, y: 5, z: 0 }, 1)).toBe(false);
    expect(d.closeup('ult', { x: 1, z: 1 })).toBe(false);
    expect(d.closeup('bossDeath', { x: 1, z: 1 })).toBe(true);
  });

  it('Kiếm tu (cả model Lâm Thồn, 08/12) dùng cut-in 3D (không tranh 2D), hai chiêu theo demo v4', () => {
    expect(CUTIN_ART.kiem_tu).toBeUndefined();
    expect(CUTIN_ART.tuyet_thuc).toBeUndefined();
    expect(Object.keys(CUTIN_3D).sort()).toEqual(['skl_thien_kiem_hoa_hinh', 'skl_van_kiem_quy_tong']);
    expect(CUTIN_3D.skl_van_kiem_quy_tong).toBeCloseTo(1.2);
    expect(CUTIN_3D.skl_thien_kiem_hoa_hinh).toBeCloseTo(1.1);
  });
});
