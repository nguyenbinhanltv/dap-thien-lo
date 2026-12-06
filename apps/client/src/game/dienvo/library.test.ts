import { beforeEach, describe, expect, it } from 'vitest';
import { FX_TIMELINE, ITEM_SYS, MONSTER, SETS } from '@dtl/content';
import { HORDE_KITS, IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_STAGES } from '@dtl/content/idle';
import { idleSkillPool } from '@dtl/content/idle-build';
import { CLIP_CATS, CLIP_OWNER, expectedClipNames, modelOfOwner } from './clipCatalog';
import { LAB_MODELS } from './clipLab';
import {
  FAV_G,
  HORDE_SCENE,
  RECENT_G,
  allItems,
  applyScene,
  buildLibrary,
  clipNamesOf,
  findItem,
  libFavKey,
  libRows,
  loadSel,
  moduleOfKind,
  persistSelection,
  pickItem,
  qualityId,
  saveSel,
  selKey,
  type LibCtx,
} from './library';
import { LIB_MODULES, type DvModule } from './modules';
import { DV_ARENAS, DEFAULT_SCENARIO, type Scenario } from './scene';
import { dvSelection } from './selection';

const lib = buildLibrary();
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

/** Mục có thật trong dữ liệu gốc? */
function exists(kind: string, id: string, owner?: string): boolean {
  switch (kind) {
    case 'scene':
      return id === HORDE_SCENE || (DV_ARENAS as readonly string[]).includes(id) || IDLE_STAGES.some((s) => s.id === id);
    case 'skill':
      return !!owner && idleSkillPool(owner, 1e9).has(id);
    case 'char':
      return id === 'kiem_tu' || id === 'tuyet_thuc';
    case 'clip':
      return !!owner && expectedClipNames(modelOfOwner(owner)).includes(id);
    case 'monster':
      return MONSTER.has(id);
    case 'boss':
      return IDLE_BOSSES.some((b) => b.id === id);
    case 'item':
      return IDLE_BLUEPRINTS.some((b) => b.id === id) || SETS.some((s) => s.id === id) || ITEM_SYS.qualities.some((q) => qualityId(q.id) === id);
  }
  return false;
}

describe('Thư viện: dữ liệu thật', () => {
  it('mỗi mô-đun có cây không rỗng (Kiểm để trống), nhóm nào cũng có mục, nhãn đã dịch', () => {
    for (const m of LIB_MODULES) {
      expect(lib[m].length, m).toBeGreaterThan(0);
      for (const g of lib[m]) {
        expect(g.items.length, g.key).toBeGreaterThan(0);
        expect(g.label).not.toMatch(/^dienvo\./);
        for (const it of g.items) expect(it.label, it.key).not.toMatch(/^(dienvo|skill|mon)\./);
      }
    }
    expect(lib.check).toEqual([]);
  });
  it('khóa mục và khóa nhóm duy nhất trong cả Thư viện', () => {
    const keys = allItems(lib).map((x) => x.item.key);
    expect(new Set(keys).size).toBe(keys.length);
    const gk = LIB_MODULES.flatMap((m) => lib[m].map((g) => g.key));
    expect(new Set(gk).size).toBe(gk.length);
  });
  it('mọi id tồn tại trong dữ liệu gốc; loại mục khớp mô-đun', () => {
    for (const { mod, item } of allItems(lib)) {
      expect(exists(item.kind, item.id, item.owner), item.key).toBe(true);
      expect(moduleOfKind(item.kind)).toBe(mod);
    }
  });
  it('Chiêu: đủ chiêu mô phỏng được của hai hướng tu; chiêu Biển Quái gắn nhãn; timeline FX là id có thật', () => {
    for (const p of ['kiem_tu', 'tuyet_thuc']) {
      const g = lib.skill.find((x) => x.key === `skill:${p}`)!;
      expect(g.items.map((i) => i.id).sort()).toEqual([...idleSkillPool(p, 100).keys()].sort());
      for (const k of HORDE_KITS.find((x) => x.path === p)?.skills ?? []) {
        const it = g.items.find((i) => i.id === k.skill);
        if (it) expect(it.hay).toContain('horde');
      }
    }
    const withFx = allItems(lib).filter((x) => x.item.fx?.length);
    expect(withFx.length).toBeGreaterThan(5);
    for (const { item } of withFx) for (const id of item.fx!) expect(FX_TIMELINE.has(id), id).toBe(true);
  });
  it('Nhân vật: hai nhân vật v4, rồi MỌI clip của ba model theo nhóm danh mục (đủ clip Tripo đang hiển thị + mọi pose)', () => {
    expect(lib.char[0]!.items.map((i) => `${i.kind}:${i.id}`)).toEqual(['char:kiem_tu', 'char:tuyet_thuc']);
    for (const g of LAB_MODELS) {
      const owner = CLIP_OWNER[g];
      const groups = lib.char.filter((x) => x.key.startsWith(`char:${owner}:`));
      expect(groups.map((x) => x.key.split(':')[2])).toEqual(CLIP_CATS.filter((c) => groups.some((x) => x.key.endsWith(`:${c}`))));
      const ids = groups.flatMap((x) => x.items.map((i) => i.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual([...expectedClipNames(g)].sort());
      for (const x of groups) for (const i of x.items) expect(i.owner).toBe(owner);
    }
    for (const p of ['kiem_tu', 'tuyet_thuc'] as const) {
      const owner = p === 'kiem_tu' ? CLIP_OWNER.m : CLIP_OWNER.lt;
      const ids = new Set(lib.char.filter((x) => x.key.startsWith(`char:${owner}:`)).flatMap((x) => x.items.map((i) => i.id)));
      for (const c of clipNamesOf(p)) expect(ids.has(c.name), `${p}:${c.name}`).toBe(true);
    }
  });
  it('Quái: thường / tinh anh / đầu lĩnh / Ải Chủ theo dữ liệu', () => {
    expect(lib.monster.map((g) => g.key)).toEqual(['monster:normal', 'monster:elite', 'monster:boss', 'monster:ac']);
    expect(lib.monster.find((g) => g.key === 'monster:ac')!.items.length).toBe(IDLE_BOSSES.length);
  });
  it('Vật phẩm: Đồ Phổ theo ô, phẩm chất, bộ', () => {
    const n = lib.item.filter((g) => g.key.startsWith('item:slot:')).reduce((a, g) => a + g.items.length, 0);
    expect(n).toBe(IDLE_BLUEPRINTS.length);
    expect(lib.item.find((g) => g.key === 'item:quality')!.items.length).toBe(ITEM_SYS.qualities.length);
    expect(lib.item.find((g) => g.key === 'item:set')!.items.length).toBe(SETS.length);
  });
  it('`?dienvo=gm`: cây Trận rỗng (không ghi đè trận của server)', () => {
    expect(buildLibrary({ gm: true }).battle).toEqual([]);
  });
});

describe('Thư viện: dòng của cây', () => {
  it('tìm không dấu: "kiem" ra chiêu kiếm, nhóm mở hết; không khớp thì rỗng', () => {
    const rows = libRows(lib.skill, 'kiem', new Set(), [], []);
    const items = rows.filter((r) => r.t === 'i');
    expect(items.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.t === 'g').every((r) => r.t === 'g' && r.open)).toBe(true);
    expect(libRows(lib.skill, 'Kiếm Khí Trảm', new Set(), [], []).some((r) => r.t === 'i' && r.it.id === 'skl_kiem_khi_tram')).toBe(true);
    expect(libRows(lib.skill, 'zzzqqq', new Set(), [], [])).toEqual([]);
  });
  it('chưa gõ: ★ và Gần đây lên đầu (chỉ mục của mô-đun), nhóm gập thì ẩn mục', () => {
    const sk = lib.skill[0]!.items[0]!;
    const mon = lib.monster[0]!.items[0]!;
    const rows = libRows(lib.skill, '', new Set([FAV_G]), [libFavKey(sk), libFavKey(mon)], [libFavKey(sk)]);
    expect(rows[0]).toMatchObject({ t: 'g', open: true });
    expect(rows[0]!.g.key).toBe(FAV_G);
    expect(rows[1]).toMatchObject({ t: 'i', it: { key: sk.key } });
    // ★ chỉ có mục Chiêu; Gần đây gập; nhóm chiêu gập
    expect(rows.filter((r) => r.g.key === FAV_G && r.t === 'i').length).toBe(1);
    expect(rows.find((r) => r.t === 'g' && r.g.key === RECENT_G)).toMatchObject({ open: false });
    expect(rows.filter((r) => r.t === 'i').length).toBe(1);
  });
});

describe('Thư viện: chọn', () => {
  beforeEach(() => dvSelection.set(null));
  const ctxOf = (log: string[], s: Partial<Scenario> = {}, act: LibCtx['act'] = null): LibCtx & { shell: { mod: DvModule } } => {
    const shell = { mod: 'battle' as DvModule, setMod: (m: DvModule) => void (shell.mod = m) };
    const scene = {
      s: { ...DEFAULT_SCENARIO, ...s },
      actionMode: !!act,
      set: async (p: Partial<Scenario>) => void log.push(JSON.stringify(p)),
    };
    return { scene, act, shell } as unknown as LibCtx & { shell: { mod: DvModule } };
  };

  it('chọn chiêu: đặt dvSelection (kèm chủ), về mô-đun Chiêu, không đụng trận', async () => {
    const log: string[] = [];
    const ctx = ctxOf(log);
    const it = findItem(lib, 'skill', 'skl_kiem_khi_tram', 'tuyet_thuc')!;
    await pickItem(ctx, it);
    expect(dvSelection.get()).toEqual({ kind: 'skill', id: 'skl_kiem_khi_tram', owner: 'tuyet_thuc' });
    expect(ctx.shell.mod).toBe('skill');
    expect(log).toEqual([]);
  });
  it('chọn cảnh: áp cảnh qua Scene.set (đấu trường, Ải); Ải Chủ giữ Tầng có boss', async () => {
    const log: string[] = [];
    await pickItem(ctxOf(log), findItem(lib, 'scene', 'tower')!);
    expect(log.at(-1)).toBe(JSON.stringify({ arena: 'tower' }));
    await applyScene(ctxOf(log, { arena: 'dummy', tier: 10 }), 'ai_nk_2');
    expect(JSON.parse(log.at(-1)!)).toMatchObject({ arena: 'stage', stage: 'ai_nk_2' });
    await applyScene(ctxOf(log, { arena: 'boss', tier: 7 }), 'ai_nk_2');
    const p = JSON.parse(log.at(-1)!) as Partial<Scenario>;
    expect(IDLE_BOSSES.some((b) => b.stage === 'ai_nk_2' && b.tier === p.tier)).toBe(true);
  });
  it('Biển Quái: ở Chơi tay bật núm; ở phát lại tải trang Chơi tay với play=horde', async () => {
    const knobs = { horde: false };
    const act = { knobs, set: (p: { horde: boolean }) => void (knobs.horde = p.horde) };
    await applyScene(ctxOf([], {}, act), HORDE_SCENE);
    expect(knobs.horde).toBe(true);
    const urls: string[] = [];
    (globalThis as { location?: unknown }).location ??= { href: 'http://localhost:5173/?dienvo=1' };
    await applyScene(ctxOf([]), HORDE_SCENE, (u) => urls.push(u));
    expect(new URL(urls[0]!).searchParams.get('play')).toBe('horde');
  });
  it('nhớ lựa chọn: lưu/đọc lại; mục không còn hoặc dữ liệu hỏng = null', () => {
    const s = mem();
    saveSel({ kind: 'clip', id: 'idle', owner: 'kiem_tu' }, s);
    expect(loadSel(lib, s)).toEqual({ kind: 'clip', id: 'idle', owner: 'kiem_tu' });
    saveSel({ kind: 'monster', id: 'khong_co' }, s);
    expect(loadSel(lib, s)).toBeNull();
    s.setItem('dtl.dienvo.sel', '{bad');
    expect(loadSel(lib, s)).toBeNull();
    const drop = persistSelection(lib, s);
    dvSelection.set({ kind: 'monster', id: 'mon_soi_xam' });
    expect(JSON.parse(s.m.get('dtl.dienvo.sel')!)).toEqual({ kind: 'monster', id: 'mon_soi_xam' });
    drop();
    expect(selKey({ kind: 'clip', id: 'idle', owner: 'kiem_tu' })).toBe('clip:kiem_tu:idle');
  });
});
