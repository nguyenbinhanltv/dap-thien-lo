// Hóa Thần sơ kỳ (cấp 28), E4-K: phân thân thần niệm (phím G), lĩnh vực (nhỏ từ Nguyên Anh trung kỳ, lớn từ Hóa Thần), ô chiêu 10.
// Hàm thuần và hằng số dùng chung client (hiển thị) và server (tính thật). 
import { HOA_THAN_LEVEL } from './formulas';

// --- Phân thân thần niệm ---
const CLONE_UNLOCK_LEVEL = HOA_THAN_LEVEL;
export const CLONE_SPEED = 7;


// --- Lĩnh vực ---
/** Bán kính lĩnh vực theo cấp: 0 trước Nguyên Anh trung kỳ (25); 8 m (25), 10 m (26–27), 20 m (Hóa Thần sơ kỳ 28). */
export function domainRadius(level: number): number {
  if (level >= CLONE_UNLOCK_LEVEL) return 20;
  if (level >= 26) return 10;
  if (level >= 25) return 8;
  return 0;
}

/** Lĩnh vực lớn (Hóa Thần) mạnh gấp rưỡi lĩnh vực nhỏ. */
export function domainScale(level: number): number {
  return level >= CLONE_UNLOCK_LEVEL ? 1.5 : 1;
}

