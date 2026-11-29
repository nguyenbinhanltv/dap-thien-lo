// Sân khấu trận idle (P3): chụp ảnh trận đang phát trên Đài Thí Luyện (`?room=v2&game=idle`) + đo draw call/tam giác.
//   pnpm shots idlestage --out <thư mục> [--boss 1] [--secs 40] [--speed 1|2|4] [--query style=thuymac] [--view 720p|1080p]
// Chụp theo mốc: đầu mỗi đợt, khi camera cận cảnh (Ải Chủ/chiêu cuối), và định kỳ. Luôn tắt tiếng. Số ms đo bằng `roomperf` (cần perf.lock).
import { opt, num } from '../lib/env';
import { gm, info, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';

interface IdleDbg {
  status(): { wave: number; time: number; speed: number; ended: boolean; winner: string; hp: number; mhp: number; closing: boolean };
  setSpeed(s: number): void;
  skip(): void;
}

export default {
  name: 'idlestage',
  desc: 'Sân khấu trận idle: ảnh theo mốc (đợt mới, cận cảnh, định kỳ) + draw call/tam giác',
  usage: '[--boss 1] [--secs 40] [--speed 1|2|4] [--query style=thuymac] [--view 720p|1080p]',
  async run(r) {
    const [w, h] = opt('--view', '720p') === '1080p' ? [1920, 1080] : [1280, 720];
    const boss = opt('--boss', '0') === '1';
    const secs = num('--secs', 40);
    const q: Record<string, string | number> = { quiet: 1, room: 'v2', game: 'idle' };
    if (boss) q.boss = 1;
    const { page: pg } = await r.open({ name: 'IdleStage', quality: 'high', viewport: [w, h], query: q, extra: opt('--query', ''), seenIntro: true });
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await gm(pg, 'dvt v2');
    await waitLevel(pg, 'dien_vo_v2');
    const floor = opt('--floor', 'thuymac');
    if (!(await pg.evaluate((f) => window.__game!.labFloor(f), floor))) throw new Error(`không đặt được nền ${floor}`);
    await gm(pg, 'god on', 1500);
    await pg.waitForFunction(() => !!(window as unknown as { __idle?: unknown }).__idle, undefined, { timeout: 60_000 });
    const sp = Number(opt('--speed', '1'));
    await pg.evaluate((s) => (window as unknown as { __idle: IdleDbg }).__idle.setSpeed(s), sp);
    const st = () => pg.evaluate(() => (window as unknown as { __idle: IdleDbg }).__idle.status());
    if (opt('--dump', '0') === '1') {
      await pg.waitForTimeout(6000);
      const d = await pg.evaluate(() => {
        const g = window.__game as unknown as Record<string, any>;
        const id = (window as unknown as { __idle: any }).__idle;
        return {
          cam: g.camera.position.toArray(),
          fov: g.camera.fov,
          pose: id.pose,
          ents: id.player.ents.map((e: any) => [e.idx, e.id, e.visible, Math.round(e.x), Math.round(e.z), e.alive]),
          vis: [...g.ents.monsters.keys()],
          players: [...g.ents.players.keys()],
          rp: g.renderPos.toArray(),
          isoApplied: g.iso?.applied,
        };
      });
      console.log('[dump]', JSON.stringify(d));
    }
    let lastWave = -1;
    let wasClosing = false;
    let n = 0;
    let lastShot = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
      const s = await st();
      const now = Date.now();
      let why = '';
      if (s.wave !== lastWave) why = `dot${s.wave}`;
      else if (s.closing && !wasClosing) why = 'can-canh';
      else if (now - lastShot > 5000) why = 't';
      lastWave = s.wave;
      wasClosing = s.closing;
      if (why && n < 40) {
        await snap(pg, r.out, `${String(++n).padStart(2, '0')}-${why}.png`, { wait: why === 'can-canh' ? 450 : 150 });
        lastShot = Date.now();
      }
      await pg.waitForTimeout(250);
    }
    const i = await info(pg);
    console.log(`[idlestage] ${n} ảnh; draw ${i.drawCalls}, tam giác ${i.triangles}, texture ${i.textures}; trận: ${JSON.stringify(await st())}`);
  },
} satisfies Scenario;
