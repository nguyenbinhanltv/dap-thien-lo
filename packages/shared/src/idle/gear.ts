// Trang bị và chỉ số cuối cùng của build idle (P4): dùng chung server (dựng snapshot chính thức), công cụ cân bằng và client (tooltip).
import { CRIT_CHANCE, CRIT_MULT, enhanceMul, majorRealmOf, playerBaseStats } from '../formulas';
import { STAT_CAPS, STAT_PER_POINT, TIER_MUL, budget, type ItemSysData } from '../items';
import type { Quality } from '../itemtypes';
import type { IdleStatBlock } from './simtypes';

/** Ô trang bị rèn/mặc trong idle (8 ô; pháp bảo phụ chưa dùng). */
export const IDLE_GEAR_SLOTS = ['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade', 'ring', 'head'] as const;

/** Dữ liệu trang bị (ô và phẩm chất) do nơi gọi truyền vào (`ITEM_SYS` của `@dtl/content`). */
export type GearSys = Pick<ItemSysData, 'slots' | 'qualities'>;

/** Kinh Mạch: số cấp mỗi tuyến (idle-design mục 4: +0,8% ATK / +0,8% DEF +0,6% HP / +1% HP mỗi cấp). */
export interface IdleMeridian {
  cong: number;
  thu: number;
  menh: number;
}

/**
 * Giá trị kỳ vọng MỖI DÒNG phụ quy về chỉ số idle, tính từ `affixes.json` (trọng số × trung bình khoảng giá trị; skill_dmg/elem_dmg chỉ
 * áp một phần vì chỉ tác dụng lên một chiêu/hệ). Cộng theo TỔNG số dòng của mọi ô.
 */
const AFFIX_LINE = { atkPct: 0.0029, defPct: 0.0029, hpPct: 0.0044, mpPct: 0.0035, crit: 0.00175, critDmg: 0.007, dmgPct: 0.0034, cdr: 0.00175, lifesteal: 0.0003 };
const BP_LEVEL_MUL = 0.12;

/** Một món đang mặc (mô hình hóa): ô, phẩm chất, ilvl lúc rèn, cấp Đồ Phổ, cường hóa. */
export interface GearItem {
  slot: string;
  q: Quality;
  ilvl: number;
  bp?: number;
  plus?: number;
}

export function itemPoints(sys: GearSys, it: GearItem, level: number): { atk: number; def: number; hp: number; mp: number } {
  const sd = sys.slots.find((x) => x.id === it.slot);
  const out = { atk: 0, def: 0, hp: 0, mp: 0 };
  if (!sd || sd.weight <= 0) return out;
  const tier = Math.min(6, majorRealmOf(level) + 1);
  const qd = sys.qualities[it.q];
  const pts =
    budget(it.ilvl, it.q, sd.weight) * (TIER_MUL[tier] ?? 1) * (1 - (qd?.affixFrac ?? 0)) * (1 + BP_LEVEL_MUL * Math.max(0, (it.bp ?? 1) - 1)) * enhanceMul(it.plus ?? 0);
  for (const st of ['atk', 'def', 'hp', 'mp'] as const) {
    const share = sd.main[st];
    if (share) out[st] = pts * share * STAT_PER_POINT[st];
  }
  return out;
}

/** Chỉ số cuối cùng từ danh sách món đang mặc + Kinh Mạch. */
export function statBlockFromItems(sys: GearSys, level: number, items: readonly GearItem[], km: IdleMeridian = { cong: 0, thu: 0, menh: 0 }): IdleStatBlock {
  const base = playerBaseStats(level);
  const flat = { atk: 0, def: 0, hp: 0, mp: 0 };
  let lines = 0;
  for (const it of items) {
    const p = itemPoints(sys, it, level);
    flat.atk += p.atk;
    flat.def += p.def;
    flat.hp += p.hp;
    flat.mp += p.mp;
    lines += sys.qualities[it.q]?.affixes ?? 0;
  }
  const atkPct = AFFIX_LINE.atkPct * lines + 0.008 * km.cong;
  const defPct = AFFIX_LINE.defPct * lines + 0.008 * km.thu;
  const hpPct = AFFIX_LINE.hpPct * lines + 0.006 * km.thu + 0.01 * km.menh;
  const hp = Math.round((base.hp + flat.hp) * (1 + hpPct));
  const mp = Math.round((base.mp + flat.mp) * (1 + AFFIX_LINE.mpPct * lines));
  return {
    level,
    hp,
    mp,
    atk: Math.round((base.atk + flat.atk) * (1 + atkPct)),
    def: Math.round((base.def + flat.def) * (1 + defPct)),
    critChance: Math.min(CRIT_CHANCE + AFFIX_LINE.crit * lines, STAT_CAPS.critRate),
    critMul: CRIT_MULT + Math.min(AFFIX_LINE.critDmg * lines, STAT_CAPS.critDmg),
    cdr: Math.min(AFFIX_LINE.cdr * lines + (km.menh >= 50 ? 0.04 : 0), STAT_CAPS.cdr),
    dmgPct: AFFIX_LINE.dmgPct * lines,
    resElem: {},
    lifesteal: Math.min(AFFIX_LINE.lifesteal * lines + (km.menh >= 25 ? 0.02 : 0), 0.25),
    regenHp: km.menh * 0.0005 * hp,
    regenMp: 0.012 * mp,
  };
}


/**
 * ID icon của một món đang mặc: món chỉ lưu ô + `ilvl` (không lưu Đồ Phổ), nên suy Đồ Phổ cùng ô của đại cảnh giới lúc rèn
 * (`dp_<ô>_r<majorRealmOf(ilvl)>`, trùng ID trong `blueprints.json` và ô atlas `icons-idle`). Thuần hiển thị, không ảnh hưởng chỉ số.
 */
export function gearIconId(slot: string, ilvl: number): string {
  const realm = Math.max(0, Math.min(8, majorRealmOf(Math.max(1, Math.floor(ilvl || 1)))));
  return `dp_${slot}_r${realm}`;
}
