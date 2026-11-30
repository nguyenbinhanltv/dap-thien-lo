import { describe, expect, it } from 'vitest';
import { fxDrawCount, validateFxTimeline } from '@dtl/shared';
import { brushStroke, brushTriplet, coreFlash, goldFleck, inkBloom, inkUnder, paperTear, resetSeed, splatter } from './recipes-thuymac.mjs';

const tl = (events) => ({ skill: 'skl_kiem_khi_tram', events });
const valid = (events) => validateFxTimeline(tl(events), () => true);

describe('recipes_thuymac', () => {
  it('mỗi mẫu đơn lẻ đạt validateFxTimeline', () => {
    resetSeed();
    for (const e of [brushStroke(), brushStroke({ arc: true }), inkUnder(), inkBloom(), splatter(), goldFleck(), coreFlash(), paperTear()]) {
      expect(valid([e]), JSON.stringify(e)).toEqual([]);
    }
  });

  it('bộ ba nhịp: có báo trước (t<0), trúng (~0) và dư ba (>0,1); ≤ 8 draw call; hợp lệ', () => {
    resetSeed();
    const ev = brushTriplet({ scale: 4.5 });
    expect(valid(ev)).toEqual([]);
    expect(ev.some((e) => e.t < 0)).toBe(true);
    expect(ev.some((e) => Math.abs(e.t - 0.03) < 1e-9)).toBe(true);
    expect(ev.some((e) => e.t >= 0.1)).toBe(true);
    expect(fxDrawCount(ev)).toBeLessThanOrEqual(8);
  });

  it('chạy lại tất định: cùng seed đầu cho cùng kết quả; mesh có seed >= 1000', () => {
    resetSeed(1000);
    const a = JSON.stringify(brushTriplet());
    resetSeed(1000);
    expect(JSON.stringify(brushTriplet())).toBe(a);
    resetSeed();
    for (const e of brushTriplet()) if (e.type === 'mesh') expect(e.seed).toBeGreaterThanOrEqual(1000);
  });

  it('cộng sáng chỉ ở lõi ngà; tông không có đỏ/cam (chỉ tông bảng hướng tu)', () => {
    resetSeed();
    const tones = new Set(brushTriplet().map((e) => e.tone));
    for (const t of tones) expect(['core', 'body', 'rim', 'accent', 'shadow']).toContain(t);
    expect(coreFlash().tone).toBe('core');
  });
});
