// Nhân vật v4 (Tripo, `?chr=v4`): hai model Tripo 78 xương do người dùng sinh (nam `chr_v4_nam`, nữ `chr_v4_nu`) + thư viện clip chung `anim_tripo_v4`.
// Dựng bằng cùng bộ máy với người chơi dạng `SkinnedPlayer` (clip nền theo `ClipMap`, kiếm lưng/tay, vệt kiếm). MỌI animation là clip Tripo (07/12: đã gỡ
// pose IK `pose_*`, bộ kt `?animx` và dữ liệu packages/content/data/poses):
//  - clip nền (đứng, thủ thế, đi, chạy, trúng đòn, chết, lướt) từ thư viện Tripo, tên `<nhóm>_<tên>` (08/12); clip riêng của model (Kiếm tu: `base_idle`, `react_hit`,
//    `react_death`, `cue_enter`, `cue_win` từ T2 08/12; nữ có `base_idle` riêng) mang cùng tên với clip chung cùng vai nên thư viện của model đã chọn sẵn; đứng nghỉ = `base_idle` nếu có, không thì thế thủ `base_guard`;
//  - ba đòn thường (`perform('phi_kiem' | '_2' | '_3')`) là clip Tripo riêng Kiếm tu `atk_1..3` (nhịp 1); model thiếu (Lâm Thồn) dùng `atk_old_*`
//    đã cắt + đổi nhịp cho khung trúng rơi đúng `hitAt`;
//  - chiêu, tuyệt chiêu, lướt, vào sân (rút kiếm theo mốc `swordAt`), thắng (tra kiếm) phát qua `playClip` (sân khấu: `idle/clipApi.ts`; bảng clip + clip mượn tạm: `skillClips.ts`);
//  - một trang phục duy nhất mỗi giới (từ 01/12): không có bộ khác, tủ đồ hay nhuộm.
// Quy trình đưa clip mới vào: docs/handbook/chr-v4.md.
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { type AssetCache, type AssetHandle, assets } from '../core/assets';
import { adoptGltfMaterials, rimLight } from '../../render/materials/world';
import { tmHurtInk } from '../../render/style/thuymac/hurt';
import { markVfxMask } from '../../render/post';
import { FLAGS } from '../../base/flags';
import { logger } from '../../base/log';
import { IkRig } from './ikpose';
import { type MoveClips, type MoveLibrary, moveOfClip } from './moveLib';
import { BASE_GUARD, BASE_IDLE, BASIC_FALLBACK, BASIC_HIT, BASIC_MOVES, DASH_CLIP, DIR_LOCO_CLIPS } from './skillClips';
import { KT_OVERLAP, LT_OVERLAP, OverlapSecondary } from './overlap';
import { type BodyOffset, ANIM_BODY, ANIM_CHEST, chestAim, KT_LUNGE, lungeBody, runBody, runLean, RUN_LEAN_BONES } from './ktBody';
import { ANIM_LAYERS, type LayerRead, putLayer } from './animLayers';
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
  /** Clip Tripo riêng của model (sinh cho đúng nhân vật này), không phải clip chung retarget từ rig v4 nam cũ. */
  own?: boolean;
  /**
   * Mốc đổi kiếm trong clip (giây ở nhịp 1, clip riêng Kiếm tu `cue_enter`/`cue_win`, `KT_SWORD_CUES` của pipeline): clip bắt đầu với kiếm ở chỗ ngược lại,
   * tới mốc thì kiếm sang tay (`swordDrawn` true: rút) hoặc lên lưng (false: tra).
   */
  swordAt?: number;
  swordDrawn?: boolean;
  /**
   * Clip xoay tại chỗ (T3 `move_turn_l/r`): số độ đã bỏ khỏi gốc khi dựng (+ = trái). Clip phát tại chỗ không quay thân; nơi phát muốn xoay thì tự quay gốc
   * đúng chừng này (chưa dùng trong game, xem `docs/handbook/chr-v4.md` mục "Clip riêng T3").
   */
  turn?: number;
}
const CLIPS_BY = { m: CLIP_INFO.clips.nam, f: CLIP_INFO.clips.nu, lt: CLIP_INFO.clips.lt, lp: CLIP_INFO.clips.lp, ltlp: CLIP_INFO.clips.ltlp, flp: CLIP_INFO.clips.nulp } as unknown as Record<V4Key, Record<string, ClipMeta>>;
/** Số đo clip theo giới (hitAt, refSpeed, số bước chân). */
export const clipsOf = (g: V4Key): Record<string, ClipMeta> => CLIPS_BY[g];
export const CLIPS = CLIPS_BY.m;

/**
 * Trạng thái nền → clip Tripo (tên chung của mọi thư viện; clip riêng của model mang cùng tên). Đứng nghỉ `base_idle` (Kiếm tu nam/nữ từ T2 08/12): thư viện
 * không có (Lâm Thồn) thì `clipMapOf` lùi về thế thủ. Nhảy/bay/thiền/niệm chú không có clip Tripo (game idle không vào các trạng thái đó): lùi về đứng / thủ thế (`states.ts` FALLBACK).
 */
export const V4_CLIP_MAP: ClipMap = {
  idle: BASE_IDLE,
  combatIdle: BASE_GUARD,
  walk: 'base_walk',
  run: 'base_run',
  // T3 (08/12): chạy lùi / chạy ngang giữ mặt về mục tiêu bằng clip riêng Kiếm tu; thư viện thiếu (Lâm Thồn) thì `states.ts` FALLBACK lùi về `run`
  // (chạy lùi = clip chạy phát ngược, #C69)
  back: DIR_LOCO_CLIPS.back,
  strafeL: DIR_LOCO_CLIPS.strafeL,
  strafeR: DIR_LOCO_CLIPS.strafeR,
  hit: 'react_hit',
  death: 'react_death',
  dash: DASH_CLIP,
  attack: 'atk_old_1',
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
  /** Động tác `perform` (ba đòn thường từ clip Tripo); null nếu model không có rig người. */
  moves: MoveLibrary | null;
  sword: SwordSocketDef | null;
  mat: THREE.MeshStandardNodeMaterial[];
  /** Model Kiếm tu (nam/nữ): lò xo cổ/lưng `KT_OVERLAP`, lao thân vào đòn thường, đổ thân khinh công. Lâm Thồn: false (lò xo `LT_OVERLAP`). */
  kiem: boolean;
}

/**
 * Clip đòn thường (động tác `perform`) của một id trong `BASIC_MOVES`: clip Tripo riêng `atk_*` (soạn ở nhịp thật, khung trúng ≈ `BASIC_HIT` ở nhịp 1)
 * phát NGUYÊN clip ở nhịp 1; model thiếu clip riêng (Lâm Thồn) lùi clip đòn cũ `atk_old_*` (`BASIC_FALLBACK`) cắt + phát nhanh `V4_ATK_RATE` để khung
 * trúng rơi đúng `BASIC_HIT`. Trả clip nguồn đã chọn (`src`) để test/Diễn Võ biết đường nào được dùng.
 */
export function basicMoveClip(
  base: ReadonlyMap<string, THREE.AnimationClip>,
  CL: Record<string, ClipMeta>,
  id: string,
): { clip: THREE.AnimationClip; src: string; rate: number } | null {
  const own = BASIC_MOVES[id];
  if (!own) return null;
  const ownSrc = base.get(own);
  if (ownSrc && CL[own]?.hitAt !== undefined) {
    const clip = ownSrc.clone();
    clip.name = `move_${id}`;
    return { clip, src: own, rate: 1 };
  }
  const fb = BASIC_FALLBACK[own];
  const src = fb ? base.get(fb) : undefined;
  const hitAt = fb ? CL[fb]?.hitAt : undefined;
  if (!fb || !src || hitAt === undefined) return null;
  return { clip: basicAttackClip(src, `move_${id}`, hitAt, BASIC_HIT, V4_ATK_RATE), src: fb, rate: V4_ATK_RATE };
}

/** Ba đòn thường (`basicMoveClip`: clip Tripo riêng `atk_*` nhịp 1, hoặc `atk_old_*` cắt + đổi nhịp), giữ cùng mốc trúng `BASIC_HIT` với dữ liệu. */
export function basicMoves(base: ReadonlyMap<string, THREE.AnimationClip>, CL: Record<string, ClipMeta>, rig: IkRig): Map<string, MoveClips> {
  const out = new Map<string, MoveClips>();
  for (const id of Object.keys(BASIC_MOVES)) {
    const m = basicMoveClip(base, CL, id);
    if (!m) continue;
    out.set(id, moveOfClip({ id, duration: m.clip.duration, hit: [BASIC_HIT, BASIC_HIT + 0.16] }, m.clip, rig));
  }
  return out;
}

/** Tốc độ tham chiếu (tỉ lệ model) của clip chạy lùi / ngang riêng mà thư viện có (T3), theo trạng thái; null nếu không có clip nào. */
export function dirLocoRefs(CL: Readonly<Record<string, ClipMeta>>): Partial<Record<CharState, number>> | null {
  let out: Partial<Record<CharState, number>> | null = null;
  for (const st of ['back', 'strafeL', 'strafeR'] as const) {
    const r = CL[DIR_LOCO_CLIPS[st]]?.refSpeed;
    if (r && r > 0.2) (out ??= {})[st] = r;
  }
  return out;
}

/**
 * Bảng trạng thái nền → clip của model: `V4_CLIP_MAP`; đứng nghỉ `base_idle` khi thư viện có, không thì thế thủ `base_guard` (thả clip `base_idle` vào
 * thư viện là đứng nghỉ tự đổi, không sửa code).
 */
export function clipMapOf(has: (name: string) => boolean): ClipMap {
  const map: ClipMap = { ...V4_CLIP_MAP };
  if (!has(BASE_IDLE)) map.idle = BASE_GUARD;
  return map;
}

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
  const clipMap = clipMapOf((n) => base.has(n));
  const clips: THREE.AnimationClip[] = [...base.values()];
  const rig = IkRig.from(handle.scene);
  const moves = rig ? basicMoves(base, clipsOf(g), rig) : null;
  if (!rig) log.warn('model v4 thiếu xương người để dựng đòn thường');
  const sword = addSwordBone(handle.scene);
  if (!sword) log.warn('model v4 không gắn được xương kiếm, kiếm giữ trên lưng');
  const kiem = g === 'm' || g === 'lp' || g === 'f' || g === 'flp';
  return { handle, lib, g, height, bounds, clips, clipMap, moves, sword, mat: mats, kiem };
}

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
  /**
   * Lò xo cổ/lưng trên (S2, #C62; tay áo/vạt bỏ ở #C65: xương Twist 0 trọng số da): `KT_OVERLAP` cho Kiếm tu, `LT_OVERLAP` cho Lâm Thồn. Lớp code độc lập
   * với clip, luôn bật (trước đây đi sau cờ `?animx`, mặc định bật; cờ đã gỡ 07/12).
   */
  private readonly spring: OverlapSecondary;
  /** Model Kiếm tu: lao thân vào đòn thường + đổ thân khinh công (`ktBody.ts`). */
  private readonly kiem: boolean;
  /** Lớp thân bằng code của đòn thường đang phát (lao tới, `lungeBody`). */
  private body: { fn: (u: number) => BodyOffset; u: number; end: number } | null = null;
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
  private readonly scaleK: number;

  /** Mốc đổi kiếm của clip đang phát (`ClipMeta.swordAt`): đồng hồ `t` theo nhịp phát; null = không chờ. */
  private swordCue: { t: number; rate: number; at: number; drawn: boolean } | null = null;

  constructor(
    o: SkinnedOpts,
    steps: number,
    sword: SwordSocketDef | null,
    blade: BladeMount | null,
    kiem: boolean,
    /** Số đo clip của thư viện model này (`clipsOf`): mốc đổi kiếm `swordAt`. */
    private readonly meta: Readonly<Record<string, ClipMeta>> = {},
  ) {
    super(o, steps, sword, blade);
    this.scaleK = o.scale ?? 1;
    this.kiem = kiem;
    // #C65: dựng lại ma trận (độ trễ cổ/lưng lên lưới cả lúc đứng ra chiêu, không chỉ khi độ đổ khinh công dựng lại).
    this.spring = new OverlapSecondary(this.rig, kiem ? KT_OVERLAP : LT_OVERLAP, true);
    // #C72: lớp đổ theo hướng chạy cho mọi model (Lâm Thồn không có độ đổ khinh công, chỉ chỉnh khi chạy lùi/ngang)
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

  /** Đòn thường Kiếm tu: thân lao tới vào đòn (lớp thân `lungeBody`), tính từ lúc bắt đầu động tác (kể cả `delay` chờ phát). */
  override perform(id: string, o?: PerformOpts): boolean {
    const ok = super.perform(id, o);
    // Chỉ khi đòn thật sự được xếp/phát (`perform` trả true cả khi đang bay/trên không mà không phát gì) và đồng hồ cùng mốc với clip: bắt đầu ở `from` (đòn đã phát dở, vd. `FX_LEAD`), chờ `delay`.
    const L = ok && this.kiem && o?.lunge !== false && this.performing(id) ? KT_LUNGE[id] : undefined;
    if (L !== undefined) this.body = { fn: (u) => lungeBody(u, BASIC_HIT, L), u: Math.max(0, o?.from ?? 0) - (o?.delay ?? 0), end: 0.9 };
    // đòn thường cắt clip vào sân/thắng: bỏ mốc đổi kiếm đang chờ (kiếm đã vào tay)
    if (this.performing(id)) this.swordCue = null;
    return ok;
  }

  /**
   * Clip chiêu / tuyệt chiêu / lướt (`playClip` của sân khấu): kiếm vào tay khi clip chiêu thật sự phát (trước đây động tác IK của chiêu làm việc này).
   * Clip có mốc đổi kiếm (`swordAt`: vào sân rút kiếm, thắng tra kiếm; plan docs/prompts/kiem-tu-anim.md mục 8 bước 3): kiếm bắt đầu ở chỗ ngược lại,
   * tới mốc thì đổi (`update`).
   */
  override playClip(name: string, rate = 1, o?: ClipOpts): boolean {
    const ok = super.playClip(name, rate, o);
    if (!ok) return ok;
    if (o?.cast) {
      this.engage();
      // clip chiêu thay đòn thường đang lao tới
      this.body = null;
    }
    const m = this.meta[name];
    this.swordCue = m?.swordAt !== undefined && m.swordDrawn !== undefined ? { t: 0, rate: Math.max(1e-3, rate), at: m.swordAt, drawn: m.swordDrawn } : null;
    if (this.swordCue) this.setSwordDrawn(!this.swordCue.drawn);
    return ok;
  }

  /** Chạy đồng hồ mốc đổi kiếm của clip đang phát; chết thì bỏ. */
  private tickSwordCue(dt: number, a: AnimState): void {
    const c = this.swordCue;
    if (!c) return;
    if (a.dead) {
      this.swordCue = null;
      return;
    }
    c.t += dt * c.rate;
    if (c.t < c.at) return;
    this.swordCue = null;
    this.setSwordDrawn(c.drawn);
  }

  protected override postPose(dt: number, a: AnimState): void {
    super.postPose(dt, a);
    const o = this.spring;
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
    const o = this.spring;
    const live = this.lodLevel === 0 && this.inner.visible;
    let max = 0;
    for (const d of this.kiem ? KT_OVERLAP : LT_OVERLAP) max = Math.max(max, d.max);
    const pk = live ? o.peak() * o.strength : 0;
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
   * Tắt khi chết / LOD xa. Không cấp phát.
   */
  private aimChestLayer(ik: IkRig | null, a: AnimState): void {
    this.chestRad = 0;
    if (!ik || a.dead || this.lodLevel !== 0 || !Number.isFinite(this.chestY0) || !ANIM_LAYERS.chest) return;
    const w = this.chestAimW;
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
    if (this.kiem) this.inner.position.y = 0;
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
   * Lớp thân (`ktBody.ts`): xoay cả người, bật lùi, nâng thân theo clip chiêu; khinh công đổ thân trên khi chạy (xương eo/sống). Chỉ lệch hình trong `inner`/xương
   * (x/z/rotation.y của `inner` được `SkinnedCharacter.update` dựng lại mỗi khung nên cộng thẳng là đủ; position.y của người hai chân thì tự quản; rotation.x/z là độ nghiêng theo dốc của `SkinnedCharacter`, không ghi đè).
   */
  private applyBody(dt: number, a: AnimState): void {
    const kt = this.kiem;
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
      b.u += dt;
      if (b.u >= b.end) this.body = null;
      // lớp `body` tắt (phòng tập, DV2-2b): đồng hồ lớp thân vẫn chạy, không lệch hình
      else if (ANIM_LAYERS.body) o = b.fn(b.u);
    }
    // Khinh công (#C59, chỉ Kiếm tu): đổ thêm `ANIM_BODY.runLean` về trước theo hông khi ở trạng thái `run`, tắt khi có lớp thân (đòn thường lao tới, chiêu xoay…).
    const run01 = RUN_LIKE.has(this.state) ? Math.min(1, a.speed / 5) : 0;
    let lz = kt ? runBody(this.state === 'run' && !b ? run01 : 0).lean : 0;
    let lx = 0;
    // #C72: đổ theo HƯỚNG CHẠY so với ngực (`runLean`): chạy lùi gần đứng thẳng / ngả nhẹ ra sau, chạy ngang chỉ nghiêng nhẹ; chạy thẳng giữ nguyên.
    // Giữ cả lúc đòn thường lao tới / clip chiêu chồng lên (độ đổ đo trên pose nền đã gồm clip chồng, nên thân vẫn đứng thẳng khi vừa lùi vừa chém;
    // chạy thẳng thì `runLean` không đụng tới), tắt ở chiêu có lớp thân khác (xoay, nảy).
    this.measureTorso(dt);
    if (run01 > 0 && this.torso.ok) {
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
    super.update(dt, a);
    if (ik) {
      const L0 = this.leanBones[0];
      if (!L0 || !L0.bone.quaternion.equals(L0.out)) this.chestY0 = ik.chestYaw();
    }
    this.applyBody(dt, a);
    this.aimChestLayer(ik, a);
    this.tickSwordCue(dt, a);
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
    const runMeta = CL[t.clipMap.run ?? 'base_run'] ?? CL.base_run!; // số đo của clip chạy ĐANG dùng (một model đổi clip chạy thì có refSpeed riêng)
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
        // đứng nghỉ phát nhịp gốc (`base_idle` Kiếm tu; thế thủ `base_guard` khi thư viện không có `base_idle`, vd. Lâm Thồn; clip đứng chung cũ của Tripo phát ×1,4 đã gỡ 08/12)
        rates: { idle: 1 } as Partial<Record<CharState, number>>,
        performs: t.moves ?? undefined,
        maxLocoScale: 2.2,
        sink: false,
        ground: 'biped',
        crispLoco: true,
      },
      runMeta.steps ?? 8,
      t.sword,
      blade,
      t.kiem,
      CL,
    );
    // Clip đi có số đo riêng (trước đây đi bị phát theo refSpeed của clip chạy: chân đi lướt chậm gấp 2,6 lần).
    const walkMeta = CL[t.clipMap.walk ?? 'base_walk'];
    if (walkMeta?.refSpeed) player.addClips([], {}, { walk: walkMeta.refSpeed }, [], false);
    // T3: clip chạy lùi / ngang riêng có tốc độ gốc riêng (đo từ dịch Hip nguồn trước khi khóa gốc); thiếu clip thì trạng thái lùi về `run` và nhịp theo clip chạy
    const dirRef = dirLocoRefs(CL);
    if (dirRef) player.addClips([], {}, dirRef, [], false);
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
