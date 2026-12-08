// Ngoại hình người chơi: chỉ còn giới tính chọn khi tạo nhân vật (Kiếm tu nam/nữ; Lâm Thồn là model riêng mở ở cấp 30, `IDLE_MODELS`, không phải giới).
// Mỗi giới đúng một trang phục (model `chr_kiem_tu_nam|nu`); không còn màu đạo bào, nhuộm, tóc hay tủ ngoại trang (01/12).
// Dữ liệu (giới tính đang mở) nằm ở packages/content/data/appearance.json; ở đây chỉ có kiểu và luật kiểm hợp lệ dùng chung
// cho server (quyết định, lưu DB) và client (màn tạo nhân vật, dựng model).

export type Gender = 'm' | 'f';

/** Lựa chọn ngoại hình đã kiểm (lưu trong cột `characters.appearance` dạng JSON `{"g":"m"}`; khóa thừa của dữ liệu cũ bị bỏ khi đọc). */
export interface Appearance {
  g: Gender;
}

interface GenderDef {
  id: Gender;
  /** Cho chọn khi tạo nhân vật. */
  enabled: boolean;
}

export interface AppearanceData {
  defaultGender: Gender;
  genders: GenderDef[];
}

/** Ngoại hình mặc định. */
export function defaultAppearance(data: AppearanceData): Appearance {
  return { g: data.defaultGender };
}

/** Giới tính có cho chọn không. */
export function genderEnabled(data: AppearanceData, g: unknown): g is Gender {
  return data.genders.some((x) => x.id === g && x.enabled);
}

/** Kiểm lựa chọn ngoại hình gửi từ client (hoặc đọc từ DB). Null nếu sai kiểu hoặc giới tính chưa mở; khóa thừa bị bỏ. */
export function parseAppearance(data: AppearanceData, raw: unknown): Appearance | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const g = (raw as { g?: unknown }).g;
  return genderEnabled(data, g) ? { g } : null;
}

/** Đọc cột DB: hỏng hoặc trống thì dùng mặc định. */
export function appearanceFromDb(data: AppearanceData, json: string): Appearance {
  if (json) {
    try {
      const a = parseAppearance(data, JSON.parse(json));
      if (a) return a;
    } catch {
      /* hỏng: dùng mặc định */
    }
  }
  return defaultAppearance(data);
}
