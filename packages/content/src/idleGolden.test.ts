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

const PATHS = ['kiem_tu'];

function farmCase(seed: number): IdleBattleResult {
  const st = IDLE_STAGES[(seed * 3) % IDLE_STAGES.length]!;
  const tier = 1 + ((seed * 7) % st.tiers);
  const lv = Math.max(1, Math.round(st.enemyLevel + st.levelPerTier * (tier - 1)));
  const path = PATHS[seed % PATHS.length]!;
  const b = withComp(refBuild(path, Math.max(1, lv), { q: (seed % 5) as 0, plus: seed % 4 }), seed);
  return simulateBattle({ seed: 1000 + seed, sideA: b, sideB: { waves: stageWaves(st, tier) }, marks: IDLE_MARK_RULES });
}

function bossCase(seed: number): IdleBattleResult {
  const bd = IDLE_BOSSES[(seed * 5) % IDLE_BOSSES.length]!;
  const st = IDLE_STAGES.find((s) => s.id === bd.stage)!;
  const lv = Math.max(1, Math.round(st.enemyLevel + st.levelPerTier * (bd.tier - 1)));
  const path = PATHS[(seed + 1) % PATHS.length]!;
  const b = withComp(refBuild(path, Math.max(1, lv + 2), { q: 3, plus: 3 }), seed);
  const sb = bossBattle(bd.stage, bd.tier)!;
  return simulateBattle({ seed: 2000 + seed, sideA: b, sideB: sb, marks: IDLE_MARK_RULES, maxSec: 120 });
}

function pvpCase(seed: number): IdleBattleResult {
  const lv = 30 + seed * 2;
  const a = withComp(refBuild(PATHS[seed % PATHS.length]!, lv, { q: 2, plus: 3 }), seed);
  const b = refBuild(PATHS[(seed + 1) % PATHS.length]!, lv + (seed % 3) - 1, { q: 3, plus: 1 });
  return simulateBattle({ seed: 3000 + seed, sideA: a, sideB: { build: b }, marks: IDLE_MARK_RULES });
}

const GOLDEN: Record<string, number[]> = {
  // 08/12: Lâm Thồn thành model, hết hướng `tuyet_thuc` → ca nào từng dùng hướng đó đổi băm; ca Kiếm tu (farm hạt chẵn, boss hạt lẻ) giữ nguyên băm cũ.
  farm: [659026273, 2803548129, 1245704128, 2724483839, 1041079077, 3800803494, 1021103124, 3467394023, 998373362, 698158134],
  boss: [3335283436, 1974196235, 2848418524, 1761260810, 4247611997, 3201376471, 2637731639, 1125429828, 433122843, 1868300],
  pvp: [221919994, 2652991406, 1369313873, 457420125, 2529757193, 3809620467, 507192069, 3153081361, 2094986919, 94016446],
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
  it('các ca vàng phủ đủ nhánh: thắng/thua, cơ chế Ải Chủ, ấn, Linh Bạn', () => {
    const all = [...Array.from({ length: 10 }, (_, i) => farmCase(i + 1)), ...Array.from({ length: 10 }, (_, i) => bossCase(i + 1)), ...Array.from({ length: 10 }, (_, i) => pvpCase(i + 1))];
    const ev = all.flatMap((r) => r.events);
    expect(new Set(all.map((r) => r.winner)).size).toBeGreaterThanOrEqual(2);
    // `stun` từng do Ngưng Thần Ấn (Lâm Thồn, đã gỡ 08/12) phủ; bộ Kiếm tu mẫu không choáng nên không đòi nữa (sim.test.ts vẫn thử choáng).
    for (const k of ['mech', 'mark', 'res', 'heal', 'wave'] as const) expect(ev.some((e) => e.e === k), k).toBe(true);
    expect(ev.some((e) => e.e === 'cast' && e.k === 'comp')).toBe(true);
  });
});
