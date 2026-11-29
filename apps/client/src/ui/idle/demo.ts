import { IDLE_BLUEPRINTS } from '@dtl/content/idle';
import { type IdleSave, type OwnedItem, newSave } from './model';

/** Save mẫu cho trang xem/ảnh/test: `new` = người mới; `mid` = cấp 12, đủ đồ và tài nguyên; `offlineHours` lùi mốc thu hoạch. */
export function demoSave(now: number, kind: 'new' | 'mid', claim = false): IdleSave {
  const s = newSave(now);
  if (kind === 'new') return s;
  const blueprints = { ...s.blueprints };
  for (const b of IDLE_BLUEPRINTS) if (b.realm === 0) blueprints[b.id] = { shards: b.unlockShards + 3 + (b.levelShards[0] ?? 0) };
  const gear: IdleSave['gear'] = {};
  const slots = ['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade'] as const;
  slots.forEach((slot, i) => {
    const it: OwnedItem = { uid: 'd' + i, slot, q: ((i % 3) + 1) as OwnedItem['q'], ilvl: 10 + (i % 3), bp: 1 + (i % 2), plus: i % 4, from: `dp_${slot}_r0` };
    gear[slot] = it;
  });
  const bag: OwnedItem[] = [
    { uid: 'b0', slot: 'weapon', q: 3, ilvl: 12, bp: 2, plus: 0, from: 'dp_weapon_r0' },
    { uid: 'b1', slot: 'ring', q: 2, ilvl: 12, bp: 1, plus: 0, from: 'dp_ring_r0' },
    { uid: 'b2', slot: 'robe', q: 1, ilvl: 11, bp: 1, plus: 0, from: 'dp_robe_r0' },
  ];
  return {
    ...s,
    level: 12,
    tuVi: 2400,
    linhThach: 4200,
    ores: { kt_thanh_mach: 1800 },
    meridian: { cong: 6, thu: 4, menh: 3 },
    gear,
    bag,
    blueprints,
    clears: { ai_nk_1: 10, ai_nk_2: 10, ai_nk_3: 4 },
    bossesDone: ['ac_nk_1', 'ac_nk_2'],
    farm: { stage: 'ai_nk_3', tier: 3 },
    lastSettleTs: claim ? now - 6 * 3600 * 1000 : now,
  };
}
