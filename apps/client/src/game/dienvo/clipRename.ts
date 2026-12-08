// Đổi tên clip nhân vật sang cấu trúc `<nhóm>_<tên>` (08/12, docs/handbook/nhan-vat.md mục "Tên clip"): chuyển MỘT LẦN phần Diễn Võ đã nhớ theo tên clip
// (lựa chọn `dtl.dienvo.sel`, ★/gần đây `dtl.dienvo.fav|hist` khóa `lib:clip:<chủ>:<tên>`, ghi chú `dtl.dienvo.note.clip:<chủ>:<tên>`) để ghi chú
// không mất. Clip đã bỏ (`idle`, `kt_idle`) không có tên mới: mục nhớ của chúng để nguyên (Thư viện không còn mục đó nên tự bỏ qua). Đòn cũ
// `attack*` / `ult_kiem` (gỡ 08/12 cùng tên tạm `atk_old_*` / `ult_old`) chuyển sang clip riêng cùng vai `atk_*` / `ult_van_kiem`; mục đã chuyển sang
// `atk_old_*` / `ult_old` trước đó thì để nguyên (tự bỏ qua như clip đã bỏ).

/** Tên cũ → tên mới (clip chung và clip riêng cùng vai gộp một tên). */
export const CLIP_RENAME_0812: Readonly<Record<string, string>> = {
  idle_combat: 'base_guard',
  kt_idle_combat: 'base_guard',
  walk: 'base_walk',
  run: 'base_run',
  kt_atk_1: 'atk_1',
  kt_atk_2: 'atk_2',
  kt_atk_3: 'atk_3',
  attack: 'atk_1',
  attack_2: 'atk_2',
  attack_3: 'atk_3',
  dodge: 'move_dodge',
  kt_kiem_khi_tram: 'skill_kiem_khi_tram',
  kt_thien_kiem_vu: 'skill_thien_kiem_vu',
  kt_phi_kiem_truy_hon: 'skill_phi_kiem_truy_hon',
  kt_hoanh_kiem: 'skill_hoanh_kiem',
  kt_loi_dinh: 'skill_loi_dinh',
  kt_ult_van_kiem: 'ult_van_kiem',
  ult_kiem: 'ult_van_kiem',
  hit_light: 'react_hit',
  kt_hit_l: 'react_hit',
  death: 'react_death',
  kt_death: 'react_death',
  stunned_loop: 'react_stun',
  knockdown: 'react_knockdown',
  get_up: 'react_getup',
  enter_arena: 'cue_enter',
  kt_enter: 'cue_enter',
  victory: 'cue_win',
  kt_win: 'cue_win',
};

/** Khóa đánh dấu đã chuyển (chạy một lần cho mỗi trình duyệt). */
export const CLIP_RENAME_MARK = 'dtl.dienvo.clipNames';
const MARK_VALUE = '0812';
const NOTE_PREFIX = 'dtl.dienvo.note.';
/** Chủ mục clip nhân vật (`clipCatalog.ts#CLIP_OWNER`); clip của quái (`attack`, `run`… của roster quái) giữ tên. */
const HERO_OWNERS: ReadonlySet<string> = new Set(['kiem_tu', 'kiem_tu_nu', 'lam_thon']);

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** `clip:<chủ>:<tên>` (có thể kèm tiền tố) → khóa với tên mới; khóa khác, chủ không phải nhân vật hoặc tên không đổi → null. */
export function renameClipKey(key: string, prefix = ''): string | null {
  if (!key.startsWith(prefix + 'clip:')) return null;
  const rest = key.slice(prefix.length + 5);
  const i = rest.lastIndexOf(':');
  if (i < 0 || !HERO_OWNERS.has(rest.slice(0, i))) return null;
  const to = CLIP_RENAME_0812[rest.slice(i + 1)];
  return to ? `${prefix}clip:${rest.slice(0, i + 1)}${to}` : null;
}

const readList = (s: Store, k: string): string[] | null => {
  const v = JSON.parse(s.getItem(k) ?? 'null') as unknown;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
};

/** Chuyển một lần phần nhớ của Diễn Võ sang tên clip mới; trả số mục đã đổi. Bộ nhớ bị chặn / dữ liệu hỏng thì bỏ qua (chỉ mất phần nhớ). */
export function migrateClipNames(st?: Store | null): number {
  let n = 0;
  try {
    // đọc `localStorage` trong try: trình duyệt chặn bộ nhớ thì ném lỗi ngay khi truy cập
    const store = st === undefined ? (globalThis.localStorage ?? null) : st;
    if (!store) return 0;
    if (store.getItem(CLIP_RENAME_MARK) === MARK_VALUE) return 0;
    // lựa chọn đang nhớ
    const sel = JSON.parse(store.getItem('dtl.dienvo.sel') ?? 'null') as { kind?: unknown; id?: unknown; owner?: unknown } | null;
    if (sel && sel.kind === 'clip' && typeof sel.id === 'string' && HERO_OWNERS.has(String(sel.owner)) && CLIP_RENAME_0812[sel.id]) {
      store.setItem('dtl.dienvo.sel', JSON.stringify({ ...sel, id: CLIP_RENAME_0812[sel.id] }));
      n++;
    }
    // ★ / gần đây: đổi tại chỗ, bỏ trùng (hai tên cũ cùng gộp một tên mới)
    for (const k of ['dtl.dienvo.fav', 'dtl.dienvo.hist']) {
      const l = readList(store, k);
      if (!l) continue;
      const next = l.map((x) => renameClipKey(x, 'lib:') ?? x);
      n += next.filter((x, i) => x !== l[i]).length;
      store.setItem(k, JSON.stringify(next.filter((x, i) => next.indexOf(x) === i)));
    }
    // ghi chú: chép sang khóa mới (khóa mới đã có thì giữ khóa mới), xóa khóa cũ
    const notes: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(NOTE_PREFIX + 'clip:')) notes.push(k);
    }
    for (const k of notes) {
      const to = renameClipKey(k, NOTE_PREFIX);
      if (!to) continue;
      if (store.getItem(to) === null) store.setItem(to, store.getItem(k) ?? '');
      store.removeItem(k);
      n++;
    }
    store.setItem(CLIP_RENAME_MARK, MARK_VALUE);
  } catch {
    /* chặn bộ nhớ / dữ liệu hỏng */
  }
  return n;
}
