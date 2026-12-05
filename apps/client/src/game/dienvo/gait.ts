// Phép đo dáng đi của phòng di chuyển (DV2-2c). Logic THUẦN (test ở gait.test.ts bằng dữ liệu tổng hợp biết trước): nhật ký mỗi khung dạng cột
// (`GaitLog`, mảng số cấp một lần, ghi tại chỗ: không cấp phát mỗi khung) + các hàm tóm tắt. Định nghĩa CHÉP NGUYÊN từ harness lẻ của các vòng polish
// #C66–#C78 (scratchpad `polish/c78/tool`: `stance.mjs`, `reach.mjs`, `lean.mjs`, `cast60.mjs`) để số so được với nhật ký polish; chỗ nào khác thì ghi rõ.
import { METHODS, SKILLS } from '@dtl/content';
import type { GaitRead } from '../character/animLayers';

/** Sức chứa nhật ký: 60 s ở 60 khung/giây (kịch bản dài nhất ~5 s). */
export const GAIT_CAP = 3600;
const DEG = 180 / Math.PI;
/** Clip "đứng" của harness: cổ chân clip nhấc < 4,5 cm so với lúc nghỉ VÀ đang lùi theo trục chạy của clip. */
export const STANCE_LIFT = 0.045;
/** Khung chạy ổn định: đã di chuyển (mô phỏng) ≥ 15 khung liên tiếp (harness `stance.mjs`/`reach.mjs`). */
export const STEADY_FRAMES = 15;
/** Đo nhún chậu ở chạy thẳng: bỏ 30 khung đầu (đang tăng tốc). */
export const BOB_FRAMES = 30;
/** Độ duỗi coi là "hết tầm" (IK kẹp, chân khóa thẳng) / "gần thẳng". */
export const REACH_CLAMP = 0.999;
export const REACH_STRAIGHT = 0.985;
/** Trọng số clip tối thiểu để coi là đang phát (harness lọc `w > 0.01`). */
export const CLIP_ON = 0.01;
/** Mốc trúng của đòn thường (s) khi không có dữ liệu (harness `cast60.mjs`). */
export const BASIC_STRIKE = 0.26;
/** Nhịp mô phỏng chơi tay (Hz): mốc trúng tính theo số bước. */
export const SIM_HZ = 30;

const COLS = [
  't',
  'dt',
  'smov',
  'steps',
  'rx',
  'ry',
  'rz',
  'yaw',
  'run',
  'walk',
  'rfx',
  'rfy',
  'rfz',
  'lfx',
  'lfy',
  'lfz',
  'hx',
  'hy',
  'hz',
  'dx',
  'dy',
  'dz',
  'reachR',
  'reachL',
  'pRl',
  'pRw',
  'pRlift',
  'pRfwd',
  'pLl',
  'pLw',
  'pLlift',
  'pLfwd',
  'drop',
  'chest',
  'shoulder',
  'hip',
  'blade',
  'bladeH',
  'ok',
] as const;
export type GaitCol = (typeof COLS)[number];

/** Một lần ra chiêu của người chơi (cue `cast` của mô phỏng): khung ghi, id chiêu, hướng ngắm (rad), số bước mô phỏng lúc ra chiêu. */
export interface GaitCast {
  frame: number;
  skill: string;
  aim: number;
  step: number;
}

/** Nhật ký mỗi khung dạng cột (Float64Array cấp một lần). `push` ghi tại chỗ; tràn sức chứa thì bỏ khung mới (kịch bản không bao giờ dài tới đó). */
export class GaitLog {
  readonly c: Record<GaitCol, Float64Array>;
  n = 0;
  readonly casts: GaitCast[] = [];
  constructor(readonly cap = GAIT_CAP) {
    const c = {} as Record<GaitCol, Float64Array>;
    for (const k of COLS) c[k] = new Float64Array(cap);
    this.c = c;
  }
  clear(): void {
    this.n = 0;
    this.casts.length = 0;
  }
  /** Ghi một khung: số đọc dáng đi + nhân vật mô phỏng có đang di chuyển + số bước mô phỏng đã chạy + dt (ms). */
  push(g: GaitRead, smov: boolean, steps: number, dtMs: number, tMs: number): number {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    const c = this.c;
    c.t[i] = tMs;
    c.dt[i] = dtMs;
    c.smov[i] = smov ? 1 : 0;
    c.steps[i] = steps;
    c.ok[i] = g.ok ? 1 : 0;
    c.rx[i] = g.root.x;
    c.ry[i] = g.root.y;
    c.rz[i] = g.root.z;
    c.yaw[i] = g.yaw;
    c.run[i] = g.run;
    c.walk[i] = g.walk;
    c.rfx[i] = g.rf.x;
    c.rfy[i] = g.rf.y;
    c.rfz[i] = g.rf.z;
    c.lfx[i] = g.lf.x;
    c.lfy[i] = g.lf.y;
    c.lfz[i] = g.lf.z;
    c.hx[i] = g.hips.x;
    c.hy[i] = g.hips.y;
    c.hz[i] = g.hips.z;
    c.dx[i] = g.head.x;
    c.dy[i] = g.head.y;
    c.dz[i] = g.head.z;
    c.reachR[i] = g.reachR;
    c.reachL[i] = g.reachL;
    c.pRl[i] = g.pinR.locked ? 1 : 0;
    c.pRw[i] = g.pinR.w;
    c.pRlift[i] = g.pinR.lift;
    c.pRfwd[i] = g.pinR.fwd;
    c.pLl[i] = g.pinL.locked ? 1 : 0;
    c.pLw[i] = g.pinL.w;
    c.pLlift[i] = g.pinL.lift;
    c.pLfwd[i] = g.pinL.fwd;
    c.drop[i] = g.drop;
    c.chest[i] = g.chest;
    c.shoulder[i] = g.shoulder;
    c.hip[i] = g.hip;
    c.blade[i] = g.blade;
    c.bladeH[i] = g.bladeH;
    return i;
  }
}

export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Phân vị kiểu harness: phần tử thứ ⌊q·n⌋ (kẹp n − 1) của dãy đã sắp; dãy rỗng → NaN. */
export function pct(xs: readonly number[], q: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
}
export const mean = (xs: readonly number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Khung đang phát clip di chuyển (chạy hoặc đi) / clip chạy. */
const loco = (c: GaitLog['c'], i: number): boolean => c.run[i]! > CLIP_ON || c.walk[i]! > CLIP_ON;
const running = (c: GaitLog['c'], i: number): boolean => c.run[i]! > CLIP_ON;

/** Cờ "chạy ổn định" từng khung (`stance.mjs`): di chuyển ≥ 15 khung liên tiếp + có rig người + clip di chuyển đang phát. */
export function steadyMask(log: GaitLog, from = STEADY_FRAMES): Uint8Array {
  const c = log.c;
  const ok = new Uint8Array(log.n);
  let mov = 0;
  for (let i = 0; i < log.n; i++) {
    mov = c.smov[i] ? mov + 1 : 0;
    ok[i] = mov >= from && c.ok[i] && loco(c, i) ? 1 : 0;
  }
  return ok;
}

export interface FootSlip {
  /** Tổng quãng chân trôi / tổng quãng thân đi trên các khung chân đứng theo clip (0 = chân đứng yên khi thân đi qua). */
  slip: number;
  /** Tỉ lệ khung đứng mà chân trôi < 10 % tốc độ thân ("tỉ lệ đứng"). */
  planted: number;
  /** Số khung đứng đã tính. */
  n: number;
  fd: number;
  bd: number;
  pl: number;
}

/**
 * Trôi chân khi chân đứng (`stance.mjs`): khung đứng do CLIP định nghĩa (nhấc < 4,5 cm, cổ chân clip lùi), chạy ổn định ở khung trước/nay/sau,
 * hiệu tiến (khung i → i+1); khung thân gần như không đi (< 1 mm, khựng hình) bỏ qua.
 */
export function stanceSlip(log: GaitLog): { R: FootSlip; L: FootSlip } {
  const c = log.c;
  const ok = steadyMask(log);
  const one = (side: 'R' | 'L'): FootSlip => {
    const [fx, fz, lift, fwd] = side === 'R' ? ([c.rfx, c.rfz, c.pRlift, c.pRfwd] as const) : ([c.lfx, c.lfz, c.pLlift, c.pLfwd] as const);
    let fd = 0;
    let bd = 0;
    let n = 0;
    let pl = 0;
    for (let i = 1; i < log.n - 1; i++) {
      if (!ok[i] || !ok[i - 1] || !ok[i + 1]) continue;
      if (!(lift[i]! < STANCE_LIFT && fwd[i]! <= 0)) continue;
      const bs = Math.hypot(c.rx[i + 1]! - c.rx[i]!, c.rz[i + 1]! - c.rz[i]!);
      if (bs < 1e-3) continue;
      const fs = Math.hypot(fx[i + 1]! - fx[i]!, fz[i + 1]! - fz[i]!);
      fd += fs;
      bd += bs;
      n++;
      if (fs < 0.1 * bs) pl++;
    }
    return { slip: bd > 1e-6 ? fd / bd : 0, planted: n ? pl / n : 0, n, fd, bd, pl };
  };
  return { R: one('R'), L: one('L') };
}

/** Gộp trôi chân của nhiều kịch bản (cộng quãng, như harness cộng qua kịch bản). */
export function mergeSlip(xs: readonly FootSlip[]): FootSlip {
  let fd = 0;
  let bd = 0;
  let n = 0;
  let pl = 0;
  for (const x of xs) {
    fd += x.fd;
    bd += x.bd;
    n += x.n;
    pl += x.pl;
  }
  return { slip: bd > 1e-6 ? fd / bd : 0, planted: n ? pl / n : 0, n, fd, bd, pl };
}

export interface ReachStats {
  /** Khung ghim (chân khóa, trọng số > 0) đã đếm (cả hai chân). */
  pinned: number;
  /** Số khung ghim mà chân duỗi hết tầm (≥ 0,999) / gần thẳng (≥ 0,985). */
  clamp: number;
  straight: number;
  reachP95: number;
  /** Hạ hông (cm): mọi khung chạy ổn định. */
  drops: number[];
  dropOn: number;
  loco: number;
}

/** Độ duỗi chân + hạ hông (`reach.mjs`): khung chạy ổn định; chân đang ghim (khóa, trọng số làm tròn 2 số > 0). */
export function reachStats(log: GaitLog): ReachStats {
  const c = log.c;
  const ok = steadyMask(log);
  const out: ReachStats = { pinned: 0, clamp: 0, straight: 0, reachP95: NaN, drops: [], dropOn: 0, loco: 0 };
  const rs: number[] = [];
  for (let i = 0; i < log.n; i++) {
    if (!ok[i]) continue;
    out.loco++;
    const d = c.drop[i]! * 100;
    out.drops.push(d);
    if (d > 0.1) out.dropOn++;
    for (const [l, w, r] of [
      [c.pRl, c.pRw, c.reachR],
      [c.pLl, c.pLw, c.reachL],
    ] as const) {
      if (!l[i] || !(w[i]! >= 0.005)) continue;
      const v = r[i]!;
      out.pinned++;
      rs.push(v);
      if (v >= REACH_CLAMP) out.clamp++;
      if (v >= REACH_STRAIGHT) out.straight++;
    }
  }
  out.reachP95 = pct(rs, 0.95);
  return out;
}

export function mergeReach(xs: readonly ReachStats[]): ReachStats {
  const out: ReachStats = { pinned: 0, clamp: 0, straight: 0, reachP95: NaN, drops: [], dropOn: 0, loco: 0 };
  for (const x of xs) {
    out.pinned += x.pinned;
    out.clamp += x.clamp;
    out.straight += x.straight;
    out.drops.push(...x.drops);
    out.dropOn += x.dropOn;
    out.loco += x.loco;
  }
  return out;
}

export interface BobStats {
  n: number;
  /** Độ cao chậu so với gốc (cm): trung bình, độ lệch chuẩn, đỉnh − đáy; bước mỗi khung p99 (mm). */
  mean: number;
  sd: number;
  p2p: number;
  stepP99: number;
}

/** Nhún chậu khi chạy thẳng (`reach.mjs`, phần "straight"): di chuyển ≥ 30 khung + clip di chuyển; chậu − gốc theo trục đứng. */
export function bobStats(log: GaitLog): BobStats {
  const c = log.c;
  const h: number[] = [];
  let mov = 0;
  for (let i = 0; i < log.n; i++) {
    mov = c.smov[i] ? mov + 1 : 0;
    if (mov >= BOB_FRAMES && c.ok[i] && loco(c, i)) h.push(c.hy[i]! - c.ry[i]!);
  }
  if (!h.length) return { n: 0, mean: NaN, sd: NaN, p2p: NaN, stepP99: NaN };
  const m = mean(h);
  const sd = Math.sqrt(h.reduce((a, b) => a + (b - m) ** 2, 0) / h.length);
  const dd = h.slice(1).map((v, i) => Math.abs(v - h[i]!) * 1000);
  return { n: h.length, mean: m * 100, sd: sd * 100, p2p: (Math.max(...h) - Math.min(...h)) * 100, stepP99: pct(dd, 0.99) };
}

export interface LeanBin {
  n: number;
  /** Đổ về hướng chạy (°, + = vào hướng chạy), |đổ ngang| (°), đổ về hướng ngực/vai (°). */
  mv: number[];
  side: number[];
  ch: number[];
}
export interface LeanStats {
  fwd: LeanBin;
  strafe: LeanBin;
  back: LeanBin;
  /** Đổi vectơ đổ thân giữa hai khung liên tiếp (°) trên mọi khung chạy. */
  pops: number[];
}
const bin = (): LeanBin => ({ n: 0, mv: [], side: [], ch: [] });

/**
 * Độ đổ thân (đầu − chậu so với trục đứng) khi chạy (`lean.mjs`): thân đi > 1 m/s (hiệu trung tâm khung i−1 → i+1) và clip chạy đang phát; chia theo
 * góc giữa hướng chạy và đường VAI: tới < 30°, ngang 60–120°, lùi > 150°. Pop = đổi vectơ đổ giữa hai khung chạy liên tiếp.
 */
export function leanStats(log: GaitLog): LeanStats {
  const c = log.c;
  const out: LeanStats = { fwd: bin(), strafe: bin(), back: bin(), pops: [] };
  let prevX = NaN;
  let prevZ = NaN;
  for (let i = 1; i < log.n - 1; i++) {
    const dt = (c.t[i + 1]! - c.t[i - 1]!) / 1000;
    const bx = (c.rx[i + 1]! - c.rx[i - 1]!) / dt;
    const bz = (c.rz[i + 1]! - c.rz[i - 1]!) / dt;
    if (!c.ok[i] || !(dt > 0) || Math.hypot(bx, bz) < 1 || !running(c, i)) {
      prevX = NaN;
      continue;
    }
    const mv = Math.atan2(bx, bz);
    const vx = c.dx[i]! - c.hx[i]!;
    const vy = c.dy[i]! - c.hy[i]!;
    const vz = c.dz[i]! - c.hz[i]!;
    const along = vx * Math.sin(mv) + vz * Math.cos(mv);
    const perp = vx * Math.cos(mv) - vz * Math.sin(mv);
    const sh = c.shoulder[i]!;
    const chf = vx * Math.sin(sh) + vz * Math.cos(sh);
    const lx = Math.atan2(vx, vy) * DEG;
    const lz = Math.atan2(vz, vy) * DEG;
    if (Number.isFinite(prevX)) out.pops.push(Math.hypot(lx - prevX, lz - prevZ));
    prevX = lx;
    prevZ = lz;
    const phi = Math.abs(wrap(mv - sh)) * DEG;
    const b = phi < 30 ? out.fwd : phi >= 60 && phi <= 120 ? out.strafe : phi > 150 ? out.back : null;
    if (!b) continue;
    b.n++;
    b.mv.push(Math.atan2(along, vy) * DEG);
    b.side.push(Math.abs(Math.atan2(perp, vy) * DEG));
    b.ch.push(Math.atan2(chf, vy) * DEG);
  }
  return out;
}

export function mergeLean(xs: readonly LeanStats[]): LeanStats {
  const out: LeanStats = { fwd: bin(), strafe: bin(), back: bin(), pops: [] };
  for (const x of xs) {
    for (const k of ['fwd', 'strafe', 'back'] as const) {
      out[k].n += x[k].n;
      out[k].mv.push(...x[k].mv);
      out[k].side.push(...x[k].side);
      out[k].ch.push(...x[k].ch);
    }
    out.pops.push(...x.pops);
  }
  return out;
}

/** Bảng mốc trúng (s) theo id chiêu: max(`cast` > 0, mọi `hitAt`) của mọi đối tượng có `id` + mảng `hitAt` trong methods.json + skills.json (như `cast60.mjs`). */
let strikeMap: Map<string, number> | null = null;
export function strikeAtOf(id: string): number | undefined {
  if (id === 'basic') return BASIC_STRIKE;
  if (!strikeMap) {
    const m = new Map<string, number>();
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (!o || typeof o !== 'object') return;
      const r = o as { id?: unknown; hitAt?: unknown; cast?: unknown };
      if (typeof r.id === 'string' && Array.isArray(r.hitAt)) m.set(r.id, Math.max(typeof r.cast === 'number' && r.cast > 0 ? r.cast : 0, ...(r.hitAt as number[])));
      Object.values(o).forEach(walk);
    };
    walk(METHODS);
    walk(SKILLS);
    strikeMap = m;
  }
  return strikeMap.get(id);
}

export interface StrikeRow {
  skill: string;
  moving: boolean;
  /** |ngực (Spine02) − hướng ngắm| ở khung chém (°). */
  chest: number;
  /** |lưỡi kiếm − hướng ngắm| (°); null khi kiếm dựng đứng (phần ngang ≤ 0,3). */
  blade: number | null;
  frame: number;
}

/**
 * Ngực / lưỡi kiếm so hướng mục tiêu ở KHUNG CHÉM (`cast60.mjs`): mỗi lần ra chiêu, khung chém = khung đầu tiên có số bước ≥ bước ra chiêu + mốc trúng × 30;
 * cách lần ra chiêu < 3 khung thì bỏ; "đang chạy" = gốc đi > 0,3 m từ lúc ra chiêu tới khung chém.
 */
export function strikeRows(log: GaitLog, strikeAt: (id: string) => number | undefined = strikeAtOf): StrikeRow[] {
  const c = log.c;
  const out: StrikeRow[] = [];
  for (const k of log.casts) {
    const h = strikeAt(k.skill);
    if (h === undefined) continue;
    const want = k.step + Math.round(h * SIM_HZ);
    let j = -1;
    for (let x = k.frame; x < log.n; x++)
      if (c.steps[x]! >= want) {
        j = x;
        break;
      }
    if (j < 0 || j - k.frame < 3) continue;
    const moving = Math.hypot(c.rx[j]! - c.rx[k.frame]!, c.rz[j]! - c.rz[k.frame]!) > 0.3;
    out.push({
      skill: k.skill,
      moving,
      chest: Math.abs(wrap(c.chest[j]! - k.aim)) * DEG,
      blade: c.bladeH[j]! > 0.3 ? Math.abs(wrap(c.blade[j]! - k.aim)) * DEG : null,
      frame: j,
    });
  }
  return out;
}

/** Tóm tắt một lần chạy kịch bản (hoặc gộp nhiều kịch bản). */
export interface GaitSummary {
  frames: number;
  slipR: FootSlip;
  slipL: FootSlip;
  reach: ReachStats;
  bob: BobStats;
  lean: LeanStats;
  strikes: StrikeRow[];
}

export function summarize(log: GaitLog, strikeAt?: (id: string) => number | undefined): GaitSummary {
  const s = stanceSlip(log);
  return { frames: log.n, slipR: s.R, slipL: s.L, reach: reachStats(log), bob: bobStats(log), lean: leanStats(log), strikes: strikeRows(log, strikeAt) };
}

/** Gộp tóm tắt nhiều kịch bản như harness gộp qua kịch bản (nhún chậu lấy của kịch bản `straight` nếu có, không thì lần đầu có số). */
export function mergeSummaries(xs: readonly { name: string; s: GaitSummary }[]): GaitSummary {
  const bob = xs.find((x) => x.name === 'straight' && x.s.bob.n)?.s.bob ?? xs.find((x) => x.s.bob.n)?.s.bob ?? { n: 0, mean: NaN, sd: NaN, p2p: NaN, stepP99: NaN };
  return {
    frames: xs.reduce((a, x) => a + x.s.frames, 0),
    slipR: mergeSlip(xs.map((x) => x.s.slipR)),
    slipL: mergeSlip(xs.map((x) => x.s.slipL)),
    reach: mergeReach(xs.map((x) => x.s.reach)),
    bob,
    lean: mergeLean(xs.map((x) => x.s.lean)),
    strikes: xs.flatMap((x) => x.s.strikes),
  };
}

/** Số gọn của bảng tóm tắt (một hàng chỉ số chính, đơn vị như nhật ký polish). */
export interface GaitDigest {
  /** Trôi chân đứng R | L (tỉ lệ) + tỉ lệ đứng (%). */
  slipR: number;
  slipL: number;
  plantR: number;
  plantL: number;
  /** Số khung ghim duỗi hết tầm + % trên khung ghim. */
  clampN: number;
  clampPct: number;
  /** Hạ hông (cm) tb / p95 / max. */
  dropMean: number;
  dropP95: number;
  dropMax: number;
  /** Độ đổ khi chạy tới / lùi (°); pop p99 / max (°). */
  leanFwd: number;
  leanBack: number;
  popP99: number;
  popMax: number;
  /** Ngực − mục tiêu ở khung chém khi chạy (°) tb / max; đứng tb; lưỡi kiếm khi chạy tb. */
  chestRun: number;
  chestRunMax: number;
  chestStill: number;
  bladeRun: number;
  /** Nhún chậu (chạy thẳng): sd / đỉnh − đáy (cm), bước p99 (mm). */
  bobSd: number;
  bobP2p: number;
  bobStep: number;
  frames: number;
}

export function digest(s: GaitSummary): GaitDigest {
  const run = s.strikes.filter((r) => r.moving);
  const still = s.strikes.filter((r) => !r.moving);
  const blade = run.map((r) => r.blade).filter((v): v is number => v !== null);
  const pops = s.lean.pops;
  return {
    slipR: s.slipR.slip,
    slipL: s.slipL.slip,
    plantR: s.slipR.planted * 100,
    plantL: s.slipL.planted * 100,
    clampN: s.reach.clamp,
    clampPct: s.reach.pinned ? (100 * s.reach.clamp) / s.reach.pinned : 0,
    dropMean: mean(s.reach.drops),
    dropP95: pct(s.reach.drops, 0.95),
    dropMax: s.reach.drops.length ? Math.max(...s.reach.drops) : NaN,
    leanFwd: mean(s.lean.fwd.mv),
    leanBack: mean(s.lean.back.mv),
    popP99: pct(pops, 0.99),
    popMax: pops.length ? Math.max(...pops) : NaN,
    chestRun: mean(run.map((r) => r.chest)),
    chestRunMax: run.length ? Math.max(...run.map((r) => r.chest)) : NaN,
    chestStill: mean(still.map((r) => r.chest)),
    bladeRun: mean(blade),
    bobSd: s.bob.sd,
    bobP2p: s.bob.p2p,
    bobStep: s.bob.stepP99,
    frames: s.frames,
  };
}

/** Kênh đo mỗi khung (đồ thị A/B + bộ đo): giá trị NaN = khung không áp dụng (không vẽ, không tính tb/p95/max). */
export const GAIT_SERIES = ['slip', 'lean', 'pop', 'reach', 'hip'] as const;
export type GaitSeries = (typeof GAIT_SERIES)[number];
export const SERIES_UNIT: Readonly<Record<GaitSeries, string>> = { slip: 'mm', lean: '°', pop: '°', reach: '', hip: 'cm' };

/**
 * Giá trị kênh của khung `i` (cần khung i−1 và i+1 cho hiệu trung tâm: gọi trễ một khung). slip = quãng chân đứng trôi khung i → i+1 (mm, chân lớn
 * nhất trong hai chân đang đứng theo clip khi chạy ổn định; khác harness ở chỗ lấy từng khung thay vì tỉ lệ cộng dồn); lean = đổ về hướng chạy (°)
 * khi chạy; pop = đổi vectơ đổ so với khung chạy trước (°); reach = độ duỗi lớn nhất của chân đang ghim; hip = chậu − gốc (cm) khi đang di chuyển.
 */
export function seriesAt(log: GaitLog, i: number, steady: (i: number) => boolean, out: Record<GaitSeries, number>, prevLean: { x: number; z: number }): void {
  const c = log.c;
  out.slip = out.lean = out.pop = out.reach = out.hip = NaN;
  if (i < 1 || i >= log.n - 1 || !c.ok[i]) return;
  if (steady(i - 1) && steady(i) && steady(i + 1)) {
    const bs = Math.hypot(c.rx[i + 1]! - c.rx[i]!, c.rz[i + 1]! - c.rz[i]!);
    if (bs >= 1e-3) {
      let m = NaN;
      if (c.pRlift[i]! < STANCE_LIFT && c.pRfwd[i]! <= 0) m = Math.hypot(c.rfx[i + 1]! - c.rfx[i]!, c.rfz[i + 1]! - c.rfz[i]!) * 1000;
      if (c.pLlift[i]! < STANCE_LIFT && c.pLfwd[i]! <= 0) {
        const v = Math.hypot(c.lfx[i + 1]! - c.lfx[i]!, c.lfz[i + 1]! - c.lfz[i]!) * 1000;
        m = Number.isFinite(m) ? Math.max(m, v) : v;
      }
      out.slip = m;
    }
  }
  const pr = c.pRl[i] && c.pRw[i]! >= 0.005 ? c.reachR[i]! : NaN;
  const pl = c.pLl[i] && c.pLw[i]! >= 0.005 ? c.reachL[i]! : NaN;
  out.reach = Number.isFinite(pr) ? (Number.isFinite(pl) ? Math.max(pr, pl) : pr) : pl;
  if (c.smov[i]) out.hip = (c.hy[i]! - c.ry[i]!) * 100;
  const dt = (c.t[i + 1]! - c.t[i - 1]!) / 1000;
  const bx = (c.rx[i + 1]! - c.rx[i - 1]!) / dt;
  const bz = (c.rz[i + 1]! - c.rz[i - 1]!) / dt;
  if (!(dt > 0) || Math.hypot(bx, bz) < 1 || !running(c, i)) {
    prevLean.x = NaN;
    return;
  }
  const mv = Math.atan2(bx, bz);
  const vx = c.dx[i]! - c.hx[i]!;
  const vy = c.dy[i]! - c.hy[i]!;
  const vz = c.dz[i]! - c.hz[i]!;
  out.lean = Math.atan2(vx * Math.sin(mv) + vz * Math.cos(mv), vy) * DEG;
  const lx = Math.atan2(vx, vy) * DEG;
  const lz = Math.atan2(vz, vy) * DEG;
  if (Number.isFinite(prevLean.x)) out.pop = Math.hypot(lx - prevLean.x, lz - prevLean.z);
  prevLean.x = lx;
  prevLean.z = lz;
}
