// Nguồn code của từng nhóm sổ núm (DV2-1c): file + tên hằng `export const TÊN = tunables('<nhóm>', …)`, để "Chép bản vá" xuất được dòng
// `đường/dẫn/file.ts: TÊN.khóa = giá trị` dán thẳng vào code. Không đổi chữ ký `tunables()` (hợp đồng DV2-1a).
// THÊM NHÓM MỚI = thêm một dòng ở đây; tuneSources.test.ts quét mọi lời gọi `tunables('…')` trong apps/client/src và hỏng nếu thiếu/sai.

export interface TuneSource {
  /** Đường dẫn tương đối gốc repo. */
  file: string;
  /** Tên hằng được `export const` từ `tunables()`. */
  name: string;
}

export const TUNE_SOURCES: Readonly<Record<string, TuneSource>> = {
  'anim.footPin': { file: 'apps/client/src/game/character/ikpose.ts', name: 'FOOT_PIN' },
  'anim.body': { file: 'apps/client/src/game/character/ktBody.ts', name: 'ANIM_BODY' },
  'anim.chest': { file: 'apps/client/src/game/character/ktBody.ts', name: 'ANIM_CHEST' },
  'anim.spring': { file: 'apps/client/src/game/character/overlap.ts', name: 'OVERLAP_TUNE' },
  // DV2-2b: cổng lớp xử lý sau mixer + lô núm còn lại của ikpose/ktBody/overlap
  'anim.layers': { file: 'apps/client/src/game/character/animLayers.ts', name: 'ANIM_LAYERS' },
  'anim.backRun': { file: 'apps/client/src/game/character/ikpose.ts', name: 'BACK_RUN' },
  'anim.dirLoco': { file: 'apps/client/src/game/character/ikpose.ts', name: 'DIR_LOCO' },
  'anim.lunge': { file: 'apps/client/src/game/character/ktBody.ts', name: 'ANIM_LUNGE' },
  'anim.springKt': { file: 'apps/client/src/game/character/overlap.ts', name: 'KT_SPRING' },
  'anim.springLt': { file: 'apps/client/src/game/character/overlap.ts', name: 'LT_SPRING' },
  // DV2-4b: cảm giác trúng đòn (hiển thị client)
  'mon.hitReact': { file: 'apps/client/src/game/combat/hitreact.ts', name: 'HIT_REACT' },
  'mon.minion': { file: 'apps/client/src/game/action/minionPool.ts', name: 'MINION_FX' },
  'vfx.kiem': { file: 'apps/client/src/render/vfx/kiemFx.ts', name: 'KIEM_TUNE' },
  // khung boss: camera lùi xa cho Ải Chủ / tinh anh cao (chơi tay, Biển Quái, Phát lại)
  'cam.bossFrame': { file: 'apps/client/src/game/camera/bossFrame.ts', name: 'BOSS_FRAME' },
  // DV2-6b phòng camera: khoảng cách / góc / FOV gốc của camera Chơi tay, Biển Quái, Phát lại
  'cam.action': { file: 'apps/client/src/game/action/followCam.ts', name: 'CAM_ACTION' },
  'cam.horde': { file: 'apps/client/src/game/action/followCam.ts', name: 'CAM_HORDE' },
  'cam.replay': { file: 'apps/client/src/game/idle/director.ts', name: 'CAM_REPLAY' },
};
