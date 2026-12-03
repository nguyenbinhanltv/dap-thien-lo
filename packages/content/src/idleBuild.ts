// Dựng build tham chiếu và trận Ải cho mô phỏng idle (P2), từ dữ liệu game thật. Dùng bởi `idle:balance`, `idle:progress`, test.
// Build tham chiếu = chỉ số gốc theo cấp + trang bị "điển hình" (phẩm chất q, cường hóa +plus, mọi ô đủ) + Kinh Mạch, Pháp Lệnh dựng sẵn.
import {
  idleBasicFrom,
  type IdleBasicHit,
  idleEnemyFrom,
  idleMarkFrom,
  idleSkillFrom,
  type IdleEnemy,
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
  type GearItem,
  type IdleMeridian,
  IDLE_GEAR_SLOTS,
  type IdleCharState,
  towerFloorKind,
  TOWER_MIN_LEVEL,
  towerLadder,
  towerWaveIdx,
  itemPoints as itemPointsShared,
  statBlockFromItems as statBlockFromItemsShared,
  activeCompanionSim,
  makeActionPlan,
  makeHordePlan,
  STAGE_CENTER,
  STAGE_HALF,
  type ActionPlan,
  type HordePlan,
} from '@dtl/shared';
import { ITEM_SYS, MARKS, METHODS, METHOD_SKILLS, MONSTER, PATH, SKILL, SKILLS } from './index';
import { HORDE_KITS, IDLE_BOSSES, IDLE_STAGES, IDLE_TACTICS } from './idle';

/** Mô hình trang bị điển hình cho mô phỏng cân bằng. */
export interface RefGear {
  /** Phẩm chất trung bình của mọi ô (0..5). */
  q: Quality;
  /** Cường hóa trung bình. */
  plus: number;
  /** Cấp Đồ Phổ trung bình (mỗi cấp +`levelMul` chỉ số gốc). */
  bpLevel?: number;
}

/** Hệ số chỉ số theo hướng tu (khởi điểm P2): Kiếm tu là mốc, Lâm Thồn đánh đổi công lấy nội tại. */
const PATH_STAT_MUL: Record<string, { atk: number; hp: number; def: number; reflect: number }> = {
  kiem_tu: { atk: 1, hp: 1, def: 1, reflect: 0 },
  // Tuyệt Thức Kiếm Tu (Lâm Thồn): nội tại + Mai ấn đã cho thêm sát thương; mục tiêu DPS ≈ +5–8% so với Kiếm tu cùng cấp (cân 30/11).
  tuyet_thuc: { atk: 0.9, hp: 1.0, def: 1.0, reflect: 0 },
};

export const itemPoints = (it: GearItem, level: number) => itemPointsShared(ITEM_SYS, it, level);
export const statBlockFromItems = (level: number, items: readonly GearItem[], km?: IdleMeridian): IdleStatBlock => statBlockFromItemsShared(ITEM_SYS, level, items, km);
export type { GearItem, IdleMeridian };

/** Bộ trang bị đồng đều: 8 ô cùng phẩm chất `q`, ilvl = cấp nhân vật, cùng cấp Đồ Phổ và cường hóa. */
const uniformGear = (level: number, g: RefGear): GearItem[] => IDLE_GEAR_SLOTS.map((slot) => ({ slot, q: g.q, ilvl: level, bp: g.bpLevel ?? 1, plus: g.plus }));

function refStatBlock(level: number, gear: RefGear, km?: IdleMeridian): IdleStatBlock {
  return statBlockFromItems(level, uniformGear(level, gear), km);
}

/** Tuyệt Thức Kiếm Tu (Lâm Thồn): chuỗi đòn thường Tam Ảnh Kiếm (3 nhịp, nhịp 3 nặng) và nội tại Sát Ý Tụ Lôi (10 tầng → Thần Thức Quy Nhất xuyên 3). */
const TAM_ANH_KIEM: IdleBasicHit[] = [
  { power: 0.35, lock: 0.3, hitAt: 0.15 },
  { power: 0.35, lock: 0.3, hitAt: 0.15 },
  { power: 0.7, lock: 0.5, hitAt: 0.25 },
];
const SAT_Y_TU_LOI = { id: 'skl_sat_y_tu_loi', max: 10, power: 3, targets: 3 } as const;

const GENERIC_FILL = ['skl_kiem_khi_tram', 'skl_thien_kiem_vu', 'skl_loi_dinh_nhat_kiem'];

const pathStats = (s: IdleStatBlock, pathId: string): IdleStatBlock => {
  const m = PATH_STAT_MUL[pathId] ?? { atk: 1, hp: 1, def: 1, reflect: 0 };
  return { ...s, reflect: m.reflect, atk: Math.round(s.atk * m.atk), hp: Math.round(s.hp * m.hp), def: Math.round(s.def * m.def) };
};

/** Dựng build tham chiếu của một hướng tu ở `level`: chiêu mở khóa theo cấp, Pháp Lệnh từ mẫu `tactics.json`. */
/** Chiêu mô phỏng được và đã mở của hướng tu ở `level` (không gồm chiêu cơ bản). */
export function idleSkillPool(pathId: string, level: number): Map<string, IdleSkill> {
  const path = PATH.get(pathId);
  const out = new Map<string, IdleSkill>();
  if (!path) return out;
  const methods = new Set(path.methods);
  for (const def of [...SKILLS, ...METHOD_SKILLS]) {
    if (def.id === 'skl_phi_kiem' || def.unlock > level) continue;
    if (def.method && !methods.has(def.method)) continue;
    const s = idleSkillFrom(def);
    if (s) out.set(def.id, s);
  }
  return out;
}

interface TacticOverride {
  tactics: IdleTacticRule[];
  ult?: IdleBuild['ult'];
}

export function refBuild(pathId: string, level: number, gear: RefGear | { items: GearItem[] }, km?: IdleMeridian, override?: TacticOverride): IdleBuild {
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
  const useOverride = !!override && (override.tactics.length > 0 || !!override.ult);
  for (const r of useOverride ? (override as TacticOverride).tactics : preset.rules) if (take(r.skill)) rules.push(r);
  // Mẫu có chiêu `stanceOf` mà chiêu tư thế không có trong Pháp Lệnh thì chiêu đó không bao giờ ra: bỏ khe để chiêu chung lấp.
  if (!useOverride) {
    for (let i = rules.length - 1; i >= 0; i--) {
      const st = skills.get((rules[i] as IdleTacticRule).skill)?.stanceOf;
      if (st && !rules.some((x) => x.skill === st)) {
        skills.delete((rules[i] as IdleTacticRule).skill);
        rules.splice(i, 1);
      }
    }
  }
  // chưa đủ chiêu ở cấp thấp: nhét chiêu chung đã mở vào khe trống
  for (const id of useOverride ? [] : GENERIC_FILL) {
    if (rules.length >= 4 || skills.has(id)) continue;
    if (take(id)) rules.push({ slot: Math.max(-1, ...rules.map((r) => r.slot)) + 1, skill: id, when: { kind: 'ready' } });
  }
  let ult: IdleBuild['ult'];
  const wantUlt = useOverride ? (override as TacticOverride).ult : preset.ult;
  if (wantUlt && take(wantUlt.skill)) ult = wantUlt;
  const special = pathId === 'tuyet_thuc';
  // Kiếm Ý (HUD): tài nguyên của công pháp Lạc Kiếm Quyết (methods.json `resource`), chỉ để vẽ, không đổi sát thương
  const kiemY = pathId === 'kiem_tu' ? METHODS.find((m) => m.resource?.id === 'kiem_y')?.resource : undefined;
  const basic = special ? TAM_ANH_KIEM : idleBasicFrom(SKILL.get('skl_phi_kiem'));
  return {
    id: `${pathId}@${level}`,
    path: pathId,
    stats: pathStats('items' in gear ? statBlockFromItems(level, gear.items, km) : refStatBlock(level, gear, km), pathId),
    basic,
    skills: [...skills.values()],
    tactics: rules,
    ...(ult ? { ult } : {}),
    ...(special ? { passive: { ...SAT_Y_TU_LOI } } : {}),
    ...(kiemY ? { resource: { id: kiemY.id, max: kiemY.max, gainBasic: kiemY.gain.basic ?? 0, decaySec: kiemY.decay.after } } : {}),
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

/** Quái triệu tập của Ải Chủ có cơ chế `summon`: quái thường đầu tiên của Ải, ở cấp Tầng đó. */
function summonRules(stage: IdleStageDef, tier: number, mechanics: { kind: string }[]): { summon?: IdleEnemy } {
  if (!mechanics.some((m) => m.kind === 'summon')) return {};
  const m = MONSTER.get(stage.waves[0]?.groups[0]?.enemy ?? '');
  return m ? { summon: idleEnemyFrom(m, stage.enemyLevel, stage.levelPerTier, stage.growth, tier) } : {};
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
    boss: { enrageSec: b.enrageSec, enrageRamp: b.enrageRamp, mechanics: b.mechanics, ...summonRules(stage, tier, b.mechanics) },
  };
}

/** Ải đầu của thang Tháp: Ải đầu tiên có cấp quái ≥ cấp vào Tháp (Trúc Cơ). */
const TOWER_BASE_IDX = Math.max(0, IDLE_STAGES.findIndex((x) => x.enemyLevel >= TOWER_MIN_LEVEL));

/** Trận một tầng Đạp Thiên Tháp: thang Ải theo `towerLadder`, tầng thường = một đợt thường, tầng 5 = đợt tinh anh, tầng 10 = Ải Chủ. */
export function towerBattle(floor: number): { sideB: { waves: IdleWave[]; boss?: IdleBossRules }; stage: IdleStageDef } | null {
  const { stageIdx, tier } = towerLadder(floor, IDLE_STAGES.length, TOWER_BASE_IDX);
  const stage = IDLE_STAGES[stageIdx];
  if (!stage) return null;
  const kind = towerFloorKind(floor);
  if (kind === 'boss') {
    const b = IDLE_BOSSES.find((x) => x.stage === stage.id);
    const m = b && MONSTER.get(b.enemy);
    if (!b || !m) return null;
    const en = idleEnemyFrom(m, stage.enemyLevel, stage.levelPerTier, stage.growth, tier);
    en.hp = Math.round(en.hp * b.hpMul);
    en.atk = Math.round(en.atk * b.atkMul);
    en.boss = true;
    return { stage, sideB: { waves: [{ groups: [{ enemy: en, count: 1, row: 'front', arriveSec: 2 }] }], boss: { enrageSec: b.enrageSec, enrageRamp: b.enrageRamp, mechanics: b.mechanics, ...summonRules(stage, tier, b.mechanics) } } };
  }
  const all = stageWaves(stage, tier);
  const wave = kind === 'elite' ? all.find((_, i) => stage.waves[i]?.elite) : all[towerWaveIdx(floor) % Math.max(1, all.filter((_, i) => !stage.waves[i]?.elite).length)];
  return wave ? { stage, sideB: { waves: [wave] } } : null;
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

/** Build chính thức của nhân vật từ trạng thái lưu (Pháp Lệnh người chơi nếu có, không thì mẫu hướng tu). */
export function buildOfState(st: IdleCharState): IdleBuild {
  const b = refBuild(st.path, st.level, { items: Object.values(st.items) }, st.km, st.tactics.length > 0 || st.ult ? { tactics: st.tactics, ult: st.ult } : undefined);
  const c = activeCompanionSim(st);
  return c ? { ...b, companion: c } : b;
}

/** Nửa cạnh sân chơi tay: lùi vào trong rìa Đài Thí Luyện (`STAGE_HALF`) để quái không sinh sát tường. */
export const ACTION_ARENA_HALF = STAGE_HALF - 6;

/**
 * Kế hoạch trận chơi tay (action mode, docs/handbook/action-mode.md) cho `build` ở (Ải, Tầng): `farm` = các đợt của Tầng (bầy quái),
 * `boss` = trận Ải Chủ của Tầng. null nếu Ải/Ải Chủ không tồn tại. Server dựng và gửi kèm token; client chạy `ActionSim` theo nó.
 */
export function actionPlan(build: IdleBuild, o: { mode: 'farm' | 'boss'; stage: string; tier: number; seed: number; low?: boolean }): ActionPlan | null {
  const stage = IDLE_STAGES.find((x) => x.id === o.stage);
  if (!stage) return null;
  const arena = { cx: STAGE_CENTER.x, cz: STAGE_CENTER.z, half: ACTION_ARENA_HALF };
  const base = { seed: o.seed, mode: o.mode, stage: stage.id, tier: o.tier, build, marks: IDLE_MARK_RULES, arena, ...(o.low ? { low: true } : {}) };
  if (o.mode === 'boss') {
    const sb = bossBattle(stage.id, o.tier);
    return sb ? makeActionPlan({ ...base, waves: sb.waves, boss: sb.boss }) : null;
  }
  return makeActionPlan({ ...base, waves: stageWaves(stage, o.tier) });
}

/** Phẩm chất/cường hóa của build tham chiếu Biển Quái (máu quái lính = một đòn thường của build này ở cấp quái của Tầng). */
export const HORDE_REF_GEAR: RefGear = { q: 2, plus: 0, bpLevel: 1 };

/**
 * Kế hoạch trận Biển Quái (`?play=horde`, docs/handbook/horde.md) cho `build` ở (Ải, Tầng): cùng dữ liệu đợt quái với `actionPlan`, quái thường thành
 * bầy quái lính, tinh anh thành ba đỉnh, Ải Chủ giữ nguyên. Server dựng ở `idle.action.start` với `horde: true` (H5); client chỉ dựng lại khi chạy mock/phòng thử.
 */
export function hordePlan(build: IdleBuild, o: { mode: 'farm' | 'boss'; stage: string; tier: number; seed: number; low?: boolean }): HordePlan | null {
  const stage = IDLE_STAGES.find((x) => x.id === o.stage);
  if (!stage) return null;
  const arena = { cx: STAGE_CENTER.x, cz: STAGE_CENTER.z, half: ACTION_ARENA_HALF };
  const sb = o.mode === 'boss' ? bossBattle(stage.id, o.tier) : null;
  if (o.mode === 'boss' && !sb) return null;
  const waves = sb ? sb.waves : stageWaves(stage, o.tier);
  // cấp tham chiếu = cấp quái đầu tiên của Tầng; hướng tu của build (không khai hoặc chưa có Pháp Lệnh mẫu thì Kiếm tu)
  const lv = Math.max(1, Math.round(waves[0]?.groups[0]?.enemy.level ?? stage.enemyLevel));
  const path = build.path && IDLE_TACTICS.some((t) => t.path === build.path) ? build.path : 'kiem_tu';
  const ref = refBuild(path, lv, HORDE_REF_GEAR);
  // bộ chiêu vùng theo hướng tu THẬT của build (hướng chưa có bộ chiêu bầy thì chiêu đi đường `reach` mặc định)
  const kit = HORDE_KITS.find((k) => k.path === build.path)?.skills;
  return makeHordePlan({ seed: o.seed, mode: o.mode, stage: stage.id, tier: o.tier, build, marks: IDLE_MARK_RULES, arena, ref, waves, ...(kit ? { kit } : {}), ...(sb ? { boss: sb.boss } : {}), ...(o.low ? { low: true } : {}) });
}
