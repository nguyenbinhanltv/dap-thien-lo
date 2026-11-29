import { describe, expect, it } from 'vitest';
import {
  CC_DR_RESET_MS, PARRY_LAG_COMP_MS, activePassives, ccOutcome, chargeExpired, chargeResolve, drApply, drFactor, followUpOpen,
  parryJudge, pickPassive, skillV2Errors, type CcDef, type ChargeDef, type CounterDef, type DrState,
} from './skillv2';

const charge: ChargeDef = {
  max: 1.5,
  tiers: [
    { hold: 0, power: 1.8, cd: 7, mp: 18 },
    { hold: 0.6, power: 2.9, cd: 9, mp: 26 },
    { hold: 1.2, power: 4.2, cd: 12, mp: 36, knockdownMs: 1200 },
  ],
};

describe('giảm dần hiệu lực (DR)', () => {
  it('100% → 50% → miễn; miễn không làm mới mốc; hết 8 s kể từ lần áp gần nhất thì về 100%', () => {
    let st: DrState | undefined;
    const a = drApply(st, 0); st = a.state;
    const b = drApply(st, 1000); st = b.state;
    const c = drApply(st, 2000); st = c.state;
    expect([a.factor, b.factor, c.factor]).toEqual([1, 0.5, 0]);
    // bấm tiếp trong lúc miễn: vẫn miễn, mốc cuối là 1000 (lần áp gần nhất)
    expect(drApply(st, 5000).factor).toBe(0);
    expect(st.lastAt).toBe(1000);
    expect(drApply(st, 1000 + CC_DR_RESET_MS - 1).factor).toBe(0);
    const d = drApply(st, 1000 + CC_DR_RESET_MS);
    expect(d.factor).toBe(1);
    expect(d.state.count).toBe(1);
  });

  it('drFactor không đổi trạng thái; trạng thái cũ quá hạn coi như chưa có', () => {
    expect(drFactor(undefined, 0)).toBe(1);
    expect(drFactor({ count: 2, lastAt: 0 }, 100)).toBe(0);
    expect(drFactor({ count: 2, lastAt: 0 }, CC_DR_RESET_MS)).toBe(1);
  });

  it('đếm theo từng mục tiêu: hai quái không dùng chung trạng thái', () => {
    const m1 = drApply(undefined, 0).state;
    expect(drFactor(m1, 100)).toBe(0.5);
    expect(drFactor(undefined, 100)).toBe(1);
  });
});

describe('kết quả khống chế theo loại mục tiêu', () => {
  const root: CcDef = { kind: 'root', ms: 1200, bossPosture: 0.15 };
  it('quái thường đủ, tinh anh nửa, thủ lĩnh miễn + cộng phá thế', () => {
    expect(ccOutcome(root, 'mon', 1).ms).toBe(1200);
    expect(ccOutcome(root, 'elite', 1).ms).toBe(600);
    const boss = ccOutcome(root, 'boss', 1);
    expect(boss.ms).toBe(0);
    expect(boss.posture).toBe(0.15);
  });

  it('hệ số DR nhân vào thời lượng; hệ số 0 thì không áp và boss không cộng phá thế', () => {
    expect(ccOutcome(root, 'mon', 0.5).ms).toBe(600);
    const none = ccOutcome(root, 'mon', 0);
    expect(none.ms).toBe(0);
    expect(none.applied).toBe(false);
    expect(ccOutcome(root, 'boss', 0).posture).toBe(0);
  });

  it('slow: không thuộc DR; thủ lĩnh chỉ chậm khi khai bossSlow', () => {
    const slow: CcDef = { kind: 'slow', ms: 3000, slow: 0.6, bossSlow: 0.75 };
    expect(ccOutcome(slow, 'mon', 0).slowMul).toBe(0.6);
    expect(ccOutcome(slow, 'boss', 0).slowMul).toBe(0.75);
    expect(ccOutcome({ kind: 'slow', ms: 3000, slow: 0.6 }, 'boss', 1).slowMul).toBe(1);
  });
});

describe('nạp/giữ: thời gian do server đo', () => {
  it('bậc theo thời gian giữ; thả ngay là bậc 1 dù client báo gì', () => {
    expect(chargeResolve(charge, 1000, 1100).tier).toBe(0);
    expect(chargeResolve(charge, 1000, 1000 + 600).tier).toBe(1);
    expect(chargeResolve(charge, 1000, 1000 + 1199).tier).toBe(1);
    expect(chargeResolve(charge, 1000, 1000 + 1200).tier).toBe(2);
  });

  it('kẹp ở giữ tối đa; quá hạn không thả thì hủy; mốc thả trước bấm bị hủy', () => {
    const r = chargeResolve(charge, 0, 2800);
    expect(r.tier).toBe(2);
    expect(r.holdMs).toBe(1500);
    expect(chargeResolve(charge, 0, 3001).cancelled).toBe(true);
    expect(chargeResolve(charge, 100, 50).cancelled).toBe(true);
    expect(chargeExpired(charge, 0, 3000)).toBe(false);
    expect(chargeExpired(charge, 0, 3001)).toBe(true);
  });
});

describe('cửa nối', () => {
  const sk = { followUp: { from: 'skl_kiem_anh_bo', within: 1.5 } };
  it('mở đúng chiêu gốc trong cửa; một lần; hết hạn thì đóng', () => {
    const win = { from: 'skl_kiem_anh_bo', at: 1000 };
    expect(followUpOpen(sk, win, 1000)).toBe(true);
    expect(followUpOpen(sk, win, 2500)).toBe(true);
    expect(followUpOpen(sk, win, 2501)).toBe(false);
    expect(followUpOpen(sk, win, 999)).toBe(false);
    expect(followUpOpen(sk, { ...win, consumed: true }, 1200)).toBe(false);
    expect(followUpOpen(sk, { ...win, from: 'skl_khac' }, 1200)).toBe(false);
    expect(followUpOpen(sk, undefined, 1200)).toBe(false);
    expect(followUpOpen({}, win, 1200)).toBe(false);
  });
});

describe('phản đòn', () => {
  const counter: CounterDef = { window: 0.25, parry: ['slam', 'sweep'], stunMs: 1000 };
  it('đòn trong cửa [nhận lệnh − bù trễ, nhận lệnh + cửa] được đỡ; ngoài cửa hoặc sai loại thì không', () => {
    expect(parryJudge(counter, 'slam', 1000, 1100, 0)).toBe(true);
    expect(parryJudge(counter, 'slam', 1000, 1250, 0)).toBe(true);
    expect(parryJudge(counter, 'slam', 1000, 1251, 0)).toBe(false);
    expect(parryJudge(counter, 'slam', 1000, 950, 0)).toBe(false);
    expect(parryJudge(counter, 'chant', 1000, 1100, 0)).toBe(false);
    expect(parryJudge(counter, undefined, 1000, 1100, 0)).toBe(false);
  });

  it('bù trễ: dùng ping do server đo, kẹp ≤ 100 ms; ping lớn hơn trần không nới thêm', () => {
    expect(parryJudge(counter, 'slam', 1000, 950, 60)).toBe(true);
    expect(parryJudge(counter, 'slam', 1000, 900, 60)).toBe(false);
    expect(parryJudge(counter, 'slam', 1000, 900, 500)).toBe(true);
    expect(parryJudge(counter, 'slam', 1000, 1000 - PARRY_LAG_COMP_MS - 1, 500)).toBe(false);
    expect(parryJudge(counter, 'slam', 1000, 950, -50)).toBe(false);
  });
});

describe('bị động chọn một trong ba', () => {
  const pp = (id: string, group = 'kiem_tu_12', tier = 12) => ({ id, unlock: tier, kind: 'buff' as const, cd: 0, mp: 0, power: 0, passivePick: { tier, group } });
  const pool = [pp('a'), pp('b'), pp('c')];
  it('chỉ chọn được khi đủ cấp; chọn lại thay lựa chọn cũ của nhóm', () => {
    expect(pickPassive(pool, {}, 'a', 11)).toBeNull();
    expect(pickPassive(pool, {}, 'zzz', 20)).toBeNull();
    const p1 = pickPassive(pool, {}, 'a', 12)!;
    expect(p1).toEqual({ kiem_tu_12: 'a' });
    expect(pickPassive(pool, p1, 'c', 12)).toEqual({ kiem_tu_12: 'c' });
    expect(activePassives(pool, { kiem_tu_12: 'c' }, 12)).toEqual(['c']);
    expect(activePassives(pool, { kiem_tu_12: 'c' }, 11)).toEqual([]);
    expect(activePassives(pool, { nhom_khac: 'c' }, 12)).toEqual([]);
  });
});

describe('kiểm dữ liệu skillV2Errors', () => {
  const base = { kind: 'damage' as const, cd: 5, mp: 10, power: 1 };
  const paths = new Set(['kiem_tu']);
  it('dữ liệu hợp lệ không lỗi', () => {
    const ok = [
      { id: 'skl_a', ...base },
      { id: 'skl_b', ...base, followUp: { from: 'skl_a', within: 1.5, lock: 0.4 }, basicOf: ['kiem_tu'] },
      { id: 'skl_c', ...base, charge },
      { id: 'skl_d', ...base, cc: { kind: 'root' as const, ms: 1200, bossPosture: 0.15 }, counter: { window: 0.25, parry: ['slam' as const], stunMs: 1000 } },
      { id: 'skl_p1', ...base, cd: 0, mp: 0, passivePick: { tier: 12, group: 'g12' } },
      { id: 'skl_p2', ...base, cd: 0, mp: 0, passivePick: { tier: 12, group: 'g12' } },
      { id: 'skl_p3', ...base, cd: 0, mp: 0, passivePick: { tier: 12, group: 'g12' } },
    ];
    expect(skillV2Errors(ok, paths)).toEqual([]);
  });

  it('bắt các lỗi thường gặp', () => {
    const bad = [
      { id: 'skl_a', ...base, followUp: { from: 'skl_khong_co', within: 9 } },
      { id: 'skl_b', ...base, basicOf: ['hu_tu'] },
      { id: 'skl_c', ...base, charge: { ...charge, tiers: [{ hold: 0.2, power: 1, cd: 1, mp: 1 }, { hold: 0.1, power: 0.5, cd: 1, mp: 1 }] } },
      { id: 'skl_d', ...base, cc: { kind: 'pull' as const, ms: 800 } },
      { id: 'skl_e', ...base, counter: { window: 0.9, parry: ['bolt' as never], stunMs: 1000 } },
      { id: 'skl_f', ...base, passivePick: { tier: 13, group: 'g' } },
      { id: 'skl_g', ...base, feel: { tier: 'nang' as never, stopMs: 999 } },
    ];
    const e = skillV2Errors(bad, paths).join('\n');
    for (const frag of ['followUp.from "skl_khong_co"', 'within 9', 'basicOf "hu_tu"', 'bậc đầu phải hold = 0', 'hold phải tăng dần', 'pull cần pullM', 'counter.window 0.9', 'đạn bolt', 'passivePick.tier 13', 'feel.tier', 'feel.stopMs', 'cần đúng 3 lựa chọn'])
      expect(e, frag).toContain(frag);
  });

  it('bị động có cd/mp và nhóm lẫn mốc cấp bị chặn', () => {
    const bad = [
      { id: 'p1', ...base, passivePick: { tier: 12, group: 'g' } },
      { id: 'p2', ...base, cd: 0, mp: 0, passivePick: { tier: 20, group: 'g' } },
    ];
    const e = skillV2Errors(bad, paths).join('\n');
    expect(e).toContain('không có cd/mp');
    expect(e).toContain('lẫn hai mốc cấp');
  });
});
