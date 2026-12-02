import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import { DEFAULT_SCENARIO } from './scene';
import { fmtSec, resultOf, statusChips } from './status';

describe('thanh trạng thái phòng tập', () => {
  it('kết quả theo phe thắng', () => {
    expect(resultOf({ ended: false, winner: 'A', time: 3 })).toBe('live');
    expect(resultOf({ ended: true, winner: 'A', time: 3 })).toBe('win');
    expect(resultOf({ ended: true, winner: 'B', time: 3 })).toBe('lose');
    expect(resultOf({ ended: true, winner: 'timeout', time: 3 })).toBe('draw');
  });
  it('thời lượng m:ss', () => {
    expect(fmtSec(0)).toBe('0:00');
    expect(fmtSec(65.9)).toBe('1:05');
    expect(fmtSec(-2)).toBe('0:00');
  });
  it('đủ ô: đấu trường, hướng tu, cấp, chiêu, hạt, kết quả, thời lượng (đã i18n)', () => {
    const c = statusChips({ ...DEFAULT_SCENARIO, seed: 7 }, { ended: true, winner: 'A', time: 12 });
    expect(c.map((x) => x.key)).toEqual(['arena', 'path', 'level', 'skill', 'seed', 'result', 'time']);
    expect(c.find((x) => x.key === 'arena')!.text).toBe(t('dienvo.arena.dummy'));
    expect(c.find((x) => x.key === 'seed')!.text).toBe(t('dienvo.status.seed', { n: 7 }));
    expect(c.find((x) => x.key === 'result')!.text).toBe(t('dienvo.status.win'));
    for (const x of c) expect(x.text).not.toMatch(/^dienvo\./);
  });
});
