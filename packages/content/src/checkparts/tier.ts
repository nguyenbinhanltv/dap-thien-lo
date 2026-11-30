// Tách từ check.ts (tối ưu Đợt E): tier.

import { isEquipSlot, MAX_TIER, TIER_OPEN, TIER_MUL, PROMOTE_MAT, TIER_MIN_ILVL } from '@dtl/shared';
import {
  itemTier,
  promoteTarget,
  SETS,
  GLOSSARY,
  ITEM,
  ITEMS,
  LEVELS,
  MONSTER,
  NPCS,
  REALMS,
  t,
} from '../index';
import { LOOT, LOOT_MATS } from '../loot';
import { terrainOf } from '@dtl/shared';

import { at } from '@dtl/shared';
import { err } from './base';
import { needItem, needStr } from './palette';
// ---- bậc trang bị và Thăng Bậc (E2-F) ----
{
  if (!(TIER_MUL.length === MAX_TIER + 1 && TIER_MUL.every((m, i) => i < 2 || m > at(TIER_MUL, i - 1)))) err('TIER_MUL phải tăng theo bậc');
  for (let to = 2; to <= TIER_OPEN; to++) {
    const mat = PROMOTE_MAT[to];
    if (!mat || !ITEM.has(mat)) err(`bậc ${to}: thiếu nguyên liệu Thăng Bậc ${mat}`);
    else if (t(`item.${mat}.name`) !== (GLOSSARY.materials as Record<string, string>)[mat]) err(`${mat}: tên lệch glossary.materials`);
  }
  for (const it of ITEMS) {
    if (!isEquipSlot(it.kind) || it.kind === 'artifact') continue;
    const tier = itemTier(it.id);
    if (it.tier !== undefined && !(Number.isInteger(it.tier) && it.tier >= 1 && it.tier <= MAX_TIER))
      err(`${it.id}: tier ${it.tier} ngoài [1; ${MAX_TIER}]`);
    if (tier >= 2 && (it.reqLevel ?? 1) < (TIER_MIN_ILVL[tier] ?? 1) - 1) err(`${it.id}: reqLevel ${it.reqLevel} quá thấp cho bậc ${tier}`);
    if (tier > TIER_OPEN) err(`${it.id}: bậc ${tier} chưa mở (TIER_OPEN = ${TIER_OPEN})`);
    if (it.promoteTo) {
      const to = ITEM.get(it.promoteTo);
      if (!to) err(`${it.id}: promoteTo không tồn tại ${it.promoteTo}`);
      else if (to.kind !== it.kind || itemTier(to.id) !== tier + 1) err(`${it.id}: promoteTo ${to.id} phải cùng ô và bậc ${tier + 1}`);
    }
    // Mọi món bậc thấp hơn bậc cao nhất đang mở đều phải thăng được.
    // Trang sức đầu (ô 9) chỉ có ở bậc 2 và 4 (bậc 3 chưa có): chưa thăng bậc được.
    if (tier < TIER_OPEN && it.kind !== 'head' && !promoteTarget(it.id)) err(`${it.id}: không có đích Thăng Bậc`);
    if (it.set)
      for (const o of SETS.find((x) => x.id === it.set)?.pieces ?? [])
        if (itemTier(o) !== tier) err(`bộ ${it.set}: ${o} khác bậc với ${it.id}`);
  }
  for (const r of LOOT_MATS) {
    for (const d of r.drops) {
      needItem(d.item, 'loot.$mats');
      if (!(d.chance > 0 && d.chance <= 1 && d.min >= 1 && d.max >= d.min)) err(`loot.$mats ${d.item}: chance/min/max sai`);
    }
    for (const m of r.mons) if (MONSTER.has(m) && !LOOT.has(m)) err(`loot.$mats: quái ${m} chưa có bảng rơi`);
  }
}
for (const n of NPCS) {
  needStr(`npc.${n.id}.name`);
  // NPC không đặt level = bản đồ thế giới cũ (đã gỡ): chỉ kiểm tọa độ khi có level.
  const nl = n.level ? LEVELS[n.level] : undefined;
  if (n.level && !nl) err(`npc ${n.id}: level không tồn tại ${n.level}`);
  else if (nl && !Number.isFinite(terrainOf(nl).groundAt(n.x, n.z))) err(`npc ${n.id}: tọa độ (${n.x}, ${n.z}) ngoài bản đồ ${nl.id}`);
  needStr(`npc.${n.id}.title`);
  needStr(`npc.${n.id}.greet`);
  for (const s of n.sells ?? []) {
    needItem(s, `npc ${n.id}`);
    if ((ITEM.get(s)?.price ?? 0) <= 0) err(`npc ${n.id}: bán vật phẩm không có giá ${s}`);
  }
}
for (const r of REALMS) needStr(r.key);
