// Sân khấu chế độ chơi tay (`?play=action`, docs/handbook/action-mode.md): người chơi tự chạy (WASD / cần ảo), tung chiêu (phím 1–5, nút chạm,
// hoặc Tự động), đòn thường tự đánh quái gần nhất; bầy quái + vạch cảnh báo của `ActionSim` (packages/shared/src/action).
// Thay `IdleStage` ở `eng.idle` (cùng mặt `StageDriver`); dùng lại TOÀN BỘ lớp trình bày (`StagePresenter`: FxMsg/DmgMsg, clip nhân vật, VFX, thanh máu,
// banner) qua nguồn trận sống `LiveSource`. Camera bám theo `FollowCam`. Trận kế: `next` (PR8 nối server `action.start/finish`; mặc định dựng
// kế hoạch cục bộ, chỉ để chơi thử, không ghi gì lên server).
import { ACTION_DT, ACTION_SLOTS, ACTION_ULT_SLOT, actionSlotRules, autopilot, collisionOf, hordeAutopilot, IDLE_LT_MODEL, isHordePlan, slideOut, type ActionInput, type ActionPlan, type ActionSim, type ActionSummary } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import { get } from '../../ui/store';
import { getIdleSettings } from '../../ui/idle/idleSettings';
import { isTouchMode } from '../../input/touchMode';
import { idleMusic } from '../audio/idleMusic';
import type { Game } from '../engine';
import type { WorldView } from '../entities/entities';
import { cameraPosition, type DirectorPose } from '../idle/director';
import { StagePresenter, type StageMatch } from '../idle/stagePresenter';
import type { StageDriver } from '../idle/stageDriver';
import { bindStageZoom } from '../idle/stageZoom';
import type { Cue, StageEnt } from '../idle/replay';
import { realmOfStage } from '../idle/stage';
import { tmSeeThroughRadius, tmSeeThroughSet, tmSeeThroughStep, tmSeeWindMul, tmSeeWindStep } from '../../render/style/thuymac/seeThrough';
import { ActionKeys, intentToWorld, mergeIntent } from './actionInput';
import { actionStore, EMPTY_SNAP, type ActionHudSnap, type ActionSlotInfo } from './actionStore';
import { FOLLOW, FollowCam, HORDE_FOLLOW } from './followCam';
import { TallTracker, type TallEnt } from '../camera/bossFrame';
import type { HordeLayer } from './hordeLayer';
import type { HordeFeelFx } from './hordeFeelFx';
import type { HordeView } from './hordeView';
import { fillHorde, LiveSource, type CueAt, type TeleCue } from './liveSource';
import { BOSS_SWING_SEC, bossWindCues, FOE_MOVE_MIN, foeMoveDelay, type BossWind } from './bossWind';
import { runReport, RunTrack, type RunReport } from './runReport';

/** Level của sân khấu (nền + collider). */
export const ACTION_LEVEL = 'dien_vo_v2';
/** Nghỉ giữa hai trận (giây thật), như vòng phát lại. */
const GAP_SEC = 1.6;
/** Độ cao tâm vòng nhìn xuyên Ải Chủ trên mặt đất (m): ngực người chơi (#C38). */
const SEE_CHEST_Y = 1.0;

export interface ActionMatchInfo {
  /** Hướng tu của mình (VFX/clip/cut-in). */
  path: string;
}

/** Ngữ cảnh khi xin trận kế: kế hoạch vừa đánh + tổng kết (PR8 gửi `action.finish` từ đây). */
export interface ActionPrev {
  plan: ActionPlan;
  summary: ActionSummary;
}

function matchOf(plan: ActionPlan, info: ActionMatchInfo): StageMatch {
  const ultIds = new Set<string>();
  if (plan.build.ult) ultIds.add(plan.build.ult.skill);
  for (const s of plan.build.skills) if (s.ult) ultIds.add(s.id);
  // model nhân vật theo build của kế hoạch (server dựng từ trạng thái idle; chỉ là hình, lối chơi như nhau)
  return { kind: plan.mode === 'boss' ? 'boss' : 'arena', path: info.path, model: plan.build.model ?? 'kiem_tu', ultIds };
}

/** Ô chiêu của kế hoạch (0..3 = luật Pháp Lệnh dồn theo khe như `ActionSim`, 4 = tuyệt chiêu) cho HUD. */
export function slotsOf(plan: ActionPlan): ActionSlotInfo[] {
  const out: ActionSlotInfo[] = Array.from({ length: ACTION_SLOTS }, (_, i) => ({ id: '', ult: i === ACTION_ULT_SLOT }));
  actionSlotRules(plan.build.tactics, ACTION_ULT_SLOT).forEach((r, i) => (out[i]!.id = r.skill));
  if (plan.build.ult) out[ACTION_ULT_SLOT]!.id = plan.build.ult.skill;
  return out;
}

/** Ít quái sống cùng lúc hơn ở chất lượng thấp / máy cảm ứng (ngân sách draw call di động). */
export function lowProfile(): boolean {
  try {
    return get().quality === 'low' || isTouchMode();
  } catch {
    return false;
  }
}

export class ActionStage implements StageDriver {
  readonly mode = 'action' as const;
  readonly pres: StagePresenter;
  readonly cam: FollowCam;
  src: LiveSource;
  pose: DirectorPose;
  /** Xin trận kế (null = dừng sau trận này). PR8 thay bằng vòng `action.start/finish` với server. */
  next: ((prev: ActionPrev) => Promise<ActionPlan | null>) | null = null;
  /** Báo hết trận (một lần mỗi trận). */
  onEnd: ((prev: ActionPrev) => void) | null = null;
  /** Tự lái (dev/công cụ đo): AI chạy né vạch + áp sát; chiêu theo Tự động. */
  autopilotOn = false;
  /** Phòng tập Diễn Võ (chỉ dev): camera tự do thay `FollowCam` (null = game thường). */
  camOverride: ((p: DirectorPose) => DirectorPose) | null = null;
  /** Phòng tập Diễn Võ (chỉ dev): gọi trước MỖI bước mô phỏng (bất tử, hồi chiêu tức thì, hạ hết quái…); null = game thường. */
  devPre: ((sim: ActionSim) => void) | null = null;
  /** Phòng tập Diễn Võ (chỉ dev, phòng di chuyển DV2-2c): đọc cue của các bước mô phỏng vừa chạy trong khung (chỉ đọc); null = game thường. */
  devCues: ((cues: readonly Cue[], src: LiveSource) => void) | null = null;
  /** Lớp vẽ bầy quái lính của Biển Quái (null ở trận chơi tay thường). */
  horde: HordeView | null = null;
  /** Đấu trường + lớp đọc trận của Biển Quái (H3: bãi trống, vòng người chơi, vạch báo nổi trên bầy); null ở trận chơi tay thường. */
  hordeLayer: HordeLayer | null = null;
  private layerSteps = 0;
  /** Kế hoạch hiện tại có bầy quái lính (lớp vẽ nạp lười nên `horde` có thể chưa kịp có). */
  private hordeWanted = false;
  private hordeGen = 0;
  /** Lớp "nhịp sướng tay" của Biển Quái (H6: tiếng gộp, khựng hình loạt hạ, Trảm ×N, thủy triều cho HUD); null ở trận chơi tay thường. */
  feel: HordeFeelFx | null = null;
  private feelGen = 0;
  /** Biển Quái: mốc `performance.now()` được báo ảnh chụp HUD kế tiếp (số hạ đổi gần như mỗi khung, HUD chỉ cần ~8 lần/giây). */
  private hudAt = 0;
  private hudWave = -1;
  private readonly keys: ActionKeys;
  private readonly offZoom: () => void;
  private gap = 0;
  /** Độ mạnh vòng nhìn xuyên Ải Chủ 0..1 (#C38). */
  private see = 0;
  /** Pha co vòng nhìn xuyên 0..1 khi Ải Chủ gồng đòn (#C41) + mốc hết gồng (giây mô phỏng). */
  private wind = 0;
  private readonly bossWind: BossWind = { swing: -1, tele: -1 };
  /** Mốc cao nhất của đồng hồ trận (`LiveSource.clock`) đã trình bày: hiệu dương của nó là giây trận của khung (#C47). */
  private clockAt = 0;
  private slots: ActionSlotInfo[];
  private endedSent = false;
  private pending = false;
  /** Chốt sớm (vào Ải Chủ / chuyển sang phát lại): coi như hết trận để vòng `next` chạy; trận vẫn diễn tiếp tới khi đổi. */
  private aborted = false;
  /** Mốc `performance.now()` lúc bắt đầu trận hiện tại (vòng server tính thời lượng thật). */
  startedAt = performance.now();
  /** Đỉnh quái lính + máu thấp nhất của trận hiện tại (Biển Quái; `__action.report()`). */
  private track = new RunTrack();
  /** Khung boss: Ải Chủ / tinh anh cao đang giao chiến (camera/bossFrame.ts); hai hàm lọc dựng một lần (không cấp phát mỗi khung). */
  private readonly tall = new TallTracker();
  private readonly tallCand = (e: TallEnt): boolean => (e as StageEnt).boss || !!this.src.sim.ents[e.idx]?.elite;
  private readonly tallVis = (idx: number) => this.eng.ents?.monsters.get(this.pres.monId(idx));
  private readonly collide = (p: { x: number; z: number }, r: number): void => {
    slideOut(collisionOf(ACTION_LEVEL), p, groundAt(p.x, p.z), r);
  };

  constructor(
    private readonly eng: Game,
    plan: ActionPlan,
    private info: ActionMatchInfo,
  ) {
    this.setHorde(plan);
    this.setFeel(plan);
    this.src = this.makeSource(plan);
    this.slots = slotsOf(plan);
    const me = this.src.ent(0);
    this.cam = new FollowCam(me ? { x: me.x, z: me.z } : { x: plan.arena.cx, z: plan.arena.cz }, isHordePlan(plan) ? HORDE_FOLLOW : FOLLOW);
    this.cam.far = FLAGS.zoom;
    this.cam.setZoom(this.cam.zoom, true);
    this.pose = this.cam.pose;
    this.pres = new StagePresenter(eng, this.src, matchOf(plan, info), { cam: this.cam, camYaw: () => this.pose.yaw });
    this.pres.speed = 1;
    // Tự động theo Thiết Lập (công tắc ở HUD đổi cả cài đặt lẫn kho)
    actionStore.setAuto(getIdleSettings().actionAuto);
    this.keys = new ActionKeys((slot) => actionStore.pressSlot(slot));
    this.offZoom = bindStageZoom(eng.canvas, this.cam, () => this.camOverride !== null);
    // bầy quái đông: chỉ tinh anh/Ải Chủ mang bảng tên (quái thường đều đang đuổi nên luật "đang giao chiến" gắn tên khắp nơi)
    if (eng.ents) eng.ents.labelsEliteOnly = true;
    idleMusic.enter(realmOfStage(plan.stage), plan.mode === 'boss');
    this.publish();
    if (import.meta.env.DEV) {
      (window as unknown as { __action?: unknown }).__action = {
        stage: this,
        autopilot: (on = true) => (this.autopilotOn = on),
        horde: () => this.horde?.stats() ?? null,
        hordeLayer: () => this.hordeLayer?.stats() ?? null,
        feel: () => this.feel?.stats() ?? null,
        // tóm tắt trận cho người thử / công cụ đo (G2): có token server không, giây, hạ/tổng, đỉnh quái lính, máu thấp nhất, thưởng
        report: () => this.report(),
        // vòng nhìn xuyên Ải Chủ (#C38/#C41): độ mạnh + hệ số bán kính (co khi Ải Chủ gồng đòn) cho công cụ đo
        see: () => ({ w: this.see, r: tmSeeThroughRadius(), wind: this.wind }),
        state: () => ({ ...this.src.sim.summary, alive: this.src.sim.aliveFoes(), minions: this.src.horde?.minions() ?? 0, steps: this.src.steps, me: this.src.ent(0), cooldowns: this.src.sim.cooldowns(), auto: actionStore.auto() }),
        cast: (slot: number) => actionStore.pressSlot(slot),
        setAuto: (on: boolean) => actionStore.setAuto(on),
      };
    }
  }

  /** Tóm tắt trận hiện tại (chỉ đọc): `__action.report()`, dòng phụ Biển Quái của Diễn Võ, `pnpm shots idlestage --server 1`. */
  report(): RunReport {
    return runReport(this.src.plan, this.src.sim.summary, this.src.horde?.minions() ?? 0, this.track, actionStore.note());
  }

  get view(): WorldView {
    return this.pres.view;
  }
  get fixedCam(): boolean {
    return false;
  }
  get plan(): ActionPlan {
    return this.src.plan;
  }

  private makeSource(plan: ActionPlan): LiveSource {
    // Biển Quái đánh trên bãi trống (`HordeArena` ẩn bục/vật cảnh của sân khấu thường): không dùng vật cản của level, chỉ kẹp trong `arena`
    const src = new LiveSource(plan, () => this.input(), isHordePlan(plan) ? {} : { collide: this.collide });
    this.track = new RunTrack();
    if (src.horde)
      src.onHordeStep = (sim) => {
        this.horde?.onStep(sim);
        this.feel?.onStep(sim);
        const me = src.ent(0);
        if (me) this.track.note(sim.minions(), me.hp, me.mhp);
      };
    return src;
  }

  /** Dựng / bỏ lớp "nhịp sướng tay" theo kế hoạch (chỉ Biển Quái; mã nạp lười như lớp vẽ bầy). */
  private setFeel(plan: ActionPlan): void {
    const gen = ++this.feelGen;
    this.hudAt = 0;
    this.hudWave = -1;
    if (!isHordePlan(plan)) {
      this.feel?.dispose();
      this.feel = null;
      return;
    }
    // trận Biển Quái kế tiếp dùng lại lớp đã nạp (như `HordeView.reset`)
    if (this.feel) return this.feel.reset(plan);
    void import('./hordeFeelFx').then((m) => {
      if (gen === this.feelGen && !this.eng.disposed) this.feel = new m.HordeFeelFx(this.eng, plan, { punch: (amp) => this.cam.punch(amp), path: () => this.pathOfSid(this.eng.sid), g: () => this.pres.gOf(this.pres.meIdx) });
    });
  }

  /** Dựng / dùng lại / bỏ lớp vẽ bầy quái lính theo kế hoạch (Biển Quái hay trận chơi tay thường). Mã lớp vẽ nạp lười: chế độ chơi tay mặc định không tải. */
  private setHorde(plan: ActionPlan): void {
    const spec = isHordePlan(plan) && plan.horde.types.length > 0 ? plan.horde : null;
    const low = lowProfile();
    this.hordeWanted = spec !== null;
    const gen = ++this.hordeGen;
    if (spec && this.hordeLayer?.fits(plan.arena, low)) this.hordeLayer.reset();
    else {
      this.hordeLayer?.dispose();
      this.hordeLayer = null;
      if (spec)
        void import('./hordeLayer').then((m) => {
          if (gen === this.hordeGen && !this.eng.disposed && !this.hordeLayer) this.hordeLayer = new m.HordeLayer(this.eng, plan.arena, low);
        });
    }
    if (spec && this.horde?.fits(spec, low)) {
      this.horde.reset(spec);
      return;
    }
    this.horde?.dispose();
    this.horde = null;
    if (!spec) return;
    void import('./hordeView').then((m) => {
      if (gen === this.hordeGen && !this.eng.disposed) this.horde = new m.HordeView(this.eng, spec, low);
    });
  }

  /** Ý định của bước mô phỏng: tự lái (dev) hoặc bàn phím + cần ảo theo hướng camera; ô chiêu bấm tay lấy một lần. */
  private input(): ActionInput {
    this.devPre?.(this.src.sim);
    const cast = actionStore.takeCast();
    const auto = actionStore.auto();
    if (this.autopilotOn) {
      const a = this.src.horde ? hordeAutopilot(this.src.horde) : autopilot(this.src.sim);
      return { ...a, cast: cast >= 0 ? (cast as ActionInput['cast']) : -1, auto: true };
    }
    const w = intentToWorld(mergeIntent(this.keys.intent(), actionStore.stick()), this.pose.yaw);
    return { mx: w.mx, mz: w.mz, cast: cast >= 0 ? (cast as ActionInput['cast']) : -1, auto };
  }

  /** Đổi sang trận mới (kế hoạch từ server PR8 hoặc cục bộ). */
  start(plan: ActionPlan, info: ActionMatchInfo = this.info): void {
    this.info = info;
    this.setHorde(plan);
    this.setFeel(plan);
    this.src = this.makeSource(plan);
    this.slots = slotsOf(plan);
    this.pres.reset(this.src, matchOf(plan, info));
    this.pres.speed = 1;
    this.cam.setProfile(isHordePlan(plan) ? HORDE_FOLLOW : FOLLOW);
    const me = this.src.ent(0);
    // trận Ải Chủ mở thẳng ở khung kéo về Ải Chủ (#C35), không trượt từ khung thường; khung boss (quái cao) cũng nhảy thẳng tới hệ số lùi của nó
    this.tall.reset();
    if (me) {
      const n = this.tall.scan(this.src.ents, me.x, me.z, this.tallCand, this.tallVis);
      this.cam.snap({ x: me.x, z: me.z, yaw: me.yaw, moving: false, focus: this.cam.profile.focusW > 0 ? this.bossFocus() : null, tall: this.tall.foes, tallN: n });
    }
    idleMusic.enter(realmOfStage(plan.stage), plan.mode === 'boss');
    this.gap = 0;
    this.bossWind.swing = this.bossWind.tele = -1;
    this.clockAt = 0;
    this.wind = 0;
    this.endedSent = false;
    this.aborted = false;
    this.startedAt = performance.now();
    actionStore.takeCast();
    this.publish();
  }

  update(dt: number): void {
    const pr = this.pres;
    const src = this.src;
    // Biển Quái: trận chờ bầy quái nướng VAT + biên dịch trước xong (đường nạp), không thì con quái đầu tiên làm khựng khung
    const hold = this.hordeWanted && (!this.horde?.ready || !this.hordeLayer?.ready);
    const cues = src.advance(hold ? 0 : dt);
    if (this.devCues && cues.length) this.devCues(cues, src);
    // Đồng hồ trận của khung (#C47): khựng đòn của người chơi dừng `ActionSim` → vạch báo của quái (`Vfx.simDt`) và animation quái
    // (`foeClockLag`) đứng theo, nổ / chạm cùng khung sát thương. Trận chờ nạp / đã xong thì giờ thật (vạch còn dở tắt nốt, xác ngã tiếp).
    // `c0` = đồng hồ đầu khung: mục VFX / động tác hẹn trong khung này còn nhận `sdt` của chính khung (vfx.update, ents.update chạy sau), nên hẹn tính từ `c0`
    const c0 = this.clockAt;
    const clk = src.clock;
    const sdt = hold || src.ended ? dt : Math.min(dt, Math.max(0, clk - c0));
    this.clockAt = Math.max(c0, clk);
    this.eng.vfx.simDt = sdt;
    if (this.eng.ents) this.eng.ents.foeClockLag = dt - sdt;
    // Ải Chủ / tinh anh gồng đòn (#C41, #C47): hẹn động tác cho khung chạm trùng khung sát thương của mô phỏng, TRƯỚC presenter (cue `cast`/`swing`
    // của quái gọi `attack()` thường; động tác đã hẹn (`playMove`) thì `attack()` tự bỏ). Vạch báo cũng xử lý trước vì lý do đó.
    const boss = this.bossFocus();
    if (boss && bossWindCues(this.bossWind, cues, boss.idx, src.sim.time) > 0) this.bossModel(boss.idx)?.bossMove?.('strike', Math.max(FOE_MOVE_MIN, this.bossWind.swing - c0));
    for (const c of cues) if (c.k === 'swing' && c.src !== boss?.idx && src.sim.ents[c.src]?.elite) this.bossModel(c.src)?.bossMove?.('strike', foeMoveDelay((c as CueAt).at, BOSS_SWING_SEC, c0));
    for (const t of src.takeTeles()) this.tele(t, c0);
    pr.consume(cues);
    pr.tick(dt);
    if (src.ended || this.aborted) {
      if (!this.endedSent) {
        this.endedSent = true;
        this.onEnd?.({ plan: src.plan, summary: src.sim.summary });
      }
      this.gap += pr.busy ? 0 : dt;
      if (this.gap >= GAP_SEC && !this.pending && this.next) this.requestNext();
    }
    // mình gục vẫn nằm trên sân tới hết banner kết quả
    const me = src.ent(0);
    if (me) me.visible = true;
    pr.buildView(dt);
    // Biển Quái: khựng hình THUẦN HÌNH (polish #C1) — bầy, VFX chiêu vùng, sợi kim tuyến nhận `dt` đã trừ phần khựng; mô phỏng và camera (bám người,
    // rung) chạy giờ thật. Chế độ chơi tay thường không có `feel` nên `vdt` = `dt` (không đổi).
    const vdt = this.feel && src.horde ? this.feel.stopDt(dt) : dt;
    if (this.horde && src.horde) this.horde.update(vdt, src.horde);
    if (this.hordeLayer) {
      // vạch báo chạy theo đồng hồ mô phỏng (đứng khi trận giữ / khựng đòn); trận đã xong thì theo giây thật để vạch còn dở tắt nốt
      const steps = src.steps < this.layerSteps ? 0 : src.steps - this.layerSteps;
      this.layerSteps = src.steps;
      this.hordeLayer.update(dt, src.ended ? dt : steps * ACTION_DT, src.sim, me ?? undefined);
    }
    if (this.feel && src.horde) this.feel.frame(dt, cues, src.horde, vdt);
    const vw = this.eng.stage.clientWidth;
    const vh = this.eng.stage.clientHeight;
    if (vw > 0 && vh > 0) this.cam.aspect = vw / vh;
    const sm = src.sim.ent(0);
    // camera bám tư thế VẼ của mình (nội suy giữa hai bước 30 Hz + hướng mặt xoay có trần, vòng #C51): tâm nhìn không giật theo bước mô phỏng,
    // phần nhìn trước `lead` không lật theo cú quay đầu một khung. Khung đầu (chưa có nhịp) thì theo mô phỏng.
    const r = pr.meRender;
    const live = Number.isFinite(r.yaw);
    if (sm) {
      const cx = live ? r.x : sm.x;
      const cz = live ? r.z : sm.z;
      // khung boss: Ải Chủ / tinh anh cao trong tầm giao chiến làm camera lùi (quái lính thường không tính)
      const n = this.tall.scan(src.ents, cx, cz, this.tallCand, this.tallVis);
      this.pose = this.cam.update(dt, { x: cx, z: cz, yaw: live ? r.yaw : sm.yaw, moving: sm.moving, focus: this.cam.profile.focusW > 0 ? this.bossFocus() : null, tall: this.tall.foes, tallN: n });
    }
    // Ải Chủ che người chơi: vòng nhìn xuyên quanh ngực người chơi (#C38), hiện / tắt mượt theo Ải Chủ còn sống. Không cấp phát.
    this.see = tmSeeThroughStep(this.see, me && boss ? 1 : 0, dt);
    // Ải Chủ đang gồng đòn (vạch báo chưa nổ / đòn thường chưa trúng, theo đồng hồ mô phỏng nên đứng cùng khựng): vòng co còn 0,6× trong 0,15 s
    // để đầu / vuốt đang báo đòn không bị lỗ ăn mất (#C41).
    const st = src.sim.time;
    this.wind = tmSeeWindStep(this.wind, !!boss && (st < this.bossWind.swing || st < this.bossWind.tele), dt);
    if (me) {
      const sx = live ? r.x : me.x;
      const sz = live ? r.z : me.z;
      tmSeeThroughSet(sx, groundAt(sx, sz) + SEE_CHEST_Y, sz, this.see, tmSeeWindMul(this.wind));
    }
    else tmSeeThroughSet(0, 0, 0, 0);
    if (this.camOverride) this.pose = this.camOverride(this.pose);
    pr.updateBars();
    this.publish();
    actionStore.frame(src.sim.cooldowns());
  }

  /** Ải Chủ còn sống của trận (khung camera kéo một phần về phía nó, #C35); không có thì null. Quét `src.ents` (vài chục thực thể), không cấp phát. */
  private bossFocus(): StageEnt | null {
    const ents = this.src.ents;
    for (let i = 1; i < ents.length; i++) {
      const e = ents[i]!;
      if (e.boss && e.alive && e.side === 'B') return e;
    }
    return null;
  }

  /** Lớp hình của thực thể `idx` (Ải Chủ) để hẹn động tác; chưa nạp thì undefined. */
  private bossModel(idx: number) {
    return this.eng.ents.monsters.get(this.pres.monId(idx))?.model;
  }

  /** Chốt trận hiện tại sớm (trận chưa xong): báo `onEnd` rồi xin trận kế như khi hết trận. */
  abort(): void {
    if (!this.src.ended) this.aborted = true;
  }

  /** Trận hiện tại đã xong hoặc đã chốt sớm. */
  get settled(): boolean {
    return this.src.ended || this.aborted;
  }

  private requestNext(): void {
    const fn = this.next;
    if (!fn) return;
    this.pending = true;
    fn({ plan: this.src.plan, summary: this.src.sim.summary })
      .then((p) => {
        if (p) this.start(p);
        else this.next = null;
      })
      .catch(() => {
        this.next = null;
      })
      .finally(() => {
        this.pending = false;
      });
  }

  /** Vạch cảnh báo của quái (màu cảnh báo đỏ/cam HPL2, chỉ dành cho vạch báo): vùng báo tròn có sẵn của engine. */
  private tele(t: TeleCue, c0: number): void {
    const boss = !!this.src.ent(t.src)?.boss;
    // giây trận còn lại tới lúc nổ (= khung sát thương) tính từ đồng hồ đầu khung `c0` (cue phát ở bước `at` trong khung này) (#C47)
    const left = foeMoveDelay(t.at, t.sec, c0);
    if (boss) {
      // Ải Chủ gồng đặc chiêu (#C41): vòng nhìn xuyên co tới lúc nổ; động tác nện (`slam`, khung chạm 1,0 s ở 1×) phát nhanh 1,25× để khung chạm
      // rơi đúng lúc vạch báo nổ (= khung sát thương của mô phỏng) thay vì cú đớp `attack` 0,38 s (sớm ~420 ms). Không có clip thì giữ như cũ.
      this.bossWind.tele = Math.max(this.bossWind.tele, (t.at ?? this.src.sim.time) + t.sec);
      this.bossModel(t.src)?.bossMove?.('slam', left);
    } else if (this.src.sim.ents[t.src]?.elite) {
      // Tinh anh gồng đặc chiêu (#C47): không có clip nện thì cú đớp `strike` (clip `attack`) phát chậm cho khung đớp rơi đúng lúc vạch nổ, không
      // đớp ngay lúc cast (sớm ~420 ms như Ải Chủ trước #C41).
      const m = this.bossModel(t.src);
      if (m?.bossMove && !m.bossMove('slam', left)) m.bossMove('strike', left);
    }
    // Biển Quái: vạch báo vẽ TRÊN bầy bằng `HordeLayer` (vòng sát đất của engine bị 300 quái lính che), engine chỉ còn nhịp nổ.
    // Vòng báo đầy / nổ theo đồng hồ trận (`sim`): khựng đòn của người chơi trong lúc vạch đang đầy không làm vạch nổ trước sát thương (#C47).
    const over = this.hordeLayer;
    this.eng.vfx.hazard(t.x, t.z, t.r, left, 'spirit', (t.src * 131 + this.src.steps) | 0, 0, boss, false, undefined, boss ? 2 : 1, over !== null, true);
    over?.tele(t);
  }

  private publish(): void {
    const sim = this.src.sim;
    const s = sim.summary;
    if (this.src.horde) {
      // Biển Quái: số hạ / số địch sống đổi gần như mỗi khung; báo HUD tối đa 8 lần/giây (đổi pha và hết trận thì báo ngay) để React không vẽ lại mỗi khung
      const now = performance.now();
      if (!s.ended && s.wave === this.hudWave && now < this.hudAt) return;
      this.hudAt = now + 125;
      this.hudWave = s.wave;
    }
    const me = sim.ent(0);
    const mana = sim.mana();
    const snap: ActionHudSnap = {
      live: true,
      hp: me?.hp ?? 0,
      hpMax: me?.hpMax ?? 1,
      mp: mana.mp,
      mpMax: mana.max,
      kills: s.kills,
      total: s.total,
      wave: Math.max(1, s.wave),
      waveCount: s.waveCount,
      aliveFoes: sim.aliveFoes(),
      ended: s.ended,
      winner: s.winner,
      mode: this.src.plan.mode,
      stage: this.src.plan.stage,
      tier: this.src.plan.tier,
      slots: this.slots,
    };
    actionStore.publish(snap);
  }

  syncLocal(): void {
    this.pres.syncLocal();
  }

  camera(): { x: number; y: number; z: number; tx: number; ty: number; tz: number } {
    const p = { ...this.pose, ty: groundAt(this.pose.tx, this.pose.tz) + this.pose.ty };
    const c = cameraPosition(p);
    return { ...c, tx: p.tx, ty: p.ty, tz: p.tz };
  }

  pathOfSid(sid: string): string | undefined {
    return this.pres.pathOfSid(sid);
  }

  dispose(): void {
    this.keys.dispose();
    this.eng.vfx.simDt = -1;
    if (this.eng.ents) this.eng.ents.foeClockLag = undefined;
    this.see = 0;
    tmSeeThroughSet(0, 0, 0, 0);
    this.offZoom();
    if (this.eng.ents) this.eng.ents.labelsEliteOnly = false;
    this.pres.dispose();
    this.hordeGen++;
    this.horde?.dispose();
    this.horde = null;
    this.hordeLayer?.dispose();
    this.hordeLayer = null;
    this.feelGen++;
    this.feel?.dispose();
    this.feel = null;
    idleMusic.leave();
    actionStore.setStick(null);
    actionStore.takeCast();
    actionStore.publish(EMPTY_SNAP);
    if (import.meta.env.DEV) delete (window as unknown as { __action?: unknown }).__action;
  }
}

/** Tùy chọn dựng kế hoạch cục bộ (mock / chơi thử trước PR8). */
export interface LocalPlanOpts {
  path: string;
  level: number;
  stage: string;
  tier: number;
  boss: boolean;
  seed: number;
  /** Build thật của nhân vật (server view); không có thì build tham chiếu `refBuild(path, level)`. */
  build?: import('@dtl/shared').IdleBuild;
  /** Model nhân vật cho build tham chiếu (`lam_thon` = Lâm Thồn; chỉ là hình). */
  model?: string;
  /** Biển Quái (`?play=horde`): kế hoạch bầy quái lính `hordePlan()` thay `actionPlan()`. */
  horde?: boolean;
}

/** Dựng kế hoạch trận chơi tay ở client bằng `actionPlan()` (nạp lười bộ dữ liệu idle). CHỈ chơi thử: không có thưởng tới khi PR8 nối server. */
export async function localPlan(o: LocalPlanOpts): Promise<ActionPlan> {
  const ib = await import('@dtl/content/idle-build');
  const ref = o.build ?? ib.refBuild(o.path, o.level, { q: 2, plus: 0, bpLevel: 1 });
  const build: import('@dtl/shared').IdleBuild = o.model === IDLE_LT_MODEL ? { ...ref, model: IDLE_LT_MODEL } : ref;
  if (o.horde) {
    const hp = ib.hordePlan(build, { mode: o.boss ? 'boss' : 'farm', stage: o.stage, tier: o.tier, seed: o.seed, low: lowProfile() }) ?? ib.hordePlan(build, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: o.seed, low: lowProfile() });
    if (!hp) throw new Error('không dựng được kế hoạch trận Biển Quái');
    return fillHorde(hp, FLAGS.hordeFill);
  }
  const plan = ib.actionPlan(build, { mode: o.boss ? 'boss' : 'farm', stage: o.stage, tier: o.tier, seed: o.seed, low: lowProfile() });
  if (plan) return plan;
  // Ải/Tầng không hợp lệ (vd. chưa có Ải Chủ ở Tầng đó): lùi về Tầng 1 của Ải đầu
  const fb = ib.actionPlan(build, { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: o.seed, low: lowProfile() });
  if (!fb) throw new Error('không dựng được kế hoạch trận chơi tay');
  return fb;
}
