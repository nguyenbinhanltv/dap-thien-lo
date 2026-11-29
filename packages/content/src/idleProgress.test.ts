import { describe, expect, it } from 'vitest';
import { simulateProfile } from './idleProgress';

describe('idle: mô phỏng tiến độ', () => {
  const run = (profile: string) => simulateProfile(profile, { days: 5, path: 'kiem_tu', seed: 1 });

  it('xác định: cùng tham số cho cùng kết quả', () => {
    expect(JSON.stringify(run('vua'))).toBe(JSON.stringify(run('vua')));
  });

  it('người chơi chăm lên cấp nhanh hơn người lười, mốc theo thứ tự', () => {
    const cham = run('cham');
    const luoi = run('luoi');
    expect(cham.finalLevel).toBeGreaterThan(luoi.finalLevel);
    expect(cham.finalLevel).toBeGreaterThanOrEqual(10);
    const days = cham.milestones.map((m) => m.day);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(cham.activeHours).toBeGreaterThan(luoi.activeHours);
  });

  it('cấp 15 chỉ qua được sau Ải Chủ Đột Phá ac_nk_7', () => {
    const r = simulateProfile('cham', { days: 12, path: 'kiem_tu', seed: 1 });
    if (r.finalLevel > 15) expect(r.bosses).toContain('ac_nk_7');
    expect(r.finalLevel).toBeGreaterThan(15);
  });
});
