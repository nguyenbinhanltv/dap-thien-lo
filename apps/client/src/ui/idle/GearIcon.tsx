import { ContentIcon } from '../ContentIcon';
import { TmIcon, type TmIconName } from '../u2/tm';

/** Icon mực dự phòng theo ô (khi tấm `icons-idle` chưa tải xong); ô chưa có nét riêng dùng `ore`. */
const SLOT_ICON: Record<string, TmIconName> = { weapon: 'sword', robe: 'user', jade: 'seal', belt: 'bag' };
export const slotTmIcon = (slot: string): TmIconName => SLOT_ICON[slot] ?? 'ore';

/**
 * Icon Thủy Mặc của một Đồ Phổ / món trang bị (`dp_<ô>_r<cảnh giới>`, tấm atlas `idle` trong suốt, nạp lười qua `ContentIcon`).
 * Tranh không viền: khung phẩm chất (`q`) vẽ bằng CSS (`idle.css` `.gear-icon[data-q]`). Trang trí thuần, nhãn do control cha.
 * `seal` (thẻ khí cụ, vòng #C29): tranh chưa tải thì là ấn mực vuông khắc chữ `seal` (tên ô) thay nét icon mực.
 */
export function GearIcon({ id, slot, size, q, seal }: { id: string; slot: string; size: number; q?: number; seal?: string }) {
  return (
    <span className="gear-icon" data-q={q} style={{ width: size, height: size }} aria-hidden="true">
      <ContentIcon
        def={{ icon: id }}
        className="gear-icon__img"
        fallback={seal ? <span className="gear-icon__seal">{seal}</span> : <TmIcon name={slotTmIcon(slot)} size={Math.round(size * 0.6)} />}
      />
    </span>
  );
}
