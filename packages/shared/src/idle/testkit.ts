// Dựng build/quái nhỏ cho test và công cụ (không phải dữ liệu game).
import type { IdleBuild, IdleEnemy, IdleSkill, IdleStatBlock, IdleWave } from './simtypes';

export const statBlock = (level: number, over: Partial<IdleStatBlock> = {}): IdleStatBlock => ({
  level,
  hp: 1000,
  mp: 200,
  atk: 100,
  def: 50,
  critChance: 0.1,
  critMul: 1.6,
  cdr: 0,
  dmgPct: 0,
  resElem: {},
  lifesteal: 0,
  regenHp: 0,
  regenMp: 5,
  ...over,
});

export const skill = (id: string, over: Partial<IdleSkill> = {}): IdleSkill => ({
  id,
  kind: 'damage',
  power: 2,
  cd: 5,
  mp: 10,
  lock: 0.9,
  hitAt: 0.3,
  ...over,
});

export const build = (id: string, over: Partial<IdleBuild> = {}): IdleBuild => ({
  id,
  stats: statBlock(10),
  basic: [
    { power: 0.4, lock: 0.42, hitAt: 0.26 },
    { power: 0.4, lock: 0.42, hitAt: 0.26 },
    { power: 0.64, lock: 0.6, hitAt: 0.26 },
  ],
  skills: [],
  tactics: [],
  ...over,
});

export const enemy = (id: string, over: Partial<IdleEnemy> = {}): IdleEnemy => ({ id, level: 10, hp: 300, atk: 20, def: 20, attackCd: 2, ...over });

export const wave = (e: IdleEnemy, count = 3, row: 'front' | 'back' = 'front', arriveSec = 1): IdleWave => ({ groups: [{ enemy: e, count, row, arriveSec }] });
