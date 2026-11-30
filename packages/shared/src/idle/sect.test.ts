import { describe, expect, it } from 'vitest';
import { SECT_BOSSES, SECT_C, dayBossReward, parseSectMsg, sectBossOfWeek, sectMilli, sectTargetMilli, sectWeekReward } from './sect';

describe('Tông Môn Ải Chủ: logic chung', () => {
  it('boss xoay 3 tuần một vòng; điểm theo phần nghìn máu boss, kẹp [0,1000]', () => {
    expect([0, 1, 2, 3].map(sectBossOfWeek)).toEqual([SECT_BOSSES[0], SECT_BOSSES[1], SECT_BOSSES[2], SECT_BOSSES[0]]);
    expect(sectMilli(0.0449)).toBe(44);
    expect(sectMilli(5)).toBe(1000);
    expect(sectMilli(-1)).toBe(0);
    expect(sectMilli(Number.NaN)).toBe(0);
  });
  it('mục tiêu nhóm co theo số người hoạt động, tối thiểu 3 người', () => {
    expect(sectTargetMilli(1)).toBe(sectTargetMilli(3));
    expect(sectTargetMilli(10)).toBeGreaterThan(sectTargetMilli(5));
  });
  it('thưởng cuối tuần: cần ≥ 5 lượt; top 3 có mảnh Linh Bạn; nửa dưới không có Dược Liệu bậc cao', () => {
    expect(sectWeekReward(1, 10, 4)).toBeNull();
    expect(sectWeekReward(1, 10, 5)?.mats.lb_thanh_phong_kiem_dong).toBe(1);
    expect(sectWeekReward(2, 10, 5)?.mats.lb_da_dang_linh).toBe(1);
    const low = sectWeekReward(9, 10, 5)!;
    expect(low.mats.hb_tu_ha_lien_tam).toBeUndefined();
    expect(low.mats.dao_bai).toBe(3);
    expect(dayBossReward(20, false, 0.5).mats.ve_quet).toBe(1);
    expect(dayBossReward(20, false, 0.05).mats.lb_thanh_phong_kiem_dong).toBe(1);
  });
  it('parseSectMsg kiểm kiểu, bỏ trường thừa, giới hạn đan', () => {
    expect(parseSectMsg(SECT_C.HIT, { reqId: 1, pills: ['dan_manh_luc_1'], gold: 9 })).toEqual({ t: SECT_C.HIT, reqId: 1, pills: ['dan_manh_luc_1'] });
    expect(parseSectMsg(SECT_C.DAY, { reqId: 1 })).toEqual({ t: SECT_C.DAY, reqId: 1 });
    for (const p of [{ reqId: 1, pills: 'x' }, { reqId: 1, pills: ['a', 'b', 'c'] }, { reqId: 1, pills: ['../x'] }, { reqId: -1 }, {}]) expect(parseSectMsg(SECT_C.HIT, p)).toBeNull();
    expect(parseSectMsg(SECT_C.CLAIM, { reqId: 1, what: 'kill' })).toEqual({ t: SECT_C.CLAIM, reqId: 1, what: 'kill' });
    expect(parseSectMsg(SECT_C.CLAIM, { reqId: 1, what: 'gold' })).toBeNull();
    expect(parseSectMsg('idle.sect.khong_co', { reqId: 1 })).toBeNull();
  });
});
