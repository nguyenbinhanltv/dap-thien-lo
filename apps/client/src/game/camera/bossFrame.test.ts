import { describe, expect, it } from 'vitest';
import { DIRECTOR_DEFAULT, Director, projectNdc } from '../idle/director';
import { FOLLOW, FollowCam, HORDE_FOLLOW, applyTall, followPose, followTallMul, type FollowTarget } from '../action/followCam';
import { GAME_ASPECT, frameFit, gameCamDist, gameCamPose } from '../dienvo/monLab';
import { BOSS_FRAME, TallTracker, stepTallMul, tallEngaged, tallMul, tallNeedDist, tallTopOf, type TallEnt } from './bossFrame';

const col = (top: number) => ({ min: { x: -0.3, y: 0, z: -0.3 }, max: { x: 0.3, y: top, z: 0.3 } });
const vis = (height: number, flags: { boss?: boolean; elite?: boolean }, hover = 0) => ({ model: { height, def: flags }, hover });

describe('bossFrame: đỉnh quái được tính', () => {
  it('chỉ Ải Chủ / tinh anh cao từ ngưỡng; quái lính thường không bao giờ', () => {
    expect(tallTopOf(vis(9, {}))).toBe(0);
    expect(tallTopOf(vis(BOSS_FRAME.minTop - 0.5, { boss: true }))).toBe(0);
    expect(tallTopOf(vis(6, { boss: true }))).toBe(6);
    expect(tallTopOf(vis(3.9, { elite: true }, 3.2))).toBeCloseTo(7.1, 6);
    // Vân Hải Kình Vương: thân 4,5 m bay 5 m
    expect(tallTopOf(vis(4.5, { boss: true }, 5))).toBeCloseTo(9.5, 6);
    expect(tallTopOf(null)).toBe(0);
  });
});

describe('bossFrame: khoảng cách cần (giải hình học)', () => {
  const base = followPose({ x: 0, z: 0, yaw: 0, moving: false }, 1, GAME_ASPECT, 1, FOLLOW);

  it('quái thấp (lọt khung 12 m sẵn) không đổi camera; cao hơn thì lùi tăng dần, có trần', () => {
    expect(tallMul(base, [{ x: 0, z: 0, top: 3.5 }], base.dist)).toBe(1);
    const m6 = tallMul(base, [{ x: 0, z: 0, top: 6 }], base.dist);
    const m8 = tallMul(base, [{ x: 0, z: 0, top: 8 }], base.dist);
    expect(m6).toBeGreaterThan(1);
    expect(m8).toBeGreaterThan(m6);
    expect(tallMul(base, [{ x: 0, z: 0, top: 30 }], base.dist)).toBe(BOSS_FRAME.maxMul);
    // không có quái = 1
    expect(tallMul(base, [], base.dist)).toBe(1);
  });

  it('quái lệch về phía xa cần lùi nhiều hơn, phần lệch bị kẹp `aheadMax`', () => {
    const near = tallNeedDist(base, { x: 0, z: 0, top: 7 }, base.dist);
    // camera FOLLOW nhìn về bắc (−z)
    const far = tallNeedDist(base, { x: 0, z: -3, top: 7 }, base.dist);
    expect(far).toBeGreaterThan(near);
    expect(tallNeedDist(base, { x: 0, z: -400, top: 7 }, base.dist)).toBeCloseTo(tallNeedDist(base, { x: 0, z: base.tz - BOSS_FRAME.aheadMax, top: 7 }, base.dist), 6);
  });

  it('sau khi áp hệ số (dưới trần): đỉnh quái nằm dưới mép trên khung, người chơi vẫn trên mép HUD (~69% khung)', () => {
    for (const top of [5.5, 6.5, 7.5]) {
      const p = followPose({ x: 0, z: 2, yaw: 0, moving: false, focus: { x: 0, z: 0 } }, 1, GAME_ASPECT, 1, FOLLOW);
      const mul = followTallMul(p, { x: 0, z: 2, yaw: 0, moving: false, tall: [{ x: 0, z: 0, top }] }, 1);
      applyTall(p, mul, 1);
      expect(mul).toBeLessThan(BOSS_FRAME.maxMul);
      const head = projectNdc(p, GAME_ASPECT, 0, top, 0);
      expect(head.y, `đỉnh ${top} m`).toBeLessThan(1);
      const chest = projectNdc(p, GAME_ASPECT, 0, 1.2, 2);
      // NDC y > −0,38 ⇔ trên 69% chiều cao khung tính từ trên
      expect(chest.y, `người chơi, đỉnh ${top} m`).toBeGreaterThan(-0.38);
    }
    // ở trần: người chơi vẫn trên mép HUD
    const p = followPose({ x: 0, z: 2, yaw: 0, moving: false, focus: { x: 0, z: 0 } }, 1, GAME_ASPECT, 1, FOLLOW);
    applyTall(p, BOSS_FRAME.maxMul, 1);
    expect(projectNdc(p, GAME_ASPECT, 0, 1.2, 2).y).toBeGreaterThan(-0.38);
  });
});

describe('bossFrame: trượt + trễ', () => {
  it('ra nhanh, vào chậm, tới đích không vượt', () => {
    let up = 1;
    let down = 1.8;
    for (let i = 0; i < 30; i++) {
      up = stepTallMul(up, 1.8, 1 / 60);
      down = stepTallMul(down, 1, 1 / 60);
    }
    expect(up - 1).toBeGreaterThan(1.8 - down);
    for (let i = 0; i < 2000; i++) up = stepTallMul(up, 1.8, 1 / 60);
    expect(up).toBe(1.8);
    expect(stepTallMul(1.3, 1.8, 0)).toBe(1.3);
  });

  it('bám quái theo khoảng cách có trễ: vào ở `engageR`, thôi ở `releaseR`', () => {
    const mid = (BOSS_FRAME.engageR + BOSS_FRAME.releaseR) / 2;
    expect(tallEngaged(false, BOSS_FRAME.engageR - 0.1)).toBe(true);
    expect(tallEngaged(false, mid)).toBe(false);
    expect(tallEngaged(true, mid)).toBe(true);
    expect(tallEngaged(true, BOSS_FRAME.releaseR + 0.1)).toBe(false);
  });

  it('TallTracker: bỏ mình, quái lính, quái chết; giữ quái đang bám trong vùng trễ; không cấp phát lại phần tử', () => {
    const ents: (TallEnt & { boss: boolean })[] = [
      { idx: 0, side: 'A', alive: true, x: 0, z: 0, boss: false },
      { idx: 1, side: 'B', alive: true, x: 3, z: 0, boss: false },
      { idx: 2, side: 'B', alive: true, x: 5, z: 0, boss: true },
    ];
    const tr = new TallTracker();
    const cand = (e: TallEnt) => (e as (typeof ents)[number]).boss;
    const look = (idx: number) => (idx === 0 ? vis(1.8, {}) : idx === 1 ? vis(12, {}) : vis(8, { boss: true }));
    expect(tr.scan(ents, 0, 0, cand, look)).toBe(1);
    const f0 = tr.foes[0];
    expect(f0).toMatchObject({ x: 5, z: 0, top: 8 });
    // boss lùi ra giữa vùng trễ: vẫn bám
    ents[2]!.x = (BOSS_FRAME.engageR + BOSS_FRAME.releaseR) / 2;
    expect(tr.scan(ents, 0, 0, cand, look)).toBe(1);
    expect(tr.foes[0]).toBe(f0);
    ents[2]!.x = BOSS_FRAME.releaseR + 1;
    expect(tr.scan(ents, 0, 0, cand, look)).toBe(0);
    // quay lại giữa vùng trễ: chưa bám lại (phải vào tới `engageR`)
    ents[2]!.x = (BOSS_FRAME.engageR + BOSS_FRAME.releaseR) / 2;
    expect(tr.scan(ents, 0, 0, cand, look)).toBe(0);
    ents[2]!.alive = false;
    ents[2]!.x = 5;
    expect(tr.scan(ents, 0, 0, cand, look)).toBe(0);
    // Phát lại: không xét khoảng cách
    ents[2]!.alive = true;
    ents[2]!.x = 400;
    expect(tr.scan(ents, Number.NaN, Number.NaN, cand, look)).toBe(1);
  });
});

describe('bossFrame: FollowCam', () => {
  const at = (tall: FollowTarget['tall'], n?: number): FollowTarget => ({ x: 0, z: 3, yaw: 0, moving: false, focus: { x: 0, z: 0 }, tall, tallN: n });

  it('boss cao xuất hiện: khoảng cách tăng mượt (không nhảy), boss chết: về chậm; tâm nhìn nâng theo', () => {
    const cam = new FollowCam({ x: 0, z: 3 });
    cam.snap(at(null));
    const d0 = cam.update(1 / 60, at(null)).dist;
    const foes = [{ x: 0, z: 0, top: 8.5 }];
    let prev = d0;
    let maxStep = 0;
    let ty = 0;
    for (let i = 0; i < 240; i++) {
      const p = cam.update(1 / 60, at(foes));
      maxStep = Math.max(maxStep, Math.abs(p.dist - prev));
      prev = p.dist;
      ty = p.ty;
    }
    expect(prev).toBeGreaterThan(d0 * 1.4);
    expect(prev).toBeLessThanOrEqual(d0 * BOSS_FRAME.maxMul + 1e-6);
    expect(maxStep).toBeLessThan(0.25);
    expect(ty).toBeGreaterThan(FOLLOW.ty);
    // tallN = 0: mảng còn phần tử cũ nhưng không tính
    const out: number[] = [];
    for (let i = 0; i < 60; i++) out.push(cam.update(1 / 60, at(foes, 0)).dist);
    expect(out[out.length - 1]!).toBeLessThan(prev);
    expect(out[out.length - 1]!).toBeGreaterThan(d0 + 1);
    for (let i = 1; i < out.length; i++) expect(Math.abs(out[i]! - out[i - 1]!)).toBeLessThan(0.25);
  });

  it('snap nhảy thẳng tới hệ số đích; quái thấp không đổi gì', () => {
    const cam = new FollowCam({ x: 0, z: 3 });
    cam.snap(at([{ x: 0, z: 0, top: 3 }]));
    expect(cam.tallMul).toBe(1);
    cam.snap(at([{ x: 0, z: 0, top: 9.5 }]));
    expect(cam.tallMul).toBeGreaterThan(1.5);
    expect(cam.pose.dist).toBeCloseTo(FOLLOW.dist * FOLLOW.focusPull * cam.tallMul, 6);
  });
});

describe('bossFrame: phép đo tràn khung của Diễn Võ dùng đúng camera mới', () => {
  it('cột cao lọt khung Chơi tay / Biển Quái / Phát lại khi có khung boss; không có thì tràn', () => {
    const o = { x: 0, y: 0, z: 0 };
    for (const top of [6, 7.5, 8.9]) {
      expect(frameFit(gameCamPose('action', o, Math.PI), col(top), o, 0).fits, `cũ ${top}`).toBe(false);
      expect(frameFit(gameCamPose('action', o, Math.PI, 0, top), col(top), o, 0).fits, `mới ${top}`).toBe(true);
      expect(frameFit(gameCamPose('replay', o, Math.PI, 0, top), col(top), o, 0).fits, `phát lại ${top}`).toBe(true);
      expect(frameFit(gameCamPose('horde', o, Math.PI, 0, top), col(top), o, 0).fits, `Biển Quái ${top}`).toBe(true);
    }
    expect(gameCamDist('action', 8.9)).toBeGreaterThan(FOLLOW.dist);
    expect(gameCamDist('action', 8.9)).toBeLessThanOrEqual(FOLLOW.dist * BOSS_FRAME.maxMul);
    expect(gameCamDist('horde', 6)).toBe(HORDE_FOLLOW.dist);
  });
});

describe('bossFrame: Director (Phát lại, khung đạo diễn)', () => {
  it('Ải Chủ cao làm khung lùi xa hơn cùng trận không có đỉnh', () => {
    const run = (top?: number) => {
      const d = new Director(DIRECTOR_DEFAULT, { x: 0, z: 0 });
      d.setMode('director');
      let p = d.pose;
      for (let i = 0; i < 300; i++) p = d.update(1 / 60, [{ x: 0, z: 2, w: 1.2 }, { x: 0, z: -3, w: 2.6, r: 5.5, ...(top ? { top } : {}) }]);
      return { ...p };
    };
    const plain = run();
    const tall = run(9.5);
    expect(tall.dist).toBeGreaterThan(plain.dist * 1.1);
    expect(tall.ty).toBeGreaterThan(plain.ty);
    expect(run(3).dist).toBeCloseTo(plain.dist, 6);
  });
});
