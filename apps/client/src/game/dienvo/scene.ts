// Kịch bản (cảnh + nhân vật + chiêu) của phòng tập: dựng một trận xác định ở client rồi cho `IdleStage` phát lại. Không gửi gì lên server.
// Dùng lại `mockRun`/`mockLab`/`mockPvp` của game/idle/mock.ts; chỉ Tháp cần dựng riêng (ghép `towerBattle` với build tham chiếu).
import { IDLE_LT_MODEL, simulateBattle, idleEnemyFrom, type IdleBattleInput, type IdleBuild, type IdleEnemy, type IdleBossRules, type IdleWave } from '@dtl/shared';
import { GLOSSARY, MONSTER, MONSTERS, t } from '@dtl/content';
import type { IdleStage } from '../idle/stage';
import type { IdleRun } from '../idle/mock';
import type { ReplayConfig } from '../idle/replay';

/** `action` = Chơi tay (Đ3): sân khấu `ActionStage` thật với kế hoạch cục bộ; đổi giữa nó và các đấu trường phát lại thì tải lại trang (`?play=action`). */
export type DvArena = 'dummy' | 'stage' | 'monster' | 'boss' | 'tower' | 'pvp' | 'action';
export const DV_ARENAS: readonly DvArena[] = ['dummy', 'stage', 'monster', 'boss', 'tower', 'pvp', 'action'];
/**
 * Nhân vật soi ở phòng tập (khóa URL `path`, `opp`): Kiếm tu hoặc model Lâm Thồn. Từ 08/12 Lâm Thồn chỉ là model: lối chơi (build, chiêu, Pháp Lệnh)
 * luôn là hướng `kiem_tu` (`dvPathOf`), model đi theo build (`IdleBuild.model`, `dvBuild`).
 */
export type DvPath = 'kiem_tu' | 'lam_thon';
export const DV_PATHS: readonly DvPath[] = ['kiem_tu', 'lam_thon'];
/** Hướng tu (lối chơi) của nhân vật soi: luôn `kiem_tu`. */
export const dvPathOf = (_p: DvPath): string => 'kiem_tu';
/** Model nhân vật của nhân vật soi (`lam_thon`; Kiếm tu = không có). */
export const dvModelOf = (p: DvPath): typeof IDLE_LT_MODEL | undefined => (p === IDLE_LT_MODEL ? IDLE_LT_MODEL : undefined);
/** Giá trị URL/đối số → nhân vật soi (lạ = Kiếm tu). */
export const asDvPath = (v: string | null | undefined): DvPath => (v === IDLE_LT_MODEL ? IDLE_LT_MODEL : 'kiem_tu');
/** Build tham chiếu của nhân vật soi ở cấp `level` (build Kiếm tu, gắn model). */
export function dvBuild(ib: typeof import('@dtl/content/idle-build'), p: DvPath, level: number): IdleBuild {
  const b = ib.refBuild(dvPathOf(p), level, { q: 2, plus: 0, bpLevel: 1 });
  const m = dvModelOf(p);
  return m ? { ...b, model: m } : b;
}

export interface Scenario {
  arena: DvArena;
  path: DvPath;
  level: number;
  /** Chiêu thử (đấu trường trong `DV_SKILL_ARENAS`: ép phe ta chỉ còn chiêu này); '' = mặc định. */
  skill: string;
  dummies: number;
  stage: string;
  tier: number;
  floor: number;
  seed: number;
  /** Đấu trường `monster`: id quái (monsters.json), số lượng, hàng, quái đánh trả (hiện vạch báo), khóa máu (không chết). */
  monster: string;
  count: number;
  row: 'front' | 'back';
  hostile: boolean;
  hpLock: boolean;
  /** Đấu trường `boss`: chỉ phát cơ chế thứ n của Ải Chủ (kích hoạt ngay từ đầu trận); -1 = đủ như thật. */
  mech: number;
  /** Đấu trường `action` (Chơi tay): trận Ải Chủ thay vì cày Tầng (URL `boss=1`). */
  actBoss: boolean;
  /** Đấu trường `pvp` (Luận Đạo): hướng tu đối thủ, đối thủ là Phân Ảnh (tô mờ), bắt đầu từ lượt 1 hay nhảy thẳng lượt 2. */
  oppPath: DvPath;
  ghost: boolean;
  round: 1 | 2;
}

export const DEFAULT_SCENARIO: Scenario = {
  arena: 'dummy',
  path: 'kiem_tu',
  level: 60,
  skill: '',
  dummies: 1,
  stage: 'ai_nk_1',
  tier: 10,
  floor: 5,
  seed: 1,
  monster: 'mon_soi_xam',
  count: 3,
  row: 'front',
  hostile: false,
  hpLock: true,
  mech: -1,
  actBoss: false,
  oppPath: 'kiem_tu',
  ghost: true,
  round: 1,
};

/** Cấp tối đa cho thanh chọn (cấp nhân vật mẫu). */
export const DV_LEVEL_MAX = 100;

/** Đấu trường áp chiêu thử (UI hiện ô Chiêu ở đúng các đấu trường này); Thí Luyện/Tháp/Luận Đạo dùng build tham chiếu nên không ép chiêu ẩn. */
export const DV_SKILL_ARENAS: readonly DvArena[] = ['dummy', 'monster', 'boss'];
export const usesSkill = (a: DvArena): boolean => DV_SKILL_ARENAS.includes(a);

const clampInt = (v: string | null, lo: number, hi: number, d: number): number => {
  const n = Math.round(Number(v));
  return v === null || v === '' || !Number.isFinite(n) ? d : Math.max(lo, Math.min(hi, n));
};

const bool01 = (v: string | null, d: boolean): boolean => (v === '1' ? true : v === '0' ? false : d);

/**
 * Kịch bản ban đầu theo URL, khớp với trận đầu mà `frameLoop.ts` (`labOpts` → `mockLab`) đã dựng: `?path=`, `?level=`, `?lab=<chiêu>|boss|dienvo`,
 * `?dummies=`, `?stage=`, `?tier=`, `?seed=`. `lab=boss` = đấu trường Ải Chủ; còn lại là Hình nộm.
 * Đ2 (Chia sẻ kịch bản): thêm `?arena=`, `?skill=`, `?floor=`, `?monster=`, `?count=`, `?row=`, `?hostile=0|1`, `?hplock=0|1`, `?mech=` (xem `scenarioToQuery`).
 */
export function scenarioFromQuery(search: string): Scenario {
  const q = new URLSearchParams(search);
  const lab = q.get('lab') ?? '';
  const arenaQ = q.get('arena') as DvArena | null;
  const arena: DvArena = arenaQ && DV_ARENAS.includes(arenaQ) ? arenaQ : q.get('play') === 'action' ? 'action' : lab === 'boss' ? 'boss' : 'dummy';
  const d = DEFAULT_SCENARIO;
  return {
    ...d,
    arena,
    path: asDvPath(q.get('path')),
    level: clampInt(q.get('level'), 1, DV_LEVEL_MAX, d.level),
    skill: q.get('skill') ?? (lab !== 'boss' && lab !== 'dienvo' ? lab : ''),
    dummies: clampInt(q.get('dummies'), 1, 5, d.dummies),
    stage: q.get('stage') || d.stage,
    tier: clampInt(q.get('tier'), 1, 999, d.tier),
    floor: clampInt(q.get('floor'), 1, 300, d.floor),
    seed: clampInt(q.get('seed'), 1, 2 ** 31 - 1, d.seed),
    monster: q.get('monster') || d.monster,
    count: clampInt(q.get('count'), 1, 8, d.count),
    row: q.get('row') === 'back' ? 'back' : q.get('row') === 'front' ? 'front' : d.row,
    hostile: bool01(q.get('hostile'), d.hostile),
    hpLock: bool01(q.get('hplock'), d.hpLock),
    mech: clampInt(q.get('mech'), -1, 20, d.mech),
    actBoss: bool01(q.get('boss'), d.actBoss),
    oppPath: q.has('opp') ? asDvPath(q.get('opp')) : d.oppPath,
    ghost: bool01(q.get('ghost'), d.ghost),
    round: q.get('round') === '2' ? 2 : 1,
  };
}

/** Khóa URL thuộc kịch bản (`shareUrl` thay hết các khóa này, giữ nguyên tham số khác như `renderer`, `chr`, `fxq`, `auto`). */
export const SCENARIO_KEYS = ['arena', 'lab', 'play', 'path', 'level', 'skill', 'dummies', 'stage', 'tier', 'floor', 'seed', 'monster', 'count', 'row', 'hostile', 'hplock', 'mech', 'boss', 'opp', 'ghost', 'round'] as const;

/**
 * Kịch bản → tham số URL (chỉ ghi trường khác mặc định, nên URL gọn và `scenarioFromQuery(scenarioToQuery(s))` trả đúng `s`).
 * Hình nộm/Ải Chủ ghi thêm `lab=` để trận đầu do `frameLoop.ts` dựng (`labOpts`) cũng đúng kịch bản.
 */
export function scenarioToQuery(s: Scenario): URLSearchParams {
  const q = new URLSearchParams();
  const d = DEFAULT_SCENARIO;
  q.set('arena', s.arena);
  if (s.arena === 'boss') q.set('lab', 'boss');
  else if (s.arena === 'dummy' && s.skill) q.set('lab', s.skill);
  else if (s.arena === 'action') q.set('play', 'action');
  const put = (k: string, v: string | number | boolean, dv: string | number | boolean): void => {
    if (v !== dv) q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  };
  put('path', s.path, d.path);
  put('level', s.level, d.level);
  put('skill', s.skill, d.skill);
  put('dummies', s.dummies, d.dummies);
  put('stage', s.stage, d.stage);
  put('tier', s.tier, d.tier);
  put('floor', s.floor, d.floor);
  put('seed', s.seed, d.seed);
  put('monster', s.monster, d.monster);
  put('count', s.count, d.count);
  put('row', s.row, d.row);
  put('hostile', s.hostile, d.hostile);
  put('hplock', s.hpLock, d.hpLock);
  put('mech', s.mech, d.mech);
  put('boss', s.actBoss, d.actBoss);
  put('opp', s.oppPath, d.oppPath);
  put('ghost', s.ghost, d.ghost);
  put('round', s.round, d.round);
  return q;
}

/** Khóa URL của chế độ Soi (DV2-0c, game/dienvo/field.ts): `field=soi|replay`, `sel=<loại>:<id>`, `owner=<hướng tu>`. URL kịch bản phát lại bỏ chúng. */
export const SOI_KEYS = ['field', 'sel', 'owner'] as const;

/** Đường dẫn trang quản trị Diễn Võ (entry riêng, chỉ bản dev; khớp `DIENVO_PATH` của base/flags.ts). */
export const DV_PAGE = '/dienvo';

/**
 * Đưa URL về trang `/dienvo`: bỏ tham số cũ của phòng tập trên trang game (`dienvo`, `lab=dienvo`; `dienvo=gm` thành `gm=1`), luôn `mute=1`.
 * Giữ các tham số còn lại.
 */
export function onDvPage(u: URL): URL {
  u.pathname = DV_PAGE;
  if (u.searchParams.get('dienvo') === 'gm') u.searchParams.set('gm', '1');
  u.searchParams.delete('dienvo');
  if (u.searchParams.get('lab') === 'dienvo') u.searchParams.delete('lab');
  u.searchParams.set('mute', '1');
  return u;
}

/** URL chia sẻ kịch bản: trang `/dienvo`, giữ tham số không thuộc kịch bản của `href` (renderer, model, đăng nhập thử…), luôn có `mute=1`. */
export function shareUrl(href: string, s: Scenario): string {
  const u = onDvPage(new URL(href));
  for (const k of [...SCENARIO_KEYS, ...SOI_KEYS]) u.searchParams.delete(k);
  for (const [k, v] of scenarioToQuery(s)) u.searchParams.set(k, v);
  u.hash = '';
  return u.toString();
}

/**
 * Trận đầu do `frameLoop.ts` dựng chỉ khớp kịch bản ở đấu trường Hình nộm (`mockLab` cùng tham số); đấu trường khác (URL chia sẻ có `?arena=`)
 * thì phòng tập dựng lại ngay khi gắn để trận đầu đúng kịch bản.
 */
export const needsApplyOnMount = (search: string, s: Scenario): boolean => new URLSearchParams(search).has('arena') && s.arena !== 'dummy';

const skillName = (id: string): string => t(`skill.${id}.name`);
const pathName = (p: DvPath): string => t(`dienvo.path.${p}`);
const stageLabel = (id: string): string => (GLOSSARY.idle as unknown as { stages: Record<string, string> }).stages[id] ?? id;

/** Nhãn trận đang phát (dòng `dienvo-run` của bảng): đấu trường · hướng tu · cấp · chi tiết (· chiêu thử ở Quái/Ải Chủ). */
export function runLabel(s: Scenario): string {
  const detail =
    s.arena === 'dummy'
      ? t('dienvo.run.dummy', { skill: s.skill ? skillName(s.skill) : t('dienvo.scene.skill_default'), n: s.dummies })
      : s.arena === 'monster'
        ? t('dienvo.run.monster', { mon: t(`mon.${s.monster}`), n: s.count })
        : s.arena === 'stage' || s.arena === 'boss'
          ? t('dienvo.run.stage', { stage: stageLabel(s.stage), tier: s.tier })
          : s.arena === 'tower'
            ? t('dienvo.run.tower', { n: s.floor })
            : s.arena === 'action'
              ? s.actBoss
                ? t('dienvo.run.action_boss', { stage: stageLabel(s.stage), tier: s.tier })
                : t('dienvo.run.stage', { stage: stageLabel(s.stage), tier: s.tier })
              : t('dienvo.run.pvp', { opp: pathName(s.oppPath), round: s.round });
  const skill = s.skill && s.arena !== 'dummy' && usesSkill(s.arena) ? skillName(s.skill) : '';
  return [t(`dienvo.arena.${s.arena}`), pathName(s.path), t('dienvo.run.level', { n: s.level }), detail, skill].filter(Boolean).join(' · ');
}

/** Bỏ chiêu thử không thuộc hướng tu/cấp hiện tại (đổi hướng tu hoặc hạ cấp): về chiêu mặc định. `dropped` = id chiêu bị bỏ ('' nếu không). */
export async function dropStaleSkill(s: Scenario): Promise<{ s: Scenario; dropped: string }> {
  if (!s.skill || (await skillIds(s.path, s.level)).includes(s.skill)) return { s, dropped: '' };
  return { s: { ...s, skill: '' }, dropped: s.skill };
}

/** Thông báo đọc được khi chiêu thử bị bỏ (tên chiêu, tên hướng tu thay vì id). */
export const droppedNotice = (skill: string, s: Scenario): string => t('dienvo.err.skill_dropped', { skill: skillName(skill), path: pathName(s.path), level: s.level });

export interface DvCatalog {
  stages: { id: string; tiers: number }[];
  /** Tầng có Ải Chủ theo từng Ải. */
  bossTiers: Record<string, number[]>;
  /** Cơ chế của Ải Chủ theo `Ải:Tầng` (để ép phát riêng từng cơ chế). */
  bossMechs: Record<string, { kind: string; atHpFrac?: number; atSec?: number }[]>;
  monsters: { id: string; boss: boolean; elite: boolean }[];
}

export async function loadCatalog(): Promise<DvCatalog> {
  const idle = await import('@dtl/content/idle');
  const bossTiers: Record<string, number[]> = {};
  const bossMechs: DvCatalog['bossMechs'] = {};
  for (const b of idle.IDLE_BOSSES) {
    (bossTiers[b.stage] ??= []).push(b.tier);
    bossMechs[`${b.stage}:${b.tier}`] = b.mechanics.map((m) => ({ kind: m.kind, ...(m.atHpFrac !== undefined ? { atHpFrac: m.atHpFrac } : {}), ...(m.atSec !== undefined ? { atSec: m.atSec } : {}) }));
  }
  return {
    stages: idle.IDLE_STAGES.map((s) => ({ id: s.id, tiers: s.tiers })),
    bossTiers,
    bossMechs,
    monsters: MONSTERS.map((m) => ({ id: m.id, boss: !!m.boss, elite: !!m.elite })),
  };
}

/** Id chiêu thử được của nhân vật ở cấp đã chọn (mọi nhân vật cùng bộ chiêu Kiếm tu). */
export async function skillIds(path: DvPath, level: number): Promise<string[]> {
  const ib = await import('@dtl/content/idle-build');
  return [...ib.idleSkillPool(dvPathOf(path), level).keys()];
}

type SideB = { waves: IdleWave[]; boss?: IdleBossRules };

/** Mô phỏng một trận với build + phe địch cho sẵn rồi gói thành `IdleRun` (hpById, bossIds, ultIds như `mock.ts`). */
function runFrom(build: IdleBuild, sideB: SideB, ib: typeof import('@dtl/content/idle-build'), o: { seed: number; maxSec: number; stage: string; path: DvPath; label: string; boss: boolean }): IdleRun {
  const input: IdleBattleInput = { seed: o.seed, sideA: build, sideB, marks: ib.IDLE_MARK_RULES, maxSec: o.maxSec };
  const result = simulateBattle(input);
  const hpById: Record<string, number> = {};
  const bossIds = new Set<string>();
  for (const w of sideB.waves) {
    for (const g of w.groups) {
      hpById[g.enemy.id] = g.enemy.hp;
      if (g.enemy.boss) bossIds.add(g.enemy.id);
    }
  }
  if (sideB.boss?.summon) hpById[sideB.boss.summon.id] = sideB.boss.summon.hp;
  const ultIds = new Set<string>();
  if (build.ult) ultIds.add(build.ult.skill);
  for (const k of build.skills) if (k.ult) ultIds.add(k.id);
  const kind = o.boss ? 'boss' : 'arena';
  const cfg: ReplayConfig = { kind, hpA: build.stats.hp, hpById, hpFallback: 100, bossIds, ultIds };
  return { kind, build, result, cfg, stage: o.stage, path: dvPathOf(o.path), ...(o.boss ? { hold: true } : {}), label: o.label };
}

/** Phe ta "trâu" (nhiều máu, giáp, đánh yếu) để trận kéo dài đủ thấy hết cơ chế của địch. */
const tanky = (b: IdleBuild): IdleBuild => ({ ...b, stats: { ...b.stats, hp: b.stats.hp * 60, def: b.stats.def * 4, atk: Math.max(1, Math.round(b.stats.atk * 0.004)) } });

/** Ép phe ta chỉ còn chiêu `skillId` (hồi chiêu ngắn, không tốn linh lực), như `mockLab`. */
function forceSkill(ib: typeof import('@dtl/content/idle-build'), build: IdleBuild, path: DvPath, level: number, skillId: string): IdleBuild {
  if (!skillId) return build;
  const sk = ib.idleSkillPool(dvPathOf(path), level).get(skillId);
  if (!sk) throw new Error(t('dienvo.err.skill', { skill: skillName(skillId), path: pathName(path), level }));
  return { ...build, skills: [{ ...sk, cd: Math.min(sk.cd, 4), mp: 0 }], tactics: sk.ult ? [] : [{ slot: 0, skill: sk.id, when: { kind: 'ready' } }], ult: sk.ult ? { skill: sk.id, when: { kind: 'ready' } } : undefined };
}

/** Đấu trường Quái: gọi quái bất kỳ từ dữ liệu. Khóa máu = máu vô hạn; không đánh trả = đóng băng (không vạch báo, không tấn công). */
async function mockMonster(s: Scenario): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const m = MONSTER.get(s.monster);
  if (!m) throw new Error(t('dienvo.err.monster', { id: s.monster }));
  const en: IdleEnemy = idleEnemyFrom(m, Math.max(1, s.level), 0, 1, 1);
  if (s.hpLock) en.hp = 1e9;
  if (!s.hostile) {
    en.atk = 0;
    en.attackCd = 99;
    delete en.special;
  }
  const base = forceSkill(ib, dvBuild(ib, s.path, s.level), s.path, s.level, s.skill);
  const build = s.hostile ? tanky(base) : base;
  const sideB: SideB = { waves: [{ groups: [{ enemy: en, count: s.count, row: s.row, arriveSec: 0.5 }] }] };
  return runFrom(build, sideB, ib, { seed: s.seed, maxSec: s.hostile ? 60 : 30, stage: s.stage, path: s.path, label: runLabel(s), boss: !!en.boss });
}

/** Ải Chủ thật; `mech` ≥ 0 thì chỉ giữ cơ chế đó và kích hoạt ngay (HP 99,9 % / giây 1) để xem riêng. */
async function mockBoss(s: Scenario): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const bb = ib.bossBattle(s.stage, s.tier);
  if (!bb) throw new Error(t('dienvo.err.no_boss', { stage: stageLabel(s.stage), tier: s.tier }));
  let boss = bb.boss;
  if (s.mech >= 0) {
    const mm = boss.mechanics[s.mech];
    if (!mm) throw new Error(t('dienvo.err.mech', { n: s.mech + 1 }));
    boss = { ...boss, mechanics: [{ ...mm, ...(mm.atHpFrac !== undefined ? { atHpFrac: 0.999 } : {}), ...(mm.atSec !== undefined ? { atSec: 1 } : {}) }] };
  }
  const build = tanky(forceSkill(ib, dvBuild(ib, s.path, s.level), s.path, s.level, s.skill));
  return runFrom(build, { waves: bb.waves, boss }, ib, { seed: s.seed, maxSec: 90, stage: s.stage, path: s.path, label: runLabel(s), boss: true });
}

/** Trận một tầng Đạp Thiên Tháp với build tham chiếu. */
async function mockTower(s: Scenario): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const tb = ib.towerBattle(s.floor);
  if (!tb) throw new Error(t('dienvo.err.tower', { n: s.floor }));
  const build = dvBuild(ib, s.path, s.level);
  return runFrom(build, tb.sideB, ib, { seed: s.seed, maxSec: tb.sideB.boss ? 120 : 90, stage: tb.stage.id, path: s.path, label: runLabel(s), boss: !!tb.sideB.boss });
}

/** Dựng các lượt phát của kịch bản (Luận Đạo có hai lượt). */
export async function buildRuns(s: Scenario): Promise<IdleRun[]> {
  const mock = await import('../idle/mock');
  switch (s.arena) {
    case 'dummy': {
      if (s.skill && !(await skillIds(s.path, s.level)).includes(s.skill)) throw new Error(t('dienvo.err.skill', { skill: skillName(s.skill), path: pathName(s.path), level: s.level }));
      const r = await mock.mockLab({ path: dvPathOf(s.path), ...(dvModelOf(s.path) ? { model: dvModelOf(s.path) } : {}), level: s.level, ...(s.skill ? { skill: s.skill } : {}), dummies: s.dummies, stage: s.stage, seed: s.seed });
      return [{ ...r, label: runLabel(s) }];
    }
    case 'stage':
      return [{ ...(await mock.mockRun({ path: dvPathOf(s.path), ...(dvModelOf(s.path) ? { model: dvModelOf(s.path) } : {}), level: s.level, stage: s.stage, tier: s.tier, seed: s.seed })), label: runLabel(s) }];
    case 'monster':
      return [await mockMonster(s)];
    case 'boss':
      return [await mockBoss(s)];
    case 'tower':
      return [await mockTower(s)];
    case 'pvp': {
      const feed = await import('../idle/feed');
      const runs = feed.runsFromPvp(await mock.mockPvp({ seed: s.seed, level: s.level, path: dvPathOf(s.path), model: dvModelOf(s.path), oppPath: dvPathOf(s.oppPath), oppModel: dvModelOf(s.oppPath), ghost: s.ghost }));
      // nhảy thẳng lượt 2 (đổi bên): bỏ lượt 1
      return s.round === 2 ? runs.slice(1) : runs;
    }
    case 'action':
      // Chơi tay không phát lại nhật ký: phòng tập dựng kế hoạch `ActionPlan` (game/dienvo/action.ts)
      throw new Error(t('dienvo.err.action'));
  }
}

/**
 * Giữ kịch bản hiện tại và đẩy nó lên sân khấu; `stage.next` lặp lại đúng kịch bản (lượt đầu với Luận Đạo).
 * `s` = kịch bản bảng đang hiện, `running` = kịch bản của trận đang phát (lỗi thì `s` quay về `running`, nên bảng luôn khớp sân khấu).
 */
export class Scene {
  s: Scenario;
  running: Scenario;
  error = '';
  /** Thông báo không phải lỗi (chiêu thử bị bỏ vì đổi hướng tu/hạ cấp). */
  notice = '';
  private readonly subs = new Set<() => void>();
  /** Lượt dựng mới nhất: kết quả của lượt cũ về muộn (kéo thanh cấp nhanh) bị bỏ. */
  private seq = 0;
  /** Gọi trước mỗi lần dựng trận lên sân khấu (DV2-0c: rời chế độ Soi sang Phát lại để trận kịch bản không bị Soi đè). */
  preApply: (() => void) | null = null;

  /** Đang ở sân khấu chơi tay (Đ3): chọn đấu trường phát lại thì tải lại trang, và ngược lại. */
  readonly actionMode: boolean;
  private readonly runner: ((s: Scenario) => Promise<void>) | null;
  private readonly navigate: (url: string) => void;

  constructor(
    private readonly stage: Pick<IdleStage, 'start' | 'next'> | null,
    init: Scenario = DEFAULT_SCENARIO,
    /** `runner`: dựng trận thay `buildRuns` (chơi tay: kế hoạch `ActionPlan`); `navigate`: tải trang khác (mặc định `location.assign`). */
    o: { action?: boolean; runner?: (s: Scenario) => Promise<void>; navigate?: (url: string) => void } = {},
  ) {
    this.s = { ...init };
    this.running = { ...init };
    this.actionMode = !!o.action;
    this.runner = o.runner ?? null;
    this.navigate = o.navigate ?? ((u) => location.assign(u));
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Nhãn trận đang phát (đổi mỗi khi dựng trận thành công). */
  label(): string {
    return runLabel(this.running);
  }

  /** Kiểm kịch bản ban đầu (từ URL) mà không dựng lại trận: bỏ chiêu không thuộc hướng tu/cấp. */
  async init(): Promise<void> {
    const v = await dropStaleSkill(this.s);
    if (!v.dropped) return;
    this.s = v.s;
    this.running = { ...this.running, skill: '' };
    this.notice = droppedNotice(v.dropped, this.s);
    this.emit();
  }

  /** Đổi tham số rồi dựng lại trận. Chiêu thử không thuộc hướng tu/cấp mới thì về mặc định (có thông báo). Lỗi giữ trận cũ, kịch bản cũ và hiện thông báo. */
  async set(p: Partial<Scenario>): Promise<void> {
    const want = { ...this.s, ...p };
    // hiện ngay giá trị mới trên bảng (thanh trượt không nhảy ngược trong lúc dựng)
    this.s = want;
    if ((want.arena === 'action') !== this.actionMode) {
      // đổi loại sân khấu (phát lại ↔ chơi tay) cần khởi tạo lại: tải trang với URL của kịch bản mới
      this.emit();
      this.navigate(shareUrl(location.href, want));
      return;
    }
    const v = await dropStaleSkill(want);
    if (this.s !== want) return; // đã có lần đổi mới hơn
    this.s = v.s;
    this.notice = v.dropped ? droppedNotice(v.dropped, this.s) : '';
    await this.apply();
  }

  async apply(): Promise<void> {
    const my = ++this.seq;
    const snap = { ...this.s };
    this.preApply?.();
    try {
      if (this.runner) {
        await this.runner(snap);
        if (my !== this.seq) return;
      } else {
        const runs = await buildRuns(snap);
        if (my !== this.seq) return;
        const [first, ...rest] = runs;
        if (!first || !this.stage) return;
        this.stage.next = async () => (await buildRuns(snap))[0]!;
        this.stage.start(first, rest);
      }
      this.running = snap;
      this.error = '';
    } catch (e) {
      if (my !== this.seq) return;
      this.error = e instanceof Error ? e.message : String(e);
      this.s = { ...this.running };
    }
    this.emit();
  }
}
