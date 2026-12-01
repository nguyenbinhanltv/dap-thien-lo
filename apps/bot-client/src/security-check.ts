// Kiểm tra hồi quy các lỗ hổng đã vá (soát netcode 2026-11-12; W3b 01/12: chỉ còn phần idle/PvP/sân khấu/HTTP/giới hạn tần suất).
// Chạy khi server dev đang bật với AUTH_DEV_BYPASS=1:  pnpm --filter @dtl/bot-client security
// Server khác cổng: thêm đối số http://localhost:2597, hoặc đặt SERVER_URL / PORT.
// Server KHÔNG được bật RATE_LIMIT_EXEMPT (bài cuối kiểm giới hạn /matchmake). Bài cuối làm cạn xô
// của IP này, chạy lại cả bộ sau khoảng 1 phút.

import { runHttp } from './security/http';
import { runRatelimit } from './security/ratelimit';
import { runIdle } from './security/idle';
import { runPvp } from './security/pvp';
import { runStage } from './security/stage';
import { stats } from './security/lib';

async function main() {
  // SECURITY_ONLY=idle: chỉ chạy bài hub game idle (P4) + Luận Đạo.
  if (process.env.SECURITY_ONLY === 'idle') {
    await runIdle();
    await runPvp();
    console.log(stats.failed ? `${stats.failed} mục HỎNG` : 'Tất cả đều ĐẠT');
    process.exit(stats.failed ? 1 : 0);
  }
  await runHttp();
  await runStage();
  await runIdle();
  await runPvp();
  await runRatelimit();
  console.log(stats.failed ? `\n${stats.failed} mục HỎNG` : '\nTất cả đều ĐẠT');
  process.exit(stats.failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
