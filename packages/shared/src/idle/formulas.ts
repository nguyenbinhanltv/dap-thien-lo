// Công thức chiến đấu idle (P2): giáp, sát thương một đòn, EHP, lực chiến. Hàm thuần, chỉ dùng + − × ÷ và floor/min/max/sqrt.
// SSOT: docs/handbook/idle-design.md mục 5.1. `computeDamage` cũ (formulas.ts của game cũ) không dùng ở đây.
import type { IdleStatBlock } from './simtypes';

/** Hằng số giáp: K = ARMOR_K0 + ARMOR_K_PER_LEVEL × cấp của bên TẤN CÔNG. */
export const ARMOR_K0 = 40;
export const ARMOR_K_PER_LEVEL = 12;
/** Hệ số quy đổi lực chiến: nhân vật cấp 1 trần ≈ 100 (P2 hiệu chỉnh lại bằng `idle:balance`). */
export const LC_K = 2.5;
/** Trần chỉ số (khởi điểm, idle-design mục 4). */
export const CAP_CRIT = 0.75;
export const CAP_CDR = 0.5;
export const CAP_RES = 0.7;
export const CAP_LIFESTEAL = 0.25;
export const CAP_REFLECT = 0.5;

export const armorK = (attackerLevel: number): number => ARMOR_K0 + ARMOR_K_PER_LEVEL * attackerLevel;

/** Phần sát thương còn lại sau giáp: K / (K + def). */
export function armorFactor(def: number, attackerLevel: number): number {
  const k = armorK(attackerLevel);
  return k / (k + Math.max(0, def));
}

/** Kẹp chỉ số về trần. Trả bản mới. */
export function capStats(s: IdleStatBlock): IdleStatBlock {
  const res: IdleStatBlock['resElem'] = {};
  for (const [k, v] of Object.entries(s.resElem ?? {})) res[k as keyof typeof res] = Math.min(CAP_RES, Math.max(0, v ?? 0));
  return {
    ...s,
    critChance: Math.min(CAP_CRIT, Math.max(0, s.critChance)),
    cdr: Math.min(CAP_CDR, Math.max(0, s.cdr)),
    lifesteal: Math.min(CAP_LIFESTEAL, Math.max(0, s.lifesteal)),
    reflect: Math.min(CAP_REFLECT, Math.max(0, s.reflect ?? 0)),
    resElem: res,
  };
}

/** Sát thương một đòn trước làm tròn (chưa tính khiên/giảm sát thương tạm). */
export function rawHit(
  atk: number,
  power: number,
  dmgPct: number,
  elemMul: number,
  crit: boolean,
  critMul: number,
  def: number,
  attackerLevel: number,
): number {
  return atk * power * (1 + dmgPct) * elemMul * (crit ? critMul : 1) * armorFactor(def, attackerLevel);
}

/** Máu hiệu dụng so với kẻ địch cấp `refLevel`: hp / (1 − def/(def+K)). */
export function ehp(s: Pick<IdleStatBlock, 'hp' | 'def'>, refLevel: number): number {
  return s.hp / armorFactor(s.def, refLevel);
}

/** Lực chiến = k × √(DPSref × EHPref). */
export function idleCombatPower(dpsRef: number, ehpRef: number, k: number = LC_K): number {
  return k * Math.sqrt(Math.max(0, dpsRef) * Math.max(0, ehpRef));
}
