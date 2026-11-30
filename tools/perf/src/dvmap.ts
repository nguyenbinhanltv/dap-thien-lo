// Diễn Võ Trường · ảnh duyệt MẶT BẰNG và đo ngân sách của bản "Dạ Họa" (chế độ xem mỹ thuật của sàn), tách khỏi cổng VFX.
//   pnpm --filter @dtl/perf exec tsx src/dvmap.ts --out <thư mục> [--query style=dahoa] [--floors dark,dahoa] [--view 720p,1080p]
// Mỗi nền × cỡ màn: ảnh iso thường (camera game, có HUD ẩn), ảnh toàn sàn (máy quay cận xa), số draw call/tam giác/khung. Nền `dark|light|grass|snow` là
// NỀN CHẤM của cổng VFX (không đổi); `dahoa` là chế độ xem mỹ thuật (mạch đá, vành, phông núi/sương). Chạy cổng VFX luôn trên nền chấm.
import { opt } from './lib/env';
import { gm, perfSample, skipCutscene, waitLevel, hideUi } from './lib/game';
import { runScenario, type Scenario } from './lib/scenario';
import { sleep } from './lib/devserver';
import { snap, writeJson } from './lib/shot';

const sc: Scenario = {
  name: 'dvmap',
  desc: 'Diễn Võ Trường: ảnh mặt bằng + đo ngân sách theo nền (dark|light|grass|snow|dahoa)',
  async run(r) {
    const floors = opt('--floors', 'dark,dahoa').split(',').filter(Boolean);
    const views = opt('--view', '720p').split(',').filter(Boolean);
    const query = opt('--query', '');
    const rows: unknown[] = [];
    for (const view of views) {
      const { page: pg } = await r.open({
        name: 'DvMap',
        quality: 'high',
        viewport: view === '1080p' ? [1920, 1080] : [1280, 720],
        query: { cam: 'iso', quiet: 1 },
        extra: query,
        seenIntro: true,
      });
      await skipCutscene(pg, 20);
      await gm(pg, 'dvt');
      await waitLevel(pg, 'dien_vo_v2');
      await hideUi(pg, 'hud');
      for (const f of floors) {
        const ok = await pg.evaluate((id) => window.__game!.labFloor(id), f);
        console.log(`[dvmap] ${view} nền ${f}: ${ok ? 'đã đổi' : 'KHÔNG đổi được'}`);
        await sleep(900);
        await pg.evaluate(() => window.__game!.labCamSet(0));
        await sleep(600);
        await snap(pg, r.out, `${view}-${f}-iso.png`, { wait: 400 });
        const perf = await perfSample(pg);
        // Toàn sàn: máy quay cận ở khoảng xa nhất cho phép, nhìn chéo 52°.
        await pg.evaluate(() => {
          window.__game!.labCam = { dist: 78, pitch: (52 * Math.PI) / 180 };
        });
        await sleep(900);
        await snap(pg, r.out, `${view}-${f}-wide.png`, { wait: 400 });
        await pg.evaluate(() => window.__game!.labCamSet(0));
        // Đứng sát mép bắc để thấy phông núi/sương ở chân trời của camera chéo.
        await gm(pg, 'tp 1300 964', 900);
        await sleep(1200);
        await snap(pg, r.out, `${view}-${f}-north.png`, { wait: 400 });
        await gm(pg, 'tp 1300 990', 900);
        rows.push({ view, floor: f, ...perf });
        console.log(`[dvmap] ${view} ${f}: ${perf.drawCalls} draw, ${Math.round(perf.triangles / 1000)}k tam giác, ${perf.frameMs} ms/khung`);
      }
      await pg.context().close();
    }
    writeJson(r.out, 'dvmap.json', rows);
  },
};

void runScenario(sc);
