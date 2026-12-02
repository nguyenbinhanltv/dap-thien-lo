import { describe, expect, it } from 'vitest';
import { cameraPosition } from '../idle/director';
import { critSpring, FOLLOW, FollowCam, followPose, portraitMul } from './followCam';

describe('followCam: lò xo giảm chấn tới hạn', () => {
  it('tiến về đích, không vượt đích (không dao động), ổn định với bước lớn', () => {
    for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.25]) {
      let x = 0;
      let v = 0;
      let max = 0;
      for (let i = 0; i < Math.ceil(4 / dt); i++) {
        [x, v] = critSpring(x, v, 10, FOLLOW.omega, dt);
        max = Math.max(max, x);
        expect(Number.isFinite(x)).toBe(true);
      }
      expect(max).toBeLessThanOrEqual(10 + 1e-6);
      expect(x).toBeCloseTo(10, 2);
    }
  });

  it('dt = 0 không đổi gì', () => {
    expect(critSpring(3, 1, 10, 7, 0)).toEqual([3, 1]);
  });
});

describe('followCam: tư thế bám theo', () => {
  it('hướng cố định về bắc, nghiêng 0,95, cách 12 m × zoom; camera đứng phía nam (+z) của mục tiêu', () => {
    const p = followPose({ x: 5, z: -3, yaw: 0, moving: false });
    expect(p.yaw).toBe(Math.PI);
    expect(p.pitch).toBe(0.95);
    expect(p.dist).toBe(12);
    expect(p.tx).toBe(5);
    expect(p.tz).toBe(-3);
    const c = cameraPosition(p);
    expect(c.z).toBeGreaterThan(p.tz);
    expect(c.x).toBeCloseTo(5, 6);
    expect(followPose({ x: 0, z: 0, yaw: 0, moving: false }, 1.2).dist).toBeCloseTo(14.4, 6);
    // zoom gần bị kẹp (bầy quái không ra khỏi khung)
    expect(followPose({ x: 0, z: 0, yaw: 0, moving: false }, 0.3).dist).toBeCloseTo(12 * FOLLOW.zoomMin, 6);
  });

  it('nhìn trước 1,5 m theo hướng chạy khi đang chạy', () => {
    const p = followPose({ x: 0, z: 0, yaw: Math.PI / 2, moving: true });
    expect(p.tx).toBeCloseTo(FOLLOW.lead, 6);
    expect(p.tz).toBeCloseTo(0, 6);
  });

  it('bám kịp mục tiêu đang chạy; nảy đòn thu khoảng cách rồi tắt dần; cận cảnh/cut-in 3D bị từ chối', () => {
    const cam = new FollowCam({ x: 0, z: 0 });
    let x = 0;
    let pose = cam.update(1 / 60, { x, z: 0, yaw: Math.PI / 2, moving: true });
    for (let i = 0; i < 180; i++) {
      x += 6 / 60;
      pose = cam.update(1 / 60, { x, z: 0, yaw: Math.PI / 2, moving: true });
    }
    // trễ của lò xo (≈ 2v/ω) gần bằng phần nhìn trước: tâm khung ở sát nhân vật khi chạy đều
    expect(Math.abs(pose.tx - x)).toBeLessThan(1);
    const still = { x, z: 0, yaw: 0, moving: false };
    for (let i = 0; i < 120; i++) cam.update(1 / 60, still);
    const base = cam.update(1 / 60, still).dist;
    cam.punch(2);
    expect(cam.update(1 / 60, still).dist).toBeLessThan(base);
    for (let i = 0; i < 60; i++) cam.update(1 / 60, still);
    expect(cam.update(1 / 60, still).dist).toBeCloseTo(12, 1);
    expect(cam.closeup()).toBe(false);
    expect(cam.cutin3d()).toBe(false);
  });

  it('zoom đặt ngay (instant) đổi khoảng cách tức thì, kẹp trong [zoomMin, max]', () => {
    const cam = new FollowCam();
    cam.setZoom(1.2, true);
    expect(cam.zoom).toBeCloseTo(1.2, 6);
    cam.setZoom(0.1);
    expect(cam.zoom).toBe(FOLLOW.zoomMin);
  });
});

describe('portraitMul', () => {
  it('màn ngang giữ nguyên, màn dọc lùi theo căn bậc hai, kẹp trần', () => {
    expect(portraitMul(16 / 9)).toBe(1);
    expect(portraitMul(0.8)).toBeCloseTo(Math.sqrt(1.25), 6);
    expect(portraitMul(390 / 844)).toBe(FOLLOW.portraitMax);
    expect(portraitMul(0.2)).toBe(FOLLOW.portraitMax);
  });
});
