// Dựng trận THỬ chạy cục bộ ở client để trình phát có gì mà phát (trước khi server P4 của -333 có IdleService).
// CHỈ để HIỂN THỊ: kết quả này không phải kết quả chính thức, không ghi gì lên server. Nạp lười để bundle chính không phình
// (`@dtl/content/idle-build` kéo theo cả bộ dữ liệu idle).
import { simulateBattle, type IdleBattleInput, type IdleBattleResult, type IdleBuild, type PvpBattleMsg } from '@dtl/shared';
import type { ReplayConfig } from './replay';
import type { StageKind } from './stageLayout';

export interface MockOpts {
  /** Hướng tu của phe ta (id trong `paths.json`/`IDLE_PATHS`); mặc định Kiếm tu. */
  path?: string;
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
  /** id Ải (chọn nhạc nền); trận Luận Đạo không có. */
  stage?: string;
  /** Hướng tu của phe ta (chọn công pháp → màu vệt va/âm đòn trúng). */
  path?: string;
  /** Trận mà kết quả không được lộ trước khi phát xong (Ải Chủ, Tháp): UI giữ số cũ tới lúc đó (StageProbe.replaying). */
  hold?: boolean;
  /** Số thứ tự trận do server gán (`IdleBattleMsg.id`); trận thử không có. */
  battleId?: number;
  /** Trận Luận Đạo (một lượt): thông tin để dựng đối thủ và đọc kết quả theo phía mình. */
  pvp?: PvpRunInfo;
}

export interface PvpRunInfo {
  /** Lượt (từ 0) và tổng số lượt. */
  round: number;
  rounds: number;
  /** Lượt đổi bên: mình là phe B (idx 1), đối thủ là phe A (idx 0). */
  swapped: boolean;
  oppName: string;
  /** Cấp đối thủ (nametag cảnh giới của đối thủ, không lấy của mình). */
  oppLevel?: number;
  oppPath: string;
  oppGender: 'm' | 'f';
  ghost: boolean;
  /** Lượt cuối của trận? Và kết quả chung cuộc cho mình. */
  last: boolean;
  won: boolean;
}

/** Trận Luận Đạo THỬ (hai lượt đổi bên, Kiếm tu mình đấu Thể tu Phân Ảnh) để xem sân khấu khi chưa có server: `?pvp=1`. Chỉ hiển thị. */
export async function mockPvp(o: { seed?: number; level?: number } = {}): Promise<PvpBattleMsg> {
  const ib = await import('@dtl/content/idle-build');
  const lv = o.level ?? 16;
  const me = ib.refBuild('kiem_tu', lv, { q: 2, plus: 0, bpLevel: 1 });
  const foe = ib.refBuild('kiem_tu', lv, { q: 2, plus: 0, bpLevel: 1 });
  const seed = o.seed ?? 1;
  const r1 = simulateBattle({ seed, sideA: me, sideB: { build: foe }, marks: ib.IDLE_MARK_RULES });
  const r2 = simulateBattle({ seed: seed + 1, sideA: foe, sideB: { build: me }, marks: ib.IDLE_MARK_RULES });
  const round = (r: IdleBattleResult, swapped: boolean) => ({ swapped, winner: r.winner, seconds: r.seconds, stats: r.stats, entities: r.entities, events: r.events });
  return {
    matchId: `mock-${seed}`,
    rounds: [round(r1, false), round(r2, true)],
    won: r1.winner === 'A',
    ratingDelta: 0,
    rating: 1000,
    reward: {},
    opp: { id: -2, name: '', level: lv, path: 'kiem_tu', ghost: true, tier: 'so' },
    attemptsLeft: 0,
  } as unknown as PvpBattleMsg;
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
  return { kind: cfg.kind, build, result, cfg, stage: stageId, path, ...(o.boss ? { hold: true } : {}), label: `${stageId} · ${o.boss ? 'Ải Chủ' : 'Tầng'} ${tier}` };
}
