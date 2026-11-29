import { createRoot } from 'react-dom/client';
import { installMotion } from '../u2/shell/motion';
import '../u2';
import { type IdleTab, IdleApp } from './IdleApp';
import { createLocalIdleApi, setIdleApi } from './api';
import { demoState } from './demo';

const TABS = ['upgrade', 'build', 'forge', 'stage'];

/**
 * Trang xem UI idle (`?ui=idle`): API cục bộ + save mẫu, không cần server. Tham số: `tab=upgrade|build|forge|stage`,
 * `demo=new|mid` (mặc định mid), `offline=<giờ>` mô phỏng mở game sau N giờ (hiện Thu Hoạch).
 */
export function mountIdleViewer(el: HTMLElement, q: URLSearchParams): void {
  installMotion();
  const now = Date.now();
  const hours = Number(q.get('offline') ?? 0) || 0;
  const api = createLocalIdleApi(() => now, demoState(now, q.get('demo') === 'new' ? 'new' : 'mid', hours));
  setIdleApi(api);
  const tab = (TABS.includes(q.get('tab') ?? '') ? q.get('tab') : 'upgrade') as IdleTab;
  el.className = 'idle-viewer';
  createRoot(el).render(<IdleApp api={api} initialTab={tab} claim={hours > 0} />);
}
