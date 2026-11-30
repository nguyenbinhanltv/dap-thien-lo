import { describe, expect, it } from 'vitest';
import { locoMix } from '../character/mannequinAnim';
import { Director, DIRECTOR_DEFAULT } from './director';
import { frameFor, frameForInset, FRAME_FULL, PAGE_COLUMN_PX } from './stageFrame';
import { WALK_SPEED } from './replay';

describe('stageFrame', () => {
  it('không có trang → khung toàn cảnh; desktop → hai bên; ≤ 700 px → đẩy lên', () => {
    expect(frameFor(1920, 1080, 0)).toEqual(FRAME_FULL);
    const d = frameFor(1920, 1080);
    expect(d.up).toBe(0);
    expect(d.half).toBeCloseTo((1920 + PAGE_COLUMN_PX) / 3840, 5);
    expect(d.cx).toBeCloseTo(0, 5);
    expect(frameFor(600, 900).half).toBe(0);
    expect(frameFor(600, 900).up).toBeGreaterThan(0);
  });
});

describe('frameForInset', () => {
  it('hai dải đủ rộng → lấp cả hai; một dải đủ rộng → thu vào dải đó; cả hai hẹp → không dời', () => {
    const both = frameForInset(1920, 1080, { left: 680, right: 1240 });
    expect(both.half).toBeGreaterThan(0.5);
    expect(both.cx).toBeCloseTo(0, 5);
    const one = frameForInset(1100, 800, { left: 200, right: 760 });
    expect(one.cx).toBeGreaterThan(0.4); // chỉ dải phải (340 px) đủ rộng
    expect(one.half).toBeGreaterThan(0);
    expect(frameForInset(900, 800, { left: 170, right: 730 })).toEqual(FRAME_FULL);
    expect(frameForInset(1920, 1080, null)).toEqual(FRAME_FULL);
  });
});

describe('Director.setFrame', () => {
  const subs = [
    { x: -8, z: 0, w: 1.2 },
    { x: 8, z: 0, w: 1 },
  ];
  const settle = (d: Director): void => {
    for (let i = 0; i < 400; i++) d.update(0.05, subs);
  };
  it('hai bên: phe ta và địch rơi vào |NDC| ≈ sides (dải trái/phải của trang)', () => {
    const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
    const aspect = 16 / 9;
    const f = frameFor(1920, 1080);
    d.setFrame(f, aspect);
    settle(d);
    const tanH = Math.tan((DIRECTOR_DEFAULT.fov * Math.PI) / 360);
    const ndc = 8 / (d.pose.dist * tanH * aspect);
    expect(ndc).toBeGreaterThan(f.half * 0.8);
    expect(ndc).toBeLessThan(f.half * 1.25);
    expect(Math.abs(d.pose.tx)).toBeLessThan(0.1);
  });
  it('đóng trang → trả về khung cũ', () => {
    const a = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
    const b = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
    b.setFrame(frameFor(1920, 1080), 16 / 9);
    settle(b);
    b.setFrame(FRAME_FULL, 16 / 9);
    settle(a);
    settle(b);
    expect(b.pose.dist).toBeCloseTo(a.pose.dist, 1);
  });
  it('≤ 700 px: tâm nhìn lùi về phía camera để trận lên phần trên', () => {
    const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
    d.setFrame(frameFor(600, 900), 600 / 900);
    settle(d);
    expect(d.pose.tz).toBeGreaterThan(0);
  });
});

describe('đi bộ về', () => {
  it('WALK_SPEED còn trọn clip đi bộ (không phải clip chạy phát chậm)', () => {
    const m = locoMix(WALK_SPEED);
    expect(m.walk).toBe(1);
    expect(m.jog).toBe(0);
  });
});
