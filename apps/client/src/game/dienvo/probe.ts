// Bộ đo của Diễn Võ Trường (DV2-1b): đăng ký kênh đo theo tên, lấy mẫu mỗi khung vào bộ đệm vòng Float32Array (không cấp phát
// trong khung), tóm tắt tb/p95/max, so A/B giữa hai lần chạy, xuất CSV + bảng markdown. Logic thuần (test ở probe.test.ts); đồ thị/nút
// ở ui/dienvo/inspect/ProbePanel.tsx. Agent: `__dienvo.probe` (`run(ms)`, `start()`, `stop()`, `summary()`, `csv()`, `markdown()`).

/** Bộ đệm vòng cố định: đầy thì ghi đè mẫu cũ nhất (giữ `cap` mẫu mới nhất). */
export class Ring {
  readonly buf: Float32Array;
  private head = 0;
  private n = 0;
  constructor(readonly cap: number) {
    this.buf = new Float32Array(Math.max(1, cap | 0));
  }
  get size(): number {
    return this.n;
  }
  push(v: number): void {
    this.buf[this.head] = v;
    this.head = (this.head + 1) % this.buf.length;
    if (this.n < this.buf.length) this.n++;
  }
  clear(): void {
    this.head = 0;
    this.n = 0;
  }
  /** Mẫu thứ i theo thứ tự thời gian (0 = cũ nhất còn giữ). */
  at(i: number): number {
    const start = this.n < this.buf.length ? 0 : this.head;
    return this.buf[(start + i) % this.buf.length]!;
  }
  /** Chép ra mảng mới theo thứ tự thời gian (chỉ gọi lúc dừng/tóm tắt, không gọi mỗi khung). */
  toArray(): Float32Array {
    const out = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) out[i] = this.at(i);
    return out;
  }
}

export interface Stats {
  n: number;
  mean: number;
  p95: number;
  max: number;
  min: number;
}

/**
 * p95 theo hạng gần nhất (nearest-rank): phần tử thứ ⌈0,95·n⌉ của dãy đã sắp. Dãy rỗng → mọi số 0. Mẫu không phải số (NaN của kênh thưa, DV2-2c:
 * khung không áp dụng) bị bỏ, không tính vào `n`.
 */
export function stats(xs: ArrayLike<number>): Stats {
  let s = Float64Array.from(xs as ArrayLike<number>);
  if (s.some((v) => !Number.isFinite(v))) s = s.filter((v) => Number.isFinite(v));
  const n = s.length;
  if (!n) return { n: 0, mean: 0, p95: 0, max: 0, min: 0 };
  s.sort();
  let sum = 0;
  for (let i = 0; i < n; i++) sum += s[i]!;
  return { n, mean: sum / n, p95: s[Math.max(0, Math.ceil(0.95 * n) - 1)]!, max: s[n - 1]!, min: s[0]! };
}

export interface ProbeChannel {
  name: string;
  unit: string;
  /** Đọc một mẫu; `dt` = ms từ khung trước (khung đầu của lần chạy không lấy mẫu). */
  read: (dt: number) => number;
  ring: Ring;
  /** Kênh thưa (DV2-2c): mẫu NaN = khung không áp dụng, giữ NaN (không vẽ, không tính tb/p95/max); kênh thường đổi số hỏng thành 0. */
  sparse?: boolean;
}

/** Một lần chạy đã dừng: mẫu của từng kênh (đã chép, theo thứ tự thời gian). */
export interface ProbeRun {
  id: number;
  /** Thời lượng thật (ms). */
  ms: number;
  data: Record<string, Float32Array>;
}

export interface ChannelSummary {
  name: string;
  unit: string;
  a: Stats | null;
  b: Stats | null;
}

/** Bộ hẹn khung tiêm vào (test dùng tay; trình duyệt dùng rAF). */
export interface FrameClock {
  request(cb: (now: number) => void): number;
  cancel(id: number): void;
  now(): number;
}

const rafClock = (): FrameClock => ({
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
  now: () => performance.now(),
});

/** Sức chứa mặc định mỗi kênh: 60 s ở 60 fps. */
export const PROBE_CAP = 3600;

/**
 * Bộ đo. `channel()` đăng ký kênh; `start()` lấy mẫu mỗi khung tới `stop()` (hoặc hết `ms`); mỗi lần dừng thành một lần chạy:
 * B = lần mới nhất, A = lần trước (hoặc lần đã ghim bằng `pinA`). So A/B = hai lần chạy liên tiếp, ví dụ trước/sau khi chỉnh núm.
 */
export class Probe {
  private readonly chans: ProbeChannel[] = [];
  private raf = 0;
  private t0 = 0;
  private prev = -1;
  private until = 0;
  private seq = 0;
  private readonly subs = new Set<() => void>();
  private waiters: ((r: ProbeRun) => void)[] = [];
  running = false;
  a: ProbeRun | null = null;
  b: ProbeRun | null = null;
  /** Ghim A: lần chạy mới chỉ thay B (giữ mốc so sánh). */
  pinned = false;

  constructor(
    private readonly clock: FrameClock = rafClock(),
    readonly cap = PROBE_CAP,
  ) {}

  /** Đăng ký kênh (trùng tên thì thay hàm đọc). Trả hàm gỡ. */
  channel(name: string, read: (dt: number) => number, unit = '', opts: { sparse?: boolean } = {}): () => void {
    const old = this.chans.findIndex((c) => c.name === name);
    const c: ProbeChannel = { name, unit, read, ring: new Ring(this.cap), ...(opts.sparse ? { sparse: true } : {}) };
    if (old >= 0) this.chans[old] = c;
    else this.chans.push(c);
    this.emit();
    return () => {
      const i = this.chans.indexOf(c);
      if (i >= 0) this.chans.splice(i, 1);
      this.emit();
    };
  }
  channels(): readonly ProbeChannel[] {
    return this.chans;
  }
  on(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Số khung đã lấy ở lần chạy hiện tại. */
  get frames(): number {
    return this.chans[0]?.ring.size ?? 0;
  }

  /** Lấy một mẫu của mọi kênh (vòng khung gọi; test gọi trực tiếp). Không cấp phát. */
  sample(dt = 0): void {
    for (let i = 0; i < this.chans.length; i++) {
      const c = this.chans[i]!;
      const v = c.read(dt);
      c.ring.push(Number.isFinite(v) ? v : c.sparse ? NaN : 0);
    }
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    // khung đầu chỉ lấy mốc thời gian: mẫu nào cũng có một khoảng khung trọn vẹn
    if (this.prev >= 0) this.sample(now - this.prev);
    this.prev = now;
    if (this.until && now - this.t0 >= this.until) {
      this.stop();
      return;
    }
    this.raf = this.clock.request(this.tick);
  };

  /** Bắt đầu lần chạy mới (xóa mẫu đang dở). `ms` > 0: tự dừng sau chừng đó. */
  start(ms = 0): void {
    if (this.running) this.clock.cancel(this.raf);
    for (const c of this.chans) c.ring.clear();
    this.running = true;
    this.prev = -1;
    this.t0 = this.clock.now();
    this.until = ms > 0 ? ms : 0;
    this.raf = this.clock.request(this.tick);
    this.emit();
  }

  /** Dừng, chép mẫu thành một lần chạy (B mới; B cũ sang A trừ khi đã ghim A). */
  stop(): ProbeRun | null {
    if (!this.running) return null;
    this.clock.cancel(this.raf);
    this.running = false;
    const data: Record<string, Float32Array> = {};
    for (const c of this.chans) data[c.name] = c.ring.toArray();
    const run = this.put(data, Math.round(this.clock.now() - this.t0));
    const ws = this.waiters;
    this.waiters = [];
    for (const w of ws) w(run);
    return run;
  }

  /**
   * Nạp một lần chạy đã đo ở nơi khác (phòng di chuyển DV2-2c: kênh `loco.*` ghi theo khung mô phỏng, không theo rAF) như một lần dừng: B mới,
   * B cũ sang A trừ khi đã ghim A. Kênh không có trong `data` thì lần chạy này không có mẫu.
   */
  put(data: Record<string, Float32Array>, ms: number): ProbeRun {
    const run: ProbeRun = { id: ++this.seq, ms, data };
    if (!this.pinned || !this.a) this.a = this.b;
    this.b = run;
    if (this.pinned && !this.a) this.a = run;
    this.emit();
    return run;
  }

  /** Chạy `ms` rồi trả lần chạy (cho agent/Kiểm toàn bộ). */
  run(ms = 1000): Promise<ProbeRun> {
    return new Promise((res) => {
      this.waiters.push(res);
      this.start(ms);
    });
  }

  pinA(on = !this.pinned): void {
    this.pinned = on;
    if (on && !this.a) this.a = this.b;
    this.emit();
  }

  clear(): void {
    if (this.running) this.stop();
    this.a = null;
    this.b = null;
    this.emit();
  }

  /** Tóm tắt từng kênh của A và B (A = null nếu mới chạy một lần). */
  summary(): ChannelSummary[] {
    return this.chans.map((c) => ({
      name: c.name,
      unit: c.unit,
      a: this.a?.data[c.name] ? stats(this.a.data[c.name]!) : null,
      b: this.b?.data[c.name] ? stats(this.b.data[c.name]!) : null,
    }));
  }

  /** CSV: cột `frame`, rồi `A:<kênh>`/`B:<kênh>`; ô trống khi lần chạy ngắn hơn. */
  csv(): string {
    const runs = ([['A', this.a], ['B', this.b]] as const).filter((x): x is readonly ['A' | 'B', ProbeRun] => !!x[1]);
    const cols: { h: string; d: Float32Array }[] = [];
    for (const [tag, r] of runs) for (const c of this.chans) if (r.data[c.name]) cols.push({ h: `${tag}:${c.name}`, d: r.data[c.name]! });
    const rows = Math.max(0, ...cols.map((c) => c.d.length));
    const out = [['frame', ...cols.map((c) => c.h)].join(',')];
    for (let i = 0; i < rows; i++) out.push([String(i), ...cols.map((c) => (i < c.d.length && Number.isFinite(c.d[i]!) ? fmtNum(c.d[i]!) : ''))].join(','));
    return out.join('\n') + '\n';
  }

  /** Bảng markdown tb/p95/max của A, B và chênh p95 (B − A). */
  markdown(): string {
    const cell = (s: Stats | null, k: keyof Stats) => (s ? fmtNum(s[k]) : '–');
    const lines = ['| Kênh | A tb | A p95 | A max | B tb | B p95 | B max | Δ p95 |', '| --- | --- | --- | --- | --- | --- | --- | --- |'];
    for (const s of this.summary()) {
      const d = s.a && s.b ? fmtNum(s.b.p95 - s.a.p95, true) : '–';
      const name = s.unit ? `${s.name} (${s.unit})` : s.name;
      lines.push(`| ${name} | ${cell(s.a, 'mean')} | ${cell(s.a, 'p95')} | ${cell(s.a, 'max')} | ${cell(s.b, 'mean')} | ${cell(s.b, 'p95')} | ${cell(s.b, 'max')} | ${d} |`);
    }
    const n = (r: ProbeRun | null) => (r ? `${r.data[this.chans[0]?.name ?? '']?.length ?? 0} khung / ${r.ms} ms` : '–');
    return `${lines.join('\n')}\n\nA: ${n(this.a)} · B: ${n(this.b)}\n`;
  }

  dispose(): void {
    if (this.running) this.clock.cancel(this.raf);
    this.running = false;
    this.subs.clear();
  }
}

/** Số gọn: tối đa 3 chữ số thập phân, bỏ số 0 thừa; `sign` thêm dấu + cho số dương. */
export function fmtNum(v: number, sign = false): string {
  const s = String(Math.round(v * 1000) / 1000);
  return sign && v > 0 ? `+${s}` : s;
}

/** Thu một dãy về tối đa `n` điểm bằng max theo ô (giữ đỉnh nhọn: giật khung không bị làm mượt mất). Ô chỉ có NaN (kênh thưa) cho NaN. */
export function downsample(xs: ArrayLike<number>, n: number): number[] {
  const len = xs.length;
  if (len <= n) return Array.from(xs);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * len) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * len) / n));
    let m = -Infinity;
    for (let j = a; j < b; j++) if (Number.isFinite(xs[j]!)) m = Math.max(m, xs[j]!);
    out.push(m === -Infinity ? NaN : m);
  }
  return out;
}

/** Hai kênh mẫu từ số đo của chân (meters.ts): ms khung (khoảng giữa hai khung rAF) và draw call của khung vừa vẽ. Trả hàm gỡ. */
export function attachMeterChannels(p: Probe, drawCalls: () => number): () => void {
  const offA = p.channel('frame', (dt) => dt, 'ms');
  const offB = p.channel('draw', () => drawCalls());
  return () => {
    offA();
    offB();
  };
}
