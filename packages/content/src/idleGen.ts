// Sinh data/idle/{stages,bosses,tactics}.json cho bản mẫu P2 (10 Ải, mỗi Ải 10 Tầng, một Ải Chủ ở Tầng 10, Kiếm tu + Thể tu).
// Chạy: pnpm idle:gen (ghi đè mọi file data/idle). Số liệu thưởng tính từ `xpNeed` để dễ chỉnh khi cân bằng.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { idleXpNeed } from '@dtl/shared';

interface StageSeed {
  id: string;
  realm: number;
  level: number;
  names: [string, string];
  elite: string;
  boss: string;
  bossId: string;
  breakthrough?: boolean;
  ore: string;
  /** Cơ chế riêng của Ải Chủ (thay công thức mặc định). */
  mech?: Record<string, unknown>[];
  /** Hệ số Tu Vi lần đầu hạ Ải Chủ (mặc định 0,5 × xpNeed(cấp+2)). */
  bossTuVi?: number;
  /** Hệ số máu Ải Chủ để bù hpMul của mẫu quái (mặc định 1). */
  bossHp?: number;
}

const SEEDS: StageSeed[] = [
  { id: 'ai_nk_1', realm: 0, level: 1, names: ['mon_soi_xam', 'mon_yeu_lang'], elite: 'elite_huyet_nha_lang', boss: 'boss_han_giao', bossId: 'ac_nk_1', bossTuVi: 0.2, ore: 'kt_thanh_mach' },
  { id: 'ai_nk_2', realm: 0, level: 3, names: ['mon_thiet_boi_tru', 'mon_hoa_van_ho'], elite: 'elite_xich_dien_ho', boss: 'boss_kiem_khoi', bossId: 'ac_nk_2', bossTuVi: 0.2, ore: 'kt_thanh_mach' },
  { id: 'ai_nk_3', realm: 0, level: 5, names: ['mon_thach_vien', 'mon_u_minh_lang'], elite: 'elite_cu_nham_vien', boss: 'boss_huyet_lang_vuong', bossId: 'ac_nk_3', bossTuVi: 0.2, ore: 'kt_thanh_mach' },
  { id: 'ai_nk_4', realm: 0, level: 7, names: ['mon_kiem_linh', 'mon_thach_giap_te'], elite: 'elite_huyet_nha_lang', boss: 'boss_thu_mo_tuong', bossId: 'ac_nk_4', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_5', realm: 0, level: 9, names: ['mon_khai_mach_khoi_loi', 'mon_ngo_cong_au'], elite: 'elite_liet_cot_bao', boss: 'boss_dia_mach_long', bossId: 'ac_nk_5', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_6', realm: 0, level: 11, names: ['mon_mach_thuong_ho_ve', 'mon_thach_giap_te'], elite: 'elite_ho_mach_khoi_tuong', boss: 'boss_thach_tam_khoi_vuong', bossId: 'ac_nk_6', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_7', realm: 0, level: 13, names: ['mon_kinh_linh', 'mon_phu_dao_thach_quy'], elite: 'elite_xich_sa_ngo_cong', boss: 'boss_thon_mach_ngo_cong_vuong', bossId: 'ac_nk_7', breakthrough: true, ore: 'kt_thanh_mach' },
  { id: 'ai_tc_1', realm: 1, level: 16, names: ['mon_van_hac', 'mon_bich_ngoc_kim_thien'], elite: 'elite_van_hac_vuong', boss: 'boss_kinh_nguyet_chan_quan', bossId: 'ac_tc_1', ore: 'kt_huyen_thiet' },
  { id: 'ai_tc_2', realm: 1, level: 18, names: ['mon_tt_cot_ve', 'mon_tt_thach_tuong'], elite: 'elite_tt_cot_kiem', boss: 'boss_van_hai_kinh_vuong', bossId: 'ac_tc_2', breakthrough: true, ore: 'kt_huyen_thiet' },
  { id: 'ai_kd_1', realm: 2, level: 20, names: ['mon_thach_tuong_vo_si', 'mon_da_minh_loc'], elite: 'elite_thach_tuong_dai_tuong', boss: 'boss_vo_dien_than_quan', bossId: 'ac_kd_1', ore: 'kt_huyen_thiet' },
  { id: 'ai_kd_2', realm: 2, level: 22, names: ['mon_cot_ve_kiem_thu', 'mon_co_thanh_chien_ma'], elite: 'elite_cot_kiem_thong_linh', boss: 'boss_thien_khuyet_thu_linh', bossId: 'ac_kd_2', bossTuVi: 0.25, breakthrough: true, ore: 'kt_xich_luyen', mech: [{ kind: 'buff_purge', atHpFrac: 0.6, value: 1 }, { kind: 'shield', atHpFrac: 0.4, value: 0.15 }, { kind: 'enrage_dmg', atSec: 60, value: 0.3 }] },
  { id: 'ai_na_1', realm: 3, level: 24, names: ['mon_liet_hoa_ma_nguu', 'mon_u_anh_cot_loc'], elite: 'elite_da_minh_loc_vuong', boss: 'boss_tam_thu_nguc_khuyen', bossId: 'ac_na_1', bossTuVi: 0.12, ore: 'kt_nguyen_quang', mech: [{ kind: 'summon', atHpFrac: 0.7, value: 2 }, { kind: 'heal', atHpFrac: 0.3, value: 0.08 }] },
  { id: 'ai_na_2', realm: 3, level: 26, names: ['mon_tan_chung', 'mon_giac_kiem_trong_binh'], elite: 'elite_hoi_giac_cu_thu', boss: 'boss_tan_hoa_kiem_co', bossId: 'ac_na_2', bossTuVi: 0.12, breakthrough: true, ore: 'kt_nguyen_quang', mech: [{ kind: 'summon', atHpFrac: 0.5, value: 2 }, { kind: 'buff_purge', atSec: 45, value: 1 }, { kind: 'enrage_dmg', atHpFrac: 0.3, value: 0.25 }] },
  { id: 'ai_hth_1', realm: 4, level: 28, names: ['mon_tam_ma', 'mon_anh_hac'], elite: 'elite_anh_hac_vuong', boss: 'boss_hu_anh_chu', bossId: 'ac_hth_1', bossTuVi: 0.1, bossHp: 0.55, ore: 'kt_hu_linh', mech: [{ kind: 'summon', atHpFrac: 0.7, value: 2 }, { kind: 'shield', atHpFrac: 0.45, value: 0.15 }] },
  { id: 'ai_hth_2', realm: 4, level: 30, names: ['mon_hu_anh_ve', 'mon_bong_re'], elite: 'elite_hu_anh_nhan', boss: 'boss_dinh_linh', bossId: 'ac_hth_2', bossTuVi: 0.1, bossHp: 0.5, breakthrough: true, ore: 'kt_hu_linh', mech: [{ kind: 'buff_purge', atHpFrac: 0.65, value: 1 }, { kind: 'summon', atHpFrac: 0.5, value: 3 }, { kind: 'enrage_dmg', atSec: 70, value: 0.3 }] },
  { id: 'ai_ab_1', realm: 5, level: 32, names: ['mon_sa_no', 'mon_dong_giap_khoi'], elite: 'elite_sa_tuong', boss: 'boss_phu_chu', bossId: 'ac_ab_1', bossTuVi: 0.08, bossHp: 0.8, ore: 'kt_anh_huyen', mech: [{ kind: 'heal', atHpFrac: 0.5, value: 0.1 }, { kind: 'enrage_dmg', atHpFrac: 0.3, value: 0.25 }] },
  { id: 'ai_ab_2', realm: 5, level: 34, names: ['mon_kim_da_bong', 'mon_kd_bong_mac_ca'], elite: 'elite_kd_huyet_giac_ma_tuong', boss: 'boss_kim_da_ma_hau', bossId: 'ac_ab_2', bossTuVi: 0.08, bossHp: 0.7, breakthrough: true, ore: 'kt_anh_huyen', mech: [{ kind: 'summon', atHpFrac: 0.75, value: 2 }, { kind: 'buff_purge', atSec: 40, value: 1 }, { kind: 'shield', atHpFrac: 0.4, value: 0.2 }, { kind: 'enrage_dmg', atHpFrac: 0.25, value: 0.3 }] },
  { id: 'ai_vd_1', realm: 6, level: 36, names: ['mon_quy_ho', 'mon_kim_van_thu'], elite: 'elite_kinh_dien_ma_quan', boss: 'boss_xich_tan_cu_khoi', bossId: 'ac_vd_1', bossTuVi: 0.08, bossHp: 1.6, ore: 'kt_dinh_cot', mech: [{ kind: 'shield', atHpFrac: 0.6, value: 0.2 }, { kind: 'enrage_dmg', atHpFrac: 0.3, value: 0.25 }] },
  { id: 'ai_vd_2', realm: 6, level: 38, names: ['mon_hoa_dieu', 'mon_tt_chien_ma'], elite: 'elite_loi_van_su_vuong', boss: 'boss_tu_nhan_ma_tuong', bossId: 'ac_vd_2', bossTuVi: 0.08, bossHp: 1.6, breakthrough: true, ore: 'kt_dinh_cot', mech: [{ kind: 'summon', atHpFrac: 0.75, value: 2 }, { kind: 'buff_purge', atHpFrac: 0.5, value: 1 }, { kind: 'enrage_dmg', atSec: 70, value: 0.3 }] },
  { id: 'ai_ah_1', realm: 7, level: 40, names: ['mon_lo_thach_ve', 'mon_lo_xa'], elite: 'elite_lo_thach_tuong', boss: 'boss_tu_quang_duc_chu', bossId: 'ac_ah_1', bossTuVi: 0.07, bossHp: 1.3, ore: 'kt_huyen_minh', mech: [{ kind: 'heal', atHpFrac: 0.5, value: 0.1 }, { kind: 'summon', atHpFrac: 0.6, value: 2 }] },
  { id: 'ai_ah_2', realm: 7, level: 42, names: ['mon_may_lang', 'mon_may_ho'], elite: 'elite_may_lang_vuong', boss: 'boss_nhat_thuc_duc_chu', bossId: 'ac_ah_2', bossTuVi: 0.07, bossHp: 1.0, breakthrough: true, ore: 'kt_huyen_minh', mech: [{ kind: 'buff_purge', atSec: 35, value: 1 }, { kind: 'shield', atHpFrac: 0.5, value: 0.2 }, { kind: 'summon', atHpFrac: 0.4, value: 3 }, { kind: 'enrage_dmg', atHpFrac: 0.25, value: 0.3 }] },
  { id: 'ai_ds_1', realm: 8, level: 44, names: ['mon_bia_linh', 'mon_thien_lo_su'], elite: 'elite_hu_anh_nhan', boss: 'boss_ve_kieu', bossId: 'ac_ds_1', bossTuVi: 0.06, bossHp: 2, ore: 'kt_duong_hoang', mech: [{ kind: 'summon', atHpFrac: 0.7, value: 2 }, { kind: 'heal', atHpFrac: 0.4, value: 0.1 }, { kind: 'enrage_dmg', atSec: 75, value: 0.3 }] },
  { id: 'ai_ds_2', realm: 8, level: 46, names: ['mon_lo_anh', 'mon_kd_trien_bo_cham_ba'], elite: 'elite_sa_tuong', boss: 'boss_lo_linh', bossId: 'ac_ds_2', bossTuVi: 0.06, bossHp: 1.6, ore: 'kt_duong_hoang', mech: [{ kind: 'buff_purge', atHpFrac: 0.7, value: 1 }, { kind: 'summon', atHpFrac: 0.55, value: 3 }, { kind: 'shield', atHpFrac: 0.4, value: 0.2 }, { kind: 'enrage_dmg', atHpFrac: 0.25, value: 0.35 }] },
];

const TIERS = 20;
/** Ải Chủ chặn cổng ở Tầng này (giữ nhịp G2); Tầng sau đó là cày sâu tùy chọn. */
const BOSS_TIER = 10;
/** Mỗi lần thắng Tầng 1 nhận xpNeed(cấp) / TU_VI_DIV_BY_REALM[cảnh giới] Tu Vi (≈ số trận mỗi cấp): chỉnh để khớp nhịp (idle-design mục 12). */
/**
 * Ngưng Khí: số trận mỗi cấp tăng dần theo cấp Ải (người mới thấy thanh Tu Vi nhích: Ải 1 ≈ 1,5 Tu Vi/trận, `60 + 36 × (cấp − 1)` cho tới cấp 13 rồi 500);
 * các cảnh giới sau dùng hằng số.
 */
const tuViDiv = (realm: number, level: number): number => (realm === 0 ? NK_TU_VI_DIV[level] ?? 500 : (TU_VI_DIV_BY_REALM[realm] ?? 2600));
/** Ải Ngưng Khí đầu (cấp quái 1, 3, 5) thưởng Tu Vi nhiều hơn mỗi trận để người mới thấy thanh nhích; từ cấp 7 trở đi 500. */
const NK_TU_VI_DIV: Record<number, number> = { 1: 60, 3: 150, 5: 300 };
const TU_VI_DIV_BY_REALM = [500, 1900, 2600, 6500, 9000, 9500, 5500, 6300, 9000];
const ORES = ['kt_thanh_mach', 'kt_huyen_thiet', 'kt_xich_luyen', 'kt_nguyen_quang', 'kt_hu_linh', 'kt_anh_huyen', 'kt_dinh_cot', 'kt_huyen_minh', 'kt_duong_hoang'];
const SLOTS = ['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade', 'ring', 'head'];
const bpId = (slot: string, realm: number): string => `dp_${slot}_r${realm}`;
const REALM_BPS = (realm: number): string[] => SLOTS.map((sl) => bpId(sl, realm));
/** Xác suất rơi một mảnh Đồ Phổ mỗi lần thắng, cho mỗi Đồ Phổ của cảnh giới (tầng 1). */
const SHARD_P = 0.06;
const group = (enemy: string, count: number, row: 'front' | 'back', arriveSec: number) => ({ enemy, count, row, arriveSec });

const stages = SEEDS.map((s, i) => {
  const [a, b] = s.names;
  const lv = s.level;
  const bp = REALM_BPS(s.realm);
  return {
    id: s.id,
    realm: s.realm,
    order: SEEDS.slice(0, i + 1).filter((x) => x.realm === s.realm).length,
    tiers: TIERS,
    enemyLevel: lv,
    levelPerTier: 0.2,
    growth: 1.07,
    waves: [
      { groups: [group(a, 4, 'front', 2)] },
      { groups: [group(b, 3, 'front', 2), group(a, 2, 'back', 4)] },
      { groups: [group(a, 3, 'front', 2), group(b, 3, 'back', 3)] },
      { groups: [group(b, 5, 'front', 2)] },
      { groups: [group(s.elite, 1, 'front', 3)], elite: true },
    ],
    reward: {
      tuVi: Math.round((idleXpNeed(lv) / tuViDiv(s.realm, lv)) * 100) / 100,
      linhThach: 2 + lv,
      ores: { [ORES[s.realm] as string]: [1, 2] },
      shards: Object.fromEntries(bp.map((id) => [id, SHARD_P])),
      drop: { chance: 0.05, weights: [50, 32, 14, 3.5, 0.5, 0] },
    },
    rewardGrowth: 1.05,
    bosses: [s.bossId, `${s.bossId}_b`],
    ...(i > 0 ? { requires: SEEDS[i - 1]?.id } : {}),
  };
});

const bossOf = (s: StageSeed, i: number) => ({
  id: s.bossId,
  enemy: s.boss,
  stage: s.id,
  tier: BOSS_TIER,
  hpMul: s.bossHp ?? 1.0,
  atkMul: 1.0,
  enrageSec: s.breakthrough ? 110 : 90,
  enrageRamp: 0.05,
  mechanics: s.mech ? s.mech : i % 2 === 1 ? [{ kind: 'shield', atHpFrac: 0.5, value: 0.15 }] : i % 3 === 2 ? [{ kind: 'heal', atHpFrac: 0.3, value: 0.08 }] : [],
  breakthrough: !!s.breakthrough,
  firstClear: { tuVi: Math.round(idleXpNeed(s.level + 2) * (s.bossTuVi ?? (s.realm === 0 ? 0.5 : 0.5))), linhThach: 60 + 12 * s.level, ores: { [ORES[s.realm] as string]: [4, 6] }, drop: { chance: 1, weights: [0, 25, 50, 20, 5, 0] } },
  repeat: { tuVi: Math.round(idleXpNeed(s.level + 2) / 20 / tuViDiv(s.realm, s.level) * 500), linhThach: 15 + 3 * s.level },
});
/** Mỗi Ải hai Ải Chủ: Tầng 10 chặn cổng (Đột Phá nếu có), Tầng cuối là Ải Chủ phụ khó hơn, thưởng gấp đôi, không chặn tiến độ. */
const bosses = SEEDS.flatMap((s, i) => {
  const a = bossOf(s, i);
  return [
    a,
    {
      ...a,
      id: `${s.bossId}_b`,
      tier: TIERS,
      breakthrough: false,
      enrageSec: 100,
      mechanics: [{ kind: 'shield', atHpFrac: 0.6, value: 0.2 }, { kind: 'heal', atHpFrac: 0.3, value: 0.1 }],
      firstClear: { ...a.firstClear, tuVi: a.firstClear.tuVi * 2, linhThach: a.firstClear.linhThach * 2, ores: { [ORES[s.realm] as string]: [8, 12] as [number, number] } },
      repeat: { ...a.repeat, tuVi: a.repeat.tuVi * 2, linhThach: a.repeat.linhThach * 2 },
    },
  ];
});

const ores = ORES.map((id, realm) => ({ id, realm, tier: realm + 1, value: [4, 12, 30, 70, 140, 260, 450, 700, 1000][realm] }));
const blueprints = ORES.flatMap((ore, realm) =>
  SLOTS.map((slot) => ({
    id: bpId(slot, realm),
    slot,
    realm,
    ...(slot === 'weapon' ? { element: 'kim' } : {}),
    unlockShards: 3,
    levelShards: [3, 5, 8, 12],
    maxLevel: 5,
    baseMul: 1.0,
    levelMul: 0.12,
    qualityWeights: [60, 28, 9, 2.5, 0.5, 0],
    qualityShiftPerLevel: 0.06,
    ore,
    oreCost: { base: 100, growth: 1.12 },
    linhThachCost: { base: 40, growth: 1.15 },
    forgeSeconds: 30,
  })),
);

const rule = (slot: number, skill: string, when: Record<string, unknown>) => ({ slot, skill, when });
const tactics = [
  {
    id: 'pl_kiem_tu_mac_dinh',
    path: 'kiem_tu',
    ult: { skill: 'skl_van_kiem_quy_tong', when: { kind: 'ready' } },
    rules: [
      rule(0, 'skl_hoanh_kiem_pha_mach', { kind: 'targets_gte', n: 3 }),
      rule(1, 'skl_thien_kiem_vu', { kind: 'targets_gte', n: 3 }),
      rule(2, 'skl_phi_kiem_truy_hon', { kind: 'ready' }),
      rule(3, 'skl_kiem_khi_tram', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_the_tu_mac_dinh',
    path: 'the_tu',
    ult: { skill: 'skl_kim_cuong_bat_hoai', when: { kind: 'hp_below', n: 0.5 } },
    rules: [
      rule(0, 'skl_kim_chung_tran', { kind: 'hp_below', n: 0.6 }),
      rule(1, 'skl_thiet_quyen_chan_dia', { kind: 'ready' }),
      rule(2, 'skl_thiet_bich_xung', { kind: 'ready' }),
      rule(3, 'skl_tran_son_an', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_dan_su_mac_dinh',
    path: 'dan_su',
    ult: { skill: 'skl_hoi_thien_dan_lo', when: { kind: 'ready' } },
    rules: [
      rule(0, 'skl_ngung_dan_ho_the', { kind: 'hp_below', n: 0.6 }),
      rule(1, 'skl_hoi_xuan_quyet', { kind: 'hp_below', n: 0.7 }),
      rule(2, 'skl_dan_hoa_phong_tran', { kind: 'targets_gte', n: 3 }),
      rule(3, 'skl_dan_hoa_vu', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_loi_tu_mac_dinh',
    path: 'loi_tu',
    ult: { skill: 'skl_cuu_tieu_thien_loi', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_loi_hai', { kind: 'targets_gte', n: 3 }),
      rule(1, 'skl_loi_phat', { kind: 'ready' }),
      rule(2, 'skl_phich_lich', { kind: 'ready' }),
      rule(3, 'skl_loi_an_kich', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_dao_tu_mac_dinh',
    path: 'dao_tu',
    ult: { skill: 'skl_tram_son_dao', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_liet_dia_tram', { kind: 'targets_gte', n: 3 }),
      rule(1, 'skl_hoanh_dao', { kind: 'targets_gte', n: 2 }),
      rule(2, 'skl_bao_nhan', { kind: 'ready' }),
      rule(3, 'skl_doan_luu', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_hon_tu_mac_dinh',
    path: 'hon_tu',
    ult: { skill: 'skl_tat_dau_thanh_binh', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_te_phien', { kind: 'ready' }),
      rule(1, 'skl_hoang_tuyen_dan', { kind: 'targets_gte', n: 3 }),
      rule(2, 'skl_am_phong', { kind: 'targets_gte', n: 2 }),
      rule(3, 'skl_phe_hon', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_co_tu_mac_dinh',
    path: 'co_tu',
    ult: { skill: 'skl_co_trieu', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_nuoi_co', { kind: 'ready' }),
      rule(1, 'skl_hoa_co_vuong', { kind: 'ready' }),
      rule(2, 'skl_co_bao', { kind: 'targets_gte', n: 3 }),
      rule(3, 'skl_tha_co', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_co_than_mac_dinh',
    path: 'co_than',
    ult: { skill: 'skl_co_than_nhat_kich', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_hoa_hinh', { kind: 'ready' }),
      rule(1, 'skl_huyet_cu_ho', { kind: 'hp_below', n: 0.6 }),
      rule(2, 'skl_hinh_chan', { kind: 'targets_gte', n: 2 }),
      rule(3, 'skl_thai_co_quyen', { kind: 'ready' }),
    ],
  },
  {
    id: 'pl_cam_che_su_mac_dinh',
    path: 'cam_che_su',
    ult: { skill: 'skl_mau_don_cam', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_bo_tran', { kind: 'ready' }),
      rule(1, 'skl_phien_thien_an', { kind: 'targets_gte', n: 3 }),
      rule(2, 'skl_khon_tran', { kind: 'ready' }),
      rule(3, 'skl_pha_diet_cam', { kind: 'ready' }),
    ],
  },
  // Tuyệt Thức Kiếm Tu (Lâm Thồn, hướng đặc biệt thứ 10): chưa nằm trong IDLE_PATHS (H5 mới cho chọn); 3 chiêu + ult, khe 3 để trống.
  {
    id: 'pl_tuyet_thuc_mac_dinh',
    path: 'tuyet_thuc',
    ult: { skill: 'skl_co_chi_tran_the', when: { kind: 'target_elite' } },
    rules: [
      rule(0, 'skl_ho_phong_hoan_vu', { kind: 'targets_gte', n: 3 }),
      rule(1, 'skl_ngung_than_an', { kind: 'target_elite' }),
      rule(2, 'skl_mai_hoa_phong_an', { kind: 'ready' }),
    ],
  },
];

const dir = fileURLToPath(new URL('../data/idle/', import.meta.url));
const w = (n: string, o: unknown): void => fs.writeFileSync(dir + n + '.json', JSON.stringify(o, null, 2) + '\n');
w('ores', ores);
w('blueprints', blueprints);
w('stages', stages);
w('bosses', bosses);
w('tactics', tactics);
console.log(`idle:gen: ${stages.length} Ải, ${bosses.length} Ải Chủ, ${tactics.length} Pháp Lệnh`);
