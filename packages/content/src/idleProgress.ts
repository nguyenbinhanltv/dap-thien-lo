// pnpm idle:progress — mô phỏng người chơi theo hồ sơ hành vi (chăm / vừa / lười) qua nhiều ngày, in mốc thời gian lên cấp.
//   Tham số: --profile=cham|vua|luoi|all --days=14 --path=kiem_tu --seed=1 --json=<file>
// Mô hình (idle-design mục 8, 12): Thí Luyện chọn Ải-Tầng thắng được có Tu Vi/giây cao nhất; offline thu hoạch tối đa 8 giờ mỗi lần đăng nhập
// với hiệu suất 100%; rèn Luyện Bảo tự động vào ô yếu nhất; Kinh Mạch tiêu Linh Thạch dư; Ải Chủ khi build đủ mạnh; cấp bị chặn ở cuối cảnh giới
// tới khi qua Ải Chủ Đột Phá. Chưa mô hình: cường hóa, ngọc, bộ trang bị, Bế Quan, Tháp, PvP.
import fs from 'node:fs';
import {
  QUALITY_COUNT,
  hashSeed,
  makeRng,
  xpNeed,
  type IdleBattleResult,
  type IdleBlueprintDef,
  type IdleStageDef,
  type IdleBuild,
} from '@dtl/shared';
import { IDLE_BLUEPRINTS, IDLE_BOSSES, IDLE_STAGES } from './idle';
import { bossRun, refBuild, stageBattle, itemPoints, type GearItem, type RefMeridian } from './idleBuild';
import { lcOf, requiredScale } from './idleBalance';

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

export const OFFLINE_CAP_SEC = 8 * 3600;
const RUN_OVERHEAD_SEC = 3;
const FORGE_ORDER = ['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade', 'ring', 'head'];
/** Cấp chặn ở cuối đại cảnh giới → Ải Chủ Đột Phá phải qua mới đi tiếp. */
const LEVEL_GATE: Record<number, string> = { 15: 'ac_nk_7', 19: 'ac_tc_2' };
const MAX_SIM_LEVEL = 23;
const KM_COST0 = 60;
const KM_GROWTH = 1.1;
const realmStartLevel = (r: number): number => [1, 16, 20, 24, 28, 32, 36, 40, 44][r] ?? 1;
const realmOfLevel = (lv: number): number => {
  let r = 0;
  for (let i = 0; i < 9; i++) if (lv >= realmStartLevel(i)) r = i;
  return r;
};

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

interface State {
  path: string;
  level: number;
  tuVi: number;
  linhThach: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
  items: Record<string, GearItem>;
  km: RefMeridian;
  best: Record<string, number>;
  bossDone: Set<string>;
  target: Target | null;
  dirty: boolean;
  runs: number;
  forges: number;
  bossTries: number;
  drops: number;
  time: number;
  activeSec: number;
}

const bpFor = (slot: string, realm: number): IdleBlueprintDef | undefined => IDLE_BLUEPRINTS.find((b) => b.slot === slot && b.realm === realm);

/** Cấp Đồ Phổ từ số mảnh: 0 = chưa mở; k ≥ 1 theo `unlockShards` và `levelShards`. */
function bpLevel(bp: IdleBlueprintDef, shards: number): number {
  if (shards < bp.unlockShards) return 0;
  let left = shards - bp.unlockShards;
  let lv = 1;
  for (const need of bp.levelShards) {
    if (left < need) break;
    left -= need;
    lv++;
  }
  return lv;
}

const newState = (path: string): State => ({
  path,
  level: 1,
  tuVi: 0,
  linhThach: 0,
  ores: {},
  shards: {},
  items: Object.fromEntries(FORGE_ORDER.map((slot) => [slot, { slot, q: 0 as const, ilvl: 1, bp: 1 }])),
  km: { cong: 0, thu: 0, menh: 0 },
  best: {},
  bossDone: new Set(),
  target: null,
  dirty: true,
  runs: 0,
  forges: 0,
  bossTries: 0,
  drops: 0,
  time: 0,
  activeSec: 0,
});

const buildOf = (st: State): IdleBuild => refBuild(st.path, st.level, { items: Object.values(st.items) }, st.km);

const rewardScale = (stage: IdleStageDef, tier: number): number => Math.pow(stage.rewardGrowth, tier - 1);

/** Trang bị rơi: mỗi món ô ngẫu nhiên, ilvl = cấp hiện tại; mặc nếu tốt hơn, không thì phân giải ra Khoáng của cảnh giới. */
function rollDrops(st: State, drop: { chance: number; weights: number[] }, times: number, rng: () => number): void {
  const e = drop.chance * times;
  const n = Math.floor(e) + (rng() < e - Math.floor(e) ? 1 : 0);
  const sum = drop.weights.reduce((a, c) => a + c, 0);
  for (let i = 0; i < n; i++) {
    let r = rng() * sum;
    let q = 0;
    for (let k = 0; k < drop.weights.length; k++) {
      r -= drop.weights[k] as number;
      if (r <= 0) {
        q = k;
        break;
      }
    }
    const slot = FORGE_ORDER[Math.floor(rng() * FORGE_ORDER.length)] as string;
    const cand: GearItem = { slot, q: q as 0 | 1 | 2 | 3 | 4 | 5, ilvl: st.level, bp: 1 };
    if (itemValue(cand, st.level) > itemValue(st.items[slot] as GearItem, st.level)) {
      st.items[slot] = cand;
      st.drops++;
    } else {
      const ore = IDLE_ORES_BY_REALM[realmOfLevel(st.level)] as string;
      st.ores[ore] = (st.ores[ore] ?? 0) + 3;
    }
  }
}

function applyReward(st: State, r: { tuVi?: number; linhThach?: number; ores?: Record<string, [number, number]>; shards?: Record<string, number>; drop?: { chance: number; weights: number[] } }, times: number, scale: number, rng: () => number): void {
  if (r.drop) rollDrops(st, r.drop, times, rng);
  st.tuVi += (r.tuVi ?? 0) * scale * times;
  st.linhThach += (r.linhThach ?? 0) * scale * times;
  for (const [id, [lo, hi]] of Object.entries(r.ores ?? {})) st.ores[id] = (st.ores[id] ?? 0) + ((lo + hi) / 2) * times;
  for (const [id, p] of Object.entries(r.shards ?? {})) {
    const e = p * times;
    st.shards[id] = (st.shards[id] ?? 0) + Math.floor(e) + (rng() < e - Math.floor(e) ? 1 : 0);
  }
}

function pickQuality(bp: IdleBlueprintDef, lv: number, rng: () => number): 0 | 1 | 2 | 3 | 4 | 5 {
  const w = bp.qualityWeights.map((x, q) => x * Math.exp(bp.qualityShiftPerLevel * Math.max(0, lv - 1) * q));
  const sum = w.reduce((a, c) => a + c, 0);
  let r = rng() * sum;
  for (let q = 0; q < QUALITY_COUNT; q++) {
    r -= w[q] as number;
    if (r <= 0) return q as 0 | 1 | 2 | 3 | 4 | 5;
  }
  return 0;
}

const itemValue = (it: GearItem, level: number): number => {
  const p = itemPoints(it, level);
  return p.atk + p.def + p.hp / 8 + p.mp / 4;
};

/** Rèn tự động: ô yếu nhất trước; dừng khi hết nguyên liệu/Linh Thạch. Trả số món rèn. */
function forgeAll(st: State, rng: () => number): number {
  let n = 0;
  for (let guard = 0; guard < 400; guard++) {
    const slots = FORGE_ORDER.slice().sort((a, b) => itemValue(st.items[a] as GearItem, st.level) - itemValue(st.items[b] as GearItem, st.level));
    let did = false;
    for (const slot of slots) {
      const realm = realmOfLevel(st.level);
      // Đồ Phổ cảnh giới hiện tại nếu đã mở, không thì cảnh giới thấp hơn gần nhất đã mở
      let bp: IdleBlueprintDef | undefined;
      let lv = 0;
      for (let r = realm; r >= 0 && !bp; r--) {
        const c = bpFor(slot, r);
        const l = c ? bpLevel(c, st.shards[c.id] ?? 0) : 0;
        if (c && l > 0) {
          bp = c;
          lv = l;
        }
      }
      if (!bp) continue;
      const step = Math.max(1, st.level - realmStartLevel(bp.realm) + 1);
      const ore = Math.ceil(bp.oreCost.base * Math.pow(bp.oreCost.growth, step - 1));
      const lt = Math.ceil(bp.linhThachCost.base * Math.pow(bp.linhThachCost.growth, step - 1));
      if ((st.ores[bp.ore] ?? 0) < ore || st.linhThach < lt) continue;
      st.ores[bp.ore] = (st.ores[bp.ore] ?? 0) - ore;
      st.linhThach -= lt;
      const q = pickQuality(bp, lv, rng);
      const cand: GearItem = { slot, q, ilvl: st.level, bp: lv };
      if (itemValue(cand, st.level) > itemValue(st.items[slot] as GearItem, st.level)) st.items[slot] = cand;
      n++;
      did = true;
      break;
    }
    if (!did) break;
  }
  st.forges += n;
  return n;
}

const IDLE_ORES_BY_REALM = ['kt_thanh_mach', 'kt_huyen_thiet', 'kt_xich_luyen'];

const kmCap = (st: State): number => 10 * (realmOfLevel(st.level) + 1);

/** Kinh Mạch: tiêu Linh Thạch dư (giữ dự trữ cho lần rèn kế) vào tuyến thấp nhất còn dưới trần. */
function spendKinhMach(st: State): boolean {
  let changed = false;
  for (let guard = 0; guard < 500; guard++) {
    const lines = (['cong', 'thu', 'menh'] as const).slice().sort((a, b) => st.km[a] - st.km[b]);
    const line = lines.find((l) => st.km[l] < kmCap(st));
    if (!line) break;
    const cost = Math.ceil(KM_COST0 * Math.pow(KM_GROWTH, st.km[line]));
    const reserve = 150 * Math.pow(1.15, Math.max(0, st.level - realmStartLevel(realmOfLevel(st.level))));
    if (st.linhThach - cost < reserve) break;
    st.linhThach -= cost;
    st.km[line]++;
    changed = true;
  }
  return changed;
}

function levelUp(st: State): boolean {
  let up = false;
  for (;;) {
    const gate = LEVEL_GATE[st.level];
    if (st.level >= MAX_SIM_LEVEL || (gate && !st.bossDone.has(gate))) break;
    const need = xpNeed(st.level);
    if (st.tuVi < need) break;
    st.tuVi -= need;
    st.level++;
    up = true;
  }
  return up;
}

const stageUnlocked = (st: State, s: IdleStageDef): boolean => !s.requires || st.bossDone.has(IDLE_BOSSES.find((b) => b.stage === s.requires)?.id ?? '');

const wins = (b: IdleBuild, s: IdleStageDef, t: number, tag: string): { ok: boolean; sec: number } => {
  let sec = 0;
  for (let i = 0; i < 3; i++) {
    const r = stageBattle(b, s.id, t, hashSeed(tag, i));
    if (r.winner !== 'A') return { ok: false, sec: 0 };
    sec += r.seconds;
  }
  return { ok: true, sec: sec / 3 };
};

function pickTarget(st: State): Target | null {
  const b = buildOf(st);
  let bestT: Target | null = null;
  let bestScore = -1;
  // đẩy tiến độ: Ải đầu tiên chưa hết Tầng, nếu thắng được Tầng kế thì cày đúng Tầng đó
  const frontier = IDLE_STAGES.find((s) => stageUnlocked(st, s) && (st.best[s.id] ?? 0) < s.tiers);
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
    if (levelUp(st)) changed = true;
    if (forgeAll(st, rng) > 0) changed = true;
    if (spendKinhMach(st)) changed = true;
    // Ải Chủ: khi đã thắng Tầng cuối của Ải
    for (const s of IDLE_STAGES) {
      if (!stageUnlocked(st, s)) continue;
      for (const bid of s.bosses) {
        if (st.bossDone.has(bid) || (st.best[s.id] ?? 0) < s.tiers) continue;
        const bo = IDLE_BOSSES.find((x) => x.id === bid);
        if (!bo) continue;
        const b = buildOf(st);
        let ok = 0;
        for (let i = 0; i < 3; i++) if (bossRun(b, s.id, bo.tier, hashSeed('boss', bid, st.level, i))?.winner === 'A') ok++;
        if (ok >= 3) {
          st.bossTries++;
          st.bossDone.add(bid);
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
  km: RefMeridian;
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
    if (!stageUnlocked(st, s) || (st.best[s.id] ?? 0) < s.tiers) continue;
    const bo = IDLE_BOSSES.find((x) => x.stage === s.id && !st.bossDone.has(x.id));
    if (!bo) continue;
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

export const MILESTONE_LEVELS = [5, 10, 15, 16, 19, 20, 23];

if (process.argv[1]?.endsWith('idleProgress.ts')) {
  const days = Number(arg('days', '14'));
  const path = arg('path', 'kiem_tu');
  const seed = Number(arg('seed', '1'));
  const which = arg('profile', 'all');
  const names = which === 'all' ? Object.keys(PROFILES) : [which];
  const results = names.map((p) => simulateProfile(p, { days, path, seed }));
  console.log(`idle:progress — ${path}, ${days} ngày`);
  for (const r of results) {
    console.log(`\n== ${r.profile}: cấp cuối ${r.finalLevel}, ${r.runs} trận, ${r.forges} món rèn, ${r.drops} món rơi mặc, phẩm chất TB ${r.avgQ.toFixed(2)}, Kinh Mạch ${JSON.stringify(r.km)}, Ải Chủ đã qua ${r.bosses.length}, chủ động ${r.activeHours.toFixed(1)} giờ`);
    if (r.blocker) console.log(`   chặn bởi ${r.blocker.boss}: LC ${r.blocker.lc.toFixed(0)} / khuyến nghị ${r.blocker.lcRec.toFixed(0)}`);
    console.log('cấp   ngày   giờ chủ động   LC');
    for (const m of r.milestones.filter((x) => MILESTONE_LEVELS.includes(x.level)))
      console.log(`${String(m.level).padStart(3)}  ${m.day.toFixed(2).padStart(6)}  ${m.activeHours.toFixed(2).padStart(8)}      ${m.lc.toFixed(0)}`);
  }
  const jf = arg('json', '');
  if (jf) fs.writeFileSync(jf, JSON.stringify(results, null, 1));
}
