import { describe, expect, it } from 'vitest';
import { COMPANIONS, COMPANION_MAX_LEVEL, COMPANION_SWITCH_LOCK_MS, COMPANION_UNLOCK_LEVEL, activeCompanionSim, companionClaimFirst, companionSet, companionSim, companionUp, companionUpgradeCost, companionSustain } from './companion';
import { newCharState } from './economy';
import { simulateBattle } from './sim';
import type { IdleBattleInput } from './simtypes';
import { build, enemy, statBlock, wave } from './testkit';

const input = (companion?: ReturnType<typeof companionSim>, over: Partial<IdleBattleInput> = {}): IdleBattleInput => ({
  seed: 7,
  maxSec: 60,
  sideA: build('a', { ...(companion ? { companion } : {}), stats: statBlock(30, { hp: 5000, atk: 100 }) }),
  sideB: { waves: [wave(enemy('m1', { hp: 2000, atk: 40 }), 3), wave(enemy('m2', { hp: 2000, atk: 40 }), 3)] },
  ...over,
});

describe('Linh Bạn: mô phỏng', () => {
  it('xác định theo (đầu vào, hạt) và không đổi kết quả khi không có bạn', () => {
    for (const c of COMPANIONS) {
      const a = simulateBattle(input(companionSim(c, 5)));
      const b = simulateBattle(input(companionSim(c, 5)));
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
    const none1 = simulateBattle(input());
    const none2 = simulateBattle({ ...input(), sideA: { ...input().sideA } });
    expect(none1.stats).toEqual(none2.stats);
  });

  it('bạn xung gây thêm sát thương, ghi sự kiện cast k=comp; không NaN', () => {
    const base = simulateBattle(input(undefined, { noEvents: false }));
    const withC = simulateBattle(input(companionSim(COMPANIONS[0]!, 10)));
    expect(withC.stats.dmgDealtA).toBeGreaterThan(base.stats.dmgDealtA);
    expect(withC.events.some((e) => e.e === 'cast' && e.k === 'comp')).toBe(true);
    for (const x of [withC.stats.dmgDealtA, withC.stats.dmgDealtB, withC.stats.hpFracA, withC.seconds]) expect(Number.isFinite(x)).toBe(true);
  });

  it('bạn hộ giảm sát thương nhận; bạn trợ hồi máu cho chủ', () => {
    const base = simulateBattle(input(undefined, { maxSec: 30 }));
    const guard = simulateBattle(input(companionSim(COMPANIONS[1]!, 10), { maxSec: 30 }));
    const support = simulateBattle(input(companionSim(COMPANIONS[3]!, 10), { maxSec: 30 }));
    expect(guard.stats.dmgDealtB).toBeLessThanOrEqual(base.stats.dmgDealtB);
    expect(support.events.some((e) => e.e === 'heal')).toBe(true);
    expect(support.stats.hpFracA).toBeGreaterThanOrEqual(base.stats.hpFracA);
  });

  it('LC cộng thêm của bạn hộ/trợ tăng theo cấp, bạn xung = 0 (đã nằm trong DPS)', () => {
    expect(companionSustain(undefined)).toBe(0);
    expect(companionSustain(companionSim(COMPANIONS[0]!, 10))).toBe(0);
    expect(companionSustain(companionSim(COMPANIONS[1]!, 10))).toBeGreaterThan(companionSustain(companionSim(COMPANIONS[1]!, 1)));
    expect(companionSustain(companionSim(COMPANIONS[3]!, 1))).toBeGreaterThan(0);
  });
});

describe('Linh Bạn: trạng thái', () => {
  const st = () => {
    const s = newCharState('kiem_tu', 0);
    s.level = COMPANION_UNLOCK_LEVEL;
    return s;
  };
  const gold = (m: number): number => m * 100;

  it('khóa tới cấp 24; nhận mẫu đầu một lần, chỉ mẫu free', () => {
    const s = st();
    s.level = 23;
    expect(companionClaimFirst(s, 'lb_tuyet_vi_ho')).toBe('comp_locked');
    expect(activeCompanionSim(s)).toBeNull();
    s.level = 24;
    expect(companionClaimFirst(s, 'lb_da_dang_linh')).toBe('comp_bad');
    expect(companionClaimFirst(s, 'khong_co')).toBe('comp_bad');
    expect(companionClaimFirst(s, 'lb_tuyet_vi_ho')).toBe('ok');
    expect(companionClaimFirst(s, 'lb_moc_giap_khoi')).toBe('comp_have');
    expect(activeCompanionSim(s)?.id).toBe('lb_tuyet_vi_ho');
  });

  it('nâng cấp tốn mảnh + Linh Thạch, dừng ở trần; mẫu không free mở bằng 1 mảnh', () => {
    const s = st();
    companionClaimFirst(s, 'lb_tuyet_vi_ho');
    expect(companionUp(s, 'lb_tuyet_vi_ho', gold)).toBe('comp_shard');
    s.bag = { lb_tuyet_vi_ho: 100 };
    expect(companionUp(s, 'lb_tuyet_vi_ho', gold)).toBe('comp_gold');
    s.linhThach = 1e9;
    for (let i = 1; i < COMPANION_MAX_LEVEL; i++) expect(companionUp(s, 'lb_tuyet_vi_ho', gold)).toBe('ok');
    expect(s.companion?.owned.lb_tuyet_vi_ho).toBe(COMPANION_MAX_LEVEL);
    expect(companionUp(s, 'lb_tuyet_vi_ho', gold)).toBe('comp_max');
    expect(companionUpgradeCost('lb_tuyet_vi_ho', COMPANION_MAX_LEVEL)).toBeNull();
    expect(companionUp(s, 'lb_da_dang_linh', gold)).toBe('comp_shard');
    s.bag.lb_da_dang_linh = 1;
    expect(companionUp(s, 'lb_da_dang_linh', gold)).toBe('ok');
    expect(s.companion?.owned.lb_da_dang_linh).toBe(1);
    expect(s.bag.lb_da_dang_linh).toBeUndefined();
  });

  it('đổi bạn khóa 10 phút; không đổi sang bạn chưa có; đồng hồ lùi không mở khóa', () => {
    const s = st();
    companionClaimFirst(s, 'lb_tuyet_vi_ho');
    s.companion!.owned.lb_moc_giap_khoi = 1;
    expect(companionSet(s, 'lb_da_dang_linh', 1000)).toBe('comp_none');
    expect(companionSet(s, 'lb_moc_giap_khoi', 1_000_000)).toBe('ok');
    expect(companionSet(s, 'lb_tuyet_vi_ho', 1_000_000 + COMPANION_SWITCH_LOCK_MS - 1)).toBe('comp_lock');
    expect(companionSet(s, 'lb_tuyet_vi_ho', 500)).toBe('comp_lock');
    expect(companionSet(s, 'lb_tuyet_vi_ho', 1_000_000 + COMPANION_SWITCH_LOCK_MS)).toBe('ok');
  });
});
