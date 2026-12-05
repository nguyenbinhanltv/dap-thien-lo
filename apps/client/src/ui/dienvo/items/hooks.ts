import { useSyncExternalStore } from 'react';
import { itemBench, type ItemBench, type ItemView } from '../../../game/dienvo/items';
import { labBench, type LabBench, type LabView } from '../../../game/dienvo/itemLab';

/** Trạng thái xem chung của thẻ món đồ (lưới + Thanh tra). */
export function useItemView(b: ItemBench = itemBench()): ItemView {
  return useSyncExternalStore(b.on, b.get, b.get);
}

/** Trạng thái xem của Mặc thử / So DPS / Luyện Bảo / ô xem trước (DV2-5b, một bản cho cả trang). */
export function useLab(): { b: LabBench; v: LabView } {
  const b = labBench();
  return { b, v: useSyncExternalStore(b.on, b.get, b.get) };
}
