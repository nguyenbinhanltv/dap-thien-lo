import { describe, expect, it } from 'vitest';
import { mockLab } from './mock';

describe('phòng thử thuần client (mockLab)', () => {
  it('thử một chiêu lên hình nộm: trận arena, chiêu đó ra, hình nộm không đánh trả', async () => {
    const run = await mockLab({ skill: 'skl_thien_kiem_vu', dummies: 3, secs: 12 });
    expect(run.kind).toBe('arena');
    expect(run.build.skills.map((s) => s.id)).toEqual(['skl_thien_kiem_vu']);
    const casts = run.result.events.filter((e) => e.e === 'cast' && e.s === 'skl_thien_kiem_vu');
    expect(casts.length).toBeGreaterThan(1);
    expect(run.result.winner).toBe('timeout');
  });
  it('xem Ải Chủ: kind boss, có boss trong cấu hình phát', async () => {
    const run = await mockLab({ boss: true, stage: 'ai_nk_1', tier: 10, model: 'lam_thon' });
    expect(run.kind).toBe('boss');
    // model Lâm Thồn: build Kiếm tu mang model (chỉ là hình), trận như Kiếm tu
    expect(run.build.model).toBe('lam_thon');
    expect(run.path).toBe('kiem_tu');
    const kt = await mockLab({ boss: true, stage: 'ai_nk_1', tier: 10 });
    expect(run.result.events).toEqual(kt.result.events);
    expect(run.cfg.bossIds?.size).toBeGreaterThan(0);
    expect(run.result.seconds).toBeGreaterThan(20);
  });
  it('chiêu không có ở hướng đó thì báo lỗi rõ', async () => {
    await expect(mockLab({ skill: 'skl_khong_co' })).rejects.toThrow(/không có/);
  });
});
