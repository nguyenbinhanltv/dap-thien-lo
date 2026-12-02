// Tự lái cho trận chơi tay (test, bot, công cụ đo, `__action.autopilot`): chạy ra khỏi vạch cảnh báo, áp sát quái gần nhất khi ngoài tầm,
// lùi ra khi bị vây và máu thấp; chiêu để chế độ tự động lo. Hàm thuần trên trạng thái `ActionSim`, không dùng RNG.
import type { ActionSim } from './sim';
import { ACTION_BASIC_RANGE, type ActionInput } from './types';

export function autopilot(sim: ActionSim): ActionInput {
  const me = sim.ent(0);
  const idle: ActionInput = { mx: 0, mz: 0, cast: -1, auto: true };
  if (!me || !me.alive) return idle;
  // 1) né vạch cảnh báo: chạy từ tâm vạch ra ngoài, pha thêm hướng về giữa sân để không bị dồn vào tường
  const A = sim.plan.arena;
  for (const t of sim.teles()) {
    let dx = me.x - t.x;
    let dz = me.z - t.z;
    const d = Math.hypot(dx, dz);
    if (d > t.r + me.r + 0.3) continue;
    if (d < 1e-3) {
      dx = A.cx - me.x || 1;
      dz = A.cz - me.z;
    }
    const l = Math.hypot(dx, dz) || 1;
    const edge = Math.max(Math.abs(me.x - A.cx), Math.abs(me.z - A.cz)) > A.half - 5 ? 1 : 0;
    const cx = (A.cx - me.x) / (Math.hypot(A.cx - me.x, A.cz - me.z) || 1);
    const cz = (A.cz - me.z) / (Math.hypot(A.cx - me.x, A.cz - me.z) || 1);
    const mx = dx / l + edge * cx;
    const mz = dz / l + edge * cz;
    const m = Math.hypot(mx, mz) || 1;
    return { ...idle, mx: mx / m, mz: mz / m };
  }
  let near: { x: number; z: number; d: number } | null = null;
  let crowd = 0;
  let cx = 0;
  let cz = 0;
  for (const e of sim.ents) {
    if (e.team !== 1 || !e.alive || !e.visible) continue;
    const d = Math.hypot(e.x - me.x, e.z - me.z) - e.r - me.r;
    if (!near || d < near.d) near = { x: e.x, z: e.z, d };
    if (d < 2.5) {
      crowd++;
      cx += e.x;
      cz += e.z;
    }
  }
  if (!near) return idle;
  // 2) bị vây đông khi máu thấp: lùi khỏi trọng tâm bầy
  if (crowd >= 5 && me.hp < me.hpMax * 0.35) {
    const dx = me.x - cx / crowd;
    const dz = me.z - cz / crowd;
    const d = Math.hypot(dx, dz) || 1;
    return { ...idle, mx: dx / d, mz: dz / d };
  }
  // 3) ngoài tầm đòn thường: áp sát
  if (near.d > ACTION_BASIC_RANGE * 0.8) {
    const dx = near.x - me.x;
    const dz = near.z - me.z;
    const d = Math.hypot(dx, dz) || 1;
    return { ...idle, mx: dx / d, mz: dz / d };
  }
  return idle;
}
