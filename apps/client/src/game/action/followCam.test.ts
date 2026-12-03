import { describe, expect, it } from 'vitest';
import { cameraPosition } from '../idle/director';
import { critSpring, FOLLOW, FollowCam, followFov, followGroundSpan, followPose, HORDE_FOLLOW, portraitMul } from './followCam';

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

describe('HORDE_FOLLOW (khung xa của Biển Quái, H3)', () => {
  const still = { x: 0, z: 0, yaw: 0, moving: false };

  it('bộ số mặc định của chơi tay không đổi', () => {
    const p = followPose(still);
    expect(p.dist).toBe(12);
    expect(p.pitch).toBe(0.95);
    expect(p.fov).toBe(40);
    expect(followPose(still, 1, 390 / 844).dist).toBeCloseTo(15, 6);
    expect(followPose(still, 1, 390 / 844).fov).toBe(40);
    expect(followFov(0.3)).toBe(40);
  });

  it('màn ngang: 26 m, nghiêng 1,0 rad, FOV 40; vòng sinh quái 13–17 m nằm trong bề ngang', () => {
    const p = followPose(still, 1, 16 / 9, 1, HORDE_FOLLOW);
    expect(p.dist).toBe(26);
    expect(p.pitch).toBe(1);
    expect(p.fov).toBe(40);
    const g = followGroundSpan(16 / 9, 1, HORDE_FOLLOW);
    expect(g.halfW).toBeGreaterThan(16.5);
    expect(g.north).toBeGreaterThan(15);
    expect(g.south).toBeGreaterThan(8);
  });

  it('màn dọc 390×844: lùi và mở FOV để bề ngang ≥ 16 m, không hẹp như FOV cố định', () => {
    const a = 390 / 844;
    const p = followPose(still, 1, a, 1, HORDE_FOLLOW);
    expect(p.dist).toBeCloseTo(26 * 1.38, 6);
    expect(p.fov).toBe(54);
    const g = followGroundSpan(a, 1, HORDE_FOLLOW);
    expect(g.halfW).toBeGreaterThan(8);
    expect(g.north).toBeGreaterThan(20);
    expect(g.south).toBeGreaterThan(15);
    // tâm nhìn dời về phía camera (nam, +z): người chơi nằm cao hơn giữa khung, tránh cụm nút cảm ứng
    expect(p.tz).toBeCloseTo(4.5, 6);
    expect(p.tx).toBeCloseTo(0, 6);
    expect(followPose(still, 1, 16 / 9, 1, HORDE_FOLLOW).tz).toBeCloseTo(0, 6);
    expect(followPose(still, 1, a).tz).toBeCloseTo(0, 6);
    // cùng khoảng cách mà giữ FOV 40 thì hẹp hơn hẳn
    expect(followGroundSpan(a, 1, { ...HORDE_FOLLOW, fovPortrait: 40 }).halfW).toBeLessThan(g.halfW * 0.75);
    // FOV đổi liên tục theo tỉ lệ khung (xoay máy không nhảy)
    expect(followFov(1, HORDE_FOLLOW)).toBe(40);
    expect(followFov(0.75, HORDE_FOLLOW)).toBeCloseTo(47, 6);
  });

  it('zoom kẹp theo bộ số: 18–32 m', () => {
    expect(followPose(still, 0.3, 16 / 9, 1, HORDE_FOLLOW).dist).toBeCloseTo(18, 6);
    expect(followPose(still, 1.3, 16 / 9, 1, HORDE_FOLLOW).dist).toBeCloseTo(32, 6);
  });

  it('setProfile: lò xo đưa khoảng cách, góc nghiêng và FOV về bộ số mới, zoom kẹp lại', () => {
    const cam = new FollowCam({ x: 0, z: 0 });
    cam.aspect = 390 / 844;
    cam.setZoom(0.6, true);
    cam.snap(still);
    cam.setProfile(HORDE_FOLLOW);
    expect(cam.profile).toBe(HORDE_FOLLOW);
    expect(cam.zoom).toBeCloseTo(18 / 26, 6);
    let p = cam.pose;
    for (let i = 0; i < 240; i++) p = cam.update(1 / 60, still);
    expect(p.dist).toBeCloseTo(18 * 1.38, 1);
    expect(p.pitch).toBeCloseTo(1, 2);
    expect(p.fov).toBeCloseTo(54, 1);
    cam.setProfile(FOLLOW);
    for (let i = 0; i < 240; i++) p = cam.update(1 / 60, still);
    expect(p.pitch).toBeCloseTo(0.95, 2);
    expect(p.fov).toBeCloseTo(40, 1);
  });
});
