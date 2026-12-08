// Sân khấu trận idle (vào thẳng idle trên level `dien_vo_v2`): CHỦ của trận phát lại. Giữ `ReplayPlayer` (nguồn cue), hàng trận/Luận Đạo
// nhiều lượt, tốc độ x1/x2/x4, bỏ qua, camera đạo diễn (`Director`) và móc phòng tập Diễn Võ Trường (`camForce`/`camOverride`/`devCutin`).
// Mọi việc biến cue thành hình (FxMsg/DmgMsg, view giả, thanh máu, cut-in, VFX kéo dài, cue hoãn) nằm ở `StagePresenter` (stagePresenter.ts),
// đọc nguồn qua `CueSource` (cueSource.ts) để trận sống của chế độ chơi tay dùng lại được.
// CHỈ là lớp hình ở máy mình: không gửi gì lên server, không đổi dữ liệu nhân vật, kết quả trận không do đây quyết.
import { getIdleSettings } from '../../ui/idle/idleSettings';
import { t } from '@dtl/content';
import { IDLE_STAGES } from '@dtl/content/idle';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import type { WorldView } from '../entities/entities';
import type { Game } from '../engine';
import { coveredSafe, frameFor, frameForInset, PAGE_COLUMN_PX } from './stageFrame';
import { tallTopOf } from '../camera/bossFrame';
import { cameraPosition, Director, DIRECTOR_DEFAULT, fitOverview, type DirectorPose, type IdleCamMode, type SafeArea, type Subject } from './director';
import type { IdleRun } from './mock';
import { ReplayPlayer, gapElapsed, type Cue, type ReplaySpeed } from './replay';
import { getStageInset, setStageProbe, subscribeStageInset, type StageInset } from '../../ui/idle/stageProbe';
import { idleMusic } from '../audio/idleMusic';
import { CASTER_PATHS } from './mechFx';
import { StagePresenter, type StageClipApi, type StageMatch } from './stagePresenter';
import { allyHome, overviewBounds, safeAreaFor, STAGE_FLOOR } from './stageLayout';
import { bindStageZoom } from './stageZoom';
import type { StageDriver } from './stageDriver';

export type { StageClipApi } from './stagePresenter';

/** Nghỉ giữa hai trận khi chạy liên tục (giây thật). */
const GAP_SEC = 1.6;

/** Cảnh giới (0 Ngưng Khí … 8 Dương Thực) của Ải theo dữ liệu `stages.json` → chọn bài nền (`idleTrackFor`). */
export function realmOfStage(id: string | undefined): number {
  return IDLE_STAGES.find((x) => x.id === id)?.realm ?? 0;
}
/** Nghỉ giữa hai lượt Luận Đạo (giây thật). */
const ROUND_GAP_SEC = 1.4;

/** Thông tin trận cho presenter (object mới mỗi trận). */
function matchOf(run: IdleRun): StageMatch {
  const model = run.model ?? run.build.model;
  return { kind: run.kind, ...(run.path !== undefined ? { path: run.path } : {}), ...(model !== undefined ? { model } : {}), ...(run.cfg.ultIds ? { ultIds: run.cfg.ultIds } : {}), ...(run.pvp ? { pvp: run.pvp } : {}) };
}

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

export class IdleStage implements StageDriver {
  readonly mode = 'replay' as const;
  /** Lớp trình bày: cue + thực thể → hình (view giả, FxMsg/DmgMsg, thanh máu, cut-in, VFX kéo dài). */
  readonly pres: StagePresenter;
  pose: DirectorPose;
  /** Nguồn cue của trận đang phát (thay mỗi `start`). */
  player: ReplayPlayer;
  readonly director: Director;
  speed: ReplaySpeed = 1;
  /** Chạy liên tục: hết trận thì đợi `GAP_SEC` rồi xin trận kế. */
  loop = true;
  /** Xin trận kế (mặc định: trận thử cục bộ cùng Ải, đổi seed). Server P4 sẽ thay hàm này. */
  next: ((prev: IdleRun) => Promise<IdleRun>) | null = null;
  /** Các lượt Luận Đạo còn chờ phát (lượt 2…). */
  private queue: IdleRun[] = [];
  /** Trận Thí Luyện/Ải Chủ gần nhất: nguồn `prev` cho `next` sau khi xong Luận Đạo. */
  private lastPve: IdleRun;
  /** Bề rộng cột trang UI đang phủ giữa màn (px); 0 = không có trang (khung toàn cảnh). UI gọi `setPageColumn`. */
  private pageColumnPx = 0;
  /** Vùng cột trang che do UI khai báo (`setStageInset`); ưu tiên hơn `pageColumnPx`. */
  private inset: StageInset | null = getStageInset();
  private offInset = subscribeStageInset((r) => (this.inset = r));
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
    this.pres = new StagePresenter(eng, this.player, matchOf(run), { cam: this.director, camYaw: () => this.pose.yaw });
    this.lastPve = run;
    if (!run.pvp) idleMusic.enter(realmOfStage(run.stage), run.kind === 'boss');
    window.addEventListener('keydown', this.onKey);
    this.offZoom = bindStageZoom(eng.canvas, this.director, () => this.camOverride !== null);
    setStageProbe({
      battleId: () => this.run.battleId,
      time: () => this.player.time,
      speed: () => this.speed,
      setSpeed: (s) => this.setSpeed(s),
      skip: () => this.skip(),
      replaying: () => (this.run.hold === true || this.run.kind === 'boss' || this.run.kind === 'pvp') && !this.player.ended,
    });
    if (import.meta.env.DEV) (window as unknown as { __idle?: unknown }).__idle = this;
  }

  dispose(): void {
    this.offZoom();
    window.removeEventListener('keydown', this.onKey);
    setStageProbe(null);
    this.offInset();
    this.pres.dispose();
    idleMusic.leave();
  }

  /** Hướng tu của mình theo trạng thái idle (nguồn tin cậy: server); nhật ký trận không luôn mang `path`. Giữ ở presenter. */
  get myPath(): (() => string | undefined) | null {
    return this.pres.myPath;
  }
  set myPath(f: (() => string | undefined) | null) {
    this.pres.myPath = f;
  }

  /** Model nhân vật của mình theo trạng thái idle (`lam_thon` = Lâm Thồn), dùng khi trận không mang model. Giữ ở presenter. */
  get myModel(): (() => string | undefined) | null {
    return this.pres.myModel;
  }
  set myModel(f: (() => string | undefined) | null) {
    this.pres.myModel = f;
  }

  /** Cấp hiện tại của mình theo hub idle (nametag cảnh giới đổi ngay sau Đột Phá, không đợi tải lại). Giữ ở presenter. */
  get myLevel(): (() => number | undefined) | null {
    return this.pres.myLevel;
  }
  set myLevel(f: (() => number | undefined) | null) {
    this.pres.myLevel = f;
  }

  /** API clip chiến đấu nhân vật (mặc định `makeStageClips`); null = chỉ dùng clip cũ. */
  get clips(): StageClipApi | null {
    return this.pres.clips;
  }
  set clips(c: StageClipApi | null) {
    this.pres.clips = c;
  }

  /** `WorldView` giả cho `ents.update` (presenter dựng mỗi khung). */
  get view(): WorldView {
    return this.pres.view;
  }

  /** Trang UI mở/đóng: `px` = bề rộng cột trang ở giữa (mặc định 560 px), 0 hoặc `null` = đóng. Camera tự dãn khung ra hai dải bên (desktop) hoặc đẩy trận lên trên (≤ 700 px). */
  setPageColumn(px: number | null = PAGE_COLUMN_PX): void {
    this.pageColumnPx = px && px > 0 ? px : 0;
  }

  setSpeed(s: ReplaySpeed): void {
    this.speed = s;
    this.player.speed = s;
    this.pres.speed = s;
  }

  status(): IdleStatus {
    const a = this.player.ent(this.pres.meIdx);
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
    this.pres.consume(this.player.skipToEnd());
    this.pres.dropHeld();
  }

  /** Đổi sang trận mới (từ server hoặc mock). */
  start(run: IdleRun, rest: readonly IdleRun[] = []): void {
    this.run = run;
    this.queue = [...rest];
    if (!run.pvp) this.lastPve = run;
    this.player = new ReplayPlayer(run.result.events, run.cfg);
    this.player.speed = this.speed;
    this.pres.reset(this.player, matchOf(run));
    if (!run.pvp) idleMusic.enter(realmOfStage(run.stage), run.kind === 'boss');
    this.gap = 0;
    if (run.pvp) this.pres.ov.show(t('idle.banner.round', { n: run.pvp.round + 1, max: run.pvp.rounds }), 'wave', run.pvp.ghost ? t('idle.arena.ghost') : run.pvp.oppName);
  }

  /** Phát một trận Luận Đạo (các lượt nối nhau) ngay lên sân khấu. */
  startPvp(runs: readonly IdleRun[]): void {
    const [first, ...rest] = runs;
    if (first) this.start(first, rest);
  }

  /** Mỗi khung (gọi trước `ents.update`). `dt` là giây thật. */
  update(dt: number): void {
    const pr = this.pres;
    // hướng pháp đứng yên thi pháp từ xa; còn lại chạy tới mục tiêu rồi đi bộ về (replay.ts)
    for (const i of [pr.meIdx, pr.oppIdx]) if (i >= 0) this.player.setStay(i, CASTER_PATHS.has(pr.pathOf(i) ?? ''));
    pr.consume(this.player.advance(dt));
    pr.tick(dt);
    const busy = pr.busy;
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
    for (const i of [pr.meIdx, pr.oppIdx]) {
      const pe = this.player.ent(i);
      if (pe) pe.visible = true;
    }
    pr.buildView(dt);
    const subs: Subject[] = [];
    for (const e of this.player.ents) {
      // người chơi gục (mình/Phân Ảnh) vẫn nằm trong khung cho tới hết banner kết quả; chỉ quái chết mới rời khung
      if (!e.visible || (!e.alive && e.deadFor > 0.4 && !pr.isPlayer(e.idx))) continue;
      // Ải Chủ: bán kính thân + đỉnh model (khung boss lùi xa cho Ải Chủ cao, camera/bossFrame.ts); chỉ còn sống mới tính đỉnh (xác đang ngã thì không)
      subs.push({ x: e.x, z: e.z, w: e.side === 'A' ? 1.2 : e.boss ? 2.6 : 1, ...(e.boss ? { r: 5.5, top: e.alive ? tallTopOf(this.eng.ents?.monsters.get(pr.monId(e.idx))) : 0 } : {}) });
    }
    const vw = this.eng.stage.clientWidth;
    const vh = this.eng.stage.clientHeight;
    this.applyCamMode(vw, vh);
    const me = pr.meIdx >= 0 ? this.player.ent(pr.meIdx) : undefined;
    this.director.setFocus(me?.visible ? me : null);
    this.director.setFrame(this.inset ? frameForInset(vw, vh, this.inset) : frameFor(vw, vh, this.pageColumnPx), vw / Math.max(1, vh));
    this.pose = this.director.update(dt, subs);
    // phòng tập (Diễn Võ Trường): camera tự do thay tư thế của Director (không sửa Director)
    if (this.camOverride) this.pose = this.camOverride(this.pose);
    pr.updateBars();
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
    this.pres.syncLocal();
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

  /**
   * CHỈ phòng tập Diễn Võ Trường (dev): phát cut-in thật của hướng tu đang phát như lúc ra tuyệt kỹ, không cần đợi mô phỏng tới chiêu đó.
   * Kiếm tu → cut-in camera 3D (`CUTIN_3D`), hướng có tranh (Lâm Thồn) → tranh 2D (đầy/gọn theo luật `cutinMode`, không tính vào số tuyệt chiêu của trận).
   * Tôn trọng nút Cut-in ở Thiết Lập. Trả: 'off' = cut-in đang tắt, 'none' = không phát được (hướng không có cut-in / chưa có địch), còn lại = kiểu đã phát.
   */
  devCutin(): 'off' | 'none' | '3d' | 'full' | 'compact' {
    if (!getIdleSettings().cutin) return 'off';
    const skill = [...(this.run.cfg.ultIds ?? [])][0] ?? this.run.build.ult?.skill ?? this.run.build.skills[0]?.id;
    return this.pres.devCutin(skill);
  }

  /** CHỈ phòng tập (nhật ký sự kiện trận, DV2-6b): trận đang phát (đổi = dựng lại nhật ký). */
  get devRun(): IdleRun {
    return this.run;
  }

  /** Đặt cờ đứng yên thi pháp của hướng pháp cho trình phát `p` (như `update` làm mỗi khung). */
  private stayOf(p: ReplayPlayer): void {
    const pr = this.pres;
    for (const i of [pr.meIdx, pr.oppIdx]) if (i >= 0) p.setStay(i, CASTER_PATHS.has(pr.pathOf(i) ?? ''));
  }

  /**
   * CHỈ phòng tập (DV2-6b): mọi cue của trận đang phát kèm giây phát lại lúc nó bắn, chạy một trình phát RIÊNG không hình (bước 1/60 s, như
   * `devSeek`), nên mốc trùng đúng chỗ `devSeek` tua tới. Không đụng trận đang hiện. `max` = trần số cue.
   */
  devCueTimes(max = 20000): { t: number; cue: Cue }[] {
    const p = new ReplayPlayer(this.run.result.events, this.run.cfg);
    this.stayOf(p);
    const out: { t: number; cue: Cue }[] = [];
    for (let n = 0; !p.ended && n < 200000 && out.length < max; n++) for (const c of p.advance(1 / 60)) out.push({ t: p.time, cue: c });
    return out;
  }

  /**
   * CHỈ phòng tập (DV2-6b): dựng lại trận đang phát từ đầu rồi tua KHÔNG HÌNH (bỏ cue: không VFX, số, khựng, âm) tới giây phát lại `t`; trả giây đã tới.
   * Thực thể (chỗ đứng, máu, sống/chết, đợt) theo trình phát nên khung kế đúng thời điểm; hiệu ứng đang dở của đoạn bỏ qua không có.
   */
  devSeek(t: number): number {
    this.start(this.run, this.queue);
    const p = this.player;
    this.stayOf(p);
    for (let n = 0; p.time < t - 1e-6 && !p.ended && n < 200000; n++) p.advance(1 / 60);
    this.pres.dropHeld();
    return p.time;
  }

  /** Hướng tu của người chơi theo sid hiển thị (mình / Phân Ảnh đối thủ); undefined với quái. */
  pathOfSid(sid: string): string | undefined {
    return this.pres.pathOfSid(sid);
  }
}
