// Test cơ chế chiến đấu/quái đặt người và quái ở toạ độ cố định trên bản đồ thật; prop thật (cây, đá, tường: COL-1) nay chặn đúng chỗ đó.
// Dọn bộ hình va chạm của mọi level trước mỗi file test; test va chạm tự đăng ký hình riêng bằng `registerCollision`.
import { INST_BY_LEVEL, LEVELS } from '@dtl/content';
import { collisionOf } from '@dtl/shared';

for (const level of Object.keys(INST_BY_LEVEL)) collisionOf(level).clear();

// Chân Cảnh S1: tắt đẩy lùi/khựng mặc định (test đo sát thương lặp hàng trăm lần lên một con quái); `hitreact.test.ts` bật lại.
import { hitReactCfg } from './src/game/hitreactCfg';

hitReactCfg.enabled = false;

// Level thử cho test cơ chế (X3): level `van_lam` (bản đồ thế giới cũ) đã gỡ khỏi dữ liệu; test vẫn dựng SandboxSim trên một level trống mang id này
// (địa hình Vân Lam còn trong @dtl/shared, NPC mặc định đứng ở đây) để giữ nguyên toạ độ và các ca cửa hàng/rèn/đổi công pháp.
LEVELS['van_lam'] = { id: 'van_lam', spawn: { x: 2048, z: 2088 }, portals: [], zones: [], pois: [], camps: [], spawns: [], nodes: [] } as unknown as (typeof LEVELS)[string];
