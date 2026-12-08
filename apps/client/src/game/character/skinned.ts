import { applyProportions, type BoneScale } from './hero';
import * as THREE from 'three/webgpu';
import { DEATH_DIR_TTL, DEATH_TURN_S, KNOCK_LIE_S, deathYawOffset, knockCancelled, knockRate } from './hitDir';
import { bodyClassOf, canCancel, HIT_FEEL, hitDirOf, hitsPassed, lungeOffset, type MonsterDef, type SkillTiming } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import { tmBossMarkPlace } from '../../render/style/thuymac/bossRead';
import { HitReact, type HitOpts } from '../combat/hitreact';
import { ANIM_FX } from './animFx';
import { ANIM_LAYERS, type GaitFoot, type GaitPt, type GaitRead, type LabPose, type LayerRead, putLayer } from './animLayers';
import { backRunOf, DIR_LOCO as DIR_LOCO_KNOB, FOOT_PIN, FootPin, IkRig, maskedPair, type PinFoot, slantOf } from './ikpose';
import { RagRig } from './ragdollRig';
import type { MoveClips, MoveLibrary } from './moveLib';
import { type SpringDef, type SpringParams, SpringBones } from './spring';
import { animStep, baseState, type CharState, type ClipMap, clipFor, LOCO_STATES, locomotionScale, MOVE_MIN } from './states';
import { releaseRenderObjects } from '../../render/renderObjectRelease';
import { type AnimState, type BossMoveKind, type CharacterView, type ClipOpts, type LabAnimPort, type MonsterView, type PerformOpts, type SkillEvent } from './view';

export interface SkinnedOpts {
  /** Bản sao riêng của asset (có bộ xương riêng). `SkinnedCharacter` sở hữu skeleton của nó. */
  scene: THREE.Object3D;
  /** Clip dùng chung với bản gốc (không sửa). */
  clips: readonly THREE.AnimationClip[];
  clipMap: ClipMap;
  /** Chiều cao asset ở scale 1 (m). */
  height: number;
  scale?: number;
  /** Tốc độ (m/s, ở scale 1) mà clip chạy phát 1× thì chân không trượt. */
  refSpeed: number;
  /** Ngưỡng khoảng cách (m) đổi LOD1, LOD2. */
  lodDist?: [number, number];
  /**
   * Khung cầu (hệ của `scene`, scale 1) đủ rộng cho mọi tư thế, để cắt theo frustum mà không cắt mất
   * chân/đầu khi đang chạy. Bỏ trống thì không cắt theo frustum.
   */
  bounds?: THREE.Sphere;
  /** Tốc độ phát riêng theo trạng thái (vd. idle dài quá thì phát nhanh hơn, đòn dài hơn GCD thì rút). Mặc định 1. */
  rates?: Partial<Record<CharState, number>>;
  /**
   * Trần hệ số phát clip di chuyển. Clip chạy chậm hơn tốc độ thật nhiều thì phát đúng tỉ lệ sẽ giật cục;
   * chấp nhận chân trượt một chút thay vì vậy. Mặc định theo `locomotionScale` (2,6).
   */
  maxLocoScale?: number;
  /**
   * Người chơi (#C54): tốc độ chỉ lướt qua băng đi khi bấm/thả phím thì vào thẳng chạy/đứng (không chen nhịp `walk`), và dừng thì trộn ngắn
   * `STOP_FADE` với chân hãm nhịp. Tốc độ phải là đường làm mượt liên tục (người chơi); quái nhận tốc độ theo gói mạng nên để mặc định false.
   */
  crispLoco?: boolean;
  /** Xác chìm xuống đất sau khi chết (quái: có; người chơi nằm chờ hồi sinh: không). Mặc định true. */
  sink?: boolean;
  /** Động tác `perform` (đòn thường người chơi: clip Tripo cắt nhịp, `moveLib.ts`); có thư viện này thì model chồng clip theo phần thân (#C58). */
  performs?: MoveLibrary;
  /** Xương lò xo (vạt áo, M3-10): mô phỏng ở LOD0 khi trong khung nhìn. */
  springs?: readonly SpringDef[];
  /** Tự lấy mọi xương `dtl_o_*` của cây xương làm lò xo (quái có cánh/vạt dựng bằng chr_v3.py; không cần khai `springs`). */
  autoSprings?: boolean;
  /** Tham số lò xo (mặc định `SKIRT_SPRING` của spring.ts). */
  springParams?: SpringParams;
  /**
   * Bám địa hình (P2-E3): `biped` = IK chân hai đốt + hạ hông ở LOD0 (rig tên Mixamo); `quad` = nghiêng thân theo dốc.
   * Bỏ trống = không bám.
   */
  ground?: 'biped' | 'quad';
}

/** Tốc độ (1/giây) làm mượt chỉnh chân/hông và nghiêng thân theo dốc. */
const GROUND_RATE = 14;
const TILT_RATE = 8;
/** Nghiêng thân thú bốn chân tối đa (rad) và nửa chiều dài/rộng thân (m, scale 1) dùng đo dốc. */
const TILT_MAX = 0.45;
const QUAD_HALF_LEN = 0.6;
const QUAD_HALF_WID = 0.3;

const _footR = new THREE.Vector3();
const _footL = new THREE.Vector3();

/** Thời gian chuyển giữa các trạng thái nền (giây). */
const FADE_BASE = 0.22;
/** Vào đòn một lần (tấn công, trúng đòn) nhanh để thấy ngay. */
const FADE_IN_SHOT = 0.07;
/**
 * Quái đánh xong thì server cho đuổi tiếp ngay, trong khi clip đòn ở client còn dài: thân trôi đi trong tư thế đánh, chân không bước.
 * Đo 28/11 (`pnpm shots xuong --only mons`): lúc clip `attack` còn trội, thân đi 3,4 đến 6,2 m/s mà chân trụ trôi theo 51 đến 96% tốc độ đó.
 * Đi nhanh hơn `GLIDE_SPEED` (m/s) liên tục `GLIDE_HOLD` giây thì nhả clip đòn (mờ ra như lúc hết clip) để clip chạy lên thay.
 * Không áp cho đòn lớn của boss (lao, nhảy là có chủ ý) và không áp cho người chơi.
 */
const GLIDE_SPEED = 1.5;
const GLIDE_HOLD = 0.25;
/**
 * Thời gian (giây) đòn LỚN của boss (`bossMove`: slam, sweep) mờ vào. Xưởng animation của phòng thử đổi được trong phiên để so (không lưu).
 * Đo 28/11 (`pnpm shots xuong --only bossfade`, 4 boss, 9 lần vào đòn mỗi mức): 0,07 s → khớp xoay nhanh nhất 5951°/s (đang niệm chuyển sang đập),
 * bước nhảy trọng số 0,24 mỗi lần cập nhật xương; 0,14 s → 2514°/s và 0,12; 0,20 s → 2155°/s và 0,11. Boss ở tầm camera chỉ cập nhật xương 30 Hz
 * nên 0,07 s chỉ là hai bước. Chọn 0,14: đòn lớn có nhịp báo trước dài, và thời điểm chạm không đổi (chỉ trộn, không dời đồng hồ clip).
 */
export const SKIN_TUNE = {
  moveFade: 0.14,
  /** Thời gian (giây) chuyển giữa các trạng thái nền (đứng ↔ đi ↔ chạy, hết đòn → nền). Mặc định `FADE_BASE`; xưởng animation (`bossscan --ab 1`) đổi trong phiên để so. */
  baseFade: FADE_BASE,
};
/**
 * Dừng (di chuyển → đứng): trộn ngắn hơn `FADE_BASE` và clip chạy đang tắt dần phát chậm lại còn `STOP_LEG_RATE` lần nhịp cũ, để chân không còn
 * "chạy tiếp" 0,2 s sau khi thân đã đứng (#C54, đo ở harness locomotion: dừng → đứng hẳn 13–14 khung 60 Hz trước đây).
 */
const STOP_FADE = 0.12;
const STOP_LEG_RATE = 0.3;
/** Về lại nền trước khi clip một lần hết. */
const FADE_OUT_SHOT = 0.16;
const FADE_DEATH = 0.12;
/** Tốc độ phát idle khi đang giao chiến mà asset không có clip thủ riêng. */
const COMBAT_IDLE_RATE = 1.35;
const SINK_AFTER = 1.8;
const SINK_RATE = 0.45;
/** Động tác chiêu: vào nhanh, về nền mềm hơn; bị hủy (bay lên, chết) thì tắt trong khoảng này. */
const PERFORM_IN = 0.07;
const PERFORM_OUT = 0.16;
const PERFORM_CANCEL = 0.1;
/** Tốc độ (1/giây) thân dưới chuyển giữa theo pose (đứng yên) và theo clip chạy. */
const STILL_RATE = 7;
/**
 * Clip một lần của người chơi (chiêu, tuyệt chiêu, vào sân, thắng, trúng đòn) chồng theo PHẦN THÂN lên nền (#C58): thân trên theo clip,
 * thân dưới theo clip khi đứng yên và theo clip chạy khi đang đi (`still`, như động tác chiêu). Trước đây clip phát toàn thân, thay hẳn nền:
 * chạy mà ra chiêu thì chân đứng hình trong tư thế ra chiêu, thân trượt 6 m/s suốt 0,3–2,8 s.
 * Trúng đòn lúc đang chạy: chỉ thân trên, ngắn (`HIT_LAYER_SEC`), không phát lại khi đang giật; đứng yên thì toàn thân nhưng cắt ngắn
 * (`HIT_STILL_SEC`: clip `react_hit` Tripo dài 2 s) và không phát lại trong `HIT_REARM` giây.
 */
const HIT_LAYER_SEC = 0.38;
const HIT_LAYER_RATE = 1.4;
const HIT_LAYER_IN = 0.05;
const HIT_LAYER_OUT = 0.16;
const HIT_LAYER_AMP = 0.85;
const HIT_STILL_SEC = 0.7;
const HIT_REARM = 0.25;
/** Clip không phải chiêu (vào sân, thắng, idle hiếm) nhường cho đi lại: đi liên tục chừng này giây thì mờ ra. */
const LAYER_YIELD_SEC = 0.12;

interface Layer {
  /** `cast`: clip chiêu (giữ thân trên khi chạy); `clip`: clip phụ (nhường khi đi); `hit`: giật trúng đòn thân trên. */
  kind: 'cast' | 'clip' | 'hit';
  name: string;
  upper: THREE.AnimationAction;
  lower: THREE.AnimationAction | null;
  age: number;
  left: number;
  fadeIn: number;
  fadeOut: number;
  amp: number;
  /** Độ mạnh lúc vào (nối từ lớp trước, không tụt về nền). */
  lead: number;
  still: number;
  env: number;
  /** Đã đi liên tục bao lâu (giây), cho `clip`. */
  moved: number;
}


/**
 * Trọng số action cho hệ số trộn b ∈ [0, 1] khi chồng lên nền có tổng trọng số 1. Mixer lấy trung bình có trọng số
 * (không cộng dồn) nên muốn được b phần pose thì trọng số pose phải là b / (1 − b).
 */
export function overlayWeight(b: number): number {
  if (b <= 0) return 0;
  return b >= 0.999 ? 1000 : b / (1 - b);
}

interface Perform {
  id: string;
  clips: MoveClips;
  upper: THREE.AnimationAction;
  lower: THREE.AnimationAction;
  /** Thời điểm trong clip (giây). */
  t: number;
  from: number;
  /** Phần thân dưới theo pose (1 = đứng yên). */
  still: number;
  /** Đang tắt vì bị hủy: độ mạnh còn lại. */
  cancel: number;
  /** Thời gian chiêu từ dữ liệu (K-4); thiếu thì động tác chạy hết, không phát sự kiện. */
  timing?: SkillTiming;
  skill: string;
  combo: number;
  /** Tầm lao người hiển thị (m). */
  reach: number;
  /** Số mốc `hitAt` đã phát sự kiện, và đã báo `recovery` chưa. */
  fired: number;
  recovered: boolean;
  /** Độ mạnh của động tác trước lúc nối đòn: vào thế từ đó, không tụt về nền giữa hai đòn liên hoàn. */
  lead: number;
}

/** Tầm lao người hiển thị có giới hạn: dù dữ liệu ghi lớn thế nào hình cũng không rời người quá chừng này (m). */
const LUNGE_MAX = 1.5;
/** Nằm sau khi ngã trước khi đứng dậy (giây) và thời gian tối thiểu nằm trước khi di chuyển kéo dậy sớm. */
const KNOCK_LIE = KNOCK_LIE_S;
/** Làm mờ về nền (giây) khi hủy ngã vì server báo di chuyển/ra chiêu: dưới 0,2 s theo yêu cầu. */
const KNOCK_CANCEL_FADE = 0.18;
/** Tốc độ phát clip tiếp đất (UAL) và nhịp nhảy: lấy đà phát 1,5×, tiếp đất 2,2× (≈0,6 s) và bị ngắt khi đi lại. */
const JUMP_START_RATE = 1.5;
const JUMP_LAND_RATE = 2.2;
/** Khoảng cách giữa hai lần idle xen kẽ của NPC (giây). */
const IDLE_GAP: [number, number] = [6, 14];
const GETUP_RATE = 1.3;
/** Trạng thái chạy theo hướng (T3): đủ clip riêng cả ba thì sân khấu cho thân nhìn mục tiêu khi chạy lùi/ngang (`hasDirLoco`). */
const DIR_LOCO = ['back', 'strafeL', 'strafeR'] as const;
/** Clip lướt hiển thị: phát nhanh clip chạy. */
const DASH_RATE = 2.2;
/** Clip trúng đòn có hướng (K-3) theo phía bị đánh. */
const HIT_CLIPS = { front: ['hit_front_1', 'hit_front_2'], back: ['hit_back'], left: ['hit_l'], right: ['hit_r'] } as const;

/**
 * Khoảng cập nhật mixer (giây): nhân vật của mình mỗi khung; LOD0 tối đa 60 Hz (màn 120 Hz không cần hơn cho người
 * khác); LOD1 12 Hz; LOD2 8 Hz; ngoài khung nhìn thì không cập nhật (gộp dt, vào lại khung nhìn thì bắt kịp một lần).
 * Bộ xương chỉ đổi khi mixer chạy nên CPU giảm theo. Đo 50 người ở sân: mixer là phần lớn nhất còn lại sau khi tách xương.
 */
export function mixerInterval(level: number, inView = true, self = false, dist = 0): number {
  if (self) return 0;
  if (!inView) return Infinity;
  // LOD0 ở giữa tầm (> MID_DIST) chỉ còn 30 Hz: người khác cách vài mét vẫn cần mượt, nhưng ở 10–22 m khác biệt giữa 30 và 60 Hz không thấy được (v3cpu).
  if (level <= 0) return dist > MID_DIST ? 1 / 30 : 1 / 60;
  if (level === 1) return 1 / 12;
  return 1 / 8;
}

const MIXER_SLACK = 0.0015;
/** Đến lượt chạy mixer: `acc` (dt gộp) đã đủ `interval`, dung sai 1,5 ms để jitter rAF không đẩy nhịp 30 Hz thành 20–30 Hz lẫn lộn. */
export function mixerDue(acc: number, interval: number): boolean {
  return acc > 0 && acc >= interval - MIXER_SLACK;
}
// số đọc dáng đi của phòng di chuyển (DV2-2c, `readGait`): đệm dùng lại, không cấp phát mỗi khung
const _gaitM = new THREE.Matrix4();
const _gaitV = new THREE.Vector3();
const _gaitS = new THREE.Vector3();
const _gaitQ = new THREE.Quaternion();
const _gaitA: GaitPt = { x: 0, y: 0, z: 0 };
const _gaitB: GaitPt = { x: 0, y: 0, z: 0 };
/** Trọng số hiệu dụng của một action đang chạy (0 nếu không có / không chạy). */
function gaitW(a: THREE.AnimationAction | undefined): number {
  return a && a.isRunning() ? a.getEffectiveWeight() : 0;
}
/** Chép trạng thái ghim + độ nhấc/đi tới của cổ chân theo clip (như `FootPin.debug()` của harness #C66–#C78). */
function gaitFoot(o: GaitFoot, f: PinFoot | undefined): void {
  o.locked = !!f?.locked;
  o.w = f?.w ?? 0;
  o.lift = f?.lift ?? 0;
  o.fwd = f?.fwd ?? 0;
}
/** Chép chỗ ghim của một chân vào số đọc của lớp vẽ kiểm tra (DV2-2b; không cấp phát). */
function pinMark(m: LabPose['pinR'], f: PinFoot | undefined): void {
  m.locked = !!f?.locked;
  m.x = f?.ax ?? 0;
  m.z = f?.az ?? 0;
  m.w = f?.locked ? f.w : 0;
}
/** Khoảng cách (m) từ đó LOD0 của người khác chỉ cập nhật mixer 30 Hz. */
export const MID_DIST = 9;
/** Pha khởi đầu của bộ đếm mixer, rải đều theo số thứ tự model để các model LOD1/LOD2 không cùng cập nhật một khung (giảm đỉnh p95). */
export function mixerPhase(n: number, interval: number): number {
  return ((n * 0.6180339887) % 1) * Math.min(interval, 1 / 12);
}

/** Thông tin nhìn của một khung (EntityManager tính theo camera, M3-9). */
interface ViewInfo {
  /** Khoảng cách tới camera (m). */
  dist: number;
  /** Khung cầu nằm trong frustum camera. */
  inView: boolean;
  /** Còn suất LOD0 (chỉ N thể gần camera nhất trong khung nhìn được LOD0). */
  allowLod0: boolean;
  /** Nhân vật của mình: luôn cập nhật mỗi khung. */
  self?: boolean;
  /** Mức LOD thấp nhất được dùng (N-7: model nhân vật nặng hết suất LOD1 thì 2); thiếu = 0. Model không có suất riêng bỏ qua. */
  minLod?: number;
}

/** Mức LOD theo khoảng cách camera; hết suất LOD0 thì tối thiểu LOD1; `minLod` ép thêm mức sàn (hết suất LOD1 của model nặng). */
export function lodLevel(d: number, lodDist: readonly [number, number], allowLod0: boolean, levels: number, minLod = 0): number {
  const want = d < lodDist[0] ? 0 : d < lodDist[1] ? 1 : 2;
  return Math.max(0, Math.min(Math.max(minLod, allowLod0 ? want : Math.max(1, want)), levels - 1));
}

interface Shot {
  state: CharState;
  action: THREE.AnimationAction;
  /** Thời gian còn lại (giây theo dt animation). */
  left: number;
  /** Đòn lớn của boss (`playMove`), không phải đòn thường. */
  move?: boolean;
  /** Đòn lớn: khung chạm (giây trong clip, 1×). Qua khung này thì phần thu đòn nhường cho đòn kế / đi lại (#C41). */
  impact?: number;
  /** Đòn lớn là cú đòn thường đã hẹn (`bossMove('strike')`, #C47): đặc chiêu (nện / quạt) được cắt ngang nó. */
  strike?: boolean;
  /** Hết thì nối sang clip này (ngã → đứng dậy). */
  next?: string;
  /** Đang nằm sau khi ngã: tuổi (giây) để kéo dậy sớm khi di chuyển. */
  lie?: number;
  /** Đang trong chuỗi ngã/đứng dậy (hủy khi server báo di chuyển/ra chiêu) và tốc độ phát clip đứng dậy. */
  knock?: boolean;
  upRate?: number;
  /** Quái: đã đi liên tục bao lâu (giây) trong lúc clip đòn thường còn phát (xem `GLIDE_HOLD`). */
  moving?: number;
}

/** Động tác đòn lớn của boss: clip trong GLB và thời điểm chạm (giây trong clip, ở tốc độ 1×). */
export interface BossMove {
  clip: string;
  impact: number;
}

/** Giới hạn tốc độ phát động tác đòn lớn để khớp lúc chạm: chậm/nhanh hơn nữa thì động tác trông sai. */
const MOVE_RATE_MIN = 0.6;
const MOVE_RATE_MAX = 1.5;
/** Phần lấy đà tối đa được bỏ khi vào clip muộn (`moveTiming`, #C47). */
const MOVE_LATE_MAX = 0.65;

/**
 * Tốc độ phát, thời gian chờ và điểm vào clip để khung `impact` của clip rơi đúng sau `delay` giây: ưu tiên phát ngay (đổi tốc độ
 * trong khoảng cho phép), còn dư thời gian thì chờ rồi mới phát; nhanh nhất vẫn không kịp thì vào clip muộn `from` giây (bỏ bớt phần lấy đà,
 * #C47: cú đớp 0,5 s của Ải Chủ / tinh anh phải trúng ở khung sát thương 0,3 s của `ActionSim`).
 */
export function moveTiming(impact: number, delay: number, late = true): { rate: number; wait: number; from: number } {
  const d = Math.max(delay, 1e-3);
  const rate = Math.min(MOVE_RATE_MAX, Math.max(MOVE_RATE_MIN, impact / d));
  // giữ ít nhất 35% phần lấy đà (vào quá muộn thì clip mờ thẳng vào tư thế chạm, không còn nhịp gồng); `late` false = không vào muộn (nện / quạt)
  const from = late ? Math.min(Math.max(0, impact - d * rate), impact * MOVE_LATE_MAX) : 0;
  const wait = delay - (impact - from) / rate;
  return { rate, wait: wait > 1e-6 ? wait : 0, from: from > 1e-6 ? from : 0 };
}

/**
 * Nhân vật có xương chạy bằng `AnimationMixer`. Máy trạng thái: nền (idle thường/thủ, đi/chạy theo tốc độ,
 * nhảy, bay, thiền, niệm chú, chết) crossfade với nhau; tấn công và trúng đòn là đòn một lần chồng lên rồi trả về.
 * Clip thiếu thì lùi theo `FALLBACK` (vd. sói không có clip đi → dùng clip chạy phát chậm).
 */
export class SkinnedCharacter implements CharacterView {
  root = new THREE.Group();
  /** Lớp trong: rung trúng đòn ghi vào đây để không đè vị trí root. */
  protected inner = new THREE.Group();
  /**
   * Cây xương, tách KHỎI cảnh (M3-9): xương ở hệ nhân vật, mesh có xương dùng `DetachedBindMode` nên vẫn theo `root`.
   * Ma trận xương chỉ tính lại khi mixer chạy (LOD0 mỗi khung, xa 15/10 Hz, ngoài khung nhìn thì không); đi lại chỉ
   * đổi ma trận của mesh. Mỗi lượt vẽ (cảnh chính, bóng) không còn duyệt ~60 xương của mỗi nhân vật.
   */
  readonly rig = new THREE.Group();
  readonly height: number;
  readonly hit: HitReact;
  readonly mixer: THREE.AnimationMixer;
  /** Xưởng animation của phòng thử (Diễn Võ Trường V2d): cổng soi mixer, xem `LabAnimPort`. Game không dùng. */
  private labHook: LabAnimPort['hook'] = { pre: null };
  /** Gốc của asset trong cảnh: xương đã tách (`detachRig`) nằm ở hệ của vật này. */
  private labSpace: THREE.Object3D | null = null;
  labAnim(): LabAnimPort {
    return {
      mixer: this.mixer,
      rig: this.rig,
      space: this.labSpace ?? undefined,
      clips: this.clips,
      hook: this.labHook,
      layers: (out) => this.readLayers(out),
      pose: (out) => this.readPose(out),
      gait: (out) => this.readGait(out),
    };
  }

  /**
   * Dáng đi cho phòng di chuyển (DV2-2c, chỉ phòng tập đọc): vị trí thế giới của cổ chân/chậu/đầu, độ duỗi chân, ghim theo clip, hạ hông, hướng
   * ngực (Spine02) / vai / đùi / lưỡi kiếm. Đọc ma trận xương đã có sau mọi lớp của khung, không tính lại lớp nào, không cấp phát.
   */
  protected readGait(out: GaitRead): GaitRead {
    const feet = this.feet;
    const sp = this.labSpace;
    const r = this.root.position;
    out.root.x = r.x;
    out.root.y = r.y;
    out.root.z = r.z;
    out.yaw = this.root.rotation.y;
    out.run = Math.max(gaitW(this.actions.get(this.map.run ?? 'run')), gaitW(this.actions.get('run')));
    // T3: clip chạy lùi / ngang riêng cũng là "chạy" cho số đo (trôi chân theo trục clip qua `FootPin.fwd`, độ đổ chia theo hướng)
    for (const st of DIR_LOCO) {
      const c = this.map[st];
      if (c) out.run = Math.max(out.run, gaitW(this.actions.get(c)));
    }
    out.walk = Math.max(gaitW(this.actions.get(this.map.walk ?? 'walk')), gaitW(this.actions.get('walk')));
    const b = feet?.bones;
    out.ok = !!(feet && sp && b?.footR && b.footL && b.hips && b.upLegR && b.upLegL && b.legR && b.legL);
    if (!out.ok || !feet || !sp || !b) return out;
    sp.updateWorldMatrix(true, false);
    const at = (bone: THREE.Object3D | null, o: GaitPt): GaitPt => {
      if (!bone) return o;
      _gaitV.setFromMatrixPosition(_gaitM.multiplyMatrices(sp.matrixWorld, bone.matrixWorld));
      o.x = _gaitV.x;
      o.y = _gaitV.y;
      o.z = _gaitV.z;
      return o;
    };
    at(b.footR, out.rf);
    at(b.footL, out.lf);
    at(b.hips, out.hips);
    at(b.head, out.head);
    const reach = (up: THREE.Object3D, mid: THREE.Object3D, end: GaitPt): number => {
      at(up, _gaitA);
      at(mid, _gaitB);
      const a = Math.hypot(end.x - _gaitA.x, end.y - _gaitA.y, end.z - _gaitA.z);
      const l = Math.hypot(_gaitB.x - _gaitA.x, _gaitB.y - _gaitA.y, _gaitB.z - _gaitA.z) + Math.hypot(end.x - _gaitB.x, end.y - _gaitB.y, end.z - _gaitB.z);
      return l > 1e-6 ? a / l : 0;
    };
    out.reachR = reach(b.upLegR!, b.legR!, out.rf);
    out.reachL = reach(b.upLegL!, b.legL!, out.lf);
    const pin = this.footPin;
    gaitFoot(out.pinR, pin?.side.R);
    gaitFoot(out.pinL, pin?.side.L);
    out.drop = pin ? pin.drop * this.scaleS : 0;
    // hướng trước của ngực trong hệ rig (#C75) → thế giới qua (asset × gốc cây xương)
    const cy = feet.chestYaw();
    _gaitM.multiplyMatrices(sp.matrixWorld, this.rig.matrixWorld);
    _gaitV.set(Math.sin(cy), 0, Math.cos(cy)).transformDirection(_gaitM);
    out.chest = Math.atan2(_gaitV.x, _gaitV.z);
    // đường vai / đùi: (trái − phải) xoay −90° = hướng trước
    const lr = (l: THREE.Object3D | null, rr: THREE.Object3D | null, fb: number): number => {
      if (!l || !rr) return fb;
      at(l, _gaitA);
      at(rr, _gaitB);
      return Math.atan2(-(_gaitA.z - _gaitB.z), _gaitA.x - _gaitB.x);
    };
    out.shoulder = lr(b.armL, b.armR, out.chest);
    out.hip = lr(b.upLegL, b.upLegR, out.yaw);
    const hand = b.handR;
    if (hand) {
      _gaitM.multiplyMatrices(sp.matrixWorld, hand.matrixWorld).decompose(_gaitV, _gaitQ, _gaitS);
      _gaitV.copy(feet.bladeLocal).applyQuaternion(_gaitQ);
      out.blade = Math.atan2(_gaitV.x, _gaitV.z);
      out.bladeH = Math.hypot(_gaitV.x, _gaitV.z);
    } else out.bladeH = 0;
    return out;
  }

  /**
   * Trọng số đang áp của các lớp do lớp này chạy (bám đất, khóa chân, hạ hông, vặn ngực; DV2-2b, chỉ phòng tập đọc); lớp con ghi phần còn lại.
   * Chỉ đọc trạng thái đã có, không tính lại gì.
   */
  protected readLayers(out: LayerRead): LayerRead {
    const s = this.scaleS;
    const live = this.feetOn && !this.dead && this.lodLevel === 0;
    const d = this.feetD;
    const gv = live ? Math.max(Math.abs(d.h), Math.abs(d.r), Math.abs(d.l)) * this.feetW * s * 100 : 0;
    putLayer(out, 'ground', gv >= 0.1 ? this.feetW : 0, gv);
    const pin = live ? this.footPin : null;
    let pw = 0;
    let pv = 0;
    if (pin) {
      const { R, L } = pin.side;
      pw = Math.max(R.locked ? R.w : 0, L.locked ? L.w : 0);
      pv = Math.max(Math.hypot(R.ox, R.oz), Math.hypot(L.ox, L.oz)) * 100;
    }
    putLayer(out, 'footPin', pw, pv);
    const unit = this.feet?.scale ?? 1;
    const drop = pin && ANIM_LAYERS.footPin ? pin.drop : 0;
    putLayer(out, 'hipDrop', FOOT_PIN.dropMax > 0 ? drop / (FOOT_PIN.dropMax * unit) : 0, (drop / unit) * 100);
    const tw = this.dead || this.lodLevel !== 0 || !this.feet ? 0 : this.twist;
    putLayer(out, 'twist', Math.abs(tw) / (Math.PI / 2), (tw * 180) / Math.PI);
    putLayer(out, 'spring', 0, 0);
    putLayer(out, 'body', 0, 0);
    putLayer(out, 'lean', 0, 0);
    putLayer(out, 'chest', 0, 0);
    return out;
  }

  /** Hướng hông / ngực / ngắm (yaw thế giới) + chỗ ghim chân cho lớp vẽ kiểm tra (DV2-2b). */
  protected readPose(out: LabPose): LabPose {
    const hip = this.root.rotation.y + this.inner.rotation.y;
    const feet = this.feet;
    out.ok = !!feet;
    out.hip = hip;
    out.chest = feet ? hip + feet.chestYaw() : hip;
    out.aim = hip + this.twist;
    out.hasAim = Math.abs(this.twist) > 1e-3 || this.aimW > 0;
    const pin = this.feetOn && ANIM_LAYERS.footPin ? this.footPin : null;
    pinMark(out.pinR, pin?.side.R);
    pinMark(out.pinL, pin?.side.L);
    return out;
  }
  /** Mesh theo mức LOD (chỉ số = mức). */
  private lods: THREE.Mesh[][] = [];
  /** Tỉ lệ đọc từ trên (C2): xương cần scale mỗi khung sau mixer; rỗng = không dùng. */
  protected proportions: BoneScale[] = [];
  protected lodLevel = -1;
  private lodDist: [number, number];
  private clips = new Map<string, THREE.AnimationClip>();
  private actions = new Map<string, THREE.AnimationAction>();
  private map: ClipMap;
  private refSpeed: number;
  protected scene: THREE.Object3D;
  private current: THREE.AnimationAction | null = null;
  private base: CharState | null = null;
  private shot: Shot | null = null;
  /** Nhả clip đòn thường khi đã đi tiếp (xem `GLIDE_HOLD`); chỉ quái bật. */
  protected glideCut = false;
  /** Đòn trúng chờ (khớp lúc đạn bay tới, cùng trễ với chớp sáng). */
  private pendingHit = -1;
  private dead = false;
  private jumpIntro = false;
  private idleVariants: string[] = [];
  private idleWait = 0;
  /** Đã chết bao lâu (giây): sau `SINK_AFTER` xác chìm dần xuống đất (giống model khối). */
  private deadT = 0;
  /** Đã chết bao lâu (giây), −1 khi còn sống. */
  protected get deadFor(): number {
    return this.dead ? this.deadT : -1;
  }
  private acc = 0;
  private interval = 0;
  /** Thân Pháp T5: ragdoll nhẹ (tạo lười ở lần trúng đòn đầu khi bật cờ `ragdoll`); xem `ragdollRig.ts`. */
  protected ragRig: RagRig | null = null;
  private lastHitDir = { dx: 0, dz: 0 };
  /** Giây từ đòn trúng gần nhất, và độ xoay thân phụ khi chết (ngã ra xa người đánh, như người chơi). */
  private hitAge = 99;
  private deathTurn = { to: 0, t: 1 };
  /** Lớp con tắt ragdoll (boss). */
  protected ragEnabled = true;
  private ragOf(): RagRig | null {
    return this.ragEnabled ? (this.ragRig ??= new RagRig(this.rig)) : null;
  }
  private disposed = false;
  private rates: Partial<Record<CharState, number>>;
  private maxLoco: number;
  private sink: boolean;
  private performLib: MoveLibrary | null;
  private perf: Perform | null = null;
  /** Clip một lần chồng theo phần thân (#C58, chỉ model có thư viện động tác + rig người), và trọng số thân trên/dưới của nó ở khung này. */
  private layer: Layer | null = null;
  private layerWU = 0;
  private layerWL = 0;
  private pendingPerform: { id: string; from: number; left: number; o: PerformOpts } | null = null;
  /** Sự kiện chiêu (K-4). */
  onSkillEvent: ((e: SkillEvent) => void) | null = null;
  /** Tốc độ nền (m/s, đã nhân scale) của clip đi lại K-3 theo trạng thái. */
  private locoRef: Partial<Record<CharState, number>> = {};
  /** Tốc độ khung trước (m/s), để tính gia tốc cho `baseState`. */
  private prevSpeed = 0;
  private crispLoco: boolean;
  /** Action di chuyển mà `enterBase` vào gần nhất (null khi nền không phải di chuyển). */
  private locoAct: THREE.AnimationAction | null = null;
  /** Có clip trúng đòn có hướng (K-3 đã nạp). */
  private dirHits = false;
  private hitOpts: HitOpts | null = null;
  private hitAlt = 0;
  /** Độ mạnh hiện tại của động tác chiêu (để nối đòn liên hoàn). */
  private lastEnv = 0;
  /** Lướt hiển thị: độ lệch ban đầu (thế giới), tuổi, thời lượng. */
  private dashOff: { fx: number; fz: number; t: number; dur: number } | null = null;
  /** Lớp con bật khi vừa giao chiến: đứng yên thì thủ thế dù `AnimState.combat` không có (người chơi). */
  protected combatBias = false;
  /** Lao người hiện tại (m, về trước), cho test. */
  lunge = 0;
  private pendingMove: { clip: string; rate: number; left: number; impact: number; strike: boolean } | null = null;
  /** Trạng thái nhận ở khung gần nhất (để quyết định có ra chiêu được không). */
  private last: AnimState | null = null;
  /** Số lần ra đòn (cho vệt/hạt theo nhân vật). */
  attacks = 0;
  private springs: SpringBones | null = null;
  /**
   * Báo ma trận xương đã đổi ngoài mixer (lò xo, kiếm đổi socket): `skeleton.update()` chỉ chạy lại khi phiên bản
   * cây xương đổi (M6-3, xem `skipUnchangedSkeletons`). Mixer chạy thì `rig.updateMatrixWorld` tự tăng.
   */
  protected rigChanged: () => void = () => {};
  /** Chân bám đất (người, quái hai chân): rig IK, trọng số bật/tắt, độ chỉnh đã làm mượt (hông, chân phải, chân trái). */
  private feet: IkRig | null = null;
  private feetW = 0;
  private feetOn = false;
  private feetD = { h: 0, r: 0, l: 0 };
  /** Khóa chân trụ lúc chạy (#C66): chỉ người chơi (model có thư viện pose); null với quái. */
  footPin: FootPin | null = null;
  private innerAddZ = 0;
  /** Vặn thân trên (rad) so với hông/chân, đặt bởi `setTwist` (#C60). */
  private twist = 0;
  private aimW = 0;
  /** Đang phát clip đi/chạy ngược vì thân quay lưng về hướng đi (#C69, `backRunOf`). */
  backRun = false;
  private rawHeight: number;
  private scaleS: number;
  private quad: boolean;
  private tiltX = 0;
  private tiltZ = 0;
  private springWorld = new THREE.Matrix4();
  /**
   * Trạng thái nền phải hiện ngay: cắt đòn thường đang phát (không cắt đòn lớn `playMove`) và không giật trúng đòn
   * khi đang ở đó. Boss: niệm chú, choáng (để người chơi đọc được lúc ngắt chú). Mặc định rỗng.
   */
  protected holdStates: ReadonlySet<CharState> = new Set();

  constructor(o: SkinnedOpts) {
    this.scene = o.scene;
    this.map = o.clipMap;
    const s = o.scale ?? 1;
    this.refSpeed = o.refSpeed * s;
    this.height = o.height * s;
    this.rawHeight = o.height;
    this.scaleS = s;
    this.quad = o.ground === 'quad';
    this.lodDist = o.lodDist ?? [22, 55];
    this.rates = o.rates ?? {};
    this.maxLoco = o.maxLocoScale ?? Infinity;
    this.crispLoco = o.crispLoco ?? false;
    this.sink = o.sink ?? true;
    for (const c of o.clips) this.clips.set(c.name, c);
    this.performLib = o.performs ?? null;
    const meshes: THREE.Mesh[] = [];
    o.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const lv = typeof obj.userData.lod === 'number' ? obj.userData.lod : 0;
      (this.lods[lv] ??= []).push(m);
      meshes.push(m);
      if (o.bounds && (m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).boundingSphere = o.bounds;
      else if (!o.bounds) m.frustumCulled = false;
    });
    for (let i = 0; i < this.lods.length; i++) this.lods[i] ??= [];
    this.applyLod(0);
    this.inner.add(o.scene);
    this.root.add(this.inner);
    this.root.scale.setScalar(s);
    detachRig(o.scene, this.rig);
    this.labSpace = o.scene;
    this.rigChanged = skipUnchangedSkeletons(o.scene, this.rig);
    // Cây con GLB (sau khi tách xương chỉ còn node trung gian và mesh LOD) có biến đổi cục bộ không đổi: rung, chìm,
    // giật lùi ghi vào `inner`/`root`. Tính `matrix` một lần, khỏi compose lại mỗi khung cho ~10 node/nhân vật (M6-3).
    o.scene.traverse((n) => {
      n.updateMatrix();
      n.matrixAutoUpdate = false;
    });
    let springDefs: readonly SpringDef[] | undefined = o.springs;
    if (!springDefs?.length && o.autoSprings) {
      const found: SpringDef[] = [];
      this.rig.traverse((b) => {
        if (!(b as THREE.Bone).isBone || !b.name.startsWith('dtl_o_')) return;
        const child = b.children.find((c) => (c as THREE.Bone).isBone);
        found.push({ bone: b.name, tailLocal: (child ?? b).position.clone() });
      });
      springDefs = found;
    }
    if (springDefs?.length) this.springs = new SpringBones(this.rig, springDefs, o.springParams);
    // Phải dựng rig IK khi xương còn ở tư thế gốc (trước mixer).
    if (o.ground === 'biped') this.feet = IkRig.from(this.rig);
    if (this.feet && this.performLib) this.footPin = new FootPin();
    this.mixer = new THREE.AnimationMixer(this.rig);
    this.hit = new HitReact(meshes);
    this.enterBase('idle', 0);
    this.mixer.update(0);
    this.rig.updateMatrixWorld(true);
  }

  /**
   * Trục đi (rad, quy ước `moveAngle`: + = trái) của clip nền đang phát (T3 08/12): clip chạy lùi riêng (`map.back`) π, chạy ngang riêng ±π/2; clip
   * chạy/đi tới (kể cả phát ngược khi chạy lùi, #C69 — phần đó là `backRun`) 0. Cho khóa chân (`FootPin.axis`, `slantOf`).
   */
  private locoAxis(): number {
    const c = this.current?.getClip().name;
    if (!c) return 0;
    const m = this.map;
    return c === m.back ? Math.PI : c === m.strafeL ? Math.PI / 2 : c === m.strafeR ? -Math.PI / 2 : 0;
  }

  /** Model có đủ clip chạy lùi + chạy ngang riêng (T3: `move_run_back`, `move_strafe_l/r` của Kiếm tu) để thân nhìn mục tiêu mà chân chạy đúng hướng. */
  hasDirLoco(): boolean {
    if (!DIR_LOCO_KNOB.on) return false;
    for (const st of DIR_LOCO) {
      const c = this.map[st];
      if (!c || !this.clips.has(c)) return false;
    }
    return true;
  }

  setTwist(rad: number, aimW = 0): void {
    this.twist = Number.isFinite(rad) ? rad : 0;
    this.aimW = aimW > 0 ? Math.min(1, aimW) : 0;
  }

  /** Trọng số chỉnh ngực về hướng ngắm (0..1, #C75): 1 suốt lúc giữ hướng ngắm tới khung chém, mờ vào/ra mượt; đặt bởi `setTwist`. */
  protected get chestAimW(): number {
    return this.aimW;
  }

  /** Rig IK người (chân bám đất, vặn cột sống); null với model không phải người. */
  protected get ikRig(): IkRig | null {
    return this.feet;
  }

  /** Góc vặn ngực so với hông đang đặt (rad, #C60), cho lớp con (độ đổ theo hướng chạy #C72). */
  protected get twistRad(): number {
    return this.twist;
  }

  attack(): void {
    // Đòn lớn (playMove) đang phát hoặc đang chờ phát: bỏ cú đánh thường để khung chạm vẫn trùng lúc vùng nổ
    // (server không khóa boss khi slam nên vẫn có thể cắn trong lúc đó; chớp sát thương vẫn hiện ở engine).
    if (this.dead || this.moveHeld() || this.pendingMove) return;
    this.playShot('attack');
  }

  perform(id: string, o: PerformOpts = {}): boolean {
    const clips = this.performLib?.get(id);
    if (!clips) return false;
    if (!this.canPerform()) return true;
    const from = Math.min(Math.max(0, o.from ?? 0), clips.def.duration);
    if (o.delay && o.delay > 0) {
      this.pendingPerform = { id, from, left: o.delay, o };
      return true;
    }
    this.startPerform(id, clips, from, o);
    return true;
  }

  /**
   * Phát clip đòn lớn một lần sao cho khung `impact` (giây, ở 1×) rơi đúng sau `delay` giây. Đang có đòn lớn khác
   * (vd. slam thả nhiều vùng cùng lúc) thì bỏ qua. Trả false nếu asset không có clip.
   */
  playMove(clip: string, impact: number, delay: number, strike = false): boolean {
    if (!this.clips.has(clip)) return false;
    if (this.dead) return true;
    if (this.pendingMove || this.moveHeld()) {
      // đòn lớn đang chờ / chưa chạm: giữ, trừ khi nó chỉ là cú đòn thường đã hẹn mà đòn mới là đặc chiêu (#C47: Ải Chủ vung đòn thường ngay trước
      // khi gồng đặc chiêu thì cú nện vẫn hiện, chạm đúng lúc vạch nổ; trước đó cú nện bị bỏ, vạch nổ không có động tác)
      const cur = this.pendingMove ? this.pendingMove.strike : !!this.shot?.strike;
      if (strike || !cur) return true;
      this.pendingMove = null;
    }
    // chỉ cú đòn thường được vào clip muộn (cue đến muộn / clip dài); nện / quạt giữ nguyên phần lấy đà như trước
    const { rate, wait, from } = moveTiming(impact, delay, strike);
    if (wait > 0) this.pendingMove = { clip, rate, left: wait, impact, strike };
    else this.startMove(clip, rate, impact, from, strike);
    return true;
  }

  /**
   * Đang phát đòn lớn CHƯA tới khung chạm (giữ nguyên, không cho đòn khác cắt). Qua khung chạm (đang thu đòn) thì đòn lớn / đòn thường kế tiếp
   * được cắt vào (#C41: Ải Chủ chơi tay vung đòn thường ngay sau cú nện, hoặc nện ngay sau cú đớp; không thì đòn sau mất động tác).
   */
  private moveHeld(): boolean {
    const sh = this.shot;
    return !!sh?.move && !(sh.impact !== undefined && sh.action.time >= sh.impact);
  }

  cancelPerform(): void {
    this.pendingPerform = null;
    const p = this.perf;
    // Đã ra đòn rồi thì để động tác chạy hết (hiệu ứng đã phóng).
    if (p && p.cancel >= 1 && p.t < (p.clips.def.hit?.[0] ?? 0)) {
      p.cancel = 0.999;
      this.emit(p, 'cancel', p.fired);
    }
  }

  /**
   * Hủy phần thu về (K-4): chỉ khi đã qua mốc hủy trong dữ liệu chiêu (`cancel.move`/`cancel.dash`). Trước mốc đó đòn
   * vẫn phải ra nên không hủy. Trả true nếu đã hủy.
   */
  cancelRecovery(kind: 'move' | 'dash'): boolean {
    const p = this.perf;
    if (!p || !p.timing || p.cancel < 1 || !canCancel(p.timing, p.t, kind)) return false;
    p.cancel = 0.999;
    this.emit(p, 'cancel', p.fired);
    return true;
  }

  /** Lướt hiển thị: hình xuất phát từ (fromX, fromZ) (thế giới) rồi trượt về chỗ thật trong `dur` giây; hủy thu về của chiêu đang phát. */
  dashFrom(fromX: number, fromZ: number, dur: number): void {
    if (this.dead) return;
    this.dashOff = { fx: fromX, fz: fromZ, t: 0, dur: Math.max(0.1, dur) };
    this.cancelRecovery('dash');
    if (!this.perf || this.perf.cancel < 1) {
      // Clip lướt UAL (dài ~1,6 s) co lại cho vừa thời gian lướt; clip chạy cũ phát nhanh cố định.
      const clip = clipFor('dash', this.map, this.hasClip);
      const len = clip ? (this.clips.get(clip)?.duration ?? 0) : 0;
      this.playShot(
        'dash',
        undefined,
        clip?.startsWith('ual_') && len > 0 ? Math.min(3, Math.max(1, len / Math.max(0.1, dur))) : DASH_RATE,
        dur,
      );
    }
  }

  /** Bị hất ngã rồi đứng dậy (K-3 `knockdown` → `getup`, nhân vật người chơi `react_knockdown` → `react_getup`). Thiếu clip thì bỏ qua. */
  knockdown(): void {
    if (this.dead) return;
    if (ANIM_FX.ragdoll && this.lodLevel === 0) this.ragOf()?.down(this.root.rotation.y, this.lastHitDir.dx, this.lastHitDir.dz);
    // Clip ngã/đứng dậy: nhân vật người chơi Tripo (`react_knockdown`/`react_getup`), bộ K-3 (`knockdown`/`getup`) hoặc UAL gốc của quái hình người Mannequin
    // (`Hit_Knockback`/`LayToIdle`).
    const down = ['react_knockdown', 'knockdown', 'Hit_Knockback'].find((n) => this.clips.has(n)) ?? null;
    if (!down) return;
    this.stopPerform();
    this.stopLayer();
    this.pendingPerform = null;
    // Ngã chỉ là hình: ngã + nằm + đứng dậy gói trong KNOCK_TOTAL_S (cả hai clip phát cùng tốc độ), hủy khi server báo di chuyển/ra chiêu.
    const up = ['react_getup', 'getup'].find((n) => this.clips.has(n)) ?? (down === 'Hit_Knockback' && this.clips.has('LayToIdle') ? 'LayToIdle' : undefined);
    const rate = knockRate(this.clips.get(down)?.duration ?? 0, up ? (this.clips.get(up)?.duration ?? 0) : 0, up ? KNOCK_LIE : 0);
    this.playShot('hit', down, rate, undefined, up, true);
    if (this.shot) {
      this.shot.knock = true;
      this.shot.upRate = rate;
    }
  }

  /** NPC: xen các clip idle phụ (khoanh tay, nói chuyện, gật/lắc đầu...) vào lúc đứng nghỉ, cách nhau vài giây, lệch pha mỗi NPC. */
  setIdleVariants(names: readonly string[]): void {
    this.idleVariants = names.filter((n) => this.clips.has(n));
    this.idleWait = IDLE_GAP[0] + Math.random() * (IDLE_GAP[1] - IDLE_GAP[0]);
  }

  private updateIdleVariants(dt: number, want: CharState): void {
    if (!this.idleVariants.length) return;
    if (want !== 'idle' || this.shot || this.perf || this.dead) return;
    this.idleWait -= dt;
    if (this.idleWait > 0) return;
    this.idleWait = IDLE_GAP[0] + Math.random() * (IDLE_GAP[1] - IDLE_GAP[0]);
    this.playShot('idle', this.idleVariants[Math.floor(Math.random() * this.idleVariants.length)], 1);
  }

  /** Thêm clip nạp lười (thư viện K-3) và nối vào bảng clip: trạng thái nền được chọn lại ở khung kế. */
  addClips(
    clips: readonly THREE.AnimationClip[],
    map: ClipMap,
    locoRef: Partial<Record<CharState, number>> = {},
    replace: readonly string[] = [],
    reselect = true,
  ): void {
    for (const c of clips) {
      if (this.clips.has(c.name) && !replace.includes(c.name)) continue;
      // Thay clip cũ cùng tên (UAL thay death, hit_light, knockdown...): bỏ action đã lưu để lần phát sau dùng clip mới.
      const old = this.actions.get(c.name);
      if (old) {
        // Action đang chạy thì để mixer tự tắt dần; chỉ gỡ khỏi bảng để lần phát sau dựng action từ clip mới.
        if (this.current !== old && this.shot?.action !== old) this.mixer.uncacheAction(old.getClip(), this.rig);
        this.actions.delete(c.name);
      }
      this.clips.set(c.name, c);
    }
    this.map = { ...this.map, ...map };
    for (const [k, v] of Object.entries(locoRef) as [CharState, number][]) this.locoRef[k] = v * this.scaleS;
    this.dirHits = this.clips.has('hit_back') && this.clips.has('hit_l') && this.clips.has('hit_r') && this.clips.has('hit_front_1');
    // Chọn lại nền (đứng/chạy dùng clip mới) mà không đụng đòn đang phát. `reselect = false`: chỉ thêm clip phụ (idle xen kẽ của NPC),
    // giữ nền đang chạy để không tua idle về 0 và mất lệch pha.
    if (reselect && !this.dead) this.base = null;
  }

  private emit(p: Perform, kind: SkillEvent['kind'], index: number): void {
    const hitIn = kind === 'windup' && p.timing ? Math.max(0, p.timing.hitAt[0]! - p.t) : undefined;
    this.onSkillEvent?.({ kind, skill: p.skill, index, combo: p.combo, t: p.t, kb: !!p.timing?.kb, ...(hitIn !== undefined && { hitIn }) });
  }

  /** Lao người hiển thị và lướt: ghi vào `inner` (hệ cục bộ của root, đã chia scale), không đụng vị trí thật. */
  private updateOffsets(realDt: number): void {
    let fwd = 0;
    const p = this.perf;
    if (p?.timing && p.reach > 0) fwd = Math.min(LUNGE_MAX, lungeOffset(p.timing, p.t, p.reach)) * Math.min(1, p.cancel);
    this.lunge = fwd;
    let lx = 0;
    let lz = fwd;
    const d = this.dashOff;
    if (d) {
      d.t += realDt;
      if (d.t >= d.dur) this.dashOff = null;
      else {
        // Hình nội suy từ điểm xuất phát tới vị trí thật của root (do server/đối soát đặt): đúng dù gói vị trí mới đến trước hay sau.
        const x = d.t / d.dur;
        const k = 1 - x * x * (3 - 2 * x);
        let dx = d.fx - this.root.position.x;
        let dz = d.fz - this.root.position.z;
        const len = Math.hypot(dx, dz);
        // Chống dữ liệu lạ làm hình bay xa (tầm lướt tối đa của game là 12 m).
        if (len > 14) {
          dx = (dx / len) * 14;
          dz = (dz / len) * 14;
        }
        const yaw = this.root.rotation.y;
        lx += (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * k;
        lz += (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * k;
      }
    }
    const inv = 1 / this.scaleS;
    this.inner.position.x += lx * inv;
    this.inner.position.z = lz * inv;
  }

  performing(id: string): boolean {
    return this.perf?.id === id || this.pendingPerform?.id === id;
  }

  hitReact(o: HitOpts): void {
    this.hit.react(o);
    if (o.dirX || o.dirZ) {
      this.lastHitDir = { dx: o.dirX ?? 0, dz: o.dirZ ?? 0 };
      this.hitAge = 0;
    }
    if (ANIM_FX.ragdoll && this.lodLevel === 0 && !this.dead)
      this.ragOf()?.hit(this.root.rotation.y, o.dirX ?? 0, o.dirZ ?? 0, o.tier, !!o.heavy, !!o.crit);
    this.hitOpts = o;
    if (o.delay && o.delay > 0) this.pendingHit = this.pendingHit < 0 ? o.delay : Math.min(this.pendingHit, o.delay);
    else this.onHit();
  }

  /** Trạng thái đang hiện (để test và gỡ lỗi). */
  get state(): CharState | null {
    return this.shot?.state ?? this.base;
  }

  /** Action của một clip theo tên (null nếu chưa từng phát). */
  actionOf(clip: string): THREE.AnimationAction | null {
    return this.actions.get(clip) ?? null;
  }

  /** Độ dài (giây) clip theo tên trong bảng clip của model, 0 nếu không có. */
  clipLength(clip: string): number {
    return this.clips.get(clip)?.duration ?? 0;
  }

  get lod(): number {
    return this.lodLevel;
  }

  /** Chỉ theo khoảng cách (luôn trong khung nhìn, được LOD0). */
  setViewDistance(d: number): void {
    this.setView({ dist: d, inView: true, allowLod0: true, self: d <= 0 });
  }

  /** LOD, bóng và nhịp mixer theo camera (M3-9). */
  setView(v: ViewInfo): void {
    const level = lodLevel(v.dist, this.lodDist, v.allowLod0, this.lods.length);
    this.applyLod(level);
    this.interval = mixerInterval(level, v.inView, v.self);
    // Ngoài khung nhìn: bỏ cả cây xương khỏi lượt tính ma trận và lượt dựng danh sách vẽ (mỗi pass).
    this.inner.visible = v.inView;
    this.inner.matrixWorldAutoUpdate = v.inView;
  }

  update(realDt: number, a: AnimState): void {
    // Chế độ chơi tay (#C47): khựng đòn dừng đồng hồ trận → animation chỉ tiến phần đồng hồ trận đã chạy. Đòn đã hẹn (đang chờ / chưa qua khung
    // chạm) đi THEO ĐỒNG HỒ TRẬN thôi (khựng trúng đòn riêng của chính con quái không làm khung chạm trễ hơn sát thương); còn lại lấy nhỏ hơn với nó.
    const own = this.hit.update(realDt);
    const lag = a.clockLag;
    // đang chạy (model có ghim chân): chân bước giờ thật, không khựng (T3, `animStep`)
    const dt = animStep(realDt, own, lag, !!this.pendingMove || this.moveHeld(), this.footPin !== null && !a.dead && a.speed > MOVE_MIN);
    this.hitAge += realDt;
    if (this.dead && this.deathTurn.t < 1) this.deathTurn.t = Math.min(1, this.deathTurn.t + realDt / DEATH_TURN_S);
    this.inner.position.x = this.hit.shake;
    if (this.pendingHit >= 0) {
      this.pendingHit -= realDt;
      if (this.pendingHit < 0) this.onHit();
    }

    // Gia tốc của đường tốc độ (đã làm mượt ở nơi gọi): phân biệt đi đều với lướt qua băng đi khi bấm/thả phím (#C54).
    const accel = this.crispLoco && realDt > 1e-4 ? (a.speed - this.prevSpeed) / realDt : 0;
    this.prevSpeed = a.speed;
    const want = baseState(a, this.refSpeed, this.combatBias, accel);
    if (want === 'death') {
      if (!this.dead) {
        this.dead = true;
        this.shot = null;
        this.stopLayer();
        this.pendingHit = -1;
        this.pendingMove = null;
        this.deathTurn =
          this.hitAge <= DEATH_DIR_TTL
            ? { to: deathYawOffset(this.root.rotation.y, this.lastHitDir.dx, this.lastHitDir.dz), t: 0 }
            : { to: 0, t: 1 };
        if (ANIM_FX.ragdoll && this.lodLevel === 0) this.ragOf()?.down(this.root.rotation.y, this.lastHitDir.dx, this.lastHitDir.dz);
        this.enterBase('death', FADE_DEATH);
      }
      this.deadT += dt;
      if (this.sink) this.inner.position.y = -Math.max(0, this.deadT - SINK_AFTER) * SINK_RATE;
    } else {
      if (this.dead) {
        // Hồi sinh: bỏ tư thế chết.
        this.dead = false;
        this.base = null;
        this.deadT = 0;
        this.inner.position.y = 0;
      }
      if (this.pendingMove) {
        this.pendingMove.left -= dt;
        if (this.pendingMove.left <= 0) {
          const { clip, rate, impact, strike } = this.pendingMove;
          this.pendingMove = null;
          this.startMove(clip, rate, impact, 0, strike);
        }
      }
      if (this.shot && this.holdStates.has(want) && (!this.shot.move || want === 'stun')) {
        this.shot = null;
        this.pendingMove = want === 'stun' ? null : this.pendingMove;
        this.base = null;
      }
      // Ngã chỉ là hình: server báo di chuyển/niệm/bay thì hủy ngay, blend về nền trong FADE_BASE (0,22 s).
      if (this.shot?.knock && knockCancelled(a)) {
        this.shot = null;
        this.enterBase(want, KNOCK_CANCEL_FADE);
        this.base = want;
      }
      if (this.shot) {
        this.shot.left -= dt;
        const sh = this.shot;
        if (sh.lie !== undefined) {
          sh.lie += dt;
          // Đã ngã xong (đang nằm hết `KNOCK_LIE`) mà người chơi đi lại thì đứng dậy ngay; chưa ngã xong thì chưa dậy.
          if (sh.next && sh.left <= KNOCK_LIE && a.speed > MOVE_MIN) sh.left = Math.min(sh.left, FADE_OUT_SHOT);
        }
        // trúng đòn toàn thân lúc đứng mà đi lại: nhả ngay để chân bước (không trượt trong tư thế giật, #C58)
        if (sh.state === 'hit' && !sh.knock && sh.lie === undefined && this.layered && a.speed > MOVE_MIN) sh.left = Math.min(sh.left, FADE_OUT_SHOT);
        // đòn lớn đã qua khung chạm (đang thu đòn) cũng nhường cho đi lại như đòn thường (#C41): không trượt chân khi Ải Chủ đi tiếp
        if (this.glideCut && sh.state === 'attack' && (!sh.move || !this.moveHeld())) {
          sh.moving = a.speed > GLIDE_SPEED ? (sh.moving ?? 0) + dt : 0;
          if (sh.moving >= GLIDE_HOLD) sh.left = Math.min(sh.left, FADE_OUT_SHOT);
        }
        if (sh.left <= FADE_OUT_SHOT) {
          if (sh.next && this.clips.has(sh.next)) {
            this.playShot('hit', sh.next, sh.upRate ?? GETUP_RATE);
            if (this.shot) this.shot.knock = true;
          } else {
            this.shot = null;
            this.base = null;
          }
        }
      }
      if (want !== 'jump') this.jumpIntro = false;
      if (this.shot?.state === 'jump' && a.speed > MOVE_MIN) this.shot.left = Math.min(this.shot.left, FADE_OUT_SHOT);
      if (!this.shot && want !== this.base) {
        if (want === 'jump' && !this.jumpIntro && this.clips.has('ual_jump_start')) {
          // Lấy đà rồi mới lơ lửng (clip UAL NinjaJump_Start); sau đó `base` được chọn lại thành `jump`.
          this.jumpIntro = true;
          this.base = want;
          this.playShot('jump', 'ual_jump_start', JUMP_START_RATE);
        } else if (
          this.base === 'jump' &&
          (want === 'idle' || want === 'combatIdle') &&
          a.speed <= MOVE_MIN &&
          this.clips.has('ual_jump_land')
        ) {
          // Chỉ tiếp đất khi trở về đứng trên đất; sang bay/niệm chú... thì vào thẳng trạng thái mới.
          this.base = want;
          this.playShot('jump', 'ual_jump_land', JUMP_LAND_RATE);
        } else this.enterBase(want, this.crispLoco && this.base && LOCO_STATES.has(this.base) && !LOCO_STATES.has(want) ? STOP_FADE : SKIN_TUNE.baseFade);
      }
      this.updateIdleVariants(dt, want);
      // chạy lùi (#C69): thân quay lưng về hướng đi (giữ hướng ngắm ra sau khi chạy) thì phát clip đi/chạy NGƯỢC để chân trụ lùi đúng chiều
      // (trạng thái đi lùi/ngang của model không có clip riêng lùi về clip chạy tới, `FALLBACK`; clip lùi/ngang thật thì không đảo)
      const fwdClip = this.current?.getClip().name;
      this.backRun = backRunOf(
        this.backRun,
        this.footPin !== null && LOCO_STATES.has(want) && a.speed > MOVE_MIN && fwdClip !== undefined && (fwdClip === this.map.run || fwdClip === this.map.walk),
        a.moveAngle,
      );
      if (!this.shot && this.current) {
        if (LOCO_STATES.has(want))
          this.current.timeScale =
            (this.backRun ? -1 : 1) *
            Math.min(want === 'walk' || want === 'run' ? this.maxLoco : 2.2, locomotionScale(a.speed, this.locoRef[want] ?? this.refSpeed));
        // thủ thế lùi về clip đứng (asset thiếu clip thủ thế): phát nhanh hơn. Không áp khi chính đứng nghỉ dùng clip thủ thế (thư viện chưa có `base_idle`).
        else if (want === 'combatIdle' && this.map.combatIdle !== this.map.idle && clipFor('combatIdle', this.map, this.hasClip) === this.map.idle)
          this.current.timeScale = COMBAT_IDLE_RATE * (this.rates.idle ?? 1);
        else this.current.timeScale = this.rates[want] ?? 1;
      }
    }

    this.last = a;
    this.updateLayer(dt, a);
    this.updatePerform(dt, a);
    this.updateOffsets(realDt);

    // Hạ tần số mixer ở xa: gộp dt, cập nhật bộ xương thưa hơn.
    this.acc += dt;
    // Dung sai 1,5 ms: ở 60 khung/giây dt dao động quanh 1/60, không để LOD0 tụt xuống 30 Hz vì làm tròn.
    // `repose` (chỉ phòng tập đặt, DV2-2b): chạy lại mixer + lớp sau mixer ở đúng mốc hiện tại dù đang Dừng
    if (mixerDue(this.acc, this.interval) || this.labHook.repose) {
      this.labHook.repose = false;
      this.labHook.pre?.();
      this.mixer.update(this.acc);
      if (this.proportions.length) applyProportions(this.proportions);
      if (this.feet) {
        this.groundFeet(this.acc, a);
        // vặn ngực về hướng ngắm khi ra chiêu lúc chạy (#C60); chết / LOD xa thì gỡ
        this.feet.twistSpine(this.dead || this.lodLevel !== 0 || !ANIM_LAYERS.twist ? 0 : this.twist);
      }
      this.rig.updateMatrixWorld(true);
      this.acc = 0;
    } else if (this.feetOn && this.footPin?.active) {
      // khựng hình (mixer đứng) mà gốc vẫn đi: giải lại chân theo chỗ ghim, không thì chân đang ghim trôi theo thân rồi giật về (#C66)
      this.repin();
      this.rig.updateMatrixWorld(true);
    }
    if (this.quad) this.tiltToSlope(dt);
    else if (this.dead || this.inner.rotation.y !== 0) this.inner.rotation.y = this.dead ? this.deathTurn.to * this.deathTurn.t : 0;
    const z0 = this.inner.position.z;
    this.postPose(dt, a);
    // phần lớp con cộng vào `inner.z` sau IK (thân lao tới của bộ kt): khung sau khóa chân tính trước phần này (#C66)
    this.innerAddZ = this.inner.position.z - z0;
    // `RagRig` ghi tuyệt đối (tư thế gốc + góc), không cộng dồn, nên áp mỗi khung kể cả khung mixer không chạy.
    if (this.ragRig && ANIM_FX.ragdoll) this.ragRig.apply(dt, this.root.rotation.y, this.dead, this.lodLevel === 0 && this.inner.visible);
    this.updateSprings(dt);
  }

  /** Móc cho lớp con: chỉnh xương sau khi mixer chạy, trước lò xo (cánh vỗ). `rig.matrixWorld` đã mới nếu khung này mixer chạy. */
  protected postPose(_dt: number, _a: AnimState): void {}

  /** Đang chỉnh chân theo địa hình (cho test và đo). */
  get footIkActive(): boolean {
    return this.feetOn;
  }

  /**
   * Chân bám đất (P2-E3), ngay sau khi mixer đặt tư thế: đo cổ chân của clip, lấy độ cao mặt đất dưới từng chân so với
   * dưới thân, hạ hông theo chân thấp hơn rồi IK hai đốt đưa mỗi chân tới mặt đất. Chỉ LOD0 trong khung nhìn, đang đứng
   * trên đất (không bay, nhảy, thiền, chết); chuyển bật/tắt bằng trọng số để không giật.
   */
  private groundFeet(dt: number, a: AnimState): void {
    const feet = this.feet!;
    const want = this.lodLevel === 0 && this.inner.visible && !a.dead && !a.flying && !a.airborne && !a.meditating ? 1 : 0;
    this.feetW += Math.sign(want - this.feetW) * Math.min(Math.abs(want - this.feetW), dt * 6);
    if (this.feetW <= 0.001) {
      if (this.feetOn) {
        feet.releaseFeet();
        this.feetOn = false;
        this.feetD.h = this.feetD.r = this.feetD.l = 0;
      }
      this.footPin?.reset();
      return;
    }
    if (!feet.measureFeet(_footR, _footL)) return;
    const r = this.root;
    const s = this.scaleS;
    const sin = Math.sin(r.rotation.y);
    const cos = Math.cos(r.rotation.y);
    const base = groundAt(r.position.x, r.position.z);
    const lim = 0.25 * this.rawHeight;
    const drop = (p: THREE.Vector3) => {
      const wx = r.position.x + (p.x * cos + p.z * sin) * s;
      const wz = r.position.z + (-p.x * sin + p.z * cos) * s;
      return Math.max(-lim, Math.min(lim, (groundAt(wx, wz) - base) / s));
    };
    const dR = drop(_footR);
    const dL = drop(_footL);
    // Hông theo chân thấp hơn (chân cao gập gối thêm); nâng tối đa ít hơn hạ để chân thấp không duỗi quá tầm.
    const h = Math.max(-lim, Math.min(lim * 0.4, Math.min(dR, dL)));
    const k = this.feetOn ? 1 - Math.exp(-dt * GROUND_RATE) : 1;
    const d = this.feetD;
    d.h += (h - d.h) * k;
    d.r += (dR - d.r) * k;
    d.l += (dL - d.l) * k;
    this.feetOn = true;
    const w = this.feetW;
    const pin = this.footPin;
    if (pin) {
      pin.innerAddZ = this.innerAddZ;
      // chỉ ghim khi chân theo vòng chạy: không clip toàn thân (ngã, giật đứng, ra chiêu đứng), đang đi đủ nhanh, không chết/bay, và thân
      // đi gần theo hướng mặt (chạy chéo khi giữ hướng ngắm #C60: clip quét chân theo hướng mặt, ghim thì chỉ giữ được 1–2 khung rồi bật)
      const allow =
        want === 1 &&
        !this.shot &&
        this.base !== null &&
        LOCO_STATES.has(this.base) &&
        a.speed >= FOOT_PIN.minSpeed &&
        slantOf(a.moveAngle ?? 0, this.backRun, this.locoAxis()) <= FOOT_PIN.maxSlant;
      pin.back = this.backRun;
      pin.axis = this.locoAxis();
      pin.update(feet, dt, r.position.x, r.position.z, r.rotation.y, s, allow, this.inner);
    }
    // lớp `ground` tắt (phòng tập, DV2-2b): bỏ độ cao địa hình, IK vẫn chạy cho chân ghim
    const g = ANIM_LAYERS.ground ? w : 0;
    feet.groundFeet(d.h * g, d.r * g, d.l * g, pin ?? undefined);
  }

  /** Khung mixer không chạy: đo lại cổ chân (xương chân về giá trị trước IK), tính lại độ dời ghim theo gốc mới (dt = 0), giải IK. */
  private repin(): void {
    const feet = this.feet!;
    if (!feet.measureFeet(_footR, _footL)) return;
    const r = this.root;
    this.footPin!.innerAddZ = this.innerAddZ;
    this.footPin!.update(feet, 0, r.position.x, r.position.z, r.rotation.y, this.scaleS, true, this.inner);
    const d = this.feetD;
    const w = ANIM_LAYERS.ground ? this.feetW : 0;
    feet.groundFeet(d.h * w, d.r * w, d.l * w, this.footPin!);
  }

  /** Thú bốn chân: nghiêng thân theo dốc dưới trước/sau/trái/phải (chỉ khi trong khung nhìn, LOD0–1). */
  private tiltToSlope(dt: number): void {
    const r = this.root;
    let tx = 0;
    let tz = 0;
    if (this.lodLevel <= 1 && this.inner.visible && !this.dead) {
      const s = this.scaleS;
      const sin = Math.sin(r.rotation.y);
      const cos = Math.cos(r.rotation.y);
      const L = QUAD_HALF_LEN * s;
      const W = QUAD_HALF_WID * s;
      const x = r.position.x;
      const z = r.position.z;
      const slopeZ = (groundAt(x + sin * L, z + cos * L) - groundAt(x - sin * L, z - cos * L)) / (2 * L);
      const slopeX = (groundAt(x + cos * W, z - sin * W) - groundAt(x - cos * W, z + sin * W)) / (2 * W);
      tx = -Math.max(-TILT_MAX, Math.min(TILT_MAX, Math.atan(slopeZ)));
      tz = Math.max(-TILT_MAX, Math.min(TILT_MAX, Math.atan(slopeX)));
    }
    const k = 1 - Math.exp(-dt * TILT_RATE);
    this.tiltX += (tx - this.tiltX) * k;
    this.tiltZ += (tz - this.tiltZ) * k;
    if (Math.abs(this.tiltX) < 1e-4 && Math.abs(this.tiltZ) < 1e-4 && tx === 0 && tz === 0) this.tiltX = this.tiltZ = 0;
    this.inner.rotation.set(this.tiltX, this.dead ? this.deathTurn.to * this.deathTurn.t : 0, this.tiltZ);
  }

  /** Số xương lò xo đang mô phỏng (0 nếu không có hoặc đang nghỉ ở LOD xa). Cho đo hiệu năng. */
  get springCount(): number {
    return this.springs && this.lodLevel === 0 && this.inner.visible ? this.springs.count : 0;
  }

  private updateSprings(dt: number): void {
    const sp = this.springs;
    if (!sp) return;
    if (this.lodLevel !== 0 || !this.inner.visible) {
      if (sp.reset()) this.rigChanged();
      return;
    }
    const r = this.root;
    this.springWorld.compose(r.position, r.quaternion, r.scale);
    if (r.parent) this.springWorld.premultiply(r.parent.matrixWorld);
    sp.update(dt, this.springWorld);
    this.rigChanged();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.hit.reset();
    this.perf = null;
    this.layer = null;
    this.pendingPerform = null;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.rig);
    // Geometry, material, texture dùng chung (bản gốc trong AssetCache / bảng tint); skeleton là của bản sao.
    const skeletons = new Set<THREE.Skeleton>();
    this.scene.traverse((o) => {
      const sk = (o as THREE.SkinnedMesh).skeleton;
      if (sk) skeletons.add(sk);
    });
    for (const sk of skeletons) sk.dispose();
    // Geometry/material dùng chung nên three không tự giải phóng render object của bản sao này: làm tay, không thì rò (renderObjectRelease.ts).
    releaseRenderObjects(this.root);
    releaseRenderObjects(this.scene); // rig có thể đang đỗ ngoài `root` (detachRig)
    this.root.removeFromParent();
  }

  private hasClip = (name: string): boolean => this.clips.has(name);

  /**
   * Theo luật server (`sim.onSkill`): không ra chiêu khi chết, ngự kiếm hay đang ở trên không. Đang thiền thì VẪN ra
   * chiêu được (server tự dừng thiền rồi ra chiêu), nên động tác phải phát, chồng lên tư thế thiền tới khi cờ tắt.
   */
  private canPerform(a: AnimState | null = this.last): boolean {
    return !this.dead && !(a && (a.dead || a.flying || a.airborne));
  }

  private startPerform(id: string, clips: MoveClips, from: number, o: PerformOpts = {}): void {
    const lead = this.perf && this.perf.cancel >= 1 ? this.lastEnv : 0;
    this.stopPerform();
    const act = (clip: THREE.AnimationClip) => {
      const x = this.mixer.clipAction(clip);
      x.setLoop(THREE.LoopOnce, 1);
      x.clampWhenFinished = true;
      x.reset();
      x.time = from;
      x.setEffectiveWeight(0);
      x.play();
      return x;
    };
    const moving = (this.last?.speed ?? 0) > MOVE_MIN;
    const tm = o.timing;
    this.perf = {
      id,
      clips,
      upper: act(clips.upper),
      lower: act(clips.lower),
      t: from,
      from,
      still: moving ? 0 : 1,
      cancel: 1,
      timing: tm,
      skill: o.skill ?? '',
      combo: o.combo ?? -1,
      reach: Math.min(LUNGE_MAX, o.reach ?? 0),
      fired: tm ? hitsPassed(tm, from) : 0,
      recovered: false,
      lead,
    };
    if (tm) this.emit(this.perf, 'windup', 0);
    // Đòn một lần của clip nền (vd. attack 1,2s của Tripo) nhường chỗ cho động tác chiêu; clip chồng theo phần thân cũng vậy.
    if (this.shot) this.shot.left = Math.min(this.shot.left, FADE_OUT_SHOT);
    if (this.layer) this.layer.left = Math.min(this.layer.left, this.layer.fadeOut);
    this.attacks++;
  }

  private stopPerform(): void {
    const p = this.perf;
    if (!p) return;
    p.upper.stop();
    p.lower.stop();
    this.perf = null;
  }

  /** Đồng hồ animation của động tác chiêu đang phát (giây từ lúc bấm, dừng khi hit-stop) và id chiêu; null nếu không có (K-6). */
  performClock(): { t: number; skill: string } | null {
    const p = this.perf;
    return p && p.timing && p.cancel >= 1 ? { t: p.t, skill: p.skill } : null;
  }

  private updatePerform(dt: number, a: AnimState): void {
    const q = this.pendingPerform;
    if (q) {
      q.left -= dt;
      if (q.left <= 0) {
        this.pendingPerform = null;
        const clips = this.performLib?.get(q.id);
        if (clips && this.canPerform(a)) this.startPerform(q.id, clips, q.from, q.o);
      }
    }
    const p = this.perf;
    if (!p) return;
    p.t += dt;
    const dur = p.clips.def.duration;
    if (!this.canPerform(a) && p.cancel >= 1) p.cancel = 0.999;
    if (p.cancel < 1) p.cancel -= dt / PERFORM_CANCEL;
    const tm = p.timing;
    if (tm && p.cancel >= 1) {
      // Sự kiện đúng khung: mốc `hitAt` phát một lần mỗi mốc theo đồng hồ animation (dừng khi hit-stop).
      const n = hitsPassed(tm, p.t);
      while (p.fired < n) this.emit(p, 'hit', p.fired++);
      if (!p.recovered && p.t >= tm.hitAt[tm.hitAt.length - 1]!) {
        p.recovered = true;
        this.emit(p, 'recovery', p.fired);
      }
      // Đã ra đòn mà đang đi lại → cắt thu về (cửa sổ hủy lấy từ dữ liệu chiêu).
      if (a.speed > MOVE_MIN && canCancel(tm, p.t, 'move')) this.cancelRecovery('move');
    }
    if (p.t >= dur || p.cancel <= 0) {
      if (p.cancel >= 1 && tm) this.emit(p, 'end', p.fired);
      this.stopPerform();
      return;
    }
    const still = a.speed <= MOVE_MIN ? 1 : 0;
    p.still += Math.sign(still - p.still) * Math.min(Math.abs(still - p.still), STILL_RATE * dt);
    const ramp = p.lead + (1 - p.lead) * Math.min(1, (p.t - p.from) / PERFORM_IN);
    const env = Math.min(ramp, (dur - p.t) / PERFORM_OUT) * Math.min(1, p.cancel);
    this.lastEnv = Math.max(0, env);
    // Có clip chồng theo phần thân (#C58): nhân thêm (1 + trọng số của nó) để động tác chiêu vẫn trội như khi clip đó phát toàn thân thay nền.
    p.upper.setEffectiveWeight(overlayWeight(env) * (1 + this.layerWU));
    p.lower.setEffectiveWeight(overlayWeight(env * p.still) * (1 + this.layerWL));
  }

  /** Model dùng được clip chồng theo phần thân: có thư viện động tác (người chơi) và rig người để lọc xương. */
  private get layered(): boolean {
    return !!this.performLib && !!this.feet;
  }

  /** Bắt đầu clip chồng theo phần thân (thay lớp cũ, vào từ độ mạnh của lớp cũ để không tụt về nền giữa hai clip). */
  private startLayer(kind: Layer['kind'], clip: THREE.AnimationClip, rate: number, sec: number, fadeIn: number, fadeOut: number, amp = 1): void {
    const m = maskedPair(clip, this.feet!);
    const lead = this.layer && this.layer.kind !== 'hit' && kind !== 'hit' ? this.layer.env : 0;
    this.stopLayer();
    const act = (c: THREE.AnimationClip) => {
      const x = this.mixer.clipAction(c);
      x.setLoop(THREE.LoopOnce, 1);
      x.clampWhenFinished = true;
      x.reset();
      x.timeScale = rate;
      x.setEffectiveWeight(0);
      x.play();
      return x;
    };
    const moving = (this.last?.speed ?? 0) > MOVE_MIN;
    this.layer = {
      kind,
      name: clip.name,
      upper: act(m.upper),
      lower: kind === 'hit' ? null : act(m.lower),
      age: 0,
      left: sec,
      fadeIn,
      fadeOut,
      amp,
      lead,
      still: moving ? 0 : 1,
      env: lead,
      moved: 0,
    };
  }

  private stopLayer(): void {
    const L = this.layer;
    this.layerWU = this.layerWL = 0;
    if (!L) return;
    L.upper.stop();
    L.lower?.stop();
    this.layer = null;
  }

  private updateLayer(dt: number, a: AnimState): void {
    const L = this.layer;
    if (!L) return;
    L.age += dt;
    L.left -= dt;
    const moving = a.speed > MOVE_MIN;
    if (L.kind === 'clip') {
      L.moved = moving ? L.moved + dt : 0;
      if (L.moved >= LAYER_YIELD_SEC) L.left = Math.min(L.left, L.fadeOut);
    }
    if (L.left <= 0 || !this.canPerform(a)) {
      this.stopLayer();
      return;
    }
    const still = moving ? 0 : 1;
    L.still += Math.sign(still - L.still) * Math.min(Math.abs(still - L.still), STILL_RATE * dt);
    const ramp = L.lead + (1 - L.lead) * Math.min(1, L.age / L.fadeIn);
    L.env = Math.max(0, Math.min(ramp, L.left / L.fadeOut)) * L.amp;
    this.layerWU = overlayWeight(L.env);
    this.layerWL = L.lower ? overlayWeight(L.env * L.still) : 0;
    L.upper.setEffectiveWeight(this.layerWU);
    L.lower?.setEffectiveWeight(this.layerWL);
  }

  private onHit(): void {
    this.pendingHit = -1;
    // Đang cắn thì không cắt ngang (đọc được đòn quan trọng hơn); chết rồi thì thôi.
    if (this.dead || this.shot?.state === 'attack' || this.perf || (this.base && this.holdStates.has(this.base)))
      return;
    // Đang ngã/đứng dậy thì không giật thêm.
    if (this.shot?.lie !== undefined || this.shot?.next) return;
    // Clip chiêu chồng theo phần thân: như đòn đang phát, không cắt ngang.
    if (this.layer?.kind === 'cast') return;
    const o = this.hitOpts;
    this.hitOpts = null;
    const name = this.dirHits && o ? this.hitClipFor(o) : undefined;
    if (!this.layered) {
      this.playShot('hit', name, 1);
      return;
    }
    // Người chơi (#C58): đang giật thì không phát lại từ đầu (bị đánh dồn dập không thành chuỗi giật đứng hình).
    if (this.layer?.kind === 'hit' || (this.shot?.state === 'hit' && this.shot.action.time < HIT_REARM)) return;
    const clipName = name ?? clipFor('hit', this.map, this.hasClip);
    const clip = clipName ? this.clips.get(clipName) : undefined;
    if (!clip) return;
    if ((this.last?.speed ?? 0) > MOVE_MIN) {
      // đang chạy: giật thân trên ngắn, chân chạy tiếp
      this.startLayer('hit', clip, HIT_LAYER_RATE, HIT_LAYER_SEC, HIT_LAYER_IN, HIT_LAYER_OUT, HIT_LAYER_AMP);
      return;
    }
    this.stopLayer();
    this.playShot('hit', clipName ?? undefined, 1, clip.duration > HIT_STILL_SEC ? HIT_STILL_SEC : undefined);
  }

  /** Clip trúng đòn theo hướng và mức đòn (người có thư viện K-3): nặng → `hit_heavy`, còn lại theo phía bị đánh. */
  private hitClipFor(o: HitOpts): string | undefined {
    if (o.heavy && this.clips.has('hit_heavy')) return 'hit_heavy';
    if (!o.dirX && !o.dirZ) return undefined;
    const list = HIT_CLIPS[hitDirOf(this.root.rotation.y, o.dirX ?? 0, o.dirZ ?? 0)];
    return list[this.hitAlt++ % list.length];
  }

  private action(state: CharState): THREE.AnimationAction | null {
    const name = clipFor(state, this.map, this.hasClip);
    if (!name) return null;
    let act = this.actions.get(name);
    if (!act) {
      act = this.mixer.clipAction(this.clips.get(name)!);
      this.actions.set(name, act);
    }
    return act;
  }

  private enterBase(state: CharState, fade: number): void {
    this.base = state;
    const act = this.action(state);
    if (!act) return;
    // clip di chuyển đang là clip hiện hành (không phải đòn chen giữa): mới chép pha / hãm chân
    const from = this.current;
    const fromLoco = !!from && from !== act && from === this.locoAct;
    this.locoAct = LOCO_STATES.has(state) ? act : null;
    if (state === 'death') {
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.reset();
      act.timeScale = this.rates.death ?? 1;
    } else {
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.clampWhenFinished = false;
      // Clip đang tắt dần (vd. vừa ra khỏi một đòn) thì chạy tiếp từ chỗ cũ, không giật về khung đầu.
      // Đổi giữa hai clip di chuyển (đi ↔ chạy): chép pha chuẩn hóa để bước chân nối tiếp, không tua về khung đầu (#C54).
      if (!act.isRunning() && act !== this.current)
        act.time = fromLoco && LOCO_STATES.has(state) ? (from!.time / Math.max(1e-3, from!.getClip().duration)) * act.getClip().duration : 0;
    }
    // Dừng lại: clip chạy đang tắt dần chậm nhịp, chân hạ về tư thế đứng thay vì còn sải tiếp trong lúc trộn.
    if (this.crispLoco && fromLoco && !LOCO_STATES.has(state)) from!.timeScale *= STOP_LEG_RATE;
    this.fadeTo(act, fade);
  }

  private playShot(state: CharState, name?: string, rateOverride?: number, dur?: number, next?: string, lie = false): void {
    let act: THREE.AnimationAction | null;
    if (name && this.clips.has(name)) {
      act = this.actions.get(name) ?? null;
      if (!act) {
        act = this.mixer.clipAction(this.clips.get(name)!);
        this.actions.set(name, act);
      }
    } else act = this.action(state);
    if (!act) return;
    const clip = act.getClip();
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    const rate = rateOverride ?? this.rates[state] ?? 1;
    act.timeScale = rate;
    act.reset();
    this.fadeTo(act, FADE_IN_SHOT);
    this.shot = { state, action: act, left: dur ?? clip.duration / rate + (lie ? KNOCK_LIE : 0), next, lie: lie ? 0 : undefined };
  }

  /**
   * Phát một clip của thư viện theo tên, một lần, rồi về nền (sân khấu idle: victory, dodge, ult_*). Đòn trúng không cắt ngang (như động tác đòn).
   * false nếu đã chết hoặc thư viện không có clip.
   * Người chơi (#C58): clip chồng theo phần thân, nền (đứng/chạy) vẫn chạy bên dưới. `cast`: đang chạy thì thân trên ra chiêu, chân chạy tiếp;
   * clip phụ (vào sân, thắng, idle hiếm) lúc đang đi thì bỏ (trả false), đi lại giữa chừng thì nhường.
   */
  playClip(name: string, rate = 1, o: ClipOpts = {}): boolean {
    const clip = this.clips.get(name);
    if (this.dead || !clip) return false;
    if (!this.layered) {
      this.pendingMove = null;
      this.playShot('attack', name, rate);
      return true;
    }
    if (!o.cast && (this.last?.speed ?? 0) > MOVE_MIN) return false;
    this.pendingMove = null;
    // đòn một lần toàn thân đang phát (đòn thường, trúng đòn, ngã) nhường cho clip này như khi clip phát toàn thân thay nó
    const sh = this.shot;
    if (sh && !sh.move) {
      sh.next = undefined;
      sh.left = Math.min(sh.left, FADE_OUT_SHOT);
    }
    const r = Math.max(1e-3, rate);
    this.startLayer(o.cast ? 'cast' : 'clip', clip, r, clip.duration / r, FADE_IN_SHOT, FADE_OUT_SHOT);
    return true;
  }

  private startMove(clip: string, rate: number, impact: number, from = 0, strike = false): void {
    let act = this.actions.get(clip);
    if (!act) {
      act = this.mixer.clipAction(this.clips.get(clip)!);
      this.actions.set(clip, act);
    }
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    act.timeScale = rate;
    act.reset();
    act.time = from;
    this.fadeTo(act, SKIN_TUNE.moveFade);
    // Trạng thái 'attack': trúng đòn không cắt ngang động tác (xem onHit).
    this.shot = { state: 'attack', action: act, left: (act.getClip().duration - from) / rate, move: true, impact, strike };
  }

  private fadeTo(next: THREE.AnimationAction, fade: number): void {
    const prev = this.current;
    next.enabled = true;
    next.paused = false;
    next.play();
    if (prev && prev !== next && fade > 0) {
      next.crossFadeFrom(prev, fade, false);
    } else {
      if (prev && prev !== next) prev.stop();
      next.stopFading();
      next.setEffectiveWeight(1);
    }
    this.current = next;
  }

  private applyLod(level: number): void {
    if (level === this.lodLevel) return;
    this.lodLevel = level;
    // Chỉ LOD0 đổ bóng: pass bóng vẽ lại cả lưới, ở xa bóng nhỏ không thấy khác.
    for (let i = 0; i < this.lods.length; i++)
      for (const m of this.lods[i]!) {
        m.visible = i === level;
        // Phụ kiện đồ bộ (`userData.noShadow`) không đổ bóng: nhỏ, và mỗi mesh đổ bóng là thêm một draw call ở pass bóng.
        m.castShadow = i === level && level === 0 && !m.userData.noShadow;
      }
    this.onLod(level);
  }

  /** Lớp con ẩn/gộp phần phụ (vd. hào quang phi kiếm) theo mức LOD. */
  protected onLod(_level: number): void {}
}

/**
 * Dời cây xương của `scene` sang `rig` (ngoài cảnh). Mỗi xương gốc giữ biến đổi của cha cũ (vd. Armature scale 0,01 của
 * Mixamo) qua một nhóm đệm, nên ma trận xương trong `rig` bằng ma trận trong hệ `scene`. Mesh có xương chuyển sang
 * `DetachedBindMode`: đỉnh = matrixWorld(mesh) · bindMatrix⁻¹ · xương(hệ scene) · boneInverse · bindMatrix, đúng vì
 * bindMatrix là ma trận của mesh trong hệ scene lúc bind.
 */
function detachRig(scene: THREE.Object3D, rig: THREE.Group): void {
  scene.updateMatrixWorld(true);
  const toScene = scene.matrixWorld.clone().invert();
  const tops: THREE.Bone[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Bone).isBone && !(o.parent as THREE.Bone | null)?.isBone) tops.push(o as THREE.Bone);
  });
  for (const b of tops) {
    const holder = new THREE.Group();
    holder.name = b.parent?.name ?? '';
    toScene.clone().multiply(b.parent!.matrixWorld).decompose(holder.position, holder.quaternion, holder.scale);
    holder.add(b);
    rig.add(holder);
  }
  scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).bindMode = THREE.DetachedBindMode;
  });
  rig.updateMatrixWorld(true);
}

/**
 * three gọi `skeleton.update()` (nhân ~60 ma trận xương với boneInverse) mỗi khung cho mọi mesh có xương được vẽ, kể cả
 * khi bộ xương không đổi (M6-3, profile 100 người ở rừng: ~1,5 ms/khung). Với cây xương tách khỏi cảnh, ma trận xương
 * chỉ đổi khi `rig.updateMatrixWorld` chạy (mixer cập nhật: LOD1 12 Hz, LOD2 8 Hz, ngoài khung nhìn thì không), nên
 * đếm phiên bản ở đó và bỏ qua `skeleton.update()` khi phiên bản chưa đổi. Trả về hàm tăng phiên bản cho chỗ đổi xương
 * ngoài mixer (lò xo, kiếm đổi socket).
 */
function skipUnchangedSkeletons(scene: THREE.Object3D, rig: THREE.Object3D): () => void {
  let version = 0;
  const updateRig = rig.updateMatrixWorld.bind(rig);
  rig.updateMatrixWorld = (force?: boolean) => {
    version++;
    updateRig(force);
  };
  const seen = new Set<THREE.Skeleton>();
  scene.traverse((o) => {
    const sk = (o as THREE.SkinnedMesh).skeleton;
    if (!sk || seen.has(sk)) return;
    seen.add(sk);
    let at = -1;
    sk.update = function (this: THREE.Skeleton) {
      if (at === version) return;
      at = version;
      THREE.Skeleton.prototype.update.call(this);
    };
  });
  return () => {
    version++;
  };
}

/** Quái dùng model có xương; cùng interface với `MonsterModel` (model khối). */
const _wq0 = new THREE.Quaternion();
const _wq1 = new THREE.Quaternion();
const _wq2 = new THREE.Quaternion();
const _wq3 = new THREE.Quaternion();
const _wf = new THREE.Quaternion();
const _wz = new THREE.Vector3(0, 0, 1);

export class SkinnedMonster extends SkinnedCharacter implements MonsterView {
  private moves: Partial<Record<BossMoveKind, BossMove>>;
  /** Vật rời (kiếm) bám theo một xương: cây xương đã tách khỏi cảnh (`detachRig`) nên không thể gắn mesh làm con xương, mỗi khung chép ma trận xương sang mesh. */
  private props: { bone: THREE.Object3D; mesh: THREE.Object3D; local: THREE.Matrix4 }[] = [];

  constructor(
    readonly def: MonsterDef,
    o: Omit<SkinnedOpts, 'scale'> & { moves?: Partial<Record<BossMoveKind, BossMove>> },
  ) {
    super({ ...o, scale: def.scale });
    this.moves = o.moves ?? {};
    this.holdStates = new Set<CharState>(['cast', 'stun']);
    this.glideCut = true;
    this.hit.feel = HIT_FEEL[bodyClassOf(def)];
    // Ragdoll nhẹ (Thân Pháp T5) chỉ cho quái thường, không cho boss.
    this.ragEnabled = !def.boss;
  }

  /**
   * Gắn vật rời vào xương `boneName` (DV-2 đợt 3: kiếm Tẫn Hỏa của Kiếm Cơ). Trục +Y của mesh hướng lên trời ở tư thế nghỉ
   * (cùng quy ước kiếm người chơi), gốc mesh ở tâm xương, `scale` nhân kích thước. False nếu không có xương.
   */
  mountProp(boneName: string, mesh: THREE.Object3D, scale: number): boolean {
    const bone = this.rig.getObjectByName(boneName);
    if (!bone) return false;
    this.rig.updateMatrixWorld(true);
    const q = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    const local = new THREE.Matrix4().compose(new THREE.Vector3(), q, new THREE.Vector3(scale, scale, scale));
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    this.inner.add(mesh);
    this.props.push({ bone, mesh, local });
    this.syncProps();
    return true;
  }

  /** Bóng tiếp xúc Thủy Mặc (`tmBossGroundMark`): gắn vào `root` (không nghiêng/chìm theo thân), y bám mặt đất mỗi khung. */
  private groundMark: THREE.Mesh | null = null;
  setGroundMark(mesh: THREE.Mesh): void {
    this.groundMark?.removeFromParent();
    this.groundMark = mesh;
    this.root.add(mesh);
  }

  override update(realDt: number, a: AnimState): void {
    super.update(realDt, a);
    this.syncProps();
    const mk = this.groundMark;
    if (mk) {
      // Bóng nằm trên mặt đất dưới chân dù boss bay lơ lửng/giật lùi (root nâng theo `hover`); nhạt theo độ cao, tan khi gục, ẩn cùng thân.
      const r = this.root;
      tmBossMarkPlace(mk, r, groundAt(r.position.x, r.position.z), this.deadFor, this.inner.visible);
    }
  }

  /** Cánh vỗ (DV-2 đợt 4): xương gốc `dtl_wing_<chuỗi>_<l|r>` do chr_v3.py dựng, các đốt sau là lò xo `dtl_o_wing_*`. Null khi chưa dò. */
  private wings: { bone: THREE.Bone; rest: THREE.Quaternion; sign: number; amp: number; phase: number }[] | null = null;
  private flapT = 0;

  protected override postPose(dt: number, a: AnimState): void {
    if (!this.wings) {
      this.wings = [];
      this.rig.traverse((o) => {
        const m = /^dtl_wing_(up|mid|low)_(l|r)$/.exec(o.name);
        if (!m || !(o as THREE.Bone).isBone) return;
        const amp = m[1] === 'up' ? 1 : m[1] === 'mid' ? 0.8 : 0.55;
        this.wings!.push({
          bone: o as THREE.Bone,
          rest: o.quaternion.clone(),
          sign: m[2] === 'l' ? 1 : -1,
          amp,
          phase: m[1] === 'low' ? 0.8 : m[1] === 'mid' ? 0.3 : 0,
        });
      });
    }
    if (!this.wings.length || this.lodLevel > 1 || a.dead) return;
    const moving = a.speed > 0.5;
    const fast = a.casting || a.combat ? 1.4 : moving ? 1.1 : 0.45;
    this.flapT += dt * fast;
    this.rig.updateMatrixWorld(true);
    const rigInv = _wq0.copy(this.rig.getWorldQuaternion(_wq1)).invert();
    for (const w of this.wings) {
      const ang = (moving ? 0.26 : 0.13) * w.amp * Math.sin(this.flapT * Math.PI * 2 * 0.9 + w.phase * Math.PI);
      const par = w.bone.parent;
      if (!par) continue;
      // Phép xoay quanh trục trước-sau của mô hình (Z của cây xương), cùng chiều với cánh trái (+X) đưa đầu cánh lên.
      _wf.setFromAxisAngle(_wz, ang * w.sign);
      const pr = _wq2.copy(par.getWorldQuaternion(_wq3)).premultiply(rigInv);
      w.bone.quaternion.copy(pr).invert().multiply(_wf).multiply(pr).multiply(w.rest);
    }
  }

  private syncProps(): void {
    for (const p of this.props) {
      p.mesh.matrix.multiplyMatrices(this.scene.matrix, p.bone.matrixWorld).multiply(p.local);
      p.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  bossMove(kind: BossMoveKind, delay: number): boolean {
    const m = this.moves[kind];
    return !!m && this.playMove(m.clip, m.impact, delay, kind === 'strike');
  }
}
