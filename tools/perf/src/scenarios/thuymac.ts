// Sandbox · Thủy Mặc Kim Tuyến (-317 môi trường): ảnh phòng tập ở ba tầm nhìn (camera chéo mặc định, toàn cảnh có phông, cận nền) trên MỘT nền chấm tường minh.
//   pnpm --filter @dtl/perf exec tsx src/thuymac.ts --out <thư mục> [--query style=thuymac] [--floor thuymac|dahoa|dark] [--view 720p|1080p]
// Luôn tắt tiếng (`mute=1`). Không cần perf.lock (chỉ chụp ảnh).
import { opt } from '../lib/env';
import { gm, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';
import { sleep } from '../lib/devserver';

export default {
  name: 'thuymac',
  desc: 'Sandbox Thủy Mặc Kim Tuyến: ảnh môi trường phòng tập (mặc định, toàn cảnh, cận) trên nền chỉ định',
  usage: '[--query style=thuymac] [--floor thuymac|dahoa|dark|light|grass|snow] [--view 720p|1080p] [--pan 1]',
  async run(r) {
    const floor = opt('--floor', 'thuymac');
    const [w, h] = opt('--view', '720p') === '1080p' ? [1920, 1080] : [1280, 720];
    const { page: pg } = await r.open({ name: 'ThuyMac', quality: 'high', viewport: [w, h], query: { cam: 'iso', quiet: 1 }, extra: opt('--query', ''), seenIntro: true });
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await gm(pg, 'dvt');
    await waitLevel(pg, 'dien_vo_v2');
    const ok = await pg.evaluate((f) => window.__game!.labFloor(f), floor);
    if (!ok) throw new Error(`không đặt được nền ${floor}`);
    await gm(pg, 'scene soi_vo_the', 3500);
    await snap(pg, r.out, `${floor}-mac-dinh.png`, { wait: 800 });
    // Toàn cảnh: lùi xa, nhìn thẳng hơn để thấy phông (trời giấy, núi mực).
    await pg.evaluate(() => window.__game!.labCamSet(30, 22));
    await snap(pg, r.out, `${floor}-toan-canh.png`, { wait: 900 });
    await pg.evaluate(() => window.__game!.labCamSet(9, 40));
    await snap(pg, r.out, `${floor}-can.png`, { wait: 900 });
    await pg.evaluate(() => window.__game!.labCamSet(0, 28));
    if (opt('--pan', '')) {
      // Kiểm vân giấy không rung khi pan: ảnh A, đi 1,5 m, ảnh B. Vân theo không gian thế giới nên nội dung sàn chỉ TRƯỢT: tìm độ trượt (dx, dy) khớp nhất
      // trên một mảnh sàn xa nhân vật, rồi đo sai số còn lại (MAD) so với không trượt. Sai số nhỏ = vân bám thế giới, không rung theo màn hình.
      for (const [name, x] of [['pan-a', 1300], ['pan-b', 1302]] as const) {
        await gm(pg, `tp ${x} 991`, 1500).catch(() => undefined);
        await snap(pg, r.out, `${floor}-${name}.png`, { wait: 900 });
      }
      await sleep(10);
    }
    await gm(pg, 'labreset', 1200);
    console.log('[thuymac] xong');
  },
} satisfies Scenario;
