// Danh mục clip nhân vật của Diễn Võ Trường (mô-đun Nhân vật, Thư viện + Thanh tra): MỌI clip animation còn lại của từng model v4
// (Kiếm tu nam, Kiếm tu nữ, Lâm Thồn) kèm nguồn (clip Tripo / pose IK kt / clip Tripo riêng nữ / tên game trỏ sang pose…), độ dài, lặp hay một lần
// và NƠI game dùng nó. Không có danh sách viết tay: tên clip dựng lại đúng như `templateOf` (tripoV4.ts) gộp thư viện Tripo (`tripoV4Clips.json`) +
// thư viện pose IK (`POSES`) + tên gọi riêng của bộ kt (`KT_ALIASES`); vai trò suy từ chính các bảng game dùng (`V4_CLIP_MAP`, `KT_*`, `castClipOf`
// của sân khấu, `idleClipFor`, `PATH_TP`, `pose` của chiêu). Thanh tra còn đối chiếu với bảng clip THẬT của model đã nạp (`ClipLab.clipsOf`), test
// đối chiếu với `templateOf` trên asset thật (clipCatalog.test.ts). Thuần dữ liệu, chỉ phòng tập dev.
//
// Đường phát thật ở sân khấu idle (`stagePresenter`): đòn thường và chiêu đi FxMsg → `SkillPoses.onFx` → `perform(poseOf(chiêu))` (pose `phi_kiem*` của
// v4 là clip Tripo attack* cắt nhịp, hoặc kt_atk1..3 khi có bộ kt); ngay sau đó `clipApi` ghi đè bằng clip chiêu (`castClipOf`, chỉ Kiếm tu) nếu có.
// Nên Lâm Thồn ra chiêu bằng pose IK của chiêu, còn pose IK chiêu của Kiếm tu bị clip chiêu che (ghi là "tham chiếu", không tính là phát).
import { METHOD_SKILLS, POSE, POSES, SKILLS, t } from '@dtl/content';
import { idleSkillPool } from '@dtl/content/idle-build';
import { poseIdsFor } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import {
  KT_ALIASES,
  KT_BASE,
  KT_BASIC,
  KT_STATE_POSES,
  V4_BASIC_POSES,
  V4_CLIP_MAP,
  clipsOf,
  v4KeyOf,
  type V4Key,
} from '../character/tripoV4';
import { idleClipFor } from '../character/idleClips';
import { POSE_BASE_CLIPS } from '../character/poseLib';
import type { CharState, ClipMap } from '../character/states';
import { castClipOf } from '../idle/clipApi';
import type { LabModel } from './clipLab';

/** Nhóm của Thư viện (thứ tự hiển thị). */
export type ClipCat = 'base' | 'basic' | 'skill' | 'ult' | 'react' | 'stage' | 'ik';
export const CLIP_CATS: readonly ClipCat[] = ['base', 'basic', 'skill', 'ult', 'react', 'stage', 'ik'];

/**
 * Nguồn của clip: `tripo` clip Tripo trong thư viện chung; `tripo_own` clip Tripo riêng của model (không có ở Kiếm tu nam bản thường, vd. clip nữ,
 * `kt_idle`, `ult_co_chi`); `pose_kt` pose IK bộ Tu Tiên; `pose_kt_tripo` tên pose kt nhưng nội dung là clip Tripo riêng (nữ: kt_win, kt_enter…; mọi bản low-poly: kt_idle); `alias` tên game
 * (vd. `enter_arena`) mà bộ kt trỏ sang một pose kt; `pose_basic` pose đòn thường `phi_kiem*` mà v4 dựng từ clip khác (`of`); `pose_ik` pose IK khác
 * (chiêu, Thân Pháp, bay…).
 */
export type ClipSrc = 'tripo' | 'tripo_own' | 'pose_kt' | 'pose_kt_tripo' | 'alias' | 'pose_basic' | 'pose_ik';

/**
 * Một chỗ game dùng clip: khóa i18n `dienvo.clipcat.use.<k>` + tham số; `fb` = chỉ khi tắt bộ kt (`?animx=0`); `ref` = chỉ là tham chiếu (dữ liệu trỏ
 * tới, hoặc bị clip khác ghi đè ngay / chỉ có sau cờ), không tính là game phát.
 */
export interface ClipUse {
  k: string;
  a?: Record<string, string | number>;
  fb?: boolean;
  ref?: boolean;
}

export interface ClipEntry {
  name: string;
  cat: ClipCat;
  src: ClipSrc;
  /** Tên clip/pose gốc khi `src` là `alias` / `pose_kt_tripo` (vd. `kt_enter`). */
  of?: string;
  /** Giây ở nhịp gốc (dữ liệu; Thanh tra thay bằng độ dài clip thật khi model đã nạp). */
  dur: number;
  loop: boolean;
  uses: ClipUse[];
  /** Chỉ dùng khi `?animx=0` (mọi chỗ dùng đều là dự phòng). */
  fallbackOnly: boolean;
  /** Game không phát clip này trên model này (không thấy chỗ gọi, hoặc `playClip` chặn pose kt trên model không có bộ kt). */
  unused: boolean;
}

/** Chủ (owner) của mục clip trong Thư viện theo model: Kiếm tu nam / nữ / Lâm Thồn. */
export const CLIP_OWNER: Readonly<Record<LabModel, string>> = { m: 'kiem_tu', f: 'kiem_tu_nu', lt: 'tuyet_thuc' };
/** Model của chủ mục clip (`kiem_tu_nu` → nữ; `tuyet_thuc` → Lâm Thồn; còn lại nam). */
export const modelOfOwner = (o: string | undefined): LabModel =>
  o === 'tuyet_thuc' || o === 'lt' ? 'lt' : o === 'kiem_tu_nu' || o === 'f' ? 'f' : 'm';
/** Hướng tu của model (Lâm Thồn = Tuyệt Thức Kiếm Tu). */
const pathOfModel = (g: LabModel): string => (g === 'lt' ? 'tuyet_thuc' : 'kiem_tu');

/** Model có bộ Tu Tiên kt (Kiếm tu nam/nữ khi `FLAGS.animx`), như `templateOf`. */
export const hasKt = (g: LabModel): boolean => FLAGS.animx && g !== 'lt';

const poseName = (id: string): string => `pose_${id}`;
const KT_RARE = ['pose_kt_idle_rare', 'pose_kt_idle_rare2'] as const;
// trạng thái nền sân khấu idle đặt được (bay / trên trời / niệm chú không còn chỗ nào đặt). `dash`: lướt của chiêu lướt (`dashFrom`).
const STATE_ORDER: readonly CharState[] = ['idle', 'combatIdle', 'walk', 'run', 'hit', 'death', 'dash', 'attack'];
const REACT_STATES: ReadonlySet<CharState> = new Set(['dash']);

/** Bảng trạng thái nền → clip mà model dùng, như `templateOf` (`kt`: có bộ kt). */
export function stateMapOf(key: V4Key, kt: boolean): ClipMap {
  const map: ClipMap = { ...POSE_BASE_CLIPS, ...V4_CLIP_MAP };
  if (!kt) return map;
  const tripo = clipsOf(key);
  for (const [st, id] of Object.entries(KT_STATE_POSES)) map[st as CharState] = poseName(id);
  for (const [st, id] of Object.entries(KT_BASE)) map[st as CharState] = tripo[id] ? id : poseName(id);
  return map;
}

/** Tên clip của model `g` đúng như `templateOf` dựng (thư viện Tripo + pose IK + tên gọi riêng của bộ kt). */
export function expectedClipNames(g: LabModel): string[] {
  const out = new Set<string>(Object.keys(clipsOf(v4KeyOf(g))));
  for (const p of POSES) out.add(poseName(p.id));
  if (hasKt(g)) for (const name of Object.keys(KT_ALIASES)) out.add(name);
  return [...out];
}

interface RoleAcc {
  uses: ClipUse[];
  cat?: ClipCat;
}
const CAT_RANK: Record<ClipCat, number> = { ult: 0, skill: 1, basic: 2, react: 3, stage: 4, base: 5, ik: 6 };

const skillName = (id: string): string => t(`skill.${id}.name`);
const stateLabel = (st: CharState): string => t(`dienvo.clipcat.state.${st}`);

const ROLES = new Map<string, Map<string, RoleAcc>>();
/** Vai trò của mọi clip trên model `g` (nhớ theo model + cờ bộ kt). */
function rolesOf(g: LabModel): Map<string, RoleAcc> {
  const k = `${g}:${v4KeyOf(g)}:${hasKt(g)}`;
  let r = ROLES.get(k);
  if (!r) ROLES.set(k, (r = buildRoles(g)));
  return r;
}

/** Vai trò của mọi clip trên model `g`: tên clip → chỗ dùng + nhóm. */
function buildRoles(g: LabModel): Map<string, RoleAcc> {
  const key = v4KeyOf(g);
  const kt = hasKt(g);
  const path = pathOfModel(g);
  const roles = new Map<string, RoleAcc>();
  const add = (name: string | undefined, cat: ClipCat, use: ClipUse): void => {
    if (!name) return;
    const r = roles.get(name) ?? { uses: [] };
    if (!r.uses.some((u) => u.k === use.k && JSON.stringify(u.a) === JSON.stringify(use.a) && !!u.fb === !!use.fb)) r.uses.push(use);
    if (r.cat === undefined || CAT_RANK[cat] < CAT_RANK[r.cat]) r.cat = cat;
    roles.set(name, r);
  };
  // trạng thái nền: bản đang dùng; bản tắt bộ kt (?animx=0) là dự phòng
  const on = stateMapOf(key, kt);
  const off = kt ? stateMapOf(key, false) : on;
  for (const st of STATE_ORDER) {
    const cat: ClipCat = REACT_STATES.has(st) ? 'react' : st === 'attack' ? 'basic' : 'base';
    add(on[st], cat, { k: 'state', a: { st: stateLabel(st) } });
    if (off[st] !== on[st]) add(off[st], cat, { k: 'state', a: { st: stateLabel(st) }, fb: true });
  }
  // đòn thường: `perform('phi_kiem*')` (FxMsg đòn thường, cả nhịp vung Biển Quái); pose đó trên v4 là kt_atk1..3 nén khung trúng (bộ kt), không thì
  // clip Tripo attack* cắt + đổi nhịp
  Object.keys(V4_BASIC_POSES).forEach((pid, i) => {
    const n = i + 1;
    const name = poseName(pid);
    add(name, 'basic', { k: 'basic', a: { n } });
    if (kt) add(poseName(KT_BASIC[pid]!), 'basic', { k: 'basic_src', a: { n, name } });
    add(V4_BASIC_POSES[pid], 'basic', { k: 'basic_src', a: { n, name }, ...(kt ? { fb: true } : {}) });
  });
  // chiêu / tuyệt chiêu / lướt: đúng hàm sân khấu dùng (`castClipOf`), cho từng chiêu của hướng tu
  for (const s of idleSkillPool(path, 100).values()) {
    const cc = castClipOf(s.id, path, key, !!s.ult);
    if (!cc) continue;
    const cat: ClipCat = s.ult ? 'ult' : s.kind === 'dash' ? 'react' : 'skill';
    const k = s.ult ? 'ult' : 'skill';
    const main = cc.clip.startsWith('pose_kt_') && !kt ? null : cc.clip;
    add(main ?? undefined, cat, { k, a: { s: skillName(s.id) } });
    // clip thay (Tripo) chỉ phát khi model không có bộ kt: trên model bộ kt là dự phòng `?animx=0`
    if (cc.fallback) add(cc.fallback.clip, cat, { k, a: { s: skillName(s.id) }, ...(kt ? { fb: true } : {}) });
  }
  // vào sân (chỉ Kiếm tu, `clipApi` spawn), thắng, choáng, hất ngã → đứng dậy (mọi người chơi)
  if (path === 'kiem_tu') add(idleClipFor({ t: 'enter' }, path).clip, 'stage', { k: 'enter' });
  const win = idleClipFor({ t: 'win' }, path);
  const winMain = win.clip.startsWith('pose_kt_') && !kt ? null : win.clip;
  if (winMain) add(winMain, 'stage', { k: 'win' });
  if (win.fallback) add(win.fallback, 'stage', { k: 'win', fb: kt });
  add(idleClipFor({ t: 'stun' }, path).clip, 'react', { k: 'stun' });
  add('knockdown', 'react', { k: 'knock' });
  add(kt ? 'getup' : 'get_up', 'react', { k: 'getup' });
  if (kt) add('get_up', 'react', { k: 'getup_alias' });
  // idle hiếm của bộ kt (đứng nghỉ lâu)
  if (kt) for (const c of KT_RARE) add(c, 'base', { k: 'rare' });
  // nội dung của tên gọi riêng bộ kt: pose kt (hoặc clip Tripo nữ cùng tên) phát dưới tên game
  if (kt)
    for (const [name, id] of Object.entries(KT_ALIASES))
      add(poseName(id), roles.get(name)?.cat ?? 'react', { k: 'alias_src', a: { name } });
  // pose IK của chiêu (trường `pose`, mọi đòn của chuỗi `poseIdsFor`): chiêu của hướng tu này mà sân khấu không có clip chiêu thay (`castClipOf`)
  // thì pose IK chính là động tác (Lâm Thồn); có clip thay thì clip ghi đè ngay (chỉ tham chiếu). Chiêu ngoài bộ chiêu idle: dữ liệu trỏ tới.
  // Bản Thân Pháp `<id>_tp` chỉ có sau cờ `?thanphap`.
  const pool = idleSkillPool(path, 100);
  const basic = new Set(Object.keys(V4_BASIC_POSES));
  for (const s of [...SKILLS, ...METHOD_SKILLS] as {
    id: string;
    pose?: string;
    ult?: boolean;
    kind?: string;
    combo?: { hits: unknown[] };
  }[]) {
    if (!s.pose) continue;
    const mine = pool.has(s.id);
    const cc = mine ? castClipOf(s.id, path, key, !!s.ult) : null;
    const over = !!cc && (kt || !cc.clip.startsWith('pose_kt_') || !!cc.fallback);
    const cat: ClipCat = !mine || over ? 'ik' : s.ult ? 'ult' : s.kind === 'dash' ? 'react' : 'skill';
    for (const id of poseIdsFor(s.pose, s.combo?.hits.length ?? 1)) {
      if (!POSE.has(id)) continue;
      if (!basic.has(id))
        add(
          poseName(id),
          cat,
          mine && !over
            ? { k: 'ik_skill', a: { s: skillName(s.id) } }
            : { k: mine ? 'ik_over' : 'ik_data', a: { s: skillName(s.id) }, ref: true },
        );
      if (POSE.has(`${id}_tp`)) add(poseName(`${id}_tp`), 'ik', { k: 'ik_tp', a: { p: id }, ref: true });
    }
  }
  return roles;
}

const catOfName = (name: string): ClipCat => {
  if (/^pose_kt_(atk)/.test(name)) return 'basic';
  if (/^pose_kt_(ult|ban_menh)/.test(name)) return 'ult';
  if (/^pose_kt_(cast|buff|heal|ngu|nghich|kiem_anh|truy|phan)/.test(name)) return 'skill';
  if (/^pose_kt_(dodge|stun|knock|getup|hit_h)/.test(name)) return 'react';
  if (/^pose_kt_(win|enter)/.test(name)) return 'stage';
  if (/^pose_kt_|^kt_/.test(name)) return 'base';
  // clip Tripo game không phát trên model này (vd. Lâm Thồn: ult_kiem, ult_co_chi, enter_arena): nhóm theo tên
  if (name.startsWith('pose_')) return 'ik';
  if (/^ult_/.test(name)) return 'ult';
  if (/^attack/.test(name)) return 'basic';
  if (/^(enter|victory|win)/.test(name)) return 'stage';
  if (/^(dodge|stun|knock|get_?up|hit)/.test(name)) return 'react';
  return 'base';
};

/**
 * Danh mục clip của model `g`. `names`: tên clip THẬT của model đã nạp (bỏ trống = dựng lại từ dữ liệu như `templateOf`); `durOf`: độ dài thật.
 * Sắp theo nhóm (`CLIP_CATS`), trong nhóm theo tên.
 */
export function clipCatalog(
  g: LabModel,
  names: readonly string[] = expectedClipNames(g),
  durOf?: (name: string) => number | undefined,
): ClipEntry[] {
  const key = v4KeyOf(g);
  const tripo = clipsOf(key);
  const nam = clipsOf(v4KeyOf('m'));
  const kt = hasKt(g);
  const roles = rolesOf(g);
  const aliasOf = new Map(Object.entries(KT_ALIASES));
  const out: ClipEntry[] = [];
  for (const name of names) {
    let src: ClipSrc;
    let of: string | undefined;
    let dur: number;
    let loop: boolean;
    const poseId = name.startsWith('pose_') ? name.slice(5) : undefined;
    const pose = poseId ? POSE.get(poseId) : undefined;
    if (kt && aliasOf.has(name)) {
      of = aliasOf.get(name)!;
      src = 'alias';
      const tp = tripo[of];
      const pd = POSE.get(of);
      dur = tp?.duration ?? pd?.duration ?? 0;
      loop = tp?.loop ?? pd?.loop ?? false;
    } else if (poseId && V4_BASIC_POSES[poseId]) {
      // pose đòn thường của v4: dựng từ kt_atk1..3 (bộ kt) hoặc clip Tripo attack* (`templateOf`), độ dài theo clip nguồn
      src = 'pose_basic';
      of = kt ? poseName(KT_BASIC[poseId]!) : V4_BASIC_POSES[poseId];
      dur = (kt ? POSE.get(KT_BASIC[poseId]!)?.duration : tripo[V4_BASIC_POSES[poseId]!]?.duration) ?? pose?.duration ?? 0;
      loop = false;
    } else if (poseId && kt && poseId.startsWith('kt_') && tripo[poseId]) {
      src = 'pose_kt_tripo';
      of = poseId;
      dur = tripo[poseId]!.duration;
      loop = tripo[poseId]!.loop;
    } else if (tripo[name]) {
      src = nam[name] && !name.startsWith('kt_') ? 'tripo' : 'tripo_own';
      dur = tripo[name]!.duration;
      loop = tripo[name]!.loop;
    } else {
      src = poseId?.startsWith('kt_') ? 'pose_kt' : 'pose_ik';
      dur = pose?.duration ?? 0;
      loop = pose?.loop ?? false;
    }
    const r = roles.get(name);
    let uses = r?.uses ?? [];
    // nguồn Tripo của pose kt cùng tên (nữ: kt_enter → pose_kt_enter / enter_arena)
    if (!uses.length && kt && name.startsWith('kt_') && roles.has(poseName(name))) uses = [{ k: 'tripo_src', a: { name: poseName(name) } }];
    // pose kt trên model không có bộ kt: có trong bảng clip (nướng cùng pose khác) nhưng `playClip` chặn
    const blocked = !kt && name.startsWith('pose_kt_');
    if (blocked) uses = [{ k: 'kt_only' }];
    const real = uses.filter((u) => u.k !== 'kt_only' && !u.ref);
    out.push({
      name,
      cat: r?.cat ?? (uses[0]?.k === 'tripo_src' ? (roles.get(poseName(name))?.cat ?? catOfName(name)) : catOfName(name)),
      src,
      ...(of ? { of } : {}),
      dur: durOf?.(name) ?? dur,
      loop,
      uses,
      fallbackOnly: real.length > 0 && real.every((u) => u.fb),
      unused: blocked || real.length === 0,
    });
  }
  const rank = (c: ClipCat): number => CLIP_CATS.indexOf(c);
  return out.sort((a, b) => rank(a.cat) - rank(b.cat) || Number(a.unused) - Number(b.unused) || a.name.localeCompare(b.name));
}

/** Một dòng chữ đã i18n cho chỗ dùng. */
export const useText = (u: ClipUse): string => t(`dienvo.clipcat.use.${u.k}`, u.a ?? {}) + (u.fb ? ` (${t('dienvo.clipcat.fb')})` : '');
/** Nhãn nguồn (có tên gốc khi là tên gọi / clip nữ thay pose). */
export const srcText = (e: Pick<ClipEntry, 'src' | 'of'>): string => t(`dienvo.clipcat.src.${e.src}`, { of: e.of ?? '' });
/** Dòng phụ ngắn cho Thư viện: nguồn · giây · lặp/một lần · cờ. */
export function entrySub(e: ClipEntry): string {
  const parts = [srcText(e), t(e.loop ? 'dienvo.lib.clip_loop' : 'dienvo.lib.clip_once', { s: e.dur.toFixed(1).replace('.', ',') })];
  if (e.unused) parts.push(t('dienvo.clipcat.unused'));
  else if (e.fallbackOnly) parts.push(t('dienvo.clipcat.fb_only'));
  return parts.join(' · ');
}

const LIVE = new Map<string, ClipEntry[]>();
/**
 * Danh mục theo bảng clip THẬT của model đã nạp (`ClipLab.clipsOf`: tên + độ dài clip three); rỗng (chưa nạp) thì dựng lại từ dữ liệu.
 * Nhớ theo danh sách tên (Thanh tra vẽ lại vài lần mỗi giây).
 */
export function liveCatalog(g: LabModel, real: readonly { name: string; dur: number }[]): ClipEntry[] {
  const k = `${g}:${hasKt(g)}:${real.map((c) => c.name).join('|')}`;
  let out = LIVE.get(k);
  if (!out) {
    const dur = new Map(real.map((c) => [c.name, c.dur]));
    out = real.length ? clipCatalog(g, [...dur.keys()], (n) => dur.get(n)) : clipCatalog(g);
    if (LIVE.size > 16) LIVE.clear();
    LIVE.set(k, out);
  }
  return out;
}
