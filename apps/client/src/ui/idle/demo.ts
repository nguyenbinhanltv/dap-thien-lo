import { newCharState, type GearItem, type IdleCharState, type Quality } from '@dtl/shared';
import { IDLE_DATA } from './model';

/** Save mẫu cho trang xem/ảnh/test. `new` = người mới (đủ Khoáng để rèn món đầu); `mid` = cấp 12 có đồ, Kinh Mạch, đã qua vài Ải. */
export function demoState(now: number, kind: 'new' | 'mid', offlineHours = 0): IdleCharState {
  const s = newCharState('kiem_tu', now);
  const shards = Object.fromEntries(IDLE_DATA.blueprints.filter((b) => b.realm === 0).map((b) => [b.id, b.unlockShards]));
  if (kind === 'new') return { ...s, linhThach: 600, ores: { kt_thanh_mach: 600 }, shards, lastSettleTs: now - offlineHours * 3600 * 1000 };
  const items: Record<string, GearItem> = { ...s.items };
  (['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade'] as const).forEach((slot, i) => {
    items[slot] = { slot, q: ((i % 3) + 1) as Quality, ilvl: 10 + (i % 3), bp: 1 + (i % 2) };
  });
  const rich = Object.fromEntries(IDLE_DATA.blueprints.filter((b) => b.realm === 0).map((b) => [b.id, b.unlockShards + b.levelShards[0]! + 2]));
  return {
    ...s,
    level: 12,
    tuVi: 2400,
    linhThach: 4200,
    ores: { kt_thanh_mach: 1800, dao_bai: 12 },
    shards: rich,
    items,
    km: { cong: 6, thu: 4, menh: 3 },
    best: { ai_nk_1: 10, ai_nk_2: 10, ai_nk_3: 10 },
    bossDone: ['ac_nk_1', 'ac_nk_2'],
    farm: { stage: 'ai_nk_3', tier: 4, batch: 0 },
    lastSettleTs: now - offlineHours * 3600 * 1000,
  };
}
