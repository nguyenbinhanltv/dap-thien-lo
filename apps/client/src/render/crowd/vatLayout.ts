// Biển Quái H0 (spike): bố cục texture hoạt ảnh đỉnh (VAT). Hàm thuần, không three, để kiểm bằng test.
// Mỗi KHUNG của mỗi clip chiếm `rows` hàng texel liền nhau (một texel = một đỉnh); đỉnh nhiều hơn bề rộng tối đa thì gập xuống hàng kế.
// Shader đọc texel theo tâm (`+0.5`) với lọc NEAREST, tự nội suy giữa hai khung (xem `crowdMesh.ts`).

/** Bề rộng tối đa an toàn cho mọi máy (WebGL2 trên điện thoại bảo đảm ≥ 2048). */
export const VAT_MAX_WIDTH = 2048;

export interface VatClipIn {
  name: string;
  /** Thời lượng clip (giây). */
  duration: number;
  /** Lặp (chạy, đứng) hay phát một lần rồi giữ khung cuối (cắn, chết). */
  loop: boolean;
}

export interface VatClip extends VatClipIn {
  /** Khung đầu của clip trong texture. */
  first: number;
  /** Số khung đã nướng. */
  frames: number;
}

export interface VatLayout {
  verts: number;
  fps: number;
  /** Bề rộng texture (texel) = số đỉnh mỗi hàng. */
  width: number;
  /** Số hàng texel của một khung. */
  rows: number;
  /** Chiều cao texture = tổng khung × `rows`. */
  height: number;
  frames: number;
  clips: VatClip[];
}

/**
 * Số khung nướng của một clip. Clip lặp: `round(d × fps)` khung, khung i ở `i / frames × d` (khung cuối nội suy vòng về khung 0).
 * Clip một lần: thêm khung ở đúng cuối clip để giữ tư thế kết thúc.
 */
export function vatFrames(duration: number, fps: number, loop: boolean): number {
  const n = Math.max(1, duration * fps);
  return loop ? Math.max(2, Math.round(n)) : Math.max(2, Math.ceil(n - 1e-6) + 1);
}

/** Thời điểm (giây trong clip) của khung `i`. */
export function vatFrameTime(c: Pick<VatClip, 'duration' | 'loop' | 'frames'>, i: number, fps: number): number {
  return c.loop ? (i / c.frames) * c.duration : Math.min(c.duration, i / fps);
}

export function vatLayout(verts: number, clips: readonly VatClipIn[], fps: number, maxWidth = VAT_MAX_WIDTH): VatLayout {
  if (!(verts > 0)) throw new Error('vatLayout: lưới không có đỉnh');
  const rows = Math.ceil(verts / maxWidth);
  // chia đều đỉnh cho các hàng: ít texel thừa hơn là lấp đầy `maxWidth` rồi để hàng cuối gần trống
  const width = Math.ceil(verts / rows);
  let first = 0;
  const out: VatClip[] = clips.map((c) => {
    const frames = vatFrames(c.duration, fps, c.loop);
    const o = { ...c, first, frames };
    first += frames;
    return o;
  });
  return { verts, fps, width, rows, height: first * rows, frames: first, clips: out };
}

/** Texel (cột, hàng) của đỉnh `vert` ở khung tuyệt đối `frame`. */
export function vatTexel(l: Pick<VatLayout, 'width' | 'rows'>, frame: number, vert: number): [number, number] {
  return [vert % l.width, frame * l.rows + Math.floor(vert / l.width)];
}

/** Bộ nhớ GPU của VAT (byte): vị trí RGBA16F (8 B/texel) + pháp tuyến RGBA8 (4 B/texel) nếu có. */
export function vatBytes(l: Pick<VatLayout, 'width' | 'height'>, normals: boolean): number {
  return l.width * l.height * (8 + (normals ? 4 : 0));
}

/**
 * Bản JS của phép chọn khung trong shader: thời gian phát `t` (giây, đã nhân tốc độ) → hai khung tuyệt đối và hệ số trộn.
 * Clip lặp quay vòng; clip một lần kẹp ở khung cuối.
 */
export function vatSample(c: Pick<VatClip, 'first' | 'frames' | 'loop'>, t: number, fps: number): { a: number; b: number; k: number } {
  const cyc = Math.max(0, t) * fps;
  const n = c.frames;
  const f = c.loop ? cyc % n : Math.min(cyc, n - 1);
  const i = Math.floor(f);
  const j = c.loop ? (i + 1) % n : Math.min(i + 1, n - 1);
  return { a: c.first + i, b: c.first + j, k: f - i };
}
