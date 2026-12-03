// Khựng hình (hit-stop) THUẦN HÌNH của Biển Quái (polish #C1, docs/handbook/horde.md): đứng animation / VFX / camera trong 50–110 ms khi chiêu vùng
// trúng hoặc một bước hạ cả loạt quái. KHÔNG đụng mô phỏng: `LiveSource` vẫn bước 30 Hz theo giờ thật, sát thương / thời lượng / tính xác định giữ
// nguyên (server và trình phát lại dựa vào đó); chỉ lớp trình bày nhận `dt` đã trừ phần khựng. Thuần (không three / DOM), dùng lại được cho lớp khác.
// Không cấp phát mỗi khung.

/** Khung khựng hình chuẩn của chiêu Biển Quái (giây thật): mọi yêu cầu được kẹp vào khoảng này. */
export const VSTOP = {
  min: 0.05,
  max: 0.11,
  /** Sau khi nhân hệ số người dùng (Cài đặt "Khựng hình"), dưới mức này thì bỏ hẳn (khựng 1 khung không đọc được, chỉ thành giật). */
  floor: 0.02,
} as const;

/** Giây khựng của một yêu cầu `sec` với hệ số người dùng `scale` (0..1): kẹp vào [min, max] rồi nhân hệ số; 0 = không khựng. */
export function stopSecOf(sec: number, scale = 1): number {
  if (!(sec > 0) || !(scale > 0)) return 0;
  const s = Math.min(VSTOP.max, Math.max(VSTOP.min, sec)) * Math.min(1, scale);
  return s >= VSTOP.floor ? s : 0;
}

export class VisualStop {
  private left = 0;
  /** Số đo (dev, `__action.feel()`): số lần khựng thật sự bắt đầu / được nối dài, tổng giây đã khựng. */
  readonly stats = { stops: 0, sec: 0 };

  /** Đang khựng (giây còn lại). */
  get active(): number {
    return this.left;
  }

  /** Xin khựng `sec` giây (đã kẹp + nhân hệ số qua `stopSecOf`). Lấy LỚN NHẤT với lần đang chạy, không cộng dồn. Trả về giây khựng đã nhận (0 = bỏ). */
  request(sec: number, scale = 1): number {
    const s = stopSecOf(sec, scale);
    if (s <= this.left) return 0;
    this.stats.stops++;
    this.left = s;
    return s;
  }

  /** Mỗi khung: trả `dt` của lớp hình (giây thật trừ phần đang khựng). */
  step(dt: number): number {
    const d = Math.max(0, dt);
    if (this.left <= 0) return d;
    const used = Math.min(this.left, d);
    this.left -= used;
    this.stats.sec += used;
    return d - used;
  }

  clear(): void {
    this.left = 0;
  }
}
