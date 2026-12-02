import { describe, expect, it } from 'vitest';
import { dotPhaTriggered, goldFlakes, vortexPath } from './dotphaLogic';

describe('màn Đột Phá (dotpha)', () => {
  it('chỉ bật khi vượt sang đại cảnh giới mới; lần nạp đầu và lên tầng trong cùng cảnh giới không bật', () => {
    expect(dotPhaTriggered(null, 16)).toBe(false);
    expect(dotPhaTriggered(14, 15)).toBe(false);
    expect(dotPhaTriggered(15, 16)).toBe(true);
    expect(dotPhaTriggered(12, 20)).toBe(true);
    expect(dotPhaTriggered(16, 16)).toBe(false);
  });

  it('xoáy mực đi từ đáy lên đỉnh, vảy kim tuyến xác định', () => {
    const d = vortexPath(0);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    const ys = [...d.matchAll(/([\d.-]+) ([\d.-]+)/g)].map((m) => Number(m[2]));
    expect(Math.max(...ys)).toBeGreaterThan(800);
    expect(Math.min(...ys)).toBeLessThan(220);
    expect(goldFlakes()).toEqual(goldFlakes());
  });
});
