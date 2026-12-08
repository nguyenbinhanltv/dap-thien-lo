// Danh mục clip nhân vật của Diễn Võ Trường (mô-đun Nhân vật, Thư viện + Thanh tra): MỌI clip animation của từng model nhân vật (Kiếm tu nam, Kiếm tu nữ,
// Lâm Thồn) kèm nguồn (clip Tripo chung / clip Tripo riêng model), độ dài, lặp hay một lần và NƠI game dùng nó. Từ 07/12 mọi clip là clip Tripo
// (đã gỡ pose IK `pose_*` và bộ kt): tên clip = đúng thư viện Tripo của model (`heroClips.json`, như `templateOf`), dạng `<nhóm>_<tên>` (08/12);
// vai trò suy từ chính các bảng game dùng (`clipMapOf`, `BASIC_MOVES`, `castClipOf` của sân khấu, `idleClipFor`). Từ 08/12 ba model có cùng danh sách
// clip và một bảng clip (Lâm Thồn phát clip Kiếm tu). Thanh tra còn đối chiếu với bảng clip THẬT của model đã nạp (`ClipLab.clipsOf`),
// test đối chiếu với `templateOf` trên asset thật (clipCatalog.test.ts). Thuần dữ liệu, chỉ phòng tập dev.
//
// Đường phát thật ở sân khấu idle (`stagePresenter`): đòn thường đi FxMsg → `SkillPoses.onFx` → `perform('phi_kiem*')` (clip Tripo `atk_*`);
// chiêu / tuyệt chiêu / lướt đi `clipApi` → `playClip(castClipOf(...))`.
import { t } from '@dtl/content';
import { idleSkillPool } from '@dtl/content/idle-build';
import { clipMapOf, clipsOf, heroKeyOf } from '../character/heroModels';
import { hasIdleClip, idleClipFor, type IdleClipPlan } from '../character/idleClips';
import { BASIC_MOVES } from '../character/skillClips';
import type { CharState } from '../character/states';
import { castClipOf } from '../idle/clipApi';
import type { LabModel } from './clipLab';

/** Nhóm của Thư viện (thứ tự hiển thị). */
export type ClipCat = 'base' | 'basic' | 'skill' | 'ult' | 'react' | 'stage';
export const CLIP_CATS: readonly ClipCat[] = ['base', 'basic', 'skill', 'ult', 'react', 'stage'];

/**
 * Nguồn của clip: `tripo` clip Tripo chung (retarget từ rig nguồn clip chung của pipeline); `tripo_own` clip Tripo riêng của model (cờ `own` của `heroClips.json`: clip
 * riêng Kiếm tu, cả khi retarget sang rig Lâm Thồn; clip nữ cùng vai).
 */
export type ClipSrc = 'tripo' | 'tripo_own';

/** Một chỗ game dùng clip: khóa i18n `dienvo.clipcat.use.<k>` + tham số. */
export interface ClipUse {
  k: string;
  a?: Record<string, string | number>;
}

export interface ClipEntry {
  name: string;
  cat: ClipCat;
  src: ClipSrc;
  /** Giây ở nhịp gốc (dữ liệu; Thanh tra thay bằng độ dài clip thật khi model đã nạp). */
  dur: number;
  loop: boolean;
  uses: ClipUse[];
  /** Game không phát clip này trên model này (không thấy chỗ gọi). */
  unused: boolean;
}

/** Chủ (owner) của mục clip trong Thư viện theo model: Kiếm tu nam / nữ / Lâm Thồn. */
export const CLIP_OWNER: Readonly<Record<LabModel, string>> = { m: 'kiem_tu', f: 'kiem_tu_nu', lt: 'lam_thon' };
/** Model của chủ mục clip (`kiem_tu_nu` → nữ; `lam_thon` → Lâm Thồn; còn lại nam). */
export const modelOfOwner = (o: string | undefined): LabModel =>
  o === 'lam_thon' || o === 'lt' ? 'lt' : o === 'kiem_tu_nu' || o === 'f' ? 'f' : 'm';
/** Hướng tu (lối chơi) của mọi model: Kiếm tu (08/12: Lâm Thồn chỉ là model, cùng bộ chiêu và clip). */
const pathOfModel = (_g: LabModel): string => 'kiem_tu';

// trạng thái nền sân khấu idle đặt được. `dash`: lướt của chiêu lướt (`dashFrom`).
const STATE_ORDER: readonly CharState[] = ['idle', 'combatIdle', 'walk', 'run', 'hit', 'death', 'dash', 'attack'];
const REACT_STATES: ReadonlySet<CharState> = new Set(['dash']);

/** Tên clip của model `g` đúng như `templateOf` dựng (thư viện Tripo của model). */
export function expectedClipNames(g: LabModel): string[] {
  return Object.keys(clipsOf(heroKeyOf(g)));
}

interface RoleAcc {
  uses: ClipUse[];
  cat?: ClipCat;
}
const CAT_RANK: Record<ClipCat, number> = { ult: 0, skill: 1, basic: 2, react: 3, stage: 4, base: 5 };

const skillName = (id: string): string => t(`skill.${id}.name`);
const stateLabel = (st: CharState): string => t(`dienvo.clipcat.state.${st}`);

const ROLES = new Map<string, Map<string, RoleAcc>>();
/** Vai trò của mọi clip trên model `g` (nhớ theo model + khóa thật). */
function rolesOf(g: LabModel): Map<string, RoleAcc> {
  const k = `${g}:${heroKeyOf(g)}`;
  let r = ROLES.get(k);
  if (!r) ROLES.set(k, (r = buildRoles(g)));
  return r;
}

/** Vai trò của mọi clip trên model `g`: tên clip → chỗ dùng + nhóm. */
function buildRoles(g: LabModel): Map<string, RoleAcc> {
  const key = heroKeyOf(g);
  const path = pathOfModel(g);
  const has = (n: string): boolean => hasIdleClip(n, key);
  const roles = new Map<string, RoleAcc>();
  const add = (name: string | undefined, cat: ClipCat, use: ClipUse): void => {
    if (!name) return;
    const r = roles.get(name) ?? { uses: [] };
    if (!r.uses.some((u) => u.k === use.k && JSON.stringify(u.a) === JSON.stringify(use.a))) r.uses.push(use);
    if (r.cat === undefined || CAT_RANK[cat] < CAT_RANK[r.cat]) r.cat = cat;
    roles.set(name, r);
  };
  /** Clip mà cue thật sự phát trên model này (undefined nếu thư viện không có). */
  const played = (p: IdleClipPlan): string | undefined => (has(p.clip) ? p.clip : undefined);
  // trạng thái nền (`clipMapOf`)
  const states = clipMapOf();
  for (const st of STATE_ORDER) {
    const cat: ClipCat = REACT_STATES.has(st) ? 'react' : st === 'attack' ? 'basic' : 'base';
    add(states[st], cat, { k: 'state', a: { st: stateLabel(st) } });
  }
  // đòn thường: `perform('phi_kiem*')` (FxMsg đòn thường, cả nhịp vung Biển Quái) = clip Tripo riêng `atk_*` nhịp 1 (`basicMoveClip`)
  Object.values(BASIC_MOVES).forEach((clip, i) => add(played({ clip, loop: false, then: null }), 'basic', { k: 'basic', a: { n: i + 1 } }));
  // chiêu / tuyệt chiêu / lướt: đúng hàm sân khấu dùng (`castClipOf`), cho từng chiêu của hướng tu
  for (const s of idleSkillPool(path, 100).values()) {
    const cc = castClipOf(s.id, path, key, !!s.ult);
    if (!cc) continue;
    const cat: ClipCat = s.ult ? 'ult' : s.kind === 'dash' ? 'react' : 'skill';
    add(cc.clip, cat, { k: s.ult ? 'ult' : 'skill', a: { s: skillName(s.id) } });
  }
  // vào sân (`clipApi` spawn), thắng, choáng, hất ngã → đứng dậy (mọi người chơi)
  add(played(idleClipFor({ t: 'enter' }, path)), 'stage', { k: 'enter' });
  add(played(idleClipFor({ t: 'win' }, path)), 'stage', { k: 'win' });
  add(played(idleClipFor({ t: 'stun' }, path)), 'react', { k: 'stun' });
  add(played(idleClipFor({ t: 'knockdown' }, path)), 'react', { k: 'knock' });
  add(played(idleClipFor({ t: 'getUp' }, path)), 'react', { k: 'getup' });
  return roles;
}

/**
 * Nhóm theo tiền tố tên (`<nhóm>_<tên>`, 08/12): mọi clip Tripo mang tiền tố nên nhóm của cây Thư viện đi theo tên (`react_hit` ở Phản ứng dù là
 * clip trạng thái `hit`); vai trò chỉ quyết nhóm cho tên không theo cấu trúc (clip sống lạ).
 */
const CAT_OF_PREFIX: Readonly<Record<string, ClipCat>> = { base: 'base', atk: 'basic', skill: 'skill', ult: 'ult', move: 'react', react: 'react', cue: 'stage' };
const prefixCat = (name: string): ClipCat | undefined => CAT_OF_PREFIX[name.slice(0, name.indexOf('_'))];

/**
 * Danh mục clip của model `g`. `names`: tên clip THẬT của model đã nạp (bỏ trống = dựng lại từ dữ liệu như `templateOf`); `durOf`: độ dài thật.
 * Sắp theo nhóm (`CLIP_CATS`), trong nhóm clip game phát trước, rồi theo tên.
 */
export function clipCatalog(
  g: LabModel,
  names: readonly string[] = expectedClipNames(g),
  durOf?: (name: string) => number | undefined,
): ClipEntry[] {
  const tripo = clipsOf(heroKeyOf(g));
  const roles = rolesOf(g);
  const out: ClipEntry[] = names.map((name) => {
    const meta = tripo[name];
    const r = roles.get(name);
    const uses = r?.uses ?? [];
    return {
      name,
      cat: prefixCat(name) ?? r?.cat ?? 'base',
      src: meta?.own ? 'tripo_own' : 'tripo',
      dur: durOf?.(name) ?? meta?.duration ?? 0,
      loop: meta?.loop ?? false,
      uses,
      unused: uses.length === 0,
    };
  });
  const rank = (c: ClipCat): number => CLIP_CATS.indexOf(c);
  return out.sort((a, b) => rank(a.cat) - rank(b.cat) || Number(a.unused) - Number(b.unused) || a.name.localeCompare(b.name));
}

/** Một dòng chữ đã i18n cho chỗ dùng. */
export const useText = (u: ClipUse): string => t(`dienvo.clipcat.use.${u.k}`, u.a ?? {});
/** Nhãn nguồn. */
export const srcText = (e: Pick<ClipEntry, 'src'>): string => t(`dienvo.clipcat.src.${e.src}`);
/** Dòng phụ ngắn cho Thư viện: nguồn · giây · lặp/một lần · cờ. */
export function entrySub(e: ClipEntry): string {
  const parts = [srcText(e), t(e.loop ? 'dienvo.lib.clip_loop' : 'dienvo.lib.clip_once', { s: e.dur.toFixed(1).replace('.', ',') })];
  if (e.unused) parts.push(t('dienvo.clipcat.unused'));
  return parts.join(' · ');
}

const LIVE = new Map<string, ClipEntry[]>();
/**
 * Danh mục theo bảng clip THẬT của model đã nạp (`ClipLab.clipsOf`: tên + độ dài clip three); rỗng (chưa nạp) thì dựng lại từ dữ liệu.
 * Nhớ theo danh sách tên (Thanh tra vẽ lại vài lần mỗi giây).
 */
export function liveCatalog(g: LabModel, real: readonly { name: string; dur: number }[]): ClipEntry[] {
  const k = `${g}:${heroKeyOf(g)}:${real.map((c) => c.name).join('|')}`;
  let out = LIVE.get(k);
  if (!out) {
    const dur = new Map(real.map((c) => [c.name, c.dur]));
    out = real.length ? clipCatalog(g, [...dur.keys()], (n) => dur.get(n)) : clipCatalog(g);
    if (LIVE.size > 16) LIVE.clear();
    LIVE.set(k, out);
  }
  return out;
}
