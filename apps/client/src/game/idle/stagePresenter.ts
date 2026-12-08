// Lớp trình bày của sân khấu trận: biến `Cue` + trạng thái thực thể của một `CueSource` thành hình trên engine HIỆN CÓ.
// Tổng hợp đúng các thông điệp server vẫn gửi (`FxMsg`, `DmgMsg`) và một `WorldView` giả cho `EntityManager`, nên clip chiêu, VFX timeline,
// SFX, số sát thương, hit-stop, cái chết quái… dùng nguyên đường ống cũ. Thêm: thanh máu/banner (`StageOverlay`), cue hoãn tới lúc kiếm chạm,
// VFX kéo dài (tư thế/trận/hiện thân), dấu cơ chế Ải Chủ, cut-in, clip chiến đấu nhân vật (`clips.onCue`), Phân Ảnh Luận Đạo.
// KHÔNG biết nguồn là phát lại hay trận sống: tốc độ/bỏ qua/hàng trận/camera đạo diễn do chủ (`IdleStage`, sau này ActionStage) lo.
// CHỈ là lớp hình ở máy mình: không gửi gì lên server, không quyết kết quả trận.
import { CUTIN_3D, CUTIN_3D_OFFSET, cutinArtUrl, cutinMode, cutinSeconds } from './cutin';
import { getIdleSettings } from '../../ui/idle/idleSettings';
import { MONSTER, SKILL, SKILLS, METHOD_SKILLS, METHODS, pathOf, t } from '@dtl/content';
import { ACTION_DT, MS_CHASE, MS_DEAD, MS_IDLE, PF_DEAD, IDLE_LT_MODEL, type DmgMsg, type FxMsg, type LocoDir } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import type { MState, PState, WorldView } from '../entities/entities';
import type { Game } from '../engine';
import { applyDmgMsg } from './bridge';
import { STAGE_PUNCH, stageHitTr } from './hitTierMap';
import type { Director } from './director';
import type { PvpRunInfo } from './mock';
import { displayState, foesOf, SWING_LEAD, type Cue, type StageEnt } from './replay';
import type { CueSource } from './cueSource';
import { idleMusic } from '../audio/idleMusic';
import { hasKiemFx, LEGACY_FX_SKIP } from '../fx/skillFx';
import { KIEM_HIT_DELAY } from '../fx/kiemSkills';
import { claimedSkillFx } from '../fx/fxClaim';
import { LONG_UYEN_FX, longUyenFx, longUyenFxIfAny, longUyenReplaces, luHitTime, swordOfModel, type LuSword } from '../fx/longUyenFx';
import { kiemFxIfAny } from '../../render/vfx/kiemFx';
import { armOf, ENRAGE_KIND, formationFxKey, holdFx, LINGER_FALLBACK_PALETTE, lingerOf, mechOnMe, playLinger, playMech, STANCE_PERIOD, stanceFxKey, summonCountOf, summonFxKey, type Held } from './mechFx';
import { StageOverlay, projectPx, type BarItem } from './overlay';
import type { StageKind } from './stageLayout';
import { makeStageClips } from './clipApi';
import {
  AIM_BACK_LINGER,
  AimHold,
  CHEST_AIM_IN,
  CHEST_AIM_OUT,
  aimHoldSec,
  aimLocoSector,
  aimRunBack,
  aimYaw,
  bodyYawWhileAiming,
  LOCO_SNAP_HYST,
  locoDirOfSector,
  slewYaw,
  twistToward,
  TWIST_MAX,
  TWIST_MOVE_MIN,
  wrapAngle,
  type RenderPose,
} from '../action/renderLerp';
import type { CastAim } from '../action/liveSource';
import { heroKeyOf } from '../character/heroModels';

import * as THREE from 'three/webgpu';
import { float, uniform } from 'three/tsl';

const _top = new THREE.Vector3();
/** Số ô Kiếm Ý (methods.json `resource.max` của Lạc Kiếm Quyết). */
const KIEM_Y_MAX = METHODS.find((m) => m.resource?.id === 'kiem_y')?.resource?.max ?? 5;
/** Phân Ảnh: mờ như mực loãng (đục trung bình 0,38, nhấp nhẹ ±0,06) và nhuộm xám loang Thủy Mặc để nhìn là bóng, không lẫn người thật. */
const GHOST_ALPHA = 0.38;
const GHOST_PULSE = 0.06;
const GHOST_INK = new THREE.Color(0xa5aaa1);
const GHOST_TINT = 0.55;
/** Độ đục dùng chung của mọi vật liệu Phân Ảnh (uniform: nhấp nhẹ mỗi khung không phải chạm từng vật liệu). */
const ghostOpacity = uniform(GHOST_ALPHA);

let oppRingMesh: THREE.Mesh | null = null;
/** Vòng đánh dấu đối thủ (mẫu dùng chung, `userData.inkHull` để Phân Ảnh không nhân bản vật liệu). */
function oppRing(): THREE.Mesh {
  if (!oppRingMesh) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.02, 48),
      new THREE.MeshBasicMaterial({ color: 0x56636d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.09;
    m.renderOrder = 2;
    m.userData.inkHull = true;
    oppRingMesh = m;
  }
  return oppRingMesh.clone();
}

const PSTATE_KEYS = [
  'name', 'x', 'y', 'z', 'yaw', 'vy', 'gr', 'fl', 'lv', 'hp', 'mhp', 'mp', 'mmp', 'seq', 'wp', 'wg', 'g', 'art', 'mt', 'mk', 'hh',
] as const;

/** Công pháp đầu tiên của hướng tu `path` (để engine chọn màu/âm đòn theo hướng). */
function methodOfPath(path: string): string | undefined {
  return METHODS.find((m) => pathOf(m.id)?.id === path)?.id;
}

/** Khóa người chơi đối thủ trong `view.players` của trận Luận Đạo. */
export const OPP_ID = 'pvp_opp';

/** Giữ xác sau khi cue chết trễ được xả (giây), để thấy cú ngã sau khi kiếm chạm. */
const HOLD_DEAD_SEC = 1.0;
/** Chiêu diện rộng của bộ VFX Kiếm tu: vùng rơi = tâm cụm quái còn sống (không phải riêng quái bị nhắm). */
export const AOE_KIEM = new Set(['skl_van_kiem_quy_tong', 'skl_thien_kiem_vu', 'skl_thien_kiem_hoa_hinh', 'skl_nghich_kiem_chuyen_phong', 'skl_hoanh_kiem_pha_mach', 'skl_tran_kiem_vu']);
const SKILL_FX = new Map<string, string>();
/** Chiêu tối thượng theo dữ liệu (đòn của chúng là cấp "chiêu cuối" kể cả khi không nằm trong `ultIds` của trận, vd. đối thủ Luận Đạo). */
const ULT_SKILLS = new Set<string>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) {
  SKILL_FX.set(s.id, s.fx);
  if (s.ult) ULT_SKILLS.add(s.id);
}

/**
 * Điểm cắm cho API ánh xạ sự kiện trận → clip chiến đấu nhân vật (worker -337: cue_win, cue_enter, ult_*, clip chiêu mượn tạm, react_stun, react_knockdown, react_getup).
 * `onCue` trả true = đã tự phát hình cho cue này (bỏ qua ánh xạ clip cũ qua FxMsg); false = dùng đường cũ. Damage/số/hit-stop vẫn đi `DmgMsg`.
 */
export interface StageClipApi {
  onCue(cue: Cue, ctx: { eng: Game; ent(idx: number): StageEnt | undefined; monId(idx: number): string; combo: number; ultIds?: ReadonlySet<string> }): boolean;
}

/** Thông tin trận mà presenter cần (ngoài nguồn cue): loại đấu trường, hướng tu, tuyệt chiêu, Luận Đạo. `IdleStage` lấy từ `IdleRun`. */
export interface StageMatch {
  kind: StageKind;
  /** Hướng tu của phe ta theo trận; không có thì `myPath` (hub idle). */
  path?: string;
  /** Model nhân vật của phe ta theo trận (`kiem_tu` | `lam_thon`, chỉ là hình; lối chơi như nhau); không có thì `myModel` (hub idle). */
  model?: string;
  /** id chiêu là tuyệt chiêu (cut-in 2D, clip ult, cận cảnh). */
  ultIds?: ReadonlySet<string>;
  /** Trận Luận Đạo: lượt đổi bên thì mình là idx 1. */
  pvp?: PvpRunInfo;
}

/** Các nhịp camera mà cue kích hoạt (cận cảnh, lùi đợt, nảy đòn, cut-in 3D). `Director` thỏa sẵn; camera bám theo của trận sống tự cài. */
export type StageCam = Pick<Director, 'closeup' | 'wavePull' | 'punch' | 'onCue' | 'cutin3d'>;

export interface PresenterOpts {
  cam: StageCam;
  /** yaw tư thế camera đang dùng (sau `camOverride` của phòng tập): hướng bay của cut-in 3D. */
  camYaw(): number;
}

export class StagePresenter {
  /** Hướng tu của mình theo trạng thái idle (nguồn tin cậy: server); nhật ký trận không luôn mang `path`. */
  myPath: (() => string | undefined) | null = null;
  /** Model nhân vật của mình theo trạng thái idle (`lam_thon` = Lâm Thồn; không có = Kiếm tu), dùng khi trận không mang model. */
  myModel: (() => string | undefined) | null = null;
  /**
   * Model SỐNG của mình (trận chơi tay của hub: `ActionLoop` gắn, trả `kiem_tu` | `lam_thon`, `undefined` khi chưa có view): thắng `match.model`
   * để đổi hình ở Tu Luyện giữa trận thì nhân vật đổi ngay (lớp thực thể dựng lại model khi `ps.g` đổi), không đợi trận sau.
   */
  liveModel: (() => string | undefined) | null = null;
  /** Cấp hiện tại của mình theo hub idle (nametag cảnh giới đổi ngay sau Đột Phá, không đợi tải lại). */
  myLevel: (() => number | undefined) | null = null;
  /** Gán khi API clip của -337 sẵn sàng; null = chỉ dùng clip cũ. */
  clips: StageClipApi | null = makeStageClips({
    pathOf: (i) => (this.isPlayer(i) ? this.pathOf(i) : undefined),
    // Khóa số đo clip theo model đang nạp: `heroKeyOf` cùng ánh xạ với lúc dựng model
    genderOf: (i) => heroKeyOf(this.gOf(i)),
    isPlayer: (i) => this.isPlayer(i),
    won: (w) => (this.match.pvp ? (this.match.pvp.last ? this.match.pvp.won : w === (this.match.pvp.swapped ? 'B' : 'A')) : w === 'A'),
    meIdx: () => this.meIdx,
    oppIdx: () => this.oppIdx,
  });
  /** `WorldView` giả cho `EntityManager` (mình, đối thủ Luận Đạo, quái). */
  readonly view: WorldView = { level: '', players: new Map(), monsters: new Map(), nodes: new Map() };
  /** Thanh máu, banner, cut-in 2D. */
  readonly ov: StageOverlay;
  /** Hệ số thời gian của nguồn (x1/x2/x4 phát lại; trận sống = 1): cue hoãn, VFX kéo dài, độ nảy camera. */
  speed = 1;
  private readonly cam: StageCam;
  private readonly camYaw: () => number;
  private combo = 0;
  private oppCombo = 0;
  private ghostAt = 0;
  private ghostT = 0;
  /** Vận tốc thật (m/s, làm mượt) của nhân vật mình trên sân: đưa cho engine để chọn clip đi/chạy và nhịp bước. */
  private meSpeed = 0;
  private meLast: { x: number; z: number } | null = null;
  /**
   * Tư thế VẼ của mình (vòng #C51): nguồn bước cố định thì nội suy giữa hai bước (`CueSource.renderPose`), phát lại thì chép thẳng; `yaw` là hướng
   * mặt đã xoay mượt (có trần tốc độ, `slewYaw`), không lật 180° trong một khung. Engine, camera bám theo và vòng nhìn xuyên đọc cùng một tư thế.
   */
  readonly meRender: RenderPose = { x: 0, z: 0, yaw: Number.NaN, speed: 0, snap: false };
  private readonly mePose: RenderPose = { x: 0, z: 0, yaw: 0, speed: 0, snap: false };
  /** Giữ hướng mặt vẽ của mình trên hướng ngắm từ cue `cast` tới mốc trúng (vòng #C55): mô phỏng chỉ quay về mục tiêu một bước rồi lại theo hướng chạy. */
  private readonly aimHold = new AimHold();
  /**
   * Vặn ngực của mình (rad, vòng #C60): ra chiêu lúc đang chạy thì hông/chân giữ hướng chạy (`meRender.yaw`), ngực vặn thêm góc này về hướng
   * ngắm (kẹp `TWIST_MAX`); đứng ra chiêu = 0 (quay cả thân như #C55). Model nhận qua `CharacterView.setTwist`.
   */
  private meTwist = 0;
  /** Trọng số chỉnh ngực đúng hướng ngắm (#C75, `CharacterView.setTwist` `aimW`): 1 lúc giữ hướng ngắm, mờ vào `CHEST_AIM_IN` / ra `CHEST_AIM_OUT` (1/s). */
  private meAimW = 0;
  /** Đang chạy lùi khi giữ hướng ngắm (#C69, `aimRunBack`): hông quay lưng về hướng chạy. T3: cả chạy ngang (`meSector` ≠ 0), để giữ thế thêm `AIM_BACK_LINGER`. */
  private meBack = false;
  /** Hướng chân khi giữ hướng ngắm lúc chạy (T3, `aimLocoSector`; chỉ model có clip chạy lùi/ngang riêng): 0 tới, ±π/2 ngang, π lùi. */
  private meSector = 0;
  /**
   * Ô hướng của CLIP chân (T3 sửa trôi chân 08/12): theo góc chạy so với thân ĐANG VẼ (sau `slewYaw`), trễ `LOCO_SNAP_HYST`; khác `meSector` (đích
   * của thân) trong vài khung thân đang quay. `meLocoDir` = hướng chân ép cho model (`EntityVis.locoDir`), null khi không ép.
   */
  private meFoot = 0;
  private meLocoDir: LocoDir | null = null;
  /** Hướng ngực của mình trong thế giới (rad, #C69): `meTwist` = phần lệch so với thân, kẹp `TWIST_MAX`. */
  private meChest = Number.NaN;
  /** Giây trận mà thế chạy lùi còn được giữ sau khi hết giữ hướng ngắm (`AIM_BACK_LINGER`). */
  private backUntil = Number.NEGATIVE_INFINITY;
  /** Vận tốc vẽ của mình (m/s, làm mượt nhẹ) để lấy hướng chạy; không dùng `yaw` mô phỏng vì bước ra chiêu nó quay về mục tiêu. */
  private meVx = 0;
  private meVz = 0;
  private mePrev: { x: number; z: number } | null = null;
  /** Tư thế đang bật: phát lại nhịp aura tới hết thời gian (giây trận còn lại; giây thật tới nhịp sau). */
  private stances = new Map<number, { left: number; next: number; pal: string }>();
  /** Hiệu ứng kéo dài kiểu mới (tư thế/trận/hiện thân) đang bật: tắt khi hết `left` giây trận hoặc chủ chết. */
  private held: { owner: number; kind: 'stance' | 'formation' | 'summon'; left: number; fx: Held[] }[] = [];
  /** Chống dồn chớp hiện thân/trận: giây thật phát gần nhất theo `chiêu:đích`. */
  private tickAt = new Map<string, number>();
  /** Cue trễ hiển thị (sát thương/chết của chiêu Kiếm tu để khớp va chạm VFX): còn `left` giây trận. */
  private deferred: { left: number; cue: Cue }[] = [];
  /** Mục tiêu vừa chết (cue trễ vừa xả): giữ xác `left` giây để thấy cú ngã sau khi kiếm chạm. */
  private holdDead = new Map<number, number>();
  private flushing = false;
  /** Số tuyệt chiêu của phe ta đã ra trong trận này (chọn cut-in đầy đủ hay gọn). */
  private ultsSeen = 0;

  constructor(
    private readonly eng: Game,
    private src: CueSource,
    private match: StageMatch,
    o: PresenterOpts,
  ) {
    this.cam = o.cam;
    this.camYaw = o.camYaw;
    this.preloadFoes();
    LEGACY_FX_SKIP.add('skl_phi_kiem');
    this.ov = new StageOverlay(eng.stage);
    // số sát thương to hơn trên sân khấu trận (CSS `.dmg-layer.idle` ở ui/idle/idle.css)
    eng.stage.querySelector('.dmg-layer')?.classList.add('idle');
    // Sân khấu trận đã có thanh máu nét mực của lớp phủ (`StageOverlay.setBars`); thanh 3D của `EntityManager` vẽ thêm một thanh xám thứ hai
    // ngay dưới mỗi khi quái mất máu (hai thanh chồng nhau trên đầu). Ẩn thanh 3D khi sân khấu đang trình bày (bớt 1 draw call).
    if (eng.ents) eng.ents.bars.hidden = true;
    eng.fxAimOf = this.heldAimOf;
  }

  /**
   * Hướng ngắm đang giữ của MÌNH cho timeline VFX (`FxRunnerEnv.aimYawOf`, #C67): chiêu không có mục tiêu (Biển Quái `target` = −1 mà `HordeFx` không vẽ,
   * chiêu chơi tay không có địch) chém theo hướng ngắm của mô phỏng, không theo hướng thân vẽ (đang chạy thì thân giữ hướng chạy từ #C60).
   */
  private readonly heldAimOf = (sid: string): number | null =>
    sid === this.eng.sid ? this.aimHold.aimFor(this.src.time) : null;

  dispose(): void {
    if (this.eng.fxAimOf === this.heldAimOf) this.eng.fxAimOf = null;
    if (this.eng.ents) this.eng.ents.bars.hidden = false;
    const vis = this.eng.ents?.players.get(this.eng.sid);
    vis?.model.setTwist?.(0);
    if (vis) vis.locoDir = null;
    LEGACY_FX_SKIP.delete('skl_phi_kiem');
    this.ov.dispose();
    this.dropHeld();
    this.eng.stage.querySelector('.dmg-layer')?.classList.remove('idle');
  }

  /** Nguồn cue đang trình bày. */
  get source(): CueSource {
    return this.src;
  }

  /** Đổi sang trận mới: xóa combo/cut-in/VFX kéo dài/cue hoãn/quái của trận cũ, ẩn banner, nạp trước skin địch. */
  reset(src: CueSource, match: StageMatch): void {
    this.src = src;
    this.match = match;
    // trận mới: tư thế vẽ nhận thẳng chỗ đứng / hướng mới, không trượt hay xoay từ trận cũ
    this.meLast = null;
    this.meSpeed = 0;
    this.meRender.yaw = Number.NaN;
    this.aimHold.clear();
    this.meTwist = this.meAimW = this.meVx = this.meVz = 0;
    this.meBack = false;
    this.meSector = this.meFoot = 0;
    this.meLocoDir = null;
    this.backUntil = Number.NEGATIVE_INFINITY;
    this.meChest = Number.NaN;
    this.mePrev = null;
    if (!match.pvp) this.view.players.delete(OPP_ID);
    this.oppCombo = 0;
    this.ultsSeen = 0;
    this.stances.clear();
    this.dropHeld();
    this.tickAt.clear();
    this.preloadFoes();
    this.combo = 0;
    this.view.monsters.clear();
    this.ov.hideBanner();
  }

  /** Nạp trước skin của mọi loại địch trong trận (kể cả đợt sau và Ải Chủ) để chúng không hiện bằng model khối tạm. */
  private preloadFoes(): void {
    const seen = new Set<string>();
    for (const e of this.src.ents) {
      if (e.side !== 'B' || seen.has(e.id)) continue;
      seen.add(e.id);
      this.eng.ents.preloadMonster(e.id);
    }
  }

  /** Chỉ số thực thể của MÌNH trong trận (Luận Đạo lượt 2 đổi bên nên mình là phe B). */
  get meIdx(): number {
    return this.match.pvp?.swapped ? 1 : 0;
  }

  /** Chỉ số đối thủ Luận Đạo; -1 khi không phải PvP. */
  get oppIdx(): number {
    return this.match.pvp ? 1 - this.meIdx : -1;
  }

  isPlayer(idx: number): boolean {
    return idx === this.meIdx || idx === this.oppIdx;
  }

  /** Còn cue hoãn/xác đang giữ: chủ chưa nên chuyển trận. */
  get busy(): boolean {
    return this.deferred.length > 0 || this.holdDead.size > 0;
  }

  /** Phát một loạt cue (theo thứ tự) lên engine. */
  consume(cues: readonly Cue[]): void {
    for (const c of cues) this.dispatch(c);
  }

  /** Nhịp mỗi khung sau khi phát cue: vận tốc mình, aura tư thế, VFX kéo dài, cue hoãn, giữ xác. `dt` là giây thật. */
  tick(dt: number): void {
    this.trackSpeed(dt);
    this.tickStances(dt);
    this.tickHeld(dt);
    this.tickDeferred(dt);
    this.tickHoldDead(dt);
  }

  /**
   * Tư thế vẽ + tốc độ hoạt ảnh của mình. Nguồn bước cố định (`renderPose`): vị trí nội suy, tốc độ = tốc độ mô phỏng của bước cuối (bước nhảy xa giữ
   * tốc độ cũ), làm mượt nhẹ để đổi bước không gãy. Phát lại: quãng đi / dt như cũ (hit-stop dừng thời gian trận nên tự về 0). Hướng mặt xoay có trần.
   */
  private trackSpeed(dt: number): void {
    const a = this.src.ent(this.meIdx);
    if (!a || dt < 1e-4) return;
    const r = this.meRender;
    const p = this.mePose;
    let sp: number;
    if (this.src.renderPose?.(this.meIdx, p)) {
      r.x = p.x;
      r.z = p.z;
      r.snap = p.snap;
      sp = p.snap ? this.meSpeed : p.speed;
      this.meSpeed += (Math.min(sp, 40) - this.meSpeed) * Math.min(1, dt * 20);
    } else {
      const last = this.meLast;
      sp = last ? Math.hypot(a.x - last.x, a.z - last.z) / dt : 0;
      this.meLast = { x: a.x, z: a.z };
      r.x = a.x;
      r.z = a.z;
      r.snap = false;
      this.meSpeed += (Math.min(sp, 40) - this.meSpeed) * Math.min(1, dt * 12);
    }
    r.speed = this.meSpeed;
    // hướng chạy theo vận tốc VẼ (bước nhảy xa / lướt không tính)
    const pv = this.mePrev;
    if (pv && !r.snap) {
      const k = Math.min(1, dt * 15);
      this.meVx += ((r.x - pv.x) / dt - this.meVx) * k;
      this.meVz += ((r.z - pv.z) / dt - this.meVz) * k;
    }
    if (pv) {
      pv.x = r.x;
      pv.z = r.z;
    } else this.mePrev = { x: r.x, z: r.z };
    // đang ra chiêu / chém: mặt giữ hướng ngắm, hết giữ thì xoay về hướng chạy qua trần `slewYaw` (#C55). Đang CHẠY thì (#C60) hông/chân giữ
    // hướng chạy, chỉ ngực vặn về hướng ngắm (kẹp `TWIST_MAX`, phần dư mới quay thân): chân phát clip chạy tới đúng hướng đi, không trượt ngang.
    const now = this.src.time;
    // ngắm ra sau quá `AIM_BACK` (#C69): hông/chân quay LƯNG về hướng chạy (model thấy hướng đi ngược hướng mặt thì phát clip chạy ngược), ngực
    // vặn phần còn lại; nên hông luôn nằm trên trục chạy, ngực vẫn tới hướng ngắm. Đang chạy lùi thì giữ thế thêm `AIM_BACK_LINGER` sau khi hết
    // giữ: chuỗi đòn thường (giữ ~0,3 s, cách ~0,5 s) không quay thân 180° qua lại giữa hai nhát. Hết giữ thì về hướng mô phỏng (= hướng chạy).
    const held = this.aimHold.holding(now);
    if (held && this.meBack) this.backUntil = now + AIM_BACK_LINGER;
    const hold = held || (this.meBack && now <= this.backUntil);
    const mov = this.meSpeed > TWIST_MOVE_MIN && this.meVx * this.meVx + this.meVz * this.meVz > TWIST_MOVE_MIN * TWIST_MOVE_MIN;
    const run = hold && mov;
    const mv = Math.atan2(this.meVx, this.meVz);
    const dirLoco = this.dirLoco();
    let goal: number;
    if (dirLoco) {
      // T3: model có clip chạy lùi + chạy ngang riêng: thân nhìn gần hướng ngắm, chân chạy theo một trong bốn hướng clip (tới/ngang/lùi), không phát
      // clip chạy ngược; ngực vặn phần lệch còn lại (≤ 60°)
      this.meSector = run ? aimLocoSector(this.aimHold.yaw, mv, this.meSector) : 0;
      this.meBack = this.meSector !== 0;
      goal = run ? wrapAngle(mv - this.meSector) : this.aimHold.goal(a.yaw, now);
    } else {
      this.meSector = 0;
      this.meBack = run && aimRunBack(this.aimHold.yaw, mv, this.meBack);
      goal = run ? bodyYawWhileAiming(this.aimHold.yaw, this.meBack ? mv + Math.PI : mv, TWIST_MAX, r.yaw) : this.aimHold.goal(a.yaw, now);
    }
    r.yaw = slewYaw(r.yaw, goal, dt);
    // T3: clip chân chọn theo góc chạy so với thân VỪA quay (cùng khung), ép thẳng vào model: thân quay sang ô mới thì clip đổi giữa đường, không chờ bộ
    // lọc 0,15 s của `dirHold` (trước đây vào/ra thế chạy ngang thân đã quay mà chân còn chạy clip cũ 9 khung, trượt ngang). Hết giữ ngắm thì ép tiếp
    // tới khi thân quay về ô tới, rồi trả cho bộ lọc (đã được ép về `forward`).
    if (dirLoco && mov && (run || this.meFoot !== 0)) {
      this.meFoot = aimLocoSector(r.yaw, mv, this.meFoot, LOCO_SNAP_HYST);
      this.meLocoDir = locoDirOfSector(this.meFoot);
    } else {
      this.meFoot = 0;
      this.meLocoDir = null;
    }
    // ngực xoay theo hướng THẾ GIỚI (có trần) rồi mới tách thành góc vặn so với thân (#C69): thân quay 180° vào/ra thế chạy lùi thì ngực vẫn
    // đứng trên hướng ngắm (trong tầm vặn), không quay theo thân rồi mới vặn lại. Không chạy / hết giữ: ngực về theo thân, góc vặn về 0.
    this.meChest = slewYaw(this.meChest, run ? this.aimHold.yaw : r.yaw, dt);
    this.meTwist = twistToward(this.meChest, r.yaw);
    this.meAimW = Math.max(0, Math.min(1, this.meAimW + Math.max(-CHEST_AIM_OUT * dt, Math.min(CHEST_AIM_IN * dt, (held ? 1 : 0) - this.meAimW))));
  }

  /**
   * Cue `cast` của mình (chiêu hoặc đòn thường): giữ mặt về mục tiêu (thực thể, hoặc điểm ngắm quái lính của Biển Quái) suốt chuẩn bị + nhát chém.
   * Thời lượng theo dữ liệu (`aimHoldSec`: `hitAt` của chiêu, khung chém `SWING_LEAD` của clip đòn thường); nguồn bước cố định vẽ chậm một bước
   * (`renderPose`) nên cộng thêm `ACTION_DT` để khung chém TRÊN MÀN HÌNH vẫn còn giữ.
   */
  private holdAim(c: Extract<Cue, { k: 'cast' }>): void {
    // mọi lần ra chiêu đều đánh số (#C69): lần không giữ được hướng không trả hướng ngắm của chiêu trước cho VFX của nó
    this.aimHold.beginCast();
    const me = this.src.ent(this.meIdx);
    if (!me?.alive) return;
    let sec = aimHoldSec(c.skill, (id) => SKILL.get(id), SWING_LEAD);
    if (sec <= 0) return;
    const tg = c.target >= 0 && c.target !== this.meIdx ? this.src.ent(c.target) : undefined;
    const pt = c as CastAim;
    let yaw = tg ? aimYaw(me.x, me.z, tg.x, tg.z) : pt.ax !== undefined && pt.az !== undefined ? aimYaw(me.x, me.z, pt.ax, pt.az) : me.yaw;
    if (!Number.isFinite(yaw)) yaw = me.yaw;
    if (this.src.renderPose) sec += ACTION_DT;
    this.aimHold.start(yaw, this.src.time, sec);
  }

  /** Model của mình có clip chạy lùi + chạy ngang riêng (T3: Kiếm tu; Lâm Thồn / model khối chưa nạp thì không). */
  private dirLoco(): boolean {
    return this.eng.ents?.players.get(this.eng.sid)?.model.hasDirLoco?.() ?? false;
  }

  /** Thanh máu trên đầu: phe ta + địch còn sống. Chiếu bằng camera khung trước (lệch ≤ 1 khung). */
  updateBars(): void {
    const eng = this.eng;
    const w = eng.stage.clientWidth;
    const h = eng.stage.clientHeight;
    const items: BarItem[] = [];
    for (const e of this.src.ents) {
      if (!e.visible || !e.alive || e.moving > 0) continue;
      const id = this.monId(e.idx);
      // phe ta: đỉnh đầu theo độ cao nhân vật (topOf của người chơi nằm trên cả bảng tên); địch: topOf
      if (this.isPlayer(e.idx)) {
        // mình: theo tư thế VẼ (nội suy, #C51) để thanh máu đi cùng thân, không giật 30 Hz trên đầu nhân vật đang lướt mượt
        const r = e.idx === this.meIdx && Number.isFinite(this.meRender.yaw) ? this.meRender : e;
        _top.set(r.x, groundAt(r.x, r.z) + 2.15, r.z);
      } else if (!eng.ents.topOf(id, _top)) continue;
      const p = projectPx(_top, eng.camera, w, h);
      if (!p) continue;
      const pips = this.pipsOf(e.idx);
      items.push({ key: id, x: p.x, y: p.y - 4, frac: e.mhp > 0 ? e.hp / e.mhp : 0, side: this.match.pvp ? (e.idx === this.meIdx ? 'A' : 'B') : e.side, boss: e.boss, ...(pips ? { pips } : {}) });
    }
    this.ov.setBars(items);
  }

  /** Kiếm Ý của mình (5 ô) và Kiếm Ấn trên địch (3 ô tối thiểu): đọc từ sự kiện `res`/`mark` của mô phỏng, client chỉ vẽ. */
  private pipsOf(idx: number): BarItem['pips'] {
    if (idx === this.meIdx) {
      // chỉ hiện sau khi mô phỏng đã ghi tài nguyên cho mình (Kiếm tu); Lâm Thồn không có
      return this.src.hasResource(idx) ? { kind: 'y', n: this.src.resource(idx), max: KIEM_Y_MAX } : undefined;
    }
    const n = this.src.markStacks(idx, 'kiem_an');
    return n > 0 ? { kind: 'an', n, max: Math.max(3, n) } : undefined;
  }

  /** Đặt người chơi của mình (mô hình + vị trí vẽ) vào chỗ của phe ta. Gọi ngay sau khi engine tính `renderPos`. */
  syncLocal(): void {
    const a = this.src.ent(this.meIdx);
    if (!a) return;
    const r = this.meRender;
    // chưa có nhịp nào (khung đầu của trận): tư thế vẽ = mô phỏng
    if (!Number.isFinite(r.yaw)) {
      r.x = a.x;
      r.z = a.z;
      r.yaw = a.yaw;
    }
    this.eng.renderPos.set(r.x, groundAt(r.x, r.z), r.z);
    this.eng.facing = r.yaw;
    this.eng.speed = this.meSpeed < 0.05 ? 0 : this.meSpeed;
    const vis = this.eng.ents?.players.get(this.eng.sid);
    vis?.model.setTwist?.(this.meTwist, this.meAimW);
    if (vis) vis.locoDir = this.meLocoDir;
  }

  monId(idx: number): string {
    return idx === this.meIdx ? this.eng.sid : idx === this.oppIdx ? OPP_ID : `i${idx}`;
  }

  /** Dựng `view` cho `ents.update` từ thực thể của nguồn (vị trí, máu, trạng thái; cue hoãn giữ máu/sống cũ tới lúc kiếm chạm). */
  buildView(dt: number): void {
    const me = this.eng.me();
    const a = this.src.ent(this.meIdx);
    if (me && a) {
      let ps = this.view.players.get(this.eng.sid);
      if (!ps) {
        ps = {} as PState;
        this.view.players.set(this.eng.sid, ps);
      }
      const src = me as unknown as Record<string, unknown>;
      const dst = ps as unknown as Record<string, unknown>;
      for (const k of PSTATE_KEYS) dst[k] = src[k];
      ps.lv = this.myLevel?.() ?? ps.lv;
      ps.x = a.x;
      ps.z = a.z;
      ps.y = groundAt(a.x, a.z);
      ps.yaw = a.yaw;
      // công pháp theo hướng tu của trận → vệt va, âm và hào quang trúng đòn đúng màu hướng (không có thì VFX chung)
      const mine = this.match.path ?? this.myPath?.();
      if (mine) ps.mt = methodOfPath(mine) ?? ps.mt;
      // model Lâm Thồn (chỉ là hình, cùng clip/chiêu với Kiếm tu; khóa 'lt' chọn model Lâm Thồn)
      ps.g = this.gOf(this.meIdx);
      ps.hp = Math.max(0, Math.round(a.hp));
      ps.mhp = Math.round(a.mhp);
      ps.fl = a.alive ? 0 : PF_DEAD;
    }
    const pv = this.match.pvp;
    const o = pv ? this.src.ent(this.oppIdx) : undefined;
    if (pv && o && me) {
      let ps = this.view.players.get(OPP_ID);
      if (!ps) {
        ps = {} as PState;
        this.view.players.set(OPP_ID, ps);
      }
      const src = me as unknown as Record<string, unknown>;
      const dst = ps as unknown as Record<string, unknown>;
      for (const k of PSTATE_KEYS) dst[k] = src[k];
      // đối thủ: nhân vật theo hướng tu/giới của snapshot; phân biệt với mình bằng vòng mực nhạt dưới chân (`oppRing`)
      ps.name = pv.ghost ? t('idle.arena.ghost') : pv.oppName;
      ps.lv = pv.oppLevel ?? ps.lv;
      ps.g = this.gOf(this.oppIdx);
      ps.mt = methodOfPath(pv.oppPath) ?? '';
      ps.x = o.x;
      ps.z = o.z;
      ps.y = groundAt(o.x, o.z);
      ps.yaw = o.yaw;
      const od = displayState(o, this.deferred, this.holdDead.has(o.idx));
      ps.hp = Math.max(0, Math.round(od.hp));
      ps.mhp = Math.round(o.mhp);
      ps.fl = od.alive ? 0 : PF_DEAD;
      this.markOpponent();
      if (pv.ghost) this.ghostify(dt);
    }
    const seen = new Set<string>();
    for (const e of this.src.ents) {
      if (e.side !== 'B' || !MONSTER.get(e.id)) continue;
      const ds = displayState(e, this.deferred, this.holdDead.has(e.idx));
      if (!ds.visible) continue;
      const id = this.monId(e.idx);
      seen.add(id);
      let m = this.view.monsters.get(id);
      if (!m) {
        m = { t: e.id, x: e.x, y: groundAt(e.x, e.z), z: e.z, yaw: e.yaw, hp: e.hp, mhp: e.mhp, lv: 1, st: MS_IDLE } as MState;
        this.view.monsters.set(id, m);
      }
      // Chỉ còn hiện nhờ cue trễ/giữ xác (`!e.visible`: replay đã đặt lại `e.x/z = home`): giữ nguyên chỗ đang đứng, chỉ cập nhật máu/trạng thái.
      if (e.visible) {
        m.x = e.x;
        m.z = e.z;
        m.y = groundAt(e.x, e.z);
        m.yaw = e.yaw;
      }
      m.hp = Math.max(0, Math.round(ds.hp));
      m.mhp = Math.round(e.mhp);
      m.st = !ds.alive ? MS_DEAD : e.moving > 0 ? MS_CHASE : MS_IDLE;
    }
    for (const id of [...this.view.monsters.keys()]) if (!seen.has(id)) this.view.monsters.delete(id);
  }

  /** Vòng mực nhạt dưới chân đối thủ (cùng model với mình nên cần dấu phân biệt; không dùng đỏ). Model dựng lại thì gắn lại. */
  private markOpponent(): void {
    const root = this.eng.ents.players.get(OPP_ID)?.model.root;
    if (!root || root.userData.oppRing) return;
    root.userData.oppRing = true;
    root.add(oppRing());
  }

  /**
   * Phân Ảnh: tô mờ thân đối thủ (vật liệu nhân bản riêng cho nó, không đụng vật liệu dùng chung với nhân vật của mình).
   * Model nạp bất đồng bộ nên quét lại mỗi ~0,4 s tới khi hết lưới chưa xử lý.
   */
  private ghostify(dt: number): void {
    // nhấp nhẹ độ đục mỗi khung (rẻ: chỉ gán opacity cho vật liệu đã nhân bản)
    this.ghostT += dt;
    ghostOpacity.value = GHOST_ALPHA + Math.sin(this.ghostT * 2.2) * GHOST_PULSE;
    this.ghostAt -= dt;
    if (this.ghostAt > 0) return;
    this.ghostAt = 0.4;
    const root = this.eng.ents.players.get(OPP_ID)?.model.root;
    if (!root) return;
    root.userData.ghost = true; // viền mực cũng loãng (entities.updateHero → INK_STATE.ghost)
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.ghosted || m.userData.inkHull) return;
      m.userData.ghosted = true;
      const fade = (mat: THREE.Material): THREE.Material => {
        const c = mat.clone();
        c.transparent = true;
        c.opacity = GHOST_ALPHA;
        c.depthWrite = false;
        // vật liệu node: ép độ đục qua opacityNode (toon/mực có thể bỏ qua `opacity`)
        if ((c as THREE.Material & { isNodeMaterial?: boolean }).isNodeMaterial) (c as unknown as { opacityNode: unknown }).opacityNode = float(ghostOpacity);
        (c as THREE.Material & { color?: THREE.Color }).color?.lerp(GHOST_INK, GHOST_TINT);
        return c;
      };
      m.material = Array.isArray(m.material) ? m.material.map(fade) : fade(m.material);
    });
  }

  /** Hit của chiêu Kiếm tu (người chơi gây) hoãn tới lúc kiếm chạm; cái chết của đúng mục tiêu ấy hoãn theo để không biến mất trước khi trúng. */
  private deferCue(c: Cue): boolean {
    if (this.flushing) return false;
    if (c.k === 'hit' && c.skill && this.isPlayer(c.src) && c.dst !== c.src) {
      const d = KIEM_HIT_DELAY[c.skill] ?? 0;
      if (d <= 0) return false;
      this.deferred.push({ left: d, cue: c });
      return true;
    }
    if (c.k === 'death') {
      let left = 0;
      for (const e of this.deferred) if (e.cue.k === 'hit' && e.cue.dst === c.idx) left = Math.max(left, e.left);
      if (left > 0) {
        this.deferred.push({ left: left + 0.02, cue: c });
        return true;
      }
    }
    return false;
  }

  private tickDeferred(dt: number): void {
    if (!this.deferred.length) return;
    const step = dt * this.speed;
    const due: Cue[] = [];
    this.deferred = this.deferred.filter((e) => {
      e.left -= step;
      if (e.left > 0) return true;
      due.push(e.cue);
      return false;
    });
    this.flushing = true;
    for (const c of due) {
      if (c.k === 'death') this.holdDead.set(c.idx, HOLD_DEAD_SEC);
      this.dispatch(c);
    }
    this.flushing = false;
  }

  private tickHoldDead(dt: number): void {
    for (const [i, left] of this.holdDead) {
      if (left - dt <= 0) this.holdDead.delete(i);
      else this.holdDead.set(i, left - dt);
    }
  }

  /** Phát một cue: hoãn nếu là hit/chết của chiêu Kiếm tu, rồi đường FxMsg/DmgMsg cũ, rồi clip chiến đấu nhân vật. */
  dispatch(c: Cue): void {
    if (this.deferCue(c)) return;
    if (c.k === 'cast' && c.idx === this.meIdx) this.holdAim(c);
    this.dispatchBase(c);
    // clip chiến đấu chạy SAU đường cũ để ghi đè động tác IK mà FxMsg vừa gọi
    this.clips?.onCue(c, { eng: this.eng, ent: (i) => this.src.ent(i), monId: (i) => this.monId(i), combo: this.combo, ultIds: this.match.ultIds });
  }

  /** Địch của mình còn sống và đang hiện: theo phe đối diện với thực thể của mình (Luận Đạo lượt đổi bên: mình là phe B nên `foesAlive()` sẽ trả chính mình). */
  private foesOfMe(): { x: number; z: number }[] {
    return foesOf(this.src.ents, this.meIdx);
  }

  private dispatchBase(c: Cue): void {
    const eng = this.eng;
    const ent = (i: number) => this.src.ent(i);
    switch (c.k) {
      case 'spawn': {
        const e = ent(c.idx);
        if (e?.boss) {
          this.cam.closeup('boss', e);
          this.ov.show(t('idle.banner.boss'), 'boss');
        }
        break;
      }
      case 'wave':
        this.cam.wavePull();
        if (c.n > 1) idleMusic.event('wave');
        if (this.src.waveCount > 1 || c.n > 1) this.ov.show(t('idle.banner.wave', { n: c.n, max: this.src.waveCount }), 'wave');
        break;
      case 'end':
      {
        kiemFxIfAny()?.tickerStopAll(); // buff kéo dài của bộ VFX Kiếm tu (Kiếm Đan, Phân Anh) hết cùng trận
        // Luận Đạo: thắng/bại tính theo phía MÌNH (lượt 2 mình là phe B); lượt cuối hiện kết quả chung cuộc của cả trận.
        const pv = this.match.pvp;
        const won = pv ? (pv.last ? pv.won : c.winner === (pv.swapped ? 'B' : 'A')) : c.winner === 'A';
        idleMusic.event(won ? 'win' : 'lose');
        this.ov.show(t(won ? 'idle.banner.win' : c.winner === 'timeout' && !pv?.last ? 'idle.banner.timeout' : 'idle.banner.lose'), won ? 'win' : 'lose');
      }
        break;
      case 'cast': {
        const s = ent(c.idx);
        if (!s) break;
        if (this.isPlayer(c.idx)) {
          // VFX Long Uyên (chiêu trong `LONG_UYEN_FX`, người ra chiêu cầm Long Uyên): phát TRƯỚC FxMsg để SkillFx biết bỏ timeline `__kiem`
          // Biển Quái: mục tiêu là quái lính (`target` = −1, không phải thực thể) thì cue mang điểm ngắm (`LiveSource.tagCastAim`)
          const aim = c.target < 0 ? (c as { ax?: number; az?: number }) : null;
          const aimAt = aim && aim.ax !== undefined && aim.az !== undefined ? { x: aim.ax, z: aim.az } : null;
          // chiêu trong bộ chiêu bầy của Biển Quái: `HordeFx` vẽ theo hình hỏi vùng, không phát VFX Long Uyên (hình `reach` cũ)
          if (!(c.idx === this.meIdx && claimedSkillFx.has(c.skill))) this.longUyen(c.idx, c.target, c.skill, luHitTime(c.skill), 0, aimAt);
          const fx = SKILL_FX.get(c.skill);
          if (fx) {
            // vùng rơi của bầy Vạn Kiếm = tâm cụm quái còn sống (không phải riêng quái bị nhắm), bán kính theo chiêu.
            const foes = AOE_KIEM.has(c.skill) && c.idx === this.meIdx ? this.foesOfMe() : [];
            const area = foes.length ? { x: foes.reduce((a, e) => a + e.x, 0) / foes.length, z: foes.reduce((a, e) => a + e.z, 0) / foes.length, r: 10 } : aimAt && AOE_KIEM.has(c.skill) ? { ...aimAt, r: 10 } : null;
            // Kiếm Ấn trên mục tiêu + Kiếm Ý lúc cast (mô phỏng chỉ tiêu ở mốc trúng, nên đây là số TRƯỚC khi tiêu) cho VFX v4 (Truy Hồn thêm kiếm, Vạn Kiếm thêm dòng)
            eng.fxKiem.set(this.monId(c.idx), { marks: this.src.markStacks(c.target, 'kiem_an'), kiemY: this.src.resource(c.idx) });
            this.fx({ t: fx, src: this.monId(c.idx), dst: this.monId(c.target), s: c.skill, n: 0, ...(area ?? {}) });
          }
          if (c.idx === this.meIdx) this.combo = 0;
          else this.oppCombo = 0;
          if (c.idx === this.meIdx) this.maybeCutin(c.skill);
          // chiêu kéo dài có bộ VFX v4 (Kiếm Đan Bản Mệnh, Ngự Kiếm Trận) tự vẽ suốt thời gian: không bật aura/hiện thân kiểu cũ
          const lg = hasKiemFx(c.skill) ? undefined : lingerOf(c.skill);
          if (lg) this.startLinger(c, lg.kind, lg.sec);
          const p = { x: s.x, z: s.z };
          this.cam.onCue(c, () => p, this.match.ultIds);
        } else this.fx({ t: 'bite', src: this.monId(c.idx), dst: eng.sid });
        break;
      }
      case 'swing': {
        // Đòn thường: động tác phát SỚM SWING_LEAD giây để khung trúng của clip rơi đúng lúc `hit` (số sát thương, hit-stop, VFX trúng).
        if (this.isPlayer(c.src) && c.dst !== c.src) {
          const mine = c.src === this.meIdx;
          const n = (mine ? this.combo++ : this.oppCombo++) % 3;
          // mọi hướng tu: chuỗi kiếm qua FxMsg (bộ quyền Thể tu `fist_*` đã gỡ 07/12)
          this.longUyen(c.src, c.dst, 'skl_phi_kiem', SWING_LEAD * this.speed, n); // swing đến trước hit SWING_LEAD giây THẬT = × tốc độ giây trận
          const basic = SKILL_FX.get('skl_phi_kiem') ?? 'sword';
          this.fx({ t: basic, src: this.monId(c.src), dst: this.monId(c.dst), n, s: 'skl_phi_kiem' });
        } else if (!this.isPlayer(c.src)) this.fx({ t: 'bite', src: this.monId(c.src), dst: eng.sid });
        break;
      }
      case 'hit': {
        // cấp đòn theo thang `stageHitTr` (#C31): đòn hạ quái lính là "nặng", chỉ chiêu cuối / hạ Ải Chủ mới là "chiêu cuối"
        const ult = !!c.skill && (ULT_SKILLS.has(c.skill) || (this.match.ultIds?.has(c.skill) ?? false));
        const tr = stageHitTr(c.tier, { ult, bossKill: c.kill && !!ent(c.dst)?.boss, skill: !!c.skill && c.skill !== 'reflect' });
        const m: DmgMsg = {
          dst: this.monId(c.dst),
          n: c.v,
          src: this.monId(c.src),
          ...(c.crit ? { crit: true } : {}),
          ...(c.tier > 0 ? { hv: true } : {}),
          tr,
        };
        // Thủy Mặc: vết va của đòn thường theo hướng tu (fx_basic_<path>); HitFx lùi về vết chung khi chưa có timeline
        const bp = !c.skill && this.isPlayer(c.src) ? this.pathOf(c.src) : undefined;
        // chiêu có bộ VFX v4: timeline đã vẽ va chạm, bỏ vết va/chí mạng/mảnh vụn kiểu cũ
        // đòn thường của người cầm Long Uyên: lưỡi trăng (phát từ cue swing) đã là vết va, bỏ vết `fx_basic_<hướng>` để không vẽ chồng
        const ks =
          this.isPlayer(c.src) &&
          (c.skill ? hasKiemFx(c.skill) : c.dst !== c.src && longUyenReplaces('skl_phi_kiem', this.eng.ents.players.get(this.monId(c.src))?.model));
        if (eng.hitFx) {
          eng.hitFx.basicPath = bp ?? null;
          eng.hitFx.kiemSkill = ks;
        }
        applyDmgMsg(eng, m);
        if (eng.hitFx) {
          eng.hitFx.basicPath = null;
          eng.hitFx.kiemSkill = false;
        }
        this.lingerTick(c);
        // nảy camera nhẹ khi ta đánh trúng đòn vừa trở lên, theo cấp (không rung/xoay; x4 giảm một nửa)
        if (c.src === this.meIdx && STAGE_PUNCH[tr] > 0) this.cam.punch(STAGE_PUNCH[tr] * (this.speed === 4 ? 0.5 : 1));
        break;
      }
      case 'heal':
        applyDmgMsg(eng, { dst: this.monId(c.idx), n: c.v, heal: true });
        break;
      case 'death': {
        const e = ent(c.idx);
        if (e?.boss) this.cam.closeup('bossDeath', e);
        if (this.isPlayer(c.idx)) kiemFxIfAny()?.tickerStopAll(); // Kiếm tu ngã: Kiếm Đan/Phân Anh tắt theo
        break;
      }
      case 'mech':
        this.mechFx(c.kind, c.idx);
        break;
      case 'enrage':
        this.mechFx(ENRAGE_KIND, this.src.ents.find((e) => e.boss && e.alive)?.idx ?? -1);
        break;
      default:
        break;
    }
  }

  /** Dấu hiệu cơ chế Ải Chủ (gọi quái, xóa khiên, nổi cuồng, khiên, hồi): xem mechFx.ts. Xóa khiên phát tại phe ta, còn lại tại boss. */
  private mechFx(kind: string, bossIdx: number): void {
    const e = this.src.ent(mechOnMe(kind) ? this.meIdx : bossIdx);
    const runner = this.eng.skillFx?.runner;
    if (!e || !runner) return;
    // buff_purge kiểu mới: phát tại boss, hướng tới người chơi
    const me = this.src.ent(this.meIdx);
    const toward = me ? { x: me.x, y: groundAt(me.x, me.z), z: me.z, chest: 1.3 } : undefined;
    playMech(runner, kind, { x: e.x, y: groundAt(e.x, e.z), z: e.z, yaw: e.yaw }, toward);
  }

  /** Cut-in tuyệt chiêu của hướng có tranh riêng: đầy đủ lần đầu mỗi trận và ở Ải Chủ, gọn sau đó; tắt ở Thiết Lập thì thôi. */
  private maybeCutin(skill: string): void {
    const path = this.match.path ?? this.myPath?.();
    // Kiếm tu: cut-in 3D theo demo v4 (camera bay sau lưng rồi trả lại khung trận), thay tranh 2D; chỉ phía mình, cùng nút tắt cut-in.
    if (path === 'kiem_tu' && CUTIN_3D[skill] !== undefined) {
      if (getIdleSettings().cutin) this.cutin3d(CUTIN_3D[skill]!);
      return;
    }
    if (!(this.match.ultIds?.has(skill) ?? false)) return; // đường 2D (hướng có tranh riêng): chỉ tuyệt chiêu
    const art = cutinArtUrl(path);
    if (!art) return;
    const mode = cutinMode({ enabled: getIdleSettings().cutin, boss: this.match.kind === 'boss', ultsSeen: this.ultsSeen });
    this.ultsSeen++;
    if (mode) this.ov.showCutin(mode, t('skill.' + skill + '.name'), cutinSeconds(mode), art);
  }

  /**
   * Phát cut-in thật của hướng tu đang trình bày như lúc ra tuyệt kỹ (phòng tập Diễn Võ Trường gọi qua `IdleStage.devCutin`).
   * `skill` = chiêu đặt tên cho tranh 2D (chủ chọn). Trả như `IdleStage.devCutin` (giả định cut-in đang bật).
   */
  devCutin(skill: string | undefined): 'none' | '3d' | 'full' | 'compact' {
    const path = this.match.path ?? this.myPath?.();
    if (path === 'kiem_tu') {
      const sk = Object.keys(CUTIN_3D)[0];
      return sk !== undefined && this.cutin3d(CUTIN_3D[sk]!) ? '3d' : 'none';
    }
    const art = cutinArtUrl(path);
    if (!art) return 'none';
    const mode = cutinMode({ enabled: true, boss: this.match.kind === 'boss', ultsSeen: this.ultsSeen }) ?? 'compact';
    this.ov.showCutin(mode, skill ? t('skill.' + skill + '.name') : '', cutinSeconds(mode), art);
    return mode;
  }

  /** Cut-in camera 3D quanh người ra chiêu của mình (xem `CUTIN_3D`): đích nhìn = tâm cụm địch còn sống, không có địch thì bỏ (false). */
  private cutin3d(dur: number): boolean {
    const me = this.src.ent(this.meIdx);
    const foes = this.foesOfMe();
    if (!me || !foes.length) return false;
    const tx = foes.reduce((a, e) => a + e.x, 0) / foes.length;
    const tz = foes.reduce((a, e) => a + e.z, 0) / foes.length;
    const f = Math.hypot(tx - me.x, tz - me.z) || 1;
    const fx = (tx - me.x) / f;
    const fz = (tz - me.z) / f;
    const yaw = this.camYaw();
    const O = CUTIN_3D_OFFSET;
    // độ cao TƯƠNG ĐỐI mặt đất (xem `IdleStage.camera()`): sàn phẳng nên một mức dùng chung cho điểm giữa và điểm nhìn
    const mid = { x: me.x - fx * O.back - Math.sin(yaw) * O.toCam, y: O.up, z: me.z - fz * O.back - Math.cos(yaw) * O.toCam };
    return this.cam.cutin3d(mid, { x: tx, y: O.lookY, z: tz }, dur);
  }

  /** Hướng tu của người chơi theo sid hiển thị (mình / Phân Ảnh đối thủ); undefined với quái. */
  pathOfSid(sid: string): string | undefined {
    return sid === this.eng.sid ? this.pathOf(this.meIdx) : sid === OPP_ID && this.oppIdx >= 0 ? this.pathOf(this.oppIdx) : undefined;
  }

  /** Model nhân vật của người chơi `idx` (mình theo trận/hub, đối thủ Luận Đạo theo snapshot): `lam_thon` hoặc không có (Kiếm tu). */
  modelOf(idx: number): string | undefined {
    return idx === this.meIdx ? (this.liveModel?.() ?? this.match.model ?? this.myModel?.()) : this.match.pvp?.oppModel;
  }

  /** Khóa model (`HeroKey`) của người chơi `idx`: Lâm Thồn `lt`, còn lại theo giới (mình theo nhân vật, đối thủ theo snapshot). */
  gOf(idx: number): 'm' | 'f' | 'lt' {
    if (this.modelOf(idx) === IDLE_LT_MODEL) return 'lt';
    if (idx === this.meIdx) return this.eng.me()?.g === 'f' ? 'f' : 'm';
    return this.match.pvp?.oppGender === 'f' ? 'f' : 'm';
  }

  /** Hướng tu của người chơi `idx` (mình theo trận/hub, đối thủ Luận Đạo theo snapshot). */
  pathOf(idx: number): string | undefined {
    return idx === this.meIdx ? (this.match.path ?? this.myPath?.()) : this.match.pvp?.oppPath;
  }

  /** Khóa bảng màu VFX (công pháp) của người chơi `idx`; không rõ thì bảng mặc định. */
  private palOf(idx: number): string {
    const path = idx === this.meIdx ? (this.match.path ?? this.myPath?.()) : this.match.pvp?.oppPath;
    return (path ? methodOfPath(path) : undefined) ?? LINGER_FALLBACK_PALETTE;
  }

  /** Nhịp sát thương của hiện thân/trận (hit mang `skill` của chiêu kéo dài, do người chơi gây): một chớp nhỏ tại mục tiêu. */
  private lingerTick(c: Extract<Cue, { k: 'hit' }>): void {
    const lg = hasKiemFx(c.skill) ? undefined : lingerOf(c.skill);
    const runner = this.eng.skillFx?.runner;
    if (!runner || !lg || lg.kind === 'stance' || !this.isPlayer(c.src) || c.dst === c.src) return;
    const dst = this.src.ent(c.dst);
    if (!dst) return;
    const key = `${c.skill}:${c.dst}`;
    const now = performance.now() / 1000;
    if (now - (this.tickAt.get(key) ?? -1) < 0.3) return;
    this.tickAt.set(key, now);
    playLinger(runner, lg.kind, { x: dst.x, y: groundAt(dst.x, dst.z), z: dst.z, yaw: dst.yaw }, this.palOf(c.src), lg.kind === 'formation' ? `${formationFxKey(c.skill!)}_tick` : undefined);
  }

  /**
   * Chiêu kéo dài bắt đầu (cast): bật timeline kiểu mới nếu có và giữ tới hết `sec` (+ thời gian dựng trận); chưa có thì lùi về nhịp chớp cũ.
   *  stance → fx_stance_<path> bám người ra chiêu; formation → fx_formation_<id> tại chỗ dựng (chỗ địch bị nhắm), phát tác theo hit; summon → N bản
   *  fx_summon_<id> xoay quanh chủ.
   */
  private startLinger(c: Extract<Cue, { k: 'cast' }>, kind: 'stance' | 'formation' | 'summon', sec: number): void {
    const runner = this.eng.skillFx?.runner;
    const s = this.src.ent(c.idx);
    if (!s) return;
    // cùng chủ, cùng loại: bản mới thay bản cũ (tắt bản cũ ngay)
    this.held = this.held.filter((h) => {
      if (h.owner !== c.idx || h.kind !== kind) return true;
      for (const f of h.fx) runner?.drop(f.sid);
      return false;
    });
    const pal = this.palOf(c.idx);
    const at = { x: s.x, y: groundAt(s.x, s.z), z: s.z, yaw: s.yaw };
    const fx: Held[] = [];
    if (runner) {
      if (kind === 'stance') {
        const h = holdFx(runner, stanceFxKey(this.pathOf(c.idx)), at, pal);
        if (h) fx.push(h);
      } else if (kind === 'formation') {
        const t = this.src.ent(c.target);
        const p = t ? { x: t.x, y: groundAt(t.x, t.z), z: t.z, yaw: t.yaw } : at;
        const h = holdFx(runner, formationFxKey(c.skill), p, pal);
        if (h) fx.push(h);
        sec += armOf(c.skill);
      } else {
        const n = summonCountOf(c.skill);
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2;
          const h = holdFx(runner, summonFxKey(c.skill), { ...at, x: at.x + Math.sin(a0) * 1.8, z: at.z + Math.cos(a0) * 1.8 }, pal, { r: 1.8, a0 });
          if (h) fx.push(h);
        }
      }
    }
    if (fx.length) this.held.push({ owner: c.idx, kind, left: sec, fx });
    // chưa có timeline kéo dài: tư thế giữ nhịp aura cũ
    else if (kind === 'stance') this.stances.set(c.idx, { left: sec, next: 0, pal });
  }

  /** Tắt mọi cue hoãn, xác đang giữ và VFX kéo dài (đổi trận, bỏ qua, gỡ sân khấu). */
  dropHeld(): void {
    this.deferred = [];
    this.holdDead.clear();
    kiemFxIfAny()?.tickerStopAll();
    longUyenFxIfAny()?.clear();
    const runner = this.eng.skillFx?.runner;
    for (const h of this.held) for (const f of h.fx) runner?.drop(f.sid);
    this.held = [];
  }

  /** Tắt hiệu ứng kéo dài hết giờ/chủ chết; hiện thân và tư thế bám theo chủ (hiện thân xoay chậm quanh chủ). */
  private tickHeld(dt: number): void {
    const runner = this.eng.skillFx?.runner;
    if (!this.held.length) return;
    this.held = this.held.filter((h) => {
      h.left -= dt * this.speed;
      const o = this.src.ent(h.owner);
      if (h.left <= 0 || !o || !o.alive) {
        for (const f of h.fx) runner?.drop(f.sid);
        return false;
      }
      for (const f of h.fx) {
        // lặp: hết một lượt (timeline ngắn hơn chiêu 8–12 s) thì phát lượt mới cùng actor; lượt cũ tự tan nên không bị cắt đột ngột
        f.age += dt;
        if (runner && f.age >= f.period) {
          f.age -= f.period;
          f.sid = runner.startAt(f.timeline, { actor: f.actor, palette: f.palette, tgt: null, mul: 1 });
        }
        if (f.off) {
          // hiện thân: xoay chậm quanh chủ
          const a = f.off.a0 + this.src.time * 0.8;
          f.actor.x = o.x + Math.sin(a) * f.off.r;
          f.actor.z = o.z + Math.cos(a) * f.off.r;
        } else if (h.kind === 'stance') {
          f.actor.x = o.x;
          f.actor.z = o.z;
        } else continue; // trận: đứng yên tại chỗ dựng
        f.actor.y = groundAt(f.actor.x, f.actor.z) + 1;
        f.actor.yaw = o.yaw;
      }
      return true;
    });
  }

  /** Nhịp aura của tư thế đang bật (phát lại mỗi `STANCE_PERIOD` giây thật tới hết thời gian tư thế theo giây trận). */
  private tickStances(dt: number): void {
    const runner = this.eng.skillFx?.runner;
    for (const [idx, st] of this.stances) {
      st.left -= dt * this.speed;
      st.next -= dt;
      const e = this.src.ent(idx);
      if (st.left <= 0 || !e || !e.alive) {
        this.stances.delete(idx);
        continue;
      }
      if (st.next > 0 || !runner) continue;
      st.next = STANCE_PERIOD;
      playLinger(runner, 'stance', { x: e.x, y: groundAt(e.x, e.z), z: e.z, yaw: e.yaw }, st.pal);
    }
  }

  /** Thanh Long Uyên của người chơi `idx` (Kiếm tu; Lâm Thồn/model tạm: null). */
  private swordOf(idx: number): LuSword | null {
    return swordOfModel(this.eng.ents.players.get(this.monId(idx))?.model);
  }

  /** Phát VFX Long Uyên cho chiêu/đòn thường `skill` nếu có trong `LONG_UYEN_FX` và người ra chiêu cầm Long Uyên; `hitIn` = giây trận tới lúc kiếm chạm. */
  private longUyen(src: number, dst: number, skill: string, hitIn: number, combo: number, aimAt: { x: number; z: number } | null = null): void {
    const kind = LONG_UYEN_FX[skill];
    const sword = kind ? this.swordOf(src) : null;
    const a = this.src.ent(src);
    if (!kind || !sword || !a || !this.eng.vfx) return;
    // vị trí ĐANG VẼ (model đã nội suy) nếu có, để trận đồ nằm đúng dưới chân và lưỡi bay tới đúng chỗ thân quái đang hiện
    const av = this.eng.ents.players.get(this.monId(src));
    const f = av ? { x: av.x, z: av.z } : { x: a.x, z: a.z };
    // không có mục tiêu (hoặc tự nhắm): chém về phía trước theo hướng đang nhìn
    const b = dst !== src ? this.src.ent(dst) : undefined;
    const bv = b ? (this.eng.ents.monsters.get(this.monId(dst)) ?? this.eng.ents.players.get(this.monId(dst))) : undefined;
    const to = bv ? { x: bv.x, z: bv.z } : b ? { x: b.x, z: b.z } : (aimAt ?? { x: f.x + Math.sin(a.yaw) * 4, z: f.z + Math.cos(a.yaw) * 4 });
    longUyenFx(this.eng.vfx.group).play(kind, {
      sword,
      from: { x: f.x, y: groundAt(f.x, f.z), z: f.z },
      to: { x: to.x, y: groundAt(to.x, to.z), z: to.z },
      hitIn,
      rate: this.speed,
      mine: src === this.meIdx,
      combo,
      shake: (l, d) => this.eng.shake.kick(l, d),
      at: () => {
        const v = this.eng.ents.players.get(this.monId(src));
        return v ? { x: v.x, y: groundAt(v.x, v.z), z: v.z } : null;
      },
    });
  }

  private fx(m: FxMsg): void {
    this.eng.onFx(m);
  }
}
