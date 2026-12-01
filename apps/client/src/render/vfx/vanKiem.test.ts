import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { fxDrawCount, validateFxTimeline, FX_SWARM_DRAWS, type FxEvent, type FxTimeline } from '@dtl/shared';
import { VK_SWORDS, VK_T, VK_TOTAL, VanKiemFx, fanYawFor, vkLayout } from './vanKiem';

const actor = { x: 0, y: 0, z: 0, yaw: 0 };

describe('vkLayout (bố cục bầy kiếm)', () => {
  it('cùng seed thì cùng chỗ, khác seed thì khác', () => {
    expect(vkLayout(7, 50, 10)).toEqual(vkLayout(7, 50, 10));
    expect(vkLayout(7, 50, 10)[3]).not.toEqual(vkLayout(8, 50, 10)[3]);
  });
  it('mốc giờ đúng bốn pha: hiện → bay → trúng → tan; điểm rơi nằm trong vùng chiêu', () => {
    const lay = vkLayout(1, VK_SWORDS, 10);
    expect(lay).toHaveLength(200);
    for (const s of lay) {
      expect(s.spawn).toBeGreaterThanOrEqual(0.55);
      expect(s.spawn).toBeLessThan(1.6);
      expect(s.launch).toBeGreaterThanOrEqual(1.58);
      expect(s.launch).toBeLessThanOrEqual(2.58);
      expect(s.launch + s.flight).toBeGreaterThan(s.launch);
      expect(s.dissolve).toBeGreaterThan(s.launch + s.flight);
      expect(s.dissolve + 0.65).toBeLessThanOrEqual(VK_TOTAL);
      expect(Math.hypot(s.tx, s.tz)).toBeLessThanOrEqual(10 * 0.85 + 1e-6);
    }
  });
  it('tỉ lệ kiếm màu phụ theo tham số (mực chỉ điểm ít vàng)', () => {
    const k = (r: number) => vkLayout(5, 200, 10, r).filter((s) => s.secondary).length;
    expect(k(0.1)).toBeLessThan(k(0.28));
  });
});

describe('fanYawFor', () => {
  it('không có camera: sau lưng; có camera: lệch 60° sang trái màn hình', () => {
    expect(fanYawFor(0, actor)).toBeCloseTo(Math.PI);
    // camera ở +z nhìn về -z: phải màn hình = +x; vòm phải nằm về phía -x
    const y = fanYawFor(Math.PI, actor, { x: 0, z: 12 });
    expect(Math.sin(y)).toBeLessThan(-0.5);
  });
});

describe('timeline vkqt', () => {
  const tls = ['gemini', 'ink'].map((v) => FX_TIMELINE.get(`skl_van_kiem_quy_tong__vkqt_${v}`)!);
  it('có hai bản, hợp lệ, một bầy mỗi bản, ngoại lệ thời lượng > 4 s', () => {
    for (const tl of tls) {
      expect(tl).toBeDefined();
      expect(validateFxTimeline(tl as FxTimeline, () => true)).toEqual([]);
      const sw = tl.events.filter((e: FxEvent) => e.type === 'swarm');
      expect(sw).toHaveLength(1);
      expect(sw[0]).toMatchObject({ dur: 5.5, n: 200 });
      expect(fxDrawCount(tl.events)).toBe(FX_SWARM_DRAWS);
    }
  });
  it('validate chặn dur quá 6 s, n sai, nhiều hơn một bầy', () => {
    const base = tls[0]!;
    const bad = (ev: Partial<FxEvent> & Record<string, unknown>): FxTimeline => ({ ...base, events: [...base.events, { type: 'swarm', variant: 'ink', t: 0, from: 'start', dur: 5, ...ev } as FxEvent] });
    expect(validateFxTimeline(bad({ dur: 7 }), () => true).join()).toMatch(/swarm dur/);
    expect(validateFxTimeline(bad({ n: 300 }), () => true).join()).toMatch(/swarm n/);
    expect(validateFxTimeline(bad({}), () => true).join()).toMatch(/swarm > 1/);
  });
});

describe('VanKiemFx vòng đời', () => {
  for (const ink of [false, true]) {
    it(`${ink ? 'ink' : 'gemini'}: chạy hết 4 pha rồi trả sạch pool, phát lại không rò`, () => {
      const fx = new VanKiemFx(ink);
      for (let round = 0; round < 3; round++) {
        fx.play({ variant: ink ? 'ink' : 'gemini', actor, cx: 0, cz: 8, r: 10, seed: 3 + round });
        let peak = 0;
        let sawGiant = false;
        for (let t = 0; t < VK_TOTAL + 2.5; t += 1 / 60) {
          fx.update(1 / 60);
          const st = fx.stats();
          peak = Math.max(peak, st.swords);
          if (t > VK_T.giantFall && t < VK_T.giantFade) sawGiant ||= st.draws >= 7;
          // pool không vượt sức chứa
          expect(st.swords).toBeLessThanOrEqual(VK_SWORDS);
          expect(st.draws).toBeLessThanOrEqual(7);
        }
        expect(peak).toBe(200);
        expect(sawGiant).toBe(true);
        expect(fx.stats()).toMatchObject({ active: false, swords: 0, trails: 0, rings: 0, sparks: 0, draws: 0 });
      }
    });
  }
  it('chiêu mới thay trận đang chạy; clear() dọn ngay', () => {
    const fx = new VanKiemFx();
    fx.play({ variant: 'gemini', actor, cx: 0, cz: 8, r: 10, seed: 1, n: 100 });
    for (let i = 0; i < 150; i++) fx.update(1 / 60);
    expect(fx.stats().swords).toBe(100);
    fx.play({ variant: 'gemini', actor, cx: 0, cz: 8, r: 10, seed: 2, n: 50 });
    fx.update(1 / 60);
    expect(fx.stats().swords).toBe(50);
    fx.clear();
    expect(fx.stats()).toMatchObject({ active: false, swords: 0, rings: 0, sparks: 0, draws: 0 });
  });
});
