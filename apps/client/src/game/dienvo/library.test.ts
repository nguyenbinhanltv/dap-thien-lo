import { beforeEach, describe, expect, it } from 'vitest';
import { FX_TIMELINE, ITEM_SYS, MONSTER, SETS } from '@dtl/content';
import { HORDE_KITS, IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_STAGES } from '@dtl/content/idle';
import { idleSkillPool } from '@dtl/content/idle-build';
import { CLIP_CATS, CLIP_OWNER, expectedClipNames, modelOfOwner } from './clipCatalog';
import { LAB_MODELS } from './clipLab';
import {
  FAV_G,
  HORDE_SCENE,
  OPEN_KEY,
  OPEN_TREE_MARK,
  RECENT_G,
  allGroups,
  allItems,
  applyScene,
  buildLibrary,
  charNodeKey,
  charNodeOf,
  clipNamesOf,
  findItem,
  groupItems,
  groupPath,
  libFavKey,
  libRows,
  loadOpen,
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
      return id === 'kiem_tu' || id === 'lam_thon';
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
      for (const g of allGroups(lib[m])) {
        expect(groupItems(g).length, g.key).toBeGreaterThan(0);
        expect(g.label).not.toMatch(/^dienvo\./);
        for (const it of g.items) expect(it.label, it.key).not.toMatch(/^(dienvo|skill|mon)\./);
      }
    }
    expect(lib.check).toEqual([]);
  });
  it('khóa mục và khóa nhóm duy nhất trong cả Thư viện', () => {
    const keys = allItems(lib).map((x) => x.item.key);
    expect(new Set(keys).size).toBe(keys.length);
    const gk = LIB_MODULES.flatMap((m) => allGroups(lib[m]).map((g) => g.key));
    expect(new Set(gk).size).toBe(gk.length);
  });
  it('mọi id tồn tại trong dữ liệu gốc; loại mục khớp mô-đun', () => {
    for (const { mod, item } of allItems(lib)) {
      expect(exists(item.kind, item.id, item.owner), item.key).toBe(true);
      expect(moduleOfKind(item.kind)).toBe(mod);
    }
  });
  it('Chiêu: một bộ chiêu (Kiếm tu; Lâm Thồn chỉ là model, 08/12) đủ chiêu mô phỏng được; chiêu Biển Quái gắn nhãn; timeline FX là id có thật', () => {
    expect(lib.skill.map((g) => g.key)).toEqual(['skill:kiem_tu']);
    for (const p of ['kiem_tu']) {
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
  it('Nhân vật: hai nhân vật v4, rồi cây ba cấp nhân vật → nhóm clip → clip (đủ clip Tripo đang hiển thị, dòng có độ dài)', () => {
    expect(lib.char[0]!.items.map((i) => `${i.kind}:${i.id}`)).toEqual(['char:kiem_tu', 'char:lam_thon']);
    expect(lib.char.slice(1).map((g) => g.key)).toEqual(LAB_MODELS.map((g) => charNodeKey(CLIP_OWNER[g])));
    for (const g of LAB_MODELS) {
      const owner = CLIP_OWNER[g];
      const node = lib.char.find((x) => x.key === charNodeKey(owner))!;
      expect(node.items).toEqual([]);
      const groups = node.groups!;
      expect(groups.map((x) => x.key)).toEqual(CLIP_CATS.filter((c) => groups.some((x) => x.key === `char:${owner}:${c}`)).map((c) => `char:${owner}:${c}`));
      // nhãn nhóm con không lặp tên nhân vật (đã ở nút cha)
      for (const x of groups) expect(x.label).not.toContain(node.label);
      const ids = groupItems(node).map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual([...expectedClipNames(g)].sort());
      for (const i of groupItems(node)) {
        expect(i.owner).toBe(owner);
        expect(i.meta, i.key).toMatch(/\d+,\d/);
      }
    }
    for (const p of ['kiem_tu', 'lam_thon'] as const) {
      const owner = p === 'kiem_tu' ? CLIP_OWNER.m : CLIP_OWNER.lt;
      const ids = new Set(groupItems(lib.char.find((x) => x.key === charNodeKey(owner))!).map((i) => i.id));
      for (const c of clipNamesOf(p)) expect(ids.has(c.name), `${p}:${c.name}`).toBe(true);
    }
    // không còn chiêu "mượn tạm": mọi nhân vật dùng cùng một bộ clip (08/12), dòng phụ không ghi mượn
    const charNode = (g: 'm' | 'lt') => lib.char.find((x) => x.key === charNodeKey(CLIP_OWNER[g]))!;
    expect(groupItems(charNode('lt')).some((i) => i.sub.includes('(mượn tạm)'))).toBe(false);
    expect(groupItems(charNode('m')).some((i) => i.sub.includes('(mượn tạm)'))).toBe(false);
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
  it('`/dienvo?gm=1`: cây Trận rỗng (không ghi đè trận của server)', () => {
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

describe('Thư viện: cây nhiều cấp', () => {
  const nam = charNodeKey(CLIP_OWNER.m);
  const lt = charNodeKey(CLIP_OWNER.lt);
  it('dòng có cấp + nhóm cha; nút gập ẩn cả nhánh; số đếm = mục cả nhánh', () => {
    const shut = libRows(lib.char, '', new Set(), [], []);
    expect(shut.map((r) => (r.t === 'g' ? r.g.key : 'i'))).toEqual(lib.char.map((g) => g.key));
    expect(shut.every((r) => r.t === 'g' && r.depth === 0 && r.parent === '')).toBe(true);
    const node = lib.char.find((g) => g.key === nam)!;
    expect(shut.find((r) => r.g.key === nam)).toMatchObject({ n: groupItems(node).length });
    // mở nút mà nhóm con gập: chỉ thấy nhóm con (cấp 1); mở thêm một nhóm con: thấy clip (cấp 2)
    const sub = node.groups![0]!;
    const rows = libRows(lib.char, '', new Set([nam]), [], []);
    const subs = rows.filter((r) => r.parent === nam);
    expect(subs.map((r) => r.t === 'g' && r.g.key)).toEqual(node.groups!.map((g) => g.key));
    expect(subs.every((r) => r.t === 'g' && r.depth === 1 && !r.open)).toBe(true);
    const deep = libRows(lib.char, '', new Set([nam, sub.key]), [], []);
    const clips = deep.filter((r) => r.t === 'i');
    expect(clips.length).toBe(sub.items.length);
    expect(clips.every((r) => r.depth === 2 && r.parent === sub.key)).toBe(true);
    // nhóm con mở nhưng nút cha gập: vẫn ẩn
    expect(libRows(lib.char, '', new Set([sub.key]), [], []).some((r) => r.t === 'i')).toBe(false);
  });
  it('tìm xuyên cấp: nhánh khớp tự mở, nhãn tổ tiên cũng khớp ("lam thon atk_")', () => {
    const rows = libRows(lib.char, 'lam thon atk_', new Set(), [], []);
    const items = rows.filter((r) => r.t === 'i');
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((r) => r.t === 'i' && r.it.owner === CLIP_OWNER.lt && r.it.id.startsWith('atk_'))).toBe(true);
    expect(rows.filter((r) => r.t === 'g').every((r) => r.t === 'g' && r.open)).toBe(true);
    expect(rows[0]).toMatchObject({ t: 'g', depth: 0, g: { key: lt }, n: items.length });
    // từ khóa chỉ có ở clip: mọi nút nhân vật có clip đó đều hiện
    const all = libRows(lib.char, 'ult_van_kiem', new Set(), [], []);
    expect(new Set(all.filter((r) => r.t === 'g' && r.depth === 0).map((r) => r.g.key)).size).toBe(LAB_MODELS.length);
    expect(libRows(lib.char, 'zzzqqq', new Set(), [], [])).toEqual([]);
  });
  it('groupPath: đường nhóm tổ tiên của mục; ★ nhận cả clip ở cấp sâu', () => {
    const it = findItem(lib, 'clip', 'atk_1', CLIP_OWNER.lt)!;
    expect(groupPath(lib.char, it.key)).toEqual([lt, `char:${CLIP_OWNER.lt}:basic`]);
    expect(groupPath(lib.char, 'clip:khong_co:x')).toEqual([]);
    const rows = libRows(lib.char, '', new Set([FAV_G]), [libFavKey(it)], []);
    expect(rows[1]).toMatchObject({ t: 'i', it: { key: it.key }, depth: 1, parent: FAV_G });
  });
  it('nhóm mở mặc định: CHỈ nút nhân vật đang chọn (nhóm clip trong đó mở sẵn)', () => {
    const empty = mem();
    const s = loadOpen(lib, null, empty);
    expect(s.has(nam)).toBe(true);
    expect(s.has(lt)).toBe(false);
    expect(s.has(OPEN_TREE_MARK) && s.has(FAV_G) && s.has('char:chars')).toBe(true);
    for (const g of lib.char.find((x) => x.key === nam)!.groups!) expect(s.has(g.key)).toBe(true);
    const s2 = loadOpen(lib, { kind: 'clip', id: 'base_guard', owner: CLIP_OWNER.lt }, empty);
    expect([s2.has(nam), s2.has(lt)]).toEqual([false, true]);
    expect(charNodeOf({ kind: 'char', id: 'lam_thon' })).toBe(lt);
    expect(charNodeOf({ kind: 'char', id: 'kiem_tu' })).toBe(nam);
  });
  it('tập nhóm mở cũ (Thư viện phẳng): khóa nhóm cũ vẫn dùng, mở thêm nút cha; có dấu rồi thì giữ nguyên', () => {
    const old = mem();
    old.setItem(OPEN_KEY, JSON.stringify(['char:chars', `char:${CLIP_OWNER.f}:basic`]));
    const s = loadOpen(lib, null, old);
    expect(s.has(`char:${CLIP_OWNER.f}:basic`) && s.has(charNodeKey(CLIP_OWNER.f)) && s.has(OPEN_TREE_MARK)).toBe(true);
    expect(s.has(nam)).toBe(false);
    // tập cũ không mở nhóm clip nào: mở nút của nhân vật đang chọn
    old.setItem(OPEN_KEY, JSON.stringify(['char:chars']));
    expect(loadOpen(lib, { kind: 'char', id: 'lam_thon' }, old).has(lt)).toBe(true);
    // đã qua cây (có dấu) và người dùng gập hết: không tự mở lại
    old.setItem(OPEN_KEY, JSON.stringify([OPEN_TREE_MARK]));
    expect([...loadOpen(lib, null, old)]).toEqual([OPEN_TREE_MARK]);
    old.setItem(OPEN_KEY, '{bad');
    expect(loadOpen(lib, null, old).has(nam)).toBe(true);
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
    const it = findItem(lib, 'skill', 'skl_kiem_khi_tram', 'kiem_tu')!;
    await pickItem(ctx, it);
    expect(dvSelection.get()).toEqual({ kind: 'skill', id: 'skl_kiem_khi_tram', owner: 'kiem_tu' });
    expect(ctx.shell.mod).toBe('skill');
    expect(log).toEqual([]);
  });
  it('chiêu với chủ lam_thon: cùng mục Kiếm tu nhưng đổi chủ (Soi ra chiêu trên model Lâm Thồn); hướng khác / loại khác thì không', async () => {
    const it = findItem(lib, 'skill', 'skl_kiem_khi_tram', 'lam_thon')!;
    expect(it).toMatchObject({ kind: 'skill', id: 'skl_kiem_khi_tram', owner: 'lam_thon', key: 'skill:lam_thon:skl_kiem_khi_tram' });
    await pickItem(ctxOf([]), it);
    expect(dvSelection.get()).toEqual({ kind: 'skill', id: 'skl_kiem_khi_tram', owner: 'lam_thon' });
    expect(findItem(lib, 'skill', 'skl_khong_co', 'lam_thon')).toBeNull();
    expect(findItem(lib, 'skill', 'skl_kiem_khi_tram', 'tuyet_thuc')).toBeNull();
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
    (globalThis as { location?: unknown }).location ??= { href: 'http://localhost:5173/dienvo' };
    await applyScene(ctxOf([]), HORDE_SCENE, (u) => urls.push(u));
    expect(new URL(urls[0]!).searchParams.get('play')).toBe('horde');
  });
  it('nhớ lựa chọn: lưu/đọc lại; mục không còn hoặc dữ liệu hỏng = null', () => {
    const s = mem();
    saveSel({ kind: 'clip', id: 'base_guard', owner: 'kiem_tu' }, s);
    expect(loadSel(lib, s)).toEqual({ kind: 'clip', id: 'base_guard', owner: 'kiem_tu' });
    // tên clip cũ (trước 08/12) không còn trong Thư viện: lựa chọn đã lưu bỏ (null), Diễn Võ mở mẫu mặc định
    saveSel({ kind: 'clip', id: 'idle_combat', owner: 'kiem_tu' }, s);
    expect(loadSel(lib, s)).toBeNull();
    saveSel({ kind: 'monster', id: 'khong_co' }, s);
    expect(loadSel(lib, s)).toBeNull();
    s.setItem('dtl.dienvo.sel', '{bad');
    expect(loadSel(lib, s)).toBeNull();
    const drop = persistSelection(lib, s);
    dvSelection.set({ kind: 'monster', id: 'mon_soi_xam' });
    expect(JSON.parse(s.m.get('dtl.dienvo.sel')!)).toEqual({ kind: 'monster', id: 'mon_soi_xam' });
    drop();
    expect(selKey({ kind: 'clip', id: 'base_guard', owner: 'kiem_tu' })).toBe('clip:kiem_tu:base_guard');
  });
});
