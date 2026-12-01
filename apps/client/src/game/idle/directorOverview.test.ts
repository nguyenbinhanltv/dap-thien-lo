import { describe, expect, it } from 'vitest';
import { BLEND_SEC, Director, DIRECTOR_DEFAULT, OVERVIEW, SAFE_X, boundsPoints, cameraPosition, fitOverview, projectNdc, type DirectorPose, type Subject } from './director';
import { STAGE_FLOOR, overviewBounds, safeAreaFor } from './stageLayout';
import { NARROW_COVER_BOTTOM, coveredSafe } from './stageFrame';

const VIEWS: [string, number, number][] = [
  ['16:9 1280×720', 1280, 720],
  ['4:3', 1024, 768],
  ['21:9', 2560, 1080],
  ['390×844', 390, 844],
  ['430×932', 430, 932],
];
const KINDS = ['arena', 'boss', 'pvp'] as const;

describe('fitOverview: mọi góc vùng chiến đấu nằm trong vùng an toàn', () => {
  for (const [name, w, h] of VIEWS) {
    for (const kind of KINDS) {
      it(`${name} · ${kind}`, () => {
        const safe = safeAreaFor(w, h);
        const b = overviewBounds(kind);
        const pose = fitOverview(b, w / h, safe);
        expect(pose.pitch).toBe(OVERVIEW.pitch);
        expect(pose.yaw).toBe(Math.PI);
        const lo = -1 + 2 * safe.bottom;
        const hi = 1 - 2 * safe.top;
        for (const p of boundsPoints(b, 0)) {
          const q = projectNdc(pose, w / h, p.x, p.y, p.z);
          expect(Math.abs(q.x)).toBeLessThanOrEqual(SAFE_X + 1e-3);
          expect(q.y).toBeGreaterThanOrEqual(lo - 1e-3);
          expect(q.y).toBeLessThanOrEqual(hi + 1e-3);
        }
        // vừa khít, không lùi thừa: có ít nhất một cạnh sát biên (đã tính lề 6% trong boundsPoints)
        let edge = 0;
        for (const p of boundsPoints(b)) {
          const q = projectNdc(pose, w / h, p.x, p.y, p.z);
          edge = Math.max(edge, Math.abs(q.x) / SAFE_X, q.y > 0 ? q.y / hi : q.y / lo);
        }
        expect(edge).toBeGreaterThan(0.97);
        expect(edge).toBeLessThanOrEqual(1.001);
      });
    }
  }

  it('hàm thuần: cùng đầu vào cho cùng tư thế; khổ dọc fit theo bề ngang (xa hơn khổ ngang)', () => {
    const b = overviewBounds('arena');
    const a = fitOverview(b, 16 / 9, safeAreaFor(1280, 720));
    expect(fitOverview(b, 16 / 9, safeAreaFor(1280, 720))).toEqual(a);
    expect(fitOverview(b, 390 / 844, safeAreaFor(390, 844)).dist).toBeGreaterThan(a.dist);
  });

  it('HUD trên đo được (.hh) làm hẹp vùng an toàn: tối thiểu 10%, tối đa 30%', () => {
    expect(safeAreaFor(1280, 720).top).toBeCloseTo(0.1, 5);
    expect(safeAreaFor(1280, 720, 270).top).toBeCloseTo(0.375 > 0.3 ? 0.3 : 0.375, 5);
    expect(safeAreaFor(1280, 720, 40).top).toBeCloseTo(0.1, 5);
  });
});

function runDirector(mode: 'overview' | 'director', frames: number) {
  const d = new Director(DIRECTOR_DEFAULT, { x: 1300, z: 984 });
  d.setFrame({ half: 0, cx: 0, up: 0 }, 16 / 9);
  d.setMode(mode);
  d.setOverview(fitOverview(overviewBounds('arena'), 16 / 9, safeAreaFor(1280, 720)));
  const poses: { pose: DirectorPose; cam: { x: number; y: number; z: number } }[] = [];
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let f = 0; f < frames; f++) {
    const subs: Subject[] = [
      { x: 1300 + (rnd() - 0.5) * 8, z: 984 + (rnd() - 0.5) * 4, w: 1.2 },
      ...Array.from({ length: 5 }, () => ({ x: 1300 + (rnd() - 0.5) * 20, z: 979 + (rnd() - 0.5) * 20, w: 1 })),
    ];
    if (f % 20 === 0) d.punch(2);
    if (f % 90 === 0) d.wavePull();
    if (f % 120 === 30) d.closeup('ult', { x: subs[1]!.x, z: subs[1]!.z });
    if (f % 150 === 60) d.closeup('boss', { x: subs[2]!.x, z: subs[2]!.z });
    const pose = { ...d.update(1 / 60, subs) };
    poses.push({ pose, cam: cameraPosition(pose) });
  }
  return { d, poses };
}

describe('camera toàn cảnh đứng yên', () => {
  it('300 khung trận (sau chuyển mượt đầu; quái/nhân vật di chuyển, nảy đòn, lùi đợt, cận cảnh): tư thế không đổi dù chỉ một bit', () => {
    const { d, poses } = runDirector('overview', 300);
    // 30 khung đầu là chuyển mượt 0,4 s từ tư thế khởi tạo; sau đó đứng yên tuyệt đối
    const still = poses.slice(30);
    const first = still[0]!;
    for (const p of still) {
      expect(p.pose).toEqual(first.pose);
      expect(p.cam).toEqual(first.cam);
    }
    expect(d.still).toBe(true);
    expect(d.closeups).toEqual([]);
  });

  it('chế độ đạo diễn thì vẫn chuyển động (đối chứng)', () => {
    const { poses } = runDirector('director', 300);
    expect(new Set(poses.map((p) => p.pose.tx.toFixed(3))).size).toBeGreaterThan(20);
  });

  it('đổi chế độ giữa trận: chuyển mượt trong 0,4 s rồi đứng yên; hai chiều', () => {
    const d = new Director(DIRECTOR_DEFAULT, { x: 1300, z: 984 });
    d.setFrame({ half: 0, cx: 0, up: 0 }, 16 / 9);
    const ov = fitOverview(overviewBounds('arena'), 16 / 9, safeAreaFor(1280, 720));
    d.setOverview(ov);
    const subs: Subject[] = [{ x: 1298, z: 984, w: 1.2 }, { x: 1302, z: 972, w: 1 }];
    for (let i = 0; i < 120; i++) d.update(1 / 60, subs);
    const before = { ...d.pose };
    d.setMode('overview');
    let prev = before.dist;
    let maxStep = 0;
    const n = Math.ceil(BLEND_SEC * 60) + 2;
    for (let i = 0; i < n; i++) {
      const p = d.update(1 / 60, subs);
      maxStep = Math.max(maxStep, Math.abs(p.dist - prev));
      prev = p.dist;
    }
    expect(d.pose).toEqual(ov);
    expect(d.still).toBe(true);
    expect(maxStep).toBeLessThan(Math.abs(ov.dist - before.dist) * 0.25 + 0.01);
    d.setMode('director');
    for (let i = 0; i < n; i++) d.update(1 / 60, subs);
    expect(d.camMode).toBe('director');
    expect(d.pose.pitch).toBeCloseTo(DIRECTOR_DEFAULT.pitch, 1);
  });

  it('đổi đấu trường (Ải Chủ) → chuyển mượt tới tư thế mới rồi đứng yên', () => {
    const d = new Director(DIRECTOR_DEFAULT, { x: 1300, z: 984 });
    d.setFrame({ half: 0, cx: 0, up: 0 }, 16 / 9);
    d.setMode('overview');
    d.setOverview(fitOverview(overviewBounds('arena'), 16 / 9, safeAreaFor(1280, 720)));
    d.update(1 / 60, []);
    const boss = fitOverview(overviewBounds('boss'), 16 / 9, safeAreaFor(1280, 720));
    d.setOverview(boss);
    for (let i = 0; i < 40; i++) d.update(1 / 60, []);
    expect(d.pose).toEqual(boss);
  });

  it('cut-in 3D vẫn chạy ở toàn cảnh và trả về ĐÚNG tư thế cố định; phần trả ≤ 0,4 s', () => {
    const d = new Director(DIRECTOR_DEFAULT, { x: 1300, z: 984 });
    d.setFrame({ half: 0, cx: 0, up: 0 }, 16 / 9);
    d.setMode('overview');
    const ov = fitOverview(overviewBounds('arena'), 16 / 9, safeAreaFor(1280, 720));
    d.setOverview(ov);
    d.update(1 / 60, []);
    expect(d.cutin3d({ x: 1296, y: 2.2, z: 990 }, { x: 1300, y: 6, z: 975 }, 1.2)).toBe(true);
    let moved = false;
    let backAt = -1;
    for (let i = 0; i < 90; i++) {
      d.update(1 / 60, []);
      if (Math.abs(d.pose.pitch - ov.pitch) > 0.05) moved = true;
      if (!d.cutting && backAt < 0) backAt = i;
    }
    expect(moved).toBe(true);
    expect(d.pose).toEqual(ov);
    expect(d.still).toBe(true);
    // 1,2 s = 0,8 s bay vào + 0,4 s trả về
    expect(backAt / 60).toBeGreaterThan(1.15);
    expect(backAt / 60).toBeLessThan(1.3);
  });
});

describe('vùng chiến đấu thường gồm cả lối quái tiến vào', () => {
  it('cung quái và lối vào (6 m) nằm trong bounds và trong vùng an toàn ở 390×844 và 1280×720', async () => {
    const { STAGE_WAVE_ARC } = await import('@dtl/shared');
    const { enemyEntry } = await import('./stageLayout');
    const b = overviewBounds('arena');
    for (const [w, h] of [[1280, 720], [390, 844]] as const) {
      const safe = safeAreaFor(w, h);
      const pose = fitOverview(b, w / h, safe);
      for (const a of STAGE_WAVE_ARC) {
        for (const p of [a, enemyEntry(a, 'arena', 6)]) {
          const q = projectNdc(pose, w / h, p.x, 0, p.z);
          expect(Math.abs(q.x)).toBeLessThanOrEqual(SAFE_X);
          expect(q.y).toBeGreaterThanOrEqual(-1 + 2 * safe.bottom);
          expect(q.y).toBeLessThanOrEqual(1 - 2 * safe.top);
        }
      }
    }
  });
});

describe('dịch tâm theo mặt sàn', () => {
  for (const [name, w, h] of VIEWS) {
    for (const kind of KINDS) {
      it(`${name} · ${kind}: vẫn giữ trọn vùng chiến đấu trong vùng an toàn`, () => {
        const safe = safeAreaFor(w, h);
        const b = overviewBounds(kind);
        const pose = fitOverview(b, w / h, safe, STAGE_FLOOR);
        for (const p of boundsPoints(b, 0)) {
          const q = projectNdc(pose, w / h, p.x, p.y, p.z);
          expect(Math.abs(q.x)).toBeLessThanOrEqual(SAFE_X + 1e-3);
          expect(q.y).toBeGreaterThanOrEqual(-1 + 2 * safe.bottom - 1e-3);
          expect(q.y).toBeLessThanOrEqual(1 - 2 * safe.top + 1e-3);
        }
        expect(pose.dist).toBeCloseTo(fitOverview(b, w / h, safe).dist, 6);
      });
    }
  }
});

describe('trang UI phủ lên: tư thế cố định tính lại cho phần còn thấy', () => {
  it('desktop: cột trang 560 px giữa màn → trận nằm trọn một dải bên', () => {
    const w = 1280;
    const h = 720;
    const cov = coveredSafe(w, h, 560, null)!;
    expect(cov.xLo).toBeDefined();
    const b = overviewBounds('arena');
    const safe = { ...safeAreaFor(w, h), xLo: cov.xLo!, xHi: cov.xHi! };
    const pose = fitOverview(b, w / h, safe);
    for (const p of boundsPoints(b, 0)) {
      const q = projectNdc(pose, w / h, p.x, p.y, p.z);
      expect(q.x).toBeGreaterThanOrEqual(cov.xLo! - 1e-3);
      expect(q.x).toBeLessThanOrEqual(cov.xHi! + 1e-3);
    }
    // dải trái: mép phải của vùng thấy được nằm trước cột trang (NDC −0,125 ở 1280 px)
    expect(cov.xHi!).toBeLessThan(-0.125);
  });

  it('khổ hẹp: trang toàn màn che 55% dưới → trận nằm ở nửa trên (phía trên đáy còn thấy)', () => {
    const w = 390;
    const h = 844;
    const cov = coveredSafe(w, h, 560, null)!;
    expect(cov.bottom).toBe(NARROW_COVER_BOTTOM);
    const b = overviewBounds('arena');
    const pose = fitOverview(b, w / h, { ...safeAreaFor(w, h), bottom: cov.bottom! });
    for (const p of boundsPoints(b, 0)) {
      expect(projectNdc(pose, w / h, p.x, p.y, p.z).y).toBeGreaterThanOrEqual(-1 + 2 * NARROW_COVER_BOTTOM - 1e-3);
    }
  });

  it('không có trang → null (không dời)', () => {
    expect(coveredSafe(1280, 720, 0, null)).toBeNull();
  });

  it('Director: mở trang giữa trận → chuyển mượt tới tư thế mới rồi đứng yên; đóng trang → về tư thế cũ', () => {
    const d = new Director(DIRECTOR_DEFAULT, { x: 1300, z: 984 });
    d.setFrame({ half: 0, cx: 0, up: 0 }, 16 / 9);
    d.setMode('overview');
    const full = fitOverview(overviewBounds('arena'), 16 / 9, safeAreaFor(1280, 720));
    d.setOverview(full);
    d.update(1 / 60, []);
    const cov = coveredSafe(1280, 720, 560, null)!;
    const open = fitOverview(overviewBounds('arena'), 16 / 9, { ...safeAreaFor(1280, 720), xLo: cov.xLo!, xHi: cov.xHi! });
    d.setOverview(open);
    for (let i = 0; i < 40; i++) d.update(1 / 60, []);
    expect(d.pose).toEqual(open);
    expect(open.dist).toBeGreaterThan(full.dist);
    d.setOverview(full);
    for (let i = 0; i < 40; i++) d.update(1 / 60, []);
    expect(d.pose).toEqual(full);
  });
});
