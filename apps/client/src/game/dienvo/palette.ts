// Palette lệnh Ctrl/⌘+K của phòng tập (DV-9): tìm nhanh chiêu, quái, clip, đấu trường, camera, thời gian. Phần này thuần hàm (test được); giao diện ở ui/dienvo/Palette.tsx.

export interface PalEntry {
  key: string;
  /** Nhóm hiển thị (đã i18n). */
  group: string;
  /** Nhãn đã i18n. */
  label: string;
  /** Chuỗi tìm thêm (id, mã) — không hiển thị. */
  hay?: string;
  run(): void;
}

/** Chuẩn hóa để tìm không dấu, không phân biệt hoa thường (đ → d). */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

/** Lọc + xếp: khớp đầu từ trước, rồi khớp giữa; mỗi từ trong truy vấn phải xuất hiện. Tối đa `limit` dòng. */
export function search(entries: readonly PalEntry[], q: string, limit = 40): PalEntry[] {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return entries.slice(0, limit);
  const scored: { e: PalEntry; s: number }[] = [];
  for (const e of entries) {
    const label = norm(e.label);
    const hay = `${label} ${norm(e.hay ?? '')} ${norm(e.group)}`;
    if (!terms.every((t) => hay.includes(t))) continue;
    let s = 0;
    for (const t of terms) s += label.startsWith(t) ? 0 : label.split(/[\s_·-]+/).some((w) => w.startsWith(t)) ? 1 : label.includes(t) ? 2 : 3;
    scored.push({ e, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.e.label.localeCompare(b.e.label)).slice(0, limit).map((x) => x.e);
}

/** Yêu thích và lịch sử (localStorage, chỉ phòng tập dev). */
const FAV_KEY = 'dtl.dienvo.fav';
const HIST_KEY = 'dtl.dienvo.hist';
const load = (k: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
export const favLoad = (): string[] => load(FAV_KEY);
export const histLoad = (): string[] => load(HIST_KEY);
export function favToggle(key: string): string[] {
  const l = favLoad();
  const next = l.includes(key) ? l.filter((k) => k !== key) : [key, ...l].slice(0, 50);
  localStorage.setItem(FAV_KEY, JSON.stringify(next));
  return next;
}
export function histPush(key: string): void {
  localStorage.setItem(HIST_KEY, JSON.stringify([key, ...histLoad().filter((k) => k !== key)].slice(0, 12)));
}

/** Yêu thích lên đầu, rồi lịch sử gần đây, rồi phần còn lại (khi chưa gõ gì). */
export function order(entries: readonly PalEntry[], fav: readonly string[], hist: readonly string[]): PalEntry[] {
  const rank = (e: PalEntry): number => (fav.includes(e.key) ? 0 : hist.includes(e.key) ? 1 : 2);
  return [...entries].sort((a, b) => rank(a) - rank(b) || (hist.indexOf(a.key) < 0 ? 99 : hist.indexOf(a.key)) - (hist.indexOf(b.key) < 0 ? 99 : hist.indexOf(b.key)));
}
