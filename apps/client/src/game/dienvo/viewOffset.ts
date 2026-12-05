// Căn tâm camera vào giữa ô sân của vỏ "Xưởng" (DV2-0c): các cột phủ lên canvas toàn màn hình, nên dời tâm chiếu (`camera.setViewOffset`)
// về tâm ô sân thay vì thu nhỏ vùng vẽ. Bỏ khi vỏ gập (F3) hoặc màn hẹp (ngăn kéo đáy); tính lại khi đổi kích thước canvas/ô sân (thu cột 1/2/3).
// Chỉ phòng tập dùng; game ngoài phòng tập không bao giờ có view offset.
import type * as THREE from 'three/webgpu';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Độ dời tâm chiếu (px, theo hệ của canvas) để tâm khung hình rơi vào tâm ô sân; null = không dời (ô quá nhỏ/không có). */
export function viewShift(canvas: Rect, cell: Rect | null): { x: number; y: number } | null {
  if (!cell || cell.width < 80 || cell.height < 80 || canvas.width < 1 || canvas.height < 1) return null;
  const cx = cell.left + cell.width / 2 - canvas.left;
  const cy = cell.top + cell.height / 2 - canvas.top;
  const x = Math.round(canvas.width / 2 - cx);
  const y = Math.round(canvas.height / 2 - cy);
  return x === 0 && y === 0 ? null : { x, y };
}

export class DvViewOffset {
  private cell: HTMLElement | null = null;
  private on = false;
  private readonly ro: ResizeObserver | null;
  private readonly onWin = (): void => this.update();
  shift: { x: number; y: number } | null = null;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly canvas: HTMLElement,
  ) {
    this.ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.update());
    this.ro?.observe(canvas);
    window.addEventListener('resize', this.onWin);
  }

  /** Ô đang căn theo (ô sân, hay ô xem trước 3D của mô-đun Vật phẩm, DV2-5b). */
  get el(): HTMLElement | null {
    return this.cell;
  }

  /** Ô sân (`.dv-stage`) để căn theo; null = gỡ. */
  attach(cell: HTMLElement | null): void {
    if (this.cell) this.ro?.unobserve(this.cell);
    this.cell = cell;
    if (cell) this.ro?.observe(cell);
    this.update();
  }

  /** Bật/tắt (vỏ mở trên màn rộng thì bật). */
  setEnabled(on: boolean): void {
    this.on = on;
    this.update();
  }

  /** Ô sân so với canvas để khung camera vừa ô (`DvViewer`): cao ô / cao canvas và tỉ lệ ô; vỏ gập thì cả canvas. */
  fit(): { hf: number; aspect: number } {
    const r = this.canvas.getBoundingClientRect();
    const c = this.on && this.cell && window.innerWidth > 700 ? this.cell.getBoundingClientRect() : null;
    if (!c || r.height < 1 || c.height < 1) return { hf: 1, aspect: r.height > 0 ? r.width / r.height : 16 / 9 };
    return { hf: c.height / r.height, aspect: c.width / c.height };
  }

  update(): void {
    const s = this.on && this.cell && window.innerWidth > 700 ? viewShift(this.canvas.getBoundingClientRect(), this.cell.getBoundingClientRect()) : null;
    this.shift = s;
    if (s) {
      const r = this.canvas.getBoundingClientRect();
      this.camera.setViewOffset(r.width, r.height, s.x, s.y, r.width, r.height);
    } else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.ro?.disconnect();
    window.removeEventListener('resize', this.onWin);
    this.on = false;
    this.cell = null;
    if (this.camera.view?.enabled) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
}
