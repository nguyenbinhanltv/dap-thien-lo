// Lối tắt mở các màn UI idle với dữ liệu giả (Đ3): trang xem `?ui=idle` (API cục bộ + save mẫu, ui/idle/mount.tsx), luôn `mute=1`, tab mới.
// Không đụng nhân vật thật hay server. Màn cần bấm thêm (Nhiệm vụ, Linh Bạn) có gợi ý `hint`.
import { t } from '@dtl/content';

export type DvUiScreen = 'dotpha' | 'harvest' | 'upgrade' | 'comp' | 'forge' | 'shop' | 'quest' | 'settings' | 'stage' | 'arena' | 'battle';
export const DV_UI_SCREENS: readonly DvUiScreen[] = ['dotpha', 'harvest', 'upgrade', 'comp', 'forge', 'shop', 'quest', 'settings', 'stage', 'arena', 'battle'];

/** Tham số trang xem của từng màn; `level` = cấp nhân vật phòng tập (Đột Phá vào cảnh giới của cấp đó). */
export function uiScreenQuery(k: DvUiScreen, level: number): Record<string, string> {
  switch (k) {
    case 'dotpha':
      return { tab: 'home', dotpha: String(Math.max(1, Math.min(99, Math.round(level)))) };
    case 'harvest':
      return { tab: 'home', offline: '8' };
    case 'upgrade':
    case 'comp':
      return { tab: 'upgrade' };
    case 'forge':
      return { tab: 'forge' };
    case 'shop':
      return { tab: 'shop' };
    case 'quest':
      return { tab: 'home' };
    case 'settings':
      return { tab: 'settings' };
    case 'stage':
      return { tab: 'stage', battle: 'farm' };
    case 'arena':
      return { tab: 'arena' };
    case 'battle':
      return { tab: 'home', battle: 'boss' };
  }
}

/** URL trang xem (trang game `/`, giữ `renderer`/`style` của trang hiện tại để so cùng nền). */
export function uiScreenUrl(href: string, k: DvUiScreen, level: number): string {
  const cur = new URL(href);
  const u = new URL(cur.origin + '/');
  u.searchParams.set('ui', 'idle');
  u.searchParams.set('mute', '1');
  for (const keep of ['renderer', 'style']) {
    const v = cur.searchParams.get(keep);
    if (v) u.searchParams.set(keep, v);
  }
  for (const [a, b] of Object.entries(uiScreenQuery(k, level))) u.searchParams.set(a, b);
  return u.toString();
}

export const uiScreenLabel = (k: DvUiScreen): string =>
  k === 'dotpha'
    ? t('dienvo.ui.dotpha')
    : k === 'harvest'
      ? t('dienvo.ui.harvest')
      : k === 'upgrade'
        ? t('dienvo.ui.upgrade')
        : k === 'comp'
          ? t('dienvo.ui.comp')
          : k === 'forge'
            ? t('dienvo.ui.forge')
            : k === 'shop'
              ? t('dienvo.ui.shop')
              : k === 'quest'
                ? t('dienvo.ui.quest')
                : k === 'settings'
                  ? t('dienvo.ui.settings')
                  : k === 'stage'
                    ? t('dienvo.ui.stage')
                    : k === 'arena'
                      ? t('dienvo.ui.arena')
                      : t('dienvo.ui.battle');

/** Gợi ý cho màn cần bấm thêm sau khi mở. */
export const uiScreenHint = (k: DvUiScreen): string => (k === 'quest' ? t('dienvo.ui.quest_hint') : k === 'comp' ? t('dienvo.ui.comp_hint') : '');
