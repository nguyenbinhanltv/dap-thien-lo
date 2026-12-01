// Tách từ check.ts (tối ưu Đợt E): tier.

import { isEquipSlot, MAX_TIER, TIER_OPEN, TIER_MUL } from '@dtl/shared';
import { itemTier, SETS, ITEM, ITEMS, REALMS } from '../index';

import { at } from '@dtl/shared';
import { err } from './base';
import { needStr } from './palette';
// ---- bậc trang bị (E2-F). Thăng Bậc (nguyên liệu, đích) đã bỏ cùng hệ nâng cấp MMORPG. ----
{
  if (!(TIER_MUL.length === MAX_TIER + 1 && TIER_MUL.every((m, i) => i < 2 || m > at(TIER_MUL, i - 1)))) err('TIER_MUL phải tăng theo bậc');
  for (const it of ITEMS) {
    if (!isEquipSlot(it.kind) || it.kind === 'artifact') continue;
    const tier = itemTier(it.id);
    if (it.tier !== undefined && !(Number.isInteger(it.tier) && it.tier >= 1 && it.tier <= MAX_TIER))
      err(`${it.id}: tier ${it.tier} ngoài [1; ${MAX_TIER}]`);
    if (tier > TIER_OPEN) err(`${it.id}: bậc ${tier} chưa mở (TIER_OPEN = ${TIER_OPEN})`);
    if (it.promoteTo && !ITEM.has(it.promoteTo)) err(`${it.id}: promoteTo không tồn tại ${it.promoteTo}`);
    if (it.set)
      for (const o of SETS.find((x) => x.id === it.set)?.pieces ?? [])
        if (itemTier(o) !== tier) err(`bộ ${it.set}: ${o} khác bậc với ${it.id}`);
  }
}
for (const r of REALMS) needStr(r.key);
