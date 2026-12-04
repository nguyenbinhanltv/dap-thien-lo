import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { IDLE_GEAR_SLOTS, type GearItem } from '@dtl/shared';
import { ItemCard } from './BuildScreen';
import { I, slotName } from './common';
import './gear.css';

/** Chữ ký hiển thị của một món (đổi = món khác vừa được mặc); ô trống = ''. */
const sigOf = (it?: GearItem): string => (it ? `${it.q}|${it.ilvl}|${it.bp ?? 1}|${it.plus ?? 0}` : '');

/** Món đã thấy lần trước ở tab Trang bị (trong phiên trang): quay lại sau khi luyện ở Luyện Bảo thì ô có món mới đóng ấn. */
const seen = new Map<string, string>();
let seenOnce = false;
/** Chỉ cho test: quên các món đã thấy. */
export function resetGearSeen(): void {
  seen.clear();
  seenOnce = false;
}
/** Ấn "Đã trang bị" đóng xuống rồi tan: thời lượng khớp `gear.css` (`kc-stamp` 1500 ms) + lề nhỏ. */
export const GEAR_STAMP_MS = 1600;

/**
 * Ô vừa có món mới so với lần trước thấy tab này (hoặc ngay khi đang mở tab): CHỈ HÌNH, không đổi gì ở dữ liệu.
 * Lần đầu mở tab trong phiên chỉ ghi nhận, không đóng ấn (như ấn "Đã mua" của Bảo Các: mở trang đã mua sẵn thì không đóng).
 */
export function freshSlots(items: Readonly<Record<string, GearItem | undefined>>): Set<string> {
  const out = new Set<string>();
  for (const k of IDLE_GEAR_SLOTS) {
    const s = sigOf(items[k]);
    if (seenOnce && s && seen.get(k) !== s) out.add(k);
    seen.set(k, s);
  }
  seenOnce = true;
  return out;
}

/**
 * Lưới 8 ô "khí cụ" của tab Trang bị (Tu Luyện, vòng #C29). Mỗi ô một tờ giấy: món đang mặc (`ItemCard`) hoặc ô trống = ấn mực khô
 * khắc tên ô + "Còn trống". `data-state` worn / empty; `data-stamp` khi vừa có món mới (ấn đóng xuống, mực loang, giấy nhún).
 * Không có thao tác: mặc món vẫn do Luyện Bảo (món tốt hơn tự mặc).
 */
export function GearCards({ items, level }: { items: Readonly<Record<string, GearItem | undefined>>; level: number }) {
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const now = freshSlots(items);
    if (!now.size) return;
    setFresh(now);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFresh(new Set()), GEAR_STAMP_MS);
  }, [items]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const worn = I('forge.worn');
  return (
    <div className="cu-gear-grid">
      {IDLE_GEAR_SLOTS.map((k, i) => {
        const it = items[k];
        const stamp = !!it && fresh.has(k);
        return (
          <article key={k} className="cu-kc" data-state={it ? 'worn' : 'empty'} data-q={it?.q} data-stamp={stamp ? '' : undefined} data-testid={'idle-slot-' + k} style={{ '--kc-i': i } as CSSProperties}>
            {it ? (
              <ItemCard slot={k} it={it} level={level} />
            ) : (
              <span className="idle-item cu-kc-empty">
                <span className="idle-item-seat">
                  <span className="gear-icon" style={{ width: 48, height: 48 }} aria-hidden="true">
                    <span className="gear-icon__seal">{slotName(k)}</span>
                  </span>
                </span>
                <span className="idle-item-txt">
                  <small className="idle-item-slot">{slotName(k)}</small>
                  <b className="idle-item-name">{I('build.empty')}</b>
                </span>
              </span>
            )}
            {stamp && (
              <span className="cu-kc-stamp" aria-hidden="true">
                {worn}
              </span>
            )}
          </article>
        );
      })}
    </div>
  );
}
