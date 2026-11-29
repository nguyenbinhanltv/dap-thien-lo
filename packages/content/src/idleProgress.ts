// pnpm idle:progress — mô phỏng người chơi theo hồ sơ hành vi (chăm / vừa / lười) qua nhiều ngày, in mốc thời gian lên cấp.
//   Tham số: --profile=cham|vua|luoi|all --days=14 --path=kiem_tu --seed=1 --json=<file>
// Mô hình (idle-design mục 8, 12): Thí Luyện chọn Ải-Tầng thắng được có Tu Vi/giây cao nhất; offline thu hoạch tối đa 8 giờ mỗi lần đăng nhập
// với hiệu suất 100%; rèn Luyện Bảo tự động vào ô yếu nhất; Kinh Mạch tiêu Linh Thạch dư; Ải Chủ khi build đủ mạnh; cấp bị chặn ở cuối cảnh giới
// tới khi qua Ải Chủ Đột Phá. Chưa mô hình: cường hóa, ngọc, bộ trang bị, Bế Quan, Tháp, PvP.
import fs from 'node:fs';
import {
  applyReward as applyRewardShared,
  forgeAll as forgeAllShared,
  hashSeed,
  kmAuto,
  levelGates,
  levelUp as levelUpShared,
  makeRng,
  newCharState,
  rewardScale,
  stageUnlocked as stageUnlockedShared,
  type IdleBattleResult,
  type IdleBuild,
  type IdleCharState,
  type IdleStageDef,
} from '@dtl/shared';
import { ITEM_SYS } from './index';
import { IDLE_BOSSES, IDLE_DATA, IDLE_STAGES } from './idle';
import { bossRun, refBuild, stageBattle, type IdleMeridian } from './idleBuild';
import { lcOf, requiredScale } from './idleMeasure';

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

export const OFFLINE_CAP_SEC = 8 * 3600;
const RUN_OVERHEAD_SEC = 3;
const ORE_BY_REALM = ['kt_thanh_mach', 'kt_huyen_thiet', 'kt_xich_luyen', 'kt_nguyen_quang', 'kt_hu_linh', 'kt_anh_huyen'];
const GATES = levelGates(IDLE_DATA);

export interface Login {
  hour: number;
  activeMin: number;
}
export const PROFILES: Record<string, Login[]> = {
  cham: [
    { hour: 7, activeMin: 5 },
    { hour: 12.5, activeMin: 5 },
    { hour: 19, activeMin: 30 },
    { hour: 23, activeMin: 5 },
  ],
  vua: [
    { hour: 8, activeMin: 5 },
    { hour: 21, activeMin: 20 },
  ],
  luoi: [{ hour: 20, activeMin: 5 }],
};

interface Target {
  stage: IdleStageDef;
  tier: number;
  cycle: number;
}

export interface Milestone {
  level: number;
  day: number;
  hours: number;
  activeHours: number;
  lc: number;
}

interface State extends IdleCharState {
  target: Target | null;
  dirty: boolean;
  runs: number;
  forges: number;
  bossTries: number;
  drops: number;
  time: number;
  activeSec: number;
}

const newState = (path: string): State => ({ ...newCharState(path, 0), target: null, dirty: true, runs: 0, forges: 0, bossTries: 0, drops: 0, time: 0, activeSec: 0 });

const buildOf = (st: State): IdleBuild => refBuild(st.path, st.level, { items: Object.values(st.items) }, st.km);

const applyReward = (st: State, r: Parameters<typeof applyRewardShared>[2], times: number, scale: number, rng: () => number): void =>
  applyRewardShared(st, ITEM_SYS, r, times, scale, rng, ORE_BY_REALM);

const stageUnlocked = (st: State, s: IdleStageDef): boolean => stageUnlockedShared(st, IDLE_DATA, s);

const wins = (b: IdleBuild, s: IdleStageDef, t: number, tag: string): { ok: boolean; sec: number } => {
  let sec = 0;
  for (let i = 0; i < 3; i++) {
    const r = stageBattle(b, s.id, t, hashSeed(tag, i));
    if (r.winner !== 'A') return { ok: false, sec: 0 };
    sec += r.seconds;
  }
  return { ok: true, sec: sec / 3 };
};

/** Tầng phải thắng để được thử Ải Chủ đầu của Ải (server: `best >= boss.tier`); không có Ải Chủ thì Tầng cuối. */
const gateTier = (s: IdleStageDef): number => Math.min(s.tiers, ...IDLE_BOSSES.filter((b) => b.stage === s.id).map((b) => b.tier));

function pickTarget(st: State): Target | null {
  const b = buildOf(st);
  let bestT: Target | null = null;
  let bestScore = -1;
  // đẩy tiến độ: Ải đầu tiên chưa hết Tầng, nếu thắng được Tầng kế thì cày đúng Tầng đó
  const frontier = IDLE_STAGES.find((s) => stageUnlocked(st, s) && (st.best[s.id] ?? 0) < gateTier(s));
  if (frontier && frontier.enemyLevel <= st.level + 4) {
    const t = (st.best[frontier.id] ?? 0) + 1;
    const w = wins(b, frontier, t, `push:${frontier.id}:${t}:${st.level}`);
    if (w.ok) return { stage: frontier, tier: t, cycle: w.sec + RUN_OVERHEAD_SEC };
  }
  for (const s of IDLE_STAGES) {
    if (!stageUnlocked(st, s) || s.enemyLevel > st.level + 4) continue;
    const maxT = Math.min(s.tiers, (st.best[s.id] ?? 0) + 1);
    // tìm Tầng cao nhất thắng được (đơn điệu): thử từ cao xuống thấp
    for (let t = maxT; t >= 1; t--) {
      const w = wins(b, s, t, `pick:${s.id}:${t}:${st.level}`);
      if (!w.ok) continue;
      const cycle = w.sec + RUN_OVERHEAD_SEC;
      const score = ((s.reward.tuVi ?? 0) * rewardScale(s, t)) / cycle;
      if (score > bestScore) {
        bestScore = score;
        bestT = { stage: s, tier: t, cycle };
      }
      break;
    }
  }
  return bestT;
}

/** Quản lý sau mỗi biến động: lên cấp, rèn, Kinh Mạch, thử Ải Chủ, chọn lại mục tiêu. */
function manage(st: State, rng: () => number): void {
  for (let guard = 0; guard < 20; guard++) {
    let changed = false;
    if (levelUpShared(st, GATES)) changed = true;
    { const n = forgeAllShared(st, IDLE_DATA, ITEM_SYS, rng); st.forges += n; if (n > 0) changed = true; }
    if (kmAuto(st)) changed = true;
    // Ải Chủ: khi đã thắng Tầng cuối của Ải
    for (const s of IDLE_STAGES) {
      if (!stageUnlocked(st, s)) continue;
      for (const bid of s.bosses) {
        if (st.bossDone.includes(bid) || (st.best[s.id] ?? 0) < (IDLE_BOSSES.find((x) => x.id === bid)?.tier ?? s.tiers)) continue;
        const bo = IDLE_BOSSES.find((x) => x.id === bid);
        if (!bo) continue;
        const b = buildOf(st);
        let ok = 0;
        for (let i = 0; i < 3; i++) if (bossRun(b, s.id, bo.tier, hashSeed('boss', bid, st.level, i))?.winner === 'A') ok++;
        if (ok >= 3) {
          st.bossTries++;
          st.bossDone.push(bid);
          applyReward(st, bo.firstClear, 1, 1, rng);
          changed = true;
        }
      }
    }
    if (changed) st.dirty = true;
    if (!changed) break;
  }
  if (st.dirty) {
    st.target = pickTarget(st);
    st.dirty = false;
  }
}

function runOnce(st: State, rng: () => number): number {
  const t = st.target;
  if (!t) return 30;
  const r: IdleBattleResult = stageBattle(buildOf(st), t.stage.id, t.tier, hashSeed('run', st.runs, st.level));
  st.runs++;
  const secs = r.seconds + RUN_OVERHEAD_SEC;
  if (r.winner === 'A') {
    applyReward(st, t.stage.reward, 1, rewardScale(t.stage, t.tier), rng);
    if (t.tier > (st.best[t.stage.id] ?? 0)) {
      st.best[t.stage.id] = t.tier;
      st.dirty = true;
    }
  } else st.dirty = true;
  return secs;
}

export interface ProfileResult {
  profile: string;
  milestones: Milestone[];
  finalLevel: number;
  days: number;
  runs: number;
  forges: number;
  drops: number;
  avgQ: number;
  km: IdleMeridian;
  bosses: string[];
  activeHours: number;
  /** Ải Chủ đang chặn (chưa qua) và LC hiện có so với LC khuyến nghị. */
  blocker?: { boss: string; lc: number; lcRec: number };
}

export function simulateProfile(profile: string, opts: { days: number; path: string; seed: number }): ProfileResult {
  const rng = makeRng(opts.seed);
  const st = newState(opts.path);
  const milestones: Milestone[] = [];
  let lastLevel = 1;
  const note = (): void => {
    while (lastLevel < st.level) {
      lastLevel++;
      const lc = lcOf(buildOf(st)).lc;
      milestones.push({ level: lastLevel, day: st.time / 86400, hours: st.time / 3600, activeHours: st.activeSec / 3600, lc });
    }
  };
  const logins = PROFILES[profile];
  if (!logins) throw new Error(`hồ sơ ${profile} không tồn tại`);
  let lastLogout = -1;
  for (let d = 0; d < opts.days; d++) {
    for (const lg of logins) {
      st.time = d * 86400 + lg.hour * 3600;
      // thu hoạch offline
      if (lastLogout >= 0 && st.target) {
        const away = Math.min(st.time - lastLogout, OFFLINE_CAP_SEC);
        const runs = Math.floor(away / st.target.cycle);
        if (runs > 0) {
          applyReward(st, st.target.stage.reward, runs, rewardScale(st.target.stage, st.target.tier), rng);
          st.runs += runs;
          if (st.target.tier > (st.best[st.target.stage.id] ?? 0)) st.best[st.target.stage.id] = st.target.tier;
          st.dirty = true;
        }
      }
      manage(st, rng);
      note();
      // phiên chủ động
      let left = lg.activeMin * 60;
      while (left > 0) {
        const secs = runOnce(st, rng);
        left -= secs;
        st.time += secs;
        st.activeSec += secs;
        manage(st, rng);
        note();
      }
      lastLogout = st.time;
    }
  }
  let blocker: ProfileResult['blocker'];
  for (const s of IDLE_STAGES) {
    if (!stageUnlocked(st, s)) continue;
    const bo = IDLE_BOSSES.find((x) => x.stage === s.id && !st.bossDone.includes(x.id));
    if (!bo || (st.best[s.id] ?? 0) < bo.tier) continue;
    const b = buildOf(st);
    const lc = lcOf(b).lc;
    blocker = { boss: bo.id, lc, lcRec: lc * requiredScale(b, (bb, seed) => bossRun(bb, s.id, bo.tier, seed)?.winner ?? null, 'blk') };
    break;
  }
  const qs: number[] = Object.values(st.items).map((i) => i.q);
  return {
    profile,
    milestones,
    finalLevel: st.level,
    days: opts.days,
    runs: st.runs,
    forges: st.forges,
    drops: st.drops,
    avgQ: qs.reduce((a, c) => a + c, 0) / qs.length,
    km: st.km,
    bosses: [...st.bossDone],
    activeHours: st.activeSec / 3600,
    ...(blocker ? { blocker } : {}),
  };
}

export const MILESTONE_LEVELS = [5, 10, 15, 16, 19, 20, 23, 24, 27, 28, 31, 32, 35];

if (process.argv[1]?.endsWith('idleProgress.ts')) {
  const days = Number(arg('days', '14'));
  const path = arg('path', 'kiem_tu');
  const seed = Number(arg('seed', '1'));
  const which = arg('profile', 'all');
  const names = which === 'all' ? Object.keys(PROFILES) : [which];
  const results = names.map((p) => simulateProfile(p, { days, path, seed }));
  console.log(`idle:progress — ${path}, ${days} ngày`);
  for (const r of results) {
    console.log(`\n== ${r.profile}: cấp cuối ${r.finalLevel}, ${r.runs} trận, ${r.forges} món rèn, phẩm chất TB ${r.avgQ.toFixed(2)}, Kinh Mạch ${JSON.stringify(r.km)}, Ải Chủ đã qua ${r.bosses.length}, chủ động ${r.activeHours.toFixed(1)} giờ`);
    if (r.blocker) console.log(`   chặn bởi ${r.blocker.boss}: LC ${r.blocker.lc.toFixed(0)} / khuyến nghị ${r.blocker.lcRec.toFixed(0)}`);
    console.log('cấp   ngày   giờ chủ động   LC');
    for (const m of r.milestones.filter((x) => MILESTONE_LEVELS.includes(x.level)))
      console.log(`${String(m.level).padStart(3)}  ${m.day.toFixed(2).padStart(6)}  ${m.activeHours.toFixed(2).padStart(8)}      ${m.lc.toFixed(0)}`);
  }
  const jf = arg('json', '');
  if (jf) fs.writeFileSync(jf, JSON.stringify(results, null, 1));
}
