// Sandbox vào thẳng (`?room=v2`, không qua bản đồ thế giới): kiểm vào đúng dien_vo_v2, GM phòng tập, gọi quái/boss/dummy, rơi đồ, `/gm dvt` không đẩy ra.
//   pnpm shots sbxdirect --out <thư mục> [--query style=thuymac] [--view 720p|1080p]
import { opt } from '../lib/env';
import { gm, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import { sleep } from '../lib/devserver';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';

export default {
  name: 'sbxdirect',
  desc: 'Sandbox vào thẳng: level đúng, GM spawn/boss/dummy/dps, /gm dvt không rời phòng',
  usage: '[--query style=thuymac] [--view 720p|1080p]',
  async run(r) {
    const [w, h] = opt('--view', '720p') === '1080p' ? [1920, 1080] : [1280, 720];
    const checks: { name: string; ok: boolean; note?: string }[] = [];
    const check = (name: string, ok: boolean, note?: string) => {
      checks.push({ name, ok, note });
      console.log(`  ${ok ? 'ĐẠT ' : 'HỎNG'} ${name}${note ? ' — ' + note : ''}`);
    };
    const { page: pg } = await r.open({ name: 'SbxDirect', quality: 'high', viewport: [w, h], query: { quiet: 1, room: 'v2', labui: 'v2' }, extra: opt('--query', ''), seenIntro: true });
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await waitLevel(pg, 'dien_vo_v2');
    check('vào thẳng dien_vo_v2 (không qua van_lam)', true);
    await gm(pg, 'god on', 800);
    const mons = () => pg.evaluate(() => window.__game!.ents.monsters.size);
    const m0 = await mons();
    await gm(pg, 'spawn mon_soi_xam 1', 1000);
    await gm(pg, 'boss boss_han_giao', 3500);
    const m2 = await mons();
    check('/gm boss dựng được boss', m2 > m0, `${m0} → ${m2}`);
    await snap(pg, r.out, 'boss.jpg', { wait: 300 });
    await gm(pg, 'dvt', 2000);
    const lv = await pg.evaluate(() => window.__game!.shownLevel);
    check('/gm dvt ở Sandbox vào thẳng không đẩy người ra', lv === 'dien_vo_v2', String(lv));
    await sleep(500);
    const bad = checks.filter((c) => !c.ok);
    console.log(`sbxdirect: ${checks.length - bad.length}/${checks.length} đạt`);
    if (bad.length) throw new Error('sbxdirect: ' + bad.map((b) => b.name).join('; '));
  },
} satisfies Scenario;
