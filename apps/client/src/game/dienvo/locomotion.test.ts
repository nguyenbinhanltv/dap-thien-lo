import { describe, expect, it } from 'vitest';
import { emptyGaitRead } from '../character/animLayers';
import { intentToWorld } from '../action/actionInput';
import { GaitLog, summarize, digest } from './gait';
import {
  ACC_DRIFT,
  LOCO_SCRIPTS,
  RUN_MIN,
  SkipRuns,
  digestMarkdown,
  stillVerdict,
  keyIntent,
  locoCheck,
  scriptFrames,
  scriptOf,
  scriptSet,
  seeded,
  seriesOf,
  type LocoRun,
} from './locomotion';
import { SIDE_H, SIDE_W, sideRect } from './sideView';

describe('locomotion: kịch bản như harness polish #C78', () => {
  it('13 kịch bản Chơi tay, 9 của bộ Biển Quái; id không trùng', () => {
    expect(LOCO_SCRIPTS.map((s) => s.id)).toEqual([
      'straight',
      'turn180',
      'circle',
      'zigzag',
      'fight',
      'castAim',
      'castAimD',
      'castAimWD',
      'kiteD',
      'kiteSD',
      'kiteW',
      'kiteWD',
      'castRing',
    ]);
    expect(scriptSet(false)).toHaveLength(13);
    expect(scriptSet(true).map((s) => s.id)).toEqual([
      'straight',
      'turn180',
      'circle',
      'zigzag',
      'fight',
      'kiteD',
      'kiteSD',
      'kiteW',
      'kiteWD',
    ]);
  });

  it('thời lượng (60 Hz) và chiêu đúng drive.mjs', () => {
    expect(scriptFrames(scriptOf('straight')!)).toBe(150 + 72);
    expect(scriptFrames(scriptOf('turn180')!)).toBe(72 + 72 + 48 + 48);
    expect(scriptFrames(scriptOf('circle')!)).toBe(16 * 15 + 36);
    expect(scriptFrames(scriptOf('castRing')!)).toBe(16 * 27 + 36);
    const fight = scriptOf('fight')!;
    expect(fight.hide).toBe(false);
    expect(fight.segs.filter((g) => g.cast !== undefined).map((g) => g.cast)).toEqual([0, 1, 2, 3, 4]);
    expect(
      scriptOf('castRing')!
        .segs.filter((g) => g.cast !== undefined)
        .map((g) => g.cast),
    ).toEqual([0, 1, 2, 3, 4, 0, 1, 2]);
    expect(scriptOf('kiteSD')!.dummy).toBe(true);
    expect(scriptOf('kiteSD')!.segs[0]!.keys).toBe('SD');
  });

  it('phím → ý định màn hình như bàn phím (chéo chuẩn hóa), qua camera mặc định yaw π: W → (0, −1), D → (+1, 0)', () => {
    expect(keyIntent('')).toEqual({ x: 0, y: 0 });
    expect(keyIntent('W')).toEqual({ x: 0, y: 1 });
    const wd = keyIntent('WD');
    expect(Math.hypot(wd.x, wd.y)).toBeCloseTo(1, 9);
    expect(keyIntent('SA').x).toBeLessThan(0);
    expect(keyIntent('SA').y).toBeLessThan(0);
    const w = intentToWorld(keyIntent('W'), Math.PI);
    expect(w.mx).toBeCloseTo(0, 9);
    expect(w.mz).toBeCloseTo(-1, 9);
    const d = intentToWorld(keyIntent('D'), Math.PI);
    expect(d.mx).toBeCloseTo(1, 9);
  });

  it('PRNG có hạt giống lặp lại đúng dãy, trong [0, 1)', () => {
    const a = seeded(7);
    const b = seeded(7);
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seeded(8)()).not.toBe(xs[0]);
  });
});

/** Lần chạy giả từ nhật ký chạy thẳng tổng hợp (gốc đi 6 m/s, chân phải đứng yên). */
function fakeRun(n: number): LocoRun {
  const log = new GaitLog(n);
  const g = emptyGaitRead();
  for (let i = 0; i < n; i++) {
    g.ok = true;
    g.run = 1;
    g.root.z = i * 0.1;
    g.hips.y = 1 + 0.01 * Math.sin(i / 3);
    g.head.y = 1.6;
    g.head.z = g.root.z;
    g.pinR.lift = g.pinL.lift = 0;
    g.pinR.fwd = g.pinL.fwd = -1;
    g.lf.z = i * 0.02;
    log.push(g, true, i >> 1, 1000 / 60, (i * 1000) / 60);
  }
  const summary = summarize(log, () => undefined);
  return {
    id: 'straight',
    slot: '',
    frames: n,
    summary,
    digest: digest(summary),
    per: [],
    series: seriesOf(log),
    ms: 0,
    steps: log.c.steps[n - 1]!,
    horde: false,
  };
}

describe('locomotion: kết quả', () => {
  it('seriesOf: mỗi kênh đủ khung, trôi chân (mm) đúng ở khung ổn định, NaN ở khung đầu', () => {
    const r = fakeRun(200);
    expect(r.series.slip.length).toBe(200);
    expect(Number.isNaN(r.series.slip[0]!)).toBe(true);
    expect(r.series.slip[100]).toBeCloseTo(20, 4);
    expect(r.digest.slipR).toBe(0);
    expect(r.digest.slipL).toBeCloseTo(0.2, 6);
  });

  it('locoCheck: qua khi đủ khung + bước + số đo; thiếu thì mã lỗi', () => {
    expect(locoCheck(fakeRun(222))).toBe('');
    expect(locoCheck(null)).toBe('run');
    expect(locoCheck(fakeRun(60))).toBe('frames');
    expect(locoCheck({ ...fakeRun(222), steps: 10 })).toBe('steps');
  });

  it('digestMarkdown: một cột mỗi lần chạy, mọi hàng chỉ số', () => {
    const md = digestMarkdown([
      { name: 'A', d: fakeRun(222).digest },
      { name: 'B', d: null },
    ]);
    const lines = md.trim().split('\n');
    expect(lines[0]).toBe('| Chỉ số | A | B |');
    expect(lines).toHaveLength(2 + 10);
    expect(lines[2]).toMatch(/^\| Trôi chân đứng R \| L \| 0\.000 \| 0\.200 \| – \|$/);
  });
});

describe('locomotion: soát DV2-2b (khung mixer không ghi xương)', () => {
  it('SkipRuns: đếm khung bỏ ghi, chuỗi dài nhất; trôi dần (trôi − bước lớn nhất) chỉ tính chuỗi ≥ RUN_MIN khung', () => {
    const r = new SkipRuns(3);
    // kênh 0: 10 khung ghi, rồi chuỗi bỏ ghi 40 khung trôi đều 0,1°/khung (cộng dồn), rồi ghi lại
    // kênh 1: chuỗi bỏ ghi ngắn (5 khung) trôi lớn: không tính
    // kênh 2: chuỗi bỏ ghi 40 khung, đổi MỘT lần 50° (lớp ghi tuyệt đối, vd. co ngón): trôi 50, trôi dần 0
    let opened = 0;
    for (let f = 0; f < 60; f++) {
      const s0 = f >= 10 && f < 50;
      if (r.frame(0, s0, 0.1, s0 ? (f - 10) * 0.1 : 0)) opened++;
      const s1 = f >= 20 && f < 25;
      r.frame(1, s1, 3, s1 ? (f - 20) * 3 : 0);
      const s2 = f >= 10 && f < 50;
      r.frame(2, s2, f === 30 ? 50 : 0, s2 && f >= 30 ? 50 : 0);
    }
    r.end();
    expect(opened).toBe(1);
    expect(r.skipped[0]).toBe(40);
    expect(r.longest[0]).toBe(40);
    expect(r.drift[0]).toBeCloseTo(3.9, 9);
    expect(r.jump[0]).toBeCloseTo(0.1, 9);
    expect(r.creep[0]).toBeCloseTo(3.8, 9);
    expect(r.longest[1]).toBe(5);
    expect(r.drift[1]).toBe(0);
    expect(r.drift[2]).toBe(50);
    expect(r.jump[2]).toBe(50);
    expect(r.creep[2]).toBe(0);
    expect(RUN_MIN).toBe(10);
  });

  it('stillVerdict: chỉ tình huống đứng yên quyết định; trôi dần > ACC_DRIFT = cộng dồn', () => {
    const bone = (creep: number, jump = 0) => ({
      bone: 'Spine01',
      prop: 'quaternion',
      skipped: 60,
      longest: 60,
      drift: creep + jump,
      jump,
      creep,
    });
    const ok = stillVerdict([
      { id: 'stand', standing: true, frames: 600, channels: 27, bones: [bone(0, 50)] },
      { id: 'straight', standing: false, frames: 222, channels: 27, bones: [bone(20)] },
    ]);
    expect(ok).toMatchObject({ accumulates: false, creep: 0 });
    const bad = stillVerdict([{ id: 'skillEnd', standing: true, frames: 600, channels: 27, bones: [bone(ACC_DRIFT + 0.5)] }]);
    expect(bad).toMatchObject({ accumulates: true, creepAt: 'skillEnd:Spine01.quaternion' });
  });
});

describe('sideView: ô khung nhỏ', () => {
  it('góc trên phải ô sân, dưới hàng công cụ; không có ô sân thì góc trên phải cửa sổ', () => {
    const cell = { left: 260, top: 50, right: 940, bottom: 560, width: 680, height: 510 } as DOMRect;
    expect(sideRect(cell, 1280)).toEqual({ x: 940 - SIDE_W - 12, y: 50 + 56, w: SIDE_W, h: SIDE_H });
    expect(sideRect(null, 1280)).toEqual({ x: 1280 - SIDE_W - 12, y: 12, w: SIDE_W, h: SIDE_H });
  });
});
