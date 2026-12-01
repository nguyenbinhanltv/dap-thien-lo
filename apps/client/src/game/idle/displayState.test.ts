import { describe, expect, it } from 'vitest';
import { displayState, gapElapsed, type Cue } from './replay';

const ent = (over: Partial<{ hp: number; alive: boolean; visible: boolean }> = {}) => ({ idx: 3, hp: 0, mhp: 500, alive: false, visible: false, ...over });
const hit = (dst: number, v: number): { cue: Cue } => ({ cue: { k: 'hit', src: 0, dst, v, crit: false, tier: 2, skill: 'skl_van_kiem_quy_tong' } as Cue });
const death = (idx: number): { cue: Cue } => ({ cue: { k: 'death', idx } as Cue });

describe('displayState (review #1234: hit/death trễ phải trễ cả máu và xác)', () => {
  it('đòn kết liễu bằng chiêu cuối: sim đã trừ máu/giết và gỡ xác, nhưng còn cue trễ thì quái vẫn hiện, còn máu cũ, còn sống', () => {
    const d = displayState(ent({ hp: 0, alive: false, visible: false }), [hit(3, 500), death(3)]);
    expect(d).toEqual({ hp: 500, alive: true, visible: true });
  });
  it('chỉ trễ hit (chưa chết): máu cộng lại, vẫn còn sống như sim', () => {
    expect(displayState(ent({ hp: 300, alive: true, visible: true }), [hit(3, 200)])).toEqual({ hp: 500, alive: true, visible: true });
  });
  it('cue của thực thể khác không ảnh hưởng', () => {
    expect(displayState(ent({ hp: 300, alive: true, visible: true }), [hit(9, 200), death(9)])).toEqual({ hp: 300, alive: true, visible: true });
  });
  it('sau khi xả cue chết: giữ xác (holdDead) hiện nhưng ở trạng thái chết; hết giữ thì theo sim', () => {
    expect(displayState(ent(), [], true)).toEqual({ hp: 0, alive: false, visible: true });
    expect(displayState(ent(), [], false)).toEqual({ hp: 0, alive: false, visible: false });
  });
  it('máu hiển thị không vượt máu tối đa', () => {
    expect(displayState(ent({ hp: 400, alive: true, visible: true }), [hit(3, 900)]).hp).toBe(500);
  });
});

describe('gapElapsed (review #1234: không bắt đầu trận kế khi còn hiển thị trễ)', () => {
  it('còn cue trễ/xác đang giữ thì khoảng nghỉ đứng ở 0; hết thì đếm tiếp', () => {
    let gap = 0;
    // mô phỏng đã ended ở hitAt nhưng cue Vạn Kiếm trễ 1,65 s + giữ xác 1 s: 2,7 s ở x1 không được vượt ROUND_GAP_SEC (1,4) / GAP_SEC (1,6)
    for (let t = 0; t < 2.7; t += 1 / 60) gap = gapElapsed(gap, 1 / 60, true);
    expect(gap).toBe(0);
    for (let t = 0; t < 1.0; t += 1 / 60) gap = gapElapsed(gap, 1 / 60, false);
    expect(gap).toBeGreaterThan(0.95);
  });
});
