// Kiểm dữ liệu idle (Đồ Phổ, Khoáng Thạch, Ải, Ải Chủ, Pháp Lệnh). Hàm thuần: trả danh sách lỗi (rỗng = sạch).
// Gọi từ `pnpm content:check` (packages/content/src/checkparts/idle.ts) và test.
import { EQUIP_SLOTS } from '../types';
import {
  FORGE_SLOTS_MAX,
  IDLE_QUALITY_COUNT,
  IDLE_REALM_COUNT,
  TACTIC_COND_KINDS,
  TACTIC_SLOTS,
  type IdleBlueprintDef,
  type IdleBossDef,
  type IdleOreDef,
  type IdleRewardDef,
  type IdleTacticCond,
  type IdleStageDef,
  type IdleTacticPreset,
} from './types';

export interface IdleData {
  ores: IdleOreDef[];
  blueprints: IdleBlueprintDef[];
  stages: IdleStageDef[];
  bosses: IdleBossDef[];
  tactics: IdleTacticPreset[];
}

/** Dữ liệu ngoài idle mà validator cần đối chiếu. */
export interface IdleCtx {
  monsterIds: ReadonlySet<string>;
  skillIds: ReadonlySet<string>;
  pathIds: ReadonlySet<string>;
  /** Tên hiển thị trong glossary.idle (khóa theo nhóm); thiếu tên → lỗi. */
  names: { ores: ReadonlySet<string>; blueprints: ReadonlySet<string>; stages: ReadonlySet<string>; bosses: ReadonlySet<string> };
}

const isRealm = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < IDLE_REALM_COUNT;
const pos = (n: unknown): boolean => typeof n === 'number' && Number.isFinite(n) && n > 0;
const dupes = (ids: string[]): string[] => ids.filter((x, i) => ids.indexOf(x) !== i);

function rewardErrors(who: string, r: IdleRewardDef, oreIds: ReadonlySet<string>, bpIds: ReadonlySet<string>): string[] {
  const e: string[] = [];
  for (const k of ['tuVi', 'linhThach', 'linhTran'] as const) {
    const v = r[k];
    if (v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v >= 0)) e.push(`${who}: ${k} phải là số >= 0`);
  }
  if (r.drop && !(r.drop.chance >= 0 && r.drop.chance <= 1 && r.drop.weights.length === IDLE_QUALITY_COUNT && r.drop.weights.every((x) => x >= 0) && r.drop.weights.some((x) => x > 0)))
    e.push(`${who}: drop cần chance trong [0,1] và ${IDLE_QUALITY_COUNT} trọng số >= 0 (tổng > 0)`);
  for (const [id, rg] of Object.entries(r.ores ?? {})) {
    if (!oreIds.has(id)) e.push(`${who}: khoáng thạch ${id} không tồn tại`);
    if (!(rg[0] >= 0 && rg[1] >= rg[0])) e.push(`${who}: khoảng khoáng ${id} phải 0 <= min <= max`);
  }
  for (const [id, p] of Object.entries(r.shards ?? {})) {
    if (!bpIds.has(id)) e.push(`${who}: Đồ Phổ ${id} không tồn tại`);
    if (!(p >= 0 && p <= 1)) e.push(`${who}: xác suất mảnh ${id} phải trong [0,1]`);
  }
  return e;
}

export function idleDataErrors(d: IdleData, ctx: IdleCtx): string[] {
  const e: string[] = [];
  const need = (ids: string[], set: ReadonlySet<string>, label: string) => {
    for (const id of ids) if (!set.has(id)) e.push(`${label} ${id}: thiếu tên trong glossary.idle`);
  };
  for (const [label, arr] of [
    ['khoáng thạch', d.ores],
    ['Đồ Phổ', d.blueprints],
    ['Ải', d.stages],
    ['Ải Chủ', d.bosses],
    ['Pháp Lệnh', d.tactics],
  ] as const) {
    for (const id of dupes(arr.map((x) => x.id))) e.push(`${label} ${id}: id trùng`);
  }
  need(d.ores.map((x) => x.id), ctx.names.ores, 'khoáng thạch');
  need(d.blueprints.map((x) => x.id), ctx.names.blueprints, 'Đồ Phổ');
  need(d.stages.map((x) => x.id), ctx.names.stages, 'Ải');
  need(d.bosses.map((x) => x.id), ctx.names.bosses, 'Ải Chủ');

  const oreById = new Map(d.ores.map((o) => [o.id, o]));
  const oreIds = new Set(oreById.keys());
  const bpIds = new Set(d.blueprints.map((b) => b.id));
  const stageById = new Map(d.stages.map((s) => [s.id, s]));
  const bossById = new Map(d.bosses.map((b) => [b.id, b]));

  for (const o of d.ores) {
    if (!isRealm(o.realm)) e.push(`khoáng thạch ${o.id}: realm ngoài 0..${IDLE_REALM_COUNT - 1}`);
    else if (o.tier !== o.realm + 1) e.push(`khoáng thạch ${o.id}: tier phải bằng realm + 1`);
    if (!pos(o.value)) e.push(`khoáng thạch ${o.id}: value phải > 0`);
  }

  for (const b of d.blueprints) {
    const w = `Đồ Phổ ${b.id}`;
    if (!(EQUIP_SLOTS as string[]).includes(b.slot)) e.push(`${w}: ô ${b.slot} không hợp lệ`);
    if (!isRealm(b.realm)) e.push(`${w}: realm ngoài 0..${IDLE_REALM_COUNT - 1}`);
    if (!(Number.isInteger(b.unlockShards) && b.unlockShards >= 1)) e.push(`${w}: unlockShards phải nguyên >= 1`);
    if (!(Number.isInteger(b.maxLevel) && b.maxLevel >= 1)) e.push(`${w}: maxLevel phải nguyên >= 1`);
    else if (b.levelShards.length !== b.maxLevel - 1) e.push(`${w}: levelShards phải có maxLevel - 1 = ${b.maxLevel - 1} phần tử`);
    if (b.levelShards.some((n) => !(Number.isInteger(n) && n >= 1))) e.push(`${w}: levelShards phải nguyên >= 1`);
    if (!pos(b.baseMul) || !(b.levelMul >= 0)) e.push(`${w}: baseMul > 0 và levelMul >= 0`);
    if (b.qualityWeights.length !== IDLE_QUALITY_COUNT || b.qualityWeights.some((x) => !(x >= 0)) || !(b.qualityWeights.reduce((a, c) => a + c, 0) > 0))
      e.push(`${w}: qualityWeights cần ${IDLE_QUALITY_COUNT} số >= 0, tổng > 0`);
    if (!(b.qualityShiftPerLevel >= 0 && b.qualityShiftPerLevel <= 1)) e.push(`${w}: qualityShiftPerLevel phải trong [0,1]`);
    const ore = oreById.get(b.ore);
    if (!ore) e.push(`${w}: khoáng thạch ${b.ore} không tồn tại`);
    else if (ore.realm !== b.realm) e.push(`${w}: khoáng ${b.ore} thuộc realm ${ore.realm}, Đồ Phổ thuộc realm ${b.realm}`);
    for (const k of ['oreCost', 'linhThachCost'] as const) if (!pos(b[k].base) || !(b[k].growth >= 1)) e.push(`${w}: ${k} cần base > 0, growth >= 1`);
    if (!pos(b.forgeSeconds)) e.push(`${w}: forgeSeconds phải > 0`);
  }

  const seenOrder = new Set<string>();
  for (const s of d.stages) {
    const w = `Ải ${s.id}`;
    if (!isRealm(s.realm)) e.push(`${w}: realm ngoài 0..${IDLE_REALM_COUNT - 1}`);
    if (!(Number.isInteger(s.order) && s.order >= 1)) e.push(`${w}: order phải nguyên >= 1`);
    const key = `${s.realm}:${s.order}`;
    if (seenOrder.has(key)) e.push(`${w}: trùng (realm ${s.realm}, order ${s.order})`);
    seenOrder.add(key);
    if (!(Number.isInteger(s.tiers) && s.tiers >= 1)) e.push(`${w}: tiers phải nguyên >= 1`);
    if (!pos(s.enemyLevel) || !(s.levelPerTier >= 0)) e.push(`${w}: enemyLevel > 0, levelPerTier >= 0`);
    if (!(s.growth >= 1) || !(s.rewardGrowth >= 1)) e.push(`${w}: growth và rewardGrowth phải >= 1`);
    if (s.waves.length === 0) e.push(`${w}: cần ít nhất một đợt`);
    s.waves.forEach((wv, i) => {
      if (wv.groups.length === 0) e.push(`${w}: đợt ${i + 1} không có nhóm quái`);
      if (wv.elite && i !== s.waves.length - 1) e.push(`${w}: chỉ đợt cuối được là tinh anh`);
      for (const g of wv.groups) {
        if (!ctx.monsterIds.has(g.enemy)) e.push(`${w}: quái ${g.enemy} không có trong monsters.json`);
        if (!(Number.isInteger(g.count) && g.count >= 1)) e.push(`${w}: count của ${g.enemy} phải nguyên >= 1`);
        if (!(g.arriveSec >= 0)) e.push(`${w}: arriveSec của ${g.enemy} phải >= 0`);
      }
    });
    e.push(...rewardErrors(w, s.reward, oreIds, bpIds));
    const tiersSeen = new Set<number>();
    for (const bid of s.bosses) {
      const boss = bossById.get(bid);
      if (!boss) e.push(`${w}: Ải Chủ ${bid} không tồn tại`);
      else {
        if (boss.stage !== s.id) e.push(`${w}: Ải Chủ ${bid} thuộc Ải ${boss.stage}`);
        if (tiersSeen.has(boss.tier)) e.push(`${w}: hai Ải Chủ cùng tầng ${boss.tier}`);
        tiersSeen.add(boss.tier);
      }
    }
    if (!tiersSeen.has(s.tiers)) e.push(`${w}: tầng cuối ${s.tiers} chưa có Ải Chủ`);
    for (let k = 10; k <= s.tiers; k += 10) if (!tiersSeen.has(k)) e.push(`${w}: tầng ${k} (bội số 10) chưa có Ải Chủ`);
    if (s.requires !== undefined) {
      const r = stageById.get(s.requires);
      if (!r) e.push(`${w}: requires ${s.requires} không tồn tại`);
      else if (r.realm > s.realm || (r.realm === s.realm && r.order >= s.order)) e.push(`${w}: requires ${s.requires} phải đứng trước`);
    }
  }

  for (const b of d.bosses) {
    const w = `Ải Chủ ${b.id}`;
    if (!ctx.monsterIds.has(b.enemy)) e.push(`${w}: quái ${b.enemy} không có trong monsters.json`);
    const st = stageById.get(b.stage);
    if (!st) e.push(`${w}: Ải ${b.stage} không tồn tại`);
    else {
      if (!(Number.isInteger(b.tier) && b.tier >= 1 && b.tier <= st.tiers)) e.push(`${w}: tier phải trong 1..${st.tiers}`);
      else if (b.tier % 10 !== 0 && b.tier !== st.tiers) e.push(`${w}: Ải Chủ chỉ ở tầng bội số 10 hoặc tầng cuối`);
      if (b.breakthrough && b.tier % 10 !== 0) e.push(`${w}: Đột Phá phải ở tầng bội số 10 của Ải`);
    }
    if (!pos(b.hpMul) || !pos(b.atkMul)) e.push(`${w}: hpMul và atkMul phải > 0`);
    if (!(b.enrageSec >= 30 && b.enrageSec <= 120)) e.push(`${w}: enrageSec phải trong 30..120`);
    if (!(b.enrageRamp > 0 && b.enrageRamp <= 1)) e.push(`${w}: enrageRamp phải trong (0,1]`);
    for (const m of b.mechanics) {
      if (!pos(m.value)) e.push(`${w}: cơ chế ${m.kind} cần value > 0`);
      if (m.atHpFrac === undefined && m.atSec === undefined) e.push(`${w}: cơ chế ${m.kind} cần atHpFrac hoặc atSec`);
      if (m.atHpFrac !== undefined && !(m.atHpFrac > 0 && m.atHpFrac < 1)) e.push(`${w}: atHpFrac phải trong (0,1)`);
      if (m.atSec !== undefined && !(m.atSec >= 0 && m.atSec < b.enrageSec)) e.push(`${w}: atSec phải trong [0, enrageSec)`);
    }
    e.push(...rewardErrors(`${w} firstClear`, b.firstClear, oreIds, bpIds));
    if (b.repeat) e.push(...rewardErrors(`${w} repeat`, b.repeat, oreIds, bpIds));
  }

  for (const t of d.tactics) {
    const w = `Pháp Lệnh ${t.id}`;
    if (!ctx.pathIds.has(t.path)) e.push(`${w}: hướng tu ${t.path} không tồn tại`);
    if (t.rules.length === 0 || t.rules.length > TACTIC_SLOTS) e.push(`${w}: cần 1..${TACTIC_SLOTS} luật`);
    for (const s of dupes(t.rules.map((r) => String(r.slot)))) e.push(`${w}: khe ${s} trùng`);
    const condErr = (c: IdleTacticCond): void => {
      if (!TACTIC_COND_KINDS.includes(c.kind)) e.push(`${w}: điều kiện ${c.kind} không hợp lệ`);
      if (c.kind === 'targets_gte' && !(Number.isInteger(c.n) && (c.n as number) >= 2)) e.push(`${w}: targets_gte cần n nguyên >= 2`);
      if ((c.kind === 'hp_below' || c.kind === 'mp_gte') && !(typeof c.n === 'number' && c.n > 0 && c.n < 1)) e.push(`${w}: ${c.kind} cần n trong (0,1)`);
      if (c.kind === 'mark_has' && !c.mark) e.push(`${w}: mark_has cần mark`);
    };
    if (t.ult) {
      if (!ctx.skillIds.has(t.ult.skill)) e.push(`${w}: chiêu ult ${t.ult.skill} không tồn tại`);
      condErr(t.ult.when);
    }
    for (const r of t.rules) {
      if (!(Number.isInteger(r.slot) && r.slot >= 0 && r.slot < TACTIC_SLOTS)) e.push(`${w}: khe ${r.slot} ngoài 0..${TACTIC_SLOTS - 1}`);
      if (!ctx.skillIds.has(r.skill)) e.push(`${w}: chiêu ${r.skill} không tồn tại`);
      condErr(r.when);
    }
  }
  return e;
}

/** Số lò hợp lệ (1..FORGE_SLOTS_MAX). */
export const validForgeSlots = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= FORGE_SLOTS_MAX;
