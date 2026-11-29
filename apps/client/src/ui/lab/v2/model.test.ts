import { describe, expect, it } from 'vitest';
import { EVENT_CAP, sideHp, waveProgress, STEP_TASKS, budgetTone, dpsWindow, matchAll, norm, pushEvent, timelineMarks, tlPos } from './model';

describe('labui v2 model', () => {
  it('pushEvent giữ tối đa EVENT_CAP dòng mới nhất', () => {
    let l: ReturnType<typeof pushEvent> = [];
    for (let i = 0; i < EVENT_CAP + 5; i++) l = pushEvent(l, { at: i, kind: 'hit', note: String(i) });
    expect(l).toHaveLength(EVENT_CAP);
    expect(l[l.length - 1]!.note).toBe(String(EVENT_CAP + 4));
  });
  it('dpsWindow: tổng chia cửa sổ, bỏ phát ngoài cửa sổ, cột cuối là mới nhất', () => {
    const r = dpsWindow([{ at: -10, n: 999 }, { at: 4900, n: 500 }, { at: 5000, n: 500 }], 5000, 5000, 10);
    expect(r.dps).toBe(200);
    expect(r.cols).toHaveLength(10);
    expect(r.cols[9]).toBeGreaterThan(0);
    expect(r.cols[0]).toBe(0);
  });
  it('norm không chia cho 0', () => {
    expect(norm([0, 0])).toEqual([0, 0]);
    expect(norm([1, 2])).toEqual([0.5, 1]);
  });
  it('matchAll: không dấu, mọi từ phải khớp', () => {
    const xs = ['Sói rừng', 'Hổ núi', 'Kiếm khí chém'];
    expect(matchAll(xs, 'soi', (x) => x)).toEqual(['Sói rừng']);
    expect(matchAll(xs, 'kiem chem', (x) => x)).toEqual(['Kiếm khí chém']);
    expect(matchAll(xs, '', (x) => x)).toHaveLength(3);
  });
  it('budgetTone', () => {
    expect(budgetTone(100, 300)).toBe('ok');
    expect(budgetTone(250, 300)).toBe('near');
    expect(budgetTone(301, 300)).toBe('over');
  });
  it('timelineMarks chia ba hàng và tính độ dài trục', () => {
    const { marks, len } = timelineMarks([{ type: 'mesh', t: 0.1 }, { type: 'sound', t: 0.2, id: 'hit' }, { type: 'hitstop', t: 0.3 }], 0.8);
    expect(marks.map((m) => m.track)).toEqual(['fx', 'sound', 'hit']);
    expect(len).toBe(0.8);
    expect(tlPos(0.4, 0.8)).toBe(0.5);
    expect(tlPos(9, 0.8)).toBe(1);
  });
  it('sideHp cộng máu hai phe, không chia cho 0; waveProgress kẹp 0..1', () => {
    expect(sideHp([]).frac).toBe(0);
    expect(sideHp([{ hp: 50, mhp: 100 }, { hp: -5, mhp: 100 }])).toEqual({ hp: 50, mhp: 200, frac: 0.25 });
    expect(waveProgress(4, 1)).toBe(0.75);
    expect(waveProgress(0, 0)).toBe(0);
    expect(waveProgress(2, 5)).toBe(0);
  });
  it('bước làm việc của v2 luôn ít hơn F3 cũ', () => {
    for (const k of STEP_TASKS) expect(k.v2, k.id).toBeLessThan(k.old);
  });
});
