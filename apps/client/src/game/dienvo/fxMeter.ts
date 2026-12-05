// Bộ đọc điểm ảnh + pool cho phép đo FX của Diễn Võ Trường (DV2-3c). Chỉ phòng tập dev (mount.ts gắn vào `Game.devPostRender`).
//
// Đọc điểm ảnh có kiểm soát: KHÔNG đọc mỗi khung. Chỉ khi có bên "cần" (bộ đo đang chạy ở mô-đun Chiêu, một lần đo FX, một lần đọc lẻ) và theo nhịp
// `everyMs` (bộ đo 100 ms; lần đo FX mỗi khung, ảnh mẫu nhỏ), ngay SAU khi cảnh chính vẽ xong trong cùng tác vụ (`devPostRender`: lúc đó canvas WebGPU lẫn WebGL2 còn nội dung,
// như `checkBlankFrame` của frameLoop và tờ ảnh bên hông `sideView.ts`), trước khi khung nhỏ bên hông vẽ đè. Đường chính (`sync`): `drawImage` vùng đo vào một
// canvas 2D nhỏ, không làm mượt (`imageSmoothingEnabled = false` = lấy mẫu điểm gần nhất, tỉ lệ điểm chói vẫn đúng kỳ vọng), rồi `getImageData` + đếm.
// Dự phòng (`bitmap`): `createImageBitmap` bất đồng bộ (ảnh chụp lấy ở lúc gọi, chép/thu nhỏ xong ở tác vụ sau) khi đường chính ném lỗi hoặc trả khung đen
// tuyền hai lần liền (canvas không đọc được: bộ đệm vẽ đã bị xóa). Mỗi lần đọc cấp phát một ImageData (≤ 480–640 điểm rộng: 0,5–0,9 MB) và chờ GPU vẽ xong
// khung: đó là lý do chỉ đọc khi cần. Chi phí đọc của khung ghi ở `frameMs` để kênh `cpu` của phòng tập trừ ra.
// Draw/tam giác đỉnh và pool `KF` đọc mỗi khung khi đang cần (chỉ so số, không cấp phát).
import { kiemFxIfAny } from '../../render/vfx/kiemFx';
import { emptyCount, lumaCount, pct, peakOf, type FxMeasure, type FxSample, type MeterRegion, type ReadPath } from './fxMeterData';

export interface MeterDeps {
  /** Canvas của renderer. */
  canvas: HTMLCanvasElement;
  /** Ô sân (CSS px) để đo "phần người dùng thấy"; null = cả canvas. */
  cell(): DOMRect | null;
  /** Draw call / tam giác của khung vừa vẽ (đã trừ lớp vẽ kiểm tra). */
  draws(): number;
  tris(): number;
  /** Giữ mức đồ họa cố định trong lúc đo (tự hạ preset giữa lần đo làm lệch các dòng sau); trả hàm thả. */
  holdQuality?(): () => void;
}

export interface LumaReading {
  l235: number;
  l250: number;
  mean: number;
  /** Số điểm đã đếm, cỡ ảnh mẫu. */
  n: number;
  w: number;
  h: number;
  path: ReadPath;
}

/** Số lần bị từ chối chỗ cộng dồn của bộ VFX Kiếm tu (0 nếu chưa dựng). */
export function kfDrops(): number {
  const d = kiemFxIfAny()?.drops;
  return d ? d.planes + d.jobs + d.later : 0;
}

/** Sức chứa dãy mẫu của một lần đo (mỗi khung ở 60 Hz: 60 s). */
const SERIES_CAP = 3600;
/** Ảnh thu nhỏ ở mẫu chói nhất: rộng 160 điểm. */
const THUMB_W = 160;
/**
 * Bề rộng ảnh mẫu tối đa (điểm) theo bên đọc: lần đo FX đọc MỖI khung nên ảnh nhỏ (≤ 480: ~0,5 MB mỗi lần), bộ đo 100 ms ≤ 640. Cố định theo điểm mẫu (không
 * theo tỉ lệ thiết bị) để chi phí và độ mịn thống kê không đổi theo DPR. Đọc lẻ (`read`) không chặn: `scale` 1 = đủ điểm ảnh như ảnh chụp.
 */
const MAX_W = { series: 480, probe: 640 } as const;
/** Đọc lẻ chờ quá lâu (vòng vẽ dừng, khung đang dựng shader, mô-đun Vật phẩm giữ khung) thì trả null. */
const READ_TIMEOUT_MS = 2000;
/** Đang ở đường dự phòng `bitmap`: cứ mỗi chừng này lần đọc thử lại đường chính (khung đen do tải/mờ dần không khóa mãi đường chậm). */
const SYNC_RETRY = 30;

class Series {
  readonly t = new Float32Array(SERIES_CAP);
  readonly l235 = new Float32Array(SERIES_CAP);
  readonly l250 = new Float32Array(SERIES_CAP);
  readonly mean = new Float32Array(SERIES_CAP);
  readonly draw = new Float32Array(SERIES_CAP);
  readonly tris = new Float32Array(SERIES_CAP);
  readonly busy = new Float32Array(SERIES_CAP);
  readonly jobs = new Float32Array(SERIES_CAP);
  readonly drops = new Float32Array(SERIES_CAP);
  n = 0;
  /** Draw/tam giác lớn nhất từ mẫu trước (đọc mỗi khung: không lỡ đỉnh giữa hai lần đọc điểm ảnh). */
  dMax = 0;
  tMax = 0;
  best = -1;
  bestScore = -1;
  /** ms đọc của RIÊNG lần đo này (tổng, số lần): `readMs` của kết quả. */
  ms = 0;
  reads = 0;
  constructor(
    readonly clock: () => number,
    readonly every: number,
    readonly thumb: boolean,
    readonly region: MeterRegion,
    readonly draw0: number,
    readonly tris0: number,
    readonly drops0: number,
    readonly release: () => void,
  ) {}
}

interface Waiter {
  res: (r: LumaReading | null) => void;
  scale: number;
  region: MeterRegion;
  timer: ReturnType<typeof setTimeout> | null;
}

export class DvFxMeter {
  /** Nhịp đọc điểm ảnh khi bộ đo chạy (ms) và tỉ lệ ảnh mẫu (0,5 = nửa mỗi chiều, lấy điểm gần nhất; còn bị chặn bởi bề rộng tối đa). */
  everyMs = 100;
  scale = 0.5;
  region: MeterRegion = 'cell';
  path: ReadPath = 'none';
  /** Lần đọc gần nhất; `seq` tăng mỗi lần đọc xong. */
  readonly last = { l235: 0, l250: 0, mean: 0, n: 0, w: 0, h: 0, seq: 0 };
  /** ms trung bình mỗi lần đọc (đường `sync`: chép + đếm; `bitmap`: phần đồng bộ lúc gọi), trượt trên mọi lần đọc. */
  readMs = 0;
  reads = 0;
  /** ms đọc trong khung vừa rồi (0 khi khung đó không đọc): mount.ts trừ khỏi kênh `cpu` để số CPU của mô-đun Chiêu không gồm chi phí đo. */
  frameMs = 0;
  private arms = 0;
  private nextAt = 0;
  private waiters: Waiter[] = [];
  private cv: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private thumbCv: HTMLCanvasElement | null = null;
  private readonly cnt = emptyCount();
  private blank = 0;
  private bmpReads = 0;
  private inflight = false;
  private disposed = false;
  private ser: Series | null = null;

  constructor(private readonly deps: MeterDeps) {}

  /** Có bên đang cần đọc. */
  get armed(): boolean {
    return this.arms > 0 || this.ser !== null || this.waiters.length > 0;
  }

  /** Bật đọc theo nhịp `everyMs` (bộ đo); trả hàm tắt. */
  arm(): () => void {
    this.arms++;
    this.nextAt = 0;
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      this.arms = Math.max(0, this.arms - 1);
    };
  }

  /**
   * Đọc lẻ ở khung vẽ kế (ngay sau khi vẽ). `scale` 1 = đủ điểm ảnh (so với ảnh chụp). null nếu không đọc được hoặc quá `timeoutMs` không có khung nào vẽ
   * (vòng vẽ dừng, khung đang dựng shader, mô-đun Vật phẩm giữ khung).
   */
  read(o: { scale?: number; region?: MeterRegion; timeoutMs?: number } = {}): Promise<LumaReading | null> {
    return new Promise((res) => {
      const w: Waiter = { res, scale: o.scale ?? this.scale, region: o.region ?? this.region, timer: null };
      w.timer = setTimeout(() => {
        const i = this.waiters.indexOf(w);
        if (i >= 0) this.waiters.splice(i, 1);
        res(null);
      }, o.timeoutMs ?? READ_TIMEOUT_MS);
      this.waiters.push(w);
    });
  }

  /**
   * Bắt đầu một lần đo: mặc định đọc MỖI khung vẽ (`everyMs` 0; > 0 thì theo nhịp), giờ theo `clock` (giây), kèm draw/tam giác đỉnh từng khung, pool `KF`; ảnh thu
   * nhỏ ở mẫu chói nhất. Giữ mức đồ họa cố định suốt lần đo (`holdQuality`: tự hạ preset giữa chừng sẽ đổi độ chói/draw của các dòng sau). Trả hàm kết thúc →
   * kết quả. Lần đo mới thay lần đang dở.
   */
  begin(clock: () => number, o: { everyMs?: number; thumb?: boolean } = {}): () => FxMeasure {
    this.ser?.release();
    const hold = this.deps.holdQuality?.() ?? ((): void => undefined);
    const s = new Series(clock, o.everyMs ?? 0, o.thumb ?? true, this.region, this.deps.draws(), this.deps.tris(), kfDrops(), hold);
    this.ser = s;
    this.nextAt = 0;
    // lần đo mới thử lại đường chính (khung đen lúc tải không khóa mãi đường bất đồng bộ)
    if (this.path === 'bitmap') this.path = 'none';
    this.blank = 0;
    return () => this.end(s);
  }

  private end(s: Series): FxMeasure {
    if (this.ser === s) {
      this.ser = null;
      s.release();
    }
    const samples: FxSample[] = [];
    for (let i = 0; i < s.n; i++)
      samples.push({ t: s.t[i]!, l235: s.l235[i]!, l250: s.l250[i]!, mean: s.mean[i]!, draw: s.draw[i]!, tris: s.tris[i]!, busy: s.busy[i]!, jobs: s.jobs[i]!, drops: s.drops[i]! });
    let thumb = '';
    if (s.thumb && s.best >= 0 && this.thumbCv) {
      try {
        thumb = this.thumbCv.toDataURL('image/jpeg', 0.72);
      } catch {
        thumb = '';
      }
    }
    const readMs = s.reads ? s.ms / s.reads : 0;
    return { samples, peak: peakOf(samples, s.draw0, s.tris0), path: this.path, readMs, region: s.region, w: this.last.w, h: this.last.h, thumb };
  }

  /** Mỗi khung, ngay sau khi cảnh chính vẽ (`Game.devPostRender`). Không cần thì về ngay. */
  post(now?: number): void {
    this.frameMs = 0;
    const s = this.ser;
    if (!this.arms && !s && !this.waiters.length) return;
    const t0 = now ?? performance.now();
    const d = this.deps.draws();
    const tr = this.deps.tris();
    if (s) {
      s.dMax = Math.max(s.dMax, d);
      s.tMax = Math.max(s.tMax, tr);
    }
    // đọc lẻ: vùng/tỉ lệ của người gọi, không lẫn vào dãy mẫu của lần đo
    if (this.waiters.length) {
      const w = this.waiters.splice(0);
      let scale = 0;
      for (const x of w) scale = Math.max(scale, x.scale);
      this.capture(scale, w[0]!.region, Infinity, (r) => {
        for (const x of w) {
          if (x.timer) clearTimeout(x.timer);
          x.res(r);
        }
      });
    }
    if ((this.arms > 0 || s !== null) && t0 >= this.nextAt) {
      this.nextAt = t0 + (s ? s.every : this.everyMs);
      const t = s ? s.clock() : 0;
      this.capture(this.scale, s ? s.region : this.region, s ? MAX_W.series : MAX_W.probe, (r) => {
        if (r && s && this.ser === s) this.push(s, t, r, d, tr);
      });
    }
  }

  /** Vùng đo theo điểm canvas: [x, y, rộng, cao]. */
  private rect(region: MeterRegion): [number, number, number, number] {
    const c = this.deps.canvas;
    const cw = c.width;
    const ch = c.height;
    const cell = region === 'cell' ? this.deps.cell() : null;
    if (!cell) return [0, 0, cw, ch];
    const cr = c.getBoundingClientRect();
    if (cr.width < 1 || cr.height < 1) return [0, 0, cw, ch];
    const kx = cw / cr.width;
    const ky = ch / cr.height;
    const x0 = Math.max(0, Math.floor((cell.left - cr.left) * kx));
    const y0 = Math.max(0, Math.floor((cell.top - cr.top) * ky));
    const x1 = Math.min(cw, Math.ceil((cell.right - cr.left) * kx));
    const y1 = Math.min(ch, Math.ceil((cell.bottom - cr.top) * ky));
    return x1 - x0 < 8 || y1 - y0 < 8 ? [0, 0, cw, ch] : [x0, y0, x1 - x0, y1 - y0];
  }

  private ctx2d(w: number, h: number): CanvasRenderingContext2D | null {
    if (this.disposed) return null;
    if (!this.cv) {
      this.cv = document.createElement('canvas');
      this.g = this.cv.getContext('2d', { willReadFrequently: true });
    }
    if (this.cv.width !== w || this.cv.height !== h) {
      this.cv.width = w;
      this.cv.height = h;
    }
    if (this.g) this.g.imageSmoothingEnabled = false;
    return this.g;
  }

  /** Đếm điểm của ảnh đã chép vào canvas mẫu; null khi đen tuyền (canvas nguồn không đọc được). */
  private count(g: CanvasRenderingContext2D, w: number, h: number): LumaReading | null {
    const c = lumaCount(g.getImageData(0, 0, w, h).data, this.cnt);
    if (c.n > 0 && c.sum === 0) return null;
    return { l235: pct(c.hot, c.n), l250: pct(c.white, c.n), mean: c.n ? c.sum / c.n : 0, n: c.n, w, h, path: this.path };
  }

  private done(r: LumaReading): void {
    const l = this.last;
    l.l235 = r.l235;
    l.l250 = r.l250;
    l.mean = r.mean;
    l.n = r.n;
    l.w = r.w;
    l.h = r.h;
    l.seq++;
  }

  private capture(scale: number, region: MeterRegion, maxW: number, cb: (r: LumaReading | null) => void): void {
    const [sx, sy, sw, sh] = this.rect(region);
    const k = Math.min(scale, maxW / sw);
    const dw = Math.max(1, Math.round(sw * k));
    const dh = Math.max(1, Math.round(sh * k));
    const g = this.ctx2d(dw, dh);
    if (!g) return cb(null);
    const src = this.deps.canvas;
    const t0 = performance.now();
    if (this.path === 'bitmap' && ++this.bmpReads >= SYNC_RETRY) {
      this.bmpReads = 0;
      this.path = 'none';
      this.blank = 0;
    }
    if (this.path !== 'bitmap') {
      try {
        g.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh);
        this.path = 'sync';
        const r = this.count(g, dw, dh);
        if (r) {
          this.cost(t0);
          this.blank = 0;
          this.done(r);
          return cb(r);
        }
        // đen tuyền: bộ đệm vẽ không còn (đọc sai thời điểm) → hai lần liền thì sang đường bất đồng bộ
        if (++this.blank < 2) {
          this.cost(t0);
          return cb(null);
        }
      } catch {
        /* nguồn không vẽ được vào canvas 2D: thử đường bất đồng bộ */
      }
      this.path = 'bitmap';
      this.bmpReads = 0;
    }
    if (this.inflight || typeof createImageBitmap !== 'function') {
      this.cost(t0);
      return cb(null);
    }
    this.inflight = true;
    createImageBitmap(src, sx, sy, sw, sh, { resizeWidth: dw, resizeHeight: dh, resizeQuality: 'pixelated' })
      .then((bmp) => {
        let r: LumaReading | null = null;
        try {
          const g2 = this.ctx2d(dw, dh);
          if (g2) {
            g2.drawImage(bmp, 0, 0);
            r = this.count(g2, dw, dh);
          }
        } finally {
          bmp.close();
        }
        if (r) this.done(r);
        cb(r);
      })
      .catch(() => cb(null))
      .finally(() => {
        this.inflight = false;
      });
    this.cost(t0);
  }

  private cost(t0: number): void {
    const ms = performance.now() - t0;
    this.frameMs += ms;
    this.reads++;
    this.readMs = this.reads === 1 ? ms : this.readMs * 0.9 + ms * 0.1;
    const s = this.ser;
    if (s) {
      s.ms += ms;
      s.reads++;
    }
  }

  /** `d`/`tr`: draw/tam giác của khung lúc gọi đọc (đường bất đồng bộ trả kết quả ở khung sau). */
  private push(s: Series, t: number, r: LumaReading, d: number, tr: number): void {
    if (s.n >= SERIES_CAP) return;
    const i = s.n++;
    const kf = kiemFxIfAny();
    s.t[i] = t;
    s.l235[i] = r.l235;
    s.l250[i] = r.l250;
    s.mean[i] = r.mean;
    s.draw[i] = Math.max(s.dMax, d);
    s.tris[i] = Math.max(s.tMax, tr);
    s.busy[i] = kf ? kf.planeBusy() : 0;
    s.jobs[i] = kf ? kf.jobBusy() : 0;
    s.drops[i] = kfDrops() - s.drops0;
    s.dMax = 0;
    s.tMax = 0;
    // ảnh thu nhỏ ở mẫu chói nhất (≥ 250 trước, hòa thì ≥ 235): chép từ canvas mẫu (CPU → CPU, rẻ)
    const score = r.l250 * 1000 + r.l235;
    if (s.thumb && this.cv && score > s.bestScore) {
      s.bestScore = score;
      s.best = i;
      const th = Math.max(1, Math.round((THUMB_W * r.h) / Math.max(1, r.w)));
      if (!this.thumbCv) this.thumbCv = document.createElement('canvas');
      const tc = this.thumbCv;
      if (tc.width !== THUMB_W || tc.height !== th) {
        tc.width = THUMB_W;
        tc.height = th;
      }
      tc.getContext('2d')?.drawImage(this.cv, 0, 0, r.w, r.h, 0, 0, THUMB_W, th);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const w of this.waiters.splice(0)) {
      if (w.timer) clearTimeout(w.timer);
      w.res(null);
    }
    this.ser?.release();
    this.ser = null;
    this.arms = 0;
    this.cv = null;
    this.g = null;
    this.thumbCv = null;
  }
}

/**
 * Kênh của bộ đo (probe.ts) cho mô-đun Chiêu: `fx.l235` / `fx.l250` (% điểm chói của ô sân, giữ số của lần đọc gần nhất; kênh thưa: NaN khi không đo chói),
 * `fx.kfBusy` (ô `KF.planes` bận), `fx.kfJobs` (job bận), `fx.kfDrop` (số lần bị từ chối chỗ kể từ đầu lần chạy) và `tris` (tam giác của khung).
 * Chỉ đọc điểm ảnh khi bộ đo đang chạy VÀ `active()` (mô-đun Chiêu): đo G1/CPU ở mô-đun khác không bị lần đọc này làm lệch.
 */
export function attachMeterProbe(
  p: { running: boolean; on(f: () => void): () => void; channel(name: string, read: (dt: number) => number, unit?: string, o?: { sparse?: boolean }): () => void },
  m: DvFxMeter,
  active: () => boolean,
  tris: () => number,
  /** Đăng ký nghe đổi mô-đun (bật/tắt đọc ngay khi rời/vào mô-đun Chiêu giữa một lần chạy). */
  watch?: (f: () => void) => () => void,
): () => void {
  let disarm: (() => void) | null = null;
  let seq0 = -1;
  let was = false;
  let d0 = 0;
  const sync = (): void => {
    if (p.running && !was) d0 = kfDrops();
    was = p.running;
    const want = p.running && active();
    if (want && !disarm) {
      disarm = m.arm();
      seq0 = m.last.seq;
    } else if (!want && disarm) {
      disarm();
      disarm = null;
    }
  };
  const lum = (k: 'l235' | 'l250') => (): number => (disarm && m.last.seq !== seq0 ? m.last[k] : NaN);
  const offs = [
    p.channel('fx.l235', lum('l235'), '%', { sparse: true }),
    p.channel('fx.l250', lum('l250'), '%', { sparse: true }),
    p.channel('fx.kfBusy', () => kiemFxIfAny()?.planeBusy() ?? 0),
    p.channel('fx.kfJobs', () => kiemFxIfAny()?.jobBusy() ?? 0),
    p.channel('fx.kfDrop', () => kfDrops() - d0),
    p.channel('tris', () => tris()),
    p.on(sync),
    watch?.(sync) ?? ((): void => undefined),
  ];
  return () => {
    for (const o of offs) o();
    disarm?.();
    disarm = null;
  };
}
