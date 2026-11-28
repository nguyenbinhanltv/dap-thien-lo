import { t } from '@dtl/content';
import { GM_CMDS, gmKey, type GmCmd, type GmValues } from './gmCommands';

/**
 * Chỉ mục tìm lệnh của palette (Ctrl/⌘+K): MỘT nguồn với cửa sổ Lệnh GM (`GM_CMDS`) cộng vài lệnh đo cố định của nhóm Cân bằng.
 * Tìm theo tên Việt, từ không dấu và mã lệnh; không phân biệt hoa thường. Thuần hàm để kiểm bằng test.
 */
export interface PalEntry {
  /** Khóa duy nhất (hàng lệnh `gmKey`, hoặc `q:<lệnh>` cho lệnh cố định). */
  key: string;
  /** Hàng lệnh có tham số; null với lệnh cố định. */
  cmd: GmCmd | null;
  /** Lệnh cố định chạy ngay (sau `/gm `). */
  quick?: string;
  label: string;
  /** Tên lệnh server (`spawn`, `level`…). */
  name: string;
  groupLabel: string;
  help: string;
  /** Chuỗi đã bỏ dấu để so khớp. */
  hayLabel: string;
  hayName: string;
  hayAll: string;
  hayHelp: string;
}

/** Hạ chữ thường, bỏ dấu tiếng Việt (đ → d). */
export const fold = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

const QUICK: readonly { cmd: string; label: string }[] = [
  { cmd: 'dps start', label: 'ui.gm.lab.bal.dps_start' },
  { cmd: 'dps', label: 'ui.gm.lab.bal.dps_show' },
  { cmd: 'dps stop', label: 'ui.gm.lab.bal.dps_stop' },
  { cmd: 'dummy off', label: 'ui.gm.lab.bal.dummy_off' },
  { cmd: 'phase off', label: 'ui.gm.lab.bal.phase_off' },
  { cmd: 'cast off', label: 'ui.gm.lab.bal.cast_off' },
];

let built: PalEntry[] | null = null;

/** Dựng chỉ mục một lần (chuỗi i18n đã nạp ở thời điểm gọi đầu). */
export function palEntries(): PalEntry[] {
  if (built) return built;
  const mk = (e: Omit<PalEntry, 'hayLabel' | 'hayName' | 'hayAll' | 'hayHelp'>): PalEntry => ({
    ...e,
    hayLabel: fold(e.label),
    hayName: fold(e.name),
    hayAll: fold(`${e.label} ${e.name} ${e.key} ${e.groupLabel}`),
    hayHelp: fold(e.help),
  });
  const help = (name: string): string => {
    const h = t('gm.cmd.' + name);
    return h.startsWith('gm.cmd.') || h.startsWith('[') ? '' : h;
  };
  built = [
    ...GM_CMDS.map((c) => mk({ key: gmKey(c), cmd: c, label: t('ui.gm.cmd.' + gmKey(c)), name: c.name, groupLabel: t('ui.gm.lab.gm.group.' + c.group), help: help(c.name) })),
    ...QUICK.map((q) => mk({ key: 'q:' + q.cmd, cmd: null, quick: q.cmd, label: t(q.label), name: q.cmd.split(' ')[0]!, groupLabel: t('ui.debug.sec.combat'), help: '' })),
  ];
  return built;
}

/** Điểm khớp của một mục với các từ khóa đã bỏ dấu; 0 = không khớp. */
function score(e: PalEntry, tokens: string[]): number {
  let total = 0;
  for (const tk of tokens) {
    let s = 0;
    if (e.hayLabel.startsWith(tk)) s = 6;
    else if (e.hayLabel.split(/\s+/).some((w) => w.startsWith(tk))) s = 4;
    else if (e.hayLabel.includes(tk)) s = 3;
    if (e.hayName === tk) s = Math.max(s, 5);
    else if (e.hayName.includes(tk)) s = Math.max(s, 3);
    if (!s && e.hayAll.includes(tk)) s = 1;
    if (!s && e.hayHelp.includes(tk)) s = 0.5;
    if (!s) return 0;
    total += s;
  }
  return total;
}

export interface PalHist {
  key: string;
  v: GmValues;
}

/**
 * Kết quả cho ô tìm. Rỗng: yêu thích rồi gần đây (không trùng). Có chữ: mọi từ phải khớp, xếp theo điểm, +cộng nhẹ cho yêu thích/gần đây.
 */
export function palSearch(q: string, entries: readonly PalEntry[], fav: ReadonlySet<string>, hist: readonly PalHist[], limit = 40): PalEntry[] {
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const tokens = fold(q).split(/\s+/).filter(Boolean);
  if (!tokens.length) {
    const out: PalEntry[] = [];
    const seen = new Set<string>();
    for (const k of [...fav, ...hist.map((h) => h.key)]) {
      const e = byKey.get(k);
      if (e && !seen.has(k)) {
        seen.add(k);
        out.push(e);
      }
    }
    return out.slice(0, limit);
  }
  const recent = new Set(hist.map((h) => h.key));
  return entries
    .map((e) => ({ e, s: score(e, tokens) }))
    .filter((x) => x.s > 0)
    .map((x) => ({ e: x.e, s: x.s + (fav.has(x.e.key) ? 0.5 : 0) + (recent.has(x.e.key) ? 0.3 : 0) }))
    .sort((a, b) => b.s - a.s || a.e.label.localeCompare(b.e.label, 'vi'))
    .slice(0, limit)
    .map((x) => x.e);
}

const FAV_KEY = 'dtl.labFav';
const HIST_KEY = 'dtl.labHist';
const HIST_MAX = 12;

function load<T>(k: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(k: string, v: unknown): void {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* không lưu được: chỉ áp cho phiên này */
  }
}

export const palFavLoad = (): Set<string> => new Set(load<string[]>(FAV_KEY, []).filter((x) => typeof x === 'string'));
export const palFavSave = (s: ReadonlySet<string>): void => save(FAV_KEY, [...s]);
export const palHistLoad = (): PalHist[] => load<PalHist[]>(HIST_KEY, []).filter((h) => h && typeof h.key === 'string' && h.v && typeof h.v === 'object');
/** Thêm một lần chạy vào đầu lịch sử (cùng lệnh thì thay bản cũ), giữ tối đa 12. */
export function palHistPush(h: PalHist): PalHist[] {
  const next = [h, ...palHistLoad().filter((x) => x.key !== h.key)].slice(0, HIST_MAX);
  save(HIST_KEY, next);
  return next;
}
