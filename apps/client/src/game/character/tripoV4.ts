// Nhân vật v4 (Tripo, `?chr=v4`): hai model Tripo 78 xương do người dùng sinh (nam `chr_v4_nam`, nữ `chr_v4_nu`) + thư viện clip chung `anim_tripo_v4`.
// Dựng bằng cùng bộ máy với người chơi dạng `SkinnedPlayer` (clip nền theo `ClipMap`, động tác chiêu IK qua `withPoses`, kiếm lưng/tay, vệt kiếm), chỉ khác:
//  - clip nền (đứng, thủ thế, đi, chạy, nhảy, bay, thiền, trúng đòn, chết, lướt) lấy từ clip Tripo;
//  - ba đòn thường của kiếm tu (`phi_kiem`, `_2`, `_3`) dùng clip Tripo `attack`/`attack_2`/`attack_3` đã cắt + đổi nhịp cho khung trúng rơi đúng `hitAt` của dữ liệu chiêu;
//  - chiêu khác (kể cả giọng công pháp khác) vẫn là pose IK của K-5 (xương Tripo đã có trong bảng tên của `IkRig`);
//  - một trang phục duy nhất mỗi giới (từ 01/12): không có bộ khác, tủ đồ hay nhuộm.
// Quy trình đưa clip mới vào: docs/handbook/chr-v4.md.
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { PoseDef } from '@dtl/shared';
import { POSE } from '@dtl/content';
import { type AssetCache, type AssetHandle, assets } from '../core/assets';
import { adoptGltfMaterials, rimLight } from '../../render/materials/world';
import { tmHurtInk } from '../../render/style/thuymac/hurt';
import { markVfxMask } from '../../render/post';
import { FLAGS } from '../../base/flags';
import { logger } from '../../base/log';
import { bakePose, IkRig, maskClip, poseClipName } from './ikpose';
import { fitPoseToHit, libraryClips, type PoseClips, type PoseLibrary, withPoses } from './poseLib';
import { KT_OVERLAP, LT_OVERLAP, type OverlapDef, OverlapSecondary } from './overlap';
import { BODY_CLIPS, type BodyOffset, ANIM_BODY, ANIM_CHEST, chestAim, KT_LUNGE, lungeBody, runBody, runLean, RUN_LEAN_BONES } from './ktBody';
import { ANIM_LAYERS, type LayerRead, putLayer } from './animLayers';
import { FLIGHTS, type FlightPlan, swordMatrix, swordPose, type SwordPose } from './swordFlight';
import { type PlayerLook, SkinnedPlayer } from './playerSkins';
import type { SkinnedOpts } from './skinned';
import type { AnimState, ClipOpts, PerformOpts } from './view';
import { Humanoid } from '../core/models';
import { type SwordSocketDef } from './sword';
import { type BladeInfo, type BladeMount, type SwordTemplate, proceduralSwordTemplate } from './swordModel';
import { SWORD_BASE_LEN, swordStyleOf } from './swordProc';
import { createLongUyen } from '../../render/weapons/longUyen/sword';
import { bindLongUyenStyle } from './longUyenStyle';
import type { CharState, ClipMap } from './states';
import type { CharacterView } from './view';
import CLIP_INFO from './tripoV4Clips.json';

const log = logger('models');

/**
 * Khóa người chơi v4: `lp` = Kiếm tu nam low-poly (MẶC ĐỊNH), `m` = bản thường (`?chr=hi`), `flp` = Kiếm tu nữ low-poly (MẶC ĐỊNH cho nữ), `f` = nữ bản thường (`?chr=hi`), `ltlp` = Lâm Thồn low-poly (MẶC ĐỊNH),
 * `lt` = Lâm Thồn bản thường (`?chr=hi`; hướng Tuyệt Thức Kiếm Tu). Mỗi khóa một model + thư viện clip riêng (rig Tripo mỗi lần khác khung quay), không có bộ trang phục.
 */
export type V4Key = 'm' | 'f' | 'lt' | 'lp' | 'ltlp' | 'flp';
export const V4_MODELS = { m: 'chr_v4_nam', f: 'chr_v4_nu', lt: 'chr_lam_thon', lp: 'chr_v4_nam_lp', ltlp: 'chr_lam_thon_lp', flp: 'chr_v4_nu_lp' } as const;
/** Thư viện clip riêng từng giới (khung quay xương nam/nữ khác nhau nên không dùng chéo). */
export const V4_LIBS = { m: 'anim_tripo_v4_nam', f: 'anim_tripo_v4_nu', lt: 'anim_tripo_lt', lp: 'anim_tripo_v4_nam_lp', ltlp: 'anim_tripo_lt_lp', flp: 'anim_tripo_v4_nu_lp' } as const;
/**
 * Khóa v4 của model THỰC SỰ được nạp cho giới `g` (`'m'` | `'f'` | `'lt'`): low-poly mặc định, `?chr=hi` bản thường.
 * Mọi chỗ đọc số đo clip (`clipsOf`, `idleClipTiming`) phải đi qua hàm này để hitAt khớp rig đang hiển thị.
 */
export function v4KeyOf(g: string): V4Key {
  return g === 'f' ? (FLAGS.chrHi ? 'f' : 'flp') : g === 'lt' ? (FLAGS.chrHi ? 'lt' : 'ltlp') : FLAGS.chrHi ? 'm' : 'lp';
}
/** Chiều cao hiển thị (m) theo giới: model gốc cao ~0,98 nên `SkinnedCharacter` phóng theo tỉ lệ này. */
export const V4_HEIGHT = { m: 1.78, f: 1.68, lt: 1.78, lp: 1.78, ltlp: 1.78, flp: 1.68 } as const;
/** Chiều dài lưỡi kiếm hiển thị (m, thế giới). */
export const V4_BLADE_LEN = 0.95;
/** Nhân albedo vật liệu thân (Tripo sáng hơn áo v3). */
export const V4_ALBEDO = 0.72;
/** Tốc độ đổi nhịp clip đòn thường: phát nhanh chừng này lần để khung trúng về đúng `hitAt` và đòn không dài quá khóa. */
export const V4_ATK_RATE = 1.7;
/** Phần thu về (giây ở nhịp game) giữ lại sau khung trúng của đòn thường. */
const ATK_RECOVER = 0.45;

interface ClipMeta {
  duration: number;
  loop: boolean;
  fps: number;
  refSpeed: number;
  steps?: number;
  hitAt?: number;
}
const CLIPS_BY = { m: CLIP_INFO.clips.nam, f: CLIP_INFO.clips.nu, lt: CLIP_INFO.clips.lt, lp: CLIP_INFO.clips.lp, ltlp: CLIP_INFO.clips.ltlp, flp: CLIP_INFO.clips.nulp } as unknown as Record<V4Key, Record<string, ClipMeta>>;
/** Số đo clip theo giới (hitAt, refSpeed, số bước chân). */
export const clipsOf = (g: V4Key): Record<string, ClipMeta> => CLIPS_BY[g];
export const CLIPS = CLIPS_BY.m;

/** Đòn thường (kiếm tu; Thể tu cho sân khấu idle): id pose (giọng gốc) → clip Tripo. */
export const V4_BASIC_POSES: Readonly<Record<string, string>> = {
  phi_kiem: 'attack',
  phi_kiem_2: 'attack_2',
  phi_kiem_3: 'attack_3',
  // Thể tu (tay không): ba đòn quyền; chỉ sân khấu idle gọi (`IdleStage`), chiêu thường của game cũ không dùng.
  the_quyen: 'fist_1',
  the_quyen_2: 'fist_2',
  the_quyen_3: 'fist_3',
};

/**
 * Niệm chiêu của hướng pháp ở sân khấu idle (Đan sư, Hồn tu, Cầm chế sư, Cổ tu, Lôi tu): id pose → [clip Tripo, giây tới khung ra chiêu, nhịp phát].
 * Chỉ sân khấu idle gọi (`game/idle/mechFx.ts#castPoseOf`); khung ra chiêu dồn về `hit` giây để trùng nhịp trúng của trận.
 */
export const V4_CAST_POSES: Readonly<Record<string, readonly [clip: string, hit: number, rate: number]>> = {
  cast_single: ['cast', 0.5, 1.5],
  cast_aoe: ['cast_aoe', 0.7, 1.7],
  cast_buff: ['cast_buff', 0.4, 1.3],
};

/**
 * Bộ animation Tu Tiên của Kiếm tu nam (kế hoạch `anim-tutien`, tắt bằng `?animx=0`): clip `kt_*` dựng pose-to-pose bằng IK (packages/content/data/poses/kt_*.json, không phụ thuộc
 * khung quay xương của asset). Nền (đứng/chạy/đả tọa) thay clip Tripo; clip chiêu phát qua `playClip` (sân khấu idle, `idleClips.ts`); đòn thường `phi_kiem` thay bằng `kt_atk1`.
 */
export const KT_BASE = { idle: 'kt_idle', run: 'kt_run', meditate: 'kt_meditate' } as const;
/**
 * Trạng thái nền mà bộ kt thay clip Tripo, theo model. Kiếm tu NAM giữ clip `run` của Tripo (#C54): `kt_run` của nam có sải 0,35 m (Tripo `run` 0,92 m),
 * phải phát ~6,5× mới khớp 6 m/s nên bị kẹp 2,2× và bàn chân chống trượt tới 140–155% tốc độ thân ("trượt băng"); pose IK `kt_run` (bản `?chr=hi`)
 * cũng không có số đo riêng. Đo tư thế đứng chân ở hệ model (#C54): Tripo `run` nam quét 3,56 m/s ở 1× (sải 0,95 m), `kt_run` nam 0,3–1,1 m/s.
 * Kiếm tu NỮ cũng dùng `run` của Tripo (#C63): `kt_run` nữ là dáng đi nhanh (luôn một chân chạm đất, thân gần thẳng ~5–7°, sải 0,6 m, phát kẹt ở trần 2,2× khi 6 m/s);
 * Tripo `run` nữ có pha bay, thân đổ 36–38° như nam, quét 2,75 m/s ở 1× (refSpeed 2,84 khớp, phát ~2,1×), chân trụ trôi ngang nam (đo #C63).
 */
const KT_BASE_STATES: Record<V4Key, readonly (keyof typeof KT_BASE)[]> = {
  m: ['idle', 'meditate'],
  lp: ['idle', 'meditate'],
  f: ['idle', 'meditate'],
  flp: ['idle', 'meditate'],
  lt: [],
  ltlp: [],
};
export const KT_SKILL_POSES: readonly string[] = [
  'kt_atk1',
  'kt_atk2',
  'kt_atk3',
  'kt_cast_phi_kiem',
  'kt_cast_kiem_khi',
  'kt_cast_aoe',
  'kt_cast_loi',
  'kt_buff_ho_the',
  'kt_heal',
  'kt_ngu_tran',
  'kt_nghich_phong',
  'kt_kiem_anh_bo',
  'kt_ult',
  'kt_ult2',
  'kt_ban_menh',
  'kt_truy_hon',
  'kt_phan_anh',
  'kt_idle_rare',
  'kt_idle_rare2',
  'kt_dodge',
  'kt_win',
];
/** Đòn thường kiếm tu: id pose game (giọng gốc) → pose kt_* thay thế; khung trúng căn về `KT_ATK_HIT`. */
export const KT_BASIC: Readonly<Record<string, string>> = { phi_kiem: 'kt_atk1', phi_kiem_2: 'kt_atk2', phi_kiem_3: 'kt_atk3' };
/** Trạng thái nền bị đòn/chết: pose kt_* thay clip Tripo `hit_light`/`death` (một lần, không cần số đo Tripo). */
export const KT_STATE_POSES = { hit: 'kt_hit_l', death: 'kt_death', combatIdle: 'kt_idle_combat' } as const;
/**
 * Clip Tripo của thư viện bị thay bằng pose kt_* CÙNG TÊN cho bộ kt (sân khấu idle gọi theo tên: vào sân, choáng, hất ngã/đứng dậy).
 * `getup` (không gạch) là tên mà `SkinnedCharacter.knockdown()` tìm để nối đứng dậy sau khi nằm; thư viện Tripo chỉ có `get_up` nên trước đây khâu đứng dậy không bao giờ phát.
 */
export const KT_ALIASES: Readonly<Record<string, string>> = { enter_arena: 'kt_enter', stunned_loop: 'kt_stun', knockdown: 'kt_knock', get_up: 'kt_getup', getup: 'kt_getup' };
/** Mốc trúng của đòn thường (giây) mà clip `kt_atk1` phải căn vào: trùng `skills.json` (windup 0,26). */
const KT_ATK_HIT = 0.26;

/** Trạng thái nền → clip Tripo; chiêu/niệm chú/rút-tra kiếm dùng pose IK (xem `withPoses`). */
export const V4_CLIP_MAP: ClipMap = {
  idle: 'idle',
  combatIdle: 'idle_combat',
  walk: 'walk',
  run: 'run',
  jump: 'jump',
  fly: 'fly_idle',
  sky: 'fly_idle',
  meditate: 'meditate',
  hit: 'hit_light',
  death: 'death',
  dash: 'dodge',
  attack: 'attack',
};

/**
 * Cắt clip lấy [from, from + len] giây (theo nhịp gốc) rồi phát nhanh `rate` lần: khung `from` thành 0 và độ dài còn len / rate.
 * Clip lấy mẫu đều ở `fps` (pipeline `chr-v4.ts` đã lấy mẫu lại), nên cắt theo số khung.
 */
export function warpClip(clip: THREE.AnimationClip, name: string, from: number, len: number, rate: number, fps = 30): THREE.AnimationClip {
  const s = Math.max(0, Math.round(from * fps));
  const e = Math.min(Math.round(clip.duration * fps), s + Math.round(len * fps));
  const out = THREE.AnimationUtils.subclip(clip, name, s, e, fps);
  for (const t of out.tracks) t.scale(1 / rate);
  out.resetDuration();
  return out;
}

/** Clip đòn thường theo đồng hồ game: khung trúng ở `hit0` giây, kéo dài thêm `ATK_RECOVER`. */
export function basicAttackClip(src: THREE.AnimationClip, name: string, hitSrc: number, hit0: number, rate = V4_ATK_RATE): THREE.AnimationClip {
  const from = Math.max(0, hitSrc - hit0 * rate);
  const early = hit0 - (hitSrc - from) / rate; // > 0 nếu clip nguồn có quá ít nhịp chuẩn bị: dồn bằng cách giữ khung đầu
  const clip = warpClip(src, name, from, (hit0 + ATK_RECOVER) * rate - Math.max(0, early) * rate, rate);
  return clip;
}

/**
 * Chỗ gắn kiếm: thêm xương `dtl_sword` lên xương sống trên (tư thế tra: chuôi sau vai phải, mũi chéo xuống hông trái) và tính chỗ cầm ở tay phải
 * từ hàng khớp ngón (cạnh ngón trỏ → ngón út = hướng mũi, hướng ngón = hướng lưỡi). Xương gắn vào bản gốc của asset một lần.
 */
export function addSwordBone(scene: THREE.Object3D): SwordSocketDef | null {
  const back = scene.getObjectByName('Spine02') as THREE.Bone | undefined;
  const hand = scene.getObjectByName('R_Hand') as THREE.Bone | undefined;
  const index = scene.getObjectByName('R_Index1');
  const pinky = scene.getObjectByName('R_Pinky1');
  if (!back?.isBone || !hand?.isBone || !index || !pinky) return null;
  scene.updateMatrixWorld(true);
  const toScene = scene.matrixWorld.clone().invert();
  let bone = scene.getObjectByName('dtl_sword') as THREE.Bone | undefined;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const basis = (edge: THREE.Vector3, tip: THREE.Vector3, p: THREE.Vector3) => {
    const t = tip.clone().normalize();
    const x = edge.clone().addScaledVector(t, -edge.dot(t)).normalize();
    const y = new THREE.Vector3().crossVectors(t, x);
    return new THREE.Matrix4().makeBasis(x, y, t).setPosition(p);
  };
  // Tư thế tra (hệ asset, lúc nghỉ; model nhìn +Z, bên phải của nhân vật là -X, cao ~0,98).
  const h = scene.userData.v4Height as number | undefined;
  const k = (h ?? 0.98) / 0.98;
  // Sát lưng: mặt lưng ở z ≈ -0,07; chuôi z -0,09, mũi chéo xuống hông trái không rời thân (trước đây z -0,12 và -0,12 làm kiếm lơ lửng cách lưng khi thân cúi).
  const gBack = basis(V(1, 0, 0.05), V(0.4, -0.9, 0.02), V(-0.08 * k, 0.8 * k, -0.09 * k));
  if (!bone) {
    bone = new THREE.Bone();
    bone.name = 'dtl_sword';
    const m = back.matrixWorld.clone().invert().multiply(scene.matrixWorld).multiply(gBack);
    m.decompose(bone.position, bone.quaternion, bone.scale);
    back.add(bone);
    scene.updateMatrixWorld(true);
  }
  const boneW = toScene.clone().multiply(bone.matrixWorld);
  // Chỗ cầm trong hệ xương tay phải.
  const handInv = hand.matrixWorld.clone().invert();
  const ip = index.getWorldPosition(new THREE.Vector3()).applyMatrix4(handInv);
  const pp = pinky.getWorldPosition(new THREE.Vector3()).applyMatrix4(handInv);
  const tipH = ip.clone().sub(pp).normalize();
  const edgeH = V(0, 1, 0);
  const grip = ip.clone().add(pp).multiplyScalar(0.5);
  const gHand = basis(edgeH, tipH, grip);
  const handLocal = gHand.clone().multiply(gBack.clone().invert()).multiply(boneW);
  return { bone: 'dtl_sword', back: back.name, hand: hand.name, backLocal: bone.matrix.clone(), handLocal, glowLocal: boneW.clone().invert().multiply(gBack) };
}

interface Template {
  handle: AssetHandle;
  lib: AssetHandle;
  g: V4Key;
  /** Chiều cao thô (m ở tỉ lệ model). */
  height: number;
  bounds: THREE.Sphere;
  clips: THREE.AnimationClip[];
  clipMap: ClipMap;
  poses: PoseLibrary | null;
  sword: SwordSocketDef | null;
  mat: THREE.MeshStandardNodeMaterial[];
  /** Bộ animation Tu Tiên (kt_*) đang bật cho model này. */
  kt: boolean;
}

const BASIC_DEF = (id: string, duration: number, hit: number): PoseDef => ({ id, duration, loop: false, hit: [hit, hit + 0.16], keys: [] });

export function templateOf(handle: AssetHandle, lib: AssetHandle, g: V4Key): Template {
  const mats = adoptGltfMaterials(handle.scene);
  for (const m of mats) {
    // Tripo: metallic mặc định 1 làm da/vải ra như nhựa dưới nắng, game không có envMap để kim loại phản chiếu.
    m.metalness = 0;
    m.roughness = Math.max(m.roughness, 0.8);
    // Áo trắng ngà của Tripo (albedo ~0,85) bị nắng + rim + hero light thổi cháy; hạ về mức như áo v3.
    m.color.multiplyScalar(V4_ALBEDO);
    // Bản low-poly (mặc định): đổ bóng phẳng theo mặt để ra mảng phẳng, cạnh rõ như concept low-poly (ít mặt nên rẻ).
    if (g === 'lp' || g === 'ltlp' || g === 'flp') m.flatShading = true;
    rimLight(m);
    // Nhân vật người chơi hiển thị chất liệu Tripo gốc dưới ánh sáng sân khấu thường: KHÔNG tô bậc kiểu mực (`toonBands`), không viền mực.
    // `markVfxMask` giữ nguyên: nó chỉ loại vật liệu khỏi bút Kuwahara của hậu kỳ để thân không bị nhòe cọ.
    if (FLAGS.da) markVfxMask(m);
  }
  const box = new THREE.Box3();
  handle.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh || (o.userData.lod ?? 0) > 0) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!);
  });
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.4, 0, -0.3), new THREE.Vector3(0.4, 0.98, 0.3));
  const height = box.max.y;
  handle.scene.userData.v4Height = height;
  // Thủy Mặc: trúng đòn thấm mực từ viền thân (thay chớp be phẳng che hết chất liệu); hạt nhiễu theo chiều cao model.
  if (FLAGS.thuymac) for (const m of mats) tmHurtInk(m, height);
  const bounds = new THREE.Sphere(new THREE.Vector3(0, height * 0.5, 0), height * 1.2);

  const base = new Map<string, THREE.AnimationClip>();
  for (const c of lib.animations) base.set(c.name, c);
  const CL = clipsOf(g);

  const extra = withPoses(handle.scene, V4_CLIP_MAP);
  const poses = extra.poses ?? null;
  const clipMap: ClipMap = { ...extra.clipMap };
  const clips: THREE.AnimationClip[] = [...base.values()];
  // Animation Tu Tiên cho Kiếm tu nam và nữ (bản thường + low-poly; nữ có clip Tripo riêng thay một phần pose kt_*); Lâm Thồn giữ clip Tripo.
  const kt = FLAGS.animx && (g === 'm' || g === 'lp' || g === 'f' || g === 'flp') && !!poses && KT_POSES_READY();
  if (poses) {
    clips.push(...libraryClips(poses));
    // Đòn thường kiếm tu bằng clip Tripo: giữ cùng thời gian chiêu (khung trúng 0,26 s) như pose IK mà chúng thay.
    const rig = IkRig.from(handle.scene);
    if (rig) {
      const table: [string, string, number, number][] = [
        ...Object.entries(V4_BASIC_POSES).map(([pid, clipName]): [string, string, number, number] => [pid, clipName, 0.26, V4_ATK_RATE]),
        ...Object.entries(V4_CAST_POSES).map(([pid, [clipName, hit, rate]]): [string, string, number, number] => [pid, clipName, hit, rate]),
      ];
      for (const [pid, clipName, hit0, rate] of table) {
        const src = base.get(clipName);
        const meta = CL[clipName];
        if (!src || meta?.hitAt === undefined) continue;
        const full = basicAttackClip(src, `pose_${pid}`, meta.hitAt, hit0, rate);
        const pc: PoseClips = {
          def: BASIC_DEF(pid, full.duration, hit0),
          full,
          upper: maskClip(full, rig, 'upper'),
          lower: maskClip(full, rig, 'lower'),
        };
        (poses as Map<string, PoseClips>).set(pid, pc);
      }
      if (kt) {
        // S1: ba đòn thường kiếm tu = kt_atk1/2/3 (dồn → khựng → bùng), nén phần dồn lực để khung trúng đúng `KT_ATK_HIT`.
        for (const [pid, kid] of Object.entries(KT_BASIC)) {
          const src = POSE.get(kid);
          if (!src) continue;
          const def = fitPoseToHit(src, KT_ATK_HIT);
          const full = bakePose(def, rig, { name: poseClipName(pid) });
          (poses as Map<string, PoseClips>).set(pid, {
            def: { ...def, id: pid },
            full,
            upper: maskClip(full, rig, 'upper'),
            lower: maskClip(full, rig, 'lower'),
          });
        }
      }
      rig.reset();
    }
  } else log.warn('model v4 thiếu xương người để dựng động tác chiêu');
  if (kt && poses) {
    // Nền: clip Tripo `kt_*` của thư viện (nhóm low-poly, pipeline `chr-v4.ts` KT_EXTRA_CLIPS) nếu có, không thì pose IK cùng tên.
    for (const [st, id] of Object.entries(KT_STATE_POSES)) if (poses.has(id)) clipMap[st as keyof ClipMap] = poseClipName(id);
    for (const k of KT_BASE_STATES[g]) clipMap[k] = base.has(KT_BASE[k]) ? KT_BASE[k] : poseClipName(KT_BASE[k]);
    for (const id of KT_SKILL_POSES) {
      const pc = id.startsWith('kt_atk') ? null : poses.get(id);
      if (pc) clips.push(pc.full);
    }
    // Clip Tripo riêng trùng tên pose kt_* (Kiếm tu nữ: `NU_EXTRA_CLIPS` của chr-v4.ts) thay pose IK, giữ tên `pose_<id>` để mọi chỗ gọi không đổi.
    for (const [name, c] of base) {
      if (!name.startsWith('kt_') || !poses.has(name)) continue;
      const own = c.clone();
      own.name = poseClipName(name);
      // pose kt có thể đã vào `clips` hai lần (thư viện pose + KT_SKILL_POSES): bỏ hết bản cùng tên rồi thêm một clip Tripo
      for (let i = clips.length - 1; i >= 0; i--) if (clips[i]!.name === own.name) clips.splice(i, 1);
      clips.push(own);
    }
    for (const [name, id] of Object.entries(KT_ALIASES)) {
      const pc = poses.get(id);
      if (!pc) continue;
      const alias = (base.get(id) ?? pc.full).clone();
      alias.name = name;
      const i = clips.findIndex((c) => c.name === name);
      if (i >= 0) clips[i] = alias;
      else clips.push(alias);
    }
  }
  const sword = addSwordBone(handle.scene);
  if (!sword) log.warn('model v4 không gắn được xương kiếm, kiếm giữ trên lưng');
  return { handle, lib, g, height, bounds, clips, clipMap, poses, sword, mat: mats, kt };
}

/** Dữ liệu pose kt_* đã đăng ký đủ trong content (false: bản content cũ, giữ clip Tripo). */
const KT_POSES_READY = (): boolean => [...Object.values(KT_BASE), ...KT_SKILL_POSES, ...Object.values(KT_STATE_POSES), ...Object.values(KT_ALIASES)].every((id) => POSE.has(id));

const CURL_AXIS = new THREE.Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2);
const DEG = Math.PI / 180;
const _leanQ = new THREE.Quaternion();
const _leanAxis = new THREE.Vector3();
const _leanLocal = new THREE.Vector3();
const _leanD = { x: 0, z: 0 };
const _chestD = { lean: 0, clip: 0 };
const _torsoA = new THREE.Vector3();
const _torsoB = new THREE.Vector3();
/** Trạng thái nền phát clip chạy (chạy tới, lùi/ngang lùi về clip chạy, #C69): lớp đổ theo hướng chạy (#C72) chạy ở đây. */
const RUN_LIKE = new Set<string | null>(['run', 'back', 'strafeL', 'strafeR']);
const CURL_FINGER = 0.9;
const CURL_THUMB = 0.5;

/**
 * Người chơi v4: bàn tay Tripo luôn xòe (clip không có kênh ngón), nên khi kiếm ở tay thì nắm các ngón tay phải quanh chuôi
 * (quay quanh trục hàng khớp ngón, cùng trục với hướng mũi kiếm trong `addSwordBone`).
 */
class TripoV4Player extends SkinnedPlayer {
  private fingers: Array<{ bone: THREE.Object3D; rest: THREE.Quaternion; angle: number }> = [];
  private curled = false;
  /** Lò xo cổ/lưng trên của bộ kt (S2; tay áo/vạt bỏ ở #C65: xương Twist 0 trọng số da), null khi tắt `?animx=0` hoặc không phải bộ kt. */
  private overlap: OverlapSecondary | null = null;
  /** #C62: lò xo cổ/lưng trên cho model không phải bộ kt (Lâm Thồn, `LT_OVERLAP`); tách khỏi `overlap` vì `overlap` còn là cờ "bộ kt" cho lớp thân/chiêu. */
  private sway: OverlapSecondary | null = null;
  /** Ngự kiếm (S3) đang diễn: kế hoạch, giờ clip (giây, đã nhân nhịp), chỗ chuôi lúc rời tay và chỗ vỏ (m, hệ nhân vật). */
  private flight: { plan: FlightPlan; u: number; rate: number; hand: THREE.Vector3 | null; sheath: THREE.Vector3; offset: THREE.Matrix4 | null } | null = null;
  private flightPose: SwordPose = { pos: new THREE.Vector3(), tip: new THREE.Vector3(), edge: new THREE.Vector3() };
  private flightM = new THREE.Matrix4();
  /** Lớp thân bằng code (xoay/bật lùi/nâng, `ktBody.ts`) của clip đang phát và độ nghiêng khinh công đã làm mượt. */
  private body: { fn: (u: number) => BodyOffset; u: number; rate: number; end: number; lunge?: boolean } | null = null;
  /** Độ đổ thân trên lớp code đã làm mượt (rad, hệ hông): `leanNow` về trước, `leanSide` về +X (#C72: đổ theo hướng chạy so với ngực). */
  private leanNow = 0;
  private leanSide = 0;
  /** #C72: độ đổ đầu − chậu của pose NỀN (chưa có lớp code, rad, hệ `inner`), làm mượt; đo ở khung mixer vừa ghi pose (`measureTorso`). */
  private torso = { x: 0, z: 0, ok: false };
  private torsoBones: { head: THREE.Object3D; hip: THREE.Object3D } | null = null;
  /** #C75: yaw hướng trước của ngực (so với gốc rig) sau vặn + lò xo, TRƯỚC độ đổ; đo ở khung mixer vừa ghi pose. NaN = chưa đo. */
  private chestY0 = Number.NaN;
  /**
   * Xương thân trên nhận độ đổ khinh công (`RUN_LEAN_BONES`): `base` = quay mixer đặt khung này, `out` = quay đã ghi (bằng nhau nghĩa là mixer chưa ghi lại
   * — vd. khựng đòn — nên cộng lại từ `base` cũ, không chồng góc).
   */
  private leanBones: Array<{ bone: THREE.Object3D; w: number; base: THREE.Quaternion; out: THREE.Quaternion }> = [];
  /** Idle hiếm: giây đã đứng nghỉ liên tục, ngưỡng lần tới và biến thể kế (xen kẽ phất tay áo / kiếm xoay quanh người). */
  private restFor = 0;
  private restNext = 9;
  private restPick = 0;
  /** Tầm đích phía trước (m) của kiếm bay. */
  flightReach = 5;
  private readonly scaleK: number;

  constructor(o: SkinnedOpts, steps: number, sword: SwordSocketDef | null, blade: BladeMount | null, kt = false, sway?: readonly OverlapDef[]) {
    super(o, steps, sword, blade);
    this.scaleK = o.scale ?? 1;
    // #C65: bộ kt cũng dựng lại ma trận (độ trễ cổ/lưng lên lưới cả lúc đứng ra chiêu, không chỉ khi độ đổ khinh công dựng lại).
    if (kt) this.overlap = new OverlapSecondary(this.rig, KT_OVERLAP, true);
    else if (sway && FLAGS.animx) this.sway = new OverlapSecondary(this.rig, sway, true);
    // #C72: Lâm Thồn (rig Tripo cùng tên xương) cũng nhận lớp đổ theo hướng chạy (không có độ đổ khinh công, chỉ chỉnh khi chạy lùi/ngang)
    if (kt || sway)
      for (const [name, w] of RUN_LEAN_BONES) {
        const bone = this.rig.getObjectByName(name);
        if (bone?.parent) this.leanBones.push({ bone, w, base: new THREE.Quaternion(), out: new THREE.Quaternion(0, 0, 0, 0) });
      }
    const head = this.rig.getObjectByName('Head');
    const hip = this.rig.getObjectByName('Hip');
    if (this.leanBones.length && head && hip) this.torsoBones = { head, hip };
    for (const f of ['Index', 'Mid', 'Ring', 'Pinky', 'Thumb'])
      for (let i = 1; i <= 3; i++) {
        const bone = this.rig.getObjectByName(`R_${f}${i}`);
        if (bone) this.fingers.push({ bone, rest: bone.quaternion.clone(), angle: f === 'Thumb' ? CURL_THUMB : CURL_FINGER });
      }
  }

  /** Đòn thường kiếm tu: thân lao tới vào đòn (lớp thân `lungeBody`), tính từ lúc bắt đầu động tác (kể cả `delay` chờ phát). */
  override perform(id: string, o?: PerformOpts): boolean {
    const ok = super.perform(id, o);
    // Chỉ khi đòn thật sự được xếp/phát (`perform` trả true cả khi đang bay/trên không mà không phát gì) và đồng hồ cùng mốc với clip: bắt đầu ở `from` (đòn đã phát dở, vd. `FX_LEAD`), chờ `delay`.
    const L = ok && this.overlap && o?.lunge !== false && this.performing(id) ? KT_LUNGE[id] : undefined;
    if (L !== undefined) this.body = { fn: (u) => lungeBody(u, KT_ATK_HIT, L), u: Math.max(0, o?.from ?? 0) - (o?.delay ?? 0), rate: 1, end: 0.9, lunge: true };
    return ok;
  }

  /** Clip chiêu của bộ kt: phát bằng `playClip`; clip có kế hoạch ngự kiếm thì kiếm rời tay bay theo `FLIGHTS` (client chỉ diễn). */
  override playClip(name: string, rate = 1, o?: ClipOpts): boolean {
    // Pose kt_* nằm sẵn trong thư viện của mọi model người (nướng cùng pose khác) nhưng chỉ hợp bộ kt (Kiếm tu nam, bật animx): model khác để bên gọi dùng fallback.
    if (!this.overlap && name.startsWith('pose_kt_')) return false;
    const ok = super.playClip(name, rate, o);
    const plan = ok && this.overlap ? FLIGHTS[name.replace(/^pose_/, '')] : undefined;
    const bc = ok && this.overlap ? BODY_CLIPS[name] : undefined;
    this.body = bc ? { fn: bc.fn, u: 0, rate, end: bc.end } : null;
    if (plan) {
      this.engage(true);
      this.flight = { plan, u: 0, rate, hand: null, sheath: new THREE.Vector3(), offset: null };
    }
    return ok;
  }

  private stepFlight(dt: number): void {
    const f = this.flight;
    if (!f) return;
    f.u += dt * f.rate;
    if (f.u >= f.plan.end) {
      this.flight = null;
      this.swordOverride = null;
      this.setSwordDrawn(false); // kiếm đã bay về vỏ
      return;
    }
    if (f.u < f.plan.detach) return;
    if (!f.hand) {
      const fr = this.swordFrames();
      if (!fr) {
        this.flight = null;
        return;
      }
      f.hand = fr.grip.multiplyScalar(this.scaleK);
      f.sheath.copy(fr.sheath).multiplyScalar(this.scaleK);
      f.offset = fr.offset;
    }
    const p = swordPose(f.plan, f.u, f.hand, f.sheath, this.flightReach, this.flightPose);
    this.swordOverride = p && f.offset ? swordMatrix(p, 1 / this.scaleK, this.flightM).multiply(f.offset) : null;
  }

  /** Ngự kiếm đang diễn (cho test/đo). */
  get swordInFlight(): boolean {
    return this.flight !== null && this.swordOverride !== null;
  }

  protected override postPose(dt: number, a: AnimState): void {
    super.postPose(dt, a);
    const o = this.overlap ?? this.sway;
    if (!o) return;
    // S2: chỉ nhân vật gần (LOD0) đang hiện; xa/ẩn thì xóa trạng thái để lần sau không giật.
    if (this.lodLevel !== 0 || !this.inner.visible) {
      o.reset();
      return;
    }
    o.strength = a.dead ? 0 : 1;
    if (o.apply(dt, this.root.position, ANIM_LAYERS.spring)) this.rigChanged();
  }

  /** Góc chỉnh ngực đã áp ở khung gần nhất (rad, #C75), cho số đọc lớp `chest` của phòng tập. */
  private chestRad = 0;

  protected override readLayers(out: LayerRead): LayerRead {
    super.readLayers(out);
    const o = this.overlap ?? this.sway;
    const live = this.lodLevel === 0 && this.inner.visible;
    let max = 0;
    for (const d of o === this.overlap ? KT_OVERLAP : LT_OVERLAP) max = Math.max(max, d.max);
    const pk = o && live ? o.peak() * o.strength : 0;
    putLayer(out, 'spring', max > 0 ? pk / max : 0, (pk * 180) / Math.PI);
    const b = this.body;
    putLayer(out, 'body', b ? 1 : 0, b ? b.u : 0);
    const lean = Math.hypot(this.leanNow, this.leanSide);
    putLayer(out, 'lean', ANIM_BODY.runLean > 0 ? lean / ANIM_BODY.runLean : lean > 1e-4 ? 1 : 0, (lean * 180) / Math.PI);
    const aim = ANIM_CHEST.aimMax * DEG;
    putLayer(out, 'chest', aim > 0 ? Math.abs(this.chestRad) / aim : 0, (this.chestRad * 180) / Math.PI);
    return out;
  }

  /**
   * #C75: ngực đúng hướng ngắm. Đo hướng trước của xương ngực sau độ đổ, quay thêm đốt ngực quanh trục đứng (`chestAim`): bù phần lệch độ đổ gây ra
   * cho ngực đã vặn (#C72 làm thân đứng thẳng hơn khi chạy lùi/ngang) và, lúc giữ hướng ngắm tới khung chém, một phần có trần của tư thế vai clip
   * Tay cầm kiếm quay ngược đúng góc đó: hướng kiếm / vệt kiếm giữ như trước lớp này (đo #C75: quay theo ngực làm kiếm lệch thêm 2–7°).
   * Tắt khi chết / LOD xa / clip có lớp thân xoay riêng. Không cấp phát.
   */
  private aimChestLayer(ik: IkRig | null, a: AnimState): void {
    this.chestRad = 0;
    if (!ik || a.dead || this.lodLevel !== 0 || !Number.isFinite(this.chestY0) || !ANIM_LAYERS.chest) return;
    const b = this.body;
    const w = b && !b.lunge ? 0 : this.chestAimW;
    const tw = this.twistRad;
    if (!(w > 0) && !(Math.abs(tw) > 1e-4)) return;
    const c = chestAim(this.chestY0, ik.chestYaw(), tw, w, _chestD);
    const rad = c.lean + c.clip;
    this.chestRad = rad;
    if (ik.aimChest(rad, rad)) this.rigChanged();
  }

  /** Trả lớp thân về nghỉ (không nghiêng, không nâng, bỏ clip thân đang chạy). */
  private restBody(): void {
    this.body = null;
    this.leanNow = this.leanSide = 0;
    this.torso.ok = false;
    this.leanSpine(0);
    if (this.overlap) this.inner.position.y = 0;
  }

  /**
   * Đổ thân trên tới `angle` rad quanh trục ngang của nhân vật, chia cho các xương `RUN_LEAN_BONES` (cộng trước vào quay mixer, hệ của xương cha).
   * Hông/chân không đổi nên chân trụ chạm đất đúng như clip (K5, #C59).
   */
  /**
   * #C72: đo độ đổ đầu − chậu của pose NỀN khi mixer vừa ghi pose khung này (xương eo chưa mang lớp code: quay khác `out`; ma trận vừa dựng ở
   * `rig.updateMatrixWorld` sau mixer + vặn ngực). Khung mixer không chạy (khựng đòn, LOD thưa) giữ số cũ. Làm mượt ~0,1 s (cộng độ mượt của lớp đổ)
   * để nhịp nhún của vòng chạy còn một phần trên hình. Không cấp phát.
   */
  private measureTorso(dt: number): void {
    const tb = this.torsoBones;
    const L0 = this.leanBones[0];
    if (!tb || !L0 || L0.bone.quaternion.equals(L0.out)) return;
    _torsoA.setFromMatrixPosition(tb.head.matrixWorld);
    _torsoB.setFromMatrixPosition(tb.hip.matrixWorld);
    // cây xương tách (`detachRig`): vị trí là hệ `scene`, đổi hướng sang hệ `inner` bằng quay cục bộ của `scene`
    _torsoA.sub(_torsoB).applyQuaternion(this.scene.quaternion);
    if (!(_torsoA.y > 1e-6)) return;
    const x = Math.atan2(_torsoA.x, _torsoA.y);
    const z = Math.atan2(_torsoA.z, _torsoA.y);
    const t = this.torso;
    const k = t.ok ? Math.min(1, dt * 10) : 1;
    t.x += (x - t.x) * k;
    t.z += (z - t.z) * k;
    t.ok = true;
  }

  private leanSpine(fwd: number, side = 0): void {
    if (!this.leanBones.length) return;
    let changed = false;
    // Đổ về hướng (side, fwd) của hệ `inner` = quay quanh trục (fwd, 0, −side) một góc bằng độ dài (chạy thẳng: trục +X như #C59).
    const angle = Math.hypot(fwd, side);
    if (angle > 1e-6) _leanAxis.set(fwd / angle, 0, -side / angle);
    else _leanAxis.set(1, 0, 0);
    // Trục trong hệ `scene` = hệ cây xương đã tách (`detachRig`): quay thế giới của xương cha chỉ tính trong cây đó.
    _leanAxis.applyQuaternion(_leanQ.copy(this.scene.quaternion).invert());
    for (const L of this.leanBones) {
      const b = L.bone;
      if (!b.quaternion.equals(L.out)) L.base.copy(b.quaternion); // mixer đã ghi pose mới khung này
      const a = angle * L.w;
      if (Math.abs(a) < 1e-4) {
        if (!b.quaternion.equals(L.base)) {
          b.quaternion.copy(L.base);
          changed = true;
        }
        L.out.copy(b.quaternion);
        continue;
      }
      b.parent!.getWorldQuaternion(_leanQ).invert();
      _leanLocal.copy(_leanAxis).applyQuaternion(_leanQ);
      b.quaternion.copy(L.base).premultiply(_leanQ.setFromAxisAngle(_leanLocal, a));
      L.out.copy(b.quaternion);
      changed = true;
    }
    if (!changed) return;
    // Lớp này chạy sau `rig.updateMatrixWorld` của mixer: dựng lại ma trận cả cây thân trên (xương đầu danh sách là tổ tiên của các xương sau),
    // không thì da vẽ theo ma trận cũ và độ đổ không hiện (đo #C59: đầu lệch 5 cm giữa ma trận vẽ và quay đã ghi).
    this.leanBones[0]!.bone.updateMatrixWorld(true);
    this.rigChanged();
  }

  /**
   * Idle hiếm (N7): đứng nghỉ liên tục 9–15 s thì phát một động tác phụ (phất tay áo, hoặc kiếm tự bay xoay quanh người rồi về vỏ), xen kẽ hai biến thể.
   * Chỉ khi đúng nền `idle` (không giao chiến, không đang diễn clip khác).
   */
  private rareIdle(dt: number, a: AnimState): void {
    if (!this.overlap) return;
    if (this.state !== 'idle' || a.dead || a.speed > 0.1 || a.casting || this.body || this.flight) {
      this.restFor = 0;
      return;
    }
    this.restFor += dt;
    if (this.restFor < this.restNext) return;
    this.restFor = 0;
    this.restNext = 9 + Math.random() * 6;
    this.playClip(this.restPick++ % 2 === 0 ? 'pose_kt_idle_rare' : 'pose_kt_idle_rare2');
  }

  /**
   * Lớp thân (`ktBody.ts`): xoay cả người, bật lùi, nâng thân theo clip chiêu; khinh công đổ thân trên khi chạy (xương eo/sống). Chỉ lệch hình trong `inner`/xương
   * (x/z/rotation.y của `inner` được `SkinnedCharacter.update` dựng lại mỗi khung nên cộng thẳng là đủ; position.y của người hai chân thì tự quản; rotation.x/z là độ nghiêng theo dốc của `SkinnedCharacter`, không ghi đè).
   */
  private applyBody(dt: number, a: AnimState): void {
    const kt = this.overlap !== null;
    if (!kt && !this.leanBones.length) return;
    if (a.dead || this.lodLevel !== 0) {
      // Chết / sang LOD xa: trả thân về nghỉ (position.y chỉ lớp này ghi, độ đổ xương eo/sống bỏ) để xác không nổi và LOD1 không chúi về trước.
      this.restBody();
      return;
    }
    const k = 1 / this.scaleK;
    let o: BodyOffset = { spin: 0, fwd: 0, lift: 0 };
    const b = this.body;
    if (b) {
      b.u += dt * b.rate;
      if (b.u >= b.end) this.body = null;
      // lớp `body` tắt (phòng tập, DV2-2b): đồng hồ lớp thân vẫn chạy, không lệch hình
      else if (ANIM_LAYERS.body) o = b.fn(b.u);
    }
    // Khinh công (#C59, chỉ bộ kt): đổ thêm `ANIM_BODY.runLean` về trước theo hông khi ở trạng thái `run`, tắt khi có lớp thân (đòn thường lao tới, chiêu xoay…).
    const run01 = RUN_LIKE.has(this.state) ? Math.min(1, a.speed / 5) : 0;
    let lz = kt ? runBody(this.state === 'run' && !b ? run01 : 0).lean : 0;
    let lx = 0;
    // #C72: đổ theo HƯỚNG CHẠY so với ngực (`runLean`): chạy lùi gần đứng thẳng / ngả nhẹ ra sau, chạy ngang chỉ nghiêng nhẹ; chạy thẳng giữ nguyên.
    // Giữ cả lúc đòn thường lao tới / clip chiêu chồng lên (độ đổ đo trên pose nền đã gồm clip chồng, nên thân vẫn đứng thẳng khi vừa lùi vừa chém;
    // chạy thẳng thì `runLean` không đụng tới), tắt ở chiêu có lớp thân khác (xoay, nảy).
    this.measureTorso(dt);
    if (run01 > 0 && (!b || b.lunge) && this.torso.ok) {
      runLean(a.moveAngle ?? 0, this.twistRad, this.torso, lz, Math.min(1, a.speed / 2.5), _leanD);
      lx = _leanD.x;
      lz = _leanD.z;
    }
    const kk = Math.min(1, dt * ANIM_BODY.rate);
    this.leanNow += (lz - this.leanNow) * kk;
    this.leanSide += (lx - this.leanSide) * kk;
    if (kt) {
      this.inner.rotation.y += o.spin;
      this.inner.position.z += o.fwd * k;
      this.inner.position.y = o.lift * k;
    }
    // Đổ thân trên ở xương eo/sống, không nghiêng cả `inner` quanh gốc dưới đất và không nảy thân: clip chạy tự có nhịp nhún,
    // nghiêng cả người làm chân trụ phía sau nhấc 5–7 cm, chân trước lún (K5).
    // lớp `lean` tắt (phòng tập, DV2-2b): độ đổ đã làm mượt vẫn theo đích, xương eo/sống giữ đúng pose
    if (ANIM_LAYERS.lean) this.leanSpine(this.leanNow, this.leanSide);
    else this.leanSpine(0);
  }

  override update(dt: number, a: AnimState): void {
    // #C75: gỡ lớp chỉnh ngực của khung trước TRƯỚC mọi lớp khác (lò xo `Spine02`, vặn ngực) để lớp nào cũng thấy đúng quay gốc của mình
    const ik = this.ikRig;
    if (ik?.aimChest(0)) this.rigChanged();
    this.stepFlight(dt);
    super.update(dt, a);
    if (ik) {
      const L0 = this.leanBones[0];
      if (!L0 || !L0.bone.quaternion.equals(L0.out)) this.chestY0 = ik.chestYaw();
    }
    this.applyBody(dt, a);
    this.aimChestLayer(ik, a);
    this.rareIdle(dt, a);
    const want = this.swordDrawn;
    if (want === this.curled) return;
    this.curled = want;
    const q = new THREE.Quaternion();
    for (const f of this.fingers) {
      f.bone.quaternion.copy(f.rest);
      if (want) f.bone.quaternion.premultiply(q.setFromAxisAngle(CURL_AXIS, f.angle));
    }
    this.rigChanged();
  }
}

/**
 * Người chơi `?chr=v4`: mỗi giới một model, nạp lười lúc dựng (cùng khuôn `MannequinPlayers`). `create` trả null khi asset chưa nạp xong
 * (bên gọi dùng hình tạm và hỏi lại bằng `pending`).
 */
export class TripoV4Players {
  private tpl = new Map<string, Template | 'loading' | 'failed'>();
  private disposed = false;

  constructor(private cache: AssetCache = assets) {}

  private static gOf(g: string): V4Key {
    return v4KeyOf(g);
  }

  private get(g: V4Key, id: string): Template | null {
    const cur = this.tpl.get(id);
    if (cur) return typeof cur === 'string' ? null : cur;
    this.tpl.set(id, 'loading');
    Promise.all([this.cache.acquire(id, { priority: 1 }), this.cache.acquire(V4_LIBS[g], { priority: 1 })]).then(
      ([h, lib]) => {
        if (this.disposed) {
          h.release();
          lib.release();
          return;
        }
        try {
          this.tpl.set(id, templateOf(h, lib, g));
        } catch (err) {
          log.warn(`không dựng được ${id}`, err);
          h.release();
          lib.release();
          this.tpl.set(id, 'failed');
        }
      },
      (err) => {
        log.warn(`không nạp được ${id} hoặc thư viện clip`, err);
        this.tpl.set(id, 'failed');
      },
    );
    return null;
  }

  /** Kiếm thủ tục (jian), dựng ngay, một mẫu cho mọi kiểu kiếm (model GLB đã bỏ). */
  private sword(id?: string): SwordTemplate {
    return proceduralSwordTemplate(id);
  }

  /** Model gốc của giới này nạp lỗi (cả đường lùi cũng hỏng) -> bên ngoài rơi về v3. */
  failed(g: string): boolean {
    return this.tpl.get(V4_MODELS[TripoV4Players.gOf(g)]) === 'failed';
  }

  pending(g: string, _w?: string): boolean {
    const k = TripoV4Players.gOf(g);
    this.get(k, V4_MODELS[k]);
    return this.tpl.get(V4_MODELS[k]) === 'loading';
  }

  create(g: string, w?: string): CharacterView | null {
    const k = TripoV4Players.gOf(g);
    const id = V4_MODELS[k];
    const t = this.get(k, id);
    if (!t) return null;
    const scene = cloneSkinned(t.handle.scene);
    const worldH = V4_HEIGHT[k];
    const scale = worldH / t.height;
    let blade: BladeMount | null = null;
    if (t.sword) {
      // Kiếm có độ dài mét thật (chuẩn SWORD_BASE_LEN, bậc cao dài hơn chút); thân model nhỏ (cao ~0,98) rồi mới phóng lên `scale`, nên mesh phải thu theo V4_BLADE_LEN / scale.
      // `bladeScale` kẹp k ≥ 0,75: thu sẵn vào lưới và số đo, để `old` đúng bằng độ dài lưỡi thu ⇒ k = 1.
      const pre = V4_BLADE_LEN / scale / SWORD_BASE_LEN;
      const scaled = (i: BladeInfo): BladeInfo => ({ len: i.len * pre, grip: i.grip * pre, guard: i.guard * pre, bladeStart: i.bladeStart * pre });
      if (k === 'lt' || k === 'ltlp') {
        // Lâm Thồn giữ kiếm jian thủ tục của mình (+ vỏ).
        const st = this.sword(w);
        const mesh = st.mesh.clone();
        // Thu về gốc xương kiếm: cả tỉ lệ lẫn độ lệch của node lưới trong asset kiếm (số đo `info` tính trong hệ đã gồm các phép này).
        mesh.scale.multiplyScalar(pre);
        mesh.position.multiplyScalar(pre);
        const info = scaled(st.info);
        const scabbard = st.scabbard?.clone();
        scabbard?.scale.multiplyScalar(pre);
        blade = { mesh, info, old: { minS: -info.grip, maxS: info.len - info.grip }, scabbard };
      } else {
        // Kiếm tu: Âm Dương Long Uyên Kiếm (PR4), độ dài theo bậc kiếm như jian cũ; không vỏ (kiếm trần trên lưng, hào quang tắt khi tra).
        bindLongUyenStyle();
        const lu = createLongUyen(0.96 + 0.02 * swordStyleOf(w).rank);
        lu.root.scale.multiplyScalar(pre);
        const info = scaled(lu.info);
        blade = { mesh: lu.root, info, old: { minS: -info.grip, maxS: info.len - info.grip }, longUyen: lu };
      }
    }
    const CL = clipsOf(k);
    const runMeta = CL[t.clipMap.run ?? 'run'] ?? CL.run!; // số đo của clip chạy ĐANG dùng (clip `kt_run` Tripo, nếu một model dùng lại, có refSpeed riêng)
    const meta = runMeta;
    const player = new TripoV4Player(
      {
        scene,
        clips: t.clips,
        clipMap: t.clipMap,
        height: t.height,
        scale,
        refSpeed: meta.refSpeed,
        bounds: t.bounds,
        rates: { idle: t.kt ? 1 : 1.4 } as Partial<Record<CharState, number>>,
        poses: t.poses ?? undefined,
        maxLocoScale: 2.2,
        sink: false,
        ground: 'biped',
        crispLoco: true,
      },
      runMeta.steps ?? 8,
      t.sword,
      blade,
      t.kt,
      k === 'lt' || k === 'ltlp' ? LT_OVERLAP : undefined,
    );
    // Clip đi có số đo riêng (trước đây đi bị phát theo refSpeed của clip chạy: chân đi lướt chậm gấp 2,6 lần).
    const walkMeta = CL[t.clipMap.walk ?? 'walk'];
    if (walkMeta?.refSpeed) player.addClips([], {}, { walk: walkMeta.refSpeed }, [], false);
    return player;
  }

  dispose(): void {
    this.disposed = true;
    for (const t of this.tpl.values()) {
      if (typeof t === 'string') continue;
      t.handle.release();
      t.lib.release();
    }
    this.tpl.clear();
  }
}

/**
 * Dựng người chơi (kể cả mình) bằng model Tripo, nạp lười. Trong lúc nạp asset hiện model khối và `pending` báo để EntityManager dựng lại khi xong;
 * asset v4 lỗi thì giữ model khối (không còn đường lùi sang model Mixamo cũ, 01/12).
 */
export class PlayerSkinsV4 {
  private v4: TripoV4Players;

  constructor(cache: AssetCache = assets) {
    this.v4 = new TripoV4Players(cache);
  }

  pending(look: PlayerLook): boolean {
    return this.v4.pending(look.g, look.w);
  }

  create(look: PlayerLook): CharacterView {
    return this.v4.create(look.g, look.w) ?? new Humanoid({ robe: 0x3b6584, trim: 0x22364e, sword: true });
  }

  dispose(): void {
    this.v4.dispose();
  }
}
