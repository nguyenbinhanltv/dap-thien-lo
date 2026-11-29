import { describe, expect, it } from 'vitest';
import { bpDef, bpLevel, bpProgress, forgeCost, forgeOnce, harvest, meridianCap, meridianCost, newSave, qualityOdds, maxTier, stageOf, swapDelta, buildOf, powerOf } from './model';
import { createLocalIdleApi } from './api';
import { demoSave } from './demo';

describe('idle model', () => {
  it('Đồ Phổ: mở khóa và lên cấp theo mảnh', () => {
    const d = bpDef('dp_weapon_r0');
    expect(bpLevel(d, d.unlockShards - 1)).toBe(0);
    expect(bpLevel(d, d.unlockShards)).toBe(1);
    expect(bpLevel(d, d.unlockShards + d.levelShards[0]!)).toBe(2);
    const p = bpProgress(d, d.unlockShards + 1);
    expect(p).toMatchObject({ level: 1, have: 1, need: d.levelShards[0] });
    expect(bpProgress(d, 9999).maxed).toBe(true);
  });
  it('xác suất phẩm chất chuẩn hóa và dịch lên theo cấp Đồ Phổ', () => {
    const d = bpDef('dp_weapon_r0');
    const a = qualityOdds(d, 1);
    const b = qualityOdds(d, 5);
    expect(a.reduce((x, y) => x + y, 0)).toBeCloseTo(1);
    expect(b[3]! + b[4]!).toBeGreaterThan(a[3]! + a[4]!);
  });
  it('rèn trừ Khoáng + Linh Thạch, thêm món vào túi, xác định', () => {
    const s = newSave(0);
    const c = forgeCost(bpDef('dp_weapon_r0'), s.level);
    const r = forgeOnce(s, 'dp_weapon_r0');
    if ('error' in r) throw new Error(r.error);
    expect(r.save.ores.kt_thanh_mach).toBe(600 - c.ore);
    expect(r.save.linhThach).toBe(600 - c.linhThach);
    expect(r.save.bag).toHaveLength(1);
    const r2 = forgeOnce(s, 'dp_weapon_r0');
    expect('error' in r2 ? null : r2.item).toEqual(r.item);
  });
  it('rèn báo lỗi thiếu tài nguyên hoặc chưa mở khóa', () => {
    const s = newSave(0);
    expect(forgeOnce({ ...s, ores: {} }, 'dp_weapon_r0')).toEqual({ error: 'ore' });
    expect(forgeOnce({ ...s, linhThach: 0 }, 'dp_weapon_r0')).toEqual({ error: 'linhThach' });
    expect(forgeOnce({ ...s, blueprints: {} }, 'dp_weapon_r0')).toEqual({ error: 'locked' });
  });
  it('Kinh Mạch: giá tăng, trần theo cảnh giới', () => {
    expect(meridianCost(1)).toBeGreaterThan(meridianCost(0));
    expect(meridianCap(1)).toBe(10);
    const api = createLocalIdleApi(() => 0, { ...newSave(0), linhThach: 1e6 });
    for (let i = 0; i < 10; i++) expect(api.buyMeridian('cong').ok).toBe(true);
    expect(api.buyMeridian('cong')).toEqual({ ok: false, error: 'idle.err.cap' });
  });
  it('mặc đồ tốt hơn thì Δ lực chiến dương', () => {
    const s = demoSave(0, 'mid');
    const better = { ...s.bag[0]!, q: 5 as const, bp: 5, plus: 10 };
    expect(swapDelta(s, better).lc).toBeGreaterThan(0);
    expect(powerOf(buildOf(s)).lc).toBeGreaterThan(0);
  });
  it('Ải: chọn Tầng bị Ải Chủ chặn', () => {
    const s = newSave(0);
    const st = stageOf('ai_nk_1');
    expect(maxTier(s, st)).toBe(1);
    expect(maxTier({ ...s, clears: { ai_nk_1: 9 } }, st)).toBe(10);
    expect(maxTier({ ...s, clears: { ai_nk_1: 10 } }, st)).toBe(10);
  });
  it('Thu Hoạch: trần 8 giờ, mốc cập nhật, đăng nhập lại không cộng dồn', () => {
    const now = 1_000_000_000;
    const s = { ...demoSave(now, 'mid'), lastSettleTs: now - 20 * 3600 * 1000 };
    const { save, report } = harvest(s, now);
    expect(report.capped).toBe(true);
    expect(report.seconds).toBe(8 * 3600);
    expect(save.lastSettleTs).toBe(now);
    const api = createLocalIdleApi(() => now, save);
    expect(api.claimHarvest()).toBeNull();
  });
  it('trận thắng ghi tiến độ và thưởng', () => {
    const api = createLocalIdleApi(() => 0, demoSave(0, 'mid'));
    const before = api.get();
    const r = api.fight('ai_nk_1', 1, false);
    expect(r.ok).toBe(true);
    if (r.ok && r.summary.winner === 'A') expect(api.get().linhThach).toBeGreaterThan(before.linhThach);
  });
});
