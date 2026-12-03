// Bước 1 của pipeline asset: sinh GLB thô vào assets/build/raw/<asset_id>.glb bằng Blender (không mở giao diện).
// Bước tối ưu nằm ở tools/asset-pipeline (optimize.ts).
// Lệnh tổng: pnpm assets:build (gọi file này rồi optimize). Chạy riêng: node tools/blender/run.mjs [--only <id>] [--force]
//
// Hai loại job:
//   - script thủ tục (danh sách `procedural` bên dưới): script bpy dựng asset từ đầu, hoặc xử lý riêng một file trong
//     DTL_ASSET_SOURCE (trường `source`, truyền cho script qua `--src`; thiếu file thì bỏ qua job, có cảnh báo).
//   - nhập Tripo: mọi assets/source/<loại>/<id>/meta.json có khối "import" (kind "tripo") → tools/blender/import_tripo.py
//     đọc GLB gốc ở DTL_ASSET_SOURCE (../dtl-asset-source). Máy không có thư mục nguồn thì bỏ qua job, có cảnh báo,
//     và giữ GLB build đã commit.
// Bỏ qua job khi GLB thô mới hơn mọi file nó phụ thuộc (script, meta.json, budgets.json, GLB nguồn): cache theo mtime.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findAssetSource, findBlender, runBlender } from './find-blender.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const rawDir = path.join(root, 'assets/build/raw');
const sourceDir = path.join(root, 'assets/source');
const budgetsFile = path.join(root, 'assets/budgets.json');
const importScript = path.join(root, 'tools/blender/import_tripo.py');
/** Helper ghép clip dùng chung của các script import.post (nạp bằng runpy). */
const clipsHelper = path.join(root, 'tools/blender/tripo_clips.py');
/** Phần phụ nhân vật người (kiếm rút/tra, vá lưng, lò xo vạt áo), anim_biped_extra.py nạp bằng runpy. */
const partsHelper = path.join(root, 'tools/blender/biped_parts.py');

/** Job PROP-1: id đầu nhóm là file đích; phụ thuộc thêm danh mục, thư viện và mọi script nhóm (job chạy lại khi một trong số đó đổi). */
function propTcJobs() {
  const dir = path.join(root, 'tools/blender');
  const groups = JSON.parse(fs.readFileSync(path.join(dir, 'prop_tc_items.json'), 'utf8')).groups;
  return Object.entries(groups).map(([g, items]) => ({
    id: `prop_tc_${items[0].name}`,
    script: 'tools/blender/prop_tc.py',
    extra: ['--group', g],
    extraDeps: ['prop_tc_items.json', 'prop_tc_lib.py', `prop_tc_${g}.py`, 'thien_cong_kit.py'].map((f) => path.join(dir, f)),
  }));
}

/**
 * id: asset id (tên file trong assets/build/raw/).
 * source: đường dẫn tương đối trong DTL_ASSET_SOURCE, truyền cho script qua `--src`.
 */
const procedural = [
  // PROP-1 "Thiên Công Khai Vật": mỗi nhóm một lần chạy Blender, ghi mọi món × 2 biến thể cạnh GLB đích (id đầu nhóm). Danh mục: prop_tc_items.json.
  ...propTcJobs(),
  // Lưới Tripo v02 (task 70d2072c), tô màu theo vùng bằng script vì texture Tripo mất màu (M0-3).
  { id: 'prop_phi_kiem', script: 'tools/blender/recolor_phi_kiem.py', source: '3d/vu-khi/prop_phi_kiem/tripo/raw_v02.glb' },
  // Thư viện clip Quaternius UAL1+UAL2 (CC0): `source` = UAL1, `source2` = UAL2 (truyền `--src2`), xem anim_human_ual.py.
  {
    id: 'anim_human_ual',
    script: 'tools/blender/anim_human_ual.py',
    source: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    source2: 'anim/ual/ual2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb',
  },
  // Nhân vật v3 (N-0): lưới nguyên khối → xương UE5 Mannequin (chr_v3.py). `extra` = đối số thêm, `template` = UAL1 để lấy bộ xương mẫu.
  // Lạc Kiếm Môn Phục v3b2: cùng model Tripo v3b, vạt 12 chuỗi lò xo (v3b giữ nguyên để so); phần còn lại ở client (`mannequin.ts`, cờ theo tiền tố `chr_v3b2`).
  ...['nam', 'nu'].map((g) => ({
    id: `chr_v3b2_lac_kiem_${g}`,
    script: 'tools/blender/chr_v3.py',
    source: `3d/nhan-vat/set_lac_kiem/tripo/raw_v3b_${g}.glb`,
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      `chr_v3b2_lac_kiem_${g}`,
      '--auto',
      '--height',
      g === 'nam' ? '1.84' : '1.70',
      '--springs',
      'repo:tools/blender/skins/v3_lac_kiem_springs2.json',
    ],
  })),
  // Lạc Kiếm Môn Phục v3b3: v3b2 + chuỗi lò xo `tassel` (dải đai dài + ngọc bội bên hông), Thân Pháp T6; asset MỚI, v3b2 giữ nguyên. Chọn bằng `?v3model=c`.
  ...['nam', 'nu'].map((g) => ({
    id: `chr_v3b3_lac_kiem_${g}`,
    script: 'tools/blender/chr_v3.py',
    source: `3d/nhan-vat/set_lac_kiem/tripo/raw_v3b_${g}.glb`,
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      `chr_v3b3_lac_kiem_${g}`,
      '--auto',
      '--height',
      g === 'nam' ? '1.84' : '1.70',
      '--springs',
      'repo:tools/blender/skins/v3_lac_kiem_springs3.json',
    ],
  })),
  {
    id: 'chr_v3_varkessa_nu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_varkessa/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_varkessa_nu'],
  },
  {
    id: 'chr_v3_duskrella_nu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_duskrella/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_duskrella_nu', '--height', '1.8'],
  },
  {
    id: 'chr_v3_crimson_nam',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_crimson/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_crimson_nam', '--height', '1.9'],
  },
  {
    id: 'chr_v3_noxavyra_nu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_noxavyra/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_noxavyra_nu', '--height', '1.8'],
  },
  {
    id: 'chr_v3_kings_demon_nu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_kings_demon/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_kings_demon_nu', '--height', '1.8'],
  },
  {
    id: 'chr_v3_korvaden_nam',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_korvaden/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_korvaden_nam', '--height', '2.0'],
  },
  {
    id: 'chr_v3_shadow_wolf_nam',
    script: 'tools/blender/chr_v3.py',
    source: '3d/skin/skin_shadow_wolf/prep/rig_v01.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'chr_v3_shadow_wolf_nam', '--height', '1.9'],
  },
  // Quái hai chân Dị Vực (DV-2 đợt 2): bản điêu khắc CC BY → `skin_prep.py --stage bake` (cấu hình tools/blender/skins/dv2_*.json) → lưới thấp
  // không xương `3d/quai/<id>/prep/bake.glb` (thư mục nguồn ngoài repo hoặc thư mục làm việc: `DTL_ASSET_SOURCE=<thư mục>`) → chr_v3.py đặt lên xương Mannequin.
  // Hai con không chữ A khai mốc `--landmarks` và vùng cứng `--bind` (vũ khí/khiên/áo choàng đi theo một xương).
  {
    id: 'mon_tan_chung',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_tan_chung/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: ['--id', 'mon_tan_chung', '--auto', '--height', '2.2', '--tris', '9000'],
  },
  // Mẫu pipeline quái (ENEMY_PIPELINE_PLAN.md mục 7): Tripo multiview → `tripo_prep_mon.py` (tools/blender/skins/sa_no.json) → prep/bake.glb
  // → chr_v3.py lên xương Mannequin; gông + xích cứng theo spine_03 (--bind). Lớp ngân sách monster_horde (assets/budgets.json).
  {
    id: 'mon_sa_no',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_sa_no/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'mon_sa_no',
      '--height',
      '1.7',
      '--tris',
      '5000',
      '--tex',
      '1024',
      '--landmarks',
      'repo:tools/blender/skins/sa_no_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/sa_no_bind.json',
    ],
  },
  // Ải Chủ Thạch Tượng (ENEMY_PIPELINE_PLAN.md mục 4 nhóm D): cùng chuỗi Sa Nô, cấu hình tools/blender/skins/thach_tuong*.json; khối đá nện
  // tay phải cứng theo hand_r. Lớp boss_mq.
  {
    id: 'boss_thach_tuong',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_thach_tuong/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_thach_tuong',
      '--height',
      '1.8',
      '--tris',
      '30000',
      '--landmarks',
      'repo:tools/blender/skins/thach_tuong_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/thach_tuong_bind.json',
    ],
  },
  // Hư Ảnh Vệ (quái thường Hóa Thần, ENEMY_PIPELINE_PLAN.md): cùng chuỗi Sa Nô, cấu hình tools/blender/skins/hu_anh_ve*.json (lật bàn chân
  // ngược của Tripo ở bước prep); khiên tròn cứng theo lowerarm_l, giáp vai theo upperarm. Lớp monster_horde.
  {
    id: 'mon_hu_anh_ve',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_hu_anh_ve/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'mon_hu_anh_ve',
      '--height',
      '1.8',
      '--tris',
      '5000',
      '--tex',
      '1024',
      '--landmarks',
      'repo:tools/blender/skins/hu_anh_ve_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/hu_anh_ve_bind.json',
    ],
  },
  // Bóng Rễ (quái thường Hóa Thần): nhện rễ 6 chân, không hợp Mannequin hay Auto Rig thú bốn chân → xương tối giản + clip thủ tục
  // (tools/blender/crawler_rig.py, cấu hình tools/blender/skins/bong_re_crawler.json). Lớp monster_horde.
  {
    id: 'mon_bong_re',
    script: 'tools/blender/crawler_rig.py',
    source: '3d/quai/mon_bong_re/prep/bake.glb',
    extra: ['--cfg', 'repo:tools/blender/skins/bong_re_crawler.json'],
  },
  // Hư Ảnh Nhân (tinh anh Hóa Thần): Tripo multiview → tripo_prep_mon.py (skins/hu_anh_nhan.json: xoay +90°, vá mặt nạ giả sau gáy) →
  // Mannequin. Khung hai gương sau vai cứng theo spine_03. Lớp elite_mq.
  {
    id: 'elite_hu_anh_nhan',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/elite_hu_anh_nhan/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'elite_hu_anh_nhan',
      '--height',
      '2.0',
      '--tris',
      '15000',
      '--tex',
      '2048',
      '--landmarks',
      'repo:tools/blender/skins/hu_anh_nhan_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/hu_anh_nhan_bind.json',
    ],
  },
  // Đỉnh Linh (boss Hóa Thần): thân người nhô khỏi miệng đỉnh. Tripo multiview → tripo_prep_mon.py (skins/dinh_linh.json: xoay +90°) →
  // Mannequin; cả cái đỉnh (thân bầu, quai, ba chân) cứng theo pelvis, giáp vai theo upperarm. Lớp boss_mq.
  {
    id: 'boss_dinh_linh',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_dinh_linh/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_dinh_linh',
      '--height',
      '1.8',
      '--tris',
      '30000',
      '--tex',
      '2048',
      '--landmarks',
      'repo:tools/blender/skins/dinh_linh_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/dinh_linh_bind.json',
    ],
  },
  // Hư Ảnh Chủ (boss Hóa Thần): hồn áo choàng nón, gương bầu dục trước ngực. Tripo multiview → tripo_prep_mon.py
  // (skins/hu_anh_chu.json: xoay -90°) → Mannequin; áo nón dưới eo cứng theo pelvis (lơ lửng trượt, không bước). Lớp boss_mq.
  {
    id: 'boss_hu_anh_chu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_hu_anh_chu/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_hu_anh_chu',
      '--height',
      '1.8',
      '--tris',
      '30000',
      '--tex',
      '2048',
      '--landmarks',
      'repo:tools/blender/skins/hu_anh_chu_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/hu_anh_chu_bind.json',
    ],
  },
  // Đạo Linh (boss Hóa Thần): người ngồi thiền trong vòng hồn nghi. Dáng xếp bằng không hợp Mannequin → tools/blender/shrine_rig.py:
  // vòng + sàn + trụ là khối cứng (xương prop), chỉ người có xương thân + đầu; clip thủ tục (cấu hình skins/dao_linh_shrine.json).
  {
    id: 'boss_dao_linh',
    script: 'tools/blender/shrine_rig.py',
    source: '3d/boss/boss_dao_linh/prep/bake.glb',
    extra: ['--cfg', 'repo:tools/blender/skins/dao_linh_shrine.json'],
  },
  // Phủ Chủ (boss Anh Biến): người ngồi trên ngai liền cổng phủ. Cùng tools/blender/shrine_rig.py như Đạo Linh: ngai + cổng + bệ + tay
  // + vạt áo dưới mặt ngồi là khối cứng (xương prop), chỉ thân trên + đầu có xương (cấu hình skins/phu_chu_shrine.json).
  {
    id: 'boss_phu_chu',
    script: 'tools/blender/shrine_rig.py',
    source: '3d/boss/boss_phu_chu/prep/bake.glb',
    extra: ['--cfg', 'repo:tools/blender/skins/phu_chu_shrine.json'],
  },
  // Đồng Giáp Khôi (quái thường Anh Biến): cùng chuỗi Sa Nô, cấu hình tools/blender/skins/dong_giap_khoi*.json (lật bàn chân ngược của
  // Tripo ở bước prep); thân thùng đồng cứng theo spine_02, bi vai theo upperarm. Lớp monster_horde.
  {
    id: 'mon_dong_giap_khoi',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_dong_giap_khoi/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'mon_dong_giap_khoi',
      '--height',
      '1.8',
      '--tris',
      '5000',
      '--tex',
      '1024',
      '--landmarks',
      'repo:tools/blender/skins/dong_giap_khoi_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/dong_giap_khoi_bind.json',
    ],
  },
  // Sa Tướng (tinh anh Anh Biến): Tripo multiview → tripo_prep_mon.py (skins/sa_tuong.json: xoay -90°, vá mặt nạ giả sau gáy, lật bàn
  // chân ngược) → Mannequin. Phiến đao đá liền tay phải cứng theo lowerarm_r, giáp vai đòn gánh theo upperarm_r. Lớp elite_mq.
  {
    id: 'elite_sa_tuong',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/elite_sa_tuong/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'elite_sa_tuong',
      '--height',
      '2.0',
      '--tris',
      '15000',
      '--tex',
      '2048',
      '--landmarks',
      'repo:tools/blender/skins/sa_tuong_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/sa_tuong_bind.json',
    ],
  },
  // Thiên Lộ Sứ (quái thường Anh Biến): Tripo multiview → tripo_prep_mon.py (skins/thien_lo_su.json: xoay -90°, vá mặt giả sau gáy, lật
  // bàn chân ngược) → Mannequin. Nón rộng cứng theo Head, gậy đèn liền tay phải cứng theo hand_r. Lớp monster_horde.
  {
    id: 'mon_thien_lo_su',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_thien_lo_su/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'mon_thien_lo_su',
      '--height',
      '1.8',
      '--tris',
      '5000',
      '--tex',
      '1024',
      '--landmarks',
      'repo:tools/blender/skins/thien_lo_su_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/thien_lo_su_bind.json',
    ],
  },
  // Bia Linh (quái thường Anh Biến): bia đá biết đi, Tripo multiview → tripo_prep_mon.py (skins/bia_linh.json: xoay -90°) → Mannequin.
  // Phiến bia cứng theo spine_02, chỉ tay chân ngắn có xương. Lớp monster_horde.
  {
    id: 'mon_bia_linh',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_bia_linh/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'mon_bia_linh',
      '--height',
      '2.0',
      '--tris',
      '5000',
      '--tex',
      '1024',
      '--landmarks',
      'repo:tools/blender/skins/bia_linh_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/bia_linh_bind.json',
    ],
  },
  // Ải Chủ Kiều Thủ (Anh Biến): tượng đá vác lan can cầu, Tripo multiview → tripo_prep_mon.py (skins/kieu_thu.json: xoay -90°) → Mannequin.
  // Hai lan can trên vai cứng theo spine_03, chuôi kiếm gãy theo hand_r. Lớp boss_mq.
  {
    id: 'boss_kieu_thu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_kieu_thu/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_kieu_thu',
      '--height',
      '1.8',
      '--tris',
      '30000',
      '--landmarks',
      'repo:tools/blender/skins/kieu_thu_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/kieu_thu_bind.json',
    ],
  },
  // Ải Chủ Vệ Kiều (Anh Biến): tượng hộ kiều hai mặt cầm kích, Tripo multiview → tripo_prep_mon.py (skins/ve_kieu.json: xoay -90°) →
  // Mannequin. Cả cây kích (cán + lưỡi trăng khuyết) cứng theo hand_r. Lớp boss_mq.
  {
    id: 'boss_ve_kieu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_ve_kieu/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_ve_kieu',
      '--height',
      '1.8',
      '--tris',
      '30000',
      '--landmarks',
      'repo:tools/blender/skins/ve_kieu_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/ve_kieu_bind.json',
    ],
  },
  // Ải Chủ Lộ Linh (Anh Biến): người đá đường lộ đội phiến mặt + hai đèn đá, Tripo multiview → tripo_prep_mon.py (skins/lo_linh.json:
  // xoay -90°) → Mannequin. Khối thân + phiến mặt + đèn cứng theo spine_02, chỉ tay chân có xương. Lớp boss_mq.
  {
    id: 'boss_lo_linh',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_lo_linh/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_lo_linh',
      '--height',
      '1.8',
      '--tris',
      '30000',
      '--landmarks',
      'repo:tools/blender/skins/lo_linh_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/lo_linh_bind.json',
    ],
  },
  // Kim Văn Thú (quái thường Anh Biến): báo đá vân vàng bốn chân. Chân thẳng đứng dưới thân không hợp crawler_rig → xương thú bốn chân
  // tối giản + clip thủ tục nước kiệu (tools/blender/beast_rig.py, cấu hình skins/kim_van_thu_beast.json). Lớp monster_horde.
  {
    id: 'mon_kim_van_thu',
    script: 'tools/blender/beast_rig.py',
    source: '3d/quai/mon_kim_van_thu/prep/bake.glb',
    extra: ['--cfg', 'repo:tools/blender/skins/kim_van_thu_beast.json'],
  },
  {
    id: 'mon_giac_kiem_trong_binh',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/mon_giac_kiem_trong_binh/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'mon_giac_kiem_trong_binh',
      '--height',
      '2.5',
      '--tris',
      '9000',
      '--landmarks',
      'repo:tools/blender/skins/dv2_maltherion_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/dv2_maltherion_bind.json',
    ],
  },
  {
    id: 'elite_hoi_giac_cu_thu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/quai/elite_hoi_giac_cu_thu/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'elite_hoi_giac_cu_thu',
      '--height',
      '3.0',
      '--tris',
      '14000',
      '--landmarks',
      'repo:tools/blender/skins/dv2_gorthazul_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/dv2_gorthazul_bind.json',
    ],
  },
  // DV-2 đợt 3 (boss hình người): cùng đường ống, bản nướng thấp từ `skin_prep.py --stage bake` (tools/blender/skins/dv2_protector.json, dv2_ravenyth.json).
  {
    id: 'boss_tan_hoa_kiem_co',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_tan_hoa_kiem_co/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_tan_hoa_kiem_co',
      '--height',
      '2.4',
      '--tris',
      '30000',
      '--landmarks',
      'repo:tools/blender/skins/dv2_protector_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/dv2_protector_bind.json',
    ],
  },
  {
    id: 'boss_kim_da_ma_hau',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_kim_da_ma_hau/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_kim_da_ma_hau',
      '--height',
      '2.6',
      '--tris',
      '30000',
      '--landmarks',
      'repo:tools/blender/skins/dv2_ravenyth_landmarks.json',
      '--bind',
      'repo:tools/blender/skins/dv2_ravenyth_bind.json',
    ],
  },
  // DV-2 đợt 4 (boss có cánh): Aetherion Nemesis (tools/blender/skins/dv2_aetherion.json); cánh là ba chuỗi xương mỗi bên (`--wings`, chr_v3.py).
  {
    id: 'boss_thu_khich_duc_chu',
    script: 'tools/blender/chr_v3.py',
    source: '3d/boss/boss_thu_khich_duc_chu/prep/bake.glb',
    template: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    extra: [
      '--id',
      'boss_thu_khich_duc_chu',
      '--height',
      '3.6',
      '--tris',
      '36000',
      '--landmarks',
      'repo:tools/blender/skins/dv2_aetherion_landmarks.json',
      '--wings',
      'repo:tools/blender/skins/dv2_aetherion_wings.json',
    ],
  },
  // Clip UAL giữ tên xương Mannequin, phát thẳng lên chr_v3_* (không chuyển clip).
  {
    id: 'anim_ual_native',
    script: 'tools/blender/anim_ual_native.py',
    source: 'anim/ual/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb',
    source2: 'anim/ual/ual2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb',
  },
];

/** @typedef {{ id: string, script: string, args: string[], deps: string[] }} Job */

const argv = process.argv.slice(2);
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
const force = argv.includes('--force');
const out = (id) => path.join(rawDir, `${id}.glb`);
/** @type {string | null | undefined} */
let assetSource;
const sourceRoot = () => (assetSource === undefined ? (assetSource = findAssetSource(root)) : assetSource);

/** @returns {Job[]} */
function proceduralJobs() {
  const jobs = [];
  for (const j of procedural.filter((p) => !only || p.id === only)) {
    const deps = [path.join(root, j.script), ...(j.extraDeps ?? [])];
    const args = [out(j.id)];
    if (j.source) {
      const src = sourceRoot() ? path.join(sourceRoot(), j.source) : null;
      if (!src || !fs.existsSync(src)) {
        console.warn(
          `[blender] CẢNH BÁO: bỏ qua ${j.id}, không có file nguồn ${src ?? j.source} (đặt DTL_ASSET_SOURCE nếu thư mục nguồn ở chỗ khác); giữ GLB build đã commit.`,
        );
        continue;
      }
      deps.push(src);
      args.push('--src', src);
      if (j.template) {
        const tp = path.join(sourceRoot(), j.template);
        if (!fs.existsSync(tp)) {
          console.warn(`[blender] CẢNH BÁO: bỏ qua ${j.id}, thiếu ${tp}`);
          continue;
        }
        deps.push(tp);
        args.push('--template', tp);
      }
      if (j.extra) args.push(...j.extra.map((x) => (x.startsWith('repo:') ? path.join(root, x.slice(5)) : x)));
      if (j.source2) {
        const src2 = path.join(sourceRoot(), j.source2);
        if (!fs.existsSync(src2)) {
          console.warn(`[blender] CẢNH BÁO: bỏ qua ${j.id}, thiếu ${src2}`);
          continue;
        }
        deps.push(src2);
        args.push('--src2', src2);
      }
    }
    if (!j.source && j.extra) args.push(...j.extra);
    jobs.push({ ...j, args, deps });
  }
  return jobs;
}

/** @returns {Job[]} */
function tripoJobs() {
  if (!fs.existsSync(sourceDir)) return [];
  const metas = [];
  for (const type of fs.readdirSync(sourceDir).sort()) {
    const dir = path.join(sourceDir, type);
    if (type.startsWith('_') || !fs.statSync(dir).isDirectory()) continue;
    for (const id of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, id, 'meta.json');
      if (fs.existsSync(file)) metas.push({ file, data: JSON.parse(fs.readFileSync(file, 'utf8')) });
    }
  }
  const wanted = metas.filter((m) => ['tripo', 'external'].includes(m.data.import?.kind) && (!only || m.data.id === only));
  if (wanted.length === 0) return [];
  const src = sourceRoot();
  if (!src) {
    console.warn(
      `[blender] CẢNH BÁO: không tìm thấy thư mục nguồn asset (DTL_ASSET_SOURCE hoặc ../dtl-asset-source), bỏ qua ${wanted.length} job nhập Tripo; giữ GLB build đã commit.`,
    );
    return [];
  }
  const jobs = [];
  for (const m of wanted) {
    const glb = path.join(src, m.data.import.source);
    if (!fs.existsSync(glb)) {
      console.warn(`[blender] CẢNH BÁO: ${m.data.id}: thiếu GLB nguồn ${glb}, bỏ qua.`);
      continue;
    }
    const clips = (m.data.import.clips ?? []).map((c) => path.join(src, c.source));
    const missingClip = clips.find((c) => !fs.existsSync(c));
    if (missingClip) {
      console.warn(`[blender] CẢNH BÁO: ${m.data.id}: thiếu GLB clip ${missingClip}, bỏ qua.`);
      continue;
    }
    const post = m.data.import.post ? path.join(root, m.data.import.post) : null;
    if (post && !fs.existsSync(post)) {
      console.error(`[blender] LỖI ${m.data.id}: import.post trỏ tới ${m.data.import.post} nhưng file không tồn tại`);
      process.exit(1);
    }
    jobs.push({
      id: m.data.id,
      script: path.relative(root, importScript),
      args: [glb, out(m.data.id), '--meta', m.file, '--budgets', budgetsFile],
      deps: [importScript, m.file, budgetsFile, glb, ...clips, ...(post ? [post, clipsHelper, partsHelper] : [])],
    });
  }
  return jobs;
}

/** @type {Job[]} */
const jobs = [...proceduralJobs(), ...tripoJobs()];

const pending = jobs.filter((j) => {
  const o = out(j.id);
  if (force || !fs.existsSync(o)) return true;
  const built = fs.statSync(o).mtimeMs;
  return j.deps.some((d) => fs.statSync(d).mtimeMs > built);
});

if (pending.length === 0) {
  console.log(`[blender] ${jobs.length} job, không có gì đổi (cache theo mtime).`);
  process.exit(0);
}

const blender = findBlender();
if (!blender) {
  console.warn(
    '[blender] CẢNH BÁO: không tìm thấy Blender, bỏ qua bước sinh GLB thô. Cài Blender 4.x trở lên, thêm vào PATH hoặc đặt BLENDER=đường_dẫn.',
  );
  process.exit(0);
}

fs.mkdirSync(rawDir, { recursive: true });
for (const job of pending) {
  console.log(`[blender] ${job.script} → ${path.relative(root, out(job.id))}`);
  const status = runBlender(blender, path.join(root, job.script), job.args);
  if (status !== 0) {
    console.error(`[blender] lỗi khi chạy ${job.script} (${job.id})`);
    process.exit(status);
  }
}
console.log('[blender] xong.');
