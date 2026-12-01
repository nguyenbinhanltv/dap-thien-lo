// Kiểm khung đen ("màn hình đen, HUD vẫn chạy" khi lỗi WebGL2/WebGPU): đo độ sáng và độ lệch chuẩn của vùng giữa màn hình trong ảnh chụp.
// Cảnh Thủy Mặc là giấy sáng, nên đen là rất tối (độ sáng < 25) hoặc phẳng một màu (độ lệch chuẩn < 4: không có hình nào được vẽ).
import sharp from 'sharp';

export interface FrameStats {
  /** Độ sáng trung bình (0–255) của vùng giữa (60% mỗi chiều). */
  lum: number;
  /** Độ lệch chuẩn độ sáng trong vùng giữa: ~0 nghĩa là một màu phẳng. */
  std: number;
}

export const BLACK_MIN_LUM = 25;
export const BLACK_MIN_STD = 4;

export async function frameStats(png: Buffer): Promise<FrameStats> {
  const m = await sharp(png).metadata();
  const w = m.width ?? 0;
  const h = m.height ?? 0;
  if (!w || !h) throw new Error('ảnh rỗng');
  const left = Math.floor(w * 0.2);
  const top = Math.floor(h * 0.2);
  const st = await sharp(png)
    .extract({ left, top, width: Math.max(1, Math.floor(w * 0.6)), height: Math.max(1, Math.floor(h * 0.6)) })
    .greyscale()
    .stats();
  const c = st.channels[0]!;
  return { lum: Number(c.mean.toFixed(1)), std: Number(c.stdev.toFixed(1)) };
}

/** `null` nếu khung ổn, không thì lý do. */
export function blackVerdict(s: FrameStats): string | null {
  if (s.lum < BLACK_MIN_LUM) return `khung đen (độ sáng ${s.lum} < ${BLACK_MIN_LUM})`;
  if (s.std < BLACK_MIN_STD) return `khung phẳng một màu (độ lệch chuẩn ${s.std} < ${BLACK_MIN_STD})`;
  return null;
}
