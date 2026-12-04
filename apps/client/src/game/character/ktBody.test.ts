import { describe, expect, it } from 'vitest';
import { BODY_CLIPS, castBody, KT_LUNGE, lungeBody, runBody, RUN_LEAN, RUN_LEAN_BONES, spinBody, thumpBody, ultBody, ULT_BODY } from './ktBody';

describe('ktBody', () => {
  it('ult: đứng yên trước pha xoay, trọn một vòng khi vào khung khựng, bật lùi tại nhát giáng rồi về', () => {
    expect(ultBody(0)).toEqual({ spin: 0, fwd: 0, lift: 0 });
    expect(ultBody(ULT_BODY.spinFrom).spin).toBeCloseTo(0, 6);
    expect(ultBody(ULT_BODY.spinTo).spin).toBeCloseTo(Math.PI * 2, 6);
    const mid = ultBody((ULT_BODY.spinFrom + ULT_BODY.spinTo) / 2).spin;
    expect(mid).toBeGreaterThan(Math.PI * 0.8);
    expect(mid).toBeLessThan(Math.PI * 1.2);
    expect(ultBody(ULT_BODY.hit - 0.01).fwd).toBe(0);
    expect(ultBody(ULT_BODY.hit + 0.1).fwd).toBeLessThan(-0.5);
    expect(ultBody(ULT_BODY.recoilOut).fwd).toBeCloseTo(0, 6);
    expect(ultBody(ULT_BODY.end).fwd).toBeCloseTo(0, 6);
    for (let u = 0; u <= ULT_BODY.end; u += 0.02) expect(Number.isFinite(ultBody(u).spin + ultBody(u).fwd + ultBody(u).lift)).toBe(true);
  });
  it('phi kiếm: ngả sau nhẹ quanh mốc ra chiêu rồi hồi', () => {
    expect(castBody(0).fwd).toBeCloseTo(0, 9);
    expect(castBody(0.46).fwd).toBeLessThan(-0.08);
    expect(Math.abs(castBody(1).fwd)).toBeLessThan(0.01);
  });
  it('xoay trọn vòng êm hai đầu; sét: nảy một nhịp rồi hạ', () => {
    expect(spinBody(0, 0.3, 1.3).spin).toBe(0);
    expect(spinBody(1.3, 0.3, 1.3).spin).toBeCloseTo(Math.PI * 2, 6);
    expect(spinBody(5, 0.3, 1.3, 2).spin).toBeCloseTo(Math.PI * 4, 6);
    expect(thumpBody(1.0, 1.3).lift).toBe(0);
    expect(thumpBody(1.36, 1.3).lift).toBeGreaterThan(0.05);
    expect(thumpBody(2.0, 1.3).lift).toBeCloseTo(0, 6);
  });
  it('mọi clip có lớp thân đều hữu hạn trong [0, end]', () => {
    for (const [name, c] of Object.entries(BODY_CLIPS))
      for (let u = 0; u <= c.end; u += 0.05) {
        const o = c.fn(u);
        expect(Number.isFinite(o.spin + o.fwd + o.lift), `${name}@${u}`).toBe(true);
      }
  });
  it('chạy: nghiêng tỉ lệ tốc độ, đứng yên không nghiêng', () => {
    expect(runBody(0)).toEqual({ lean: 0 });
    expect(runBody(1).lean).toBeCloseTo(RUN_LEAN, 9);
    expect(runBody(5).lean).toBe(runBody(1).lean);
    expect(RUN_LEAN_BONES.reduce((s, [, w]) => s + w, 0)).toBeCloseTo(1, 9);
  });
  it('đòn thường: lao tới tới khung trúng rồi trôi về; đòn sau lao xa hơn', () => {
    const L = KT_LUNGE.phi_kiem_3!;
    expect(lungeBody(-0.2, 0.26, L).fwd).toBeCloseTo(0, 9);
    expect(lungeBody(0.26, 0.26, L).fwd).toBeCloseTo(L, 6);
    expect(lungeBody(0.9, 0.26, L).fwd).toBeCloseTo(0, 6);
    expect(KT_LUNGE.phi_kiem_2!).toBeGreaterThan(KT_LUNGE.phi_kiem!);
    expect(L).toBeGreaterThan(KT_LUNGE.phi_kiem_2!);
  });
});
