import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENARIO, buildRuns, loadCatalog, skillIds, type DvArena } from './scene';

describe('kịch bản phòng tập dựng được trận cho mọi đấu trường', () => {
  const arenas: DvArena[] = ['dummy', 'stage', 'boss', 'tower', 'pvp'];
  for (const arena of arenas) {
    it(arena, async () => {
      const runs = await buildRuns({ ...DEFAULT_SCENARIO, arena });
      expect(runs.length).toBe(arena === 'pvp' ? 2 : 1);
      for (const r of runs) expect(r.result.events.length).toBeGreaterThan(0);
    });
  }
  it('Lâm Thồn và chiêu cụ thể', async () => {
    const ids = await skillIds('tuyet_thuc', 60);
    expect(ids.length).toBeGreaterThan(0);
    const [r] = await buildRuns({ ...DEFAULT_SCENARIO, path: 'tuyet_thuc', skill: ids[0]!, dummies: 3 });
    expect(r!.path).toBe('tuyet_thuc');
  });
  it('Ải Chủ ở Tầng không có boss báo lỗi (để UI hiện thông báo)', async () => {
    await expect(buildRuns({ ...DEFAULT_SCENARIO, arena: 'boss', tier: 3 })).rejects.toThrow();
  });
  it('danh mục Ải có Tầng Ải Chủ', async () => {
    const c = await loadCatalog();
    expect(c.stages.length).toBeGreaterThan(0);
    expect(Object.keys(c.bossTiers).length).toBeGreaterThan(0);
  });
});
