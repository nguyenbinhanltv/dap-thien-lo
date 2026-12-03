// Đan đang chọn cho trận Ải Chủ/Tháp kế tiếp (P7-2). Chỉ là ý định gửi kèm tin đánh: server kiểm có trong túi, cùng loại không cộng dồn, trừ 1 viên.
import { useSyncExternalStore } from 'react';
import { PILLS, PILLS_PER_BATTLE, pillDef } from '@dtl/shared';
import { I } from './common';

let picked: string[] = [];
const subs = new Set<() => void>();
const emit = (): void => subs.forEach((f) => f());

export const pillPick = {
  get: (): string[] => picked,
  /** Bật/tắt một viên; mỗi chỉ số một viên, tối đa `PILLS_PER_BATTLE`. */
  toggle(id: string): void {
    if (picked.includes(id)) picked = picked.filter((x) => x !== id);
    else {
      const stat = pillDef(id)?.stat;
      picked = [...picked.filter((x) => pillDef(x)?.stat !== stat), id].slice(-PILLS_PER_BATTLE);
    }
    emit();
  },
  /** Bỏ viên đã hết trong túi; trả danh sách còn dùng được. */
  prune(bag: Record<string, number> | undefined): string[] {
    const keep = picked.filter((id) => (bag?.[id] ?? 0) >= 1);
    if (keep.length !== picked.length) {
      picked = keep;
      emit();
    }
    return keep;
  },
  clear(): void {
    if (picked.length) {
      picked = [];
      emit();
    }
  },
  subscribe(f: () => void): () => void {
    subs.add(f);
    return () => subs.delete(f);
  },
};
export const usePillPick = (): string[] => useSyncExternalStore(pillPick.subscribe, pillPick.get);

/** Đan có trong túi (theo thứ tự `PILLS`). */
export const ownedPills = (bag: Record<string, number> | undefined): { id: string; n: number }[] => PILLS.filter((p) => (bag?.[p.id] ?? 0) > 0).map((p) => ({ id: p.id, n: bag?.[p.id] ?? 0 }));

/** Hiệu lực một viên ("Công +3%"…), dùng chung cho hàng chọn đan và Luyện Đan Phòng. */
export const pillEffect = (id: string): string => {
  const d = pillDef(id);
  return d ? I('alch.effect.' + d.stat, { n: Math.round(d.pct * 100) }) : '';
};
