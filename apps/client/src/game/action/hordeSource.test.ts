// Biển Quái trên nguồn trận sống: `LiveSource` chạy `HordeSim` khi kế hoạch có phần bầy quái, báo sự kiện từng bước cho lớp vẽ, gắn điểm ngắm cho cue ra chiêu
// nhắm quái lính; kế hoạch chơi tay thường vẫn chạy `ActionSim` y như cũ. Kèm phần thuần của H2 (cờ URL, LOD theo preset, camera xa, lấp đầy sân để đo).
import { describe, expect, it } from 'vitest';
import { ACTION_DT, ActionSim, HEV_HIT, HEV_SPAWN, HordeSim, SEA_ALIVE_MAX, hordeAutopilot, type ActionInput } from '@dtl/shared';
import { actionPlan, HORDE_REF_GEAR, hordePlan, refBuild } from '@dtl/content/idle-build';
import { readFlags } from '../../base/flags';
import { hordeLod, pickLod } from './crowdLod';
import { FOLLOW, FollowCam, followPose } from './followCam';
import { FILL_MUL, fillHorde, foldBites, LiveSource, type CastAim } from './liveSource';

const build = () => refBuild('kiem_tu', 8, HORDE_REF_GEAR);
const horde = (seed = 7) => hordePlan(build(), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed })!;
const idle: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };

describe('Biển Quái H2: nguồn trận sống', () => {
  it('kế hoạch bầy quái chạy HordeSim; kế hoạch chơi tay thường vẫn là ActionSim (không có phần bầy)', () => {
    const h = new LiveSource(horde(), () => idle);
    expect(h.sim).toBeInstanceOf(HordeSim);
    expect(h.horde).toBe(h.sim);
    const a = new LiveSource(actionPlan(build(), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 7 })!, () => idle);
    expect(a.horde).toBeNull();
    expect(a.sim).toBeInstanceOf(ActionSim);
    expect(a.sim).not.toBeInstanceOf(HordeSim);
  });

  it('onHordeStep gọi đúng một lần mỗi bước và thấy sự kiện của bước đó (sinh, trúng đòn)', () => {
    const src: LiveSource = new LiveSource(horde(), (): ActionInput => hordeAutopilot(src.horde!));
    let calls = 0;
    let spawns = 0;
    let hits = 0;
    src.onHordeStep = (sim) => {
      calls++;
      const ev = sim.events;
      for (let i = 0; i < ev.n; i++) {
        if (ev.kind[i] === HEV_SPAWN) spawns++;
        else if (ev.kind[i] === HEV_HIT) hits++;
      }
    };
    for (let i = 0; i < 30 * 12; i++) src.advance(ACTION_DT);
    expect(calls).toBe(src.steps);
    expect(spawns).toBeGreaterThan(20);
    expect(hits).toBeGreaterThan(0);
    // số quái lính đã sinh = đang sống + đã hạ (tinh anh chưa tới ở 12 giây đầu)
    expect(spawns).toBe(src.horde!.minions() + src.sim.summary.kills);
  });

  it('cue ra chiêu nhắm quái lính (target −1) mang điểm ngắm nằm trong sân; cắn lên người chơi là cue trúng đòn src −1', () => {
    // H5: cú cắn giữ phần lẻ (không sàn 1), build cấp 8 gần như không mất máu ở Ải đầu → đo cú cắn bằng nhân vật cấp 1 đứng yên
    const weak = hordePlan(refBuild('kiem_tu', 1, HORDE_REF_GEAR), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 3 })!;
    const src = new LiveSource(weak, () => idle);
    const aims: CastAim[] = [];
    let bites = 0;
    const A = src.plan.arena;
    for (let i = 0; i < 30 * 25 && !src.ended; i++) {
      for (const c of src.advance(ACTION_DT)) {
        if (c.k === 'cast' && c.idx === 0 && c.target < 0) aims.push(c as CastAim);
        if (c.k === 'hit' && c.dst === 0 && c.src < 0) bites++;
      }
    }
    expect(aims.length).toBeGreaterThan(0);
    for (const a of aims) {
      expect(a.ax).toBeDefined();
      expect(Math.abs(a.ax! - A.cx)).toBeLessThanOrEqual(A.half + 1e-3);
      expect(Math.abs(a.az! - A.cz)).toBeLessThanOrEqual(A.half + 1e-3);
    }
    expect(bites).toBeGreaterThan(0);
  });

  it('foldBites gộp các cú cắn của một khung thành một cue (tổng sát thương giữ nguyên), không đụng cue khác', () => {
    const hit = (src: number, dst: number, v: number) => ({ k: 'hit', t: 0, src, dst, v, crit: false, tier: 0 }) as unknown as Parameters<typeof foldBites>[0][number];
    const cues = [hit(-1, 0, 3), hit(0, 5, 40), hit(-1, 0, 4), { k: 'wave', t: 0, n: 2 } as unknown as Parameters<typeof foldBites>[0][number], hit(-1, 0, 5), hit(4, 0, 9)];
    foldBites(cues);
    expect(cues.map((c) => (c.k === 'hit' ? [c.src, c.dst, c.v] : c.k))).toEqual([[-1, 0, 12], [0, 5, 40], 'wave', [4, 0, 9]]);
  });

  it('fillHorde: mọi lượt thủy triều sinh từ giây 0 và trần sống = n, nên sân đầy n con rồi giữ nguyên trong lúc còn quái', () => {
    const p = fillHorde(horde(), 150);
    expect(p.horde.aliveMax).toBe(150);
    expect(p.horde.tides.every((t) => t.fromSec === 0 && t.toSec === 0)).toBe(true);
    expect(p.horde.tides.map((t) => t.count)).toEqual(horde().horde.tides.map((t) => t.count * FILL_MUL));
    expect(fillHorde(horde(), 0).horde.aliveMax).toBe(SEA_ALIVE_MAX.desktop);
    const src = new LiveSource(p, () => idle);
    for (let i = 0; i < 30; i++) src.advance(ACTION_DT);
    expect(src.horde!.minions()).toBe(150);
  });
});

describe('Biển Quái H2: cờ URL, LOD, camera xa', () => {
  it('?play=horde bật Biển Quái trên sân khấu chơi tay (cả ở Diễn Võ); phát lại và trang xem thì không', () => {
    expect(readFlags('?play=horde')).toMatchObject({ horde: true, play: 'action' });
    expect(readFlags('').horde).toBe(false);
    expect(readFlags('?play=action').horde).toBe(false);
    expect(readFlags('?play=horde&lab=skl_x')).toMatchObject({ horde: false, play: 'idle' });
    expect(readFlags('?play=horde&ui=idle')).toMatchObject({ horde: false, play: 'idle' });
    expect(readFlags('?play=horde&pvp=1').horde).toBe(false);
    expect(readFlags('?play=horde&hordeFill=300').hordeFill).toBe(300);
    expect(readFlags('?play=horde&hordeFill=9999').hordeFill).toBe(480);
    expect(readFlags('?play=action&hordeFill=300').hordeFill).toBe(0);
  });

  it('?zoom= kẹp 0,5–3 (ngoài khoảng = 1) và nhân khoảng cách camera bám theo', () => {
    expect(readFlags('').zoom).toBe(1);
    expect(readFlags('?zoom=1.6').zoom).toBe(1.6);
    expect(readFlags('?zoom=9').zoom).toBe(1);
    expect(readFlags('?zoom=abc').zoom).toBe(1);
    const t = { x: 0, z: 0, yaw: 0, moving: false };
    expect(followPose(t, 1, 16 / 9, 1.5).dist).toBeCloseTo(FOLLOW.dist * 1.5, 6);
    expect(followPose(t).dist).toBeCloseTo(FOLLOW.dist, 6);
    const cam = new FollowCam();
    cam.far = 2;
    cam.snap(t);
    expect(cam.pose.dist).toBeCloseTo(FOLLOW.dist * 2, 6);
    for (let i = 0; i < 120; i++) cam.update(1 / 60, t);
    expect(cam.pose.dist).toBeCloseTo(FOLLOW.dist * 2, 3);
  });

  it('LOD của bầy theo preset: thấp/di động hoặc trên 400 con dùng mức 2, còn lại mức 1; chọn mức có thật gần nhất', () => {
    expect(hordeLod(false, 300)).toBe(1);
    expect(hordeLod(true, 150)).toBe(2);
    expect(hordeLod(false, 401)).toBe(2);
    expect(pickLod([0, 1], 2)).toBe(1);
    expect(pickLod([], 1)).toBe(0);
  });
});
