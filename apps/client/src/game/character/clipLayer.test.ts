// #C58: clip một lần của người chơi (chiêu kt, vào sân, trúng đòn) chồng theo phần thân, chân chạy tiếp khi đang đi.
import { describe, expect, it } from 'vitest';
import { POSES, POSE } from '@dtl/content';
import type { PoseVec } from '@dtl/shared';
import { bakePose, IkRig, maskClip, maskedPair, probeClip } from './ikpose';
import { buildMixamoFixture } from './mixamoFixture';
import { bakePoseLibrary } from './poseLib';
import { SkinnedCharacter } from './skinned';
import type { AnimState } from './view';

const dist = (a: PoseVec, b: PoseVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const STILL: AnimState = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };
const RUN: AnimState = { ...STILL, speed: 6 };
const RUN_FOOT_R: PoseVec = [-0.1, 0.05, 0.3];
const CAST_FOOT_R: PoseVec = [-0.3, 0, -0.15]; // khác hẳn chân của clip chạy

function makeChar(layered = true) {
  const scene = buildMixamoFixture({ mesh: true });
  const rig = IkRig.from(scene)!;
  const lib = layered ? bakePoseLibrary(scene, POSES) : null;
  if (lib) for (const p of POSES) lib.get(p.id);
  const idle = bakePose({ id: 'idle', duration: 1, loop: true, keys: [{ t: 0, handR: [-0.25, -0.05, 0.02], handL: [0.25, -0.05, 0.02] }] }, rig, {
    name: 'idle',
  });
  const run = bakePose(
    { id: 'run', duration: 1, loop: true, keys: [{ t: 0, footR: RUN_FOOT_R, footL: [0.1, 0, -0.3], handR: [-0.3, -0.1, -0.15], handL: [0.3, -0.1, 0.15] }] },
    rig,
    { name: 'run' },
  );
  // clip chiêu toàn thân 1,5 s: tấn bộ rộng, tay phải giơ cao về trước
  const cast = bakePose(
    { id: 'kt_test', duration: 1.5, loop: false, keys: [{ t: 0, footR: CAST_FOOT_R, footL: [0.3, 0, 0.2], handR: [-0.1, 0.45, 0.35], handL: [0.3, 0.1, 0.2] }] },
    rig,
    { name: 'pose_kt_test' },
  );
  // trúng đòn dài 2 s như `hit_light` của Tripo
  const hit = bakePose({ id: 'hit', duration: 2, loop: false, keys: [{ t: 0, footR: [-0.1, 0, -0.2], handR: [-0.3, 0.2, -0.2], handL: [0.3, 0.2, -0.2] }] }, rig, {
    name: 'hit_light',
  });
  const ch = new SkinnedCharacter({
    scene,
    clips: [idle, run, cast, hit],
    clipMap: { idle: 'idle', run: 'run', hit: 'hit_light' },
    height: 1.75,
    refSpeed: 5,
    ...(lib ? { poses: lib, ground: 'biped' as const } : {}),
  });
  return { ch, rig, cast, hit };
}

const step = (ch: SkinnedCharacter, a: AnimState, secs: number) => {
  for (let t = 0; t < secs - 1e-9; t += 1 / 60) ch.update(1 / 60, a);
};
const handR = (rig: IkRig) => rig.probe().handLFromShoulder;

describe('maskedPair', () => {
  it('chia track thân trên / thân dưới như maskClip, lọc một lần cho mỗi clip', () => {
    const rig = IkRig.from(buildMixamoFixture())!;
    const clip = bakePose(POSE.get('kiem_khi_tram')!, rig);
    const p = maskedPair(clip, rig);
    expect(maskedPair(clip, rig)).toBe(p);
    expect(p.upper.tracks.map((t) => t.name)).toEqual(maskClip(clip, rig, 'upper').tracks.map((t) => t.name));
    expect(p.upper.tracks.length + p.lower.tracks.length).toBe(clip.tracks.length);
    expect(p.lower.tracks.some((t) => t.name.endsWith('.position'))).toBe(true);
  });
});

describe('clip chồng theo phần thân (#C58)', () => {
  it('đứng yên: clip chiêu chạy cả người như trước', () => {
    const { ch, rig, cast } = makeChar();
    step(ch, STILL, 0.3);
    expect(ch.playClip('pose_kt_test', 1, { cast: true })).toBe(true);
    step(ch, STILL, 0.5);
    // đọc rig trước: `probeClip` dùng chính rig này rồi trả về tư thế nghỉ
    const got = rig.probe();
    const want = probeClip(rig, cast, 0.5);
    expect(dist(got.footR, want.footR)).toBeLessThan(0.03);
    expect(dist(got.handR, want.handR)).toBeLessThan(0.03);
    ch.dispose();
  });

  it('đang chạy: thân trên ra chiêu, chân vẫn theo clip chạy (không trượt trong tư thế ra chiêu)', () => {
    const { ch, rig, cast } = makeChar();
    step(ch, RUN, 0.4);
    const runFoot = rig.probe().footR;
    expect(ch.playClip('pose_kt_test', 1, { cast: true })).toBe(true);
    step(ch, RUN, 0.5);
    expect(ch.state).toBe('run');
    expect(ch.actionOf('run')?.getEffectiveWeight()).toBeGreaterThan(0.9);
    expect(dist(rig.probe().footR, runFoot)).toBeLessThan(0.02);
    const hand = Math.hypot(...handR(rig));
    const want = probeClip(rig, maskedPair(cast, rig).upper, 0.5);
    expect(Math.abs(hand - Math.hypot(...want.handLFromShoulder))).toBeLessThan(0.03);
    // dừng giữa chừng: chân về theo clip chiêu
    step(ch, STILL, 0.4);
    const stopFoot = rig.probe().footR;
    const castFoot = probeClip(rig, cast, 0.9).footR;
    expect(dist(stopFoot, castFoot)).toBeLessThan(0.03);
    // hết clip thì về nền
    step(ch, STILL, 0.8);
    expect(dist(rig.probe().footR, castFoot)).toBeGreaterThan(0.1);
    ch.dispose();
  });

  it('clip phụ (vào sân / thắng): đang chạy thì bỏ; đi lại giữa chừng thì nhường', () => {
    const { ch, rig, cast } = makeChar();
    step(ch, RUN, 0.3);
    const runFoot = rig.probe().footR;
    expect(ch.playClip('pose_kt_test')).toBe(false);
    step(ch, STILL, 0.5);
    expect(ch.playClip('pose_kt_test')).toBe(true);
    step(ch, STILL, 0.3);
    const standFoot = rig.probe().footR;
    const castFoot = probeClip(rig, cast, 0.3).footR;
    expect(dist(standFoot, castFoot)).toBeLessThan(0.03);
    step(ch, RUN, 0.4);
    expect(dist(rig.probe().footR, runFoot)).toBeLessThan(0.02);
    ch.dispose();
  });

  it('trúng đòn lúc chạy: giật thân trên ngắn, chân chạy tiếp, bị đánh dồn không phát lại', () => {
    const { ch, rig } = makeChar();
    step(ch, RUN, 0.4);
    const runFoot = rig.probe().footR;
    ch.hitReact({});
    step(ch, RUN, 0.1);
    expect(ch.state).toBe('run');
    expect(dist(rig.probe().footR, runFoot)).toBeLessThan(0.02);
    const t0 = (ch as unknown as { layer: { age: number } }).layer.age;
    ch.hitReact({});
    step(ch, RUN, 0.05);
    expect((ch as unknown as { layer: { age: number } }).layer.age).toBeGreaterThan(t0);
    step(ch, RUN, 0.4);
    expect((ch as unknown as { layer: unknown }).layer).toBeNull();
    ch.dispose();
  });

  it('trúng đòn lúc đứng: toàn thân nhưng cắt ngắn (clip 2 s), đi lại thì nhả ngay', () => {
    const { ch } = makeChar();
    step(ch, STILL, 0.3);
    ch.hitReact({});
    step(ch, STILL, 0.1);
    expect(ch.state).toBe('hit');
    const t1 = ch.actionOf('hit_light')!.time;
    expect(t1).toBeGreaterThan(0);
    ch.hitReact({});
    step(ch, STILL, 0.02);
    expect(ch.actionOf('hit_light')!.time).toBeGreaterThanOrEqual(t1);
    step(ch, STILL, 0.9);
    expect(ch.state).not.toBe('hit');
    ch.hitReact({});
    step(ch, STILL, 0.1);
    expect(ch.state).toBe('hit');
    step(ch, RUN, 0.05);
    expect(ch.state).toBe('run');
    ch.dispose();
  });

  it('chiêu đang chồng: trúng đòn không cắt ngang', () => {
    const { ch } = makeChar();
    step(ch, RUN, 0.3);
    ch.playClip('pose_kt_test', 1, { cast: true });
    step(ch, RUN, 0.1);
    ch.hitReact({});
    step(ch, RUN, 0.1);
    expect((ch as unknown as { layer: { kind: string } }).layer.kind).toBe('cast');
    ch.dispose();
  });

  it('model không có thư viện pose: vẫn đường cũ (clip toàn thân thay nền)', () => {
    const { ch } = makeChar(false);
    step(ch, RUN, 0.3);
    expect(ch.playClip('pose_kt_test')).toBe(true);
    expect(ch.state).toBe('attack');
    ch.dispose();
  });
});
