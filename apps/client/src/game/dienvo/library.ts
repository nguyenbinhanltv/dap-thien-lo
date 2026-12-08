// Thư viện của Diễn Võ Trường (DV2-0b): cây đối tượng theo mô-đun, dựng từ dữ liệu THẬT (không liệt kê cứng) — chiêu theo hướng tu
// (`idleSkillPool` + bộ chiêu Biển Quái `HORDE_KITS` + timeline FX `FX_TIMELINE`), nhân vật v4 + mọi clip của ba model (`clipCatalog.ts`), quái/tinh anh/đầu lĩnh
// (monsters.json) + Ải Chủ (`IDLE_BOSSES`), Đồ Phổ theo ô / phẩm chất / bộ (blueprints.json, qualities.json, sets.json), đấu trường + Ải của phòng tập.
// Chọn một mục = đặt `dvSelection` (selection.ts); riêng `scene` thì áp cảnh luôn qua `Scene.set` có sẵn. Logic thuần, UI ở ui/dienvo/shell/Library.tsx.
import { GLOSSARY, ITEM_SYS, MONSTERS, SETS, t } from '@dtl/content';
import { HORDE_KITS, IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_STAGES } from '@dtl/content/idle';
import { idleSkillPool } from '@dtl/content/idle-build';
import { IDLE_GEAR_SLOTS } from '@dtl/shared';
import CLIP_INFO from '../character/tripoV4Clips.json';
import { FLAGS } from '../../base/flags';
import { timelineIdsOf } from './layers';
import { CLIP_CATS, CLIP_OWNER, clipCatalog, entrySub, useText } from './clipCatalog';
import { LAB_MODELS } from './clipLab';
import { migrateClipNames } from './clipRename';
import { dvSelection, type DvKind, type DvSel } from './selection';
import { DV_ARENAS, DV_LEVEL_MAX, DV_PATHS, dvPathOf, shareUrl, type DvArena, type DvPath, type Scene } from './scene';
import { LIB_MODULES, type DvModule, type DvShell } from './modules';
import { histPush, matchAll, norm, terms } from './palette';

/** Một mục (lá) của cây. `key` duy nhất trong cả Thư viện (chiêu chung hai hướng tu khác chủ). */
export interface LibItem {
  key: string;
  kind: DvKind;
  id: string;
  owner?: string;
  /** Nhãn đã i18n (hoặc tên có sẵn trong dữ liệu: tên clip). */
  label: string;
  /** Dòng phụ nhỏ (đã i18n), '' nếu không. */
  sub: string;
  /** Chuỗi tìm thêm (id, chủ, FX…), không hiển thị. */
  hay: string;
  /** Id timeline FX của chiêu (`FX_TIMELINE`), bản `__aaa` trước. */
  fx?: string[];
  /** Chữ nhỏ canh phải của dòng (đã i18n; clip: độ dài), không có thì bỏ. */
  meta?: string;
}

/**
 * Nhóm của cây. Cây nhiều cấp (Nhân vật: nhân vật → nhóm clip → clip): `groups` là nhóm con, hiện SAU mục của chính nhóm.
 * Khóa nhóm duy nhất trong cả Thư viện (nhớ gập/mở theo khóa); nhóm con của cây Nhân vật giữ khóa phẳng cũ `char:<chủ>:<nhóm clip>`.
 */
export interface LibGroup {
  key: string;
  label: string;
  items: LibItem[];
  groups?: LibGroup[];
}

/** Mọi mục của nhóm kể cả nhánh con (theo thứ tự cây). */
export function groupItems(g: LibGroup): LibItem[] {
  return g.groups?.length ? [...g.items, ...g.groups.flatMap(groupItems)] : g.items;
}

/** Mọi nhóm của cây (kể cả nhóm con, cha trước con). */
export function allGroups(groups: readonly LibGroup[]): LibGroup[] {
  return groups.flatMap((g) => [g, ...allGroups(g.groups ?? [])]);
}

/** Khóa các nhóm tổ tiên của mục (gốc trước), [] nếu mục không nằm trong cây. */
export function groupPath(groups: readonly LibGroup[], itemKey: string): string[] {
  for (const g of groups) {
    if (g.items.some((it) => it.key === itemKey)) return [g.key];
    const sub = groupPath(g.groups ?? [], itemKey);
    if (sub.length) return [g.key, ...sub];
  }
  return [];
}

export type DvLibrary = Record<DvModule, LibGroup[]>;

/** Khóa ổn định của một mục: `<loại>:[<chủ>:]<id>` (dùng cho ★/gần đây, palette, nhớ lựa chọn). */
export const selKey = (s: DvSel): string => `${s.kind}:${s.owner ? `${s.owner}:` : ''}${s.id}`;

/** Mô-đun chứa loại đối tượng. */
export const moduleOfKind = (k: DvKind): DvModule =>
  k === 'scene' ? 'battle' : k === 'skill' ? 'skill' : k === 'char' || k === 'clip' ? 'char' : k === 'monster' || k === 'boss' ? 'monster' : 'item';

const item = (kind: DvKind, id: string, label: string, o: { owner?: string; sub?: string; hay?: string; fx?: string[]; meta?: string } = {}): LibItem => {
  const sel: DvSel = { kind, id, ...(o.owner ? { owner: o.owner } : {}) };
  return {
    key: selKey(sel),
    kind,
    id,
    ...(o.owner ? { owner: o.owner } : {}),
    label,
    sub: o.sub ?? '',
    hay: [id, o.owner ?? '', o.hay ?? ''].join(' '),
    ...(o.fx ? { fx: o.fx } : {}),
    ...(o.meta ? { meta: o.meta } : {}),
  };
};

const G = GLOSSARY as unknown as {
  realms: string[];
  qualities: string[];
  equipSlots: Record<string, string>;
  sets: Record<string, string>;
  idle: { stages: Record<string, string>; bosses: Record<string, string>; blueprints: Record<string, string> };
};
const pathName = (p: DvPath): string => t(`dienvo.path.${p}`);
const stageName = (id: string): string => G.idle.stages[id] ?? id;
const arenaName = (a: DvArena): string => t(`dienvo.arena.${a}`);

/** Id cảnh đặc biệt ngoài `DV_ARENAS`: Biển Quái = Chơi tay + kế hoạch bầy quái (`?play=horde`, núm `DvAction.knobs.horde`). */
export const HORDE_SCENE = 'horde';

// ---- từng cây ----

function battleTree(): LibGroup[] {
  const arenas = DV_ARENAS.map((a) => item('scene', a, arenaName(a), { hay: a === 'pvp' ? 'pvp luan dao' : '' }));
  arenas.push(item('scene', HORDE_SCENE, t('dienvo.act.horde'), { sub: arenaName('action'), hay: 'horde bien quai' }));
  const stages = [...IDLE_STAGES]
    .sort((a, b) => a.realm - b.realm || a.order - b.order)
    .map((s) => item('scene', s.id, stageName(s.id), { sub: G.realms[s.realm] ?? '', hay: G.realms[s.realm] ?? '' }));
  return [
    { key: 'battle:arena', label: t('dienvo.lib.g_arena'), items: arenas },
    { key: 'battle:stage', label: t('dienvo.lib.g_stage'), items: stages },
  ];
}

/** Nhóm cây Chiêu: một bộ chiêu cho mọi nhân vật (08/12: Lâm Thồn chỉ là model, dùng bộ chiêu Kiếm tu; soi chiêu trên model Lâm Thồn qua nhân vật soi). */
const SKILL_OWNERS: readonly DvPath[] = ['kiem_tu'];

function skillTree(): LibGroup[] {
  return SKILL_OWNERS.map((p) => {
    const horde = new Set(HORDE_KITS.find((k) => k.path === dvPathOf(p))?.skills.map((s) => s.skill) ?? []);
    const pool = [...idleSkillPool(dvPathOf(p), DV_LEVEL_MAX).values()];
    // tuyệt chiêu xuống cuối, giữ thứ tự dữ liệu trong từng nhóm
    pool.sort((a, b) => Number(!!a.ult) - Number(!!b.ult));
    const items = pool.map((s) => {
      const fx = timelineIdsOf(s.id);
      const tags = [s.ult ? t('dienvo.lib.ult') : '', horde.has(s.id) ? t('dienvo.act.horde') : '', fx.length ? t('dienvo.lib.fx', { n: fx.length }) : ''].filter(Boolean);
      return item('skill', s.id, t(`skill.${s.id}.name`), { owner: p, sub: tags.join(' · '), hay: [s.kind, ...fx, horde.has(s.id) ? 'horde bien quai' : ''].join(' '), fx });
    });
    return { key: `skill:${p}`, label: pathName(p), items };
  });
}

/** Thư viện clip Tripo đang hiển thị của nhân vật (low-poly mặc định, `?chr=hi` bản thường; khớp `v4KeyOf` của tripoV4.ts). */
const CLIP_LIB: Record<DvPath, () => keyof typeof CLIP_INFO.clips> = {
  kiem_tu: () => (FLAGS.chrHi ? 'nam' : 'lp'),
  lam_thon: () => (FLAGS.chrHi ? 'lt' : 'ltlp'),
};

export function clipNamesOf(p: DvPath): { name: string; dur: number; loop: boolean }[] {
  const lib = CLIP_INFO.clips[CLIP_LIB[p]()] as Record<string, { duration: number; loop: boolean }>;
  return Object.entries(lib).map(([name, c]) => ({ name, dur: c.duration, loop: c.loop }));
}

/** Khóa nút nhân vật (cấp 1) của cây Nhân vật: `char:<chủ clip>` (`CLIP_OWNER`). */
export const charNodeKey = (owner: string): string => `char:${owner}`;

/** Độ dài clip ở cột phải của dòng (`↻` = clip lặp). */
const clipDur = (dur: number, loop: boolean): string => `${loop ? '↻ ' : ''}${t('dienvo.lib.dur', { s: dur.toFixed(1).replace('.', ',') })}`;

/**
 * Nhân vật: nhóm đầu là hai nhân vật (Soi trận thử), rồi cây ba cấp chứa MỌI clip của từng model v4: nút nhân vật (Kiếm tu nam, nữ, Lâm Thồn)
 * → nhóm của danh mục clip (`clipCatalog.ts`: trạng thái nền / đòn thường / chiêu / tuyệt chiêu / phản ứng / vào sân–thắng) → clip (tên + độ dài;
 * dòng phụ = chỗ game dùng). Chủ mục clip = `CLIP_OWNER`.
 */
function charTree(): LibGroup[] {
  const out: LibGroup[] = [{ key: 'char:chars', label: t('dienvo.clipcat.chars'), items: DV_PATHS.map((p) => item('char', p, pathName(p), { sub: t('dienvo.lib.char_sub') })) }];
  for (const g of LAB_MODELS) {
    const owner = CLIP_OWNER[g];
    const cat = clipCatalog(g);
    const groups: LibGroup[] = [];
    for (const c of CLIP_CATS) {
      const list = cat.filter((e) => e.cat === c);
      if (!list.length) continue;
      groups.push({
        key: `char:${owner}:${c}`,
        label: t(`dienvo.clipcat.cat.${c}`),
        items: list.map((e) => {
          const uses = e.uses.map(useText).join(' · ');
          return item('clip', e.name, e.name, { owner, sub: uses || t('dienvo.clipcat.unused'), meta: clipDur(e.dur, e.loop), hay: `${uses} ${entrySub(e)}` });
        }),
      });
    }
    out.push({ key: charNodeKey(owner), label: t(`dienvo.anim.model.${g}`), items: [], groups });
  }
  return out;
}

function monsterTree(): LibGroup[] {
  const mon = (m: (typeof MONSTERS)[number]): LibItem => item('monster', m.id, t(`mon.${m.id}`), { sub: m.elem ? t(`elem.${m.elem}`) : '', hay: m.model ?? '' });
  const normal = MONSTERS.filter((m) => !m.boss && !m.elite).map(mon);
  const elite = MONSTERS.filter((m) => !m.boss && m.elite).map(mon);
  const boss = MONSTERS.filter((m) => m.boss).map(mon);
  const ac = IDLE_BOSSES.map((b) =>
    item('boss', b.id, G.idle.bosses[b.id] ?? t(`mon.${b.enemy}`), { sub: t('dienvo.lib.boss_sub', { stage: stageName(b.stage), tier: b.tier }), hay: `${b.enemy} ${b.stage} ${t(`mon.${b.enemy}`)}` }),
  );
  return [
    { key: 'monster:normal', label: t('dienvo.lib.g_mon_normal'), items: normal },
    { key: 'monster:elite', label: t('dienvo.lib.g_mon_elite'), items: elite },
    { key: 'monster:boss', label: t('dienvo.lib.g_mon_boss'), items: boss },
    { key: 'monster:ac', label: t('dienvo.lib.g_mon_ac'), items: ac },
  ];
}

/** Id mục phẩm chất: `q<n>` theo `ITEM_SYS.qualities[].id`. */
export const qualityId = (q: number): string => `q${q}`;

function itemTree(): LibGroup[] {
  const slots = IDLE_GEAR_SLOTS.map((slot) => ({
    key: `item:slot:${slot}`,
    label: G.equipSlots[slot] ?? slot,
    items: IDLE_BLUEPRINTS.filter((b) => b.slot === slot)
      .sort((a, b) => a.realm - b.realm)
      .map((b) => item('item', b.id, G.idle.blueprints[b.id] ?? b.id, { sub: G.realms[b.realm] ?? '', hay: `${slot} ${G.equipSlots[slot] ?? ''}` })),
  }));
  const quals = ITEM_SYS.qualities.map((q) => item('item', qualityId(q.id), G.qualities[q.id] ?? String(q.id), { sub: t('dienvo.lib.quality_sub', { n: q.affixes }) }));
  const sets = SETS.map((s) => item('item', s.id, G.sets[s.id] ?? s.id, { sub: t('dienvo.lib.set_sub', { n: s.pieces.length }), hay: s.pieces.join(' ') }));
  return [...slots, { key: 'item:quality', label: t('dienvo.lib.g_quality'), items: quals }, { key: 'item:set', label: t('dienvo.lib.g_set'), items: sets }];
}

let cache: DvLibrary | null = null;

/**
 * Dựng toàn bộ Thư viện (một lần, nhớ lại). `/dienvo?gm=1` (sân khấu phát trận của server): cây Trận rỗng vì áp cảnh sẽ ghi đè trận server.
 */
export function buildLibrary(o: { gm?: boolean } = {}): DvLibrary {
  if (cache && !o.gm) return cache;
  const lib: DvLibrary = { battle: o.gm ? [] : battleTree(), skill: skillTree(), char: charTree(), monster: monsterTree(), item: itemTree(), check: [] };
  if (!o.gm) cache = lib;
  return lib;
}

/** Mọi mục của Thư viện (palette Ctrl/⌘+K dùng chung nguồn). */
export function allItems(lib: DvLibrary): { mod: DvModule; item: LibItem }[] {
  const out: { mod: DvModule; item: LibItem }[] = [];
  for (const mod of LIB_MODULES) for (const g of lib[mod]) for (const it of groupItems(g)) out.push({ mod, item: it });
  return out;
}

export function findItem(lib: DvLibrary, kind: DvKind, id: string, owner?: string): LibItem | null {
  const key = selKey({ kind, id, ...(owner ? { owner } : {}) });
  for (const g of lib[moduleOfKind(kind)]) for (const it of groupItems(g)) if (it.key === key) return it;
  // Lâm Thồn dùng chung bộ chiêu Kiếm tu (08/12): cây chỉ có một bộ chiêu (chủ `kiem_tu`); chọn chiêu với chủ `lam_thon`
  // (`pick.skill(id, 'lam_thon')`, URL `owner=lam_thon`, lựa chọn đã nhớ) = mục Kiếm tu đổi chủ → Soi ra chiêu trên model Lâm Thồn.
  if (kind === 'skill' && owner === 'lam_thon') {
    const kt = findItem(lib, kind, id, 'kiem_tu');
    if (kt) return { ...kt, owner, key, hay: `${kt.hay} ${owner}` };
  }
  return null;
}

/** Khóa ★/gần đây của mục Thư viện trong kho chung với palette (`dtl.dienvo.fav` / `dtl.dienvo.hist`). */
export const libFavKey = (it: Pick<LibItem, 'key'>): string => `lib:${it.key}`;

// ---- dòng của cây (UI) ----

/** Nhóm giả của Thư viện: ★ yêu thích và Gần đây (theo mô-đun). */
export const FAV_G = 'fav';
export const RECENT_G = 'recent';

/** Dòng của cây: nhóm (`depth` 0 = gốc) hoặc mục (`depth` = cấp nhóm chứa + 1). `parent` = khóa nhóm cha ('' ở gốc); `n` = số mục cả nhánh. */
export type LibRow =
  | { t: 'g'; g: LibGroup; open: boolean; depth: number; parent: string; n: number }
  | { t: 'i'; g: LibGroup; it: LibItem; depth: number; parent: string };

/**
 * Cây của mô-đun (nhiều cấp): chưa gõ thì ★ + Gần đây + các nhóm (gập/mở từng cấp; nhóm gập ẩn cả nhánh); đang tìm thì chỉ mục khớp
 * (không dấu, tính cả nhãn các nhóm tổ tiên: "lam thon attack"), mọi nhóm trên đường tới mục khớp tự mở, `n` = số mục khớp của nhánh.
 */
export function libRows(groups: readonly LibGroup[], q: string, open: ReadonlySet<string>, fav: readonly string[], hist: readonly string[]): LibRow[] {
  const ts = terms(q);
  const rows: LibRow[] = [];
  const emit = (g: LibGroup, depth: number, parent: string, all: boolean): void => {
    const isOpen = all || open.has(g.key);
    rows.push({ t: 'g', g, open: isOpen, depth, parent, n: groupItems(g).length });
    if (!isOpen) return;
    for (const it of g.items) rows.push({ t: 'i', g, it, depth: depth + 1, parent: g.key });
    for (const x of g.groups ?? []) emit(x, depth + 1, g.key, all);
  };
  if (ts.length) {
    // lọc cả nhánh: nhóm còn khi có mục khớp ở chính nó hoặc ở nhánh con
    const filter = (g: LibGroup, up: string): LibGroup | null => {
      const gl = `${up} ${norm(g.label)}`;
      const items = g.items.filter((it) => matchAll(ts, `${norm(it.label)} ${norm(it.sub)} ${norm(it.hay)} ${gl}`));
      const subs = (g.groups ?? []).map((x) => filter(x, gl)).filter((x): x is LibGroup => !!x);
      return items.length || subs.length ? { ...g, items, ...(g.groups ? { groups: subs } : {}) } : null;
    };
    for (const g of groups) {
      const f = filter(g, '');
      if (f) emit(f, 0, '', true);
    }
    return rows;
  }
  const byKey = new Map<string, LibItem>();
  for (const g of groups) for (const it of groupItems(g)) byKey.set(libFavKey(it), it);
  const pick = (keys: readonly string[]): LibItem[] => keys.map((k) => byKey.get(k)).filter((x): x is LibItem => !!x);
  const extra: LibGroup[] = [
    { key: FAV_G, label: t('dienvo.lib.fav'), items: pick(fav) },
    { key: RECENT_G, label: t('dienvo.lib.recent'), items: pick(hist).slice(0, 8) },
  ];
  for (const g of [...extra.filter((x) => x.items.length), ...groups]) emit(g, 0, '', false);
  return rows;
}

// ---- nhóm mở (nhớ qua lần tải trang) ----

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const local = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const OPEN_KEY = 'dtl.dienvo.lib.open';
/** Dấu trong tập nhóm mở: tập đã qua cây nhiều cấp (07/12). Tập cũ (Thư viện phẳng) chưa có dấu thì `loadOpen` chuyển một lần. */
export const OPEN_TREE_MARK = '~tree';

/** Nút nhân vật ứng với lựa chọn: clip theo chủ, nhân vật theo hướng tu (Kiếm tu → Kiếm tu nam); không chọn gì → Kiếm tu nam. */
export function charNodeOf(sel: DvSel | null): string {
  if (sel?.kind === 'clip' && sel.owner) return charNodeKey(sel.owner);
  if (sel?.kind === 'char') return charNodeKey(sel.id === 'lam_thon' ? CLIP_OWNER.lt : CLIP_OWNER.m);
  return charNodeKey(CLIP_OWNER.m);
}

/**
 * Tập nhóm đang mở. Chưa nhớ gì: ★ + Gần đây + nhóm đầu mỗi mô-đun + CHỈ nút nhân vật đang chọn (nhóm clip bên trong mở sẵn).
 * Tập cũ của Thư viện phẳng (khóa `char:<chủ>:<nhóm>` vẫn cùng nghĩa, nay là nhóm con): mở thêm nút nhân vật chứa nhóm đã mở, không có thì nút
 * của nhân vật đang chọn; rồi ghi dấu để không chuyển lại (người dùng gập hết nút thì lần tải sau vẫn gập).
 */
export function loadOpen(lib: DvLibrary, sel: DvSel | null, store: Store | null = local()): Set<string> {
  const withNode = (s: Set<string>): Set<string> => {
    const node = charNodeOf(sel);
    s.add(node);
    for (const g of lib.char.find((x) => x.key === node)?.groups ?? []) s.add(g.key);
    return s;
  };
  try {
    const v = JSON.parse(store?.getItem(OPEN_KEY) ?? 'null') as unknown;
    if (Array.isArray(v)) {
      const s = new Set(v.filter((x): x is string => typeof x === 'string'));
      if (s.has(OPEN_TREE_MARK)) return s;
      s.add(OPEN_TREE_MARK);
      const parents = lib.char.filter((g) => g.groups?.some((x) => s.has(x.key)));
      for (const g of parents) s.add(g.key);
      return parents.length ? s : withNode(s);
    }
  } catch {
    /* về mặc định */
  }
  const s = new Set<string>([OPEN_TREE_MARK, FAV_G, RECENT_G]);
  for (const gs of Object.values(lib)) if (gs[0]) s.add(gs[0].key);
  return withNode(s);
}

export function saveOpen(s: ReadonlySet<string>, store: Store | null = local()): void {
  try {
    store?.setItem(OPEN_KEY, JSON.stringify([...s]));
  } catch {
    /* chặn bộ nhớ: chỉ mất phần nhớ nhóm mở */
  }
}

// ---- áp cảnh (dùng lại Scene.set / DvAction.set có sẵn) ----

export interface LibCtx {
  scene: Pick<Scene, 's' | 'set' | 'actionMode'>;
  act: { knobs: { horde: boolean }; set(p: { horde: boolean }): void } | null;
  shell: Pick<DvShell, 'mod' | 'setMod'>;
}

const STAGE_ARENAS: readonly DvArena[] = ['stage', 'boss', 'action'];

/**
 * Áp một mục cảnh: đấu trường → `Scene.set({ arena })` như nút ở nhóm Cảnh; Biển Quái → bật núm Biển Quái của Chơi tay (ở sân khấu phát lại:
 * tải trang Chơi tay với `play=horde`, như `Scene.set` đổi loại sân khấu); Ải → đặt Ải cho đấu trường dùng Ải (khác thì sang Thí Luyện).
 */
export async function applyScene(ctx: LibCtx, id: string, navigate: (url: string) => void = (u) => location.assign(u)): Promise<void> {
  const { scene, act } = ctx;
  if (id === HORDE_SCENE) {
    if (act) {
      if (!act.knobs.horde) act.set({ horde: true });
      return;
    }
    const u = new URL(shareUrl(location.href, { ...scene.s, arena: 'action' }));
    u.searchParams.set('play', 'horde');
    navigate(u.toString());
    return;
  }
  if ((DV_ARENAS as readonly string[]).includes(id)) {
    const a = id as DvArena;
    if (a === 'action' && act?.knobs.horde) act.set({ horde: false });
    await scene.set({ arena: a });
    return;
  }
  const st = IDLE_STAGES.find((s) => s.id === id);
  if (!st) return;
  const arena = scene.s.arena;
  if (arena === 'boss') {
    // Ải Chủ: Tầng phải có Ải Chủ (Tầng đầu tiên có boss của Ải mới); Ải không có Ải Chủ thì sang Thí Luyện
    const tiers = IDLE_BOSSES.filter((b) => b.stage === id).map((b) => b.tier);
    await scene.set(tiers.length ? { stage: id, tier: tiers.includes(scene.s.tier) ? scene.s.tier : tiers[0]! } : { arena: 'stage', stage: id, tier: Math.min(scene.s.tier, st.tiers) });
    return;
  }
  await scene.set({ stage: id, tier: Math.min(scene.s.tier, st.tiers), ...(STAGE_ARENAS.includes(arena) ? {} : { arena: 'stage' as const }) });
}

/** Chọn một mục (bấm ở Thư viện, palette, `__dienvo.select`): đặt lựa chọn, ghi "gần đây", về đúng mô-đun; cảnh thì áp luôn. */
export async function pickItem(ctx: LibCtx, it: LibItem): Promise<void> {
  dvSelection.set({ kind: it.kind, id: it.id, ...(it.owner ? { owner: it.owner } : {}) });
  histPush(libFavKey(it));
  const mod = moduleOfKind(it.kind);
  if (ctx.shell.mod !== mod) ctx.shell.setMod(mod);
  if (it.kind === 'scene' && !FLAGS.dienvoGm) await applyScene(ctx, it.id);
}

// ---- nhớ lựa chọn qua lần tải trang ----

export const SEL_KEY = 'dtl.dienvo.sel';

/** Đọc lựa chọn đã nhớ (chỉ khi mục còn trong Thư viện); không áp cảnh (trận đầu đã theo URL). */
export function loadSel(lib: DvLibrary, store: Store | null = local()): DvSel | null {
  try {
    const v = JSON.parse(store?.getItem(SEL_KEY) ?? 'null') as Partial<DvSel> | null;
    if (!v || typeof v.kind !== 'string' || typeof v.id !== 'string') return null;
    const it = findItem(lib, v.kind as DvKind, v.id, typeof v.owner === 'string' ? v.owner : undefined);
    return it ? { kind: it.kind, id: it.id, ...(it.owner ? { owner: it.owner } : {}) } : null;
  } catch {
    return null;
  }
}

export function saveSel(s: DvSel | null, store: Store | null = local()): void {
  try {
    store?.setItem(SEL_KEY, JSON.stringify(s));
  } catch {
    /* chặn bộ nhớ: chỉ mất phần nhớ lựa chọn */
  }
}

/** Khôi phục lựa chọn đã nhớ rồi nhớ mọi lần đổi; trả hàm gỡ. */
export function persistSelection(lib: DvLibrary, store: Store | null = local()): () => void {
  migrateClipNames(); // tên clip `<nhóm>_<tên>` (08/12): chuyển một lần lựa chọn / ★ / ghi chú theo tên cũ
  if (!dvSelection.get()) {
    const s = loadSel(lib, store);
    if (s) dvSelection.set(s);
  }
  return dvSelection.on((s) => saveSel(s, store));
}
