// Vòng chơi tay với server (PR8, docs/handbook/action-mode.md): mở trận `action.start` → đánh (ActionStage, client quyết kết quả) →
// báo `action.finish` (không sớm hơn `minDurMs` kể từ lúc mở: giữ banner kết quả tới đủ giờ, không khai gian thời lượng) → hiện thưởng do
// server tính → trận kế. Ải Chủ (nút UI) chốt sớm trận cày đang đánh rồi mở trận `boss`. Tháp và Luận Đạo vẫn PHÁT LẠI: sân khấu tạm đổi
// sang `IdleStage` rồi quay về chơi tay. Lỗi `run_cap`/`run_live` (hoặc server không mở được trận) → phát lại trận cày idle của server, thử
// chơi tay lại sau. Thưởng offline không đổi (server giữ mục tiêu cày).
import { hordeMinDurMs, hordeSchedule, isHordePlan, type ActionPlan, type HordeSchedule, type IdleErr } from '@dtl/shared';
import type { ActionOpened, ActionStartReq, ApiResult, IdleApi } from '../../ui/idle/api';
import type { Game } from '../engine';
import type { IdleRun } from '../idle/mock';
import type { IdleStage } from '../idle/stage';
import { logger } from '../../base/log';
import { ActionStage, lowProfile } from './actionStage';
import { actionBoss, actionStore, type ActionBossResult } from './actionStore';

const log = logger('action');

import { RETRY_MS, claimDurMs, retryDelayMs, settleWaitMs, transientErr } from './actionClaim';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const never = <T>(): Promise<T> => new Promise<T>(() => {});

interface LiveRun {
  token: string;
  minDurMs: number;
  /** Biển Quái: lịch sinh của kế hoạch, thời lượng tối thiểu tính theo số quái đã hạ (như server, `hordeMinDurMs`). */
  sched: HordeSchedule | null;
  maxMs: number;
  /** Lời hứa báo kết quả (một lần mỗi token). */
  settle: Promise<void> | null;
}

export class ActionLoop {
  stage: ActionStage | null = null;
  replay: IdleStage | null = null;
  private run: LiveRun | null = null;
  private wantBoss: { req: ActionStartReq; done: (r: ActionBossResult) => void } | null = null;
  /** Đang phát lại (Tháp/Luận Đạo/cày idle dự phòng): mốc được thử chơi tay lại (0 = ngay khi phát xong). */
  private retryAt = 0;
  private lock: Promise<unknown> = Promise.resolve();
  private seenBattle = 0;
  private dead = false;

  constructor(
    private readonly eng: Game,
    private readonly api: () => IdleApi,
    private readonly path: () => string,
    /** Trận Biển Quái (`?play=horde`): xin server dựng kế hoạch bầy quái (`horde: true`), thưởng như chơi tay (docs/handbook/horde.md, mục H5). */
    private readonly horde = false,
  ) {}

  /** Mở trận đầu, theo dõi Tháp/Luận Đạo và đăng ký nút Ải Chủ. */
  async begin(): Promise<void> {
    actionBoss.handler = (stage, tier, pills) => this.boss(stage, tier, pills);
    this.seenBattle = this.api().battle()?.id ?? 0;
    const r = await this.serial(() => this.openFarm());
    if (this.eng.disposed) return;
    if (r.ok) this.mount(r);
    else await this.fallback(r.err);
    if (this.api().remote) this.watch();
  }

  dispose(): void {
    this.dead = true;
    actionBoss.handler = null;
  }

  /** Chạy tuần tự các thao tác mở trận (server từ chối hai trận sống cùng lúc). */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.lock.then(fn, fn);
    this.lock = p.catch(() => undefined);
    return p;
  }

  private target(): { stage: string; tier: number } {
    const f = this.api().view()?.farm;
    return f ? { stage: f.stage, tier: f.tier } : { stage: 'ai_nk_1', tier: 1 };
  }

  private async open(req0: ActionStartReq): Promise<ApiResult<ActionOpened>> {
    const api = this.api();
    if (!api.actionStart) return { ok: false, err: 'internal' };
    const req: ActionStartReq = this.horde ? { ...req0, horde: true } : req0;
    let r = await Promise.resolve(api.actionStart(req));
    if (!r.ok && transientErr(r.err)) {
      await sleep(RETRY_MS);
      r = await Promise.resolve(api.actionStart(req));
    }
    return r;
  }

  private async openFarm(): Promise<ApiResult<ActionOpened>> {
    const t = this.target();
    const r = await this.open({ mode: 'farm', ...t, low: lowProfile() });
    // mục tiêu cày không còn hợp lệ (vd. Tầng đã đổi luật): lùi về Ải đầu Tầng 1
    if (!r.ok && (r.err === 'tier' || r.err === 'locked') && !(t.stage === 'ai_nk_1' && t.tier === 1)) return this.open({ mode: 'farm', stage: 'ai_nk_1', tier: 1, low: lowProfile() });
    return r;
  }

  /** Nhận trận server vừa mở: giữ token + mốc giờ, HUD tắt dòng "Chơi thử". */
  private adopt(o: ActionOpened): ActionPlan {
    const sched = isHordePlan(o.plan) && o.plan.horde.total > 0 ? hordeSchedule(o.plan) : null;
    this.run = { token: o.token, minDurMs: o.minDurMs, sched, maxMs: o.plan.maxSec * 1000, settle: null };
    actionStore.setNote({ server: true, settling: false, reward: undefined, err: '', bossQueued: !!this.wantBoss });
    return o.plan;
  }

  /** Dựng (hoặc thay phát lại bằng) sân khấu chơi tay với trận vừa mở. */
  private mount(o: ActionOpened): void {
    if (this.dead || this.eng.disposed) return;
    const plan = this.adopt(o);
    if (this.stage) {
      this.stage.start(plan);
      return;
    }
    if (this.replay) {
      this.replay.dispose();
      this.replay = null;
    }
    const stg = new ActionStage(this.eng, plan, { path: this.path() });
    stg.pres.myLevel = () => this.api().view()?.level;
    // model Lâm Thồn chỉ là hình: theo view hub (đổi ở Tu Luyện giữa trận thì đổi ngay), không theo kế hoạch lúc mở trận
    stg.pres.liveModel = () => {
      const v = this.api().view();
      return v ? (v.model ?? 'kiem_tu') : undefined;
    };
    stg.onEnd = () => void this.settle();
    stg.next = () => this.next();
    this.stage = stg;
    this.eng.idle = stg;
  }

  /** Báo kết quả trận hiện tại (một lần): chờ đủ `minDurMs` kể từ lúc mở, thử lại khi lỗi tạm thời / `run_fast`. */
  private settle(): Promise<void> {
    const run = this.run;
    if (run?.settle) return run.settle;
    const stg = this.stage;
    if (!run || !stg) return Promise.resolve();
    const src = stg.src;
    const t0 = stg.startedAt;
    actionStore.setNote({ settling: true, reward: undefined, err: '' });
    run.settle = (async () => {
      // Biển Quái: mức tối thiểu theo số quái đã hạ (gục sớm thì không phải chờ tới mức của trận thắng); trận chốt sớm vẫn diễn tiếp nên đọc lại sau mỗi lần chờ
      for (;;) {
        const s = src.sim.summary;
        const wait = settleWaitMs(run.sched ? hordeMinDurMs(run.sched, s.kills, s.elites) : run.minDurMs, performance.now() - t0);
        if (wait <= 0 || this.dead) break;
        await sleep(wait);
      }
      const api = this.api();
      for (let tries = 0; ; tries++) {
        // tổng kết đọc LÚC GỬI: trận chốt sớm vẫn diễn tiếp trong lúc chờ, quái hạ thêm vẫn tính
        const s = src.sim.summary;
        const r = api.actionFinish
          ? await Promise.resolve(api.actionFinish({ token: run.token, won: s.won, kills: s.kills, elites: s.elites, bossKilled: s.bossKilled, durMs: claimDurMs(s.durMs, performance.now() - t0, run.maxMs) }))
          : ({ ok: false, err: 'internal' } as const);
        if (r.ok) {
          actionStore.setNote({ settling: false, reward: r.reward });
          break;
        }
        if ((r.err === 'run_fast' || transientErr(r.err)) && tries < 2) {
          await sleep(RETRY_MS);
          continue;
        }
        log.warn('action.finish lỗi:', r.err);
        actionStore.setNote({ settling: false, reward: null, err: r.err });
        break;
      }
      if (this.run === run) this.run = null;
    })();
    return run.settle;
  }

  /** `ActionStage.next`: chốt trận vừa xong rồi mở trận kế (Ải Chủ đang chờ trước, không thì cày). */
  private async next(): Promise<ActionPlan | null> {
    const r = await this.serial(async (): Promise<ApiResult<ActionOpened>> => {
      await this.settle();
      const b = this.wantBoss;
      if (b) {
        this.wantBoss = null;
        const rb = await this.open(b.req);
        b.done(rb.ok ? { ok: true } : { ok: false, err: rb.err });
        if (rb.ok) return rb;
        actionStore.setNote({ bossQueued: false });
      }
      return this.openFarm();
    });
    if (r.ok) {
      const plan = this.adopt(r);
      // Ải Chủ bấm đúng lúc đang mở trận cày: chốt sớm trận cày vừa mở để vào Ải Chủ ngay
      if (r.plan.mode === 'farm') setTimeout(() => this.wantBoss && this.stage?.abort(), 0);
      return plan;
    }
    void this.fallback(r.err);
    return never<ActionPlan>();
  }

  /** Nút Ải Chủ (UI): chốt sớm trận cày đang đánh rồi vào Ải Chủ; phát lại dự phòng thì dùng Ải Chủ phát lại như cũ. */
  boss(stage: string, tier: number, pills?: string[]): Promise<ActionBossResult> {
    if (!this.stage) return this.replayBoss(stage, tier, pills);
    if (this.wantBoss) return Promise.resolve({ ok: false, err: 'busy' });
    return new Promise<ActionBossResult>((done) => {
      this.wantBoss = { req: { mode: 'boss', stage, tier, ...(pills?.length ? { pills } : {}), low: lowProfile() }, done };
      actionStore.setNote({ bossQueued: true });
      this.stage!.abort();
    });
  }

  private async replayBoss(stage: string, tier: number, pills?: string[]): Promise<ActionBossResult> {
    const r = await Promise.resolve(this.api().boss(stage, tier, pills));
    if (!r.ok) return r;
    const feed = await import('../idle/feed');
    this.seenBattle = r.battle.id;
    if (this.replay && this.eng.idle === this.replay) this.replay.start(feed.runFromBattle(r.battle));
    return { ok: true };
  }

  /** Không mở được trận chơi tay: phát lại trận cày idle của server, thử lại sau. */
  private async fallback(err: IdleErr): Promise<void> {
    log.warn('không mở được trận chơi tay, phát lại cày idle:', err);
    actionStore.setNote({ err });
    this.retryAt = performance.now() + retryDelayMs(err);
    if (this.replay) return;
    const feed = await import('../idle/feed');
    const b = this.api().battle() ?? (this.api().remote ? await feed.waitFirstBattle(this.api, 8000) : null);
    // chưa có trận server nào để phát: trận minh họa cục bộ (không thưởng) tới khi server đẩy trận cày
    const first = b ? feed.runFromBattle(b) : await (await import('../idle/mock')).mockRun({ seed: 1 });
    await this.toReplay(first);
  }

  /** Đổi sân khấu sang phát lại (`IdleStage`) với trận `first`; `pvp` = các lượt Luận Đạo. */
  private async toReplay(first: IdleRun, pvp?: IdleRun[]): Promise<void> {
    const { IdleStage } = await import('../idle/stage');
    // đợi lượt mở trận đang dở (nếu có) xong để không bỏ rơi token vừa cấp
    await this.serial(async () => undefined);
    if (this.dead || this.eng.disposed) return;
    if (this.stage) {
      // trận chơi tay đang dở: chốt (báo kết quả khi đủ giờ, ở nền) rồi tháo sân khấu
      if (!this.stage.settled) {
        this.stage.abort();
        void this.settle();
      }
      this.stage.dispose();
      this.stage = null;
    }
    if (!this.replay) {
      const st = new IdleStage(this.eng, first);
      st.myPath = () => this.api().view()?.path;
      st.myModel = () => this.api().view()?.model;
      st.myLevel = () => this.api().view()?.level;
      st.next = (prev) => this.replayNext(prev);
      this.replay = st;
      this.eng.idle = st;
    } else this.replay.start(first);
    if (pvp?.length) this.replay.startPvp(pvp);
  }

  /** `IdleStage.next` khi đang phát lại: tới giờ thì quay về chơi tay, chưa thì trận cày kế do server đẩy. */
  private async replayNext(prev: IdleRun): Promise<IdleRun> {
    if (performance.now() >= this.retryAt) {
      const r = await this.serial(async () => {
        await this.settle();
        return this.openFarm();
      });
      if (r.ok) {
        this.mount(r);
        return never<IdleRun>();
      }
      this.retryAt = performance.now() + retryDelayMs(r.err);
      actionStore.setNote({ err: r.err });
    }
    const feed = await import('../idle/feed');
    return feed.nextFromServer(this.api)(prev);
  }

  /** Server thật: trận Tháp mới và Luận Đạo mới lên sân khấu dưới dạng phát lại (rồi quay về chơi tay). */
  private watch(): void {
    void import('../idle/feed').then((feed) => {
      const alive = (): boolean => !this.dead && !this.eng.disposed;
      const tick = (): void => {
        if (!alive()) return;
        const b = this.api().battle();
        if (b && b.id !== this.seenBattle) {
          this.seenBattle = b.id;
          // Tháp: phát lại ngay; trận cày/Ải Chủ phát lại do vòng phát lại tự lấy (chế độ chơi tay bỏ qua trận cày của vòng bơm)
          if (b.kind === 'tower' && this.stage) {
            this.retryAt = 0;
            void this.toReplay(feed.runFromBattle(b));
          } else if (b.kind === 'tower' && this.replay && this.eng.idle === this.replay) this.replay.start(feed.runFromBattle(b));
        }
        setTimeout(tick, 250);
      };
      setTimeout(tick, 250);
      feed.watchPvpBattles(
        () => this.api().arena,
        (m) => {
          const runs = feed.runsFromPvp(m);
          if (!runs.length) return;
          if (this.stage) this.retryAt = 0;
          void this.toReplay(runs[0]!, runs);
        },
        alive,
      );
    });
  }
}
