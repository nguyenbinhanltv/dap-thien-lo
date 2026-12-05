// Chụp ảnh sân của Diễn Võ Trường cho agent (DV2-6b, `__dienvo.api.shot`): ô sân (phần canvas dưới ô, phần người dùng thấy) hoặc cả canvas, trả
// data URL (Playwright `page.evaluate` nhận chuỗi, tự lưu ra ngoài repo) hoặc Blob. Không ghi file, không gửi đi đâu.
// Chép điểm ảnh NGAY SAU khi cảnh chính vẽ trong cùng tác vụ (`Game.devPostRender`, trước khung nhỏ bên hông), giống bộ đọc của phép đo FX
// (fxMeter.ts): đọc canvas WebGPU/WebGL2 ngoài lượt vẽ không ổn định. Chỉ đọc khi có lời gọi; không ai gọi thì `post` về ngay (0 việc mỗi khung).

export type ShotRegion = 'cell' | 'full';
export type ShotType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface ShotOpts {
  /** Ô sân (mặc định; vỏ gập thì cả canvas) hoặc cả canvas. */
  region?: ShotRegion;
  /** Tỉ lệ điểm ảnh (1 = đủ điểm canvas; ≤ 1). */
  scale?: number;
  type?: ShotType;
  /** Chất lượng jpeg/webp (0–1). */
  quality?: number;
  /** Không có khung nào vẽ trong chừng này ms thì từ chối (vòng vẽ dừng, đang dựng shader, mô-đun Vật phẩm giữ khung). */
  timeoutMs?: number;
}

export interface ShotResult {
  dataUrl: string;
  w: number;
  h: number;
  region: ShotRegion;
  type: ShotType;
  /** Draw call của khung đã chụp (đã trừ lớp vẽ kiểm tra). */
  draws: number;
}

export interface ShotDeps {
  canvas: HTMLCanvasElement;
  /** Ô sân (CSS px); null = cả canvas (vỏ gập, màn hẹp). */
  cell(): DOMRect | null;
  draws(): number;
  /** Tạo canvas 2D (test thay). */
  make?(): HTMLCanvasElement;
}

interface Job {
  o: Required<Omit<ShotOpts, 'timeoutMs'>>;
  res: (r: ShotResult) => void;
  rej: (e: Error) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

export const SHOT_TIMEOUT_MS = 3000;

/** Vùng chụp theo điểm canvas [x, y, rộng, cao] (ô sân quy ra điểm canvas; ô quá nhỏ / không giao → cả canvas). */
export function shotRect(cw: number, ch: number, canvasCss: { left: number; top: number; width: number; height: number }, cell: { left: number; top: number; right: number; bottom: number } | null): [number, number, number, number] {
  if (!cell || canvasCss.width < 1 || canvasCss.height < 1) return [0, 0, cw, ch];
  const kx = cw / canvasCss.width;
  const ky = ch / canvasCss.height;
  const x0 = Math.max(0, Math.floor((cell.left - canvasCss.left) * kx));
  const y0 = Math.max(0, Math.floor((cell.top - canvasCss.top) * ky));
  const x1 = Math.min(cw, Math.ceil((cell.right - canvasCss.left) * kx));
  const y1 = Math.min(ch, Math.ceil((cell.bottom - canvasCss.top) * ky));
  return x1 - x0 < 8 || y1 - y0 < 8 ? [0, 0, cw, ch] : [x0, y0, x1 - x0, y1 - y0];
}

export class DvShot {
  private jobs: Job[] = [];
  private cv: HTMLCanvasElement | null = null;
  shots = 0;

  constructor(private readonly d: ShotDeps) {}

  /** Có lời gọi đang chờ khung vẽ. */
  get pending(): number {
    return this.jobs.length;
  }

  /** Chụp ở khung vẽ kế. Từ chối (Error rõ lý do) khi quá `timeoutMs` không có khung nào vẽ hoặc canvas không đọc được. */
  take(o: ShotOpts = {}): Promise<ShotResult> {
    const scale = o.scale ?? 1;
    if (!(scale > 0 && scale <= 1)) return Promise.reject(new Error(`chụp: scale phải trong (0, 1], nhận ${String(o.scale)}`));
    const q = o.quality ?? 0.9;
    if (!(q >= 0 && q <= 1)) return Promise.reject(new Error(`chụp: quality phải trong [0, 1], nhận ${String(o.quality)}`));
    return new Promise((res, rej) => {
      const job: Job = { o: { region: o.region ?? 'cell', scale, type: o.type ?? 'image/png', quality: q }, res, rej, timer: null };
      const ms = o.timeoutMs ?? SHOT_TIMEOUT_MS;
      job.timer = setTimeout(() => {
        const i = this.jobs.indexOf(job);
        if (i >= 0) this.jobs.splice(i, 1);
        rej(new Error(`chụp: không có khung nào vẽ trong ${ms} ms (vòng vẽ dừng / đang dựng shader / mô-đun Vật phẩm giữ khung)`));
      }, ms);
      this.jobs.push(job);
    });
  }

  /** Như `take` nhưng trả Blob (dùng trong trang; qua Playwright nên dùng data URL). */
  async blob(o: ShotOpts = {}): Promise<Blob> {
    const r = await this.take(o);
    const res = await fetch(r.dataUrl);
    return res.blob();
  }

  /** Mỗi khung ngay sau khi cảnh chính vẽ (`Game.devPostRender`). Không ai gọi thì về ngay. */
  post(): void {
    if (!this.jobs.length) return;
    const jobs = this.jobs.splice(0);
    const src = this.d.canvas;
    const draws = this.d.draws();
    for (const j of jobs) {
      if (j.timer) clearTimeout(j.timer);
      try {
        const cell = j.o.region === 'cell' ? this.d.cell() : null;
        const [sx, sy, sw, sh] = shotRect(src.width, src.height, src.getBoundingClientRect(), cell);
        const w = Math.max(1, Math.round(sw * j.o.scale));
        const h = Math.max(1, Math.round(sh * j.o.scale));
        const cv = (this.cv ??= this.d.make?.() ?? document.createElement('canvas'));
        cv.width = w;
        cv.height = h;
        const g = cv.getContext('2d');
        if (!g) throw new Error('chụp: không tạo được canvas 2D');
        g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
        const dataUrl = cv.toDataURL(j.o.type, j.o.quality);
        this.shots++;
        j.res({ dataUrl, w, h, region: cell ? 'cell' : 'full', type: j.o.type, draws });
      } catch (e) {
        j.rej(e instanceof Error ? e : new Error(String(e)));
      }
    }
  }

  dispose(): void {
    for (const j of this.jobs.splice(0)) {
      if (j.timer) clearTimeout(j.timer);
      j.rej(new Error('chụp: phòng tập đã đóng'));
    }
    this.cv = null;
  }
}
