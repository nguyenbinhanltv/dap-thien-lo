// pnpm idle:comp — bảng Δ Lực chiến của Linh Bạn (P7-3, cổng G7b): hướng tu × Linh Bạn × cấp nhân vật × cấp Linh Bạn.
//   Tham số: --levels=24,35,47 --lb=1,5,10 --json=<file>
// Δ LC = LC(có bạn) / LC(không bạn) − 1, cùng bộ trang bị mẫu của `idle:balance` (q = tầng cảnh giới). Mục tiêu: trần ≤ +8% ở cấp bạn tối đa
// (`COMPANION_LC_CAP`), đo trung bình các hướng. LC của bạn hộ/trợ dùng `companionSustain` (EHP cộng thêm), bạn xung nằm trong DPS mô phỏng.
import fs from 'node:fs';
import { COMPANIONS, COMPANION_MAX_LEVEL, IDLE_PATHS, companionSim, type Quality } from '@dtl/shared';
import { refBuild } from './idleBuild';
import { lcOf } from './idleMeasure';

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
/** Trần đóng góp LC ở cấp bạn tối đa (trung bình các hướng). */
export const COMPANION_LC_CAP = 0.08;

export interface CompRow {
  path: string;
  level: number;
  lb: string;
  lbLevel: number;
  lc0: number;
  lc1: number;
  delta: number;
}

/** Phẩm chất trang bị mẫu theo cấp (xấp xỉ bảng của `idle:balance`: +1 phẩm mỗi ~12 cấp, tối đa 4). */
const gearQ = (level: number): Quality => Math.min(4, Math.floor(level / 12)) as Quality;

export function companionTable(levels: number[], lbLevels: number[]): CompRow[] {
  const rows: CompRow[] = [];
  for (const path of IDLE_PATHS) {
    for (const level of levels) {
      const base = refBuild(path, level, { q: gearQ(level), plus: 0, bpLevel: Math.max(1, Math.floor(level / 6)) });
      const lc0 = lcOf(base).lc;
      for (const c of COMPANIONS) {
        for (const lbLevel of lbLevels) {
          const lc1 = lcOf({ ...base, companion: companionSim(c, lbLevel) }).lc;
          rows.push({ path, level, lb: c.id, lbLevel, lc0, lc1, delta: lc1 / lc0 - 1 });
        }
      }
    }
  }
  return rows;
}

const pct = (x: number): string => (x >= 0 ? '+' : '') + (x * 100).toFixed(1) + '%';

if (process.argv[1]?.endsWith('idleCompanion.ts')) {
  const levels = arg('levels', '24,35,47').split(',').map(Number);
  const lbLevels = arg('lb', `1,5,${COMPANION_MAX_LEVEL}`).split(',').map(Number);
  const rows = companionTable(levels, lbLevels);
  console.log(`Δ LC của Linh Bạn (trung bình 9 hướng tu), trần mục tiêu ${pct(COMPANION_LC_CAP)} ở cấp bạn ${COMPANION_MAX_LEVEL}`);
  for (const c of COMPANIONS) {
    for (const level of levels) {
      const cells = lbLevels.map((lb) => {
        const r = rows.filter((x) => x.lb === c.id && x.level === level && x.lbLevel === lb);
        const avg = r.reduce((s, x) => s + x.delta, 0) / r.length;
        const mx = Math.max(...r.map((x) => x.delta));
        const mn = Math.min(...r.map((x) => x.delta));
        return `bạn cấp ${lb}: ${pct(avg)} (${pct(mn)}…${pct(mx)})`;
      });
      console.log(`${c.id.padEnd(26)} cấp ${String(level).padEnd(3)} ${cells.join(' | ')}`);
    }
  }
  const json = arg('json', '');
  if (json) fs.writeFileSync(json, JSON.stringify(rows));
}
