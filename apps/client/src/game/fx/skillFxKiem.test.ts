import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { SkillFx } from './skillFx';
import type { FxRunnerEnv } from './fxTimeline';
import type { Vfx } from './vfx';

/** Review #1231: timeline `__kiem` (chiêu cuối) dài tới ~2,6 s phải sống sót sau `end` của pose (1 s) và sau windup kế tiếp của cùng người. */
describe('SkillFx: timeline kiem tách khỏi vòng đời đòn', () => {
  const calls: { id: string; at: number; sid: string }[] = [];
  let now = 0;
  const swarms: unknown[] = [];
  const ctxs: { marks?: number; kiemY?: number }[] = [];
  const vfx = { kiem: (skill: string, c: { marks?: number; kiemY?: number }) => (swarms.push(skill), ctxs.push(c)), pool: { live: 0 } } as unknown as Vfx;
  let kiemState: { marks: number; kiemY: number } | null = null;
  /** Sid mà `kiemOf` được hỏi (engine thật tra `fxKiem` theo sid: khóa giả `~mon<N>` luôn ra null, #C76). */
  const kiemAsked: string[] = [];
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
      soundRate: (id: string, _g: number, sid: string) => calls.push({ id, at: now, sid }),
      sound: (id: string, _g: number, sid: string) => calls.push({ id, at: now, sid }),
      areaOf: () => null,
      originOf: () => null,
      kiemOf: (sid: string) => (kiemAsked.push(sid), sid === 'me' ? kiemState : null),
      variantOf: () => undefined,
    } satisfies Omit<FxRunnerEnv, 'camera'>,
  };
  const ev = (kind: string, t: number, skill = 'skl_van_kiem_quy_tong') => ({ kind, skill, combo: -1, index: 0, t }) as never;
  const run = (fx: SkillFx, until: number) => {
    for (; now < until; now += 1 / 60) fx.runner.update(1 / 60);
  };

  {
    it('sự kiện 1,67 s vẫn phát dù có end ở 1 s và windup mới', () => {
      expect(FX_TIMELINE.get('skl_van_kiem_quy_tong__kiem')).toBeDefined();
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
      expect(swarms[0]).toBe('van_kiem_quy_tong');
      expect(calls.some((c) => c.id === 'impact' && c.at > 1.5)).toBe(true);
      // âm thanh phải đi theo sid THẬT của người ra chiêu (khóa giả `~mon<N>` của startAt làm `soundRate` im lặng ở engine thật)
      expect(calls.length).toBeGreaterThan(3);
      expect(calls.every((c) => c.sid === 'me')).toBe(true);
      });
  }

  // Review #1249: chiêu lướt (`kind: dash`) đi đường S.FX, `handle` loại windup của chúng → phải phát qua `startKiem`.
  for (const id of ['skl_nghich_kiem_chuyen_phong', 'skl_kiem_anh_bo']) {
    it(`startKiem(${id}) phát timeline __kiem đúng khóa, âm theo sid thật`, () => {
      calls.length = 0;
      swarms.length = 0;
      now = 0;
      const fx = new SkillFx(vfx, env as never);
      expect(fx.startKiem('me', id)).toBe(true);
      run(fx, 2);
      expect(swarms[0]).toBe(id.replace(/^skl_/, ''));
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.every((c) => c.sid === 'me')).toBe(true);
    });
  }
  it('hasKiem: true cho hai chiêu lướt (đường S.FX bỏ timeline lướt cũ), false khi không có timeline __kiem', () => {
    const fx = new SkillFx(vfx, env as never);
    expect(fx.hasKiem('skl_kiem_anh_bo')).toBe(true);
    expect(fx.hasKiem('skl_nghich_kiem_chuyen_phong')).toBe(true);
    expect(fx.hasKiem('skl_khong_co')).toBe(false);
  });
  it('KiemCtx nhận Kiếm Ấn/Kiếm Ý của người ra chiêu (Truy Hồn thêm kiếm, Vạn Kiếm thêm dòng); không biết thì bỏ trống', () => {
    for (const [state, want] of [
      [{ marks: 3, kiemY: 5 }, { marks: 3, kiemY: 5 }],
      [null, { marks: undefined, kiemY: undefined }],
    ] as const) {
      kiemState = state;
      ctxs.length = 0;
      now = 0;
      const fx = new SkillFx(vfx, env as never);
      fx.handle('me', ev('windup', 0, 'skl_phi_kiem_truy_hon'));
      run(fx, 2);
      expect(ctxs.length).toBeGreaterThan(0);
      expect({ marks: ctxs[0]!.marks, kiemY: ctxs[0]!.kiemY }).toEqual(want);
    }
    kiemState = null;
  });
  // #C76: Lôi Đình Nhất Kiếm (kích theo S.FX → `startKiem`) thêm thiên lôi theo Kiếm Ý đã tiêu; phải tra theo sid thật, không theo khóa `~mon<N>`.
  it('startKiem(Lôi Đình Nhất Kiếm) nhận Kiếm Ý của sid thật', () => {
    for (const [state, want] of [
      [{ marks: 0, kiemY: 5 }, 5],
      [{ marks: 2, kiemY: 0 }, 0],
      [null, undefined],
    ] as const) {
      kiemState = state;
      ctxs.length = 0;
      kiemAsked.length = 0;
      now = 0;
      const fx = new SkillFx(vfx, env as never);
      expect(fx.startKiem('me', 'skl_loi_dinh_nhat_kiem')).toBe(true);
      run(fx, 2);
      expect(ctxs.length).toBeGreaterThan(0);
      expect(ctxs[0]!.kiemY).toBe(want);
      expect(kiemAsked.length).toBeGreaterThan(0);
      expect(kiemAsked.every((s) => s === 'me')).toBe(true);
    }
    kiemState = null;
  });
  it('chiêu của người khác tra trạng thái của chính họ (không lấy Kiếm Ấn của mình)', () => {
    kiemState = { marks: 3, kiemY: 5 };
    ctxs.length = 0;
    kiemAsked.length = 0;
    now = 0;
    const fx = new SkillFx(vfx, env as never);
    fx.handle('other', ev('windup', 0, 'skl_phi_kiem_truy_hon'));
    run(fx, 2);
    expect(ctxs.length).toBeGreaterThan(0);
    expect(ctxs[0]!.marks).toBeUndefined();
    expect(kiemAsked.every((s) => s === 'other')).toBe(true);
    kiemState = null;
  });
  it('startKiem trả false khi chiêu không có timeline __kiem', () => {
    const fx = new SkillFx(vfx, env as never);
    expect(fx.startKiem('me', 'skl_khong_co')).toBe(false);
  });
});
