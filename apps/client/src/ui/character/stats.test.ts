import { describe, expect, it } from 'vitest';
import { playerBaseStats } from '@dtl/shared';
import { charPower, elemRows, statRows } from './stats';

const base = (level: number) => {
  const b = playerBaseStats(level);
  return { mhp: b.hp, mmp: b.mp, atk: b.atk, def: b.def };
};

describe('bảng thuộc tính', () => {
  it('không trang bị, không linh căn: công toàn là gốc cảnh giới', () => {
    const rows = statRows(10, {}, '', base(10));
    const atk = rows.find((r) => r.id === 'atk')!;
    expect(atk.total).toBe(playerBaseStats(10).atk);
    expect(atk.sources).toEqual([{ src: 'base', v: playerBaseStats(10).atk }]);
  });

  it('có ba nhóm và đủ chỉ số', () => {
    const rows = statRows(5, {}, '', base(5));
    expect(new Set(rows.map((r) => r.group))).toEqual(new Set(['attack', 'defense', 'recovery']));
    expect(rows.map((r) => r.id)).toContain('cdr');
  });

  it('phần chênh giữa số server và số tính được thành nguồn "khác"', () => {
    const b = base(10);
    const atk = statRows(10, {}, '', { ...b, atk: b.atk + 50 }).find((r) => r.id === 'atk')!;
    expect(atk.sources.find((s) => s.src === 'other')?.v).toBe(50);
    expect(atk.total).toBe(b.atk + 50);
  });

  it('lực chiến tăng khi công tăng; ngũ hành đủ 5 hệ', () => {
    const b = base(10);
    expect(charPower(10, {}, '', { ...b, atk: b.atk + 10 })).toBeGreaterThan(charPower(10, {}, '', b));
    expect(elemRows(10, {}, '')).toHaveLength(5);
  });
});

describe('Đạo (TN-3) trong bảng thuộc tính', () => {
  it('Đạo (TN-3) là nguồn riêng: kim cộng nửa bạo kích và nửa sát thương hệ, lực chiến tăng', () => {
    const lv = 36;
    const rows = statRows(lv, {}, 'moc', base(lv), 'kim');
    const crit = rows.find((r) => r.id === 'critRate')!;
    const dao = crit.sources.find((s) => s.src === 'dao');
    expect(dao?.v).toBeCloseTo(0.025);
    expect(crit.sources.find((s) => s.src === 'root')).toBeUndefined();
    expect(crit.total).toBeCloseTo(0.1 + 0.025);
    expect(
      statRows(lv, {}, 'moc', base(lv))
        .find((r) => r.id === 'critRate')!
        .sources.some((s) => s.src === 'dao'),
    ).toBe(false);
    expect(elemRows(lv, {}, 'moc', 'kim').find((e) => e.elem === 'kim')!.dmg).toBeCloseTo(0.04);
    expect(elemRows(lv, {}, 'moc').find((e) => e.elem === 'kim')!.dmg).toBe(0);
    expect(charPower(lv, {}, 'moc', base(lv), 'kim')).toBeGreaterThan(charPower(lv, {}, 'moc', base(lv)));
  });
});
