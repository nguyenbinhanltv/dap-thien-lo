import type * as THREE from 'three/webgpu';
import { type IkRig, maskClip } from './ikpose';

/**
 * Động tác `perform` (đòn có mốc thời gian chiêu: sự kiện windup/hit/recovery, lao người, thân trên khi chạy): một clip Tripo `atk_*` phát nhịp 1
 * (`heroModels.ts#basicMoveClip`) cùng hai nửa thân lọc sẵn. Thay thư viện pose IK cũ (`poseLib.ts`, gỡ 07/12): không còn nướng clip từ dữ liệu.
 */
export interface MoveDef {
  /** Id động tác (`skillClips.ts#BASIC_MOVES`, vd. `phi_kiem_2`). */
  id: string;
  /** Độ dài (giây, nhịp game). */
  duration: number;
  /** Khung ra đòn [từ, tới] (giây). */
  hit?: [number, number];
}

export interface MoveClips {
  def: MoveDef;
  full: THREE.AnimationClip;
  /** Cột sống trở lên: luôn theo động tác khi ra đòn, kể cả lúc đang chạy. */
  upper: THREE.AnimationClip;
  /** Hông và chân: chỉ theo động tác khi đứng yên, đang chạy thì để clip chạy giữ bước chân. */
  lower: THREE.AnimationClip;
}

export type MoveLibrary = ReadonlyMap<string, MoveClips>;

/** Gói một clip đã căn nhịp thành động tác `perform` (lọc hai nửa thân theo rig người). */
export function moveOfClip(def: MoveDef, full: THREE.AnimationClip, rig: IkRig): MoveClips {
  return { def, full, upper: maskClip(full, rig, 'upper'), lower: maskClip(full, rig, 'lower') };
}
