// Kịch bản (cảnh + nhân vật + chiêu) của phòng tập: dựng một trận xác định ở client rồi cho `IdleStage` phát lại. Không gửi gì lên server.
// Dùng lại `mockRun`/`mockLab`/`mockPvp` của game/idle/mock.ts; chỉ Tháp cần dựng riêng (ghép `towerBattle` với build tham chiếu).
import { simulateBattle, type IdleBattleInput } from '@dtl/shared';
import type { IdleStage } from '../idle/stage';
import type { IdleRun } from '../idle/mock';
import type { ReplayConfig } from '../idle/replay';

export type DvArena = 'dummy' | 'stage' | 'boss' | 'tower' | 'pvp';
export const DV_ARENAS: readonly DvArena[] = ['dummy', 'stage', 'boss', 'tower', 'pvp'];
export type DvPath = 'kiem_tu' | 'tuyet_thuc';
export const DV_PATHS: readonly DvPath[] = ['kiem_tu', 'tuyet_thuc'];

export interface Scenario {
  arena: DvArena;
  path: DvPath;
  level: number;
  /** Chiêu thử (chỉ đấu trường `dummy`); '' = mặc định. */
  skill: string;
  dummies: number;
  stage: string;
  tier: number;
  floor: number;
  seed: number;
}

export const DEFAULT_SCENARIO: Scenario = { arena: 'dummy', path: 'kiem_tu', level: 60, skill: '', dummies: 1, stage: 'ai_nk_1', tier: 10, floor: 5, seed: 1 };

/** Cấp tối đa cho thanh chọn (cấp nhân vật mẫu). */
export const DV_LEVEL_MAX = 100;

export interface DvCatalog {
  stages: { id: string; tiers: number }[];
  /** Tầng có Ải Chủ theo từng Ải. */
  bossTiers: Record<string, number[]>;
}

export async function loadCatalog(): Promise<DvCatalog> {
  const idle = await import('@dtl/content/idle');
  const bossTiers: Record<string, number[]> = {};
  for (const b of idle.IDLE_BOSSES) (bossTiers[b.stage] ??= []).push(b.tier);
  return { stages: idle.IDLE_STAGES.map((s) => ({ id: s.id, tiers: s.tiers })), bossTiers };
}

/** Id chiêu thử được của hướng tu ở cấp đã chọn. */
export async function skillIds(path: DvPath, level: number): Promise<string[]> {
  const ib = await import('@dtl/content/idle-build');
  return [...ib.idleSkillPool(path, level).keys()];
}

/** Trận một tầng Đạp Thiên Tháp với build tham chiếu (không có trong mock.ts). */
async function mockTower(s: Scenario): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const tb = ib.towerBattle(s.floor);
  if (!tb) throw new Error(`Tháp tầng ${s.floor} không dựng được`);
  const build = ib.refBuild(s.path, s.level, { q: 2, plus: 0, bpLevel: 1 });
  const boss = !!tb.sideB.boss;
  const input: IdleBattleInput = { seed: s.seed, sideA: build, sideB: tb.sideB, marks: ib.IDLE_MARK_RULES, maxSec: boss ? 120 : 90 };
  const result = simulateBattle(input);
  const hpById: Record<string, number> = {};
  const bossIds = new Set<string>();
  for (const w of tb.sideB.waves) {
    for (const g of w.groups) {
      hpById[g.enemy.id] = g.enemy.hp;
      if (g.enemy.boss) bossIds.add(g.enemy.id);
    }
  }
  const ultIds = new Set<string>();
  if (build.ult) ultIds.add(build.ult.skill);
  for (const k of build.skills) if (k.ult) ultIds.add(k.id);
  const kind = boss ? 'boss' : 'arena';
  const cfg: ReplayConfig = { kind, hpA: build.stats.hp, hpById, hpFallback: 100, bossIds, ultIds };
  return { kind, build, result, cfg, stage: tb.stage.id, path: s.path, ...(boss ? { hold: true } : {}), label: `Tháp · tầng ${s.floor}` };
}

/** Dựng các lượt phát của kịch bản (Luận Đạo có hai lượt). */
export async function buildRuns(s: Scenario): Promise<IdleRun[]> {
  const mock = await import('../idle/mock');
  switch (s.arena) {
    case 'dummy':
      return [await mock.mockLab({ path: s.path, level: s.level, ...(s.skill ? { skill: s.skill } : {}), dummies: s.dummies, stage: s.stage, seed: s.seed })];
    case 'stage':
      return [await mock.mockRun({ path: s.path, level: s.level, stage: s.stage, tier: s.tier, seed: s.seed })];
    case 'boss':
      return [await mock.mockLab({ path: s.path, level: s.level, boss: true, stage: s.stage, tier: s.tier, seed: s.seed })];
    case 'tower':
      return [await mockTower(s)];
    case 'pvp': {
      const feed = await import('../idle/feed');
      return feed.runsFromPvp(await mock.mockPvp({ seed: s.seed, level: s.level }));
    }
  }
}

/** Giữ kịch bản hiện tại và đẩy nó lên sân khấu; `stage.next` lặp lại đúng kịch bản (lượt đầu với Luận Đạo). */
export class Scene {
  s: Scenario = { ...DEFAULT_SCENARIO };
  error = '';
  private readonly subs = new Set<() => void>();

  constructor(private readonly stage: IdleStage) {}

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  /** Đổi tham số rồi dựng lại trận. Lỗi (ví dụ Tầng không có Ải Chủ) giữ trận cũ và hiện thông báo. */
  async set(p: Partial<Scenario>): Promise<void> {
    this.s = { ...this.s, ...p };
    await this.apply();
  }

  async apply(): Promise<void> {
    try {
      const runs = await buildRuns(this.s);
      const [first, ...rest] = runs;
      if (!first) return;
      const snap = { ...this.s };
      this.stage.next = async () => (await buildRuns(snap))[0]!;
      this.stage.start(first, rest);
      this.error = '';
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
    for (const f of this.subs) f();
  }
}
