// Tự lái cho trận Biển Quái (test, công cụ đo, `__action.autopilot`): né vạch cảnh báo, thả diều khi bị bầy quái lính vây (chạy khỏi trọng tâm bầy,
// lượn ngang, kéo về giữa sân khi sát tường), áp sát khi không còn gì trong tầm kiếm bay; chiêu để chế độ tự động lo. Hàm thuần trên trạng thái mô phỏng, không dùng RNG.
import type { ActionInput } from '../types';
import type { HordeSim } from './sim';

/** Bán kính đếm quái lính quanh mình và số con coi là "bị vây". */
const CROWD_R = 3.2;
const CROWD_N = 6;

export function hordeAutopilot(sim: HordeSim): ActionInput {
  const me = sim.ent(0);
  const idle: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };
  if (!me || !me.alive) return idle;
  const A = sim.plan.arena;
  const ccx = A.cx - me.x;
  const ccz = A.cz - me.z;
  const cl = Math.hypot(ccx, ccz) || 1;
  const edge = Math.max(Math.abs(ccx), Math.abs(ccz)) > A.half - 6 ? 1 : 0;
  // 1) né vạch cảnh báo
  for (const t of sim.teles()) {
    let dx = me.x - t.x;
    let dz = me.z - t.z;
    const d = Math.hypot(dx, dz);
    if (d > t.r + me.r + 0.3) continue;
    if (d < 1e-3) {
      dx = ccx || 1;
      dz = ccz;
    }
    const l = Math.hypot(dx, dz) || 1;
    const mx = dx / l + (edge * ccx) / cl;
    const mz = dz / l + (edge * ccz) / cl;
    const m = Math.hypot(mx, mz) || 1;
    return { ...idle, mx: mx / m, mz: mz / m };
  }
  const fl = sim.field;
  // 2) bị vây: chạy khỏi trọng tâm bầy quanh mình, lượn ngang một chiều cố định, sát tường thì kéo về giữa sân
  const n = fl.n > 0 ? fl.circle(me.x, me.z, CROWD_R) : 0;
  if (n >= CROWD_N || (n >= 4 && me.hp < me.hpMax * 0.5)) {
    let sx = 0;
    let sz = 0;
    for (let k = 0; k < n; k++) {
      sx += fl.x[fl.out[k]!]!;
      sz += fl.z[fl.out[k]!]!;
    }
    let dx = me.x - sx / n;
    let dz = me.z - sz / n;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      dx = ccx / cl;
      dz = ccz / cl;
    } else {
      dx /= d;
      dz /= d;
    }
    const mx = dx - dz * 0.5 + (edge * 1.4 * ccx) / cl;
    const mz = dz + dx * 0.5 + (edge * 1.4 * ccz) / cl;
    const m = Math.hypot(mx, mz) || 1;
    return { ...idle, mx: mx / m, mz: mz / m };
  }
  // 3) không còn gì trong tầm kiếm bay: áp sát địch gần nhất (thực thể hoặc quái lính)
  let nx = 0;
  let nz = 0;
  let nd = Number.POSITIVE_INFINITY;
  for (const e of sim.ents) {
    if (e.team !== 1 || !e.alive || !e.visible) continue;
    const d = Math.hypot(e.x - me.x, e.z - me.z) - e.r - me.r;
    if (d < nd) {
      nd = d;
      nx = e.x;
      nz = e.z;
    }
  }
  const j = fl.n > 0 ? fl.nearest(me.x, me.z, A.half * 3) : -1;
  if (j >= 0 && fl.nearD - me.r < nd) {
    nd = fl.nearD - me.r;
    nx = fl.x[j]!;
    nz = fl.z[j]!;
  }
  if (Number.isFinite(nd) && nd > sim.spec.sword.range * 0.8) {
    const dx = nx - me.x;
    const dz = nz - me.z;
    const d = Math.hypot(dx, dz) || 1;
    return { ...idle, mx: dx / d, mz: dz / d };
  }
  return idle;
}

/** Bán kính vòng chạy của `hordeKite` quanh tâm sân (m). */
const KITE_R = 11;

/**
 * Bot thả diều đơn giản (công cụ cân bằng `pnpm idle:balance --horde`): chạy vòng quanh tâm sân ở bán kính `KITE_R` (ngược chiều kim đồng hồ),
 * né vạch cảnh báo như `hordeAutopilot`; chiêu để chế độ tự động lo. Thay cho người chơi biết chạy, không phải chiến thuật tối ưu.
 */
export function hordeKite(sim: HordeSim): ActionInput {
  const me = sim.ent(0);
  const idle: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };
  if (!me || !me.alive) return idle;
  for (const t of sim.teles()) {
    const dx = me.x - t.x;
    const dz = me.z - t.z;
    const d = Math.hypot(dx, dz);
    if (d > t.r + me.r + 0.3) continue;
    if (d < 1e-3) return { ...idle, mx: 1, mz: 0 };
    return { ...idle, mx: dx / d, mz: dz / d };
  }
  const A = sim.plan.arena;
  const rx = me.x - A.cx;
  const rz = me.z - A.cz;
  const d = Math.hypot(rx, rz);
  if (d < 0.5) return { ...idle, mx: 1, mz: 0 };
  const ux = rx / d;
  const uz = rz / d;
  const pull = Math.max(-1, Math.min(1, (KITE_R - d) / 3));
  const mx = -uz + ux * pull;
  const mz = ux + uz * pull;
  const m = Math.hypot(mx, mz) || 1;
  return { ...idle, mx: mx / m, mz: mz / m };
}
