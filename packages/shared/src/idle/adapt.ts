// Chuyển dữ liệu game cũ (SkillDef, MarkDef, MonsterDef) sang kiểu mô phỏng idle. Hàm thuần.
// Chiêu `kind` ngoài danh sách hỗ trợ (stance, formation, summon, buff) trả null: P2 chưa mô phỏng.
import { ELEMENTS, type Element } from '../elements';
import { monsterStats } from '../formulas';
import type { MarkDef } from '../marks';
import type { MonsterDef, SkillDef } from '../types';
import type { IdleBasicHit, IdleEnemy, IdleMarkRule, IdleSkill, IdleSkillKind } from './simtypes';

const KINDS: readonly IdleSkillKind[] = ['damage', 'aoe', 'line', 'dash', 'taunt', 'guard', 'shield', 'heal', 'hot', 'revive', 'summon', 'formation', 'stance'];

const elemOf = (e: string | undefined): Element | undefined => ((ELEMENTS as readonly string[]).includes(e ?? '') ? (e as Element) : undefined);

/** Chiêu có mô phỏng được không (kind hỗ trợ và không đòi tư thế). */
export const idleSupports = (def: SkillDef): boolean => (KINDS as readonly string[]).includes(def.kind);

export function idleSkillFrom(def: SkillDef): IdleSkill | null {
  if (!idleSupports(def)) return null;
  const windup = def.windup ?? 0.3;
  const hitAt = def.hitAt?.[0] ?? windup;
  const lock = Math.max(hitAt, windup) + (def.recovery ?? 0.6);
  const s: IdleSkill = {
    id: def.id,
    kind: def.kind as IdleSkillKind,
    power: def.power,
    cd: def.cd,
    mp: def.mp,
    lock: def.cast > 0 ? def.cast + 0.5 : lock,
    hitAt: def.cast > 0 ? def.cast : hitAt,
  };
  const el = elemOf(def.elem);
  if (el) s.elem = el;
  if (def.ult) s.ult = true;
  if (def.reduce !== undefined) s.reduce = def.reduce;
  if (def.duration !== undefined) s.duration = def.duration;
  if (def.summon) s.summon = { count: def.summon.count, every: def.summon.every };
  if (def.formation) s.formation = { power: def.formation.power, every: def.formation.every, arm: def.formation.arm, ...(def.formation.heal ? { heal: def.formation.heal } : {}) };
  if (def.stance) s.stance = { ...(def.stance.reduce ? { reduce: def.stance.reduce } : {}), ...(def.stance.swap['skl_phi_kiem'] ? { basic: def.stance.swap['skl_phi_kiem'] } : {}) };
  if (def.stanceOf) s.stanceOf = def.stanceOf;
  if (typeof def.stun === 'number') s.stun = def.stun;
  if (def.applyMark) s.applyMark = { id: def.applyMark.id, ...(def.applyMark.n && def.applyMark.n > 1 ? { n: def.applyMark.n } : {}) };
  const dr = (def as { res?: { id: string; gain?: number; spendAll?: boolean } }).res;
  if (dr && dr.id === 'kiem_y') s.res = { ...(dr.gain ? { gain: dr.gain } : {}), ...(dr.spendAll ? { spendAll: true } : {}) };
  if (def.range > 0 || def.radius) s.reach = { range: def.range, ...(def.radius ? { radius: def.radius } : {}) };
  if (def.breakStance) s.breakStance = { dur: def.breakStance.dur, amp: def.breakStance.amp };
  if (def.consumeMark) {
    const c = def.consumeMark as { id: string; perMark?: number; extraHit?: number };
    s.consumeMark = { id: c.id, ...(c.perMark ? { perMark: c.perMark } : {}), ...(c.extraHit ? { extraHit: c.extraHit } : {}) };
  }
  return s;
}

/** Chuỗi đòn thường từ chiêu cơ bản (`combo.hits`: power, lock, hitAt). Không có thì ba đòn mặc định 0,4/0,4/0,64. */
export function idleBasicFrom(def: SkillDef | undefined): IdleBasicHit[] {
  const hits = (def as { combo?: { hits?: { power: number; lock: number; hitAt: number }[] } } | undefined)?.combo?.hits;
  if (hits && hits.length > 0) return hits.map((h) => ({ power: h.power, lock: h.lock, hitAt: h.hitAt }));
  return [
    { power: 0.4, lock: 0.42, hitAt: 0.26 },
    { power: 0.4, lock: 0.42, hitAt: 0.26 },
    { power: 0.64, lock: 0.6, hitAt: 0.26 },
  ];
}

export function idleMarkFrom(m: MarkDef): IdleMarkRule {
  const r: IdleMarkRule = { id: m.id, max: m.max, dur: m.dur };
  if (m.amp) r.amp = m.amp;
  if (m.onApply?.stun) r.stun = m.onApply.stun;
  return r;
}

/** Hệ số cân bằng chung của quái idle (quái game cũ cân cho chiến đấu có né, không phải mọi quái cùng đánh). Công cụ cân bằng có thể ghi đè; dữ liệu chốt nằm ở đây. */
export const IDLE_ENEMY_SCALE = { hp: 0.3, atk: 0.15 };

/** Quái cho một Tầng: chỉ số theo `monsterStats(enemyLevel)` nhân `growth^(tầng−1)` (HP, ATK); DEF theo cấp tầng. */
export function idleEnemyFrom(m: MonsterDef, baseLevel: number, levelPerTier: number, growth: number, tier: number): IdleEnemy {
  const g = Math.pow(growth, Math.max(0, tier - 1));
  const base = monsterStats(baseLevel, m.hpMul, m.atkMul);
  const level = baseLevel + levelPerTier * Math.max(0, tier - 1);
  const e: IdleEnemy = {
    id: m.id,
    level,
    hp: Math.round(base.hp * g * IDLE_ENEMY_SCALE.hp),
    atk: Math.round(base.atk * g * IDLE_ENEMY_SCALE.atk),
    def: Math.round(monsterStats(level, m.hpMul, m.atkMul).def),
    attackCd: m.attackCd,
  };
  const el = elemOf(m.elem);
  if (el) e.element = el;
  if (m.elite) e.elite = true;
  if (m.boss) e.boss = true;
  const ai = (m.ai ?? {}) as unknown as Record<string, { cd?: number; mul?: number } | undefined>;
  const sp = ai.caster ?? ai.slam ?? ai.sweep ?? ai.chant;
  if (sp?.cd && sp.mul) e.special = { cd: sp.cd, mul: sp.mul };
  return e;
}
