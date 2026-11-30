import { describe, expect, it } from 'vitest';
import { SWEEP_HOLD, SWEEP_MS, SWEEP_WIPE, sweepKeyframes, sweepPath, sweepShift, sweepYAt } from './inkSweep';

describe('nét cọ quét khung khi ra tuyệt chiêu', () => {
  it('đường nét đi xuyên khung: hai đầu ngoài mép trái/phải, đi lên dần về bên phải', () => {
    const p = sweepPath(1000, 500);
    expect(p[0]![0]).toBeLessThan(0);
    expect(p[p.length - 1]![0]).toBeGreaterThan(1000);
    expect(p[p.length - 1]![1]).toBeLessThan(p[0]![1]);
    for (let i = 1; i < p.length; i++) expect(p[i]![0]).toBeGreaterThan(p[i - 1]![0]);
  });

  it('nét luôn nằm phía trên đầu nhân vật, và thân nét không trôi khỏi khung', () => {
    for (const fx of [0.2, 0.5, 0.8])
      for (const fy of [0.35, 0.55, 0.75]) {
        const s = sweepShift(fx, fy);
        expect(s).toBeGreaterThanOrEqual(-0.3);
        expect(s).toBeLessThanOrEqual(0.2);
        // nếu không bị kẹp thì tâm nét cách đỉnh đầu đúng khoảng hở
        if (s > -0.3 && s < 0.2) expect(sweepYAt(fx) + s).toBeCloseTo(fy - 0.17, 5);
        expect(sweepYAt(fx) + s).toBeLessThan(fy);
      }
  });

  it('khoảnh khắc gọn: tổng ≤ 1,8 s, lộ nét xong trong ≤ 250 ms, kết thúc trong suốt', () => {
    expect(SWEEP_MS).toBeLessThanOrEqual(1800);
    expect(SWEEP_MS * SWEEP_WIPE).toBeLessThanOrEqual(250);
    expect(SWEEP_HOLD).toBeGreaterThan(SWEEP_WIPE);
    for (const reduced of [false, true]) {
      const k = sweepKeyframes(reduced);
      expect(k[k.length - 1]!.opacity).toBe(0);
      expect(k[0]!.offset).toBe(0);
      expect(k[k.length - 1]!.offset).toBe(1);
    }
  });

  it('giảm chuyển động: không quét (khung cắt mở sẵn), chỉ hiện rồi mờ', () => {
    for (const f of sweepKeyframes(true)) expect(f.clipPath).toBe('inset(0 0 0 0)');
    expect(sweepKeyframes(false)[0]!.clipPath).toBe('inset(0 100% 0 0)');
  });
});
