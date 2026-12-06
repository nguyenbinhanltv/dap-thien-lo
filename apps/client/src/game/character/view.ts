import type * as THREE from 'three/webgpu';
import type { LocoDir, MonsterDef, SkillTiming } from '@dtl/shared';
import type { HitOpts, HitReact } from '../combat/hitreact';
import { FLAGS, readFlags } from '../../base/flags';
import type { GaitRead, LabPose, LayerRead } from './animLayers';

/** Trạng thái hiển thị một nhân vật/quái nhận mỗi khung (chỉ trình bày, suy từ trạng thái server). */
/** Tùy chọn `playClip` (#C58). */
export interface ClipOpts {
  /** Clip chiêu: đang chạy thì thân trên ra chiêu, chân chạy tiếp. Thiếu = clip phụ (vào sân, thắng, idle hiếm): đang đi thì bỏ, đi lại giữa chừng thì nhường. */
  cast?: boolean;
}

export interface AnimState {
  /** Tốc độ ngang (m/s). */
  speed: number;
  flying: boolean;
  /** Ngự không (E3-K): đang bay mà không cần kiếm (Nguyên Anh, trong 30 m so với mặt đất). */
  sky?: boolean;
  meditating: boolean;
  dead: boolean;
  casting: boolean;
  airborne: boolean;
  /** Đang giao chiến (quái đuổi/đánh): đứng yên thì dùng tư thế thủ thay vì idle thường. */
  combat?: boolean;
  /** Hướng đi so với hướng nhìn (K-4): đi lùi/ngang khi nhân vật nhìn mục tiêu. Bỏ trống = đi tới. */
  moveDir?: LocoDir;
  /** Góc hướng đi so với hướng nhìn (rad, 0 = tới, +π/2 = trái, ±π = lùi), liên tục: nhân vật v3 trộn 8 hướng. Bỏ trống = 0. */
  moveAngle?: number;
  /**
   * Hướng vận tốc TỨC THỜI trong thế giới (rad, cùng quy ước hướng nhìn: `atan2(vx, vz)`), không làm mượt; bỏ trống khi gần như đứng yên.
   * Nhịp đảo chiều gấp (Thân Pháp T2) cần biết ngay khung đầu, `moveAngle` đã làm mượt nên trễ ~70 ms.
   */
  heading?: number;
  /** Điểm nhìn (thế giới) của mục tiêu đang chọn: nhân vật v3 quay đầu nhìn theo, giới hạn góc. */
  lookAt?: { x: number; y: number; z: number };
  /** Boss bị ngắt chú hoặc mất thế (cờ MF_STUN). */
  stunned?: boolean;
  /**
   * Phần `dt` (giây) của khung mà đồng hồ trận KHÔNG chạy (chế độ chơi tay: khựng đòn của người chơi dừng `ActionSim`, #C47): animation của quái
   * chỉ tiến `dt − clockLag` để khung chạm của đòn đang gồng đứng cùng mô phỏng. Bỏ trống = ngoài chế độ chơi tay (giờ thật, như cũ).
   */
  clockLag?: number;
}

/**
 * Đòn lớn của boss có vùng báo trước (M5-5): `slam` vùng tròn, `sweep` vùng chữ nhật/quạt từ boss. `strike` (#C41): đòn thường của Ải Chủ ở
 * chế độ chơi tay, clip `attack` phát sao cho khung đớp / chém trùng khung sát thương của `ActionSim` (chỉ skin có số đo khung trong clip).
 */
export type BossMoveKind = 'slam' | 'sweep' | 'strike';

/**
 * Lớp hiển thị một nhân vật: model khối (`Humanoid`, `MonsterModel`) hoặc model có xương
 * (`SkinnedCharacter`). `EntityManager` chỉ làm việc qua interface này.
 */
export interface CharacterView {
  /** Gốc đặt vào cảnh; vị trí/hướng do `EntityManager` ghi. */
  readonly root: THREE.Group;
  /** Chiều cao (m, đã tính scale) cho nhãn, thanh máu, điểm ngắm. */
  readonly height: number;
  /** Phản ứng trúng đòn (hit-stop, chớp, giật lùi, rung). */
  readonly hit: HitReact;
  /** Ra đòn (một lần). */
  attack(o?: AttackOpts): void;
  /**
   * Phát động tác của một chiêu (pose id, M3-4). Trả false nếu model không có động tác này (gọi `attack()` thay);
   * true nếu đã nhận, kể cả khi bỏ qua vì đang bay/trên không/chết (server không cho ra chiêu). Muốn biết động tác
   * có thật sự phát không thì hỏi `performing(pose)`.
   */
  perform?(pose: string, o?: PerformOpts): boolean;
  /**
   * Vặn thân trên (rad, quanh trục đứng, + = cùng chiều tăng yaw) so với hông/chân (vòng #C60): ra chiêu lúc đang chạy thì gốc model giữ hướng chạy,
   * cột sống vặn về hướng ngắm. Model không có rig người thì bỏ qua. `aimW` (0..1, #C75): trọng số chỉnh NGỰC đúng về hướng ngắm lúc giữ hướng ngắm
   * tới khung chém (bù phần lệch do độ đổ thân trên và một phần, có trần, do tư thế vai của clip); mờ vào/ra do bên gọi làm mượt.
   */
  setTwist?(rad: number, aimW?: number): void;
  /** Bậc phát sáng của vũ khí theo cường hóa (0, 1 từ +7, 2 từ +10); model không hỗ trợ thì bỏ qua. */
  setWeaponGlow?(stage: number): void;
  /** Thân Pháp (TP-3): hướng tu của nhân vật (khóa `PATH_TP`, undefined = chưa bật riêng) để chạy lớp riêng của hướng đó (idle, lướt thấp, nét kéo); model không hỗ trợ thì bỏ qua. */
  setTpPath?(path: string | undefined): void;
  /** Bỏ động tác đang chờ (`delay`) và tắt nhanh động tác chưa tới lúc ra đòn (vd. niệm chú bị phá). */
  cancelPerform?(): void;
  /** Di chuyển/lướt hủy phần thu về của động tác chiêu đang phát, nếu đã qua mốc hủy trong dữ liệu chiêu (K-4). */
  cancelRecovery?(kind: 'move' | 'dash'): boolean;
  /** Lướt hiển thị: hình bắt đầu ở (fromX, fromZ) thế giới rồi trượt về vị trí thật trong `dur` giây (K-4). */
  /** Vị trí ngang thật của thân đang vẽ (đã cộng độ lệch lướt/trượt), để vòng chân luôn nằm dưới chân. Ghi vào `out` (x, z). */
  footXZ?(out: { x: number; z: number }): void;
  dashFrom?(fromX: number, fromZ: number, dur: number, strike?: boolean): void;
  /**
   * Phát một clip thư viện theo tên một lần rồi về nền (sân khấu idle); false nếu không có clip, đã chết, hoặc clip phụ (không `cast`)
   * gọi lúc người chơi đang chạy (#C58).
   */
  playClip?(name: string, rate?: number, o?: ClipOpts): boolean;
  /** Bị hất ngã rồi đứng dậy (K-4). */
  knockdown?(): void;
  /** Đồng hồ animation chiêu đang phát (K-6): bùng nổ VFX hẹn theo đồng hồ này để khớp hitAt kể cả khi hit-stop. */
  performClock?(): { t: number; skill: string } | null;
  /** Nghe sự kiện chiêu (K-4). */
  onSkillEvent?: ((e: SkillEvent) => void) | null;
  /** Đang phát (hoặc đang chờ phát) động tác `pose`. */
  performing?(pose: string): boolean;
  hitReact(o: HitOpts): void;
  update(dt: number, a: AnimState): void;
  /**
   * Boss vừa thả vùng báo trước: phát động tác đòn lớn sao cho lúc chạm khớp lúc vùng nổ sau `delay` giây.
   * Trả false nếu model không có động tác này.
   */
  bossMove?(kind: BossMoveKind, delay: number): boolean;
  /** Khoảng cách tới người xem (m): chọn LOD và tần số cập nhật animation. Model khối bỏ qua. */
  setViewDistance?(d: number): void;
  /** LOD/bóng/nhịp mixer theo camera và suất LOD0 (EntityManager, M3-9). Model khối bỏ qua. */
  setView?(v: { dist: number; inView: boolean; allowLod0: boolean; self?: boolean; minLod?: number }): void;
  dispose(): void;
  /**
   * Cho vệt/hạt theo nhân vật (render/vfx/trail.ts, M4-5); model không có thì không sinh hiệu ứng đó.
   * `steps`: số bước chân khi chạy (tăng mỗi lần chân chạm đất); `attacks`: số lần ra đòn;
   * `hasSword`: có kiếm sau lưng; `grounded`: đang đứng trên đất ở khung gần nhất.
   */
  readonly steps?: number;
  /**
   * Số lần bàn chân THẬT chạm đất (dò từ độ cao mũi bàn chân sau mọi lớp animation, `character/footPlant.ts`), và `plantSense`: khung vừa rồi model có
   * lấy mẫu bàn chân hay không (chỉ LOD0 đang hiện). Tiếng bước chân (`audio/footsteps.ts`) phát theo `plants` khi `plantSense`, không thì theo quãng đường.
   */
  readonly plants?: number;
  readonly plantSense?: boolean;
  readonly attacks?: number;
  readonly hasSword?: boolean;
  /** Gốc và mũi lưỡi kiếm (thế giới) nếu kiếm đang cầm tay (K-6). */
  bladePoints?(base: THREE.Vector3, tip: THREE.Vector3): boolean;
  readonly grounded?: boolean;
  /** Cổng soi mixer cho xưởng animation của phòng thử; model khối không có. */
  labAnim?(): LabAnimPort;
}

/**
 * Cổng soi animation cho xưởng animation của phòng thử (Diễn Võ Trường V2d, `game/debug/animWorkshop.ts`). Chỉ công cụ phòng thử dùng;
 * game không đọc gì ở đây.
 */
export interface LabAnimPort {
  mixer: THREE.AnimationMixer;
  /** Cây xương mà mixer điều khiển. */
  rig: THREE.Object3D;
  /** Cây xương tách khỏi cảnh (`SkinnedCharacter`): vật có `matrixWorld` đưa hệ của cây xương ra thế giới. Bỏ trống = cây xương nằm trong cảnh. */
  space?: THREE.Object3D;
  /** Mọi clip model biết, theo tên. */
  clips: ReadonlyMap<string, THREE.AnimationClip>;
  /**
   * `pre` (nếu đặt) chạy ngay TRƯỚC mỗi lần `mixer.update`: xưởng ép một clip đứng ở một mốc thời gian để tua. `repose` = true: khung kế chạy lại
   * mixer + mọi lớp sau mixer ở ĐÚNG mốc hiện tại dù đang Dừng (dt = 0), rồi tự về false (bật/tắt lớp xử lý lúc Dừng thấy hình đổi ngay, DV2-2b).
   */
  hook: { pre: (() => void) | null; repose?: boolean };
  /** Trọng số đang áp của từng lớp xử lý sau mixer ở khung gần nhất (DV2-2b, `animLayers.ts`); model không có rig người thì không có. */
  layers?(out: LayerRead): LayerRead;
  /** Hướng hông / ngực / hướng ngắm + chỗ ghim chân cho lớp vẽ kiểm tra (DV2-2b). */
  pose?(out: LabPose): LabPose;
  /** Dáng đi mỗi khung cho phòng di chuyển (DV2-2c): chân, chậu, đầu, ghim, độ duỗi, hướng ngực/vai/hông/lưỡi kiếm. Chỉ đọc, không cấp phát. */
  gait?(out: GaitRead): GaitRead;
  /**
   * Thư viện pose nướng LƯỜI pose có khung trúng (chỉ nướng khi game cần) nên `clips` chưa có chúng: `poseClips` liệt kê mọi clip `pose_<id>` (cả pose
   * chưa nướng, không nướng gì), `bakePose` nướng và trả clip của một tên `pose_<id>` (danh mục clip của Diễn Võ Trường soi được mọi pose).
   */
  poseClips?(): { name: string; dur: number }[];
  bakePose?(name: string): THREE.AnimationClip | undefined;
}

/** Sự kiện từ máy trạng thái chiêu (K-4), phát đúng khung hình: VFX, âm thanh, rung camera đăng ký ở đây (K-6, K-7). */
export interface SkillEvent {
  kind: 'windup' | 'hit' | 'recovery' | 'cancel' | 'end';
  /** Id chiêu (rỗng nếu động tác không gắn chiêu). */
  skill: string;
  /** Mốc `hitAt` thứ mấy (0-based) khi `kind` = 'hit'; còn lại là số mốc đã qua. */
  index: number;
  /** Đòn thứ mấy của chuỗi đánh thường (0-based), -1 nếu không phải chuỗi. */
  combo: number;
  /** Giây kể từ lúc bấm (theo đồng hồ animation, dừng khi khựng hit-stop). */
  t: number;
  /** Đòn đẩy lùi (đòn cuối chuỗi). */
  kb: boolean;
  /** Chỉ ở `windup`: số giây (đồng hồ animation) còn lại tới mốc `hitAt` đầu tiên, để lên lịch tiếng vung (K-7). */
  hitIn?: number;
}

/** Đòn dự phòng (clip của asset, không có pose chiêu): thông tin để phát sự kiện `windup`/`hit` đúng khung (NV3-A3). */
export interface AttackOpts {
  skill?: string;
  combo?: number;
  kb?: boolean;
}

export interface PerformOpts {
  /** Thời gian của chiêu (từ dữ liệu) để máy trạng thái phát sự kiện `hitAt` và cắt thu về khi di chuyển/lướt (K-4). */
  timing?: SkillTiming;
  skill?: string;
  /** Đòn thứ mấy của chuỗi đánh thường. */
  combo?: number;
  /** Tầm lao người hiển thị (m) về phía trước trong lúc vung (xem `lungeReach`). */
  reach?: number;
  /** Bắt đầu từ giây này của clip (bỏ bớt nhịp chuẩn bị để lúc ra đòn khớp với hiệu ứng vừa tới). */
  from?: number;
  /** Chờ bao lâu (giây) rồi mới phát. */
  delay?: number;
  /**
   * Bù trễ mạng (giây): dời khung trúng ĐẦU TIÊN muộn thêm chừng này bằng cách diễn chậm nhịp vào thế, động tác vẫn bắt đầu ngay khi bấm.
   * Dùng cho đòn dự đoán của chính mình: sát thương server về muộn hơn khung trúng dự đoán đúng một vòng mạng, không bù thì tiếng trúng,
   * khựng hình và số sát thương rơi sau nhát chém. Model không hỗ trợ thì bỏ qua.
   */
  lag?: number;
  /** Động tác nền không phải đòn đánh (idle đặc trưng): không tính vào `attacks`, không vào thế đấu/rút kiếm (`combatT`). */
  ambient?: boolean;
  /** `false`: không lao thân tới vào đòn (lớp thân `lungeBody` của bộ kt) — vung khi đang chạy, thân đã đi theo mô phỏng (#C53). */
  lunge?: boolean;
}

export interface MonsterView extends CharacterView {
  readonly def: MonsterDef;
}

/** `?models=legacy`: luôn dùng model khối (so sánh, hoặc khi model mới lỗi). */
export function legacyModelsRequested(search?: string): boolean {
  return (search === undefined ? FLAGS : readFlags(search)).legacyModels;
}
