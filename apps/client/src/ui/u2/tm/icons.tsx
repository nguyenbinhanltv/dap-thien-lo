import { type ReactElement, useCallback, useSyncExternalStore } from 'react';
import { iconMissing, subscribeIconMiss } from './kit';

/**
 * Biểu tượng mực đơn sắc cho kit `tm` (nét `currentColor`, không màu cứng). Hình học tối giản, thay bằng tranh cọ sau
 * (U10) mà không đổi API. `TmIconName` là khóa duy nhất các màn dùng.
 */
export type TmIconName = 'gear' | 'plus' | 'lock' | 'tu' | 'thu' | 'luyen' | 'thi' | 'bao' | 'ore' | 'scroll' | 'sword' | 'bag' | 'seal' | 'user' | 'close' | 'left' | 'right' | 'up' | 'down' | 'stone' | 'dao' | 'ticket' | 'bp' | 'boss' | 'elixir' | StatIconName;
/** Icon chỉ số (bảng Thuộc Tính của Tu Luyện): tranh `stat_*` của kit; nét SVG dự phòng mượn hình gần nghĩa. */
export type StatIconName = 'stat_hp' | 'stat_mp' | 'stat_atk' | 'stat_def' | 'stat_crit' | 'stat_critmul' | 'stat_cdr' | 'stat_lifesteal' | 'stat_dps' | 'stat_ehp';

const B: Record<Exclude<TmIconName, StatIconName>, ReactElement> = {
  gear: <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0-6 1.4 2.2 2.5-.6.6 2.5 2.4 1.2-1.1 2.3 1.1 2.3-2.4 1.2-.6 2.5-2.5-.6L12 21.5l-1.4-2.2-2.5.6-.6-2.5-2.4-1.2 1.1-2.3-1.1-2.3 2.4-1.2.6-2.5 2.5.6z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  lock: <path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" />,
  tu: <path d="M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 19c1-4 3-6 7-6s6 2 7 6M7 15c3 1 7 1 10 0" />,
  thu: <path d="M6 21V4M6 5h12l-3 4 3 4H6" />,
  luyen: <path d="M4 17h16M7 17v-4h10v4M9 13V9h6v4M17 9l3-2M5 20h14" />,
  thi: <path d="M3 19 9 8l3 5 3-4 6 10zM8 11l2 2" />,
  bao: <path d="M4 10l8-5 8 5M6 10v8M18 10v8M4 18h16M10 18v-4h4v4" />,
  ore: <path d="M12 3l6 5-2 10H8L6 8z M12 3v15" />,
  scroll: <path d="M7 5h11v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7M7 5a2 2 0 0 0-2 2M9 9h6M9 13h6" />,
  sword: <path d="M5 19l3-3M7 17l-2 2M9 15l9-9V4h-2l-9 9M14 8l2 2" />,
  bag: <path d="M8 8c0-3 2-5 4-5s4 2 4 5M6 8h12l1 12H5z" />,
  seal: <path d="M5 5h14v14H5zM9 9h6M9 13h6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  left: <path d="M15 5 8 12l7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  up: <path d="m5 15 7-7 7 7" />,
  down: <path d="m5 9 7 7 7-7" />,
  stone: <path d="M12 3l6 5-2 10H8L6 8z M12 3v15" />,
  dao: <path d="M7 4h10v16H7zM10 8h4M10 12h4" />,
  ticket: <path d="M5 7h14v10H5zM9 7v10" />,
  bp: <path d="M7 5h11v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7M9 9h6M9 13h6" />,
  boss: <path d="M5 18c0-6 3-11 7-11s7 5 7 11M9 13h1M14 13h1M5 7l3 3M19 7l-3 3" />,
  elixir: <path d="M10 3h4v4l3 5a6 6 0 1 1-10 0l3-5z" />,
  user: <path d="M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 21c1-5 4-7 7-7s6 2 7 7" />,
};
const P: Record<TmIconName, ReactElement> = {
  ...B,
  stat_hp: B.user,
  stat_mp: B.elixir,
  stat_atk: B.sword,
  stat_def: B.seal,
  stat_crit: B.thi,
  stat_critmul: B.up,
  stat_cdr: B.scroll,
  stat_lifesteal: B.elixir,
  stat_dps: B.sword,
  stat_ehp: B.seal,
};

/** Tên có ảnh sprite (tranh Codex) khi kit ảnh bật (`html.tm-kit`); nếu chưa bật thì dùng nét SVG ở trên. */
export const SPRITE_ICONS: readonly TmIconName[] = [
  'tu', 'thu', 'luyen', 'thi', 'bao', 'gear', 'scroll', 'lock', 'ore', 'stone', 'dao', 'ticket', 'bp', 'sword', 'elixir', 'boss',
  'user', 'bag', 'seal', 'plus', 'close',
  'stat_hp', 'stat_mp', 'stat_atk', 'stat_def', 'stat_crit', 'stat_critmul', 'stat_cdr', 'stat_lifesteal', 'stat_dps', 'stat_ehp',
];

const noop = () => () => {};

export function TmIcon({ name, size = 18 }: { name: TmIconName; size?: number }) {
  const sprite = SPRITE_ICONS.includes(name);
  // tranh icon không tải được (CDN lỗi) → về nét SVG, không để đĩa mực trống (vòng #C16, `kit.ts`)
  const subscribe = useCallback((fn: () => void) => subscribeIconMiss(name, fn), [name]);
  const miss = useSyncExternalStore(sprite ? subscribe : noop, () => sprite && iconMissing(name), () => false);
  const svg = (
    <svg className="tm-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {P[name]}
    </svg>
  );
  if (!sprite || miss) return svg;
  return (
    <span className="tm-iw" style={{ width: size, height: size }} aria-hidden="true">
      {svg}
      <span className="tm-spr" data-i={name} style={{ width: size, height: size }} />
    </span>
  );
}
