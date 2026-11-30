// Đo sức mạnh build idle: tỉ lệ thắng, hệ số sức mạnh tối thiểu, DPS/EHP/lực chiến. Không đọc argv (server cũng dùng).
import { companionSustain, ehp, hashSeed, idleCombatPower, simulateBattle, type IdleBuild } from '@dtl/shared';
import { bossBattle, IDLE_MARK_RULES } from './idleBuild';
import { IDLE_BOSSES } from './idle';

export interface RunStat {
  win: number;
  sec: number;
  hp: number;
}

export function winRate(fn: (seed: number) => { winner: string; seconds: number; hpFrac: number } | null, n: number, tag: string): RunStat {
  let w = 0;
  let sec = 0;
  let hp = 0;
  for (let i = 0; i < n; i++) {
    const r = fn(hashSeed(tag, i));
    if (!r) return { win: NaN, sec: NaN, hp: NaN };
    if (r.winner === 'A') w++;
    sec += r.seconds;
    hp += r.hpFrac;
  }
  return { win: w / n, sec: sec / n, hp: hp / n };
}

/** Nhân HP và ATK của build lên `s` lần (LC tỉ lệ thuận với `s`). */
export function scaleBuild(b: IdleBuild, s: number): IdleBuild {
  return { ...b, stats: { ...b.stats, hp: b.stats.hp * s, atk: b.stats.atk * s } };
}

/**
 * Hệ số sức mạnh tối thiểu để thắng (chia đôi theo log, 5 hạt, thắng ≥ 3/5). Trận mô phỏng gần như xác định nên tỉ lệ thắng là hàm bậc thang
 * theo sức mạnh; đại lượng này (nhân với LC của build) chính là **LC khuyến nghị** của Tầng/Ải Chủ.
 */
export function requiredScale(b: IdleBuild, run: (b: IdleBuild, seed: number) => string | null, tag: string): number {
  const wins = (s: number): boolean => {
    let w = 0;
    for (let i = 0; i < 5; i++) if (run(scaleBuild(b, s), hashSeed(tag, i)) === 'A') w++;
    return w >= 3;
  };
  let lo = 0.05;
  let hi = 40;
  if (!wins(hi)) return Number.POSITIVE_INFINITY;
  if (wins(lo)) return lo;
  for (let i = 0; i < 14; i++) {
    const mid = Math.sqrt(lo * hi);
    if (wins(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** DPS tham chiếu: 30 s vào bù nhìn (HP rất lớn, không đánh), DEF theo cấp. */
export function dpsRef(build: IdleBuild, seconds = 30): number {
  const dummy = { id: 'dummy', level: build.stats.level, hp: 1e12, atk: 0, def: 5 * build.stats.level, attackCd: 2 };
  const r = simulateBattle({ seed: 1, maxSec: seconds, sideA: build, sideB: { waves: [{ groups: [{ enemy: dummy, count: 1, row: 'front', arriveSec: 0 }] }] }, marks: IDLE_MARK_RULES, noEvents: true });
  return r.stats.dmgDealtA / seconds;
}

export function lcOf(build: IdleBuild): { dps: number; ehp: number; lc: number } {
  const d = dpsRef(build);
  const e = ehp(build.stats, build.stats.level) * (1 + companionSustain(build.companion));
  return { dps: d, ehp: e, lc: idleCombatPower(d, e) };
}


/**
 * Lực chiến hiển thị của một Ải Chủ (cùng công thức `idleCombatPower` của người chơi): DPS = ATK / chu kỳ đòn (+ đòn đặc biệt), EHP = HP.
 * Ước lượng để so với Lực chiến của mình (chip "LC" cạnh chân dung Ải Chủ), không dùng để quyết thắng thua. 0 nếu không có Ải Chủ.
 */
export function bossPower(bossId: string): number {
  const def = IDLE_BOSSES.find((b) => b.id === bossId);
  const bb = def && bossBattle(def.stage, def.tier);
  const en = bb?.waves[0]?.groups[0]?.enemy;
  if (!en) return 0;
  const dps = en.atk > 0 ? en.atk / Math.max(0.1, en.attackCd) + (en.special ? (en.atk * en.special.mul) / Math.max(0.1, en.special.cd) : 0) : 0;
  return Math.round(idleCombatPower(dps, en.hp));
}
