import { describe, expect, it } from 'vitest';
import { parseBotLines } from './aoiparse';

describe('parseBotLines', () => {
  it('lấy KB/s và p95 nhịp bơm từ dòng báo cáo của bot idle', () => {
    const r = parseBotLines([
      'sessions=100 farming=90 trận=40 avgTrận=2.1ms bơm p95=5ms max=9ms | RSS 210MB CPU 12.5% | 12.3 KB/s/bot',
      'không liên quan',
      'sessions=100 farming=95 trận=90 avgTrận=2.0ms bơm p95=7.5ms max=11ms | RSS 215MB CPU 14% | 9 KB/s/bot',
    ]);
    expect(r.kbps).toEqual([12.3, 9]);
    expect(r.tick).toEqual([5, 7.5]);
  });
});
