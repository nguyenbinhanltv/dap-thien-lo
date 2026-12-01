import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { AnimBench, MARKS, SCRUB_STEP, clampT } from './anim';
import type { Game } from '../engine';

/** Model giả có mixer thật của three để thử tua/ép clip không cần GPU. */
function fakeGame() {
  const root = new THREE.Object3D();
  const mixer = new THREE.AnimationMixer(root);
  const mk = (name: string, dur: number) => new THREE.AnimationClip(name, dur, [new THREE.NumberKeyframeTrack('.position[x]', [0, dur], [0, 10])]);
  const clips = new Map([['b', mk('b', 2)], ['a', mk('a', 1)]]);
  const hook: { pre: (() => void) | null } = { pre: null };
  const model = { labAnim: () => ({ mixer, rig: root, clips, hook }), playClip: (n: string) => clips.has(n) };
  const eng = { sid: 'me', ents: { players: new Map([['me', { model }]]), monsters: new Map() } } as unknown as Game;
  return { eng, root, mixer, hook, bench: new AnimBench(eng) };
}

describe('AnimBench', () => {
  it('liệt kê clip theo tên', () => {
    const { bench } = fakeGame();
    expect(bench.clips().map((c) => c.name)).toEqual(['a', 'b']);
  });
  it('ép clip: đứng đúng mốc, mixer cập nhật ra đúng giá trị; thả thì bỏ móc', () => {
    const { bench, hook, mixer, root } = fakeGame();
    expect(bench.hold('b', 1)).toBe(true);
    expect(hook.pre).not.toBeNull();
    hook.pre!();
    mixer.update(0);
    expect(root.position.x).toBeCloseTo(5, 3);
    bench.release();
    expect(hook.pre).toBeNull();
  });
  it('nudge dịch một khung, mark nhảy theo tỉ lệ, không vượt độ dài', () => {
    const { bench } = fakeGame();
    bench.hold('a', 0.5);
    bench.nudge(3);
    expect(bench.state()!.t).toBeCloseTo(0.5 + 3 * SCRUB_STEP, 6);
    bench.mark(1);
    expect(bench.state()!.t).toBe(1);
    bench.nudge(100);
    expect(bench.state()!.t).toBe(1);
    bench.nudge(-1000);
    expect(bench.state()!.t).toBe(0);
    expect([...MARKS]).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
  it('clip không có thì trả false; clampT kẹp', () => {
    const { bench } = fakeGame();
    expect(bench.hold('khong_co')).toBe(false);
    expect(clampT(-1, 2)).toBe(0);
    expect(clampT(5, 2)).toBe(2);
  });
  it('quái chưa có thì không soi được', () => {
    const { bench } = fakeGame();
    bench.setSubject('foe');
    expect(bench.ok).toBe(false);
    expect(bench.clips()).toEqual([]);
  });
});
