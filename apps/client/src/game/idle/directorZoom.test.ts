import { describe, expect, it } from 'vitest';
import { Director, DIRECTOR_DEFAULT, ZOOM, clampZoom, type DirectorPose } from './director';

const OV: DirectorPose = { tx: 0, ty: 1.2, tz: 0, dist: 40, yaw: Math.PI, pitch: 1.3, fov: 36 };
const run = (d: Director, sec: number): DirectorPose => {
  let p = d.pose;
  for (let t = 0; t < sec; t += 1 / 60) p = d.update(1 / 60, [{ x: 0, z: 0, w: 1 }]);
  return p;
};
const overview = (): Director => {
  const d = new Director(DIRECTOR_DEFAULT);
  d.setOverview(OV);
  d.setMode('overview');
  run(d, 1); // hết chuyển mượt đổi chế độ
  return d;
};

describe('clampZoom', () => {
  it('kẹp vào [min, max], giá trị hỏng về 1', () => {
    expect(clampZoom(0.1)).toBe(ZOOM.min);
    expect(clampZoom(9)).toBe(ZOOM.max);
    expect(clampZoom(0.8)).toBe(0.8);
    expect(clampZoom(Number.NaN)).toBe(1);
  });
});

describe('Director zoom', () => {
  it('Toàn cảnh zoom 1: đứng yên tuyệt đối, đúng tư thế cố định', () => {
    const d = overview();
    expect(d.still).toBe(true);
    expect(d.pose.dist).toBeCloseTo(OV.dist, 6);
  });

  it('zoom xa nhân khoảng cách, giữ tâm; trượt mượt chứ không nhảy', () => {
    const d = overview();
    d.setZoom(1.25);
    const first = run(d, 1 / 60).dist;
    expect(first).toBeGreaterThan(OV.dist);
    expect(first).toBeLessThan(OV.dist * 1.25 - 1);
    expect(d.still).toBe(false);
    const p = run(d, 2);
    expect(p.dist).toBeCloseTo(OV.dist * 1.25, 3);
    expect(p.tx).toBeCloseTo(OV.tx, 6);
    expect(p.tz).toBeCloseTo(OV.tz, 6);
  });

  it('zoom gần nhất: tâm nhìn về nhân vật của mình; giữa chừng thì nằm giữa', () => {
    const d = overview();
    d.setFocus({ x: 6, z: -4 });
    d.setZoom(ZOOM.min, true);
    let p = run(d, 0.1);
    expect(p.dist).toBeCloseTo(OV.dist * ZOOM.min, 3);
    expect(p.tx).toBeCloseTo(6, 3);
    expect(p.tz).toBeCloseTo(-4, 3);
    d.setZoom((1 + ZOOM.min) / 2, true);
    p = run(d, 0.1);
    expect(p.tx).toBeCloseTo(3, 3);
    expect(p.tz).toBeCloseTo(-2, 3);
  });

  it('nhân vật đổi chỗ: tâm trượt theo, không giật', () => {
    const d = overview();
    d.setFocus({ x: 0, z: 0 });
    d.setZoom(ZOOM.min, true);
    run(d, 0.5);
    d.setFocus({ x: 10, z: 0 });
    const p = run(d, 1 / 60);
    expect(p.tx).toBeGreaterThan(0);
    expect(p.tx).toBeLessThan(2);
    expect(run(d, 2).tx).toBeCloseTo(10, 2);
  });

  it('chế độ Đạo diễn: zoom nhân khoảng cách hiển thị', () => {
    const a = new Director(DIRECTOR_DEFAULT);
    const b = new Director(DIRECTOR_DEFAULT);
    b.setZoom(0.6, true);
    const pa = run(a, 2);
    const pb = run(b, 2);
    expect(pb.dist).toBeCloseTo(pa.dist * 0.6, 3);
  });

  it('cut-in 3D xong thì trả về đúng mức zoom đang dùng', () => {
    const d = overview();
    d.setZoom(0.7, true);
    const before = run(d, 0.1).dist;
    d.cutin3d({ x: 2, y: 3, z: 4 }, { x: 0, y: 1, z: 0 }, 1.2);
    const after = run(d, 2).dist;
    expect(after).toBeCloseTo(before, 3);
  });
});
