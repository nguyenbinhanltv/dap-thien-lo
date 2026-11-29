// Sandbox v2 (M3 map): ảnh từng khu của phòng `dien_vo_v2` (vào bằng `/gm dvt v2`) trên MỘT nền chỉ định + số draw call/tam giác.
//   pnpm --filter @dtl/perf exec tsx src/shots.ts sbxv2 --out <thư mục> [--query style=thuymac] [--floor thuymac|dark|light|grass|snow] [--view 720p|1080p]
// Luôn tắt tiếng (`mute=1`). Chụp ảnh không cần perf.lock; số đo ms thì đo bằng `roomperf`.
import { opt } from '../lib/env';
import { gm, info, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';

/** Chỗ đứng + máy quay (khoảng cách, độ nghiêng) cho từng ảnh. */
const VIEWS: { id: string; x: number; z: number; dist?: number; pitch?: number }[] = [
  { id: 'toan-canh', x: 1300, z: 990, dist: 46, pitch: 50 },
  { id: 'san-dau', x: 1300, z: 985, dist: 26, pitch: 40 },
  { id: 'ho-boss', x: 1286, z: 970, dist: 22, pitch: 40 },
  { id: 'buong-sang', x: 1317, z: 969, dist: 16, pitch: 38 },
  { id: 'tuong-fx', x: 1320, z: 982, dist: 18, pitch: 40 },
  { id: 'hanh-lang', x: 1277, z: 980, dist: 20, pitch: 40 },
  { id: 'duong-thuoc', x: 1283, z: 987, dist: 26, pitch: 42 },
  { id: 'xuong', x: 1296, z: 998, dist: 18, pitch: 38 },
  { id: 'ho-dam-dong', x: 1316, z: 1002, dist: 16, pitch: 38 },
  { id: 'cong-buc', x: 1292, z: 1004, dist: 18, pitch: 38 },
  { id: 'cong', x: 1300, z: 1008, dist: 20, pitch: 40 },
  { id: 'bia-den', x: 1280, z: 979, dist: 11, pitch: 30 },
  // chân trời: nghiêng thấp để thấy ba lớp núi phông vẽ tay (sbx_backdrop_*), chỉ ở `?room=v2`
  { id: 'chan-troi', x: 1300, z: 985, dist: 34, pitch: 12 },
];

export default {
  name: 'sbxv2',
  desc: 'Sandbox v2: ảnh 10 khu (sân khấu trận) dien_vo_v2 + draw call/tam giác',
  usage: '[--query style=thuymac] [--floor thuymac|dark|light|grass|snow] [--view 720p|1080p] [--only <id>]',
  async run(r) {
    const floor = opt('--floor', 'thuymac');
    const only = opt('--only', '');
    const [w, h] = opt('--view', '720p') === '1080p' ? [1920, 1080] : [1280, 720];
    const { page: pg } = await r.open({ name: 'SbxV2', quality: 'high', viewport: [w, h], query: { cam: 'iso', quiet: 1, room: 'v2' }, extra: opt('--query', ''), seenIntro: true });
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await gm(pg, 'dvt v2');
    await waitLevel(pg, 'dien_vo_v2');
    const ok = await pg.evaluate((f) => window.__game!.labFloor(f), floor);
    if (!ok) throw new Error(`không đặt được nền ${floor}`);
    await gm(pg, 'god on', 2600);
    for (const v of VIEWS) {
      if (only && v.id !== only) continue;
      await gm(pg, `tp ${v.x} ${v.z}`, 2600).catch(() => undefined);
      await pg.evaluate(([d, p]) => window.__game!.labCamSet(d!, p!), [v.dist ?? 22, v.pitch ?? 40]);
      await snap(pg, r.out, `${floor}-${v.id}.png`, { wait: 900 });
    }
    // Ba mốc sáng của buồng sáng trên cùng một khung (sàn đấu, camera mặc định của phòng).
    if (!only || only === 'anh-sang') {
      await gm(pg, 'tp 1317 969', 2600).catch(() => undefined);
      await pg.evaluate(() => window.__game!.labCamSet(16, 38));
      for (const id of ['som', 'trua', 'chieu']) {
        const ok = await pg.evaluate((l) => window.__game!.labLight(l as 'som'), id);
        if (!ok) throw new Error(`không đặt được mốc sáng ${id}`);
        await snap(pg, r.out, `${floor}-anh-sang-${id}.png`, { wait: 700 });
      }
      await pg.evaluate(() => window.__game!.labLight(null));
    }
    const i = await info(pg);
    console.log(`[sbxv2] ${floor}: draw ${i.drawCalls}, tam giác ${i.triangles}, texture ${i.textures}`);
    await gm(pg, 'labreset', 1200);
  },
} satisfies Scenario;
