import { describe, expect, it } from 'vitest';
import { Director, DIRECTOR_DEFAULT, SAFE, projectNdc, safeTop, type DirectorPose, type Subject } from './director';
import { frameFor } from './stageFrame';

/** Cụm điển hình: mình ở dưới trái, bốn quái rải cung phía bắc/đông. */
const group: Subject[] = [
  { x: -4, z: 5, w: 1.2, keep: true },
  { x: 2, z: -3, w: 1 },
  { x: 7, z: -1, w: 1 },
  { x: -2, z: -7, w: 1 },
  { x: 5, z: -6, w: 1 },
];

function settle(aspect: number, subs: readonly Subject[] = group, page = false) {
  const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
  d.setFrame(page ? frameFor(1280, 720) : { half: 0, cx: 0, up: 0 }, aspect);
  let p = d.pose;
  for (let i = 0; i < 600; i++) p = d.update(1 / 60, subs);
  return { ...p };
}

function box(p: DirectorPose, aspect: number, s: Subject) {
  const pts = [0, 2.4].map((y) => projectNdc(p, aspect, s.x, y, s.z));
  return { x: pts[0]!.x, y0: pts[0]!.y, y1: pts[1]!.y };
}

describe('khung top-down của sân khấu idle', () => {
  for (const [name, aspect] of [['1280×720', 16 / 9], ['390×844', 390 / 844], ['vuông', 1]] as const) {
    it(`${name}: nhân vật của mình nằm trong vùng an toàn (trừ dải HUD trên/dưới)`, () => {
      const p = settle(aspect);
      const band = aspect < 1 ? SAFE.tall : SAFE.wide;
      // chỉ chắc chắn giữ nhân vật của mình (quái xa trọng tâm được phép ra ngoài khung thay vì đẩy mình xuống HUD)
      for (const s of group.filter((g) => g.keep)) {
        const b = box(p, aspect, s);
        expect(Math.abs(b.x), `x ${s.x},${s.z}`).toBeLessThanOrEqual(band.x + 0.02);
        expect(b.y0, 'chân').toBeGreaterThanOrEqual(band.lo - 0.02);
        expect(b.y1, 'đầu').toBeLessThanOrEqual(safeTop(band, b.x) + 0.02);
      }
    });
  }

  it('khoảng cách nằm trong [minDist, maxDist] (khổ dọc tới 1,3 ×) và nhân vật của mình luôn ở lại khung', () => {
    const far: Subject[] = [...group, { x: 40, z: -40, w: 1 }, { x: -40, z: -35, w: 1 }];
    for (const aspect of [16 / 9, 390 / 844]) {
      const p = settle(aspect, far);
      expect(p.dist).toBeGreaterThanOrEqual(DIRECTOR_DEFAULT.minDist - 1e-6);
      expect(p.dist).toBeLessThanOrEqual(DIRECTOR_DEFAULT.maxDist * (aspect < 1 ? 1.3 : 1) + 1e-6);
      const hero = box(p, aspect, far[0]!);
      expect(Math.abs(hero.x)).toBeLessThanOrEqual((aspect < 1 ? SAFE.tall.x : SAFE.wide.x) + 0.02);
      expect(hero.y0).toBeGreaterThanOrEqual((aspect < 1 ? SAFE.tall.lo : SAFE.wide.lo) - 0.02);
    }
  });

  it('quái gần nhân vật (đang giao chiến) được giữ trong khung cùng nhân vật, quái xa được phép ra ngoài', () => {
    const fight: Subject[] = [{ x: 0, z: 4, w: 1.2, keep: true }, { x: 2, z: 1, w: 1 }, { x: 15, z: -20, w: 1 }];
    const p = settle(16 / 9, fight);
    for (const s of fight.slice(0, 2)) {
      const b = box(p, 16 / 9, s);
      expect(b.y0).toBeGreaterThanOrEqual(SAFE.wide.lo - 0.02);
      expect(b.y1).toBeLessThanOrEqual(safeTop(SAFE.wide, b.x) + 0.02);
    }
    expect(p.dist).toBeLessThanOrEqual(26 + 1e-6);
  });

  it('quái mới vào xa đột ngột: ngay khung kế tiếp nhân vật của mình vẫn trong vùng an toàn (không chờ làm mượt)', () => {
    for (const aspect of [16 / 9, 390 / 844]) {
      const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
      d.setFrame({ half: 0, cx: 0, up: 0 }, aspect);
      for (let i = 0; i < 300; i++) d.update(1 / 60, [{ x: 0, z: 5, w: 1.2, keep: true }]);
      const burst: Subject[] = [{ x: 0, z: 5, w: 1.2, keep: true }, { x: 6, z: -14, w: 1 }, { x: -9, z: -12, w: 1 }, { x: 12, z: -9, w: 1 }];
      const band = aspect < 1 ? SAFE.tall : SAFE.wide;
      for (let i = 0; i < 6; i++) {
        const p = { ...d.update(1 / 60, burst) };
        const b = box(p, aspect, burst[0]!);
        expect(b.y0, `khung ${i} chân`).toBeGreaterThanOrEqual(band.lo - 0.03);
        expect(b.y1, `khung ${i} đầu`).toBeLessThanOrEqual(safeTop(band, b.x) + 0.03);
        expect(Math.abs(b.x)).toBeLessThanOrEqual(band.x + 0.03);
      }
    }
  });

  it('cụm quái rộng, quái ra/vào, nảy đòn, lùi đợt, cận cảnh: MỌI khung (kể cả đang lerp) nhân vật của mình ∈ vùng an toàn', () => {
    for (const aspect of [16 / 9, 390 / 844, 1]) {
      const band = aspect < 1 ? SAFE.tall : SAFE.wide;
      const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
      d.setFrame({ half: 0, cx: 0, up: 0 }, aspect);
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      let hero = { x: 0, z: 6 };
      let foes: Subject[] = [];
      for (let f = 0; f < 900; f++) {
        if (f % 90 === 0) foes = Array.from({ length: 3 + Math.floor(rnd() * 8) }, () => ({ x: (rnd() - 0.5) * 36, z: -22 + rnd() * 24, w: 1 }));
        if (f % 37 === 0) d.punch(1 + rnd() * 2);
        if (f % 150 === 20) d.wavePull();
        if (f % 211 === 50) d.closeup('ult', { x: foes[0]!.x, z: foes[0]!.z });
        hero = { x: hero.x + (rnd() - 0.5) * 0.6, z: Math.min(10, Math.max(-4, hero.z + (rnd() - 0.5) * 0.8)) };
        const p = { ...d.update(1 / 60, [{ ...hero, w: 1.2, keep: true }, ...foes]) };
        const b = box(p, aspect, { ...hero, w: 1 });
        expect(b.y0, `f${f} chân`).toBeGreaterThanOrEqual(band.lo - 0.04);
        expect(b.y1, `f${f} đầu`).toBeLessThanOrEqual(safeTop(band, b.x) + 0.04);
        expect(Math.abs(b.x), `f${f} x`).toBeLessThanOrEqual(band.x + 0.04);
      }
    }
  });

  it('nhân vật đủ to: hình thân nhìn từ trên (cao 1,8 m foreshorten + bề ngang 0,7 m) ≥ 5% chiều cao màn hình khi địch đứng gần (HUD trận chiếm dải trên nên khung không thể gần hơn)', () => {
    const near: Subject[] = [{ x: 0, z: 2, w: 1.2, keep: true }, { x: 3, z: -2, w: 1 }, { x: -3, z: -3, w: 1 }];
    const p = settle(16 / 9, near);
    const visual = 1.8 * Math.cos(p.pitch) + 0.7 * Math.sin(p.pitch);
    expect(visual / (2 * Math.tan((p.fov * Math.PI) / 360) * p.dist)).toBeGreaterThanOrEqual(0.05);
  });

  it('góc nhìn không đổi theo tỉ lệ khung', () => {
    for (const a of [0.46, 1, 16 / 9, 21 / 9]) {
      const p = settle(a);
      expect(p.yaw).toBe(DIRECTOR_DEFAULT.yaw);
      expect(p.pitch).toBe(DIRECTOR_DEFAULT.pitch);
    }
    expect(DIRECTOR_DEFAULT.pitch).toBeGreaterThan(1.2);
  });

  it('có trang UI phủ (cột giữa): vẫn dùng phép dãn khung hai bên, không bị hỏng', () => {
    const p = settle(16 / 9, group, true);
    expect(Number.isFinite(p.dist) && Number.isFinite(p.tx) && Number.isFinite(p.tz)).toBe(true);
  });
});
