// Sandbox · Thủy Mặc Kim Tuyến (C5/C6): ảnh UI Sandbox (bảng F3 + cửa sổ Lệnh GM) và nhân vật v4 trên MỘT nền chỉ định, để ghép trang so sánh Dạ Họa vs Thủy Mặc.
//   pnpm shots thuymacui --out <thư mục> --query style=thuymac|dahoa   (nền theo DV_FLOOR, mặc định dark: đặt DV_FLOOR=thuymac|dahoa)
// Luôn tắt tiếng. Không cần perf.lock.
import { opt } from '../lib/env';
import { gm, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';
import { sleep } from '../lib/devserver';

export default {
  name: 'thuymacui',
  desc: 'Sandbox: nhân vật v4 cận + bảng F3 (Thử chiến đấu, Cảnh và HUD) trên nền chỉ định',
  usage: '--query style=thuymac [--view 720p|1080p]',
  async run(r) {
    const [w, h] = opt('--view', '720p') === '1080p' ? [1920, 1080] : [1280, 720];
    const { page: pg } = await r.open({ name: 'TmUi', quality: 'high', viewport: [w, h], query: { cam: 'iso', quiet: 1 }, extra: opt('--query', ''), look: { g: 'm' }, seenIntro: true });
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await gm(pg, 'dvt');
    await waitLevel(pg, 'dien_vo');
    await gm(pg, 'scene soi_vo_the', 3500);
    await pg.evaluate(() => window.__game!.labCamSet(9, 40));
    await sleep(1800);
    await snap(pg, r.out, 'nhan-vat-v4.png', { wait: 600 });
    await pg.evaluate(() => window.__game!.labCamSet(0, 28));
    await pg.keyboard.press('F3');
    await sleep(700);
    const tab = async (name: string) => {
      await pg.locator('.debug-nav button', { hasText: name }).first().click();
      await sleep(500);
    };
    await tab('Thử chiến đấu');
    await snap(pg, r.out, 'ui-thu-chien-dau.png', { wait: 400 });
    await tab('Cảnh và HUD');
    await snap(pg, r.out, 'ui-canh-hud.png', { wait: 400 });
    console.log('[thuymacui] xong');
  },
} satisfies Scenario;
