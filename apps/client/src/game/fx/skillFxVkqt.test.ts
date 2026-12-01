import { describe, expect, it } from 'vitest';
import { FLAGS } from '../../base/flags';
import { FX_TIMELINE } from '@dtl/content';
import { SkillFx } from './skillFx';
import type { FxRunnerEnv } from './fxTimeline';
import type { Vfx } from './vfx';

/** Review #1231: timeline `__vkqt_*` dài tới ~2,6 s phải sống sót sau `end` của pose (1 s) và sau windup kế tiếp của cùng người. */
describe('SkillFx: timeline vkqt tách khỏi vòng đời đòn', () => {
  const calls: { id: string; at: number }[] = [];
  let now = 0;
  const swarms: unknown[] = [];
  const vfx = { swarm: (o: unknown) => swarms.push(o) } as unknown as Vfx;
  const actor = { x: 0, y: 0, z: 0, yaw: 0, fl: 0, lv: 30, speed: 0, model: {} };
  const env = {
    player: () => actor,
    mySid: () => 'me',
    myMethod: () => 'lac_kiem_quyet',
    camera: () => ({ position: { x: 0, y: 8, z: 12 } }),
    fx: {
      targetOf: () => ({ x: 0, y: 0, z: 8, chest: 1 }),
      quality: () => 'high',
      hitStopOn: () => false,
      shake: () => {},
      flash: () => {},
      impact: () => {},
      impactOn: () => false,
      staticOn: () => false,
      hostile: () => false,
      camPull: () => {},
      camFov: () => {},
      slowmo: () => {},
      vignette: () => {},
      soundRate: (id: string) => calls.push({ id, at: now }),
      sound: (id: string) => calls.push({ id, at: now }),
      areaOf: () => null,
      originOf: () => null,
      variantOf: () => undefined,
    } satisfies Omit<FxRunnerEnv, 'camera'>,
  };
  const ev = (kind: string, t: number, skill = 'skl_van_kiem_quy_tong') => ({ kind, skill, combo: -1, index: 0, t }) as never;
  const run = (fx: SkillFx, until: number) => {
    for (; now < until; now += 1 / 60) fx.runner.update(1 / 60);
  };

  for (const variant of ['gemini', 'ink'] as const) {
    it(`${variant}: sự kiện 2,55 s vẫn phát dù có end ở 1 s và windup mới`, () => {
      (FLAGS as { vkqt: string | null }).vkqt = variant;
      expect(FX_TIMELINE.get(`skl_van_kiem_quy_tong__vkqt_${variant}`)).toBeDefined();
      calls.length = 0;
      swarms.length = 0;
      now = 0;
      const fx = new SkillFx(vfx, env as never);
      fx.handle('me', ev('windup', 0));
      run(fx, 1);
      fx.handle('me', ev('end', 1)); // pose van_kiem hết ở ~1 s
      fx.runner.drop('me'); // đòn thường kế tiếp của cùng người: `FxRunner.start` gọi `drop(sid)` trước khi nhận đòn mới
      run(fx, 3);
      expect(swarms.length).toBeGreaterThanOrEqual(1);
      expect(calls.some((c) => c.id === 'impact' && c.at > 2.4)).toBe(true);
      (FLAGS as { vkqt: string | null }).vkqt = null;
    });
  }
});
