// Nhân vật v4 (Tripo, `?chr=v4`): hai model Tripo 78 xương do người dùng sinh (nam `chr_v4_nam`, nữ `chr_v4_nu`) + thư viện clip chung `anim_tripo_v4`.
// Dựng bằng cùng bộ máy với người chơi dạng `SkinnedPlayer` (clip nền theo `ClipMap`, động tác chiêu IK qua `withPoses`, kiếm lưng/tay, vệt kiếm), chỉ khác:
//  - clip nền (đứng, thủ thế, đi, chạy, nhảy, bay, thiền, trúng đòn, chết, lướt) lấy từ clip Tripo;
//  - ba đòn thường của kiếm tu (`phi_kiem`, `_2`, `_3`) dùng clip Tripo `attack`/`attack_2`/`attack_3` đã cắt + đổi nhịp cho khung trúng rơi đúng `hitAt` của dữ liệu chiêu;
//  - chiêu khác (kể cả giọng công pháp khác) vẫn là pose IK của K-5 (xương Tripo đã có trong bảng tên của `IkRig`);
//  - trang phục/nhuộm v3 chưa áp: một bộ y phục theo texture gốc.
// Quy trình đưa clip mới vào: docs/handbook/chr-v4.md.
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { APPEARANCE, DYE, SWORD_MODEL_DEFAULT } from '@dtl/content';
import type { PoseDef } from '@dtl/shared';
import { type AssetCache, type AssetHandle, assets } from '../core/assets';
import { adoptGltfMaterials, cloneWorldMaterial, rimLight, toonBands } from '../../render/materials/world';
import { markVfxMask } from '../../render/post';
import { FLAGS } from '../../base/flags';
import { logger } from '../../base/log';
import { IkRig, maskClip } from './ikpose';
import { libraryClips, type PoseClips, type PoseLibrary, withPoses } from './poseLib';
import { type PlayerLook, PlayerSkins, SkinnedPlayer } from './playerSkins';
import { applyV4Dye } from './v4Dye';
import { v3DyeColors } from './v3Dye';
import type { SkinnedOpts } from './skinned';
import type { AnimState } from './view';
import { Humanoid } from '../core/models';
import { type SwordSocketDef, partExtras } from './sword';
import { SWORD_METALNESS, SWORD_ROUGHNESS, SWORD_TINT, type BladeMount, type OldSwordSpan, type SwordTemplate, swordTemplateOf } from './swordModel';
import type { CharState, ClipMap } from './states';
import type { CharacterView } from './view';
import CLIP_INFO from './tripoV4Clips.json';

const log = logger('models');

/** Khóa người chơi v4: nam, nữ, và `lt` = Lâm Thồn (hướng Tuyệt Thức Kiếm Tu; model + thư viện clip riêng, không có bộ trang phục). */
export type V4Key = 'm' | 'f' | 'lt';
export const V4_MODELS = { m: 'chr_v4_nam', f: 'chr_v4_nu', lt: 'chr_lam_thon' } as const;
/**
 * Bộ trang bị (id trong sets.json) -> tên bộ v4. Model của bộ = `chr_v4_<tên>_<nam|nu>` (thả `chr_v4_<tên>_<nam|nu>/tripo/rig_v02.glb` rồi chạy pipeline `chr-v4`).
 * `de_tu` là model gốc `V4_MODELS` (không đổi tên asset). Bộ KHÔNG có trong bảng, hoặc có trong bảng nhưng asset chưa có trong manifest, dùng áo gốc (de_tu).
 * Không mặc bộ nào = de_tu.
 */
export const V4_OWN_SETS: Readonly<Record<string, string>> = {
  set_de_tu: 'de_tu',
  set_huyen_giap: 'huyen_giap',
  set_dan_tam: 'dan_tam',
  set_kinh_quang: 'kinh_quang',
  set_liet_mach: 'liet_mach',
  set_tinh_khuyet: 'tinh_khuyet',
  set_co_thanh: 'co_thanh',
  set_dia_giap: 'dia_long',
  set_van_kinh: 'van_kinh',
  set_luu_ly: 'luu_ly',
  set_phuc_mach: 'phuc_mach',
  set_than_tang: 'than_tang',
};
/** Bộ khởi đầu: model gốc; chỉ bộ này nhuộm được (một kênh áo). */
export const V4_BASE_SET = 'de_tu';
export const V4_SET_NAMES: readonly string[] = [...new Set(Object.values(V4_OWN_SETS))];

/** Tên asset model v4 theo giới và bộ (chưa kiểm có trong manifest). */
export function v4AssetOf(g: V4Key, set?: string): string {
  if (g === 'lt') return V4_MODELS.lt;
  const stem = set ? V4_OWN_SETS[set] : V4_BASE_SET;
  if (!stem || stem === V4_BASE_SET) return V4_MODELS[g];
  return `chr_v4_${stem}_${g === 'f' ? 'nu' : 'nam'}`;
}

/** Asset v4 dùng thật cho (giới, bộ): asset của bộ nếu `has` báo có, không thì áo gốc. */
export function v4ResolveAsset(g: V4Key, set: string | undefined, has: (id: string) => boolean | undefined): string {
  const id = v4AssetOf(g, set);
  return id === V4_MODELS[g] || has(id) ? id : V4_MODELS[g];
}

/** Bộ đang mặc có model v4 đúng bộ chưa (không mặc bộ = de_tu = có). Tủ đồ dùng để hiện ghi chú "đang dựng". */
export function v4HasSetModel(set: string | undefined, has: (id: string) => boolean | undefined): boolean {
  if (!set) return true;
  return v4ResolveAsset('m', set, has) !== V4_MODELS.m || V4_OWN_SETS[set] === V4_BASE_SET;
}

/** Thư viện clip riêng từng giới (khung quay xương nam/nữ khác nhau nên không dùng chéo). */
export const V4_LIBS = { m: 'anim_tripo_v4_nam', f: 'anim_tripo_v4_nu', lt: 'anim_tripo_lt' } as const;
/** Chiều cao hiển thị (m) theo giới: model gốc cao ~0,98 nên `SkinnedCharacter` phóng theo tỉ lệ này. */
export const V4_HEIGHT = { m: 1.78, f: 1.68, lt: 1.78 } as const;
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
const CLIPS_BY = { m: CLIP_INFO.clips.nam, f: CLIP_INFO.clips.nu, lt: CLIP_INFO.clips.lt } as unknown as Record<V4Key, Record<string, ClipMeta>>;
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
    rimLight(m);
    if (FLAGS.da) {
      toonBands(m);
      markVfxMask(m);
    }
  }
  const box = new THREE.Box3();
  handle.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    // Lưới Tripo gồm nhiều mảnh tách đỉnh: vỏ viền mực dùng pháp tuyến hàn (inkHull.ts) để không lọt viền vào thân.
    if (m.isSkinnedMesh) m.userData.inkWeld = true;
    if (!m.isMesh || (o.userData.lod ?? 0) > 0) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!);
  });
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.4, 0, -0.3), new THREE.Vector3(0.4, 0.98, 0.3));
  const height = box.max.y;
  handle.scene.userData.v4Height = height;
  const bounds = new THREE.Sphere(new THREE.Vector3(0, height * 0.5, 0), height * 1.2);

  const base = new Map<string, THREE.AnimationClip>();
  for (const c of lib.animations) base.set(c.name, c);
  const CL = clipsOf(g);

  const extra = withPoses(handle.scene, V4_CLIP_MAP);
  const poses = extra.poses ?? null;
  const clipMap: ClipMap = { ...extra.clipMap };
  const clips: THREE.AnimationClip[] = [...base.values()];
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
      rig.reset();
    }
  } else log.warn('model v4 thiếu xương người để dựng động tác chiêu');
  const sword = addSwordBone(handle.scene);
  if (!sword) log.warn('model v4 không gắn được xương kiếm, kiếm giữ trên lưng');
  return { handle, lib, g, height, bounds, clips, clipMap, poses, sword, mat: mats };
}

const CURL_AXIS = new THREE.Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2);
const CURL_FINGER = 0.9;
const CURL_THUMB = 0.5;

/**
 * Người chơi v4: bàn tay Tripo luôn xòe (clip không có kênh ngón), nên khi kiếm ở tay thì nắm các ngón tay phải quanh chuôi
 * (quay quanh trục hàng khớp ngón, cùng trục với hướng mũi kiếm trong `addSwordBone`).
 */
class TripoV4Player extends SkinnedPlayer {
  private fingers: Array<{ bone: THREE.Object3D; rest: THREE.Quaternion; angle: number }> = [];
  private curled = false;

  constructor(o: SkinnedOpts, steps: number, sword: SwordSocketDef | null, blade: BladeMount | null) {
    super(o, steps, sword, null, blade);
    for (const f of ['Index', 'Mid', 'Ring', 'Pinky', 'Thumb'])
      for (let i = 1; i <= 3; i++) {
        const bone = this.rig.getObjectByName(`R_${f}${i}`);
        if (bone) this.fingers.push({ bone, rest: bone.quaternion.clone(), angle: f === 'Thumb' ? CURL_THUMB : CURL_FINGER });
      }
  }

  override update(dt: number, a: AnimState): void {
    super.update(dt, a);
    const want = this.swordDrawn && !this.brawler;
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
  private dyed = new Map<string, THREE.MeshStandardNodeMaterial>();
  private swords = new Map<string, SwordTemplate | 'loading' | 'failed'>();
  private disposed = false;

  constructor(private cache: AssetCache = assets) {}

  private static gOf(g: string): V4Key {
    return g === 'f' ? 'f' : g === 'lt' ? 'lt' : 'm';
  }

  /** Asset model dùng thật cho (giới, bộ): bộ chưa có model hoặc model nạp lỗi -> áo gốc. */
  assetOf(g: V4Key, set?: string): string {
    const id = v4ResolveAsset(g, set, (a) => this.cache.has(a));
    return this.tpl.get(id) === 'failed' ? V4_MODELS[g] : id;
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

  private sword(id: string): SwordTemplate | null {
    const cur = this.swords.get(id);
    if (cur) return typeof cur === 'string' ? null : cur;
    this.swords.set(id, 'loading');
    this.cache.acquire(id, { priority: 20 }).then(
      (h) => {
        const tpl = this.disposed ? null : swordTemplateOf(h.scene, partExtras(h.scene), () => h.release());
        if (!tpl) {
          h.release();
          this.swords.set(id, 'failed');
          return;
        }
        for (const m of adoptGltfMaterials(h.scene)) {
          m.metalness = SWORD_METALNESS;
          m.roughness = SWORD_ROUGHNESS;
          const tint = SWORD_TINT[id];
          if (tint) m.color.setRGB(tint[0], tint[1], tint[2]);
        }
        this.swords.set(id, tpl);
      },
      () => this.swords.set(id, 'failed'),
    );
    return null;
  }

  /** Model gốc của giới này nạp lỗi (cả đường lùi cũng hỏng) -> bên ngoài rơi về v3. */
  failed(g: string): boolean {
    return this.tpl.get(V4_MODELS[TripoV4Players.gOf(g)]) === 'failed';
  }

  pending(g: string, w?: string, set?: string): boolean {
    const k = TripoV4Players.gOf(g);
    this.get(k, this.assetOf(k, set));
    this.sword(w ?? SWORD_MODEL_DEFAULT);
    return this.tpl.get(this.assetOf(k, set)) === 'loading' || this.swords.get(w ?? SWORD_MODEL_DEFAULT) === 'loading';
  }

  /** Vật liệu nhuộm `hex` của vật liệu mẫu `src` (bản sao riêng, dùng chung giữa mọi người cùng màu). */
  private dyedMaterial(id: string, src: THREE.MeshStandardNodeMaterial, idx: number, hex: string): THREE.MeshStandardNodeMaterial {
    const key = `${id}/${idx}/${hex.toLowerCase()}`;
    let m = this.dyed.get(key);
    if (!m) {
      m = applyV4Dye(cloneWorldMaterial(src), hex);
      if (FLAGS.da) markVfxMask(m);
      this.dyed.set(key, m);
    }
    return m;
  }

  create(g: string, w?: string, set?: string, dyeHex?: string | null): CharacterView | null {
    const k = TripoV4Players.gOf(g);
    const id = this.assetOf(k, set);
    const t = this.get(k, id);
    if (!t) return null;
    const scene = cloneSkinned(t.handle.scene);
    // Chỉ model khởi đầu nhuộm được (một kênh áo, mặt nạ theo màu texel); bộ khác giữ màu gốc.
    if (dyeHex && id === V4_MODELS[k])
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        const idx = t.mat.indexOf(mesh.material as THREE.MeshStandardNodeMaterial);
        if (idx >= 0) mesh.material = this.dyedMaterial(id, t.mat[idx]!, idx, dyeHex);
      });
    const worldH = V4_HEIGHT[k];
    const scale = worldH / t.height;
    const swordId = this.swords.get(w ?? SWORD_MODEL_DEFAULT) && typeof this.swords.get(w ?? SWORD_MODEL_DEFAULT) === 'object' ? (w ?? SWORD_MODEL_DEFAULT) : SWORD_MODEL_DEFAULT;
    const st = this.sword(swordId);
    let blade: BladeMount | null = null;
    if (st && t.sword) {
      // Kiếm có độ dài mét thật; thân model nhỏ (cao ~0,98) rồi mới phóng lên `scale`, nên mesh phải thu về V4_BLADE_LEN / scale. `bladeScale` kẹp k ≥ 0,75: thu sẵn
      // vào lưới và số đo, để `old` đúng bằng độ dài lưỡi thu ⇒ k = 1.
      const pre = V4_BLADE_LEN / scale / st.info.len;
      const mesh = st.mesh.clone();
      // Thu về gốc xương kiếm: cả tỉ lệ lẫn độ lệch của node lưới trong asset kiếm (số đo `info` tính trong hệ đã gồm các phép này).
      mesh.scale.multiplyScalar(pre);
      mesh.position.multiplyScalar(pre);
      const info = { len: st.info.len * pre, grip: st.info.grip * pre, guard: st.info.guard * pre, bladeStart: st.info.bladeStart * pre };
      const old: OldSwordSpan = { minS: -info.grip, maxS: info.len - info.grip };
      blade = { mesh, info, old };
    }
    const meta = clipsOf(k).run!;
    const player = new TripoV4Player(
      {
        scene,
        clips: t.clips,
        clipMap: t.clipMap,
        height: t.height,
        scale,
        refSpeed: meta.refSpeed,
        bounds: t.bounds,
        rates: { idle: 1.4 } as Partial<Record<CharState, number>>,
        poses: t.poses ?? undefined,
        maxLocoScale: 2.2,
        sink: false,
        ground: 'biped',
      },
      clipsOf(k).run?.steps ?? 8,
      t.sword,
      blade,
    );
    return player;
  }

  dispose(): void {
    this.disposed = true;
    for (const m of this.dyed.values()) m.dispose();
    this.dyed.clear();
    for (const t of this.tpl.values()) {
      if (typeof t === 'string') continue;
      t.handle.release();
      t.lib.release();
    }
    this.tpl.clear();
    for (const s of this.swords.values()) if (typeof s === 'object') s.release();
    this.swords.clear();
  }
}

/**
 * `PlayerSkins` cho `?chr=v4`: người chơi (kể cả mình) dựng bằng model Tripo; NPC, bóng tâm ma, Nguyên Anh giữ đường cũ. Trong lúc nạp asset hiện model khối
 * (như đường v3) và `pending` báo để EntityManager dựng lại khi xong. Asset v4 lỗi thì rơi về đường v3.
 */
export class PlayerSkinsV4 extends PlayerSkins {
  private v4 = new TripoV4Players();

  override pending(look: PlayerLook): boolean {
    return this.v4.failed(look.g) ? super.pending(look) : this.v4.pending(look.g, look.w, look.set);
  }

  override create(look: PlayerLook): CharacterView {
    if (this.v4.failed(look.g)) return super.create(look);
    // Nhuộm một kênh áo (de_tu): tủ ngoại trang `tint.hex` hoặc màu đạo bào lúc tạo nhân vật, cùng quy tắc với v3 nhưng chỉ lấy kênh chính.
    const dye = v3DyeColors(look, DYE, APPEARANCE.defaultDye)?.main ?? null;
    return this.v4.create(look.g, look.w, look.set, dye) ?? new Humanoid({ robe: 0x3b6584, trim: 0x22364e, sword: true });
  }

  override dispose(): void {
    this.v4.dispose();
    super.dispose();
  }
}
