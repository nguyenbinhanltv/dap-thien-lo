// Dựng trận THỬ chạy cục bộ ở client để trình phát có gì mà phát (trước khi server P4 của -333 có IdleService).
// CHỈ để HIỂN THỊ: kết quả này không phải kết quả chính thức, không ghi gì lên server. Nạp lười để bundle chính không phình
// (`@dtl/content/idle-build` kéo theo cả bộ dữ liệu idle).
import { simulateBattle, type IdleBattleInput, type IdleBattleResult, type IdleBuild } from '@dtl/shared';
import type { ReplayConfig } from './replay';
import type { StageKind } from './stageLayout';

export interface MockOpts {
  path?: 'kiem_tu' | 'the_tu';
  /** Cấp nhân vật mẫu. */
  level?: number;
  /** id Ải (`stages.json`). */
  stage?: string;
  tier?: number;
  /** Đánh Ải Chủ của Ải đó ở Tầng `tier`. */
  boss?: boolean;
  seed?: number;
}

export interface IdleRun {
  kind: StageKind;
  build: IdleBuild;
  result: IdleBattleResult;
  cfg: ReplayConfig;
  /** Nhãn hiển thị cho HUD thử. */
  label: string;
  /** Số thứ tự trận do server gán (`IdleBattleMsg.id`); trận thử không có. */
  battleId?: number;
}

/** Mô phỏng một trận Thí Luyện/Ải Chủ bằng build tham chiếu của `idle:balance`. */
export async function mockRun(o: MockOpts = {}): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const path = o.path ?? 'kiem_tu';
  const level = o.level ?? 8;
  const stageId = o.stage ?? 'ai_nk_1';
  const tier = o.tier ?? (o.boss ? 10 : 1);
  const build = ib.refBuild(path, level, { q: 2, plus: 0, bpLevel: 1 });
  const stage = ib.stageById(stageId);
  const bb = o.boss ? ib.bossBattle(stageId, tier) : null;
  const sideB: IdleBattleInput['sideB'] = bb ?? { waves: ib.stageWaves(stage, tier) };
  const input: IdleBattleInput = { seed: o.seed ?? 1, sideA: build, sideB, marks: ib.IDLE_MARK_RULES, maxSec: o.boss ? 120 : 90 };
  const result = simulateBattle(input);
  const hpById: Record<string, number> = {};
  const bossIds = new Set<string>();
  for (const w of sideB.waves ?? []) {
    for (const g of w.groups) {
      hpById[g.enemy.id] = g.enemy.hp;
      if (g.enemy.boss) bossIds.add(g.enemy.id);
    }
  }
  if (bb?.boss.summon) hpById[bb.boss.summon.id] = bb.boss.summon.hp;
  const ultIds = new Set<string>();
  if (build.ult) ultIds.add(build.ult.skill);
  for (const s of build.skills) if (s.ult) ultIds.add(s.id);
  const cfg: ReplayConfig = { kind: o.boss ? 'boss' : 'arena', hpA: build.stats.hp, hpById, hpFallback: 100, bossIds, ultIds };
  return { kind: cfg.kind, build, result, cfg, label: `${stageId} · ${o.boss ? 'Ải Chủ' : 'Tầng'} ${tier}` };
}
