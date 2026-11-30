import { describe, expect, it } from 'vitest';
import { AUTO_PUSH_LOSSES, AUTO_PUSH_WINS, autoPushStep, IDLE_C, newCharState, parseIdleMsg, pushCeiling, tabLocks, type IdleStageDef } from '../index';

const stage = { id: 's1', tiers: 20 } as IdleStageDef;
const data = { bosses: [] };
const farmSt = (tier: number, best: number, push = true) => {
  const st = newCharState('kiem_tu', 0);
  st.farm = { stage: 's1', tier, batch: 0 };
  st.best.s1 = best;
  st.auto = { push, w: 0, l: 0 };
  return st;
};

describe('autoPushStep', () => {
  it('thắng liên tiếp đủ ngưỡng thì lên Tầng, chuỗi về 0', () => {
    const st = farmSt(3, 3);
    for (let i = 0; i < AUTO_PUSH_WINS - 1; i++) expect(autoPushStep(st, data, stage, true)).toBeNull();
    expect(autoPushStep(st, data, stage, true)).toBe('up');
    expect(st.farm!.tier).toBe(4);
    expect(st.auto).toEqual({ push: true, w: 0, l: 0 });
  });

  it('không vượt Tầng cao nhất đã thắng + 1 và không vượt số Tầng của Ải', () => {
    const st = farmSt(4, 3);
    for (let i = 0; i < AUTO_PUSH_WINS; i++) autoPushStep(st, data, stage, true);
    expect(st.farm!.tier).toBe(4);
    const top = farmSt(20, 20);
    for (let i = 0; i < AUTO_PUSH_WINS; i++) autoPushStep(top, data, stage, true);
    expect(top.farm!.tier).toBe(20);
  });

  it('thua một lần reset chuỗi thắng; thua đủ ngưỡng thì lùi; Tầng 1 thì dừng', () => {
    const st = farmSt(5, 5);
    autoPushStep(st, data, stage, true);
    autoPushStep(st, data, stage, true);
    expect(autoPushStep(st, data, stage, false)).toBeNull();
    expect(st.auto!.w).toBe(0);
    for (let i = 0; i < AUTO_PUSH_LOSSES - 2; i++) autoPushStep(st, data, stage, false);
    expect(autoPushStep(st, data, stage, false)).toBe('down');
    expect(st.farm!.tier).toBe(4);
    const low = farmSt(1, 1);
    autoPushStep(low, data, stage, false);
    expect(autoPushStep(low, data, stage, false)).toBe('stop');
    expect(low.farm).toBeNull();
  });

  it('tắt: không lên Tầng; thua thì lùi ngay', () => {
    const st = farmSt(5, 5, false);
    for (let i = 0; i < AUTO_PUSH_WINS * 2; i++) autoPushStep(st, data, stage, true);
    expect(st.farm!.tier).toBe(5);
    expect(autoPushStep(st, data, stage, false)).toBe('down');
    expect(st.farm!.tier).toBe(4);
  });
});

describe('khóa tab và giao thức mới', () => {
  it('Thiên Thử mở từ cấp 16; Bảo Các mở sau khi hạ Ải Chủ', () => {
    expect(tabLocks({ level: 15, bossDone: [] })).toEqual({ thienThu: { open: false, minLevel: 16 }, baoCac: { open: false } });
    expect(tabLocks({ level: 16, bossDone: ['x'] })).toEqual({ thienThu: { open: true, minLevel: 16 }, baoCac: { open: true } });
  });

  it('parse milestone/scan/auto/seen: miền giá trị chặt', () => {
    expect(parseIdleMsg(IDLE_C.MILESTONE, { reqId: 1, stage: 'ai_nk_1', tier: 0, x: 1 })).toEqual({ t: IDLE_C.MILESTONE, reqId: 1, stage: 'ai_nk_1', tier: 0 });
    expect(parseIdleMsg(IDLE_C.SCAN, { reqId: 1, boss: 'ac_nk_1' })).toEqual({ t: IDLE_C.SCAN, reqId: 1, boss: 'ac_nk_1' });
    expect(parseIdleMsg(IDLE_C.AUTO, { reqId: 1, on: false })).toEqual({ t: IDLE_C.AUTO, reqId: 1, on: false });
    expect(parseIdleMsg(IDLE_C.SEEN, { reqId: 1, what: 'bp' })).toEqual({ t: IDLE_C.SEEN, reqId: 1, what: 'bp' });
    for (const [t, p] of [
      [IDLE_C.MILESTONE, { reqId: 1, stage: 'ai_nk_1', tier: 99 }],
      [IDLE_C.MILESTONE, { reqId: 1, stage: '../x', tier: 10 }],
      [IDLE_C.SCAN, { reqId: 1, boss: 5 }],
      [IDLE_C.AUTO, { reqId: 1, on: 'true' }],
      [IDLE_C.SEEN, { reqId: 1, what: 'all' }],
    ] as const)
      expect(parseIdleMsg(t, p)).toBeNull();
  });
});

describe('pushCeiling', () => {
  it('chặn ở Tầng cổng Ải Chủ chưa hạ', () => {
    const st = newCharState('kiem_tu', 0);
    st.best.s1 = 12;
    const d = { bosses: [{ id: 'b10', stage: 's1', tier: 10 }, { id: 'b20', stage: 's1', tier: 20 }] } as never;
    expect(pushCeiling(st, d, stage)).toBe(10);
    st.bossDone = ['b10'];
    expect(pushCeiling(st, d, stage)).toBe(13);
    st.best.s1 = 25;
    st.bossDone = ['b10', 'b20'];
    expect(pushCeiling(st, d, stage)).toBe(20);
  });
});
