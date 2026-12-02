// Nối phong cách kiếm Long Uyên (uniform toàn cục ở render/weapons/longUyen) với Cài đặt idle (`swordStyle`) và cờ URL `?swordStyle=` (cờ thắng, để chụp ảnh).
import { FLAGS } from '../../base/flags';
import { setLongUyenStyle } from '../../render/weapons/longUyen/sword';
import { getIdleSettings, subscribeIdleSettings } from '../../ui/idle/idleSettings';

let bound = false;

/** Áp phong cách hiện hành và theo dõi Cài đặt (gọi lười khi dựng thanh Long Uyên đầu tiên; gọi lại vô hại). */
export function bindLongUyenStyle(): void {
  if (bound) return;
  bound = true;
  const apply = (): void => setLongUyenStyle(FLAGS.swordStyle ?? getIdleSettings().swordStyle);
  apply();
  if (!FLAGS.swordStyle) subscribeIdleSettings(apply);
}
