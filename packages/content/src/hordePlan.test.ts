import { describe, expect, it } from 'vitest';
import { ACTION_DT, HEF_KILL, HEF_SKILL, HEV_FX, HEV_HIT, HFX_CAST, HFX_HIT, HordeSim, SEA_ALIVE_MAX, SEA_PEAKS, SEA_SWORD, STAGE_CENTER, clampHordeShape, hordeAutopilot, hordeRefHit, hordeTotals, type HordePlan } from '@dtl/shared';
import { HORDE_KITS, IDLE_STAGES } from './idle';
import { HORDE_REF_GEAR, hordePlan, refBuild } from './idleBuild';

const play = (plan: HordePlan): { sim: HordeSim; maxAlive: number; minHp: number } => {
  const sim = new HordeSim(plan);
  let maxAlive = 0;
  let minHp = 1;
  while (!sim.ended) {
    sim.step(ACTION_DT, hordeAutopilot(sim));
    maxAlive = Math.max(maxAlive, sim.minions());
    const me = sim.ent(0)!;
    minHp = Math.min(minHp, me.hp / me.hpMax);
  }
  return { sim, maxAlive, minHp };
};

describe('horde: hordePlan từ dữ liệu thật', () => {
  it('Ải đầu: bầy lính từ quái thường của Ải, một đòn thường tham chiếu là chết, ba đỉnh tinh anh; Ải Chủ giữ nguyên; Ải lạ trả null', () => {
    const b = refBuild('kiem_tu', 8, HORDE_REF_GEAR);
    const p = hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })!;
    expect(p.arena.cx).toBe(STAGE_CENTER.x);
    const t = hordeTotals(p);
    const normals = IDLE_STAGES[0]!.waves.filter((w) => !w.elite).reduce((s, w) => s + w.groups.reduce((a, g) => a + g.count, 0), 0);
    expect(t.minions).toBeGreaterThanOrEqual(normals * 20);
    expect(t.elites).toBeGreaterThanOrEqual(SEA_PEAKS * 3);
    expect(p.horde.types.length).toBeGreaterThan(0);
    // mọi loại lính phải là quái có model (trình bày vẽ bằng VAT theo id quái)
    for (const ty of p.horde.types) {
      expect(ty.enemy.id.startsWith('mon_')).toBe(true);
      const ref = refBuild('kiem_tu', Math.max(1, Math.round(ty.enemy.level)), HORDE_REF_GEAR);
      expect(ty.enemy.hp).toBeLessThan(hordeRefHit(ref, ty.enemy));
    }
    expect(p.horde.aliveMax).toBe(SEA_ALIVE_MAX.desktop);
    expect(hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1, low: true })!.horde.aliveMax).toBe(SEA_ALIVE_MAX.low);
    const bp = hordePlan(refBuild('kiem_tu', 12, HORDE_REF_GEAR), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 1 })!;
    expect(bp.boss).toBeDefined();
    expect(hordeTotals(bp)).toMatchObject({ minions: 0, bosses: 1 });
    expect(hordePlan(b, { mode: 'farm', stage: 'khong_co', tier: 1, seed: 1 })).toBeNull();
    expect(hordePlan(b, { mode: 'boss', stage: 'ai_nk_1', tier: 3, seed: 1 })).toBeNull();
  });

  it('mọi Ải dựng được kế hoạch Tầng 1 và Tầng 10 với đủ lính và tinh anh', () => {
    const b = refBuild('kiem_tu', 30, HORDE_REF_GEAR);
    for (const st of IDLE_STAGES) {
      for (const tier of [1, 10]) {
        const p = hordePlan(b, { mode: 'farm', stage: st.id, tier, seed: 2 })!;
        const t = hordeTotals(p);
        expect(t.minions, st.id).toBeGreaterThan(0);
        expect(t.elites, st.id).toBeGreaterThanOrEqual(9);
        expect(p.horde.types.every((x) => x.enemy.hp >= 1 && x.enemy.atk >= 0)).toBe(true);
      }
    }
  });

  it('tự lái ở build tham chiếu thắng Ải đầu trong 85–150 giây; bản thấp không vượt trần 150', () => {
    for (const [lv, tier] of [[8, 1], [12, 5]] as const) {
      const b = refBuild('kiem_tu', lv, HORDE_REF_GEAR);
      const r = play(hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier, seed: 7 })!);
      const s = r.sim.summary;
      expect(s.winner, `cấp ${lv} Tầng ${tier}`).toBe('A');
      expect(s.kills).toBe(s.total);
      expect(s.sec).toBeGreaterThanOrEqual(85);
      expect(s.sec).toBeLessThanOrEqual(150);
      // H4: bộ chiêu vùng dọn nhanh hơn nhịp thủy triều của H1 (trước H4 sân lên 254–282 con), nên tự lái chỉ còn thấy khoảng 100–130 con cùng lúc.
      // H5 cân lại thủy triều / máu quái lính (docs/handbook/horde.md, mục H5): sân gần trần ở Ải đúng sức (bảng `pnpm idle:balance --horde`);
      // build tham chiếu ở Tầng thấp vượt sức Ải nhiều nên dọn nhanh, mốc dưới đây chỉ giữ cho bầy không biến mất hẳn.
      expect(r.maxAlive).toBeGreaterThan(50);
    }
    const low = play(hordePlan(refBuild('kiem_tu', 8, HORDE_REF_GEAR), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 7, low: true })!);
    expect(low.maxAlive).toBeLessThanOrEqual(SEA_ALIVE_MAX.low);
    expect(low.maxAlive).toBeGreaterThan(60);
    expect(low.sim.summary.winner).toBe('A');
    expect(low.sim.summary.sec).toBeLessThanOrEqual(150);
  });

  it('Ải Chủ ở Biển Quái: kiếm bay thay đòn thường, trận vẫn kết thúc có kết quả', () => {
    const r = play(hordePlan(refBuild('kiem_tu', 12, { q: 2, plus: 1 }), { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 3 })!);
    expect(r.sim.ended).toBe(true);
    expect(['A', 'B', 'timeout']).toContain(r.sim.summary.winner);
    expect(r.sim.ents.some((e) => e.boss)).toBe(true);
    expect(r.sim.ents.find((e) => e.boss)!.hp).toBeLessThan(r.sim.ents.find((e) => e.boss)!.hpMax);
  });
});

describe('horde: bộ chiêu vùng (H4) từ dữ liệu thật', () => {
  const kitOf = (path: string) => HORDE_KITS.find((k) => k.path === path)!.skills;

  it('mỗi chiêu trong bộ là chiêu thật của hướng tu, hình nằm trong miền hợp lệ, quỹ đạo quét kín vành; kế hoạch mang bộ chiêu theo hướng tu của build', () => {
    expect(HORDE_KITS.map((k) => k.path).sort()).toEqual(['kiem_tu', 'tuyet_thuc']);
    for (const k of HORDE_KITS) {
      const b = refBuild(k.path, 40, HORDE_REF_GEAR);
      const used = new Set([...b.tactics.map((t) => t.skill), ...(b.ult ? [b.ult.skill] : [])]);
      expect(new Set(k.skills.map((s) => s.skill)).size).toBe(k.skills.length);
      for (const s of k.skills) {
        expect(b.skills.some((x) => x.id === s.skill), `${k.path}: ${s.skill}`).toBe(true);
        // hình bầy THAY cả phần giải chiêu: chỉ gắn cho chiêu mà hình tái hiện đủ tác dụng (không lướt, hồi máu, khiên, thế, triệu tập; trận pháp thì không được có hồi máu)
        const sk = b.skills.find((x) => x.id === s.skill)!;
        expect(['damage', 'aoe', 'line', 'arc', 'formation'], `${s.skill}: ${sk.kind}`).toContain(sk.kind);
        expect((sk as { formation?: { heal?: number } }).formation?.heal ?? 0, s.skill).toBe(0);
        expect(clampHordeShape(s.shape), s.skill).toEqual(s.shape);
        if (s.shape.kind === 'orbit') expect(s.shape.spin * s.shape.every * s.shape.swords).toBeGreaterThanOrEqual(Math.PI * 2);
      }
      // mọi chiêu của Pháp Lệnh mẫu + tuyệt chiêu đều có hình bầy
      for (const id of used) expect(k.skills.some((s) => s.skill === id), `${k.path}: ${id} chưa có hình bầy`).toBe(true);
      const p = hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })!;
      expect(p.horde.kit).toEqual(k.skills);
      // trận Ải Chủ không mang bộ chiêu bầy (không có lớp vẽ bầy; chiêu giữ hình + VFX của chế độ chơi tay)
      expect(hordePlan(b, { mode: 'boss', stage: 'ai_nk_1', tier: 10, seed: 1 })!.horde.kit).toBeUndefined();
    }
    // bảng thiết kế Kiếm tu (brief Biển Quái): quạt 140° 8 m, mưa kiếm r6, 6–8 kiếm xoay r4 trong 6 s, 3 lưỡi trăng 16 m, tuyệt chiêu r20; kiếm bay 10 m xuyên 3
    const kt = Object.fromEntries(kitOf('kiem_tu').map((s) => [s.skill, s.shape]));
    expect(kt.skl_hoanh_kiem_pha_mach).toMatchObject({ kind: 'fan', range: 8 });
    expect((kt.skl_hoanh_kiem_pha_mach as { arc: number }).arc * (180 / Math.PI)).toBeCloseTo(140, 0);
    expect(kt.skl_thien_kiem_vu).toMatchObject({ kind: 'rain', radius: 6 });
    expect(kt.skl_phi_kiem_truy_hon).toMatchObject({ kind: 'orbit', radius: 4, dur: 6 });
    expect((kt.skl_phi_kiem_truy_hon as { swords: number }).swords).toBeGreaterThanOrEqual(6);
    expect(kt.skl_kiem_khi_tram).toMatchObject({ kind: 'line', len: 16, waves: 3 });
    expect(kt.skl_van_kiem_quy_tong).toMatchObject({ kind: 'drop', radius: 20 });
    expect(SEA_SWORD).toMatchObject({ range: 10, pierce: 3 });
    // hướng tu chưa có bộ chiêu bầy: kế hoạch không khai `kit`, chiêu đi đường cũ
    const other = { ...refBuild('kiem_tu', 12, HORDE_REF_GEAR), path: 'the_tu' };
    expect(hordePlan(other, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 1 })!.horde.kit).toBeUndefined();
  });

  it('trận thật: mỗi nhịp chiêu vùng hạ quái lính của build tham chiếu (≥ 90% đòn chiêu là hạ), Kiếm tu và Lâm Thồn đều thắng Ải đầu', () => {
    const rows: string[] = [];
    for (const [path, lv, tier] of [['kiem_tu', 8, 1], ['kiem_tu', 20, 10], ['tuyet_thuc', 30, 10]] as const) {
      const b = refBuild(path, lv, HORDE_REF_GEAR);
      const sim = new HordeSim(hordePlan(b, { mode: 'farm', stage: 'ai_nk_1', tier, seed: 7 })!);
      const fx = new Map<number, { casts: number; hits: number }>();
      let skillHits = 0;
      let skillKills = 0;
      let swordKills = 0;
      let maxAlive = 0;
      let minHp = 1;
      let best = 0;
      while (!sim.ended) {
        sim.step(ACTION_DT, hordeAutopilot(sim));
        const ev = sim.events;
        let now = 0;
        for (let k = 0; k < ev.n; k++) {
          if (ev.kind[k] === HEV_FX) {
            const r = fx.get(ev.type[k]!) ?? { casts: 0, hits: 0 };
            if (ev.flags[k] === HFX_CAST) r.casts++;
            else if (ev.flags[k] === HFX_HIT) r.hits++;
            fx.set(ev.type[k]!, r);
          } else if (ev.kind[k] === HEV_HIT) {
            const kill = (ev.flags[k]! & HEF_KILL) !== 0;
            if (ev.flags[k]! & HEF_SKILL) {
              skillHits++;
              if (kill) {
                skillKills++;
                now++;
              }
            } else if (kill) swordKills++;
          }
        }
        best = Math.max(best, now);
        maxAlive = Math.max(maxAlive, sim.minions());
        minHp = Math.min(minHp, sim.ent(0)!.hp / sim.ent(0)!.hpMax);
      }
      const s = sim.summary;
      rows.push(
        `${path} cấp ${lv} Tầng ${tier}: ${s.winner === 'A' ? 'thắng' : s.winner} ${s.sec.toFixed(0)} s, lính sống nhiều nhất ${maxAlive}, máu thấp nhất ${(minHp * 100).toFixed(0)}%, chiêu hạ ${skillKills}/${skillHits} đòn, kiếm bay hạ ${swordKills}, một bước hạ nhiều nhất ${best}; ` +
          [...fx.entries()].map(([i, r]) => `${sim.spec.kit![i]!.skill.replace('skl_', '')} ×${r.casts} (${r.hits} nhịp)`).join(', '),
      );
      expect(s.winner, rows.at(-1)).toBe('A');
      expect(s.kills).toBe(s.total);
      expect(skillHits).toBeGreaterThan(100);
      expect(skillKills / skillHits, rows.at(-1)).toBeGreaterThanOrEqual(0.9);
      expect(best).toBeGreaterThan(12);
      // mọi chiêu của bộ đã mở ở cấp này đều được tung
      for (const id of [...b.tactics.map((t) => t.skill), ...(b.ult ? [b.ult.skill] : [])]) expect(fx.get(sim.kitIndex(id))?.casts ?? 0, id).toBeGreaterThan(0);
    }
    console.log('[horde kit]\n' + rows.join('\n'));
  });
});
