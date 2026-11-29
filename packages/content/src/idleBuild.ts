// Dựng build tham chiếu và trận Ải cho mô phỏng idle (P2), từ dữ liệu game thật. Dùng bởi `idle:balance`, `idle:progress`, test.
// Build tham chiếu = chỉ số gốc theo cấp + trang bị "điển hình" (phẩm chất q, cường hóa +plus, mọi ô đủ) + Kinh Mạch, Pháp Lệnh dựng sẵn.
import {
  CRIT_CHANCE,
  CRIT_MULT,
  STAT_CAPS,
  STAT_PER_POINT,
  TIER_MUL,
  budget,
  enhanceMul,
  idleBasicFrom,
  idleEnemyFrom,
  idleMarkFrom,
  idleSkillFrom,
  majorRealmOf,
  playerBaseStats,
  simulateBattle,
  type IdleBattleInput,
  type IdleBattleResult,
  type IdleBuild,
  type IdleBossRules,
  type IdleSkill,
  type IdleStageDef,
  type IdleStatBlock,
  type IdleTacticRule,
  type IdleWave,
  type Quality,
} from '@dtl/shared';
import { ITEM_SYS, MARKS, METHOD_SKILLS, MONSTER, PATH, SKILL, SKILLS } from './index';
import { IDLE_BOSSES, IDLE_STAGES, IDLE_TACTICS } from './idle';

/** Mô hình trang bị điển hình cho mô phỏng cân bằng. */
export interface RefGear {
  /** Phẩm chất trung bình của mọi ô (0..5). */
  q: Quality;
  /** Cường hóa trung bình. */
  plus: number;
  /** Cấp Đồ Phổ trung bình (mỗi cấp +`levelMul` chỉ số gốc). */
  bpLevel?: number;
}

/** Kinh Mạch: số cấp mỗi tuyến (idle-design mục 4: +0,8% ATK / +0,8% DEF +0,6% HP / +1% HP mỗi cấp). */
export interface RefMeridian {
  cong: number;
  thu: number;
  menh: number;
}

/** Giá trị trung bình một dòng phụ (theo `affixes.json`, quy về chỉ số idle). */
const AFFIX_LINE = { atkPct: 0.012, defPct: 0.012, hpPct: 0.018, crit: 0.006, critDmg: 0.03, dmgPct: 0.02, cdr: 0.008 };
const BP_LEVEL_MUL = 0.12;

export function refStatBlock(level: number, gear: RefGear, km: RefMeridian = { cong: 0, thu: 0, menh: 0 }): IdleStatBlock {
  const base = playerBaseStats(level);
  const tier = Math.min(6, majorRealmOf(level) + 1);
  const bpMul = 1 + BP_LEVEL_MUL * Math.max(0, (gear.bpLevel ?? 1) - 1);
  const enh = enhanceMul(gear.plus);
  const qd = ITEM_SYS.qualities[gear.q];
  const flat = { atk: 0, def: 0, hp: 0, mp: 0 };
  for (const sd of ITEM_SYS.slots) {
    if (sd.weight <= 0) continue;
    const pts = budget(level, gear.q, sd.weight) * (TIER_MUL[tier] ?? 1) * (1 - (qd?.affixFrac ?? 0)) * bpMul * enh;
    for (const st of ['atk', 'def', 'hp', 'mp'] as const) {
      const share = sd.main[st];
      if (share) flat[st] += pts * share * STAT_PER_POINT[st];
    }
  }
  const lines = qd?.affixes ?? 0;
  const atkPct = AFFIX_LINE.atkPct * lines + 0.008 * km.cong;
  const defPct = AFFIX_LINE.defPct * lines + 0.008 * km.thu;
  const hpPct = AFFIX_LINE.hpPct * lines + 0.006 * km.thu + 0.01 * km.menh;
  const hp = Math.round((base.hp + flat.hp) * (1 + hpPct));
  const mp = Math.round(base.mp + flat.mp);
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
    lifesteal: km.menh >= 25 ? 0.02 : 0,
    regenHp: km.menh * 0.0005 * hp,
    regenMp: 0.012 * mp,
  };
}

const GENERIC_FILL = ['skl_kiem_khi_tram', 'skl_thien_kiem_vu', 'skl_loi_dinh_nhat_kiem'];

/** Dựng build tham chiếu của một hướng tu ở `level`: chiêu mở khóa theo cấp, Pháp Lệnh từ mẫu `tactics.json`. */
export function refBuild(pathId: string, level: number, gear: RefGear, km?: RefMeridian): IdleBuild {
  const path = PATH.get(pathId);
  if (!path) throw new Error(`hướng tu ${pathId} không tồn tại`);
  const preset = IDLE_TACTICS.find((t) => t.path === pathId);
  if (!preset) throw new Error(`chưa có Pháp Lệnh mẫu cho ${pathId}`);
  const pool = [...SKILLS, ...METHOD_SKILLS];
  const skills = new Map<string, IdleSkill>();
  const take = (id: string): IdleSkill | null => {
    const def = SKILL.get(id) ?? pool.find((s) => s.id === id);
    if (!def || def.unlock > level) return null;
    const s = idleSkillFrom(def);
    if (s) skills.set(id, s);
    return s;
  };
  const rules: IdleTacticRule[] = [];
  for (const r of preset.rules) if (take(r.skill)) rules.push(r);
  // chưa đủ chiêu ở cấp thấp: nhét chiêu chung đã mở vào khe trống
  for (const id of GENERIC_FILL) {
    if (rules.length >= 4 || skills.has(id)) continue;
    if (take(id)) rules.push({ slot: Math.max(-1, ...rules.map((r) => r.slot)) + 1, skill: id, when: { kind: 'ready' } });
  }
  let ult: IdleBuild['ult'];
  if (preset.ult && take(preset.ult.skill)) ult = preset.ult;
  const basic = idleBasicFrom(SKILL.get('skl_phi_kiem'));
  return {
    id: `${pathId}@${level}`,
    stats: refStatBlock(level, gear, km),
    basic,
    skills: [...skills.values()],
    tactics: rules,
    ...(ult ? { ult } : {}),
  };
}

export const IDLE_MARK_RULES = MARKS.map(idleMarkFrom);

export const stageById = (id: string): IdleStageDef => {
  const s = IDLE_STAGES.find((x) => x.id === id);
  if (!s) throw new Error(`Ải ${id} không tồn tại`);
  return s;
};

/** Các đợt quái của một Tầng. */
export function stageWaves(stage: IdleStageDef, tier: number): IdleWave[] {
  return stage.waves.map((w) => ({
    groups: w.groups.map((g) => {
      const m = MONSTER.get(g.enemy);
      if (!m) throw new Error(`quái ${g.enemy} không tồn tại`);
      return { enemy: idleEnemyFrom(m, stage.enemyLevel, stage.levelPerTier, stage.growth, tier), count: g.count, row: g.row, arriveSec: g.arriveSec };
    }),
  }));
}

/** Trận Ải Chủ của Ải ở Tầng `tier` (một đợt: boss). */
export function bossBattle(stageId: string, tier: number): { waves: IdleWave[]; boss: IdleBossRules } | null {
  const stage = stageById(stageId);
  const b = IDLE_BOSSES.find((x) => x.stage === stageId && x.tier === tier);
  const m = b && MONSTER.get(b.enemy);
  if (!b || !m) return null;
  const en = idleEnemyFrom(m, stage.enemyLevel, stage.levelPerTier, stage.growth, tier);
  en.hp = Math.round(en.hp * b.hpMul);
  en.atk = Math.round(en.atk * b.atkMul);
  en.boss = true;
  return {
    waves: [{ groups: [{ enemy: en, count: 1, row: 'front', arriveSec: 2 }] }],
    boss: { enrageSec: b.enrageSec, enrageRamp: b.enrageRamp, mechanics: b.mechanics },
  };
}

export function stageBattle(build: IdleBuild, stageId: string, tier: number, seed: number, over: Partial<IdleBattleInput> = {}): IdleBattleResult {
  const stage = stageById(stageId);
  return simulateBattle({ seed, sideA: build, sideB: { waves: stageWaves(stage, tier) }, marks: IDLE_MARK_RULES, noEvents: true, ...over });
}

export function bossRun(build: IdleBuild, stageId: string, tier: number, seed: number, over: Partial<IdleBattleInput> = {}): IdleBattleResult | null {
  const sb = bossBattle(stageId, tier);
  if (!sb) return null;
  return simulateBattle({ seed, sideA: build, sideB: sb, marks: IDLE_MARK_RULES, maxSec: 120, noEvents: true, ...over });
}
