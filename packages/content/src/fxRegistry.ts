// Đăng ký timeline VFX (`data/fx/*.json`) cho chiêu, quái, Ngũ Suy, Huyền Kiếp, kiếp chương 6.
// Tách từ index.ts (Đợt E); index.ts `export *` lại nên đường import `@dtl/content` không đổi.
import type { FxTimeline } from '@dtl/shared';

import fxKiemKhiTramJson from '../data/fx/skl_kiem_khi_tram.json';
import fxPhiKiemJson from '../data/fx/skl_phi_kiem.json';
import fx_mon_idle_summon_tick from '../data/fx/mon_idle_summon_tick.json';
import fx_mon_idle_formation_tick from '../data/fx/mon_idle_formation_tick.json';
import fx_mon_idle_stance from '../data/fx/mon_idle_stance.json';
import fx_mon_idle_summon from '../data/fx/mon_idle_summon.json';
import fx_mon_idle_purge from '../data/fx/mon_idle_purge.json';
import fx_mon_idle_enrage from '../data/fx/mon_idle_enrage.json';
import fx_mon_idle_shield from '../data/fx/mon_idle_shield.json';
import fx_mon_idle_heal from '../data/fx/mon_idle_heal.json';
import fx_mon_bolt_impact from '../data/fx/mon_bolt_impact.json';
import fx_mon_bolt_muzzle from '../data/fx/mon_bolt_muzzle.json';
import fx_mon_boom_circle from '../data/fx/mon_boom_circle.json';
import fx_mon_boom_cone from '../data/fx/mon_boom_cone.json';
import fx_mon_boom_line from '../data/fx/mon_boom_line.json';
import fx_mon_cast from '../data/fx/mon_cast.json';
import fx_mon_death from '../data/fx/mon_death.json';
import fx_mon_face from '../data/fx/mon_face.json';
import fx_mon_face_warn from '../data/fx/mon_face_warn.json';
import fx_mon_warn from '../data/fx/mon_warn.json';
import fx_mon_warn_cone from '../data/fx/mon_warn_cone.json';
import fx_mon_warn_line from '../data/fx/mon_warn_line.json';
import fx_mon_cast__boss_han_giao from '../data/fx/mon_cast__boss_han_giao.json';
import fx_mon_boom_circle__elite_ho_mach_khoi_tuong__leap from '../data/fx/mon_boom_circle__elite_ho_mach_khoi_tuong__leap.json';
import fx_mon_boom_circle__elite_liet_cot_bao__leap from '../data/fx/mon_boom_circle__elite_liet_cot_bao__leap.json';
import fx_mon_boom_circle__elite_loi_van_su_vuong__caster from '../data/fx/mon_boom_circle__elite_loi_van_su_vuong__caster.json';
import fx_mon_boom_circle__elite_loi_van_su_vuong__leap from '../data/fx/mon_boom_circle__elite_loi_van_su_vuong__leap.json';
import fx_mon_boom_circle__elite_xich_sa_ngo_cong__burrow from '../data/fx/mon_boom_circle__elite_xich_sa_ngo_cong__burrow.json';
import fx_mon_boom_cone__elite_xich_sa_ngo_cong__caster from '../data/fx/mon_boom_cone__elite_xich_sa_ngo_cong__caster.json';
import fx_mon_boom_cone__elite_xich_sa_ngo_cong__emerge from '../data/fx/mon_boom_cone__elite_xich_sa_ngo_cong__emerge.json';
import fx_mon_boom_line__elite_kinh_dien_ma_quan__line from '../data/fx/mon_boom_line__elite_kinh_dien_ma_quan__line.json';
import fx_mon_warn__elite_ho_mach_khoi_tuong__leap from '../data/fx/mon_warn__elite_ho_mach_khoi_tuong__leap.json';
import fx_mon_warn__elite_liet_cot_bao__leap from '../data/fx/mon_warn__elite_liet_cot_bao__leap.json';
import fx_mon_warn__elite_loi_van_su_vuong__caster from '../data/fx/mon_warn__elite_loi_van_su_vuong__caster.json';
import fx_mon_warn__elite_loi_van_su_vuong__leap from '../data/fx/mon_warn__elite_loi_van_su_vuong__leap.json';
import fx_mon_warn__elite_xich_sa_ngo_cong__burrow from '../data/fx/mon_warn__elite_xich_sa_ngo_cong__burrow.json';
import fx_mon_warn_cone__elite_xich_sa_ngo_cong__caster from '../data/fx/mon_warn_cone__elite_xich_sa_ngo_cong__caster.json';
import fx_mon_warn_cone__elite_xich_sa_ngo_cong__emerge from '../data/fx/mon_warn_cone__elite_xich_sa_ngo_cong__emerge.json';
import fx_mon_warn_line__elite_kinh_dien_ma_quan__line from '../data/fx/mon_warn_line__elite_kinh_dien_ma_quan__line.json';
import fx_mon_boom_cone__elite_cu_nham_vien__caster from '../data/fx/mon_boom_cone__elite_cu_nham_vien__caster.json';
import fx_mon_boom_cone__elite_huyet_nha_lang__caster from '../data/fx/mon_boom_cone__elite_huyet_nha_lang__caster.json';
import fx_mon_warn_cone__elite_cu_nham_vien__caster from '../data/fx/mon_warn_cone__elite_cu_nham_vien__caster.json';
import fx_mon_warn_cone__elite_huyet_nha_lang__caster from '../data/fx/mon_warn_cone__elite_huyet_nha_lang__caster.json';
import fx_mon_boom_circle__boss_dia_mach_long__chant from '../data/fx/mon_boom_circle__boss_dia_mach_long__chant.json';
import fx_mon_boom_circle__boss_huyet_lang_vuong__slam from '../data/fx/mon_boom_circle__boss_huyet_lang_vuong__slam.json';
import fx_mon_boom_circle__boss_kiem_khoi__slam from '../data/fx/mon_boom_circle__boss_kiem_khoi__slam.json';
import fx_mon_boom_circle__boss_thach_tam_khoi_vuong__leap from '../data/fx/mon_boom_circle__boss_thach_tam_khoi_vuong__leap.json';
import fx_mon_boom_circle__boss_kinh_nguyet_chan_quan__slam from '../data/fx/mon_boom_circle__boss_kinh_nguyet_chan_quan__slam.json';
import fx_mon_boom_circle__boss_van_hai_kinh_vuong__chant from '../data/fx/mon_boom_circle__boss_van_hai_kinh_vuong__chant.json';
import fx_mon_boom_circle__boss_van_hai_kinh_vuong__slam from '../data/fx/mon_boom_circle__boss_van_hai_kinh_vuong__slam.json';
import fx_mon_boom_cone__boss_kinh_nguyet_chan_quan__sweep from '../data/fx/mon_boom_cone__boss_kinh_nguyet_chan_quan__sweep.json';
import fx_mon_boom_cone__boss_van_hai_kinh_vuong__sweep from '../data/fx/mon_boom_cone__boss_van_hai_kinh_vuong__sweep.json';
import fx_mon_boom_line__boss_kinh_nguyet_chan_quan__line from '../data/fx/mon_boom_line__boss_kinh_nguyet_chan_quan__line.json';
import fx_mon_boom_line__boss_van_hai_kinh_vuong__line from '../data/fx/mon_boom_line__boss_van_hai_kinh_vuong__line.json';
import fx_mon_cast__boss_van_hai_kinh_vuong from '../data/fx/mon_cast__boss_van_hai_kinh_vuong.json';
import fx_mon_warn__boss_kinh_nguyet_chan_quan__slam from '../data/fx/mon_warn__boss_kinh_nguyet_chan_quan__slam.json';
import fx_mon_warn__boss_van_hai_kinh_vuong__chant from '../data/fx/mon_warn__boss_van_hai_kinh_vuong__chant.json';
import fx_mon_warn__boss_van_hai_kinh_vuong__slam from '../data/fx/mon_warn__boss_van_hai_kinh_vuong__slam.json';
import fx_mon_warn_cone__boss_kinh_nguyet_chan_quan__sweep from '../data/fx/mon_warn_cone__boss_kinh_nguyet_chan_quan__sweep.json';
import fx_mon_warn_cone__boss_van_hai_kinh_vuong__sweep from '../data/fx/mon_warn_cone__boss_van_hai_kinh_vuong__sweep.json';
import fx_mon_warn_line__boss_kinh_nguyet_chan_quan__line from '../data/fx/mon_warn_line__boss_kinh_nguyet_chan_quan__line.json';
import fx_mon_warn_line__boss_van_hai_kinh_vuong__line from '../data/fx/mon_warn_line__boss_van_hai_kinh_vuong__line.json';
import fx_mon_boom_circle__boss_thon_mach_ngo_cong_vuong__burrow from '../data/fx/mon_boom_circle__boss_thon_mach_ngo_cong_vuong__burrow.json';
import fx_mon_boom_cone__boss_thon_mach_ngo_cong_vuong__emerge from '../data/fx/mon_boom_cone__boss_thon_mach_ngo_cong_vuong__emerge.json';
import fx_mon_warn__boss_thon_mach_ngo_cong_vuong__burrow from '../data/fx/mon_warn__boss_thon_mach_ngo_cong_vuong__burrow.json';
import fx_mon_warn_cone__boss_thon_mach_ngo_cong_vuong__emerge from '../data/fx/mon_warn_cone__boss_thon_mach_ngo_cong_vuong__emerge.json';
import fx_mon_boom_circle__boss_thon_mach_ngo_cong_vuong__chant from '../data/fx/mon_boom_circle__boss_thon_mach_ngo_cong_vuong__chant.json';
import fx_mon_boom_circle__boss_thon_mach_ngo_cong_vuong__slam from '../data/fx/mon_boom_circle__boss_thon_mach_ngo_cong_vuong__slam.json';
import fx_mon_boom_circle__boss_thu_mo_tuong__chant from '../data/fx/mon_boom_circle__boss_thu_mo_tuong__chant.json';
import fx_mon_boom_cone__boss_huyet_lang_vuong__sweep from '../data/fx/mon_boom_cone__boss_huyet_lang_vuong__sweep.json';
import fx_mon_boom_line__boss_dia_mach_long__line from '../data/fx/mon_boom_line__boss_dia_mach_long__line.json';
import fx_mon_boom_line__boss_kiem_khoi__sweep from '../data/fx/mon_boom_line__boss_kiem_khoi__sweep.json';
import fx_mon_boom_line__boss_thach_tam_khoi_vuong__line from '../data/fx/mon_boom_line__boss_thach_tam_khoi_vuong__line.json';
import fx_mon_boom_line__boss_thu_mo_tuong__sweep from '../data/fx/mon_boom_line__boss_thu_mo_tuong__sweep.json';
import fx_mon_cast__boss_dia_mach_long from '../data/fx/mon_cast__boss_dia_mach_long.json';
import fx_mon_cast__boss_thon_mach_ngo_cong_vuong from '../data/fx/mon_cast__boss_thon_mach_ngo_cong_vuong.json';
import fx_mon_cast__boss_thu_mo_tuong from '../data/fx/mon_cast__boss_thu_mo_tuong.json';
import fx_mon_warn__boss_dia_mach_long__chant from '../data/fx/mon_warn__boss_dia_mach_long__chant.json';
import fx_mon_warn__boss_dia_mach_long__slam from '../data/fx/mon_warn__boss_dia_mach_long__slam.json';
import fx_mon_warn__boss_huyet_lang_vuong__slam from '../data/fx/mon_warn__boss_huyet_lang_vuong__slam.json';
import fx_mon_warn__boss_kiem_khoi__slam from '../data/fx/mon_warn__boss_kiem_khoi__slam.json';
import fx_mon_warn__boss_thach_tam_khoi_vuong__leap from '../data/fx/mon_warn__boss_thach_tam_khoi_vuong__leap.json';
import fx_mon_warn__boss_thon_mach_ngo_cong_vuong__chant from '../data/fx/mon_warn__boss_thon_mach_ngo_cong_vuong__chant.json';
import fx_mon_warn__boss_thon_mach_ngo_cong_vuong__slam from '../data/fx/mon_warn__boss_thon_mach_ngo_cong_vuong__slam.json';
import fx_mon_warn__boss_thu_mo_tuong__chant from '../data/fx/mon_warn__boss_thu_mo_tuong__chant.json';
import fx_mon_warn_cone__boss_huyet_lang_vuong__sweep from '../data/fx/mon_warn_cone__boss_huyet_lang_vuong__sweep.json';
import fx_mon_warn_line__boss_dia_mach_long__line from '../data/fx/mon_warn_line__boss_dia_mach_long__line.json';
import fx_mon_warn_line__boss_kiem_khoi__sweep from '../data/fx/mon_warn_line__boss_kiem_khoi__sweep.json';
import fx_mon_warn_line__boss_thach_tam_khoi_vuong__line from '../data/fx/mon_warn_line__boss_thach_tam_khoi_vuong__line.json';
import fx_mon_warn_line__boss_thu_mo_tuong__sweep from '../data/fx/mon_warn_line__boss_thu_mo_tuong__sweep.json';
import fx_mon_boom_circle__boss_tam_thu_nguc_khuyen__chant from '../data/fx/mon_boom_circle__boss_tam_thu_nguc_khuyen__chant.json';
import fx_mon_boom_circle__boss_tam_thu_nguc_khuyen__slam from '../data/fx/mon_boom_circle__boss_tam_thu_nguc_khuyen__slam.json';
import fx_mon_boom_circle__boss_thien_khuyet_thu_linh__chant from '../data/fx/mon_boom_circle__boss_thien_khuyet_thu_linh__chant.json';
import fx_mon_boom_circle__boss_thien_khuyet_thu_linh__slam from '../data/fx/mon_boom_circle__boss_thien_khuyet_thu_linh__slam.json';
import fx_mon_boom_circle__boss_thu_khich_duc_chu__slam from '../data/fx/mon_boom_circle__boss_thu_khich_duc_chu__slam.json';
import fx_mon_boom_cone__boss_tam_thu_nguc_khuyen__sweep from '../data/fx/mon_boom_cone__boss_tam_thu_nguc_khuyen__sweep.json';
import fx_mon_boom_cone__boss_thien_khuyet_thu_linh__sweep from '../data/fx/mon_boom_cone__boss_thien_khuyet_thu_linh__sweep.json';
import fx_mon_boom_cone__boss_thu_khich_duc_chu__sweep from '../data/fx/mon_boom_cone__boss_thu_khich_duc_chu__sweep.json';
import fx_mon_boom_cone__boss_vo_dien_than_quan__sweep from '../data/fx/mon_boom_cone__boss_vo_dien_than_quan__sweep.json';
import fx_mon_boom_line__boss_tam_thu_nguc_khuyen__line from '../data/fx/mon_boom_line__boss_tam_thu_nguc_khuyen__line.json';
import fx_mon_boom_line__boss_thien_khuyet_thu_linh__line from '../data/fx/mon_boom_line__boss_thien_khuyet_thu_linh__line.json';
import fx_mon_boom_line__boss_thu_khich_duc_chu__line from '../data/fx/mon_boom_line__boss_thu_khich_duc_chu__line.json';
import fx_mon_cast__boss_tam_thu_nguc_khuyen from '../data/fx/mon_cast__boss_tam_thu_nguc_khuyen.json';
import fx_mon_cast__boss_thien_khuyet_thu_linh from '../data/fx/mon_cast__boss_thien_khuyet_thu_linh.json';
import fx_mon_warn__boss_tam_thu_nguc_khuyen__chant from '../data/fx/mon_warn__boss_tam_thu_nguc_khuyen__chant.json';
import fx_mon_warn__boss_tam_thu_nguc_khuyen__slam from '../data/fx/mon_warn__boss_tam_thu_nguc_khuyen__slam.json';
import fx_mon_warn__boss_thien_khuyet_thu_linh__chant from '../data/fx/mon_warn__boss_thien_khuyet_thu_linh__chant.json';
import fx_mon_warn__boss_thien_khuyet_thu_linh__slam from '../data/fx/mon_warn__boss_thien_khuyet_thu_linh__slam.json';
import fx_mon_warn__boss_thu_khich_duc_chu__slam from '../data/fx/mon_warn__boss_thu_khich_duc_chu__slam.json';
import fx_mon_warn_cone__boss_tam_thu_nguc_khuyen__sweep from '../data/fx/mon_warn_cone__boss_tam_thu_nguc_khuyen__sweep.json';
import fx_mon_warn_cone__boss_thien_khuyet_thu_linh__sweep from '../data/fx/mon_warn_cone__boss_thien_khuyet_thu_linh__sweep.json';
import fx_mon_warn_cone__boss_thu_khich_duc_chu__sweep from '../data/fx/mon_warn_cone__boss_thu_khich_duc_chu__sweep.json';
import fx_mon_warn_cone__boss_vo_dien_than_quan__sweep from '../data/fx/mon_warn_cone__boss_vo_dien_than_quan__sweep.json';
import fx_mon_warn_line__boss_tam_thu_nguc_khuyen__line from '../data/fx/mon_warn_line__boss_tam_thu_nguc_khuyen__line.json';
import fx_mon_warn_line__boss_thien_khuyet_thu_linh__line from '../data/fx/mon_warn_line__boss_thien_khuyet_thu_linh__line.json';
import fx_mon_warn_line__boss_thu_khich_duc_chu__line from '../data/fx/mon_warn_line__boss_thu_khich_duc_chu__line.json';
import fx_mon_boom_circle__boss_kim_da_ma_hau__chant from '../data/fx/mon_boom_circle__boss_kim_da_ma_hau__chant.json';
import fx_mon_boom_circle__boss_kim_da_ma_hau__slam from '../data/fx/mon_boom_circle__boss_kim_da_ma_hau__slam.json';
import fx_mon_boom_circle__boss_tan_hoa_kiem_co__leap from '../data/fx/mon_boom_circle__boss_tan_hoa_kiem_co__leap.json';
import fx_mon_boom_circle__boss_xich_tan_cu_khoi__slam from '../data/fx/mon_boom_circle__boss_xich_tan_cu_khoi__slam.json';
import fx_mon_boom_circle__elite_cot_kiem_thong_linh__leap from '../data/fx/mon_boom_circle__elite_cot_kiem_thong_linh__leap.json';
import fx_mon_boom_circle__elite_da_minh_loc_vuong__caster from '../data/fx/mon_boom_circle__elite_da_minh_loc_vuong__caster.json';
import fx_mon_boom_circle__elite_hoi_giac_cu_thu__leap from '../data/fx/mon_boom_circle__elite_hoi_giac_cu_thu__leap.json';
import fx_mon_boom_cone__boss_tan_hoa_kiem_co__sweep from '../data/fx/mon_boom_cone__boss_tan_hoa_kiem_co__sweep.json';
import fx_mon_boom_cone__elite_thach_tuong_dai_tuong__caster from '../data/fx/mon_boom_cone__elite_thach_tuong_dai_tuong__caster.json';
import fx_mon_boom_line__boss_kim_da_ma_hau__line from '../data/fx/mon_boom_line__boss_kim_da_ma_hau__line.json';
import fx_mon_boom_line__boss_tan_hoa_kiem_co__charge from '../data/fx/mon_boom_line__boss_tan_hoa_kiem_co__charge.json';
import fx_mon_boom_line__boss_tan_hoa_kiem_co__line from '../data/fx/mon_boom_line__boss_tan_hoa_kiem_co__line.json';
import fx_mon_boom_line__boss_tu_nhan_ma_tuong__line from '../data/fx/mon_boom_line__boss_tu_nhan_ma_tuong__line.json';
import fx_mon_boom_line__boss_tu_nhan_ma_tuong__sweep from '../data/fx/mon_boom_line__boss_tu_nhan_ma_tuong__sweep.json';
import fx_mon_boom_line__elite_cot_kiem_thong_linh__line from '../data/fx/mon_boom_line__elite_cot_kiem_thong_linh__line.json';
import fx_mon_boom_line__elite_da_minh_loc_vuong__charge from '../data/fx/mon_boom_line__elite_da_minh_loc_vuong__charge.json';
import fx_mon_boom_line__elite_hoi_giac_cu_thu__line from '../data/fx/mon_boom_line__elite_hoi_giac_cu_thu__line.json';
import fx_mon_boom_line__elite_kd_huyet_giac_ma_tuong__charge from '../data/fx/mon_boom_line__elite_kd_huyet_giac_ma_tuong__charge.json';
import fx_mon_boom_line__elite_kd_huyet_giac_ma_tuong__line from '../data/fx/mon_boom_line__elite_kd_huyet_giac_ma_tuong__line.json';
import fx_mon_boom_line__elite_thach_tuong_dai_tuong__line from '../data/fx/mon_boom_line__elite_thach_tuong_dai_tuong__line.json';
import fx_mon_boom_line__elite_tt_cot_kiem__charge from '../data/fx/mon_boom_line__elite_tt_cot_kiem__charge.json';
import fx_mon_boom_line__elite_tt_cot_kiem__line from '../data/fx/mon_boom_line__elite_tt_cot_kiem__line.json';
import fx_mon_cast__boss_kim_da_ma_hau from '../data/fx/mon_cast__boss_kim_da_ma_hau.json';
import fx_mon_warn__boss_kim_da_ma_hau__chant from '../data/fx/mon_warn__boss_kim_da_ma_hau__chant.json';
import fx_mon_warn__boss_kim_da_ma_hau__slam from '../data/fx/mon_warn__boss_kim_da_ma_hau__slam.json';
import fx_mon_warn__boss_tan_hoa_kiem_co__leap from '../data/fx/mon_warn__boss_tan_hoa_kiem_co__leap.json';
import fx_mon_warn__boss_xich_tan_cu_khoi__slam from '../data/fx/mon_warn__boss_xich_tan_cu_khoi__slam.json';
import fx_mon_warn__elite_cot_kiem_thong_linh__leap from '../data/fx/mon_warn__elite_cot_kiem_thong_linh__leap.json';
import fx_mon_warn__elite_da_minh_loc_vuong__caster from '../data/fx/mon_warn__elite_da_minh_loc_vuong__caster.json';
import fx_mon_warn__elite_hoi_giac_cu_thu__leap from '../data/fx/mon_warn__elite_hoi_giac_cu_thu__leap.json';
import fx_mon_warn_cone__boss_tan_hoa_kiem_co__sweep from '../data/fx/mon_warn_cone__boss_tan_hoa_kiem_co__sweep.json';
import fx_mon_warn_cone__elite_thach_tuong_dai_tuong__caster from '../data/fx/mon_warn_cone__elite_thach_tuong_dai_tuong__caster.json';
import fx_mon_warn_line__boss_kim_da_ma_hau__line from '../data/fx/mon_warn_line__boss_kim_da_ma_hau__line.json';
import fx_mon_warn_line__boss_tan_hoa_kiem_co__charge from '../data/fx/mon_warn_line__boss_tan_hoa_kiem_co__charge.json';
import fx_mon_warn_line__boss_tan_hoa_kiem_co__line from '../data/fx/mon_warn_line__boss_tan_hoa_kiem_co__line.json';
import fx_mon_warn_line__boss_tu_nhan_ma_tuong__line from '../data/fx/mon_warn_line__boss_tu_nhan_ma_tuong__line.json';
import fx_mon_warn_line__boss_tu_nhan_ma_tuong__sweep from '../data/fx/mon_warn_line__boss_tu_nhan_ma_tuong__sweep.json';
import fx_mon_warn_line__elite_cot_kiem_thong_linh__line from '../data/fx/mon_warn_line__elite_cot_kiem_thong_linh__line.json';
import fx_mon_warn_line__elite_da_minh_loc_vuong__charge from '../data/fx/mon_warn_line__elite_da_minh_loc_vuong__charge.json';
import fx_mon_warn_line__elite_hoi_giac_cu_thu__line from '../data/fx/mon_warn_line__elite_hoi_giac_cu_thu__line.json';
import fx_mon_warn_line__elite_kd_huyet_giac_ma_tuong__charge from '../data/fx/mon_warn_line__elite_kd_huyet_giac_ma_tuong__charge.json';
import fx_mon_warn_line__elite_kd_huyet_giac_ma_tuong__line from '../data/fx/mon_warn_line__elite_kd_huyet_giac_ma_tuong__line.json';
import fx_mon_warn_line__elite_thach_tuong_dai_tuong__line from '../data/fx/mon_warn_line__elite_thach_tuong_dai_tuong__line.json';
import fx_mon_warn_line__elite_tt_cot_kiem__charge from '../data/fx/mon_warn_line__elite_tt_cot_kiem__charge.json';
import fx_mon_warn_line__elite_tt_cot_kiem__line from '../data/fx/mon_warn_line__elite_tt_cot_kiem__line.json';
import fx_mon_warn__boss_han_giao__slam from '../data/fx/mon_warn__boss_han_giao__slam.json';
import fx_mon_boom_circle__boss_han_giao__slam from '../data/fx/mon_boom_circle__boss_han_giao__slam.json';
import fx_mon_warn__boss_han_giao__chant from '../data/fx/mon_warn__boss_han_giao__chant.json';
import fx_mon_boom_circle__boss_han_giao__chant from '../data/fx/mon_boom_circle__boss_han_giao__chant.json';
import fx_mon_warn_cone__boss_han_giao__sweep from '../data/fx/mon_warn_cone__boss_han_giao__sweep.json';
import fx_mon_boom_cone__boss_han_giao__sweep from '../data/fx/mon_boom_cone__boss_han_giao__sweep.json';
import fx_fx_blink from '../data/fx/fx_blink.json';
import fx_fx_dotpha_kd from '../data/fx/fx_dotpha_kd.json';
import fx_fx_dotpha_hn from '../data/fx/fx_dotpha_hn.json';
import fx_fx_dotpha_na from '../data/fx/fx_dotpha_na.json';
import fx_fx_dotpha_tc from '../data/fx/fx_dotpha_tc.json';
import fx_fx_fly_off from '../data/fx/fx_fly_off.json';
import fx_fx_fly_on from '../data/fx/fx_fly_on.json';
import fx_fx_levelup from '../data/fx/fx_levelup.json';
import fx_fx_hit_cut from '../data/fx/fx_hit_cut.json';
import fx_fx_basic_kiem_tu from '../data/fx/fx_basic_kiem_tu.json';
import fx_fx_stance_kiem_tu from '../data/fx/fx_stance_kiem_tu.json';
import fx_fx_summon_kiem_dan_ban_menh from '../data/fx/fx_summon_kiem_dan_ban_menh.json';
import fx_fx_basic_tuyet_thuc from '../data/fx/fx_basic_tuyet_thuc.json';
import fx_fx_tam_anh_kiem from '../data/fx/fx_tam_anh_kiem.json';
import fx_fx_sat_y_tu_loi from '../data/fx/fx_sat_y_tu_loi.json';
import fx_skl_mai_hoa_phong_an from '../data/fx/skl_mai_hoa_phong_an.json';
import fx_skl_ngung_than_an from '../data/fx/skl_ngung_than_an.json';
import fx_skl_ho_phong_hoan_vu from '../data/fx/skl_ho_phong_hoan_vu.json';
import fx_skl_co_chi_tran_the from '../data/fx/skl_co_chi_tran_the.json';
import fx_fx_mech_summon from '../data/fx/fx_mech_summon.json';
import fx_fx_mech_buff_purge from '../data/fx/fx_mech_buff_purge.json';
import fx_fx_mech_enrage from '../data/fx/fx_mech_enrage.json';
import fx_fx_mech_shield from '../data/fx/fx_mech_shield.json';
import fx_fx_mech_heal from '../data/fx/fx_mech_heal.json';
import fx_fx_hit_smash from '../data/fx/fx_hit_smash.json';
import fx_fx_hit_stab from '../data/fx/fx_hit_stab.json';
import fx_fx_hit_crit from '../data/fx/fx_hit_crit.json';
import fx_fx_hit_block from '../data/fx/fx_hit_block.json';
import fx_fx_hit_mon from '../data/fx/fx_hit_mon.json';
import fx_fx_hit_bite from '../data/fx/fx_hit_bite.json';
import fx_fx_break from '../data/fx/fx_break.json';
import fx_fx_evade from '../data/fx/fx_evade.json';
import fx_fx_env_revive from '../data/fx/fx_env_revive.json';
import fx_fx_env_gather from '../data/fx/fx_env_gather.json';
import fx_fx_env_herb from '../data/fx/fx_env_herb.json';
import fx_fx_env_gate_flat from '../data/fx/fx_env_gate_flat.json';
import fx_fx_env_gate from '../data/fx/fx_env_gate.json';
import fx_fx_st_hot from '../data/fx/fx_st_hot.json';
import fx_fx_st_ward_end from '../data/fx/fx_st_ward_end.json';
import fx_fx_st_ward from '../data/fx/fx_st_ward.json';
import fx_fx_st_real from '../data/fx/fx_st_real.json';
import fx_fx_st_sensed from '../data/fx/fx_st_sensed.json';
import fx_fx_st_yang from '../data/fx/fx_st_yang.json';
import fx_fx_st_weak from '../data/fx/fx_st_weak.json';
import fx_fx_st_reflect from '../data/fx/fx_st_reflect.json';
import fx_fx_st_yin from '../data/fx/fx_st_yin.json';
import fx_fx_st_stun from '../data/fx/fx_st_stun.json';
import fx_fx_st_burn from '../data/fx/fx_st_burn.json';
import fx_fx_st_poison from '../data/fx/fx_st_poison.json';
import fx_fx_st_slow from '../data/fx/fx_st_slow.json';
import fx_fx_heal from '../data/fx/fx_heal.json';
import fx_fx_potion from '../data/fx/fx_potion.json';
import fx_fx_heal_tick from '../data/fx/fx_heal_tick.json';
import fx_fx_mana from '../data/fx/fx_mana.json';
import fx_fx_debris_flesh from '../data/fx/fx_debris_flesh.json';
import fx_fx_debris_stone from '../data/fx/fx_debris_stone.json';
import fx_fx_debris_metal from '../data/fx/fx_debris_metal.json';
import fx_fx_kiep_kd from '../data/fx/fx_kiep_kd.json';
import fx_fx_kiep_hn from '../data/fx/fx_kiep_hn.json';
import fx_fx_kiep_na from '../data/fx/fx_kiep_na.json';
import fx_fx_kiep_strike from '../data/fx/fx_kiep_strike.json';
import fx_fx_kiep_tc from '../data/fx/fx_kiep_tc.json';
import fx_suy_den_dark from '../data/fx/suy_den_dark.json';
import fx_suy_den_gust from '../data/fx/suy_den_gust.json';
import fx_suy_den_light from '../data/fx/suy_den_light.json';
import fx_suy_den_lit from '../data/fx/suy_den_lit.json';
import fx_suy_den_out from '../data/fx/suy_den_out.json';
import fx_suy_den_relit from '../data/fx/suy_den_relit.json';
import fx_suy_enter_linh from '../data/fx/suy_enter_linh.json';
import fx_suy_enter_tam from '../data/fx/suy_enter_tam.json';
import fx_suy_enter_the from '../data/fx/suy_enter_the.json';
import fx_suy_enter_tho from '../data/fx/suy_enter_tho.json';
import fx_suy_enter_thuc from '../data/fx/suy_enter_thuc.json';
import fx_suy_fail from '../data/fx/suy_fail.json';
import fx_suy_nhan from '../data/fx/suy_nhan.json';
import fx_suy_nhan_end from '../data/fx/suy_nhan_end.json';
import fx_suy_nhan_open from '../data/fx/suy_nhan_open.json';
import fx_suy_ok from '../data/fx/suy_ok.json';
import fx_suy_tam_bad from '../data/fx/suy_tam_bad.json';
import fx_suy_tam_good from '../data/fx/suy_tam_good.json';
import fx_suy_tam_miss from '../data/fx/suy_tam_miss.json';
import fx_suy_tam_open from '../data/fx/suy_tam_open.json';
import fx_suy_thuc_boom from '../data/fx/suy_thuc_boom.json';
import fx_suy_thuc_brew from '../data/fx/suy_thuc_brew.json';
import fx_suy_thuc_pulse from '../data/fx/suy_thuc_pulse.json';
import fx_suy_thuc_void from '../data/fx/suy_thuc_void.json';
import fx_suy_toi_hit from '../data/fx/suy_toi_hit.json';
import fx_suy_toi_miss from '../data/fx/suy_toi_miss.json';
import fx_suy_toi_warn from '../data/fx/suy_toi_warn.json';
import fx_kc_am_end from '../data/fx/kc_am_end.json';
import fx_kc_am_pool from '../data/fx/kc_am_pool.json';
import fx_kc_dt_hit from '../data/fx/kc_dt_hit.json';
import fx_kc_dt_now from '../data/fx/kc_dt_now.json';
import fx_kc_dt_parry from '../data/fx/kc_dt_parry.json';
import fx_kc_dt_wind from '../data/fx/kc_dt_wind.json';
import fx_kc_gate_1 from '../data/fx/kc_gate_1.json';
import fx_kc_gate_2 from '../data/fx/kc_gate_2.json';
import fx_kc_gate_3 from '../data/fx/kc_gate_3.json';
import fx_kc_hd_bad from '../data/fx/kc_hd_bad.json';
import fx_kc_hd_path from '../data/fx/kc_hd_path.json';
import fx_kc_hd_ok from '../data/fx/kc_hd_ok.json';
import fx_kc_mark_1 from '../data/fx/kc_mark_1.json';
import fx_kc_mark_2 from '../data/fx/kc_mark_2.json';
import fx_kc_mark_3 from '../data/fx/kc_mark_3.json';
import fx_hk_chau from '../data/fx/hk_chau.json';
import fx_hk_chau_get from '../data/fx/hk_chau_get.json';
import fx_hk_chau_gone from '../data/fx/hk_chau_gone.json';
import fx_hk_enter from '../data/fx/hk_enter.json';
import fx_hk_huyet_kill from '../data/fx/hk_huyet_kill.json';
import fx_hk_huyet_spawn from '../data/fx/hk_huyet_spawn.json';
import fx_hk_loi_boom from '../data/fx/hk_loi_boom.json';
import fx_hk_loi_hot from '../data/fx/hk_loi_hot.json';
import fx_hk_loi_rod from '../data/fx/hk_loi_rod.json';
import fx_hk_loi_zap from '../data/fx/hk_loi_zap.json';
import fx_hk_luan_grind from '../data/fx/hk_luan_grind.json';
import fx_hk_luan_warn from '../data/fx/hk_luan_warn.json';
import fx_hk_luan_wheel from '../data/fx/hk_luan_wheel.json';
import fx_hk_ly_cut from '../data/fx/hk_ly_cut.json';
import fx_hk_ly_out from '../data/fx/hk_ly_out.json';
import fx_hk_ly_seal from '../data/fx/hk_ly_seal.json';
import fx_hk_phong_blow from '../data/fx/hk_phong_blow.json';
import fx_hk_phong_hit from '../data/fx/hk_phong_hit.json';
import fx_hk_phong_pillar from '../data/fx/hk_phong_pillar.json';
import fx_hk_phong_safe from '../data/fx/hk_phong_safe.json';
import fx_hk_phong_warn from '../data/fx/hk_phong_warn.json';
import fx_hk_tuc_bad from '../data/fx/hk_tuc_bad.json';
import fx_hk_tuc_beat from '../data/fx/hk_tuc_beat.json';
import fx_hk_tuc_good from '../data/fx/hk_tuc_good.json';
import fx_hk_tuyet_drift from '../data/fx/hk_tuyet_drift.json';
import fx_hk_van_bad from '../data/fx/hk_van_bad.json';
import fx_hk_van_ok from '../data/fx/hk_van_ok.json';
import fx_hk_van_spin from '../data/fx/hk_van_spin.json';
import fx_hk_van_true from '../data/fx/hk_van_true.json';
import fx_skl_hoanh_kiem_pha_mach from '../data/fx/skl_hoanh_kiem_pha_mach.json';
import fx_skl_hoi_nguyen_thuat from '../data/fx/skl_hoi_nguyen_thuat.json';
import fx_skl_ngu_kiem_tran from '../data/fx/skl_ngu_kiem_tran.json';
import fx_skl_tran_kiem from '../data/fx/skl_tran_kiem.json';
import fx_skl_tran_kiem_tram from '../data/fx/skl_tran_kiem_tram.json';
import fx_skl_tran_kiem_vu from '../data/fx/skl_tran_kiem_vu.json';
import fx_skl_kiem_anh_bo from '../data/fx/skl_kiem_anh_bo.json';
import fx_skl_kiem_dan_ban_menh from '../data/fx/skl_kiem_dan_ban_menh.json';
import fx_skl_kiem_vu_tam_diep from '../data/fx/skl_kiem_vu_tam_diep.json';
import fx_skl_thien_kiem_vu__aaa from '../data/fx/skl_thien_kiem_vu__aaa.json';
import fx_skl_phi_kiem_truy_hon__aaa from '../data/fx/skl_phi_kiem_truy_hon__aaa.json';
import fx_skl_kiem_khi_tram__aaa from '../data/fx/skl_kiem_khi_tram__aaa.json';
import fx_fx_hit_cut__aaa from '../data/fx/fx_hit_cut__aaa.json';
import fx_fx_basic_kiem_tu__aaa from '../data/fx/fx_basic_kiem_tu__aaa.json';
import fx_skl_van_kiem_quy_tong__aaa from '../data/fx/skl_van_kiem_quy_tong__aaa.json';
import fx_skl_kiem_khi_tram__kiem from '../data/fx/skl_kiem_khi_tram__kiem.json';
import fx_skl_phi_kiem_truy_hon__kiem from '../data/fx/skl_phi_kiem_truy_hon__kiem.json';
import fx_skl_kiem_anh_bo__kiem from '../data/fx/skl_kiem_anh_bo__kiem.json';
import fx_skl_thien_kiem_vu__kiem from '../data/fx/skl_thien_kiem_vu__kiem.json';
import fx_skl_van_kiem_quy_tong__kiem from '../data/fx/skl_van_kiem_quy_tong__kiem.json';
import fx_fx_basic_kiem_tu__kiem from '../data/fx/fx_basic_kiem_tu__kiem.json';
import fx_skl_hoanh_kiem_pha_mach__kiem from '../data/fx/skl_hoanh_kiem_pha_mach__kiem.json';
import fx_skl_kiem_vu_tam_diep__kiem from '../data/fx/skl_kiem_vu_tam_diep__kiem.json';
import fx_skl_kiem_dan_ban_menh__kiem from '../data/fx/skl_kiem_dan_ban_menh__kiem.json';
import fx_skl_nghich_kiem_chuyen_phong__kiem from '../data/fx/skl_nghich_kiem_chuyen_phong__kiem.json';
import fx_skl_phan_anh_kiem_anh__kiem from '../data/fx/skl_phan_anh_kiem_anh__kiem.json';
import fx_skl_thuan_di_tram__kiem from '../data/fx/skl_thuan_di_tram__kiem.json';
import fx_skl_thien_kiem_hoa_hinh__kiem from '../data/fx/skl_thien_kiem_hoa_hinh__kiem.json';
import fx_skl_ngu_kiem_tran__kiem from '../data/fx/skl_ngu_kiem_tran__kiem.json';
import fx_skl_tran_kiem__kiem from '../data/fx/skl_tran_kiem__kiem.json';
import fx_skl_tran_kiem_tram__kiem from '../data/fx/skl_tran_kiem_tram__kiem.json';
import fx_skl_tran_kiem_vu__kiem from '../data/fx/skl_tran_kiem_vu__kiem.json';
import fx_skl_ngung_than_an__aaa from '../data/fx/skl_ngung_than_an__aaa.json';
import fx_skl_mai_hoa_phong_an__aaa from '../data/fx/skl_mai_hoa_phong_an__aaa.json';
import fx_skl_hoanh_kiem_pha_mach__aaa from '../data/fx/skl_hoanh_kiem_pha_mach__aaa.json';
import fx_skl_ho_phong_hoan_vu__aaa from '../data/fx/skl_ho_phong_hoan_vu__aaa.json';
import fx_skl_co_chi_tran_the__aaa from '../data/fx/skl_co_chi_tran_the__aaa.json';
import fx_skl_linh_khi_ho_the from '../data/fx/skl_linh_khi_ho_the.json';
import fx_skl_loi_dinh_nhat_kiem from '../data/fx/skl_loi_dinh_nhat_kiem.json';
import fx_skl_nghich_kiem_chuyen_phong from '../data/fx/skl_nghich_kiem_chuyen_phong.json';
import fx_skl_phan_anh_kiem_anh from '../data/fx/skl_phan_anh_kiem_anh.json';
import fx_skl_phi_kiem_truy_hon from '../data/fx/skl_phi_kiem_truy_hon.json';
import fx_skl_thien_kiem_hoa_hinh from '../data/fx/skl_thien_kiem_hoa_hinh.json';
import fx_skl_thien_kiem_vu from '../data/fx/skl_thien_kiem_vu.json';
import fx_skl_thuan_di_tram from '../data/fx/skl_thuan_di_tram.json';
import fx_skl_van_kiem_quy_tong from '../data/fx/skl_van_kiem_quy_tong.json';
import fx_mon_boom_circle__boss_dao_linh__slam from '../data/fx/mon_boom_circle__boss_dao_linh__slam.json';
import fx_mon_boom_circle__boss_dinh_linh__slam from '../data/fx/mon_boom_circle__boss_dinh_linh__slam.json';
import fx_mon_boom_circle__boss_hu_anh_chu__slam from '../data/fx/mon_boom_circle__boss_hu_anh_chu__slam.json';
import fx_mon_boom_circle__boss_kieu_thu__slam from '../data/fx/mon_boom_circle__boss_kieu_thu__slam.json';
import fx_mon_boom_circle__boss_lo_linh__slam from '../data/fx/mon_boom_circle__boss_lo_linh__slam.json';
import fx_mon_boom_circle__boss_phu_chu__slam from '../data/fx/mon_boom_circle__boss_phu_chu__slam.json';
import fx_mon_boom_circle__boss_thach_tuong__slam from '../data/fx/mon_boom_circle__boss_thach_tuong__slam.json';
import fx_mon_boom_circle__boss_tu_quang_duc_chu__chant from '../data/fx/mon_boom_circle__boss_tu_quang_duc_chu__chant.json';
import fx_mon_boom_circle__boss_tu_quang_duc_chu__slam from '../data/fx/mon_boom_circle__boss_tu_quang_duc_chu__slam.json';
import fx_mon_boom_circle__elite_lo_thach_tuong__leap from '../data/fx/mon_boom_circle__elite_lo_thach_tuong__leap.json';
import fx_mon_boom_circle__elite_may_lang_vuong__leap from '../data/fx/mon_boom_circle__elite_may_lang_vuong__leap.json';
import fx_mon_boom_circle__elite_sa_tuong__leap from '../data/fx/mon_boom_circle__elite_sa_tuong__leap.json';
import fx_mon_boom_cone__boss_dao_linh__sweep from '../data/fx/mon_boom_cone__boss_dao_linh__sweep.json';
import fx_mon_boom_cone__boss_dinh_linh__sweep from '../data/fx/mon_boom_cone__boss_dinh_linh__sweep.json';
import fx_mon_boom_cone__boss_hu_anh_chu__sweep from '../data/fx/mon_boom_cone__boss_hu_anh_chu__sweep.json';
import fx_mon_boom_cone__boss_kieu_thu__sweep from '../data/fx/mon_boom_cone__boss_kieu_thu__sweep.json';
import fx_mon_boom_cone__boss_lo_linh__sweep from '../data/fx/mon_boom_cone__boss_lo_linh__sweep.json';
import fx_mon_boom_cone__boss_phu_chu__sweep from '../data/fx/mon_boom_cone__boss_phu_chu__sweep.json';
import fx_mon_boom_cone__boss_tu_quang_duc_chu__sweep from '../data/fx/mon_boom_cone__boss_tu_quang_duc_chu__sweep.json';
import fx_mon_boom_line__boss_dao_linh__line from '../data/fx/mon_boom_line__boss_dao_linh__line.json';
import fx_mon_boom_line__boss_dinh_linh__line from '../data/fx/mon_boom_line__boss_dinh_linh__line.json';
import fx_mon_boom_line__boss_hu_anh_chu__line from '../data/fx/mon_boom_line__boss_hu_anh_chu__line.json';
import fx_mon_boom_line__boss_kieu_thu__line from '../data/fx/mon_boom_line__boss_kieu_thu__line.json';
import fx_mon_boom_line__boss_lo_linh__line from '../data/fx/mon_boom_line__boss_lo_linh__line.json';
import fx_mon_boom_line__boss_phu_chu__line from '../data/fx/mon_boom_line__boss_phu_chu__line.json';
import fx_mon_boom_line__boss_thach_tuong__line from '../data/fx/mon_boom_line__boss_thach_tuong__line.json';
import fx_mon_boom_line__boss_tu_quang_duc_chu__line from '../data/fx/mon_boom_line__boss_tu_quang_duc_chu__line.json';
import fx_mon_boom_line__boss_ve_kieu__line from '../data/fx/mon_boom_line__boss_ve_kieu__line.json';
import fx_mon_boom_line__elite_anh_hac_vuong__charge from '../data/fx/mon_boom_line__elite_anh_hac_vuong__charge.json';
import fx_mon_boom_line__elite_hu_anh_nhan__line from '../data/fx/mon_boom_line__elite_hu_anh_nhan__line.json';
import fx_mon_boom_line__elite_lo_thach_tuong__line from '../data/fx/mon_boom_line__elite_lo_thach_tuong__line.json';
import fx_mon_boom_line__elite_may_lang_vuong__charge from '../data/fx/mon_boom_line__elite_may_lang_vuong__charge.json';
import fx_mon_boom_line__elite_sa_tuong__line from '../data/fx/mon_boom_line__elite_sa_tuong__line.json';
import fx_mon_cast__boss_tu_quang_duc_chu from '../data/fx/mon_cast__boss_tu_quang_duc_chu.json';
import fx_mon_warn__boss_dao_linh__slam from '../data/fx/mon_warn__boss_dao_linh__slam.json';
import fx_mon_warn__boss_dinh_linh__slam from '../data/fx/mon_warn__boss_dinh_linh__slam.json';
import fx_mon_warn__boss_hu_anh_chu__slam from '../data/fx/mon_warn__boss_hu_anh_chu__slam.json';
import fx_mon_warn__boss_kieu_thu__slam from '../data/fx/mon_warn__boss_kieu_thu__slam.json';
import fx_mon_warn__boss_lo_linh__slam from '../data/fx/mon_warn__boss_lo_linh__slam.json';
import fx_mon_warn__boss_phu_chu__slam from '../data/fx/mon_warn__boss_phu_chu__slam.json';
import fx_mon_warn__boss_thach_tuong__slam from '../data/fx/mon_warn__boss_thach_tuong__slam.json';
import fx_mon_warn__boss_tu_quang_duc_chu__chant from '../data/fx/mon_warn__boss_tu_quang_duc_chu__chant.json';
import fx_mon_warn__boss_tu_quang_duc_chu__slam from '../data/fx/mon_warn__boss_tu_quang_duc_chu__slam.json';
import fx_mon_warn__elite_lo_thach_tuong__leap from '../data/fx/mon_warn__elite_lo_thach_tuong__leap.json';
import fx_mon_warn__elite_may_lang_vuong__leap from '../data/fx/mon_warn__elite_may_lang_vuong__leap.json';
import fx_mon_warn__elite_sa_tuong__leap from '../data/fx/mon_warn__elite_sa_tuong__leap.json';
import fx_mon_warn_cone__boss_dao_linh__sweep from '../data/fx/mon_warn_cone__boss_dao_linh__sweep.json';
import fx_mon_warn_cone__boss_dinh_linh__sweep from '../data/fx/mon_warn_cone__boss_dinh_linh__sweep.json';
import fx_mon_warn_cone__boss_hu_anh_chu__sweep from '../data/fx/mon_warn_cone__boss_hu_anh_chu__sweep.json';
import fx_mon_warn_cone__boss_kieu_thu__sweep from '../data/fx/mon_warn_cone__boss_kieu_thu__sweep.json';
import fx_mon_warn_cone__boss_lo_linh__sweep from '../data/fx/mon_warn_cone__boss_lo_linh__sweep.json';
import fx_mon_warn_cone__boss_phu_chu__sweep from '../data/fx/mon_warn_cone__boss_phu_chu__sweep.json';
import fx_mon_warn_cone__boss_tu_quang_duc_chu__sweep from '../data/fx/mon_warn_cone__boss_tu_quang_duc_chu__sweep.json';
import fx_mon_warn_line__boss_dao_linh__line from '../data/fx/mon_warn_line__boss_dao_linh__line.json';
import fx_mon_warn_line__boss_dinh_linh__line from '../data/fx/mon_warn_line__boss_dinh_linh__line.json';
import fx_mon_warn_line__boss_hu_anh_chu__line from '../data/fx/mon_warn_line__boss_hu_anh_chu__line.json';
import fx_mon_warn_line__boss_kieu_thu__line from '../data/fx/mon_warn_line__boss_kieu_thu__line.json';
import fx_mon_warn_line__boss_lo_linh__line from '../data/fx/mon_warn_line__boss_lo_linh__line.json';
import fx_mon_warn_line__boss_phu_chu__line from '../data/fx/mon_warn_line__boss_phu_chu__line.json';
import fx_mon_warn_line__boss_thach_tuong__line from '../data/fx/mon_warn_line__boss_thach_tuong__line.json';
import fx_mon_warn_line__boss_tu_quang_duc_chu__line from '../data/fx/mon_warn_line__boss_tu_quang_duc_chu__line.json';
import fx_mon_warn_line__boss_ve_kieu__line from '../data/fx/mon_warn_line__boss_ve_kieu__line.json';
import fx_mon_warn_line__elite_anh_hac_vuong__charge from '../data/fx/mon_warn_line__elite_anh_hac_vuong__charge.json';
import fx_mon_warn_line__elite_hu_anh_nhan__line from '../data/fx/mon_warn_line__elite_hu_anh_nhan__line.json';
import fx_mon_warn_line__elite_lo_thach_tuong__line from '../data/fx/mon_warn_line__elite_lo_thach_tuong__line.json';
import fx_mon_warn_line__elite_may_lang_vuong__charge from '../data/fx/mon_warn_line__elite_may_lang_vuong__charge.json';
import fx_mon_warn_line__elite_sa_tuong__line from '../data/fx/mon_warn_line__elite_sa_tuong__line.json';

// Thủy Mặc họ tầm xa (30/11)
import fx_fx_summon_co_trieu from '../data/fx/fx_summon_co_trieu.json';
import fx_fx_summon_tat_dau_thanh_binh from '../data/fx/fx_summon_tat_dau_thanh_binh.json';

// Thủy Mặc họ tầm xa (30/11)

/** Dòng thời gian hiệu ứng theo chiêu (VFX-V0): `data/fx/<id chiêu>.json`. Chiêu không có thì dùng đường hiệu ứng cũ. */
export const FX_TIMELINES = [
  fxKiemKhiTramJson,
  // Hiệu ứng kéo dài của họ cận chiến (tư thế, hiện thân); `stage.ts` lặp theo `loopPeriod` tới hết chiêu.
  fx_fx_stance_kiem_tu,
  fx_fx_summon_kiem_dan_ban_menh,
  fx_fx_basic_tuyet_thuc,
  fx_fx_tam_anh_kiem,
  fx_fx_sat_y_tu_loi,
  fx_skl_mai_hoa_phong_an,
  fx_skl_ngung_than_an,
  fx_skl_ho_phong_hoan_vu,
  fx_skl_co_chi_tran_the,
  fx_fx_summon_co_trieu,
  fx_fx_summon_tat_dau_thanh_binh,
  fxPhiKiemJson,
  fx_fx_blink,
  fx_fx_dotpha_hn,
  fx_fx_dotpha_kd,
  fx_fx_dotpha_na,
  fx_fx_dotpha_tc,
  fx_fx_levelup,
  fx_fx_hit_cut,
  // Đòn thường theo hướng tu (VFX Thủy Mặc, tools/vfx-forge/*-thuymac.mjs).
  fx_fx_basic_kiem_tu,
  // Cơ chế Ải Chủ kiểu Thủy Mặc (tools/vfx-forge/mech-thuymac.mjs); `mechFx.ts` ưu tiên chúng hơn mon_idle_*.
  fx_fx_mech_summon,
  fx_fx_mech_buff_purge,
  fx_fx_mech_enrage,
  fx_fx_mech_shield,
  fx_fx_mech_heal,
  fx_fx_hit_smash,
  fx_fx_hit_stab,
  fx_fx_hit_crit,
  fx_fx_hit_block,
  fx_fx_hit_mon,
  fx_fx_hit_bite,
  fx_fx_break,
  fx_fx_evade,
  fx_fx_env_revive,
  fx_fx_env_gather,
  fx_fx_env_herb,
  fx_fx_env_gate_flat,
  fx_fx_env_gate,
  fx_fx_st_hot,
  fx_fx_st_ward_end,
  fx_fx_st_ward,
  fx_fx_st_real,
  fx_fx_st_sensed,
  fx_fx_st_yang,
  fx_fx_st_weak,
  fx_fx_st_reflect,
  fx_fx_st_yin,
  fx_fx_st_stun,
  fx_fx_st_burn,
  fx_fx_st_poison,
  fx_fx_st_slow,
  fx_fx_heal,
  fx_fx_potion,
  fx_fx_heal_tick,
  fx_fx_mana,
  fx_fx_debris_flesh,
  fx_fx_debris_stone,
  fx_fx_debris_metal,
  fx_fx_fly_on,
  fx_fx_fly_off,
  fx_fx_kiep_hn,
  fx_fx_kiep_kd,
  fx_fx_kiep_na,
  fx_fx_kiep_strike,
  fx_fx_kiep_tc,
  fx_skl_hoanh_kiem_pha_mach,
  fx_skl_hoi_nguyen_thuat,
  fx_skl_kiem_anh_bo,
  fx_skl_ngu_kiem_tran,
  fx_skl_tran_kiem,
  fx_skl_tran_kiem_tram,
  fx_skl_tran_kiem_vu,
  fx_skl_kiem_dan_ban_menh,
  fx_skl_kiem_vu_tam_diep,
  fx_skl_thien_kiem_vu__aaa,
  fx_skl_phi_kiem_truy_hon__aaa,
  fx_skl_kiem_khi_tram__aaa,
  fx_fx_hit_cut__aaa,
  fx_fx_basic_kiem_tu__aaa,
  fx_skl_van_kiem_quy_tong__aaa,
  fx_skl_ngung_than_an__aaa,
  fx_skl_mai_hoa_phong_an__aaa,
  fx_skl_hoanh_kiem_pha_mach__aaa,
  fx_skl_ho_phong_hoan_vu__aaa,
  fx_skl_co_chi_tran_the__aaa,
  fx_skl_linh_khi_ho_the,
  fx_skl_loi_dinh_nhat_kiem,
  fx_skl_nghich_kiem_chuyen_phong,
  fx_skl_phan_anh_kiem_anh,
  fx_skl_phi_kiem_truy_hon,
  fx_skl_thien_kiem_hoa_hinh,
  fx_skl_thien_kiem_vu,
  fx_skl_thuan_di_tram,
  fx_skl_van_kiem_quy_tong,
  fx_skl_kiem_khi_tram__kiem,
  fx_skl_phi_kiem_truy_hon__kiem,
  fx_skl_kiem_anh_bo__kiem,
  fx_skl_thien_kiem_vu__kiem,
  fx_skl_van_kiem_quy_tong__kiem,
  fx_fx_basic_kiem_tu__kiem,
  fx_skl_hoanh_kiem_pha_mach__kiem,
  fx_skl_kiem_vu_tam_diep__kiem,
  fx_skl_kiem_dan_ban_menh__kiem,
  fx_skl_nghich_kiem_chuyen_phong__kiem,
  fx_skl_phan_anh_kiem_anh__kiem,
  fx_skl_thuan_di_tram__kiem,
  fx_skl_thien_kiem_hoa_hinh__kiem,
  fx_skl_ngu_kiem_tran__kiem,
  fx_skl_tran_kiem__kiem,
  fx_skl_tran_kiem_tram__kiem,
  fx_skl_tran_kiem_vu__kiem,
] as unknown as FxTimeline[];
export const FX_TIMELINE = new Map(FX_TIMELINES.map((f) => [f.skill, f]));
/** Dòng thời gian hiệu ứng của quái/tinh anh/boss (VFX-V5): `data/fx/mon_*.json`, khóa theo loại sự kiện (mon_hit, mon_strike, mon_boom_circle...). Màu theo ngũ hành lúc chạy. */
export const MON_FX_TIMELINES = [
  fx_mon_idle_summon_tick,
  fx_mon_idle_formation_tick,
  fx_mon_idle_stance,
  fx_mon_idle_summon,
  fx_mon_idle_purge,
  fx_mon_idle_enrage,
  fx_mon_idle_shield,
  fx_mon_idle_heal,
  fx_mon_bolt_impact,
  fx_mon_bolt_muzzle,
  fx_mon_boom_circle,
  fx_mon_boom_cone,
  fx_mon_boom_line,
  fx_mon_cast,
  fx_mon_death,
  fx_mon_face,
  fx_mon_face_warn,
  fx_mon_warn_cone,
  fx_mon_warn_line,
  fx_mon_warn,
  fx_mon_cast__boss_han_giao,
  fx_mon_boom_circle__elite_ho_mach_khoi_tuong__leap,
  fx_mon_boom_circle__elite_liet_cot_bao__leap,
  fx_mon_boom_circle__elite_loi_van_su_vuong__caster,
  fx_mon_boom_circle__elite_loi_van_su_vuong__leap,
  fx_mon_boom_circle__elite_xich_sa_ngo_cong__burrow,
  fx_mon_boom_cone__elite_xich_sa_ngo_cong__caster,
  fx_mon_boom_cone__elite_xich_sa_ngo_cong__emerge,
  fx_mon_boom_line__elite_kinh_dien_ma_quan__line,
  fx_mon_warn__elite_ho_mach_khoi_tuong__leap,
  fx_mon_warn__elite_liet_cot_bao__leap,
  fx_mon_warn__elite_loi_van_su_vuong__caster,
  fx_mon_warn__elite_loi_van_su_vuong__leap,
  fx_mon_warn__elite_xich_sa_ngo_cong__burrow,
  fx_mon_warn_cone__elite_xich_sa_ngo_cong__caster,
  fx_mon_warn_cone__elite_xich_sa_ngo_cong__emerge,
  fx_mon_warn_line__elite_kinh_dien_ma_quan__line,
  fx_mon_boom_cone__elite_cu_nham_vien__caster,
  fx_mon_boom_cone__elite_huyet_nha_lang__caster,
  fx_mon_warn_cone__elite_cu_nham_vien__caster,
  fx_mon_warn_cone__elite_huyet_nha_lang__caster,
  fx_mon_boom_circle__boss_dia_mach_long__chant,
  fx_mon_boom_circle__boss_huyet_lang_vuong__slam,
  fx_mon_boom_circle__boss_kiem_khoi__slam,
  fx_mon_boom_circle__boss_thach_tam_khoi_vuong__leap,
  fx_mon_boom_circle__boss_kinh_nguyet_chan_quan__slam,
  fx_mon_boom_circle__boss_van_hai_kinh_vuong__chant,
  fx_mon_boom_circle__boss_van_hai_kinh_vuong__slam,
  fx_mon_boom_cone__boss_kinh_nguyet_chan_quan__sweep,
  fx_mon_boom_cone__boss_van_hai_kinh_vuong__sweep,
  fx_mon_boom_line__boss_kinh_nguyet_chan_quan__line,
  fx_mon_boom_line__boss_van_hai_kinh_vuong__line,
  fx_mon_cast__boss_van_hai_kinh_vuong,
  fx_mon_warn__boss_kinh_nguyet_chan_quan__slam,
  fx_mon_warn__boss_van_hai_kinh_vuong__chant,
  fx_mon_warn__boss_van_hai_kinh_vuong__slam,
  fx_mon_warn_cone__boss_kinh_nguyet_chan_quan__sweep,
  fx_mon_warn_cone__boss_van_hai_kinh_vuong__sweep,
  fx_mon_warn_line__boss_kinh_nguyet_chan_quan__line,
  fx_mon_warn_line__boss_van_hai_kinh_vuong__line,
  fx_mon_boom_circle__boss_thon_mach_ngo_cong_vuong__burrow,
  fx_mon_boom_cone__boss_thon_mach_ngo_cong_vuong__emerge,
  fx_mon_warn__boss_thon_mach_ngo_cong_vuong__burrow,
  fx_mon_warn_cone__boss_thon_mach_ngo_cong_vuong__emerge,
  fx_mon_boom_circle__boss_thon_mach_ngo_cong_vuong__chant,
  fx_mon_boom_circle__boss_thon_mach_ngo_cong_vuong__slam,
  fx_mon_boom_circle__boss_thu_mo_tuong__chant,
  fx_mon_boom_cone__boss_huyet_lang_vuong__sweep,
  fx_mon_boom_line__boss_dia_mach_long__line,
  fx_mon_boom_line__boss_kiem_khoi__sweep,
  fx_mon_boom_line__boss_thach_tam_khoi_vuong__line,
  fx_mon_boom_line__boss_thu_mo_tuong__sweep,
  fx_mon_cast__boss_dia_mach_long,
  fx_mon_cast__boss_thon_mach_ngo_cong_vuong,
  fx_mon_cast__boss_thu_mo_tuong,
  fx_mon_warn__boss_dia_mach_long__chant,
  fx_mon_warn__boss_dia_mach_long__slam,
  fx_mon_warn__boss_huyet_lang_vuong__slam,
  fx_mon_warn__boss_kiem_khoi__slam,
  fx_mon_warn__boss_thach_tam_khoi_vuong__leap,
  fx_mon_warn__boss_thon_mach_ngo_cong_vuong__chant,
  fx_mon_warn__boss_thon_mach_ngo_cong_vuong__slam,
  fx_mon_warn__boss_thu_mo_tuong__chant,
  fx_mon_warn_cone__boss_huyet_lang_vuong__sweep,
  fx_mon_warn_line__boss_dia_mach_long__line,
  fx_mon_warn_line__boss_kiem_khoi__sweep,
  fx_mon_warn_line__boss_thach_tam_khoi_vuong__line,
  fx_mon_warn_line__boss_thu_mo_tuong__sweep,
  fx_mon_boom_circle__boss_tam_thu_nguc_khuyen__chant,
  fx_mon_boom_circle__boss_tam_thu_nguc_khuyen__slam,
  fx_mon_boom_circle__boss_thien_khuyet_thu_linh__chant,
  fx_mon_boom_circle__boss_thien_khuyet_thu_linh__slam,
  fx_mon_boom_circle__boss_thu_khich_duc_chu__slam,
  fx_mon_boom_cone__boss_tam_thu_nguc_khuyen__sweep,
  fx_mon_boom_cone__boss_thien_khuyet_thu_linh__sweep,
  fx_mon_boom_cone__boss_thu_khich_duc_chu__sweep,
  fx_mon_boom_cone__boss_vo_dien_than_quan__sweep,
  fx_mon_boom_line__boss_tam_thu_nguc_khuyen__line,
  fx_mon_boom_line__boss_thien_khuyet_thu_linh__line,
  fx_mon_boom_line__boss_thu_khich_duc_chu__line,
  fx_mon_cast__boss_tam_thu_nguc_khuyen,
  fx_mon_cast__boss_thien_khuyet_thu_linh,
  fx_mon_warn__boss_tam_thu_nguc_khuyen__chant,
  fx_mon_warn__boss_tam_thu_nguc_khuyen__slam,
  fx_mon_warn__boss_thien_khuyet_thu_linh__chant,
  fx_mon_warn__boss_thien_khuyet_thu_linh__slam,
  fx_mon_warn__boss_thu_khich_duc_chu__slam,
  fx_mon_warn_cone__boss_tam_thu_nguc_khuyen__sweep,
  fx_mon_warn_cone__boss_thien_khuyet_thu_linh__sweep,
  fx_mon_warn_cone__boss_thu_khich_duc_chu__sweep,
  fx_mon_warn_cone__boss_vo_dien_than_quan__sweep,
  fx_mon_warn_line__boss_tam_thu_nguc_khuyen__line,
  fx_mon_warn_line__boss_thien_khuyet_thu_linh__line,
  fx_mon_warn_line__boss_thu_khich_duc_chu__line,
  fx_mon_boom_circle__boss_kim_da_ma_hau__chant,
  fx_mon_boom_circle__boss_kim_da_ma_hau__slam,
  fx_mon_boom_circle__boss_tan_hoa_kiem_co__leap,
  fx_mon_boom_circle__boss_xich_tan_cu_khoi__slam,
  fx_mon_boom_circle__elite_cot_kiem_thong_linh__leap,
  fx_mon_boom_circle__elite_da_minh_loc_vuong__caster,
  fx_mon_boom_circle__elite_hoi_giac_cu_thu__leap,
  fx_mon_boom_cone__boss_tan_hoa_kiem_co__sweep,
  fx_mon_boom_cone__elite_thach_tuong_dai_tuong__caster,
  fx_mon_boom_line__boss_kim_da_ma_hau__line,
  fx_mon_boom_line__boss_tan_hoa_kiem_co__charge,
  fx_mon_boom_line__boss_tan_hoa_kiem_co__line,
  fx_mon_boom_line__boss_tu_nhan_ma_tuong__line,
  fx_mon_boom_line__boss_tu_nhan_ma_tuong__sweep,
  fx_mon_boom_line__elite_cot_kiem_thong_linh__line,
  fx_mon_boom_line__elite_da_minh_loc_vuong__charge,
  fx_mon_boom_line__elite_hoi_giac_cu_thu__line,
  fx_mon_boom_line__elite_kd_huyet_giac_ma_tuong__charge,
  fx_mon_boom_line__elite_kd_huyet_giac_ma_tuong__line,
  fx_mon_boom_line__elite_thach_tuong_dai_tuong__line,
  fx_mon_boom_line__elite_tt_cot_kiem__charge,
  fx_mon_boom_line__elite_tt_cot_kiem__line,
  fx_mon_cast__boss_kim_da_ma_hau,
  fx_mon_warn__boss_kim_da_ma_hau__chant,
  fx_mon_warn__boss_kim_da_ma_hau__slam,
  fx_mon_warn__boss_tan_hoa_kiem_co__leap,
  fx_mon_warn__boss_xich_tan_cu_khoi__slam,
  fx_mon_warn__elite_cot_kiem_thong_linh__leap,
  fx_mon_warn__elite_da_minh_loc_vuong__caster,
  fx_mon_warn__elite_hoi_giac_cu_thu__leap,
  fx_mon_warn_cone__boss_tan_hoa_kiem_co__sweep,
  fx_mon_warn_cone__elite_thach_tuong_dai_tuong__caster,
  fx_mon_warn_line__boss_kim_da_ma_hau__line,
  fx_mon_warn_line__boss_tan_hoa_kiem_co__charge,
  fx_mon_warn_line__boss_tan_hoa_kiem_co__line,
  fx_mon_warn_line__boss_tu_nhan_ma_tuong__line,
  fx_mon_warn_line__boss_tu_nhan_ma_tuong__sweep,
  fx_mon_warn_line__elite_cot_kiem_thong_linh__line,
  fx_mon_warn_line__elite_da_minh_loc_vuong__charge,
  fx_mon_warn_line__elite_hoi_giac_cu_thu__line,
  fx_mon_warn_line__elite_kd_huyet_giac_ma_tuong__charge,
  fx_mon_warn_line__elite_kd_huyet_giac_ma_tuong__line,
  fx_mon_warn_line__elite_thach_tuong_dai_tuong__line,
  fx_mon_warn_line__elite_tt_cot_kiem__charge,
  fx_mon_warn_line__elite_tt_cot_kiem__line,
  fx_mon_warn__boss_han_giao__slam,
  fx_mon_boom_circle__boss_han_giao__slam,
  fx_mon_warn__boss_han_giao__chant,
  fx_mon_boom_circle__boss_han_giao__chant,
  fx_mon_warn_cone__boss_han_giao__sweep,
  fx_mon_boom_cone__boss_han_giao__sweep,
  fx_mon_boom_circle__boss_dao_linh__slam,
  fx_mon_boom_circle__boss_dinh_linh__slam,
  fx_mon_boom_circle__boss_hu_anh_chu__slam,
  fx_mon_boom_circle__boss_kieu_thu__slam,
  fx_mon_boom_circle__boss_lo_linh__slam,
  fx_mon_boom_circle__boss_phu_chu__slam,
  fx_mon_boom_circle__boss_thach_tuong__slam,
  fx_mon_boom_circle__boss_tu_quang_duc_chu__chant,
  fx_mon_boom_circle__boss_tu_quang_duc_chu__slam,
  fx_mon_boom_circle__elite_lo_thach_tuong__leap,
  fx_mon_boom_circle__elite_may_lang_vuong__leap,
  fx_mon_boom_circle__elite_sa_tuong__leap,
  fx_mon_boom_cone__boss_dao_linh__sweep,
  fx_mon_boom_cone__boss_dinh_linh__sweep,
  fx_mon_boom_cone__boss_hu_anh_chu__sweep,
  fx_mon_boom_cone__boss_kieu_thu__sweep,
  fx_mon_boom_cone__boss_lo_linh__sweep,
  fx_mon_boom_cone__boss_phu_chu__sweep,
  fx_mon_boom_cone__boss_tu_quang_duc_chu__sweep,
  fx_mon_boom_line__boss_dao_linh__line,
  fx_mon_boom_line__boss_dinh_linh__line,
  fx_mon_boom_line__boss_hu_anh_chu__line,
  fx_mon_boom_line__boss_kieu_thu__line,
  fx_mon_boom_line__boss_lo_linh__line,
  fx_mon_boom_line__boss_phu_chu__line,
  fx_mon_boom_line__boss_thach_tuong__line,
  fx_mon_boom_line__boss_tu_quang_duc_chu__line,
  fx_mon_boom_line__boss_ve_kieu__line,
  fx_mon_boom_line__elite_anh_hac_vuong__charge,
  fx_mon_boom_line__elite_hu_anh_nhan__line,
  fx_mon_boom_line__elite_lo_thach_tuong__line,
  fx_mon_boom_line__elite_may_lang_vuong__charge,
  fx_mon_boom_line__elite_sa_tuong__line,
  fx_mon_cast__boss_tu_quang_duc_chu,
  fx_mon_warn__boss_dao_linh__slam,
  fx_mon_warn__boss_dinh_linh__slam,
  fx_mon_warn__boss_hu_anh_chu__slam,
  fx_mon_warn__boss_kieu_thu__slam,
  fx_mon_warn__boss_lo_linh__slam,
  fx_mon_warn__boss_phu_chu__slam,
  fx_mon_warn__boss_thach_tuong__slam,
  fx_mon_warn__boss_tu_quang_duc_chu__chant,
  fx_mon_warn__boss_tu_quang_duc_chu__slam,
  fx_mon_warn__elite_lo_thach_tuong__leap,
  fx_mon_warn__elite_may_lang_vuong__leap,
  fx_mon_warn__elite_sa_tuong__leap,
  fx_mon_warn_cone__boss_dao_linh__sweep,
  fx_mon_warn_cone__boss_dinh_linh__sweep,
  fx_mon_warn_cone__boss_hu_anh_chu__sweep,
  fx_mon_warn_cone__boss_kieu_thu__sweep,
  fx_mon_warn_cone__boss_lo_linh__sweep,
  fx_mon_warn_cone__boss_phu_chu__sweep,
  fx_mon_warn_cone__boss_tu_quang_duc_chu__sweep,
  fx_mon_warn_line__boss_dao_linh__line,
  fx_mon_warn_line__boss_dinh_linh__line,
  fx_mon_warn_line__boss_hu_anh_chu__line,
  fx_mon_warn_line__boss_kieu_thu__line,
  fx_mon_warn_line__boss_lo_linh__line,
  fx_mon_warn_line__boss_phu_chu__line,
  fx_mon_warn_line__boss_thach_tuong__line,
  fx_mon_warn_line__boss_tu_quang_duc_chu__line,
  fx_mon_warn_line__boss_ve_kieu__line,
  fx_mon_warn_line__elite_anh_hac_vuong__charge,
  fx_mon_warn_line__elite_hu_anh_nhan__line,
  fx_mon_warn_line__elite_lo_thach_tuong__line,
  fx_mon_warn_line__elite_may_lang_vuong__charge,
  fx_mon_warn_line__elite_sa_tuong__line,
] as unknown as FxTimeline[];
export const MON_FX = new Map(MON_FX_TIMELINES.map((f) => [f.skill, f]));
/**
 * Dòng thời gian hiệu ứng của Thiên Nhân Ngũ Suy (TN-4): `data/fx/suy_*.json`, sinh bằng `tools/vfx/gen-fx-suy.py`. Khóa theo sự kiện trên sân
 * (suy_nhan, suy_toi_hit, suy_den_lit...); client phát tại điểm server báo (`game/fx/suyFx.ts`).
 */
export const SUY_FX_TIMELINES = [
  fx_suy_den_dark,
  fx_suy_den_gust,
  fx_suy_den_light,
  fx_suy_den_lit,
  fx_suy_den_out,
  fx_suy_den_relit,
  fx_suy_enter_linh,
  fx_suy_enter_tam,
  fx_suy_enter_the,
  fx_suy_enter_tho,
  fx_suy_enter_thuc,
  fx_suy_fail,
  fx_suy_nhan,
  fx_suy_nhan_end,
  fx_suy_nhan_open,
  fx_suy_ok,
  fx_suy_tam_bad,
  fx_suy_tam_good,
  fx_suy_tam_miss,
  fx_suy_tam_open,
  fx_suy_thuc_boom,
  fx_suy_thuc_brew,
  fx_suy_thuc_pulse,
  fx_suy_thuc_void,
  fx_suy_toi_hit,
  fx_suy_toi_miss,
  fx_suy_toi_warn,
] as unknown as FxTimeline[];
/**
 * Dòng thời gian hiệu ứng của Huyền Kiếp (TN-6): `data/fx/hk_*.json`, sinh bằng `tools/vfx/gen-fx-hk.py`; client phát tại điểm server báo qua `hkmark`.
 */
export const HK_FX_TIMELINES = [
  fx_hk_chau,
  fx_hk_chau_get,
  fx_hk_chau_gone,
  fx_hk_enter,
  fx_hk_huyet_kill,
  fx_hk_huyet_spawn,
  fx_hk_loi_boom,
  fx_hk_loi_hot,
  fx_hk_loi_rod,
  fx_hk_loi_zap,
  fx_hk_luan_grind,
  fx_hk_luan_warn,
  fx_hk_luan_wheel,
  fx_hk_ly_cut,
  fx_hk_ly_out,
  fx_hk_ly_seal,
  fx_hk_phong_blow,
  fx_hk_phong_hit,
  fx_hk_phong_pillar,
  fx_hk_phong_safe,
  fx_hk_phong_warn,
  fx_hk_tuc_bad,
  fx_hk_tuc_beat,
  fx_hk_tuc_good,
  fx_hk_tuyet_drift,
  fx_hk_van_bad,
  fx_hk_van_ok,
  fx_hk_van_spin,
  fx_hk_van_true,
] as unknown as FxTimeline[];

/**
 * Dòng thời gian hiệu ứng ba cơ chế kiếp chương 6 (TN-3): `data/fx/kc_*.json`, sinh bằng `tools/vfx/gen-fx-ch6.py`; client phát tại điểm server báo qua `kcmark`.
 */
export const KC_FX_TIMELINES = [
  fx_kc_am_end,
  fx_kc_am_pool,
  fx_kc_dt_hit,
  fx_kc_dt_now,
  fx_kc_dt_parry,
  fx_kc_dt_wind,
  fx_kc_gate_1,
  fx_kc_gate_2,
  fx_kc_gate_3,
  fx_kc_hd_bad,
  fx_kc_hd_path,
  fx_kc_hd_ok,
  fx_kc_mark_1,
  fx_kc_mark_2,
  fx_kc_mark_3,
] as unknown as FxTimeline[];
export const KC_FX = new Map(KC_FX_TIMELINES.map((f) => [f.skill, f]));
/** Timeline của từng cơ chế kiếp chương 6: ngân sách draw call kiểm theo nhóm này. */
export const KC_FX_STAGE: Record<string, string[]> = {
  hoi_dao: ['kc_gate_1', 'kc_gate_2', 'kc_gate_3', 'kc_mark_1', 'kc_mark_2', 'kc_mark_3', 'kc_hd_path', 'kc_hd_ok', 'kc_hd_bad'],
  am_lan: ['kc_am_pool', 'kc_am_end'],
  duong_dap: ['kc_dt_wind', 'kc_dt_now', 'kc_dt_parry', 'kc_dt_hit'],
};

