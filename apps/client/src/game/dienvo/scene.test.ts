import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import { DEFAULT_SCENARIO, Scene, buildRuns, dropStaleSkill, loadCatalog, needsApplyOnMount, runLabel, scenarioFromQuery, scenarioToQuery, shareUrl, skillIds, usesSkill, type DvArena, type Scenario } from './scene';
import type { IdleRun } from '../idle/mock';

describe('kịch bản phòng tập dựng được trận cho mọi đấu trường', () => {
  const arenas: DvArena[] = ['dummy', 'stage', 'monster', 'boss', 'tower', 'pvp']; // 'action' không phát lại (xem dưới)
  for (const arena of arenas) {
    it(arena, async () => {
      const runs = await buildRuns({ ...DEFAULT_SCENARIO, arena });
      expect(runs.length).toBe(arena === 'pvp' ? 2 : 1);
      for (const r of runs) expect(r.result.events.length).toBeGreaterThan(0);
    });
  }
  it('Lâm Thồn (chỉ là model, 08/12): cùng bộ chiêu Kiếm tu, trận như Kiếm tu, build mang model', async () => {
    const ids = await skillIds('lam_thon', 60);
    expect(ids).toEqual(await skillIds('kiem_tu', 60));
    const [r] = await buildRuns({ ...DEFAULT_SCENARIO, path: 'lam_thon', skill: ids[0]!, dummies: 3 });
    const [k] = await buildRuns({ ...DEFAULT_SCENARIO, path: 'kiem_tu', skill: ids[0]!, dummies: 3 });
    expect(r!.path).toBe('kiem_tu');
    expect(r!.build.model).toBe('lam_thon');
    expect(k!.build.model).toBeUndefined();
    expect(r!.result.events).toEqual(k!.result.events);
  });
  it('Luận Đạo: model đối thủ, Phân Ảnh, nhảy thẳng lượt 2', async () => {
    const runs = await buildRuns({ ...DEFAULT_SCENARIO, arena: 'pvp', oppPath: 'lam_thon', ghost: false });
    expect(runs.length).toBe(2);
    expect(runs[0]!.pvp).toMatchObject({ round: 0, oppPath: 'kiem_tu', oppModel: 'lam_thon', ghost: false });
    const r2 = await buildRuns({ ...DEFAULT_SCENARIO, arena: 'pvp', round: 2 });
    expect(r2.length).toBe(1);
    expect(r2[0]!.pvp).toMatchObject({ round: 1, last: true });
  });
  it('Chơi tay không có trận phát lại; Scene ở sân khấu khác loại thì tải trang với URL kịch bản mới', async () => {
    await expect(buildRuns({ ...DEFAULT_SCENARIO, arena: 'action' })).rejects.toThrow();
    const went: string[] = [];
    const g = globalThis as { location?: unknown };
    const had = 'location' in g;
    g.location ??= { href: 'http://h/dienvo' };
    try {
      const sc = new Scene(null, DEFAULT_SCENARIO, { navigate: (u) => void went.push(u) });
      await sc.set({ arena: 'action', level: 20 });
      expect(new URL(went[0]!).searchParams.get('play')).toBe('action');
      const ran: number[] = [];
      const sa = new Scene(null, { ...DEFAULT_SCENARIO, arena: 'action' }, { action: true, runner: async (s) => void ran.push(s.level), navigate: (u) => void went.push(u) });
      await sa.set({ level: 33 });
      expect(ran).toEqual([33]);
      expect(sa.running.level).toBe(33);
      await sa.set({ arena: 'tower' });
      expect(new URL(went[1]!).searchParams.get('arena')).toBe('tower');
    } finally {
      if (!had) delete g.location;
    }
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

/** Chiêu mở muộn (có ở cấp 100, không có ở cấp 1). */
async function lateSkill(): Promise<string> {
  const lo = new Set(await skillIds('kiem_tu', 1));
  return (await skillIds('kiem_tu', 100)).find((id) => !lo.has(id))!;
}

/** Sân khấu giả: ghi lại các trận được đẩy lên. */
function fakeStage() {
  const started: IdleRun[] = [];
  return { started, stage: { next: null as unknown, start: (r: IdleRun) => void started.push(r) } };
}

describe('kịch bản theo URL (bảng khớp trận đầu của frameLoop)', () => {
  it('mặc định = Hình nộm, Kiếm tu, cấp 60', () => {
    expect(scenarioFromQuery('?mute=1')).toEqual(DEFAULT_SCENARIO);
  });
  it('path/level/lab=<chiêu>/dummies/seed', () => {
    const s = scenarioFromQuery('?path=lam_thon&level=30&lab=skl_x&dummies=3&seed=7');
    expect(s).toMatchObject({ arena: 'dummy', path: 'lam_thon', level: 30, skill: 'skl_x', dummies: 3, seed: 7 });
    // hướng tu cũ đã gỡ (08/12): về Kiếm tu
    expect(scenarioFromQuery('?path=tuyet_thuc').path).toBe('kiem_tu');
  });
  it('lab=boss → Ải Chủ với Ải/Tầng; lab=dienvo không phải chiêu; số ngoài khoảng bị kẹp', () => {
    expect(scenarioFromQuery('?lab=boss&stage=ai_nk_2&tier=20')).toMatchObject({ arena: 'boss', stage: 'ai_nk_2', tier: 20, skill: '' });
    expect(scenarioFromQuery('?lab=dienvo').skill).toBe('');
    expect(scenarioFromQuery('?level=999&dummies=0&path=xx')).toMatchObject({ level: 100, dummies: 1, path: 'kiem_tu' });
  });
});

describe('nhãn trận đang phát', () => {
  it('đổi theo đấu trường/hướng tu/cấp/chiêu, không lộ id', async () => {
    const lt = await lateSkill();
    const a = runLabel(DEFAULT_SCENARIO);
    const b = runLabel({ ...DEFAULT_SCENARIO, path: 'lam_thon', level: 40, skill: lt });
    expect(a).toContain(t('dienvo.path.kiem_tu'));
    expect(b).toContain(t('dienvo.path.lam_thon'));
    expect(b).toContain(t(`skill.${lt}.name`));
    expect(b).not.toContain(lt);
    expect(runLabel({ ...DEFAULT_SCENARIO, arena: 'tower', floor: 12 })).toContain('12');
    expect(runLabel({ ...DEFAULT_SCENARIO, arena: 'monster' })).toContain(t('mon.mon_soi_xam'));
  });
});

describe('kiểm chiêu thử khi đổi hướng tu/cấp/đấu trường', () => {
  it('ô Chiêu chỉ ở đấu trường áp chiêu (Hình nộm/Quái/Ải Chủ)', () => {
    expect(['dummy', 'monster', 'boss'].every((a) => usesSkill(a as DvArena))).toBe(true);
    expect(['stage', 'tower', 'pvp'].some((a) => usesSkill(a as DvArena))).toBe(false);
  });
  it('dropStaleSkill: đổi Kiếm tu ↔ Lâm Thồn giữ chiêu (cùng bộ chiêu); chiêu lạ bị bỏ', async () => {
    const lt = await lateSkill();
    expect((await dropStaleSkill({ ...DEFAULT_SCENARIO, path: 'lam_thon', skill: lt })).dropped).toBe('');
    expect((await dropStaleSkill({ ...DEFAULT_SCENARIO, path: 'kiem_tu', skill: lt })).dropped).toBe('');
    const v = await dropStaleSkill({ ...DEFAULT_SCENARIO, path: 'kiem_tu', skill: 'skl_khong_co' });
    expect(v).toMatchObject({ dropped: 'skl_khong_co', s: { skill: '' } });
  });
  it('dropStaleSkill bỏ chiêu khi hạ cấp dưới mốc mở', async () => {
    const lo = new Set(await skillIds('kiem_tu', 1));
    const hi = (await skillIds('kiem_tu', 100)).find((id) => !lo.has(id));
    expect(hi).toBeDefined();
    expect((await dropStaleSkill({ ...DEFAULT_SCENARIO, level: 1, skill: hi! })).dropped).toBe(hi);
  });
  it('Scene: chọn chiêu mở muộn trên Lâm Thồn, đổi sang Kiếm tu giữ chiêu; hạ cấp → về mặc định, có thông báo đọc được', async () => {
    const lt = await lateSkill();
    const f = fakeStage();
    const sc = new Scene(f.stage as never);
    let changes = 0;
    sc.onChange(() => changes++);
    await sc.set({ path: 'lam_thon', skill: lt });
    expect(sc.error).toBe('');
    expect(sc.label()).toContain(t(`skill.${lt}.name`));
    expect(f.started.at(-1)!.build.model).toBe('lam_thon');
    await sc.set({ path: 'kiem_tu' });
    expect(sc.s.skill).toBe(lt);
    expect(sc.notice).toBe('');
    await sc.set({ level: 1 });
    expect(sc.s.skill).toBe('');
    expect(sc.running.path).toBe('kiem_tu');
    expect(sc.error).toBe('');
    expect(sc.notice).toContain(t(`skill.${lt}.name`));
    expect(sc.notice).not.toContain(lt);
    expect(f.started.length).toBe(3);
    expect(changes).toBe(3);
  });
  it('Scene: lỗi dựng trận giữ trận cũ và đưa bảng về kịch bản đang phát; lỗi đọc được', async () => {
    const f = fakeStage();
    const sc = new Scene(f.stage as never);
    await sc.set({ arena: 'boss', tier: 3 });
    expect(sc.error).not.toBe('');
    expect(sc.error).not.toContain('ai_nk_1');
    expect(sc.s.arena).toBe('dummy');
    expect(f.started.length).toBe(0);
  });
  it('Scene.init bỏ chiêu URL không hợp lệ mà không dựng lại trận', async () => {
    const lt = 'skl_khong_co';
    const f = fakeStage();
    const sc = new Scene(f.stage as never, { ...DEFAULT_SCENARIO, skill: lt });
    await sc.init();
    expect(sc.s.skill).toBe('');
    expect(sc.running.skill).toBe('');
    expect(f.started.length).toBe(0);
  });
});

describe('Chia sẻ kịch bản: URL đi về đúng kịch bản (Đ2)', () => {
  const cases: Partial<Scenario>[] = [
    {},
    { arena: 'dummy', path: 'lam_thon', level: 33, skill: 'skl_x', dummies: 4, seed: 99 },
    { arena: 'stage', stage: 'ai_nk_2', tier: 7 },
    { arena: 'monster', monster: 'mon_khac', count: 6, row: 'back', hostile: true, hpLock: false, skill: 'skl_y' },
    { arena: 'boss', stage: 'ai_nk_3', tier: 20, mech: 1, skill: 'skl_z' },
    { arena: 'tower', floor: 123, level: 1 },
    { arena: 'pvp', seed: 2 ** 31 - 1 },
    { arena: 'pvp', oppPath: 'lam_thon', ghost: false, round: 2 },
    { arena: 'action', path: 'lam_thon', level: 30, stage: 'ai_nk_2', tier: 3, actBoss: true, seed: 4 },
  ];
  for (const c of cases) {
    it(JSON.stringify(c), () => {
      const s: Scenario = { ...DEFAULT_SCENARIO, ...c };
      expect(scenarioFromQuery('?' + scenarioToQuery(s).toString())).toEqual(s);
      expect(scenarioFromQuery(new URL(shareUrl('http://localhost:5191/dienvo?mute=1', s)).search)).toEqual(s);
    });
  }
  it('trận đầu frameLoop khớp: Hình nộm có chiêu ghi lab=<chiêu>, Ải Chủ ghi lab=boss', () => {
    expect(scenarioToQuery({ ...DEFAULT_SCENARIO, skill: 'skl_x' }).get('lab')).toBe('skl_x');
    expect(scenarioToQuery({ ...DEFAULT_SCENARIO, arena: 'boss' }).get('lab')).toBe('boss');
    expect(scenarioToQuery({ ...DEFAULT_SCENARIO, arena: 'stage' }).has('lab')).toBe(false);
  });
  it('shareUrl ở trang /dienvo, giữ tham số hiển thị, bỏ tham số kịch bản cũ, luôn có mute=1', () => {
    const u = new URL(shareUrl('http://localhost:5191/dienvo?renderer=webgl2&fxq=low&lab=boss&tier=20&arena=boss#x', { ...DEFAULT_SCENARIO, arena: 'tower' }));
    expect(u.pathname).toBe('/dienvo');
    expect(u.searchParams.get('renderer')).toBe('webgl2');
    expect(u.searchParams.get('fxq')).toBe('low');
    expect(u.searchParams.has('dienvo')).toBe(false);
    expect(u.searchParams.get('mute')).toBe('1');
    expect(u.searchParams.get('arena')).toBe('tower');
    expect(u.searchParams.has('lab')).toBe(false);
    expect(u.searchParams.has('tier')).toBe(false);
    expect(u.hash).toBe('');
    // URL cũ trên trang game (`/?dienvo=gm`) về trang /dienvo, giữ GM thành `gm=1`
    const g = new URL(shareUrl('http://localhost:5191/?dienvo=gm&auto=dv', DEFAULT_SCENARIO));
    expect([g.pathname, g.searchParams.get('gm'), g.searchParams.has('dienvo'), g.searchParams.get('auto')]).toEqual(['/dienvo', '1', false, 'dv']);
  });
  it('Chơi tay ghi play=action (cờ chọn sân khấu ActionStage); play=action không kèm arena cũng là Chơi tay', () => {
    expect(scenarioToQuery({ ...DEFAULT_SCENARIO, arena: 'action' }).get('play')).toBe('action');
    expect(scenarioFromQuery('?play=action').arena).toBe('action');
    expect(new URL(shareUrl('http://h/?play=action&arena=action', { ...DEFAULT_SCENARIO, arena: 'tower' })).searchParams.has('play')).toBe(false);
  });
  it('dựng lại khi gắn chỉ với URL chia sẻ ở đấu trường khác Hình nộm', () => {
    expect(needsApplyOnMount('', { ...DEFAULT_SCENARIO, arena: 'boss' })).toBe(false);
    expect(needsApplyOnMount('?arena=dummy', DEFAULT_SCENARIO)).toBe(false);
    expect(needsApplyOnMount('?arena=tower', { ...DEFAULT_SCENARIO, arena: 'tower' })).toBe(true);
  });
});
