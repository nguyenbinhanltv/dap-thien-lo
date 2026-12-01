import { describe, expect, it } from 'vitest';
import { FREE_LIMITS, FreeCam } from './freeCam';
import { cameraPosition, type DirectorPose } from '../idle/director';

const base: DirectorPose = { tx: 0, ty: 1.2, tz: 0, dist: 20, yaw: Math.PI, pitch: 0.4, fov: 40 };

describe('FreeCam', () => {
  it('khởi tạo bằng bản sao tư thế, không đổi bản gốc', () => {
    const c = new FreeCam(base);
    c.orbit(50, 50);
    expect(base.yaw).toBe(Math.PI);
  });
  it('xoay: pitch bị kẹp, yaw đổi theo chiều kéo', () => {
    const c = new FreeCam(base);
    c.orbit(0, 1e6);
    expect(c.pose.pitch).toBe(FREE_LIMITS.pitchMax);
    c.orbit(0, -1e6);
    expect(c.pose.pitch).toBe(FREE_LIMITS.pitchMin);
    const y0 = c.pose.yaw;
    c.orbit(100, 0);
    expect(c.pose.yaw).toBeLessThan(y0);
  });
  it('zoom: kẹp khoảng cách, lăn xuống = lùi xa', () => {
    const c = new FreeCam(base);
    c.zoom(100);
    expect(c.pose.dist).toBeGreaterThan(20);
    c.zoom(-1e6);
    expect(c.pose.dist).toBe(FREE_LIMITS.distMin);
    c.zoom(1e6);
    expect(c.pose.dist).toBe(FREE_LIMITS.distMax);
  });
  it('pan: kéo sang phải với yaw π làm điểm nhìn đi sang −x (cảnh trượt phải); kéo lên trượt cảnh lên', () => {
    const c = new FreeCam(base);
    c.pan(100, 0);
    expect(c.pose.tx).toBeLessThan(0);
    expect(Math.abs(c.pose.tz)).toBeLessThan(1e-6);
    const d = new FreeCam(base);
    d.pan(0, -100);
    // yaw π nhìn về −z, camera ở +z: kéo chuột lên → cảnh trượt lên = điểm nhìn tiến về phía camera (+z)
    expect(d.pose.tz).toBeGreaterThan(0);
  });
  it('camera luôn nhìn về điểm nhìn ở đúng khoảng cách', () => {
    const c = new FreeCam(base);
    c.orbit(37, -20);
    const cp = cameraPosition(c.pose);
    const d = Math.hypot(cp.x - c.pose.tx, cp.y - c.pose.ty, cp.z - c.pose.tz);
    expect(d).toBeCloseTo(c.pose.dist, 6);
  });
});
