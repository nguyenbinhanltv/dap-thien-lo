// Sinh data/idle/{stages,bosses,tactics}.json cho bản mẫu P2 (10 Ải, mỗi Ải 10 Tầng, một Ải Chủ ở Tầng 10, Kiếm tu + Thể tu).
// Chạy: pnpm idle:gen (ghi đè ba file; ores.json và blueprints.json viết tay). Số liệu thưởng tính từ `xpNeed` để dễ chỉnh khi cân bằng.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { xpNeed } from '@dtl/shared';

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
}

const SEEDS: StageSeed[] = [
  { id: 'ai_nk_1', realm: 0, level: 1, names: ['mon_soi_xam', 'mon_yeu_lang'], elite: 'elite_huyet_nha_lang', boss: 'boss_han_giao', bossId: 'ac_nk_1', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_2', realm: 0, level: 3, names: ['mon_thiet_boi_tru', 'mon_hoa_van_ho'], elite: 'elite_xich_dien_ho', boss: 'boss_kiem_khoi', bossId: 'ac_nk_2', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_3', realm: 0, level: 5, names: ['mon_thach_vien', 'mon_u_minh_lang'], elite: 'elite_cu_nham_vien', boss: 'boss_huyet_lang_vuong', bossId: 'ac_nk_3', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_4', realm: 0, level: 7, names: ['mon_kiem_linh', 'mon_thach_giap_te'], elite: 'elite_huyet_nha_lang', boss: 'boss_thu_mo_tuong', bossId: 'ac_nk_4', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_5', realm: 0, level: 9, names: ['mon_khai_mach_khoi_loi', 'mon_ngo_cong_au'], elite: 'elite_liet_cot_bao', boss: 'boss_dia_mach_long', bossId: 'ac_nk_5', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_6', realm: 0, level: 11, names: ['mon_mach_thuong_ho_ve', 'mon_thach_giap_te'], elite: 'elite_ho_mach_khoi_tuong', boss: 'boss_thach_tam_khoi_vuong', bossId: 'ac_nk_6', ore: 'kt_thanh_mach' },
  { id: 'ai_nk_7', realm: 0, level: 13, names: ['mon_kinh_linh', 'mon_phu_dao_thach_quy'], elite: 'elite_xich_sa_ngo_cong', boss: 'boss_thon_mach_ngo_cong_vuong', bossId: 'ac_nk_7', breakthrough: true, ore: 'kt_thanh_mach' },
  { id: 'ai_tc_1', realm: 1, level: 16, names: ['mon_van_hac', 'mon_bich_ngoc_kim_thien'], elite: 'elite_van_hac_vuong', boss: 'boss_kinh_nguyet_chan_quan', bossId: 'ac_tc_1', ore: 'kt_huyen_thiet' },
  { id: 'ai_tc_2', realm: 1, level: 18, names: ['mon_tt_cot_ve', 'mon_tt_thach_tuong'], elite: 'elite_tt_cot_kiem', boss: 'boss_van_hai_kinh_vuong', bossId: 'ac_tc_2', breakthrough: true, ore: 'kt_huyen_thiet' },
  { id: 'ai_kd_1', realm: 2, level: 20, names: ['mon_thach_tuong_vo_si', 'mon_da_minh_loc'], elite: 'elite_thach_tuong_dai_tuong', boss: 'boss_vo_dien_than_quan', bossId: 'ac_kd_1', ore: 'kt_huyen_thiet' },
];

const TIERS = 10;
const BPS = ['dp_kiem_thanh_mach', 'dp_bao_thanh_mach', 'dp_ho_uyen_huyen_thiet'];
const group = (enemy: string, count: number, row: 'front' | 'back', arriveSec: number) => ({ enemy, count, row, arriveSec });

const stages = SEEDS.map((s, i) => {
  const [a, b] = s.names;
  const lv = s.level;
  const bp = s.realm === 0 ? BPS.slice(0, 2) : BPS.slice(2);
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
      tuVi: Math.round(xpNeed(lv) / 18),
      linhThach: 8 + 3 * lv,
      ores: { [s.ore]: [1, 2] },
      shards: Object.fromEntries(bp.map((id) => [id, 0.03])),
    },
    rewardGrowth: 1.05,
    bosses: [s.bossId],
    ...(i > 0 ? { requires: SEEDS[i - 1]?.id } : {}),
  };
});

const bosses = SEEDS.map((s, i) => ({
  id: s.bossId,
  enemy: s.boss,
  stage: s.id,
  tier: TIERS,
  hpMul: 1.0,
  atkMul: 1.0,
  enrageSec: s.breakthrough ? 90 : 75,
  enrageRamp: 0.05,
  mechanics: i % 2 === 1 ? [{ kind: 'shield', atHpFrac: 0.5, value: 0.15 }] : i % 3 === 2 ? [{ kind: 'heal', atHpFrac: 0.3, value: 0.08 }] : [],
  breakthrough: !!s.breakthrough,
  firstClear: { tuVi: Math.round(xpNeed(s.level + 2) * 0.5), linhThach: 60 + 12 * s.level, ores: { [s.ore]: [4, 6] } },
  repeat: { tuVi: Math.round(xpNeed(s.level + 2) / 20), linhThach: 15 + 3 * s.level },
}));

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
      rule(1, 'skl_thiet_quyen_chan_dia', { kind: 'targets_gte', n: 2 }),
      rule(2, 'skl_thiet_bich_xung', { kind: 'ready' }),
      rule(3, 'skl_tran_son_an', { kind: 'ready' }),
    ],
  },
];

const dir = fileURLToPath(new URL('../data/idle/', import.meta.url));
const w = (n: string, o: unknown): void => fs.writeFileSync(dir + n + '.json', JSON.stringify(o, null, 2) + '\n');
w('stages', stages);
w('bosses', bosses);
w('tactics', tactics);
console.log(`idle:gen: ${stages.length} Ải, ${bosses.length} Ải Chủ, ${tactics.length} Pháp Lệnh`);
