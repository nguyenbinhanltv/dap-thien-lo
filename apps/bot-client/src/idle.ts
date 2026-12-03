// Bot tải cho game idle (P8): `pnpm bots --idle --count 100 --duration 300`.
// Mỗi bot đăng nhập thử vào room `idle` (hướng tu chia vòng theo chỉ số bot), rồi lặp: cày → rèn → Thiên Tháp → Ải Chủ → Luận Đạo → Thu Hoạch.
// Cứ 4 bot có 1 bot chơi tay (action mode): mở trận, chạy `ActionSim` + `autopilot` headless, chờ đủ thời lượng rồi báo kết quả; các bot còn lại
// không gửi `action.start` nên vẫn được vòng bơm cày idle phục vụ như cũ. Một nửa bot chơi tay mở trận Biển Quái (`horde: true`, `HordeSim` + `hordeAutopilot`).
// Đo độ trễ phản hồi (gửi → `idle.s.res` / `idle.s.pvp.res` cùng reqId) theo từng loại tin. Cần server có IDLE_DEV_GM=1 + AUTH_DEV_BYPASS=1
// nếu muốn `--gm-idle` (đặt cấp để qua cổng Tháp/Luận Đạo). Không GM thì tin bị từ chối `locked`/`gate` vẫn tính vào độ trễ.
import { Client, type Room } from 'colyseus.js';
import {
  ACTION_DT,
  ActionSim,
  HordeSim,
  IDLE_C,
  IDLE_PATHS,
  IDLE_S,
  PVP_C,
  PVP_S,
  ROOM_IDLE,
  autopilot,
  hordeAutopilot,
  hordeMinDurMs,
  hordeSchedule,
  isHordePlan,
  type IdleActionMsg, type IdleBattleMsg, type IdleRes, type IdleViewState } from '@dtl/shared';

export interface IdleBotOpts {
  url: string;
  gm: boolean;
  verbose: boolean;
}

/** Ghi độ trễ (ms) theo loại tin. */
export class LatencyBook {
  private readonly by = new Map<string, number[]>();
  add(type: string, ms: number): void {
    const a = this.by.get(type) ?? [];
    a.push(ms);
    this.by.set(type, a);
  }
  report(): string[] {
    const out: string[] = [];
    for (const [t, a] of [...this.by].sort()) {
      const s = [...a].sort((x, y) => x - y);
      const q = (p: number): number => s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0;
      out.push(
        `${t.padEnd(18)} n=${String(s.length).padStart(5)}  p50 ${q(0.5).toFixed(0).padStart(4)} ms  p95 ${q(0.95).toFixed(0).padStart(4)} ms  max ${(s[s.length - 1] ?? 0).toFixed(0).padStart(4)} ms`,
      );
    }
    return out;
  }
}

export class IdleBot {
  room!: Room;
  private reqId = 1;
  private readonly pending = new Map<number, { type: string; at: number }>();
  view: IdleViewState | null = null;
  battles = 0;
  errors = 0;
  bytes = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private gmDone = false;
  /** Bot chơi tay: đang có trận sống (chờ báo kết quả) hay chưa. */
  private readonly action: boolean;
  /** Bot chơi tay mở trận Biển Quái (`horde: true`, H5): một nửa số bot chơi tay. */
  private readonly horde: boolean;
  private actionLive = false;
  /** Mốc (performance.now) sớm nhất được mở trận chơi tay kế. */
  private actionNextAt = 0;
  actionRuns = 0;

  constructor(
    readonly name: string,
    private readonly index: number,
    private readonly opts: IdleBotOpts,
    private readonly lat: LatencyBook,
  ) {
    this.action = index % 4 === 0;
    this.horde = index % 8 === 4;
  }

  async connect(): Promise<void> {
    const client = new Client(this.opts.url);
    const path = IDLE_PATHS[this.index % IDLE_PATHS.length];
    this.room = await client.joinOrCreate(ROOM_IDLE, { dev: this.name, path });
    const ws = (this.room.connection as unknown as { transport?: { ws?: { addEventListener?: (t: string, f: (e: { data: unknown }) => void) => void } } }).transport?.ws;
    ws?.addEventListener?.('message', (e) => {
      const d = e.data as { byteLength?: number; length?: number } | string;
      this.bytes += typeof d === 'string' ? d.length : (d.byteLength ?? d.length ?? 0);
    });
    this.room.onMessage(IDLE_S.STATE, (v: IdleViewState) => {
      this.view = v;
    });
    this.room.onMessage(IDLE_S.BATTLE, (_b: IdleBattleMsg) => {
      this.battles++;
    });
    const onRes = (r: IdleRes): void => {
      const p = this.pending.get(r.reqId);
      if (!p) return;
      this.pending.delete(r.reqId);
      this.lat.add(p.type, performance.now() - p.at);
      if (!r.ok) this.errors++;
      if (!r.ok && p.type === IDLE_C.ACTION_START) this.actionLive = false;
      if (this.opts.verbose && !r.ok) console.log(`[${this.name}] ${p.type} → ${String(r.err)}`);
    };
    this.room.onMessage(IDLE_S.RES, onRes);
    this.room.onMessage(IDLE_S.ACTION, (m: IdleActionMsg) => this.onAction(m));
    this.room.onMessage(PVP_S.RES, onRes);
    this.room.onMessage('*', () => undefined);
    // Bot lệch pha để các tin không dồn cùng một giây.
    this.timer = setInterval(() => this.tick(), 1500 + (this.index % 7) * 100);
  }

  /** Trận chơi tay: chạy mô phỏng headless tới hết, chờ đủ thời lượng thật rồi báo; xong thì nghỉ 1,6 s mở trận kế (ở `tick`). */
  private onAction(m: IdleActionMsg): void {
    if (m.phase === 'finish') {
      this.actionRuns++;
      return;
    }
    let s: ActionSim['summary'];
    let minDurMs = m.minDurMs;
    if (isHordePlan(m.plan)) {
      // Biển Quái (H5): thời lượng tối thiểu theo số đã giết (lịch sinh), giống `ActionLoop.settle`
      const sim = new HordeSim(m.plan);
      while (!sim.ended) sim.step(ACTION_DT, hordeAutopilot(sim));
      s = sim.summary;
      minDurMs = hordeMinDurMs(hordeSchedule(m.plan), s.kills, s.elites);
    } else {
      const sim = new ActionSim(m.plan);
      while (!sim.ended) sim.step(ACTION_DT, autopilot(sim));
      s = sim.summary;
    }
    const durMs = Math.max(s.durMs, minDurMs);
    const wait = durMs + 300;
    setTimeout(() => {
      if (!this.timer) return;
      this.send(IDLE_C.ACTION_FINISH, { token: m.token, won: s.won, kills: s.kills, elites: s.elites, bossKilled: s.bossKilled, durMs });
      // Nghỉ 1,6 s rồi mới mở trận kế (một cờ duy nhất, không hẹn giờ chồng lên trận mới).
      this.actionNextAt = performance.now() + 1600;
      this.actionLive = false;
    }, wait);
  }

  private send(type: string, extra: Record<string, unknown> = {}): void {
    const reqId = this.reqId++;
    this.pending.set(reqId, { type, at: performance.now() });
    this.room.send(type, { reqId, ...extra });
    // Tin không có phản hồi (mất) không được giữ mãi.
    if (this.pending.size > 64) this.pending.clear();
  }

  private tick(): void {
    const v = this.view;
    if (!v) return;
    if (this.opts.gm && !this.gmDone) {
      this.gmDone = true;
      this.send(IDLE_C.GM, { cmd: 'level', n: 30 });
      this.send(IDLE_C.GM, { cmd: 'gold', n: 5000 });
      return;
    }
    const stage = Object.keys(v.best)[0] ?? 'ai_nk_1';
    const k = this.step++ % 12;
    if (this.action && !this.actionLive && k % 2 === 0 && performance.now() >= this.actionNextAt) {
      this.actionLive = true;
      return this.send(IDLE_C.ACTION_START, { mode: 'farm', stage: 'ai_nk_1', tier: 1, ...(this.horde ? { horde: true } : {}) });
    }
    if (!v.farm) return this.send(IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 1 });
    switch (k) {
      case 1:
      case 7:
        return this.send(IDLE_C.FORGE, { slot: 'weapon', count: 1 });
      case 3:
        return this.send(IDLE_C.TOWER, { start: this.step % 24 < 12 });
      case 5:
        return this.send(IDLE_C.TOWER_BOARD);
      case 6:
        return this.send(IDLE_C.BOSS, { stage, tier: 1 });
      case 8:
        return this.send(PVP_C.LIST, { refresh: false });
      case 9:
        return this.send(PVP_C.STATE);
      case 10:
        return this.send(PVP_C.BOARD);
      case 11:
        return this.send(IDLE_C.HARVEST);
      default:
        return this.send(IDLE_C.STATE);
    }
  }

  async leave(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    try {
      await this.room.leave(true);
    } catch {
      /* đã rời */
    }
  }
}

interface HealthIdle {
  idle?: { sessions: number; farming: number; battles: number; avgBattleMs: number; pump: { p95: number; max: number } };
  proc?: { rssMB: number; cpuPct: number };
}

/** Chạy `count` bot idle `duration` giây; in số liệu /health mỗi 10 s và bảng độ trễ ở cuối. */
export async function runIdleBots(count: number, duration: number, prefix: string, opts: IdleBotOpts): Promise<void> {
  console.log(`[idle] ${count} bot tới ${opts.url}, ${duration} s${opts.gm ? ', GM' : ''}`);
  const lat = new LatencyBook();
  const bots: IdleBot[] = [];
  let failed = 0;
  for (let i = 0; i < count; i++) {
    const b = new IdleBot(`${prefix}${i + 1}`, i, opts, lat);
    try {
      await b.connect();
      bots.push(b);
    } catch (e) {
      failed++;
      console.error(`bot ${b.name} không vào được:`, (e as Error).message);
    }
    if (i % 10 === 9) await new Promise((r) => setTimeout(r, 300));
  }
  console.log(`[idle] ${bots.length} bot đã vào, ${failed} thất bại.`);
  const http = opts.url.replace(/^ws/, 'http') + '/health';
  let last = 0;
  const report = setInterval(() => {
    void (async () => {
      const total = bots.reduce((n, b) => n + b.bytes, 0);
      const kbps = (total - last) / 1024 / 10 / Math.max(1, bots.length);
      last = total;
      try {
        const h = (await (await fetch(http)).json()) as HealthIdle;
        console.log(
          `sessions=${h.idle?.sessions} farming=${h.idle?.farming} trận=${h.idle?.battles} avgTrận=${h.idle?.avgBattleMs.toFixed(1)}ms bơm p95=${h.idle?.pump.p95}ms max=${h.idle?.pump.max}ms | RSS ${h.proc?.rssMB}MB CPU ${h.proc?.cpuPct}% | ${kbps.toFixed(1)} KB/s/bot`,
        );
      } catch {
        console.log('không đọc được /health');
      }
    })();
  }, 10_000);
  await new Promise<void>((r) => {
    setTimeout(r, duration * 1000);
    process.stdin.on('data', (d) => {
      if (String(d).includes('quit')) r();
    });
  });
  clearInterval(report);
  try {
    console.log('Kết quả cuối:', JSON.stringify(await (await fetch(http)).json()));
  } catch {
    /* server đã tắt */
  }
  console.log(`bot: ${bots.reduce((n, b) => n + b.battles, 0)} trận nhận, ${bots.reduce((n, b) => n + b.actionRuns, 0)} trận chơi tay, ${bots.reduce((n, b) => n + b.errors, 0)} phản hồi lỗi (từ chối hợp lệ cũng tính)`);
  console.log('Độ trễ phản hồi:\n' + lat.report().join('\n'));
  await Promise.all(bots.map((b) => b.leave()));
  process.exit(0);
}
