// Đấu trường Chơi tay của Diễn Võ Trường (Đ3): chạy `ActionStage` thật với kế hoạch cục bộ (`localPlan`, như `?idle=mock&play=action`) và các núm dev.
// CHỈ ở client và chỉ bản dev: không gửi gì lên server, không đổi luật xác định ở packages/shared. Núm chạm vào mô phỏng đi qua móc `ActionStage.devPre`
// (gọi trước mỗi bước 30 Hz) và đọc/ghi trường nội bộ của `ActionSim` qua `SimGuts` (chỉ phòng tập dùng; game thật không bao giờ gọi).
import type { ActionPlan, ActionSim } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import type { ActionStage } from '../action/actionStage';
import { actionStore } from '../action/actionStore';
import type { DvLive } from './status';
import { dvModelOf, dvPathOf, type Scenario } from './scene';

/** Phần nội bộ của `ActionSim` mà núm dev chạm tới (trường `private` của TypeScript vẫn có ở runtime). */
interface SimGuts {
  player: { hp: number; hpMax: number; mp: number; mpMax: number; alive: boolean; readyAt: Map<string, number> };
  pending: { wave: number }[];
  curWave: number;
  kill(e: unknown): void;
  /** Chỉ có ở `HordeSim` (Biển Quái): bầy quái lính. */
  field?: { hi: number; alive: Uint8Array; kill(i: number): void };
  sum: { kills: number };
}
const guts = (sim: ActionSim): SimGuts => sim as unknown as SimGuts;

/** Bất tử: giữ máu mình đầy (gọi mỗi bước, trước khi quái đánh). */
export function healMe(sim: ActionSim): void {
  const p = guts(sim).player;
  if (p.alive) p.hp = p.hpMax;
}

/** Hồi chiêu tức thì: xóa mọi mốc hồi chiêu và nạp đầy linh lực. */
export function resetCd(sim: ActionSim): void {
  const p = guts(sim).player;
  p.readyAt.clear();
  p.mp = p.mpMax;
}

/** Hạ mọi quái đang sống trên sân (đi qua `kill` của mô phỏng: đếm số giết, cue chết, Ải Chủ chết là thắng). Trả số con đã hạ. */
export function killAll(sim: ActionSim): number {
  const g = guts(sim);
  let n = 0;
  for (const e of sim.ents) {
    if (e.team !== 1 || !e.alive || !e.visible) continue;
    g.kill(e);
    n++;
  }
  // Biển Quái: hạ cả quái lính đang trên sân (lớp vẽ tự cho chúng tan mực vì không có sự kiện)
  const fl = g.field;
  if (fl) {
    for (let i = fl.hi - 1; i >= 0; i--) {
      if (!fl.alive[i]) continue;
      fl.kill(i);
      g.sum.kills++;
      n++;
    }
  }
  return n;
}

/** Qua đợt: bỏ quái chờ sinh của đợt hiện tại rồi hạ hết quái trên sân; mô phỏng tự mở đợt kế (hoặc kết thúc ở đợt cuối). */
export function skipWave(sim: ActionSim): number {
  const g = guts(sim);
  g.pending = g.pending.filter((p) => p.wave !== g.curWave);
  return killAll(sim);
}

/** Mật độ quái: nhân số con mỗi nhóm và trần quái sống cùng lúc (tối thiểu 1). */
export function densify(plan: ActionPlan, mul: number): ActionPlan {
  if (mul === 1) return plan;
  const m = Math.max(0.1, mul);
  return {
    ...plan,
    aliveMax: Math.max(1, Math.round(plan.aliveMax * m)),
    waves: plan.waves.map((w) => ({ ...w, groups: w.groups.map((g) => ({ ...g, count: Math.max(1, Math.round(g.count * m)) })) })),
  };
}

/** Bắt đầu từ đợt `from` (1 = đủ trận); kẹp trong số đợt có. */
export function jumpWave(plan: ActionPlan, from: number): ActionPlan {
  const i = Math.max(0, Math.min(plan.waves.length - 1, Math.floor(from) - 1));
  return i === 0 ? plan : { ...plan, waves: plan.waves.slice(i) };
}

export const DV_DENSITY = [0.5, 1, 2, 3] as const;

export interface DvActKnobs {
  /** Khóa máu mình (không chết). */
  immortal: boolean;
  /** Hồi chiêu tức thì (mỗi bước) + đầy linh lực. */
  instantCd: boolean;
  /** Tự lái (AI chạy né vạch, áp sát): xem trận không cần bấm. */
  autopilot: boolean;
  /** Mật độ quái (nhân số con), dựng lại trận. */
  density: number;
  /** Bắt đầu từ đợt (1 = đủ), dựng lại trận. */
  fromWave: number;
  /** Biển Quái (H2): trận bầy quái lính `hordePlan()` thay trận chơi tay thường, dựng lại trận. */
  horde: boolean;
}

/**
 * Mốc thử Biển Quái (H7, chơi thử G2): cùng hàng với bảng `pnpm idle:balance --horde` (`packages/content/src/idleHordeBalance.ts`).
 * Bấm một mốc = đặt Ải / Tầng / cấp của kịch bản rồi dựng lại trận (build tham chiếu của cấp đó, không phải đồ của người chơi).
 */
export const DV_HORDE_PRESETS = [
  { id: 'new', stage: 'ai_nk_1', tier: 1, level: 1 },
  { id: 'mid', stage: 'ai_kd_1', tier: 10, level: 22 },
  { id: 'high', stage: 'ai_ds_2', tier: 20, level: 50 },
] as const;

export const DEFAULT_KNOBS: DvActKnobs = { immortal: false, instantCd: false, autopilot: false, density: 1, fromWave: 1, horde: false };

/** Bộ điều khiển đấu trường Chơi tay: dựng kế hoạch theo kịch bản + núm, gắn móc dev vào `ActionStage`. */
export class DvAction {
  knobs: DvActKnobs = { ...DEFAULT_KNOBS, horde: FLAGS.horde };
  /** Kịch bản của trận đang chạy (trận kế dựng lại đúng kịch bản này: cùng hạt giống thì cùng trận). */
  private cur: Scenario | null = null;
  private queue: ((sim: ActionSim) => void)[] = [];
  private readonly subs = new Set<() => void>();
  /** Phòng di chuyển (DV2-2c, `locomotion.ts`): gọi trước MỖI bước mô phỏng sau núm (kéo về giữa sân, giấu/giữ quái, bất tử của kịch bản); null = không lái. */
  drive: ((sim: ActionSim) => void) | null = null;

  constructor(
    readonly stage: ActionStage,
    private readonly planOf: (s: Scenario, horde: boolean) => Promise<ActionPlan> = defaultPlan,
  ) {
    stage.devPre = (sim) => this.pre(sim);
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  private pre(sim: ActionSim): void {
    const q = this.queue;
    this.queue = [];
    for (const f of q) f(sim);
    if (this.knobs.immortal) healMe(sim);
    if (this.knobs.instantCd) resetCd(sim);
    this.drive?.(sim);
  }

  /** Kế hoạch của kịch bản sau khi áp núm mật độ / nhảy đợt. */
  async plan(s: Scenario): Promise<ActionPlan> {
    return jumpWave(densify(await this.planOf(s, this.knobs.horde), this.knobs.density), this.knobs.fromWave);
  }

  /** Dựng trận theo kịch bản (Scene gọi khi đổi tham số) và cho trận kế lặp lại kịch bản này. */
  async load(s: Scenario): Promise<void> {
    const plan = await this.plan(s);
    this.cur = s;
    this.stage.start(plan, { path: dvPathOf(s.path) });
    this.stage.next = async () => (this.cur ? this.plan(this.cur) : null);
    this.stage.autopilotOn = this.knobs.autopilot;
    this.emit();
  }

  /** Dựng lại trận hiện tại (Phát lại / đổi mật độ, đợt). */
  async restart(): Promise<void> {
    if (this.cur) await this.load(this.cur);
  }

  set(p: Partial<DvActKnobs>): void {
    const rebuild =
      (p.density !== undefined && p.density !== this.knobs.density) || (p.fromWave !== undefined && p.fromWave !== this.knobs.fromWave) || (p.horde !== undefined && p.horde !== this.knobs.horde);
    this.knobs = { ...this.knobs, ...p };
    this.stage.autopilotOn = this.knobs.autopilot;
    this.emit();
    if (rebuild) void this.restart();
  }

  /** Chạy ở bước mô phỏng kế (đồng bộ với `ActionSim.step`; đang dừng thì chờ tới khi bước). */
  private next(f: (sim: ActionSim) => void): void {
    this.queue.push(f);
  }
  killAll(): void {
    this.next((sim) => void killAll(sim));
  }
  skipWave(): void {
    this.next((sim) => void skipWave(sim));
  }
  resetCd(): void {
    this.next(resetCd);
  }

  get auto(): boolean {
    return actionStore.auto();
  }
  /** Công tắc Tự động của HUD (chỉ kho trạng thái; không ghi Thiết Lập đã lưu). */
  setAuto(on: boolean): void {
    actionStore.setAuto(on);
    this.emit();
  }

  live(): DvLive {
    const sim = this.stage.src.sim;
    return { ended: sim.ended, winner: sim.winner, time: sim.time };
  }

  /** Đợt hiện tại / tổng số đợt, quái sống, số giết (dòng phụ của nhóm Chơi tay). */
  info(): { wave: number; waves: number; alive: number; kills: number; total: number } {
    const sim = this.stage.src.sim;
    // tổng lấy từ `report` (Biển Quái: `hordeTotals`, gồm quái lính; `summary.total` chỉ đếm tinh anh)
    const r = this.stage.report();
    return { wave: sim.wave, waves: sim.waveCount, alive: sim.aliveFoes(), kills: r.kills, total: r.total };
  }

  /** Dòng phụ Biển Quái (H7): giây, quái lính sống / đỉnh, máu thấp nhất; null khi trận không phải Biển Quái. */
  hordeInfo(): { sec: number; minions: number; peak: number; hp: number } | null {
    const r = this.stage.report();
    return r.horde ? { sec: Math.round(r.sec), minions: r.minions, peak: r.peakMinions, hp: r.hpMinPct } : null;
  }

  dispose(): void {
    this.stage.devPre = null;
    this.stage.autopilotOn = false;
  }
}

async function defaultPlan(s: Scenario, horde: boolean): Promise<ActionPlan> {
  const { localPlan } = await import('../action/actionStage');
  return localPlan({ path: dvPathOf(s.path), ...(dvModelOf(s.path) ? { model: dvModelOf(s.path) } : {}), level: s.level, stage: s.stage, tier: s.tier, boss: s.actBoss, seed: s.seed, horde });
}
