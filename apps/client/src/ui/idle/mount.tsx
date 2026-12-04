import { createRoot } from 'react-dom/client';
import { installMotion } from '../u2/shell/motion';
import '../u2';
import { type IdleTab, IdleApp } from './IdleApp';
import { createLocalIdleApi, setIdleApi } from './api';
import { demoState, isDemoKind, withDemoCompanion } from './demo';
import { createMockArena } from './arena/arenaMock';
import { withMockTower } from './tower/towerMock';
import { createMockSect, sectMockKind } from './sect/sectMock';
import { createMockGift, giftMockKind } from './gift/giftMock';

const TABS = ['upgrade', 'build', 'forge', 'stage', 'arena', 'home', 'shop', 'settings'];

/**
 * Trang xem UI idle (`?ui=idle`): API cục bộ + save mẫu, không cần server. Tham số: `tab=upgrade|build|forge|stage|arena|home|shop|settings`,
 * `demo=new|mid|far|ready` (mặc định mid; `far` mở hai cảnh giới; `ready` = còn một Ải Chủ sẵn sàng + có đan), `battle=farm|boss` chạy ngay một trận (HUD), `offline=<giờ>` mô phỏng mở game sau N giờ (hiện Thu Hoạch),
 * `ore=<số>` đặt lại số Khoáng Thanh Mạch của save mẫu (chụp thanh Khoáng dâng / vừa đủ để luyện), `tower=<tầng>` Đạp Thiên Tháp giả leo được,
 * `comp=1` save có sẵn Linh Bạn + mảnh (`withDemoCompanion`), `sect=1|claim|spent` Tông Môn Ải Chủ giả (`sectMock.ts`; tab Thiên Thử → Tông Môn, cần cấp ≥ 16),
 * `gift=1|empty|spent` Tặng Lễ / Đạo Hữu giả (`giftMock.ts`; cuối trang Bảo Các).
 */
export function mountIdleViewer(el: HTMLElement, q: URLSearchParams): void {
  installMotion();
  if (q.get('kit')) {
    // Trang xem kit Thủy Mặc (U0): không cần API.
    el.className = 'idle-viewer';
    void import('./KitViewer').then((m) => createRoot(el).render(<m.KitViewer />));
    return;
  }
  const now = Date.now();
  const hours = Number(q.get('offline') ?? 0) || 0;
  const demo = q.get('demo');
  let seed = demoState(now, isDemoKind(demo) ? demo : 'mid', hours);
  // `comp=1`: đã có Linh Bạn + mảnh trong túi (trang Linh Bạn của Tu Luyện; cần save cấp ≥ 24, vd. `demo=far`)
  if (q.get('comp') === '1') seed = withDemoCompanion(seed, now);
  const ore = Number(q.get('ore') ?? Number.NaN);
  if (Number.isFinite(ore) && ore >= 0) seed.ores = { ...seed.ores, kt_thanh_mach: Math.floor(ore) };
  const api = createLocalIdleApi(() => now, seed);
  // Luận Đạo giả để xem tab `arena` không cần server (dữ liệu mẫu).
  (api as { arena?: unknown }).arena = createMockArena(() => now);
  // `tower=<tầng>`: Đạp Thiên Tháp giả (kỷ lục mùa = tầng đó, leo được) để xem tab Tháp không cần server.
  const tower = Number(q.get('tower') ?? Number.NaN);
  if (Number.isFinite(tower) && tower >= 0) withMockTower(api, () => now, tower);
  // `sect=1|claim|spent`: Tông Môn Ải Chủ giả (tab Tông Môn của Thiên Thử chỉ hiện khi có `api.sect`).
  const sect = sectMockKind(q.get('sect'));
  if (sect) (api as { sect?: unknown }).sect = createMockSect(api, () => now, sect);
  // `gift=1|empty|spent`: Tặng Lễ / Đạo Hữu giả (hộp thư quà ở cuối Bảo Các chỉ hiện khi có `api.gift`).
  const gift = giftMockKind(q.get('gift'));
  if (gift) (api as { gift?: unknown }).gift = createMockGift(() => now, gift);
  setIdleApi(api);
  // `battle=farm|boss`: chạy ngay một trận để xem HUD (ảnh, thử)
  if (q.get('battle') === 'boss') {
    api.farmStart('ai_nk_3', 4);
    api.boss('ai_nk_3', 10);
  } else if (q.get('battle')) {
    api.farmStart('ai_nk_3', 4);
    api.tickFarm();
  }
  const tab = (TABS.includes(q.get('tab') ?? '') ? q.get('tab') : 'upgrade') as IdleTab;
  el.className = 'idle-viewer';
  createRoot(el).render(<IdleApp api={api} initialTab={tab} claim={hours > 0} />);
}
