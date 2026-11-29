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

export function itemPoints(it: GearItem, level: number): { atk: number; def: number; hp: number; mp: number } {
  const sd = ITEM_SYS.slots.find((x) => x.id === it.slot);
  const out = { atk: 0, def: 0, hp: 0, mp: 0 };
  if (!sd || sd.weight <= 0) return out;
  const tier = Math.min(6, majorRealmOf(level) + 1);
  const qd = ITEM_SYS.qualities[it.q];
  const pts =
    budget(it.ilvl, it.q, sd.weight) * (TIER_MUL[tier] ?? 1) * (1 - (qd?.affixFrac ?? 0)) * (1 + BP_LEVEL_MUL * Math.max(0, (it.bp ?? 1) - 1)) * enhanceMul(it.plus ?? 0);
  for (const st of ['atk', 'def', 'hp', 'mp'] as const) {
    const share = sd.main[st];
    if (share) out[st] = pts * share * STAT_PER_POINT[st];
  }
  return out;
}

/** Chỉ số cuối cùng từ danh sách món đang mặc + Kinh Mạch. */
export function statBlockFromItems(level: number, items: readonly GearItem[], km: RefMeridian = { cong: 0, thu: 0, menh: 0 }): IdleStatBlock {
  const base = playerBaseStats(level);
  const flat = { atk: 0, def: 0, hp: 0, mp: 0 };
  let lines = 0;
  for (const it of items) {
    const p = itemPoints(it, level);
    flat.atk += p.atk;
    flat.def += p.def;
    flat.hp += p.hp;
    flat.mp += p.mp;
    lines += ITEM_SYS.qualities[it.q]?.affixes ?? 0;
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

/** Hệ số chỉ số theo hướng tu (khởi điểm P2): Thể tu trâu hơn, Kiếm tu thuần công. */
export const PATH_STAT_MUL: Record<string, { atk: number; hp: number; def: number; reflect: number }> = {
  kiem_tu: { atk: 1, hp: 1, def: 1, reflect: 0 },
  the_tu: { atk: 1.2, hp: 1.4, def: 1.4, reflect: 0.25 },
};

const REF_SLOTS = ['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade', 'ring', 'head'];

/** Bộ trang bị đồng đều: 8 ô cùng phẩm chất `q`, ilvl = cấp nhân vật, cùng cấp Đồ Phổ và cường hóa. */
export const uniformGear = (level: number, g: RefGear): GearItem[] => REF_SLOTS.map((slot) => ({ slot, q: g.q, ilvl: level, bp: g.bpLevel ?? 1, plus: g.plus }));

export function refStatBlock(level: number, gear: RefGear, km?: RefMeridian): IdleStatBlock {
  return statBlockFromItems(level, uniformGear(level, gear), km);
}

const GENERIC_FILL = ['skl_kiem_khi_tram', 'skl_thien_kiem_vu', 'skl_loi_dinh_nhat_kiem'];

const pathStats = (s: IdleStatBlock, pathId: string): IdleStatBlock => {
  const m = PATH_STAT_MUL[pathId] ?? { atk: 1, hp: 1, def: 1, reflect: 0 };
  return { ...s, reflect: m.reflect, atk: Math.round(s.atk * m.atk), hp: Math.round(s.hp * m.hp), def: Math.round(s.def * m.def) };
};

/** Dựng build tham chiếu của một hướng tu ở `level`: chiêu mở khóa theo cấp, Pháp Lệnh từ mẫu `tactics.json`. */
export function refBuild(pathId: string, level: number, gear: RefGear | { items: GearItem[] }, km?: RefMeridian): IdleBuild {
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
    stats: pathStats('items' in gear ? statBlockFromItems(level, gear.items, km) : refStatBlock(level, gear, km), pathId),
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
