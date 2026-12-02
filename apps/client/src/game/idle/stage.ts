// Sân khấu trận idle trên Đài Thí Luyện (`?game=idle&room=v2`). Nối `ReplayPlayer` + `Director` vào engine HIỆN CÓ bằng cách
// tổng hợp đúng các thông điệp mà server vẫn gửi (`FxMsg`, `DmgMsg`) và một `WorldView` giả cho `EntityManager`:
// nhờ vậy clip chiêu, VFX timeline, SFX, số sát thương, hit-stop, rung camera, cái chết quái… dùng nguyên đường ống cũ.
// CHỈ là lớp hình ở máy mình: không gửi gì lên server, không đổi dữ liệu nhân vật, kết quả trận không do đây quyết.
import { CUTIN_3D, CUTIN_3D_OFFSET, cutinArtUrl, cutinMode, cutinSeconds } from './cutin';
import { getIdleSettings } from '../../ui/idle/idleSettings';
import { MONSTER, SKILLS, METHOD_SKILLS, METHODS, pathOf, t } from '@dtl/content';
import { IDLE_STAGES } from '@dtl/content/idle';
import { MS_CHASE, MS_DEAD, MS_IDLE, PF_DEAD, type DmgMsg, type FxMsg } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import type { MState, PState, WorldView } from '../entities/entities';
import type { Game } from '../engine';
import { applyDmgMsg } from './bridge';
import { coveredSafe, frameFor, frameForInset, PAGE_COLUMN_PX } from './stageFrame';
import { cameraPosition, Director, DIRECTOR_DEFAULT, fitOverview, type DirectorPose, type IdleCamMode, type SafeArea, type Subject } from './director';
import type { IdleRun } from './mock';
import { ReplayPlayer, displayState, foesOf, gapElapsed, type Cue, type ReplaySpeed, type StageEnt } from './replay';
import { getStageInset, setStageProbe, subscribeStageInset, type StageInset } from '../../ui/idle/stageProbe';
import { idleMusic } from '../audio/idleMusic';
import { hasKiemFx, LEGACY_FX_SKIP } from '../fx/skillFx';
import { KIEM_HIT_DELAY } from '../fx/kiemSkills';
import { kiemFxIfAny } from '../../render/vfx/kiemFx';
import { armOf, CASTER_PATHS, castPoseOf, ENRAGE_KIND, formationFxKey, holdFx, LINGER_FALLBACK_PALETTE, lingerOf, mechOnMe, playLinger, playMech, STANCE_PERIOD, stanceFxKey, summonCountOf, summonFxKey, type Held } from './mechFx';
import { StageOverlay, projectPx, type BarItem } from './overlay';
import { allyHome, overviewBounds, safeAreaFor, STAGE_FLOOR } from './stageLayout';
import { makeStageClips } from './clipApi';
import { bindStageZoom } from './stageZoom';
import { v4KeyOf } from '../character/tripoV4';

import * as THREE from 'three/webgpu';
import { float, uniform } from 'three/tsl';

const _top = new THREE.Vector3();
/** Số ô Kiếm Ý (methods.json `resource.max` của Lạc Kiếm Quyết). */
const KIEM_Y_MAX = METHODS.find((m) => m.resource?.id === 'kiem_y')?.resource?.max ?? 5;
/** Độ đục của Phân Ảnh. */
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

/** Nghỉ giữa hai trận khi chạy liên tục (giây thật). */
const GAP_SEC = 1.6;

/** Công pháp đầu tiên của hướng tu `path` (để engine chọn màu/âm đòn theo hướng). */
function methodOfPath(path: string): string | undefined {
  return METHODS.find((m) => pathOf(m.id)?.id === path)?.id;
}

/** Cảnh giới (0 Ngưng Khí … 8 Dương Thực) của Ải theo dữ liệu `stages.json` → chọn bài nền (`idleTrackFor`). */
export function realmOfStage(id: string | undefined): number {
  return IDLE_STAGES.find((x) => x.id === id)?.realm ?? 0;
}
/** Nghỉ giữa hai lượt Luận Đạo (giây thật). */
const ROUND_GAP_SEC = 1.4;
/** Khóa người chơi đối thủ trong `view.players` của trận Luận Đạo. */
const OPP_ID = 'pvp_opp';

/** Chiêu diện rộng của bộ VFX Kiếm tu: vùng rơi = tâm cụm quái còn sống (không phải riêng quái bị nhắm). */
/** Giữ xác sau khi cue chết trễ được xả (giây), để thấy cú ngã sau khi kiếm chạm. */
const HOLD_DEAD_SEC = 1.0;
const AOE_KIEM = new Set(['skl_van_kiem_quy_tong', 'skl_thien_kiem_vu', 'skl_thien_kiem_hoa_hinh', 'skl_nghich_kiem_chuyen_phong', 'skl_hoanh_kiem_pha_mach', 'skl_tran_kiem_vu']);
const SKILL_FX = new Map<string, string>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) SKILL_FX.set(s.id, s.fx);

/** Bậc đòn của phát lại → `tr` của DmgMsg (0 nhẹ, 1 vừa, 2 nặng, 3 chiêu cuối). */
const TR = { 0: 1, 1: 2, 2: 3 } as const;

export interface IdleStatus {
  wave: number;
  time: number;
  speed: ReplaySpeed;
  ended: boolean;
  winner: string;
  hp: number;
  mhp: number;
  label: string;
  closing: boolean;
}

/**
 * Điểm cắm cho API ánh xạ sự kiện trận → clip chiến đấu v4 (worker -337: victory, enter_arena, cast_*, ult_*, stunned_loop, knockdown, get_up, fist_*).
 * `onCue` trả true = đã tự phát hình cho cue này (bỏ qua ánh xạ clip cũ qua FxMsg); false = dùng đường cũ. Damage/số/hit-stop vẫn đi `DmgMsg`.
 */
export interface StageClipApi {
  onCue(cue: Cue, ctx: { eng: Game; ent(idx: number): StageEnt | undefined; monId(idx: number): string; combo: number; ultIds?: ReadonlySet<string> }): boolean;
}

export class IdleStage {
  /** Hướng tu của mình theo trạng thái idle (nguồn tin cậy: server); nhật ký trận không luôn mang `path`. */
  myPath: (() => string | undefined) | null = null;
  /** Cấp hiện tại của mình theo hub idle (nametag cảnh giới đổi ngay sau Đột Phá, không đợi tải lại). */
  myLevel: (() => number | undefined) | null = null;
  /** Gán khi API clip của -337 sẵn sàng; null = chỉ dùng clip cũ. */
  clips: StageClipApi | null = makeStageClips({
    pathOf: (i) => (this.isPlayer(i) ? this.pathOf(i) : undefined),
    // Khóa số đo clip theo model đang nạp (low-poly mặc định / ?chr=hi): `v4KeyOf` cùng ánh xạ với lúc dựng model
    genderOf: (i) => v4KeyOf(this.pathOf(i) === 'tuyet_thuc' ? 'lt' : i === this.meIdx ? (this.eng.me()?.g === 'f' ? 'f' : 'm') : this.run.pvp?.oppGender === 'f' ? 'f' : 'm'),
    isPlayer: (i) => this.isPlayer(i),
    won: (w) => (this.run.pvp ? (this.run.pvp.last ? this.run.pvp.won : w === (this.run.pvp.swapped ? 'B' : 'A')) : w === 'A'),
    meIdx: () => this.meIdx,
    oppIdx: () => this.oppIdx,
  });
  readonly view: WorldView = { level: '', players: new Map(), monsters: new Map(), nodes: new Map() };
  pose: DirectorPose;
  player: ReplayPlayer;
  readonly director: Director;
  speed: ReplaySpeed = 1;
  /** Chạy liên tục: hết trận thì đợi `GAP_SEC` rồi xin trận kế. */
  loop = true;
  /** Xin trận kế (mặc định: trận thử cục bộ cùng Ải, đổi seed). Server P4 sẽ thay hàm này. */
  next: ((prev: IdleRun) => Promise<IdleRun>) | null = null;
  private readonly ov: StageOverlay;
  private combo = 0;
  private oppCombo = 0;
  /** Các lượt Luận Đạo còn chờ phát (lượt 2…). */
  private queue: IdleRun[] = [];
  /** Trận Thí Luyện/Ải Chủ gần nhất: nguồn `prev` cho `next` sau khi xong Luận Đạo. */
  private lastPve: IdleRun;
  private ghostAt = 0;
  /** Vận tốc thật (m/s, làm mượt) của nhân vật mình trên sân: đưa cho engine để chọn clip đi/chạy và nhịp bước. */
  private meSpeed = 0;
  /** Bề rộng cột trang UI đang phủ giữa màn (px); 0 = không có trang (khung toàn cảnh). UI gọi `setPageColumn`. */
  private pageColumnPx = 0;
  /** Vùng cột trang che do UI khai báo (`setStageInset`); ưu tiên hơn `pageColumnPx`. */
  private inset: StageInset | null = getStageInset();
  private offInset = subscribeStageInset((r) => (this.inset = r));
  private meLast: { x: number; z: number } | null = null;
  /** Tư thế đang bật: phát lại nhịp aura tới hết thời gian (giây replay còn lại; giây thật tới nhịp sau). */
  private stances = new Map<number, { left: number; next: number; pal: string }>();
  /** Hiệu ứng kéo dài kiểu mới (tư thế/trận/hiện thân) đang bật: tắt khi hết `left` giây replay hoặc chủ chết. */
  private held: { owner: number; kind: 'stance' | 'formation' | 'summon'; left: number; fx: Held[] }[] = [];
  /** Chống dồn chớp hiện thân/trận: giây thật phát gần nhất theo `chiêu:đích`. */
  private tickAt = new Map<string, number>();
  private ghostT = 0;
  private gap = 0;
  private pending: Promise<IdleRun> | null = null;
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '1') this.setSpeed(1);
    else if (e.key === '2') this.setSpeed(2);
    else if (e.key === '4') this.setSpeed(4);
  };

  constructor(
    private readonly eng: Game,
    private run: IdleRun,
  ) {
    const home = allyHome(run.kind, 0);
    this.director = new Director(DIRECTOR_DEFAULT, home);
    this.pose = this.director.pose;
    this.player = new ReplayPlayer(run.result.events, run.cfg);
    this.preloadFoes();
    this.lastPve = run;
    if (!run.pvp) idleMusic.enter(realmOfStage(run.stage), run.kind === 'boss');
    LEGACY_FX_SKIP.add('skl_phi_kiem');
    window.addEventListener('keydown', this.onKey);
    this.offZoom = bindStageZoom(eng.canvas, this.director, () => this.camOverride !== null);
    this.ov = new StageOverlay(eng.stage);
    setStageProbe({
      battleId: () => this.run.battleId,
      time: () => this.player.time,
      speed: () => this.speed,
      setSpeed: (s) => this.setSpeed(s),
      skip: () => this.skip(),
      replaying: () => (this.run.hold === true || this.run.kind === 'boss' || this.run.kind === 'pvp') && !this.player.ended,
    });
    // số sát thương to hơn trên sân khấu trận (CSS `.dmg-layer.idle` ở ui/idle/idle.css)
    eng.stage.querySelector('.dmg-layer')?.classList.add('idle');
    if (import.meta.env.DEV) (window as unknown as { __idle?: unknown }).__idle = this;
  }

  dispose(): void {
    this.offZoom();
    LEGACY_FX_SKIP.delete('skl_phi_kiem');
    window.removeEventListener('keydown', this.onKey);
    setStageProbe(null);
    this.offInset();
    this.ov.dispose();
    this.dropHeld();
    idleMusic.leave();
    this.eng.stage.querySelector('.dmg-layer')?.classList.remove('idle');
  }

  /** Trang UI mở/đóng: `px` = bề rộng cột trang ở giữa (mặc định 560 px), 0 hoặc `null` = đóng. Camera tự dãn khung ra hai dải bên (desktop) hoặc đẩy trận lên trên (≤ 700 px). */
  setPageColumn(px: number | null = PAGE_COLUMN_PX): void {
    this.pageColumnPx = px && px > 0 ? px : 0;
  }

  setSpeed(s: ReplaySpeed): void {
    this.speed = s;
    this.player.speed = s;
  }

  /** Chỉ số thực thể của MÌNH trong trận đang phát (Luận Đạo lượt 2 đổi bên nên mình là phe B). */
  private get meIdx(): number {
    return this.run.pvp?.swapped ? 1 : 0;
  }

  private get oppIdx(): number {
    return this.run.pvp ? 1 - this.meIdx : -1;
  }

  private isPlayer(idx: number): boolean {
    return idx === this.meIdx || idx === this.oppIdx;
  }

  status(): IdleStatus {
    const a = this.player.ent(this.meIdx);
    return {
      wave: this.player.wave,
      time: this.player.time,
      speed: this.speed,
      ended: this.player.ended,
      winner: this.player.winner,
      hp: a?.hp ?? 0,
      mhp: a?.mhp ?? 1,
      label: this.run.label,
      closing: this.director.closing,
    };
  }

  /** Bỏ qua phần còn lại của trận (nút "Bỏ qua"): cue còn lại bắn một loạt, thực thể về trạng thái cuối. */
  skip(): void {
    for (const c of this.player.skipToEnd()) this.dispatch(c);
    this.dropHeld();
  }

  /** Đổi sang trận mới (từ server hoặc mock). */
  start(run: IdleRun, rest: readonly IdleRun[] = []): void {
    this.run = run;
    this.queue = [...rest];
    if (!run.pvp) {
      this.lastPve = run;
      this.view.players.delete(OPP_ID);
    }
    this.oppCombo = 0;
    this.ultsSeen = 0;
    this.stances.clear();
    this.dropHeld();
    this.tickAt.clear();
    if (!run.pvp) idleMusic.enter(realmOfStage(run.stage), run.kind === 'boss');
    this.player = new ReplayPlayer(run.result.events, run.cfg);
    this.preloadFoes();
    this.player.speed = this.speed;
    this.combo = 0;
    this.gap = 0;
    this.view.monsters.clear();
    this.ov.hideBanner();
    if (run.pvp) this.ov.show(t('idle.banner.round', { n: run.pvp.round + 1, max: run.pvp.rounds }), 'wave', run.pvp.ghost ? t('idle.arena.ghost') : run.pvp.oppName);
  }

  /** Nạp trước skin của mọi loại địch trong trận (kể cả đợt sau và Ải Chủ) để chúng không hiện bằng model khối tạm. */
  private preloadFoes(): void {
    const seen = new Set<string>();
    for (const e of this.player.ents) {
      if (e.side !== 'B' || seen.has(e.id)) continue;
      seen.add(e.id);
      this.eng.ents.preloadMonster(e.id);
    }
  }

  /** Phát một trận Luận Đạo (các lượt nối nhau) ngay lên sân khấu. */
  startPvp(runs: readonly IdleRun[]): void {
    const [first, ...rest] = runs;
    if (first) this.start(first, rest);
  }

  /** Mỗi khung (gọi trước `ents.update`). `dt` là giây thật. */
  update(dt: number): void {
    // hướng pháp đứng yên thi pháp từ xa; còn lại chạy tới mục tiêu rồi đi bộ về (replay.ts)
    for (const i of [this.meIdx, this.oppIdx]) if (i >= 0) this.player.setStay(i, CASTER_PATHS.has(this.pathOf(i) ?? ''));
    for (const c of this.player.advance(dt)) this.dispatch(c);
    this.trackSpeed(dt);
    this.tickStances(dt);
    this.tickHeld(dt);
    this.tickDeferred(dt);
    this.tickHoldDead(dt);
    const busy = this.deferred.length > 0 || this.holdDead.size > 0;
    if (this.player.ended && this.queue.length) {
      this.gap = gapElapsed(this.gap, dt, busy);
      if (this.gap >= ROUND_GAP_SEC) {
        const [nx, ...rest] = this.queue;
        this.start(nx!, rest);
      }
    } else if (this.player.ended && this.loop && !this.pending) {
      this.gap = gapElapsed(this.gap, dt, busy);
      if (this.gap >= GAP_SEC) this.requestNext();
    }
    // Luận Đạo lượt đổi bên: mình là phe B nên replay ẩn xác sau CORPSE_SEC; người chơi (mình và Phân Ảnh) gục vẫn ở lại tới hết banner kết quả.
    for (const i of [this.meIdx, this.oppIdx]) {
      const pe = this.player.ent(i);
      if (pe) pe.visible = true;
    }
    this.buildView(dt);
    const subs: Subject[] = [];
    for (const e of this.player.ents) {
      // người chơi gục (mình/Phân Ảnh) vẫn nằm trong khung cho tới hết banner kết quả; chỉ quái chết mới rời khung
      if (!e.visible || (!e.alive && e.deadFor > 0.4 && !this.isPlayer(e.idx))) continue;
      subs.push({ x: e.x, z: e.z, w: e.side === 'A' ? 1.2 : e.boss ? 2.6 : 1, ...(e.boss ? { r: 5.5 } : {}) });
    }
    const vw = this.eng.stage.clientWidth;
    const vh = this.eng.stage.clientHeight;
    this.applyCamMode(vw, vh);
    const me = this.meIdx >= 0 ? this.player.ent(this.meIdx) : undefined;
    this.director.setFocus(me?.visible ? me : null);
    this.director.setFrame(this.inset ? frameForInset(vw, vh, this.inset) : frameFor(vw, vh, this.pageColumnPx), vw / Math.max(1, vh));
    this.pose = this.director.update(dt, subs);
    // phòng tập (Diễn Võ Trường): camera tự do thay tư thế của Director (không sửa Director)
    if (this.camOverride) this.pose = this.camOverride(this.pose);
    this.updateBars();
  }

  /** Vận tốc thật của mình = quãng đi / dt (hit-stop dừng thời gian replay nên tự về 0); làm mượt như đường di chuyển thường. */
  private trackSpeed(dt: number): void {
    const a = this.player.ent(this.meIdx);
    if (!a || dt < 1e-4) return;
    const last = this.meLast;
    const sp = last ? Math.hypot(a.x - last.x, a.z - last.z) / dt : 0;
    this.meLast = { x: a.x, z: a.z };
    this.meSpeed += (Math.min(sp, 40) - this.meSpeed) * Math.min(1, dt * 12);
  }

  /** Thanh máu trên đầu: phe ta + địch còn sống. Chiếu bằng camera khung trước (lệch ≤ 1 khung). */
  private updateBars(): void {
    const eng = this.eng;
    const w = eng.stage.clientWidth;
    const h = eng.stage.clientHeight;
    const items: BarItem[] = [];
    for (const e of this.player.ents) {
      if (!e.visible || !e.alive || e.moving > 0) continue;
      const id = this.monId(e.idx);
      // phe ta: đỉnh đầu theo độ cao nhân vật (topOf của người chơi nằm trên cả bảng tên); địch: topOf
      if (this.isPlayer(e.idx)) _top.set(e.x, groundAt(e.x, e.z) + 2.15, e.z);
      else if (!eng.ents.topOf(id, _top)) continue;
      const p = projectPx(_top, eng.camera, w, h);
      if (!p) continue;
      const pips = this.pipsOf(e.idx);
      items.push({ key: id, x: p.x, y: p.y - 4, frac: e.mhp > 0 ? e.hp / e.mhp : 0, side: this.run.pvp ? (e.idx === this.meIdx ? 'A' : 'B') : e.side, boss: e.boss, ...(pips ? { pips } : {}) });
    }
    this.ov.setBars(items);
  }

  /** Kiếm Ý của mình (5 ô) và Kiếm Ấn trên địch (3 ô tối thiểu): đọc từ sự kiện `res`/`mark` của mô phỏng, client chỉ vẽ. */
  private pipsOf(idx: number): BarItem['pips'] {
    if (idx === this.meIdx) {
      // chỉ hiện sau khi mô phỏng đã ghi tài nguyên cho mình (Kiếm tu); Lâm Thồn không có
      return this.player.hasResource(idx) ? { kind: 'y', n: this.player.resource(idx), max: KIEM_Y_MAX } : undefined;
    }
    const n = this.player.markStacks(idx, 'kiem_an');
    return n > 0 ? { kind: 'an', n, max: Math.max(3, n) } : undefined;
  }

  private requestNext(): void {
    const prev = this.lastPve;
    const fn = this.next ?? (async (p: IdleRun) => (await import('./mock')).mockRun({ boss: p.kind === 'boss', seed: (p.result.ticks % 9973) + 7 }));
    this.pending = fn(prev)
      .then((r) => this.start(r))
      .catch(() => {
        this.loop = false;
      })
      .finally(() => {
        this.pending = null;
      }) as unknown as Promise<IdleRun>;
  }

  /** Đặt người chơi của mình (mô hình + vị trí vẽ) vào chỗ của phe ta. Gọi ngay sau khi engine tính `renderPos`. */
  syncLocal(): void {
    const a = this.player.ent(this.meIdx);
    if (!a) return;
    const y = groundAt(a.x, a.z);
    this.eng.renderPos.set(a.x, y, a.z);
    this.eng.facing = a.yaw;
    this.eng.speed = this.meSpeed < 0.05 ? 0 : this.meSpeed;
  }

  /** Toàn cảnh: camera đứng yên, không rung/zoom theo đòn (frameLoop đọc để bỏ rung và nảy FOV). */
  get fixedCam(): boolean {
    return this.director.fixed;
  }

  /** Chỉ phòng tập dev: ép chế độ camera (thay Cài đặt/`?cam=`) và/hoặc thay tư thế cuối; null = như game thường. */
  camForce: IdleCamMode | null = null;
  camOverride: ((p: DirectorPose) => DirectorPose) | null = null;
  private camKey = '';
  private safeAt = -1e9;
  private safe: SafeArea = { top: 0.1, bottom: 0.17 };
  /** Gỡ điều khiển zoom camera (`bindStageZoom`). */
  private readonly offZoom: () => void;

  /** Chọn chế độ camera (cờ `?cam=` ghi đè Cài đặt) và tính lại tư thế cố định khi đổi đấu trường/kích thước/vùng HUD (không tính theo từng khung). */
  private applyCamMode(vw: number, vh: number): void {
    const mode = this.camForce ?? FLAGS.idleCam ?? getIdleSettings().camMode;
    this.director.setMode(mode);
    if (mode !== 'overview') return;
    const now = performance.now();
    if (now - this.safeAt > 500) {
      this.safeAt = now;
      const hh = document.querySelector('.hh')?.getBoundingClientRect();
      this.safe = safeAreaFor(vw, vh, hh && hh.height > 0 ? hh.bottom : undefined);
    }
    // Trang UI phủ lên: tính lại tư thế cố định cho phần màn hình còn thấy (dải bên ở desktop, nửa trên ở khổ hẹp), chuyển mượt 0,4 s như khi đổi kích thước.
    const cov = coveredSafe(vw, vh, this.pageColumnPx, this.inset);
    const safe: SafeArea = { top: this.safe.top, bottom: Math.max(this.safe.bottom, cov?.bottom ?? 0), ...(cov?.xLo !== undefined ? { xLo: cov.xLo, xHi: cov.xHi! } : {}) };
    const key = `${this.run.kind}|${vw}x${vh}|${safe.top.toFixed(3)}|${safe.bottom.toFixed(3)}|${safe.xLo?.toFixed(3) ?? ''}|${safe.xHi?.toFixed(3) ?? ''}`;
    if (key === this.camKey) return;
    this.camKey = key;
    this.director.setOverview(fitOverview(overviewBounds(this.run.kind), vw / Math.max(1, vh), safe, STAGE_FLOOR));
  }

  /** Vị trí camera cho `updateCamera`. */
  camera(): { x: number; y: number; z: number; tx: number; ty: number; tz: number } {
    // Độ cao điểm nhìn = mặt đất ở đó + `pose.ty` (1,2 m khi khung bình thường; cut-in 3D đặt độ cao tương đối so với mặt đất, phòng không nằm ở y = 0).
    const p = { ...this.pose, ty: groundAt(this.pose.tx, this.pose.tz) + this.pose.ty };
    const c = cameraPosition(p);
    return { ...c, tx: p.tx, ty: p.ty, tz: p.tz };
  }

  private monId(idx: number): string {
    return idx === this.meIdx ? this.eng.sid : idx === this.oppIdx ? OPP_ID : `i${idx}`;
  }

  private buildView(dt: number): void {
    const me = this.eng.me();
    const a = this.player.ent(this.meIdx);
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
      const mine = this.run.path ?? this.myPath?.();
      if (mine) ps.mt = methodOfPath(mine) ?? ps.mt;
      // hướng Tuyệt Thức Kiếm Tu = nhân vật Lâm Thồn (model + thư viện clip riêng, khóa 'lt')
      if (mine === 'tuyet_thuc') ps.g = 'lt';
      ps.hp = Math.max(0, Math.round(a.hp));
      ps.mhp = Math.round(a.mhp);
      ps.fl = a.alive ? 0 : PF_DEAD;
    }
    const pv = this.run.pvp;
    const o = pv ? this.player.ent(this.oppIdx) : undefined;
    if (pv && o && me) {
      let ps = this.view.players.get(OPP_ID);
      if (!ps) {
        ps = {} as PState;
        this.view.players.set(OPP_ID, ps);
      }
      const src = me as unknown as Record<string, unknown>;
      const dst = ps as unknown as Record<string, unknown>;
      for (const k of PSTATE_KEYS) dst[k] = src[k];
      // đối thủ: nhân vật v4 theo hướng tu/giới của snapshot; phân biệt với mình bằng vòng mực nhạt dưới chân (`oppRing`)
      ps.name = pv.ghost ? t('idle.arena.ghost') : pv.oppName;
      ps.lv = pv.oppLevel ?? ps.lv;
      ps.g = pv.oppPath === 'tuyet_thuc' ? 'lt' : pv.oppGender;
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
    for (const e of this.player.ents) {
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

  /** Cue trễ hiển thị (sát thương/chết của chiêu Kiếm tu để khớp va chạm VFX): còn `left` giây replay. */
  private deferred: { left: number; cue: Cue }[] = [];
  /** Mục tiêu vừa chết (cue trễ vừa xả): giữ xác `left` giây để thấy cú ngã sau khi kiếm chạm. */
  private holdDead = new Map<number, number>();
  private flushing = false;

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

  private dispatch(c: Cue): void {
    if (this.deferCue(c)) return;
    this.dispatchBase(c);
    // clip chiến đấu chạy SAU đường cũ để ghi đè động tác IK mà FxMsg vừa gọi
    this.clips?.onCue(c, { eng: this.eng, ent: (i) => this.player.ent(i), monId: (i) => this.monId(i), combo: this.combo, ultIds: this.run.cfg.ultIds });
  }

  /** Địch của mình còn sống và đang hiện: theo phe đối diện với thực thể của mình (Luận Đạo lượt đổi bên: mình là phe B nên `foesAlive()` sẽ trả chính mình). */
  private foesOfMe(): { x: number; z: number }[] {
    return foesOf(this.player.ents, this.meIdx);
  }

  private dispatchBase(c: Cue): void {
    const eng = this.eng;
    const ent = (i: number) => this.player.ent(i);
    switch (c.k) {
      case 'spawn': {
        const e = ent(c.idx);
        if (e?.boss) {
          this.director.closeup('boss', e);
          this.ov.show(t('idle.banner.boss'), 'boss');
        }
        break;
      }
      case 'wave':
        this.director.wavePull();
        if (c.n > 1) idleMusic.event('wave');
        if (this.player.waveCount > 1 || c.n > 1) this.ov.show(t('idle.banner.wave', { n: c.n, max: this.player.waveCount }), 'wave');
        break;
      case 'end':
      {
        kiemFxIfAny()?.tickerStopAll(); // buff kéo dài của bộ VFX Kiếm tu (Kiếm Đan, Phân Anh) hết cùng trận
        // Luận Đạo: thắng/bại tính theo phía MÌNH (lượt 2 mình là phe B); lượt cuối hiện kết quả chung cuộc của cả trận.
        const pv = this.run.pvp;
        const won = pv ? (pv.last ? pv.won : c.winner === (pv.swapped ? 'B' : 'A')) : c.winner === 'A';
        idleMusic.event(won ? 'win' : 'lose');
        this.ov.show(t(won ? 'idle.banner.win' : c.winner === 'timeout' && !pv?.last ? 'idle.banner.timeout' : 'idle.banner.lose'), won ? 'win' : 'lose');
      }
        break;
      case 'cast': {
        const s = ent(c.idx);
        if (!s) break;
        if (this.isPlayer(c.idx)) {
          const fx = SKILL_FX.get(c.skill);
          if (fx) {
            // vùng rơi của bầy Vạn Kiếm = tâm cụm quái còn sống (không phải riêng quái bị nhắm), bán kính theo chiêu.
            const foes = AOE_KIEM.has(c.skill) && c.idx === this.meIdx ? this.foesOfMe() : [];
            const area = foes.length ? { x: foes.reduce((a, e) => a + e.x, 0) / foes.length, z: foes.reduce((a, e) => a + e.z, 0) / foes.length, r: 10 } : null;
            // Kiếm Ấn trên mục tiêu + Kiếm Ý lúc cast (mô phỏng chỉ tiêu ở mốc trúng, nên đây là số TRƯỚC khi tiêu) cho VFX v4 (Truy Hồn thêm kiếm, Vạn Kiếm thêm dòng)
            eng.fxKiem.set(this.monId(c.idx), { marks: this.player.markStacks(c.target, 'kiem_an'), kiemY: this.player.resource(c.idx) });
            this.fx({ t: fx, src: this.monId(c.idx), dst: this.monId(c.target), s: c.skill, n: 0, ...(area ?? {}) });
          }
          // hướng pháp: niệm bằng clip cast của v4 (đè tư thế IK cầm kiếm mà FxMsg vừa gọi)
          const castPose = CASTER_PATHS.has(this.pathOf(c.idx) ?? '') ? castPoseOf(c.skill, this.run.cfg.ultIds?.has(c.skill) ?? false) : undefined;
          if (castPose) eng.ents.players.get(this.monId(c.idx))?.model.perform?.(castPose, { skill: c.skill });
          if (c.idx === this.meIdx) this.combo = 0;
          else this.oppCombo = 0;
          if (c.idx === this.meIdx) this.maybeCutin(c.skill);
          // chiêu kéo dài có bộ VFX v4 (Kiếm Đan Bản Mệnh, Ngự Kiếm Trận) tự vẽ suốt thời gian: không bật aura/hiện thân kiểu cũ
          const lg = hasKiemFx(c.skill) ? undefined : lingerOf(c.skill);
          if (lg) this.startLinger(c, lg.kind, lg.sec);
          const p = { x: s.x, z: s.z };
          this.director.onCue(c, () => p, this.run.cfg.ultIds);
        } else this.fx({ t: 'bite', src: this.monId(c.idx), dst: eng.sid });
        break;
      }
      case 'swing': {
        // Đòn thường: động tác phát SỚM SWING_LEAD giây để khung trúng của clip rơi đúng lúc `hit` (số sát thương, hit-stop, VFX trúng).
        if (this.isPlayer(c.src) && c.dst !== c.src) {
          const mine = c.src === this.meIdx;
          const n = (mine ? this.combo++ : this.oppCombo++) % 3;
          const path = this.pathOf(c.src);
          const model = path === 'the_tu' ? eng.ents.players.get(this.monId(c.src))?.model : undefined;
          // Thể tu: clip quyền Tripo (fist_1..3 theo n); hướng khác: chuỗi kiếm qua FxMsg như cũ
          if (!model?.perform?.(n === 0 ? 'the_quyen' : `the_quyen_${n + 1}`, { skill: 'the_quyen', combo: n })) {
            const basic = SKILL_FX.get('skl_phi_kiem') ?? 'sword';
            this.fx({ t: basic, src: this.monId(c.src), dst: this.monId(c.dst), n, s: 'skl_phi_kiem' });
          }
        } else if (!this.isPlayer(c.src)) this.fx({ t: 'bite', src: this.monId(c.src), dst: eng.sid });
        break;
      }
      case 'hit': {
        const m: DmgMsg = {
          dst: this.monId(c.dst),
          n: c.v,
          src: this.monId(c.src),
          ...(c.crit ? { crit: true } : {}),
          ...(c.tier > 0 ? { hv: true } : {}),
          tr: TR[c.tier],
        };
        // Thủy Mặc: vết va của đòn thường theo hướng tu (fx_basic_<path>); HitFx lùi về vết chung khi chưa có timeline
        const bp = !c.skill && this.isPlayer(c.src) ? this.pathOf(c.src) : undefined;
        // chiêu có bộ VFX v4: timeline đã vẽ va chạm, bỏ vết va/chí mạng/mảnh vụn kiểu cũ
        const ks = !!c.skill && this.isPlayer(c.src) && hasKiemFx(c.skill);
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
        // nảy camera nhẹ khi ta đánh trúng đòn nặng (không rung/xoay; x4 giảm một nửa)
        if (c.src === this.meIdx && c.tier > 0) this.director.punch((c.tier === 2 ? 1.5 : 0.7) * (this.speed === 4 ? 0.5 : 1));
        break;
      }
      case 'heal':
        applyDmgMsg(eng, { dst: this.monId(c.idx), n: c.v, heal: true });
        break;
      case 'death': {
        const e = ent(c.idx);
        if (e?.boss) this.director.closeup('bossDeath', e);
        if (this.isPlayer(c.idx)) kiemFxIfAny()?.tickerStopAll(); // Kiếm tu ngã: Kiếm Đan/Phân Anh tắt theo
        break;
      }
      case 'mech':
        this.mechFx(c.kind, c.idx);
        break;
      case 'enrage':
        this.mechFx(ENRAGE_KIND, this.player.ents.find((e) => e.boss && e.alive)?.idx ?? -1);
        break;
      default:
        break;
    }
  }

  /** Dấu hiệu cơ chế Ải Chủ (gọi quái, xóa khiên, nổi cuồng, khiên, hồi): xem mechFx.ts. Xóa khiên phát tại phe ta, còn lại tại boss. */
  private mechFx(kind: string, bossIdx: number): void {
    const e = this.player.ent(mechOnMe(kind) ? this.meIdx : bossIdx);
    const runner = this.eng.skillFx?.runner;
    if (!e || !runner) return;
    // buff_purge kiểu mới: phát tại boss, hướng tới người chơi
    const me = this.player.ent(this.meIdx);
    const toward = me ? { x: me.x, y: groundAt(me.x, me.z), z: me.z, chest: 1.3 } : undefined;
    playMech(runner, kind, { x: e.x, y: groundAt(e.x, e.z), z: e.z, yaw: e.yaw }, toward);
  }

  /** Hướng tu của người chơi `idx` (mình theo trận/hub, đối thủ Luận Đạo theo snapshot). */
  /** Số tuyệt chiêu của phe ta đã ra trong trận này (chọn cut-in đầy đủ hay gọn). */
  private ultsSeen = 0;

  /** Cut-in tuyệt chiêu của hướng có tranh riêng (Lâm Thồn): đầy đủ lần đầu mỗi trận và ở Ải Chủ, gọn sau đó; tắt ở Thiết Lập thì thôi. */
  private maybeCutin(skill: string): void {
    const path = this.run.path ?? this.myPath?.();
    // Kiếm tu: cut-in 3D theo demo v4 (camera bay sau lưng rồi trả lại khung trận), thay tranh 2D; chỉ phía mình, cùng nút tắt cut-in.
    if (path === 'kiem_tu' && CUTIN_3D[skill] !== undefined) {
      if (getIdleSettings().cutin) this.cutin3d(CUTIN_3D[skill]!);
      return;
    }
    if (!(this.run.cfg.ultIds?.has(skill) ?? false)) return; // đường 2D (Lâm Thồn): chỉ tuyệt chiêu
    const art = cutinArtUrl(path);
    if (!art) return;
    const mode = cutinMode({ enabled: getIdleSettings().cutin, boss: this.run.kind === 'boss', ultsSeen: this.ultsSeen });
    this.ultsSeen++;
    if (mode) this.ov.showCutin(mode, t('skill.' + skill + '.name'), cutinSeconds(mode), art);
  }

  /**
   * CHỈ phòng tập Diễn Võ Trường (dev): phát cut-in thật của hướng tu đang phát như lúc ra tuyệt kỹ, không cần đợi mô phỏng tới chiêu đó.
   * Kiếm tu → cut-in camera 3D (`CUTIN_3D`), hướng có tranh (Lâm Thồn) → tranh 2D (đầy/gọn theo luật `cutinMode`, không tính vào số tuyệt chiêu của trận).
   * Tôn trọng nút Cut-in ở Thiết Lập. Trả: 'off' = cut-in đang tắt, 'none' = không phát được (hướng không có cut-in / chưa có địch), còn lại = kiểu đã phát.
   */
  devCutin(): 'off' | 'none' | '3d' | 'full' | 'compact' {
    if (!getIdleSettings().cutin) return 'off';
    const path = this.run.path ?? this.myPath?.();
    if (path === 'kiem_tu') {
      const sk = Object.keys(CUTIN_3D)[0];
      return sk !== undefined && this.cutin3d(CUTIN_3D[sk]!) ? '3d' : 'none';
    }
    const art = cutinArtUrl(path);
    if (!art) return 'none';
    const skill = [...(this.run.cfg.ultIds ?? [])][0] ?? this.run.build.ult?.skill ?? this.run.build.skills[0]?.id;
    const mode = cutinMode({ enabled: true, boss: this.run.kind === 'boss', ultsSeen: this.ultsSeen }) ?? 'compact';
    this.ov.showCutin(mode, skill ? t('skill.' + skill + '.name') : '', cutinSeconds(mode), art);
    return mode;
  }

  /** Cut-in camera 3D quanh người ra chiêu của mình (xem `CUTIN_3D`): đích nhìn = tâm cụm địch còn sống, không có địch thì bỏ (false). */
  private cutin3d(dur: number): boolean {
    const me = this.player.ent(this.meIdx);
    const foes = this.foesOfMe();
    if (!me || !foes.length) return false;
    const tx = foes.reduce((a, e) => a + e.x, 0) / foes.length;
    const tz = foes.reduce((a, e) => a + e.z, 0) / foes.length;
    const f = Math.hypot(tx - me.x, tz - me.z) || 1;
    const fx = (tx - me.x) / f;
    const fz = (tz - me.z) / f;
    const yaw = this.pose.yaw;
    const O = CUTIN_3D_OFFSET;
    // độ cao TƯƠNG ĐỐI mặt đất (xem `camera()`): sàn phẳng nên một mức dùng chung cho điểm giữa và điểm nhìn
    const mid = { x: me.x - fx * O.back - Math.sin(yaw) * O.toCam, y: O.up, z: me.z - fz * O.back - Math.cos(yaw) * O.toCam };
    return this.director.cutin3d(mid, { x: tx, y: O.lookY, z: tz }, dur);
  }

  /** Hướng tu của người chơi theo sid hiển thị (mình / Phân Ảnh đối thủ); undefined với quái. */
  pathOfSid(sid: string): string | undefined {
    return sid === this.eng.sid ? this.pathOf(this.meIdx) : sid === OPP_ID && this.oppIdx >= 0 ? this.pathOf(this.oppIdx) : undefined;
  }

  private pathOf(idx: number): string | undefined {
    return idx === this.meIdx ? (this.run.path ?? this.myPath?.()) : this.run.pvp?.oppPath;
  }

  /** Khóa bảng màu VFX (công pháp) của người chơi `idx`; không rõ thì bảng mặc định. */
  private palOf(idx: number): string {
    const path = idx === this.meIdx ? (this.run.path ?? this.myPath?.()) : this.run.pvp?.oppPath;
    return (path ? methodOfPath(path) : undefined) ?? LINGER_FALLBACK_PALETTE;
  }

  /** Nhịp sát thương của hiện thân/trận (hit mang `skill` của chiêu kéo dài, do người chơi gây): một chớp nhỏ tại mục tiêu. */
  private lingerTick(c: Extract<Cue, { k: 'hit' }>): void {
    const lg = hasKiemFx(c.skill) ? undefined : lingerOf(c.skill);
    const runner = this.eng.skillFx?.runner;
    if (!runner || !lg || lg.kind === 'stance' || !this.isPlayer(c.src) || c.dst === c.src) return;
    const dst = this.player.ent(c.dst);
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
    const s = this.player.ent(c.idx);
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
        const t = this.player.ent(c.target);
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

  private dropHeld(): void {
    this.deferred = [];
    this.holdDead.clear();
    kiemFxIfAny()?.tickerStopAll();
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
      const o = this.player.ent(h.owner);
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
          const a = f.off.a0 + this.player.time * 0.8;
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

  /** Nhịp aura của tư thế đang bật (phát lại mỗi `STANCE_PERIOD` giây thật tới hết thời gian tư thế theo giây replay). */
  private tickStances(dt: number): void {
    const runner = this.eng.skillFx?.runner;
    for (const [idx, st] of this.stances) {
      st.left -= dt * this.speed;
      st.next -= dt;
      const e = this.player.ent(idx);
      if (st.left <= 0 || !e || !e.alive) {
        this.stances.delete(idx);
        continue;
      }
      if (st.next > 0 || !runner) continue;
      st.next = STANCE_PERIOD;
      playLinger(runner, 'stance', { x: e.x, y: groundAt(e.x, e.z), z: e.z, yaw: e.yaw }, st.pal);
    }
  }

  private fx(m: FxMsg): void {
    this.eng.onFx(m);
  }
}
