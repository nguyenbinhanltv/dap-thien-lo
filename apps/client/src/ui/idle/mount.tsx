import { createRoot } from 'react-dom/client';
import { installMotion } from '../u2/shell/motion';
import '../u2';
import { type IdleTab, IdleApp } from './IdleApp';
import { createLocalIdleApi, setIdleApi } from './api';
import { demoSave } from './demo';

/**
 * Trang xem UI idle (`?ui=idle`): API cục bộ + save mẫu, không cần server. Tham số: `tab=upgrade|build|forge|stage`,
 * `demo=new|mid` (save mới hay save giữa chừng, mặc định mid), `claim=1` mô phỏng mở game sau 6 giờ (hiện Thu Hoạch).
 */
export function mountIdleViewer(el: HTMLElement, q: URLSearchParams): void {
  installMotion();
  const now = Date.now();
  const api = createLocalIdleApi(() => now, demoSave(now, q.get('demo') === 'new' ? 'new' : 'mid', q.get('claim') === '1'));
  setIdleApi(api);
  const tab = (['upgrade', 'build', 'forge', 'stage'].includes(q.get('tab') ?? '') ? q.get('tab') : 'upgrade') as IdleTab;
  el.className = 'idle-viewer';
  createRoot(el).render(<IdleApp api={api} initialTab={tab} claim={q.get('claim') === '1'} />);
}
