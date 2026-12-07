// Entry trang quản trị Diễn Võ Trường (`/dienvo`, `apps/client/dienvo.html`). CHỈ bản dev: `vite build` không có entry này (vite.config.ts,
// src/dienvoGate.test.ts). Thứ tự quan trọng: bật sổ núm `tunables()` TRƯỚC khi nạp mã game (núm khai ở cấp module chỉ vào sổ nếu sổ đã có lúc
// module chạy), nên ở đây chỉ import tĩnh `base/tune` (không kéo mã game), phần còn lại nạp động ở `boot.tsx`.
import { enableTuneRegistry } from '../base/tune';

if (import.meta.env.DEV) {
  enableTuneRegistry();
  void import('./boot').then((m) => m.bootDienVo(document.getElementById('root')!));
}
