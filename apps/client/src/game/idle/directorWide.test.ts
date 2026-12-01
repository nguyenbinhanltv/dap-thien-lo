import { describe, expect, it } from 'vitest';
import { Director, DIRECTOR_DEFAULT, WIDE, type Subject } from './director';
import { frameFor } from './stageFrame';

const subjects: Subject[] = [
  { x: 0, z: 0, w: 2 },
  { x: 3, z: -4, w: 1 },
  { x: -3, z: -4, w: 1 },
];

/** Chạy đạo diễn tới khi ổn định với tỉ lệ khung `aspect` (và khung trang nếu có). */
function settle(aspect: number, page = false) {
  const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
  d.setFrame(page ? frameFor(1280, 720) : { half: 0, cx: 0, up: 0 }, aspect);
  let p = d.pose;
  for (let i = 0; i < 400; i++) p = d.update(1 / 60, subjects);
  return { ...p };
}

describe('khung ngang của sân khấu idle', () => {
  it('khung ngang toàn cảnh: camera vào gần hơn đúng hệ số, tâm nhìn dời về phía xa (trận hiện thấp xuống)', () => {
    const tall = settle(1); // vuông: không ngang, cũng không dọc (khung dọc có phép lùi riêng, xem test dưới)
    const wide = settle(16 / 9);
    expect(wide.dist / tall.dist).toBeCloseTo(WIDE.close, 2);
    // camera nhìn về −z: tâm nhìn dời về −z thì đối tượng tụt xuống trong khung
    expect(wide.tz).toBeLessThan(tall.tz - 0.3);
    expect(wide.tx).toBeCloseTo(tall.tx, 3);
  });

  it('khung dọc (điện thoại, top-down): lùi camera để trận lọt bề ngang, không quá 1,6 × maxDist', () => {
    const tall = settle(390 / 844);
    const sq = settle(1);
    expect(tall.dist).toBeGreaterThan(sq.dist);
    expect(tall.dist).toBeLessThanOrEqual(DIRECTOR_DEFAULT.maxDist * 1.6 + 1e-6);
    // nửa bề ngang thấy được tại tâm nhìn phủ được nửa bề rộng nhóm (6 m) trừ lề
    expect(Math.tan((tall.fov * Math.PI) / 360) * tall.dist * (390 / 844)).toBeGreaterThan(3 + 1.8 - 0.1);
    expect(DIRECTOR_DEFAULT.pitch).toBeGreaterThan(1.2); // top-down: nhìn gần thẳng xuống
  });

  it('có trang UI phủ (cột giữa): không áp khung ngang, để phép dãn khung hai bên quyết định', () => {
    const page = settle(16 / 9, true);
    const tall = settle(390 / 844);
    // không có độ hạ thấp của khung ngang: tâm nhìn theo trục sâu giữ như khung dọc
    expect(page.tz).toBeCloseTo(tall.tz, 2);
  });

  it('góc nhìn không đổi theo tỉ lệ khung', () => {
    for (const a of [0.46, 1, 16 / 9, 21 / 9]) {
      const p = settle(a);
      expect(p.yaw).toBe(DIRECTOR_DEFAULT.yaw);
      expect(p.pitch).toBe(DIRECTOR_DEFAULT.pitch);
    }
  });
});
