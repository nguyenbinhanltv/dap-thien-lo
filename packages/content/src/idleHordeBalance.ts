// `pnpm idle:balance --horde`: cân bằng Biển Quái (docs/handbook/horde.md, mục H5) bằng `HordeSim` chạy không đầu với ba kiểu lái: đứng yên
// (chỉ tự động ra chiêu), tự lái `hordeAutopilot` và bot thả diều `hordeKite`. Đo thắng/thua, thời lượng, số quái lính sống cao nhất, máu thấp nhất,
// phần sát thương do tinh anh gây ra, rồi so thưởng mỗi giờ với chế độ chơi tay cùng Ải/Tầng theo ĐÚNG luật server
// (`actionFarmReward`, trần chu kỳ, `ACTION_RUNS_PER_HOUR`, thời lượng tối thiểu `hordeMinDurMs`).
import {
  ACTION_DT,
  ACTION_MAX_CYCLES,
  ACTION_RUNS_PER_HOUR,
  HordeSim,
  SEA_MAX_CYCLES,
  actionFarmReward,
  hashSeed,
  hordeAutopilot,
  hordeKite,
  hordeMinDurMs,
  hordeSchedule,
  hordeTotals,
  newCharState,
  type ActionInput,
  type HordePlan,
  type IdleBuild,
} from '@dtl/shared';
import { IDLE_STAGES } from './idle';
import { ACTION_GAP_SEC, actionRuns, idleCycle } from './idleActionBalance';
import { buildOfState, hordePlan, refBuild, type RefGear } from './idleBuild';

export type HordePilot = 'still' | 'auto' | 'kite';

const STILL: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };
const pilotOf = (p: HordePilot): ((sim: HordeSim) => ActionInput) => (p === 'auto' ? hordeAutopilot : p === 'kite' ? hordeKite : () => STILL);

export interface HordeRunStat {
  /** Tỉ lệ thắng (hết lính + hết tinh anh). */
  win: number;
  /** Thời lượng mô phỏng trung bình (giây) và nhanh nhất trong các trận thắng. */
  sec: number;
  fastestWin: number;
  /** Giây trung bình lúc thua (NaN nếu không thua). */
  loseAt: number;
  /** Tỉ lệ quái đã hạ trung bình. */
  killFrac: number;
  /** Máu thấp nhất trong trận (trung bình) và máu còn khi thắng. */
  minHp: number;
  hpEnd: number;
  /** Quái lính sống cùng lúc cao nhất (trung bình các trận) và cao nhất mọi trận. */
  peak: number;
  peakMax: number;
  /** Số quái lính sống trung bình trong 85% đầu trận. */
  meanAlive: number;
  /** Phần sát thương lên người chơi do tinh anh gây (0..1). */
  eliteDmg: number;
  /** Thời gian sống trung bình của một tinh anh (giây). */
  eliteLife: number;
  /** Thời lượng tối thiểu server chấp nhận cho trận thắng (giây). */
  minWin: number;
  /** Tổng quái của kế hoạch (lính + tinh anh). */
  total: number;
  /** Chu kỳ một trận ở client (giây): max(mô phỏng, tối thiểu theo số hạ) + nghỉ. */
  cycle: number;
}

/** Chạy `n` trận Biển Quái của `build` ở (Ải, Tầng) với kiểu lái `pilot`. */
export function hordeRuns(build: IdleBuild, stage: string, tier: number, n: number, tag: string, pilot: HordePilot, low = false): HordeRunStat {
  const drive = pilotOf(pilot);
  let wins = 0;
  let sec = 0;
  let fastest = Number.POSITIVE_INFINITY;
  let loseSec = 0;
  let loses = 0;
  let kill = 0;
  let minHpSum = 0;
  let hpEnd = 0;
  let peak = 0;
  let peakMax = 0;
  let meanAlive = 0;
  let dmgAll = 0;
  let dmgElite = 0;
  let eliteLife = 0;
  let eliteN = 0;
  let total = 0;
  let minWin = 0;
  let cycle = 0;
  for (let i = 0; i < n; i++) {
    const plan = hordePlan(build, { mode: 'farm', stage, tier, seed: hashSeed('horde-bal', tag, i), ...(low ? { low: true } : {}) }) as HordePlan | null;
    if (!plan) throw new Error(`không dựng được kế hoạch ${stage}/${tier}`);
    const sim = new HordeSim(plan);
    const sched = hordeSchedule(plan);
    const maxSteps = Math.ceil(plan.maxSec / ACTION_DT) + 2;
    let pk = 0;
    let minHp = 1;
    let aliveSum = 0;
    let aliveN = 0;
    const born = new Map<number, number>();
    for (let s = 0; s < maxSteps && !sim.ended; s++) {
      const cues = sim.step(ACTION_DT, drive(sim));
      for (const c of cues) {
        if (c.k === 'hit' && c.dst === 0 && c.src !== 0) {
          dmgAll += c.v;
          const src = c.src >= 0 ? sim.ent(c.src) : undefined;
          if (src?.elite) dmgElite += c.v;
        }
      }
      for (const e of sim.ents) {
        if (!e.elite) continue;
        if (!born.has(e.idx)) born.set(e.idx, sim.time);
        else if (!e.alive && born.get(e.idx)! >= 0) {
          eliteLife += sim.time - born.get(e.idx)!;
          eliteN++;
          born.set(e.idx, -1);
        }
      }
      const m = sim.minions();
      pk = Math.max(pk, m);
      if (sim.time < plan.maxSec * 0.85) {
        aliveSum += m;
        aliveN++;
      }
      const me = sim.ent(0)!;
      minHp = Math.min(minHp, me.hp / me.hpMax);
    }
    const sm = sim.summary;
    total = hordeTotals(plan).total;
    minWin = hordeMinDurMs(sched, total, hordeTotals(plan).elites) / 1000;
    if (sm.won) {
      wins++;
      fastest = Math.min(fastest, sm.sec);
      const me = sim.ent(0)!;
      hpEnd += me.hp / me.hpMax;
    } else if (sm.winner === 'B') {
      loses++;
      loseSec += sm.sec;
    }
    sec += sm.sec;
    kill += sm.kills / total;
    minHpSum += minHp;
    peak += pk;
    peakMax = Math.max(peakMax, pk);
    meanAlive += aliveN ? aliveSum / aliveN : 0;
    cycle += Math.max(sm.sec, hordeMinDurMs(sched, sm.kills, sm.elites) / 1000) + ACTION_GAP_SEC;
  }
  return {
    win: wins / n,
    sec: sec / n,
    fastestWin: wins ? fastest : Number.NaN,
    loseAt: loses ? loseSec / loses : Number.NaN,
    killFrac: kill / n,
    minHp: minHpSum / n,
    hpEnd: wins ? hpEnd / wins : 0,
    peak: peak / n,
    peakMax,
    meanAlive: meanAlive / n,
    eliteDmg: dmgAll > 0 ? dmgElite / dmgAll : 0,
    eliteLife: eliteN ? eliteLife / eliteN : Number.NaN,
    minWin,
    total,
    cycle: cycle / n,
  };
}

/** Thưởng mỗi giờ quy ra số "trận cày idle thắng" của một kiểu trận có chu kỳ `cycle` giây, tỉ lệ hạ `killFrac`, trần `maxCycles` chu kỳ idle mỗi trận. */
export function perHour(cycle: number, killFrac: number, idleCycleSec: number, maxCycles: number): { reward: number; runs: number } {
  const runs = Math.min(ACTION_RUNS_PER_HOUR, 3600 / cycle);
  const r = actionFarmReward(Math.round(killFrac * 1e6), 1e6, cycle * 1000, idleCycleSec * 1000, maxCycles);
  return { reward: runs * r.times * r.scaleMul, runs };
}

/** Build của nhân vật MỚI ở cấp `level` (đồ phẩm 0 cấp 1 như `newCharState`, Pháp Lệnh mẫu): người chơi mới vào Ải đầu. */
export function newbieBuild(path: string, level: number): IdleBuild {
  return buildOfState({ ...newCharState(path, 0), level });
}

const fmt = (x: number, d = 0, w = 5): string => (Number.isFinite(x) ? x.toFixed(d) : '-').padStart(w);
const pct = (x: number): string => `${Number.isFinite(x) ? (x * 100).toFixed(0) : '-'}%`.padStart(5);

/**
 * `pnpm idle:balance --horde [--paths=kiem_tu,tuyet_thuc] [--n=6] [--pilots=still,auto,kite] [--rows=new,low,mid,high] [--low] [--reward]`:
 * bảng cân bằng Biển Quái. `new` = nhân vật mới cấp 1–3 ở Ải đầu; `low`/`mid`/`high` = build tham chiếu (`--q`, `--plus`) ở cấp quái của Tầng.
 * `--reward` thêm cột thưởng/giờ (Biển Quái, chơi tay, cày idle) theo luật server.
 */
export function hordeMain(arg: (k: string, d: string) => string, flag: (k: string) => boolean, gear: RefGear): void {
  const paths = arg('paths', 'kiem_tu,tuyet_thuc').split(',');
  const n = Number(arg('n', '6'));
  const pilots = arg('pilots', 'still,auto,kite').split(',') as HordePilot[];
  const rowsWanted = new Set(arg('rows', 'new,low,mid,high').split(','));
  const low = flag('low');
  const reward = flag('reward');
  const rows: { kind: string; stage: string; tier: number; level?: number }[] = [];
  if (rowsWanted.has('new')) for (const lv of [1, 2, 3]) rows.push({ kind: 'new', stage: 'ai_nk_1', tier: 1, level: lv });
  if (rowsWanted.has('low')) rows.push({ kind: 'low', stage: 'ai_nk_1', tier: 1 }, { kind: 'low', stage: 'ai_nk_2', tier: 5 });
  if (rowsWanted.has('mid')) rows.push({ kind: 'mid', stage: 'ai_nk_5', tier: 5 }, { kind: 'mid', stage: 'ai_kd_1', tier: 10 });
  if (rowsWanted.has('high')) rows.push({ kind: 'high', stage: 'ai_ab_1', tier: 10 }, { kind: 'high', stage: 'ai_ds_2', tier: 20 });
  console.log(`idle:balance --horde — n=${n}, trang bị tham chiếu q=${gear.q} +${gear.plus}${low ? ', bản thấp (trần 150)' : ''}`);
  for (const p of paths) {
    console.log(`\n== ${p}`);
    console.log(
      'loại Ải       Tầng  cấp lái   | thắng  giây nhanh thuaLúc  hạ%  máuMin máuCuối | đỉnh sống (tb/max) sống tb | tinh anh: % sát thương  sống(s) | tối thiểu(s) chu kỳ' +
        (reward ? ' | thưởng/h: Biển Quái chơi tay idle  BQ/tay' : ''),
    );
    for (const r of rows) {
      const st = IDLE_STAGES.find((x) => x.id === r.stage);
      if (!st || r.tier > st.tiers) continue;
      const lv = r.level ?? Math.max(1, Math.round(st.enemyLevel + st.levelPerTier * (r.tier - 1)));
      const b = r.kind === 'new' ? newbieBuild(p, lv) : refBuild(p, lv, gear);
      for (const pilot of pilots) {
        const tag = `${p}:${r.stage}:${r.tier}:${lv}:${r.kind}`;
        const h = hordeRuns(b, r.stage, r.tier, n, tag, pilot, low);
        let tail = '';
        if (reward) {
          const c = rewardCompare(b, r.stage, r.tier, n, tag, h);
          tail = ` | ${fmt(c.horde, 0, 18)} ${fmt(c.action, 0, 8)} ${fmt(c.idle, 0, 4)} ${fmt(c.action > 0 ? c.horde / c.action : NaN, 2, 7)}`;
        }
        console.log(
          `${r.kind.padEnd(4)} ${r.stage.padEnd(9)} ${String(r.tier).padStart(4)} ${String(lv).padStart(4)} ${pilot.padEnd(5)} | ${pct(h.win)} ${fmt(h.sec)} ${fmt(h.fastestWin)} ${fmt(h.loseAt, 0, 7)} ${pct(h.killFrac)} ${pct(h.minHp)} ${pct(h.hpEnd)} | ${fmt(h.peak, 0, 9)} /${fmt(h.peakMax, 0, 4)} ${fmt(h.meanAlive, 0, 9)} | ${pct(h.eliteDmg)} ${fmt(h.eliteLife, 1, 23)} | ${fmt(h.minWin, 1, 12)} ${fmt(h.cycle, 0, 6)}${tail}`,
        );
      }
    }
  }
}

/** So thưởng mỗi giờ: Biển Quái vs chơi tay vs cày idle, cùng build, Ải, Tầng. */
export function rewardCompare(build: IdleBuild, stage: string, tier: number, n: number, tag: string, h: HordeRunStat): { horde: number; action: number; idle: number; idleCycle: number; actionCycle: number } {
  const idle = idleCycle(build, stage, tier, n, tag);
  const a = actionRuns(build, stage, tier, n, tag);
  return {
    horde: perHour(h.cycle, h.killFrac, idle.cycle, SEA_MAX_CYCLES).reward,
    action: perHour(a.cycle, a.killFrac, idle.cycle, ACTION_MAX_CYCLES).reward,
    idle: (3600 / idle.cycle) * idle.win,
    idleCycle: idle.cycle,
    actionCycle: a.cycle,
  };
}
