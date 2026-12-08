// Dựng trận THỬ chạy cục bộ ở client để trình phát có gì mà phát (trước khi server P4 của -333 có IdleService).
// CHỈ để HIỂN THỊ: kết quả này không phải kết quả chính thức, không ghi gì lên server. Nạp lười để bundle chính không phình
// (`@dtl/content/idle-build` kéo theo cả bộ dữ liệu idle).
import { IDLE_LT_MODEL, simulateBattle, type IdleBattleInput, type IdleBattleResult, type IdleBuild, type PvpBattleMsg } from '@dtl/shared';
import type { ReplayConfig } from './replay';
import type { StageKind } from './stageLayout';

export interface MockOpts {
  /** Hướng tu của phe ta (id trong `paths.json`/`IDLE_PATHS`); mặc định Kiếm tu. */
  path?: string;
  /** Model nhân vật (`lam_thon` = Lâm Thồn; chỉ là hình). */
  model?: string;
  /** Cấp nhân vật mẫu. */
  level?: number;
  /** id Ải (`stages.json`). */
  stage?: string;
  tier?: number;
  /** Đánh Ải Chủ của Ải đó ở Tầng `tier`. */
  boss?: boolean;
  /** Một tầng Đạp Thiên Tháp (thang Ải theo `towerLadder`; tầng 5 tinh anh, tầng 10 Ải Chủ): thay `stage`/`tier`/`boss`. Dùng cho công cụ đo (`?tower=<tầng>`). */
  tower?: number;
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
  /** Model nhân vật của phe ta (`kiem_tu` | `lam_thon`; chỉ là hình). Không có thì theo `build.model`, rồi hub idle. */
  model?: string;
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
  /** Model của đối thủ theo snapshot (`lam_thon` = Lâm Thồn; không có = Kiếm tu). */
  oppModel?: string;
  ghost: boolean;
  /** Lượt cuối của trận? Và kết quả chung cuộc cho mình. */
  last: boolean;
  won: boolean;
}

/** Trận Luận Đạo THỬ (hai lượt đổi bên, Kiếm tu mình đấu Thể tu Phân Ảnh) để xem sân khấu khi chưa có server: `?pvp=1`. Chỉ hiển thị. */
export async function mockPvp(o: { seed?: number; level?: number; path?: string; model?: string; oppPath?: string; oppModel?: string; ghost?: boolean } = {}): Promise<PvpBattleMsg> {
  const ib = await import('@dtl/content/idle-build');
  const lv = o.level ?? 16;
  const oppPath = o.oppPath ?? 'kiem_tu';
  const me0 = ib.refBuild(o.path ?? 'kiem_tu', lv, { q: 2, plus: 0, bpLevel: 1 });
  const me: IdleBuild = o.model === IDLE_LT_MODEL ? { ...me0, model: IDLE_LT_MODEL } : me0;
  const lt = o.oppModel === IDLE_LT_MODEL;
  const foe0 = ib.refBuild(oppPath, lv, { q: 2, plus: 0, bpLevel: 1 });
  const foe: IdleBuild = lt ? { ...foe0, model: IDLE_LT_MODEL } : foe0;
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
    opp: { id: -2, name: '', level: lv, path: oppPath, ...(lt ? { model: IDLE_LT_MODEL } : {}), ghost: o.ghost ?? true, tier: 'so' },
    attemptsLeft: 0,
  } as unknown as PvpBattleMsg;
}

/** Mô phỏng một trận Thí Luyện/Ải Chủ bằng build tham chiếu của `idle:balance`. */
export async function mockRun(o: MockOpts = {}): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const path = o.path ?? 'kiem_tu';
  const level = o.level ?? 8;
  const tb = o.tower !== undefined ? ib.towerBattle(o.tower) : null;
  if (o.tower !== undefined && !tb) throw new Error(`Tầng tháp ${o.tower} không có trận`);
  const stageId = tb?.stage.id ?? o.stage ?? 'ai_nk_1';
  const boss = o.boss || !!tb?.sideB.boss;
  const tier = o.tier ?? (boss ? 10 : 1);
  const ref = ib.refBuild(path, level, { q: 2, plus: 0, bpLevel: 1 });
  const build: IdleBuild = o.model === IDLE_LT_MODEL ? { ...ref, model: IDLE_LT_MODEL } : ref;
  const stage = ib.stageById(stageId);
  const bb = tb ? null : o.boss ? ib.bossBattle(stageId, tier) : null;
  const sideB: IdleBattleInput['sideB'] = tb ? tb.sideB : (bb ?? { waves: ib.stageWaves(stage, tier) });
  const input: IdleBattleInput = { seed: o.seed ?? 1, sideA: build, sideB, marks: ib.IDLE_MARK_RULES, maxSec: boss ? 120 : 90 };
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
  const tSummon = (tb?.sideB.boss as { summon?: { id: string; hp: number } } | undefined)?.summon;
  if (tSummon) hpById[tSummon.id] = tSummon.hp;
  const ultIds = new Set<string>();
  if (build.ult) ultIds.add(build.ult.skill);
  for (const s of build.skills) if (s.ult) ultIds.add(s.id);
  const cfg: ReplayConfig = { kind: boss ? 'boss' : 'arena', hpA: build.stats.hp, hpById, hpFallback: 100, bossIds, ultIds };
  return { kind: cfg.kind, build, result, cfg, stage: stageId, path, ...(boss ? { hold: true } : {}), label: tb ? `Tháp · tầng ${o.tower}` : `${stageId} · ${boss ? 'Ải Chủ' : 'Tầng'} ${tier}` };
}

export interface LabOpts {
  /** Hướng tu của phe ta (chỉ còn `kiem_tu`). */
  path?: string;
  /** Model nhân vật: `lam_thon` = Lâm Thồn (chỉ là hình, chiêu như Kiếm tu); mặc định Kiếm tu. */
  model?: string;
  /** Cấp nhân vật mẫu (mặc định mở hết chiêu). */
  level?: number;
  /** Chiêu cần thử (id trong `skills.json`/công pháp); ra liên tục theo hồi chiêu lên hình nộm. Bỏ trống + `boss`: xem Ải Chủ. */
  skill?: string;
  /** Số hình nộm đứng yên (1..5). */
  dummies?: number;
  /** Xem Ải Chủ của Ải `stage` ở Tầng `tier` (model, chiêu, vạch báo của boss); phe ta bị làm "trâu" để trận kéo dài. */
  boss?: boolean;
  stage?: string;
  tier?: number;
  seed?: number;
  /** Thời lượng trận (giây). */
  secs?: number;
}

/**
 * Phòng thử THUẦN CLIENT (W2c, thay `?vfxlab` cũ dựa SandboxSim): dựng một trận idle xác định rồi phát bằng sân khấu idle thật, nên VFX, clip, vạch báo,
 * số sát thương đi nguyên đường ống của game. Chỉ hiển thị: không gửi gì lên server, không ghi tiến trình.
 * - Chiêu: build tham chiếu của hướng tu với Pháp Lệnh ép chỉ còn chiêu `skill` (+ tuyệt chiêu nếu chiêu đó là ult), hình nộm đứng yên không đánh.
 * - Boss: Ải Chủ thật của Ải/Tầng, phe ta nhiều máu để trận đủ dài thấy hết cơ chế.
 */
export async function mockLab(o: LabOpts = {}): Promise<IdleRun> {
  const ib = await import('@dtl/content/idle-build');
  const path = 'kiem_tu';
  const level = o.level ?? 60;
  const stageId = o.stage ?? 'ai_nk_1';
  const tier = o.tier ?? 10;
  const stage = ib.stageById(stageId);
  let build: IdleBuild = ib.refBuild(path, level, { q: 2, plus: 0, bpLevel: 1 });
  if (o.model === IDLE_LT_MODEL) build = { ...build, model: IDLE_LT_MODEL };
  let sideB: IdleBattleInput['sideB'];
  const secs = o.secs ?? (o.boss ? 90 : 30);
  if (o.boss) {
    const bb = ib.bossBattle(stageId, tier);
    if (!bb) throw new Error(`Ải ${stageId} Tầng ${tier} không có Ải Chủ`);
    sideB = bb;
    build = { ...build, stats: { ...build.stats, hp: build.stats.hp * 60, def: build.stats.def * 4, atk: Math.max(1, Math.round(build.stats.atk * 0.004)) } };
  } else {
    const pool = ib.idleSkillPool(path, level);
    const sk = o.skill ? pool.get(o.skill) : undefined;
    if (o.skill && !sk) throw new Error(`chiêu ${o.skill} không có trong hướng ${path} ở cấp ${level}`);
    if (sk) {
      build = {
        ...build,
        // thử nghiệm: hồi chiêu ngắn, không tốn linh lực để chiêu lặp lại liên tục lên hình nộm
        skills: [{ ...sk, cd: Math.min(sk.cd, 4), mp: 0 }],
        tactics: sk.ult ? [] : [{ slot: 0, skill: sk.id, when: { kind: 'ready' } }],
        ult: sk.ult ? { skill: sk.id, when: { kind: 'ready' } } : undefined,
      };
    }
    const base = ib.stageWaves(stage, 1)[0]?.groups[0]?.enemy;
    if (!base) throw new Error(`Ải ${stageId} không có quái`);
    const n = Math.max(1, Math.min(5, o.dummies ?? 1));
    // hình nộm: máu rất lớn, không đánh (`atk ≤ 0`), hàng trước
    const dummy = { ...base, hp: 1e9, atk: 0, def: 0, attackCd: 99 };
    sideB = { waves: [{ groups: [{ enemy: dummy, count: n, row: 'front', arriveSec: 0.5 }] }] };
  }
  const result = simulateBattle({ seed: o.seed ?? 1, sideA: build, sideB, marks: ib.IDLE_MARK_RULES, maxSec: secs });
  const hpById: Record<string, number> = {};
  const bossIds = new Set<string>();
  for (const w of sideB.waves ?? []) {
    for (const g of w.groups) {
      hpById[g.enemy.id] = g.enemy.hp;
      if (g.enemy.boss) bossIds.add(g.enemy.id);
    }
  }
  if (o.boss && (sideB as { boss?: { summon?: { id: string; hp: number } } }).boss?.summon) {
    const sm = (sideB as { boss: { summon: { id: string; hp: number } } }).boss.summon;
    hpById[sm.id] = sm.hp;
  }
  const ultIds = new Set<string>();
  if (build.ult) ultIds.add(build.ult.skill);
  for (const s of build.skills) if (s.ult) ultIds.add(s.id);
  const kind = o.boss ? 'boss' : 'arena';
  const cfg: ReplayConfig = { kind, hpA: build.stats.hp, hpById, hpFallback: 100, bossIds, ultIds };
  return { kind, build, result, cfg, stage: stageId, path, label: o.boss ? `Lab · ${stageId} · Ải Chủ T${tier}` : `Lab · ${o.skill ?? 'mặc định'}` };
}
