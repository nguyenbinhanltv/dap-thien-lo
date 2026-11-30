import { describe, expect, it } from 'vitest';
import { newCharState } from './economy';
import { ALCH_RECIPES, PILL_STOCK_MAX, alchClaim, alchStart, alchView, applyPills, consumePills, pillsValid, herbOfTier } from './alchemy';
import { makeRng } from './rng';
import type { IdleBuild } from './simtypes';

const DATA = { stages: [{ id: 'a', realm: 0, order: 1, tiers: 20, rewardGrowth: 1.05, reward: { linhThach: 3 } }] } as never;
const rich = () => {
  const st = newCharState('kiem_tu', 0);
  st.bossDone = ['x'];
  st.linhThach = 100000;
  st.bag = { [herbOfTier(1)]: 50 };
  return st;
};

describe('Luyện Đan Phòng', () => {
  it('khóa tới khi hạ Ải Chủ đầu; sai khe/công thức/số lượng bị từ chối', () => {
    const st = rich();
    st.bossDone = [];
    expect(alchStart(st, DATA, 0, 0, 'rc_dan_manh_luc_1', 1, makeRng(1))).toBe('alch_locked');
    st.bossDone = ['x'];
    expect(alchStart(st, DATA, 0, 9, 'rc_dan_manh_luc_1', 1, makeRng(1))).toBe('alch_bad');
    expect(alchStart(st, DATA, 0, 0, 'rc_khong_co', 1, makeRng(1))).toBe('alch_bad');
    expect(alchStart(st, DATA, 0, 0, 'rc_dan_manh_luc_1', 4, makeRng(1))).toBe('alch_bad');
    expect(alchStart(st, DATA, 0, 0, 'rc_dan_manh_luc_3', 1, makeRng(1))).toBe('alch_bad'); // bậc 3 chưa mở ở cảnh giới này
  });

  it('bắt đầu trừ nguyên liệu + Linh Thạch; chưa xong không thu được; xong thì thu đủ, không hết hạn', () => {
    const st = rich();
    expect(alchStart(st, DATA, 1000, 0, 'rc_dan_manh_luc_1', 2, makeRng(1))).toBe('ok');
    expect(st.bag?.[herbOfTier(1)]).toBe(50 - 4);
    expect(st.linhThach).toBeLessThan(100000);
    expect(alchStart(st, DATA, 1000, 0, 'rc_dan_manh_luc_1', 1, makeRng(1))).toBe('alch_busy');
    expect(alchClaim(st, 1000 + 1000, 0)).toBe('alch_wait');
    expect(alchClaim(st, 1000, 1)).toBe('alch_empty');
    const r = alchClaim(st, 1000 + 7 * 24 * 3600_000, 0);
    expect(r).toEqual({ pill: 'dan_manh_luc_1', n: 2 });
    expect(st.bag?.dan_manh_luc_1).toBe(2);
    expect(alchClaim(st, 1e12, 0)).toBe('alch_empty');
  });

  it('thiếu Dược Liệu/Linh Thạch và vượt trần tồn bị từ chối, không đổi gì', () => {
    const st = rich();
    st.bag = {};
    expect(alchStart(st, DATA, 0, 0, 'rc_dan_manh_luc_1', 1, makeRng(1))).toBe('alch_herb');
    st.bag = { [herbOfTier(1)]: 50 };
    st.linhThach = 0;
    expect(alchStart(st, DATA, 0, 0, 'rc_dan_manh_luc_1', 1, makeRng(1))).toBe('alch_gold');
    st.linhThach = 1e6;
    st.bag.dan_manh_luc_1 = PILL_STOCK_MAX;
    expect(alchStart(st, DATA, 0, 0, 'rc_dan_manh_luc_1', 1, makeRng(1))).toBe('alch_cap');
    expect(st.alch?.slots.every((s) => s === null)).toBe(true);
  });

  it('dùng đan: tối đa 2 loại khác chỉ số, phải có trong túi; buff chịu trần; trừ đúng 1 viên', () => {
    const st = rich();
    st.bag = { dan_manh_luc_1: 1, dan_kim_cuong_1: 1, dan_bao_huyet_1: 1, dan_manh_luc_2: 1 };
    expect(pillsValid(st, ['dan_manh_luc_1', 'dan_kim_cuong_1'])).toBe('ok');
    expect(pillsValid(st, ['dan_manh_luc_1', 'dan_kim_cuong_1', 'dan_bao_huyet_1'])).toBe('no_pill');
    expect(pillsValid(st, ['dan_manh_luc_1', 'dan_manh_luc_2'])).toBe('no_pill');
    expect(pillsValid(st, ['dan_manh_luc_1', 'dan_manh_luc_1'])).toBe('no_pill');
    expect(pillsValid(st, ['dan_khong_co'])).toBe('no_pill');
    const build = { stats: { level: 1, hp: 100, mp: 10, atk: 100, def: 50, critChance: 0.1, critMul: 1.5, cdr: 0, dmgPct: 0, resElem: {}, lifesteal: 0, regenHp: 0, regenMp: 0 } } as unknown as IdleBuild;
    const b = applyPills(build, ['dan_manh_luc_1', 'dan_bao_huyet_1']);
    expect(b.stats.atk).toBeCloseTo(103);
    expect(b.stats.critChance).toBeCloseTo(0.13);
    expect(applyPills(build, undefined)).toBe(build);
    consumePills(st, ['dan_manh_luc_1']);
    expect(st.bag.dan_manh_luc_1).toBeUndefined();
  });

  it('Đan sư rút ngắn thời gian; view chỉ liệt kê công thức đủ bậc', () => {
    const st = rich();
    const a = alchView(st, DATA, 0);
    expect(a.recipes.every((r) => r.tier === 1)).toBe(true);
    st.path = 'dan_su';
    const b = alchView(st, DATA, 0);
    expect(b.recipes[0]!.sec).toBeLessThan(a.recipes[0]!.sec);
    expect(ALCH_RECIPES).toHaveLength(9);
  });
});
