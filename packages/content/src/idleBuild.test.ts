import { describe, expect, it } from 'vitest';
import { simulateBattle } from '@dtl/shared';
import { IDLE_BOSSES, IDLE_STAGES } from './idle';
import { bossBattle, refBuild, refStatBlock, stageBattle, stageWaves } from './idleBuild';
import { lcOf, requiredScale, scaleBuild } from './idleMeasure';

describe('idle: build tham chiếu', () => {
  it('chiêu mở khóa theo cấp và Pháp Lệnh bỏ khe chiêu chưa mở', () => {
    const b1 = refBuild('kiem_tu', 1, { q: 1, plus: 0 });
    expect(b1.skills.map((s) => s.id)).toContain('skl_kiem_khi_tram');
    expect(b1.skills.map((s) => s.id)).not.toContain('skl_hoanh_kiem_pha_mach');
    expect(b1.ult).toBeUndefined();
    const b16 = refBuild('kiem_tu', 16, { q: 1, plus: 0 });
    expect(b16.skills.map((s) => s.id)).toContain('skl_hoanh_kiem_pha_mach');
    expect(b16.ult?.skill).toBe('skl_van_kiem_quy_tong');
    for (const b of [b1, b16]) {
      expect(b.tactics.length).toBeLessThanOrEqual(4);
      for (const r of b.tactics) expect(b.skills.some((s) => s.id === r.skill)).toBe(true);
    }
  });

  it('Đan sư: chiêu hồi/khiên/lửa mở theo cấp, trận thắng được và tự hồi máu', () => {
    const b5 = refBuild('dan_su', 5, { q: 2, plus: 0 });
    expect(b5.skills.map((s) => s.id)).toContain('skl_hoi_xuan_quyet');
    expect(b5.skills.map((s) => s.id)).not.toContain('skl_ngung_dan_ho_the');
    expect(b5.ult).toBeUndefined();
    const b8 = refBuild('dan_su', 8, { q: 2, plus: 0 });
    expect(b8.ult?.skill).toBe('skl_hoi_thien_dan_lo');
    expect(b8.skills.find((s) => s.id === 'skl_hoi_thien_dan_lo')?.kind).toBe('revive');
    const b20 = refBuild('dan_su', 20, { q: 2, plus: 0 });
    const kinds = b20.tactics.map((r) => b20.skills.find((s) => s.id === r.skill)?.kind);
    expect(kinds).toEqual(['shield', 'hot', 'aoe', 'damage']);
    expect(stageBattle(b20, 'ai_tc_2', 1, 7).winner).toBe('A');
    // yếu hơn một chút thì bị đánh trúng, chiêu hồi phải kích (hp_below 0,7)
    const weak = refBuild('dan_su', 20, { q: 0, plus: 0 });
    expect(stageBattle(weak, 'ai_tc_2', 15, 7).stats.casts.skl_hoi_xuan_quyet ?? 0).toBeGreaterThan(0);
  });

  it('Ải Chủ Nguyên Anh có cơ chế riêng: triệu tập quái, xóa khiên, cuồng nộ', () => {
    const sb = bossBattle('ai_na_2', 10);
    expect(sb?.boss.mechanics.map((m) => m.kind)).toEqual(['summon', 'buff_purge', 'enrage_dmg']);
    expect(sb?.boss.summon?.id).toBe('mon_tan_chung');
    const b = refBuild('kiem_tu', 27, { q: 3, plus: 3 });
    const r = simulateBattle({ seed: 5, sideA: b, sideB: sb!, maxSec: 120 });
    const kinds = new Set(r.events.filter((e) => e.e === 'mech').map((e) => e.s));
    expect(kinds.size).toBeGreaterThanOrEqual(2);
  });

  it('Lôi tu: ult sát thương mở ở cấp 8, Pháp Lệnh gồm AoE/tia/đòn ký', () => {
    const b = refBuild('loi_tu', 20, { q: 2, plus: 0 });
    expect(b.ult?.skill).toBe('skl_cuu_tieu_thien_loi');
    expect(b.tactics.map((r) => r.skill)).toEqual(['skl_loi_hai', 'skl_loi_phat', 'skl_phich_lich', 'skl_loi_an_kich']);
    expect(stageBattle(b, 'ai_kd_1', 1, 9).winner).toBe('A');
  });

  it('Đao tu và Ải Hóa Thần/Anh Biến: build hợp lệ, Ải Chủ Đột Phá có cơ chế, thắng được Ải đầu', () => {
    const b = refBuild('dao_tu', 28, { q: 3, plus: 3 });
    expect(b.ult?.skill).toBe('skl_tram_son_dao');
    expect(b.tactics.map((r) => r.skill)).toEqual(['skl_liet_dia_tram', 'skl_hoanh_dao', 'skl_bao_nhan', 'skl_doan_luu']);
    expect(stageBattle(b, 'ai_hth_1', 1, 3).winner).toBe('A');
    const hth2 = bossBattle('ai_hth_2', 10);
    expect(hth2?.boss.mechanics.map((m) => m.kind)).toEqual(['buff_purge', 'summon', 'enrage_dmg']);
    expect(hth2?.boss.summon?.id).toBe('mon_hu_anh_ve');
    const ab2 = IDLE_BOSSES.find((x) => x.id === 'ac_ab_2');
    expect(ab2?.breakthrough).toBe(true);
    expect(ab2?.tier).toBe(10);
  });

  it('Hồn tu và Ải Vấn Đỉnh → Dương Thực: build hợp lệ, cổng Đột Phá đúng, Ải cuối không có Đột Phá', () => {
    const b = refBuild('hon_tu', 36, { q: 3, plus: 3 });
    expect(b.tactics.map((r) => r.skill)).toEqual(['skl_te_phien', 'skl_hoang_tuyen_dan', 'skl_am_phong', 'skl_phe_hon']);
    expect(b.ult?.skill).toBe('skl_tat_dau_thanh_binh');
    expect(b.skills.find((x) => x.id === 'skl_tat_dau_thanh_binh')?.summon?.count).toBe(3);
    expect(b.skills.find((x) => x.id === 'skl_am_phong')?.stanceOf).toBe('skl_te_phien');
    expect(stageBattle(b, 'ai_vd_1', 1, 4).winner).toBe('A');
    const gates = IDLE_BOSSES.filter((x) => x.breakthrough).map((x) => x.id);
    expect(gates).toEqual(['ac_nk_7', 'ac_tc_2', 'ac_kd_2', 'ac_na_2', 'ac_hth_2', 'ac_ab_2', 'ac_vd_2', 'ac_ah_2']);
    const last = IDLE_STAGES[IDLE_STAGES.length - 1];
    expect(last?.id).toBe('ai_ds_2');
    expect(IDLE_BOSSES.filter((x) => x.stage === 'ai_ds_2').some((x) => x.breakthrough)).toBe(false);
    expect(bossBattle('ai_ah_2', 10)?.boss.summon?.id).toBe('mon_may_lang');
  });

  it('Cổ tu, Cổ Thần, Cầm chế sư: tư thế + triệu hồi/trận pháp có trong build và thắng được Ải đầu', () => {
    const co = refBuild('co_tu', 24, { q: 3, plus: 3 });
    expect(co.ult?.skill).toBe('skl_co_trieu');
    expect(co.skills.find((x) => x.id === 'skl_hoa_co_vuong')?.kind).toBe('summon');
    expect(stageBattle(co, 'ai_na_1', 1, 5).winner).toBe('A');
    const ct = refBuild('co_than', 24, { q: 3, plus: 3 });
    expect(ct.skills.find((x) => x.id === 'skl_hoa_hinh')?.kind).toBe('stance');
    expect(ct.skills.find((x) => x.id === 'skl_hinh_chan')?.stanceOf).toBe('skl_hoa_hinh');
    expect(ct.stats.reflect).toBeGreaterThan(0);
    expect(stageBattle(ct, 'ai_na_1', 1, 5).winner).toBe('A');
    const cc = refBuild('cam_che_su', 24, { q: 3, plus: 3 });
    expect(cc.ult?.skill).toBe('skl_mau_don_cam');
    expect(cc.skills.find((x) => x.id === 'skl_khon_tran')?.formation?.arm).toBeGreaterThan(0);
    expect(stageBattle(cc, 'ai_na_1', 1, 5).winner).toBe('A');
    // chiêu tư thế/trận phát tác thật trong trận
    const r = stageBattle(cc, 'ai_na_1', 5, 5);
    expect((r.stats.casts.skl_bo_tran ?? 0) + (r.stats.casts.skl_khon_tran ?? 0)).toBeGreaterThan(0);
  });

  it('Thể tu có ult guard và chỉ số tăng theo cấp và phẩm chất', () => {
    const b = refBuild('the_tu', 8, { q: 2, plus: 0 });
    expect(b.ult?.skill).toBe('skl_kim_cuong_bat_hoai');
    expect(b.skills.find((s) => s.id === 'skl_kim_cuong_bat_hoai')?.kind).toBe('guard');
    const lo = refStatBlock(8, { q: 0, plus: 0 });
    const hi = refStatBlock(8, { q: 4, plus: 5 });
    expect(hi.atk).toBeGreaterThan(lo.atk);
    expect(hi.hp).toBeGreaterThan(lo.hp);
    expect(refStatBlock(20, { q: 2, plus: 0 }).hp).toBeGreaterThan(refStatBlock(10, { q: 2, plus: 0 }).hp);
  });
});

describe('idle: Ải từ dữ liệu', () => {
  it('mọi Ải dựng được đợt quái và trận chạy xác định', () => {
    for (const st of IDLE_STAGES) {
      const w = stageWaves(st, 1);
      expect(w.length).toBe(st.waves.length);
      const b = refBuild('kiem_tu', Math.max(1, Math.round(st.enemyLevel)), { q: 2, plus: 0 });
      const a = stageBattle(b, st.id, 1, 11);
      expect(JSON.stringify(stageBattle(b, st.id, 1, 11))).toBe(JSON.stringify(a));
      expect(Number.isFinite(a.seconds)).toBe(true);
    }
  });

  it('mọi Ải Chủ dựng được trận một đợt có enrage', () => {
    for (const b of IDLE_BOSSES) {
      const sb = bossBattle(b.stage, b.tier);
      expect(sb).not.toBeNull();
      expect(sb?.waves[0]?.groups[0]?.enemy.boss).toBe(true);
      expect(sb?.boss.enrageSec).toBe(b.enrageSec);
    }
  });

  it('build mạnh gấp bội thắng Ải 1, yếu hơn nhiều thì thua; Tầng cao khó hơn', () => {
    const b = refBuild('kiem_tu', 1, { q: 1, plus: 0 });
    expect(stageBattle(scaleBuild(b, 8), 'ai_nk_1', 1, 3).winner).toBe('A');
    expect(stageBattle(scaleBuild(b, 0.05), 'ai_nk_1', 10, 3).winner).not.toBe('A');
    const need = (t: number) => requiredScale(b, (bb, seed) => stageBattle(bb, 'ai_nk_1', t, seed).winner, 'test');
    expect(need(10)).toBeGreaterThan(need(1));
  });

  it('LC dương và tăng theo cấp', () => {
    expect(lcOf(refBuild('kiem_tu', 5, { q: 2, plus: 0 })).lc).toBeGreaterThan(lcOf(refBuild('kiem_tu', 1, { q: 2, plus: 0 })).lc);
  });

  it('golden: một trận Ải mẫu không đổi', () => {
    const b = refBuild('the_tu', 3, { q: 2, plus: 0 });
    const r = simulateBattle({ seed: 7, sideA: b, sideB: { waves: stageWaves(IDLE_STAGES[0]!, 3) }, noEvents: true });
    expect({ w: r.winner, t: r.ticks, h: r.stats.hits, d: r.stats.dmgDealtA, td: r.stats.dmgDealtB }).toMatchInlineSnapshot(`
      {
        "d": 944,
        "h": 46,
        "t": 291,
        "td": 16,
        "w": "A",
      }
    `);
  });
});

describe('idle: Tuyệt Thức Kiếm Tu (Lâm Thồn)', () => {
  it('build tham chiếu có nội tại + Tam Ảnh Kiếm, thắng Ải đầu và Sát ý bắn đường xuyên', () => {
    const b = refBuild('tuyet_thuc', 30, { q: 2, plus: 0 });
    expect(b.passive).toMatchObject({ id: 'skl_sat_y_tu_loi', max: 10 });
    expect(b.basic).toHaveLength(3);
    expect(b.ult?.skill).toBe('skl_co_chi_tran_the');
    expect(b.tactics.map((r) => r.skill)).toEqual(expect.arrayContaining(['skl_mai_hoa_phong_an', 'skl_ngung_than_an', 'skl_ho_phong_hoan_vu']));
    const r = simulateBattle({ seed: 3, sideA: b, sideB: { waves: stageWaves(IDLE_STAGES[0]!, 1) }, marks: [{ id: 'mai_an', max: 18, dur: 12, amp: 0.02 }] });
    expect(r.winner).toBe('A');
    expect(r.events.some((e) => e.e === 'cast' && e.s === 'skl_sat_y_tu_loi')).toBe(true);
  });
});
