import { describe, expect, it } from 'vitest';
import { kmCap } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { IDLE_BLUEPRINTS, GATES, bpProgress, buildOfState, forgeQualityOdds, powerOf, swapSlots } from './model';

const bp = IDLE_BLUEPRINTS.find((b) => b.id === 'dp_weapon_r0')!;

describe('idle model', () => {
  it('Đồ Phổ: tiến độ mảnh theo mốc', () => {
    expect(bpProgress(bp, bp.unlockShards - 1)).toMatchObject({ level: 0, need: bp.unlockShards });
    expect(bpProgress(bp, bp.unlockShards + 1)).toMatchObject({ level: 1, have: 1, need: bp.levelShards[0] });
    expect(bpProgress(bp, 9999).maxed).toBe(true);
  });
  it('xác suất phẩm chất chuẩn hóa và dịch lên theo cấp Đồ Phổ', () => {
    const a = forgeQualityOdds(bp, 1);
    const b = forgeQualityOdds(bp, 5);
    expect(a.reduce((x, y) => x + y, 0)).toBeCloseTo(1);
    expect(b[3]! + b[4]!).toBeGreaterThan(a[3]! + a[4]!);
  });
  it('cổng cấp lấy từ dữ liệu: cấp 15 bị chặn bởi Ải Chủ Đột Phá', () => {
    expect(GATES.get(15)).toBe('ac_nk_7');
  });
  it('hoán khe Pháp Lệnh giữ nguyên số khe và đánh lại thứ tự', () => {
    const rules = [0, 1, 2].map((slot) => ({ slot, skill: 's' + slot, when: { kind: 'ready' as const } }));
    const r = swapSlots(rules, 0, 1);
    expect(r.map((x) => x.skill)).toEqual(['s1', 's0', 's2']);
    expect(r.map((x) => x.slot)).toEqual([0, 1, 2]);
    expect(swapSlots(rules, 0, 9)).toHaveLength(3);
  });
  it('lực chiến dương và tăng khi mặc đồ tốt', () => {
    const s = demoState(0, 'mid');
    const base = powerOf(buildOfState(s)).lc;
    const better = { ...s, items: { ...s.items, weapon: { slot: 'weapon', q: 5 as const, ilvl: 12, bp: 5, plus: 10 } } };
    expect(base).toBeGreaterThan(0);
    expect(powerOf(buildOfState(better)).lc).toBeGreaterThan(base);
  });
});

describe('IdleApi cục bộ', () => {
  it('rèn: trừ tài nguyên, trả món, báo lỗi thiếu Khoáng', () => {
    const api = createLocalIdleApi(() => 0, demoState(0, 'new'));
    const before = api.view();
    const r = api.forge('weapon', 1);
    expect(r.ok).toBe(true);
    expect(api.view().linhThach).toBeLessThan(before.linhThach);
    expect(api.view().ores.kt_thanh_mach).toBeLessThan(before.ores.kt_thanh_mach!);
    const poor = createLocalIdleApi(() => 0, { ...demoState(0, 'new'), ores: {} });
    expect(poor.forge('weapon', 1)).toEqual({ ok: false, err: 'ore' });
    expect(api.forge('weapon', 9)).toEqual({ ok: false, err: 'bad_msg' });
  });
  it('Kinh Mạch: giá tăng, chạm trần theo cảnh giới', () => {
    const api = createLocalIdleApi(() => 0, { ...demoState(0, 'new'), linhThach: 1e6 });
    const cap = kmCap(api.view());
    for (let i = 0; i < cap; i++) expect(api.km('cong').ok).toBe(true);
    expect(api.km('cong')).toEqual({ ok: false, err: 'cap' });
  });
  it('Pháp Lệnh: lưu được, chiêu lạ bị từ chối', () => {
    const api = createLocalIdleApi(() => 0, demoState(0, 'mid'));
    const v = api.view();
    expect(api.tactics(v.tactics.slice().reverse().map((r, k) => ({ ...r, slot: k })), v.ult).ok).toBe(true);
    expect(api.view().tactics[0]!.skill).toBe(v.tactics[v.tactics.length - 1]!.skill);
    expect(api.tactics([{ slot: 0, skill: 'khong_co', when: { kind: 'ready' } }])).toEqual({ ok: false, err: 'skill' });
  });
  it('cày: chọn Tầng chưa mở bị từ chối, trận thắng ghi tiến độ', () => {
    const api = createLocalIdleApi(() => 0, demoState(0, 'mid'));
    expect(api.farmStart('ai_nk_1', 99)).toEqual({ ok: false, err: 'tier' });
    expect(api.farmStart('ai_nk_1', 1).ok).toBe(true);
    const b = api.tickFarm();
    expect(b).not.toBeNull();
    expect(b!.events.length).toBeGreaterThan(0);
    expect(api.farmStop().ok).toBe(true);
    expect(api.farmStop()).toEqual({ ok: false, err: 'no_farm' });
  });
  it('Thu Hoạch: trần 8 giờ, mốc cập nhật, không cộng dồn khi vào lại', () => {
    let now = 1_000_000_000;
    const api = createLocalIdleApi(() => now, demoState(now, 'mid', 20));
    const rep = api.claimHarvest();
    expect(rep).not.toBeNull();
    expect(rep!.capped).toBe(true);
    expect(rep!.seconds).toBe(8 * 3600);
    expect(api.claimHarvest()).toBeNull();
    now += 30_000;
    expect(api.claimHarvest()).toBeNull();
  });
});
