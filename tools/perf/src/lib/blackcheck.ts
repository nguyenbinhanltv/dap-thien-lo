// Kiểm khung đen ("màn hình đen, HUD vẫn chạy" khi lỗi WebGL2/WebGPU): đo độ sáng và độ lệch chuẩn của vùng giữa màn hình trong ảnh chụp.
// Cảnh Thủy Mặc là giấy sáng, nên đen là rất tối (độ sáng < 25) hoặc phẳng một màu (độ lệch chuẩn < 4: không có hình nào được vẽ).
import sharp from 'sharp';

export interface FrameStats {
  /** Độ sáng trung bình (0–255) của vùng giữa (60% mỗi chiều). */
  lum: number;
  /** Độ lệch chuẩn độ sáng trong vùng giữa: ~0 nghĩa là một màu phẳng. */
  std: number;
}

/** Ngưỡng điểm "chói" (độ sáng ≥ 250 trên 255): cách đo của polish #C80 (tỉ lệ điểm chói của cả khung). */
export const GLARE_LUMA = 250;

/** Phần trăm điểm ảnh có độ sáng ≥ `thr` trên cả khung (0–100, hai chữ số thập phân). */
export async function glarePct(png: Buffer, thr = GLARE_LUMA): Promise<number> {
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  let hot = 0;
  for (let i = 0; i < data.length; i += info.channels) if (data[i]! >= thr) hot++;
  return n ? Number(((hot / n) * 100).toFixed(2)) : 0;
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

/** Phần trăm điểm ảnh khác nhau (độ sáng lệch > `thr` trên 255) giữa hai ảnh cùng cỡ: so ảnh trước/sau một lần sửa (nhiễu đo bằng hai lần chụp y hệt). */
export async function imgDiff(a: Buffer, b: Buffer, thr = 12): Promise<number> {
  const [x, y] = await Promise.all([a, b].map((p) => sharp(p).greyscale().raw().toBuffer({ resolveWithObject: true })));
  if (x!.info.width !== y!.info.width || x!.info.height !== y!.info.height) return 100;
  let n = 0;
  for (let i = 0; i < x!.data.length; i += x!.info.channels) if (Math.abs(x!.data[i]! - y!.data[i]!) > thr) n++;
  const total = x!.info.width * x!.info.height;
  return total ? Number(((n / total) * 100).toFixed(3)) : 0;
}
