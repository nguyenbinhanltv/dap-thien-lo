import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENARIO, buildRuns, loadCatalog, skillIds, type DvArena } from './scene';

describe('kịch bản phòng tập dựng được trận cho mọi đấu trường', () => {
  const arenas: DvArena[] = ['dummy', 'stage', 'monster', 'boss', 'tower', 'pvp'];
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
  it('quái đóng băng không gây sát thương; đánh trả thì có', async () => {
    const dmgToMe = async (hostile: boolean) => {
      const [r] = await buildRuns({ ...DEFAULT_SCENARIO, arena: 'monster', hostile, count: 2 });
      return r!.result.events.filter((e) => e.e === 'hit' && e.b === 0).length;
    };
    expect(await dmgToMe(false)).toBe(0);
    expect(await dmgToMe(true)).toBeGreaterThan(0);
  });
  it('mọi quái trong dữ liệu dựng được', async () => {
    const c = await loadCatalog();
    for (const m of c.monsters.slice(0, 12)) {
      const [r] = await buildRuns({ ...DEFAULT_SCENARIO, arena: 'monster', monster: m.id, count: 1 });
      expect(r!.result.events.length).toBeGreaterThan(0);
    }
    await expect(buildRuns({ ...DEFAULT_SCENARIO, arena: 'monster', monster: 'khong_co' })).rejects.toThrow();
  });
  it('ép cơ chế Ải Chủ: chỉ còn một cơ chế, lỗi nếu chỉ số vượt', async () => {
    const c = await loadCatalog();
    const key = Object.keys(c.bossMechs).find((k) => c.bossMechs[k]!.length > 0)!;
    const [stage, tier] = key.split(':');
    const [r] = await buildRuns({ ...DEFAULT_SCENARIO, arena: 'boss', stage: stage!, tier: Number(tier), mech: 0 });
    expect(r!.result.events.length).toBeGreaterThan(0);
    await expect(buildRuns({ ...DEFAULT_SCENARIO, arena: 'boss', stage: stage!, tier: Number(tier), mech: 9 })).rejects.toThrow();
  });
  it('danh mục Ải có Tầng Ải Chủ', async () => {
    const c = await loadCatalog();
    expect(c.stages.length).toBeGreaterThan(0);
    expect(Object.keys(c.bossTiers).length).toBeGreaterThan(0);
  });
});
