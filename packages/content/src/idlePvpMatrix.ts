// pnpm idle:pvp — ma trận Luận Đạo giữa các hướng tu: mỗi cặp đánh nhiều trận có hạt (đổi bên A/B), cùng cấp và cùng trang bị tham chiếu,
// build được nhân HP/ATK để ngang lực chiến rồi áp hệ số PvP (`pvpBuild`).
//   Tham số: --levels=20,35,47 --n=20 --q=2 --plus=3 --limit=0.6 --equallc=0 (bỏ chuẩn hóa lực chiến) --nopvp (bỏ hệ số PvP)
//   --fit-special: khớp riêng hướng đặc biệt (các hướng khác giữ nguyên).
//   --fit: khớp lại `PVP_PATH_SCALE` (từng mốc cấp × từng mốc trang bị), in bảng số để dán vào idlePvp.ts. Tham số --iters --gain --n.
// In tỉ lệ thắng của hàng trước cột (hòa/hết giờ tính nửa), trung bình mỗi hướng và cảnh báo hướng ngoài [1−limit, limit].
import { hashSeed, IDLE_PATHS, IDLE_PVP_PATHS, simulateBattle, type IdleBuild, type Quality } from '@dtl/shared';
import { IDLE_MARK_RULES, refBuild, type RefGear } from './idleBuild';
import { lcOf, scaleBuild } from './idleMeasure';
import { PVP_ANCHOR_LEVELS, PVP_GEARS, PVP_PATH_SCALE, pvpBuild } from './idlePvp';

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

let usePvp = true;

/** Build tham chiếu của hướng `p`; `lcTarget` > 0 thì nhân HP/ATK để lực chiến đúng mức đó; rồi áp hệ số PvP (theo lực chiến CHƯA chuẩn hóa). */
function buildAt(p: string, level: number, gear: RefGear, lcTarget: number): IdleBuild {
  const b = refBuild(p, level, gear);
  const lc0 = lcOf(b).lc;
  const scaled = lcTarget > 0 ? scaleBuild(b, lcTarget / lc0) : b;
  return usePvp ? pvpBuild(scaled, lc0) : scaled;
}

/** Tỉ lệ thắng của `a` trước `b` (0..1) qua `n` hạt. */
export function pvpWinRate(a: string, b: string, level: number, gear: RefGear, n: number, lcTarget = 0): number {
  return pvpDuel(a, b, level, gear, n, lcTarget).win;
}

/** Kết quả đối đầu: `win` (thắng 1, hòa 0,5) và `margin` = HP còn lại của `a` trừ HP còn lại của `b` (−1..1, liên tục, dùng để khớp hệ số). */
export function pvpDuel(a: string, b: string, level: number, gear: RefGear, n: number, lcTarget = 0): { win: number; margin: number } {
  const ba = buildAt(a, level, gear, lcTarget);
  const bb = buildAt(b, level, gear, lcTarget);
  let score = 0;
  let margin = 0;
  for (let i = 0; i < n; i++) {
    const seed = hashSeed('pvpmx', a, b, level, i);
    const r1 = simulateBattle({ seed, sideA: ba, sideB: { build: bb }, marks: IDLE_MARK_RULES, maxSec: 90, noEvents: true });
    score += r1.winner === 'A' ? 1 : r1.winner === 'B' ? 0 : 0.5;
    margin += r1.stats.hpFracA - r1.stats.hpFracB;
    const r2 = simulateBattle({ seed, sideA: bb, sideB: { build: ba }, marks: IDLE_MARK_RULES, maxSec: 90, noEvents: true });
    score += r2.winner === 'B' ? 1 : r2.winner === 'A' ? 0 : 0.5;
    margin += r2.stats.hpFracB - r2.stats.hpFracA;
  }
  return { win: score / (2 * n), margin: margin / (2 * n) };
}

export interface MatrixResult {
  level: number;
  paths: string[];
  /** rate[i][j] = tỉ lệ thắng của paths[i] trước paths[j]. */
  rate: number[][];
  avg: number[];
  /** Biên HP trung bình mỗi hướng (−1..1) so với các hướng còn lại. */
  mavg: number[];
  lc: number[];
}

export function pvpMatrix(level: number, gear: RefGear, n: number, paths: readonly string[] = IDLE_PVP_PATHS, equalLc = true): MatrixResult {
  const lcTarget = equalLc ? lcOf(refBuild('kiem_tu', level, gear)).lc : 0;
  const ps = [...paths];
  const rate = ps.map(() => ps.map(() => 0.5));
  const mg = ps.map(() => ps.map(() => 0));
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const d = pvpDuel(ps[i] as string, ps[j] as string, level, gear, n, lcTarget);
      rate[i]![j] = d.win;
      rate[j]![i] = 1 - d.win;
      mg[i]![j] = d.margin;
      mg[j]![i] = -d.margin;
    }
  }
  const avg = ps.map((_, i) => rate[i]!.reduce((s, x, j) => (j === i ? s : s + x), 0) / (ps.length - 1));
  const mavg = ps.map((_, i) => mg[i]!.reduce((s, x, j) => (j === i ? s : s + x), 0) / (ps.length - 1));
  const lc = ps.map((p) => lcOf(refBuild(p, level, gear)).lc);
  return { level, paths: ps, rate, avg, mavg, lc };
}

function fit(): void {
  const nF = Number(arg('n', '8'));
  const iters = Number(arg('iters', '60'));
  for (const p of IDLE_PATHS) PVP_PATH_SCALE[p] = PVP_ANCHOR_LEVELS.map(() => PVP_GEARS.map(() => 1));
  PVP_ANCHOR_LEVELS.forEach((lv, k) => {
    PVP_GEARS.forEach((gear, g) => {
      const cur: number[] = IDLE_PATHS.map(() => 1);
      let best = [...cur];
      let bestWorst = 9;
      for (let it = 0; it < iters; it++) {
        IDLE_PATHS.forEach((p, i) => ((PVP_PATH_SCALE[p] as number[][])[k]![g] = cur[i] as number));
        const m = pvpMatrix(lv, gear, nF);
        const worst = Math.max(...m.avg.map((a) => Math.abs(a - 0.5)));
        if (worst < bestWorst) {
          bestWorst = worst;
          best = [...cur];
        }
        const step = Number(arg('gain', '0.6')) / Math.sqrt(it + 1);
        IDLE_PATHS.forEach((_, i) => (cur[i] = (cur[i] as number) * Math.exp(-step * ((m.mavg[i] as number) + (m.avg[i] as number) - 0.5))));
      }
      IDLE_PATHS.forEach((p, i) => ((PVP_PATH_SCALE[p] as number[][])[k]![g] = best[i] as number));
      console.log(`cấp ${lv} trang bị q${gear.q}+${gear.plus}: lệch thắng TB lớn nhất ${(bestWorst * 100).toFixed(0)}%`);
    });
  });
  const out = Object.fromEntries(Object.entries(PVP_PATH_SCALE).map(([k, v]) => [k, v.map((row) => row.map((x) => Math.round(x * 100) / 100))]));
  console.log('PVP_PATH_SCALE = ' + JSON.stringify(out));
}

/**
 * Khớp riêng hệ số PvP của hướng đặc biệt (các hướng khác GIỮ NGUYÊN bảng đã duyệt): mỗi mốc cấp ≥ 30 × mốc trang bị, chỉnh `PVP_PATH_SCALE[hướng]` tới khi tỉ lệ thắng
 * trung bình trước 9 hướng còn lại ≈ 50% (cùng lực chiến). Mốc cấp < 30 (hướng chưa mở) lấy bằng mốc 35. In dòng dán vào idlePvp.ts. Tham số: --special=tuyet_thuc --n --iters --gain.
 */
function fitSpecial(): void {
  const sp = arg('special', 'tuyet_thuc');
  const nF = Number(arg('n', '8'));
  const iters = Number(arg('iters', '14'));
  const others = IDLE_PATHS.filter((p) => p !== sp);
  const tbl = PVP_ANCHOR_LEVELS.map(() => PVP_GEARS.map(() => 1));
  PVP_PATH_SCALE[sp] = tbl;
  PVP_ANCHOR_LEVELS.forEach((lv, k) => {
    if (lv < 30) return;
    PVP_GEARS.forEach((gear, g) => {
      const lcTarget = lcOf(refBuild('kiem_tu', lv, gear)).lc;
      let cur = 1;
      let best = 1;
      let bestDev = 9;
      for (let it = 0; it < iters; it++) {
        tbl[k]![g] = cur;
        let w = 0;
        let m = 0;
        for (const o of others) {
          const d = pvpDuel(sp, o, lv, gear, nF, lcTarget);
          w += d.win;
          m += d.margin;
        }
        const avg = w / others.length;
        const mavg = m / others.length;
        const dev = Math.abs(avg - 0.5) + Math.abs(mavg) * 0.5;
        if (dev < bestDev) {
          bestDev = dev;
          best = cur;
        }
        cur *= Math.exp(-(Number(arg('gain', '0.8')) / Math.sqrt(it + 1)) * (mavg + (avg - 0.5)));
      }
      tbl[k]![g] = best;
      console.log(`cấp ${lv} q${gear.q}+${gear.plus}: hệ số ${best.toFixed(3)} (lệch ${(bestDev * 100).toFixed(0)}%)`);
    });
  });
  // mốc cấp < 30: bằng mốc 35 (không dùng được, chỉ để bảng đủ kích thước)
  const first = PVP_ANCHOR_LEVELS.findIndex((l) => l >= 30);
  for (let k = 0; k < first; k++) tbl[k] = [...(tbl[first] as number[])];
  console.log(`${sp}: ` + JSON.stringify(tbl.map((r) => r.map((x) => Math.round(x * 100) / 100))));
}

if (process.argv[1]?.endsWith('idlePvpMatrix.ts')) {
  if (process.argv.includes('--fit-special')) {
    usePvp = true;
    fitSpecial();
  } else if (process.argv.includes('--fit')) {
    usePvp = true;
    fit();
  } else {
    if (process.argv.includes('--nopvp')) usePvp = false;
    const levels = arg('levels', '20,35,47').split(',').map(Number);
    const n = Number(arg('n', '20'));
    const gear: RefGear = { q: Number(arg('q', '2')) as Quality, plus: Number(arg('plus', '3')) };
    const limit = Number(arg('limit', '0.6'));
    const equalLc = arg('equallc', '1') !== '0';
    let bad = 0;
    for (const lv of levels) {
      const m = pvpMatrix(lv, gear, n, IDLE_PVP_PATHS, equalLc);
      console.log(`\n== Luận Đạo cấp ${lv} (trang bị q=${gear.q} +${gear.plus}, n=${n}×2, ${equalLc ? 'cùng lực chiến' : 'lực chiến gốc'}${usePvp ? ', hệ số PvP' : ''}) — hàng thắng cột`);
      console.log(['        '.slice(0, 10), ...m.paths.map((p) => p.slice(0, 7).padStart(7))].join(' '));
      m.paths.forEach((p, i) => console.log([p.padEnd(10), ...m.rate[i]!.map((x, j) => (i === j ? '   -   ' : `${(x * 100).toFixed(0)}%`.padStart(7)))].join(' ')));
      m.paths.forEach((p, i) => {
        const flag = (m.avg[i] as number) > limit || (m.avg[i] as number) < 1 - limit ? '  <-- LỆCH' : '';
        if (flag) bad++;
        console.log(`${p.padEnd(11)} TB ${((m.avg[i] as number) * 100).toFixed(0)}%  LC ${Math.round(m.lc[i] as number)}${flag}`);
      });
    }
    console.log(bad ? `\n${bad} hướng vượt ngưỡng ${limit * 100}%` : `\nKhông hướng nào vượt ngưỡng ${limit * 100}%`);
  }
}
