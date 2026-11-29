// Sandbox · Thủy Mặc Kim Tuyến (C1): mood ban ngày của phòng tập khi chọn nền `thuymac` (giấy trắng, không nhuộm lam ánh trăng).
// Phòng tập có mood cố định `lk_night`; nền Thủy Mặc đổi sang biến thể `day` của cùng bộ mood và trả lại khi rời nền. Chỉ lớp hình ở máy mình.
import { tuneAtmosphere } from '../../render/atmosphere';
import { GRADING, moodVariant } from '../../render/grading';
import { applyGrading } from '../../render/post';
import { skyTopOf } from '../../render/sky';
import { FLAGS } from '../../base/flags';
import { daPreset } from './daMood';
import type { Game } from '../engine';

/** Bật (`on`) hoặc tắt mood ban ngày của nền Thủy Mặc (suy từ tên mood hiện tại, không giữ trạng thái). Đã đúng trạng thái thì không làm gì. */
export function setThuyMacMood(eng: Game, on: boolean): void {
  const isDay = /day$/.test(eng.levelMood);
  if (on === isDay) return;
  const name = moodVariant(eng.levelMood, on ? 'day' : 'night');
  if (name === eng.levelMood || !(name in GRADING)) return;
  eng.levelMood = name;
  const p = FLAGS.da ? daPreset(GRADING[name], 0, 0) : GRADING[name];
  tuneAtmosphere(eng.scene, eng.env, p, name, skyTopOf(name));
  applyGrading(p);
}
