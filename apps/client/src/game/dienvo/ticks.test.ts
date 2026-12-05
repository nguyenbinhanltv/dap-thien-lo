import { describe, expect, it } from 'vitest';
import { addDevTick } from './ticks';

describe('chuỗi devTick', () => {
  it('nhiều hàm cùng chạy; gỡ hết thì trả devTick về null', () => {
    const eng: { devTick: ((dt: number) => void) | null } = { devTick: null };
    const log: string[] = [];
    const a = addDevTick(eng, (dt) => log.push(`a${dt}`));
    const b = addDevTick(eng, (dt) => log.push(`b${dt}`));
    eng.devTick!(1);
    expect(log).toEqual(['a1', 'b1']);
    a();
    eng.devTick!(2);
    expect(log).toEqual(['a1', 'b1', 'b2']);
    b();
    expect(eng.devTick).toBeNull();
  });
});
