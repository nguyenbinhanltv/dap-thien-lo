// Test vàng cho bộ mô phỏng idle: băm FNV nhật ký sự kiện + kết quả của 10 hạt × (cày Ải, Ải Chủ, Luận Đạo) bằng dữ liệu game thật.
// Chụp trước khi tách lõi chiến đấu (`packages/shared/src/idle/combatCore.ts`); mọi tái cấu trúc mô phỏng phải giữ nguyên các băm này.
// Đổi cân bằng/dữ liệu có chủ đích thì in băm mới bằng `IDLE_GOLDEN_PRINT=1` rồi dán tay vào `GOLDEN`.
import { describe, expect, it } from 'vitest';
import { hashSeed, simulateBattle, type IdleBattleResult, type IdleBuild, type IdleCompanionSim } from '@dtl/shared';
import { IDLE_BOSSES, IDLE_STAGES } from './idle';
import { bossBattle, IDLE_MARK_RULES, refBuild, stageWaves } from './idleBuild';

const COMPS: IdleCompanionSim[] = [
  { id: 'golden_strike', role: 'strike', element: 'kim', every: 4, power: 1.2 },
  { id: 'golden_guard', role: 'guard', every: 6, power: 0.05, guardOnLow: true },
  { id: 'golden_heal', role: 'support', every: 5, power: 0.04 },
];

const withComp = (b: IdleBuild, seed: number): IdleBuild => (seed % 4 === 3 ? b : { ...b, companion: COMPS[seed % 3] as IdleCompanionSim });

const digest = (r: IdleBattleResult): number =>
  hashSeed(JSON.stringify(r.events), JSON.stringify(r.stats), JSON.stringify(r.entities), r.winner, r.ticks, r.waveReached, r.wavesCleared);

const PATHS = ['kiem_tu', 'tuyet_thuc'];

function farmCase(seed: number): IdleBattleResult {
  const st = IDLE_STAGES[(seed * 3) % IDLE_STAGES.length]!;
  const tier = 1 + ((seed * 7) % st.tiers);
  const lv = Math.max(1, Math.round(st.enemyLevel + st.levelPerTier * (tier - 1)));
  const path = PATHS[seed % 2]!;
  const b = withComp(refBuild(path, Math.max(path === 'tuyet_thuc' ? 30 : 1, lv), { q: (seed % 5) as 0, plus: seed % 4 }), seed);
  return simulateBattle({ seed: 1000 + seed, sideA: b, sideB: { waves: stageWaves(st, tier) }, marks: IDLE_MARK_RULES });
}

function bossCase(seed: number): IdleBattleResult {
  const bd = IDLE_BOSSES[(seed * 5) % IDLE_BOSSES.length]!;
  const st = IDLE_STAGES.find((s) => s.id === bd.stage)!;
  const lv = Math.max(1, Math.round(st.enemyLevel + st.levelPerTier * (bd.tier - 1)));
  const path = PATHS[(seed + 1) % 2]!;
  const b = withComp(refBuild(path, Math.max(path === 'tuyet_thuc' ? 30 : 1, lv + 2), { q: 3, plus: 3 }), seed);
  const sb = bossBattle(bd.stage, bd.tier)!;
  return simulateBattle({ seed: 2000 + seed, sideA: b, sideB: sb, marks: IDLE_MARK_RULES, maxSec: 120 });
}

function pvpCase(seed: number): IdleBattleResult {
  const lv = 30 + seed * 2;
  const a = withComp(refBuild(PATHS[seed % 2]!, lv, { q: 2, plus: 3 }), seed);
  const b = refBuild(PATHS[(seed + 1) % 2]!, lv + (seed % 3) - 1, { q: 3, plus: 1 });
  return simulateBattle({ seed: 3000 + seed, sideA: a, sideB: { build: b }, marks: IDLE_MARK_RULES });
}

const GOLDEN: Record<string, number[]> = {
  farm: [1289682881, 2803548129, 3581883197, 2724483839, 1591542855, 3800803494, 1921398234, 3467394023, 2983004272, 698158134],
  boss: [3335283436, 227979130, 2848418524, 217528846, 4247611997, 2438261419, 2637731639, 3171747287, 433122843, 3475248306],
  pvp: [4033155130, 2844974158, 3550105353, 7459324, 634289866, 1935862356, 1849897462, 3598885512, 2351273585, 735554365],
};

describe('idle: test vàng mô phỏng (băm nhật ký)', () => {
  const cases = { farm: farmCase, boss: bossCase, pvp: pvpCase } as const;
  for (const [kind, fn] of Object.entries(cases)) {
    it(`${kind}: 10 hạt giữ nguyên băm`, () => {
      const got = Array.from({ length: 10 }, (_, i) => digest(fn(i + 1)));
      if (process.env.IDLE_GOLDEN_PRINT) console.log(kind, JSON.stringify(got));
      expect(got).toEqual(GOLDEN[kind]);
    });
  }
  it('các ca vàng phủ đủ nhánh: thắng/thua, cơ chế Ải Chủ, ấn, Linh Bạn, nội tại', () => {
    const all = [...Array.from({ length: 10 }, (_, i) => farmCase(i + 1)), ...Array.from({ length: 10 }, (_, i) => bossCase(i + 1)), ...Array.from({ length: 10 }, (_, i) => pvpCase(i + 1))];
    const ev = all.flatMap((r) => r.events);
    expect(new Set(all.map((r) => r.winner)).size).toBeGreaterThanOrEqual(2);
    for (const k of ['mech', 'mark', 'stun', 'res', 'heal', 'wave'] as const) expect(ev.some((e) => e.e === k), k).toBe(true);
    expect(ev.some((e) => e.e === 'cast' && e.k === 'comp')).toBe(true);
    expect(ev.some((e) => e.e === 'cast' && e.s === 'skl_sat_y_tu_loi')).toBe(true);
  });
});
