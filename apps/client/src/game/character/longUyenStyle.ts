// Nối phong cách kiếm Long Uyên (thanh kiếm cầm tay + toàn bộ bộ VFX Kiếm tu `kiemFx`/`vanKiemFx`) với Cài đặt idle (`swordStyle`) và cờ URL `?swordStyle=`.
import { FLAGS } from '../../base/flags';
import { setKiemSwordStyle } from '../../render/vfx/kiemFx';
import { setLongUyenStyle } from '../../render/weapons/longUyen/sword';
import { getIdleSettings, subscribeIdleSettings } from '../../ui/idle/idleSettings';

let bound = false;

/** Áp phong cách hiện hành và theo dõi Cài đặt (gọi lười khi dựng thanh Long Uyên đầu tiên; gọi lại vô hại). */
export function bindLongUyenStyle(): void {
  if (bound) return;
  bound = true;
  const apply = (): void => {
    const st = FLAGS.swordStyle ?? getIdleSettings().swordStyle;
    setLongUyenStyle(st);
    setKiemSwordStyle(st);
  };
  apply();
  if (!FLAGS.swordStyle) subscribeIdleSettings(apply);
}
