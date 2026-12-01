// Phòng thử animation Tu Tiên (S8 bản gọn): phát một clip của Kiếm tu trên Đài Thí Luyện (camera chéo Thiên Nhãn như sân khấu idle, nền thủy mặc, không có trận) rồi chụp từng khung đúng thời gian
// (tạm dừng thời gian trình diễn bằng `__animlab`, bước `--fps` khung/s). Ảnh PNG cắt quanh nhân vật → ghép GIF bằng tools/perf/ktgif.py.
//   pnpm shots ktlab --out <thư mục> --clip pose_kt_ult [--view 720p|390] [--cam iso|close|front|side] [--secs 3] [--fps 15] [--query animx=0] [--crop 260]
// `--clip` = tên clip trong thư viện (pose_<id> của kt_*, hoặc clip Tripo như attack); `--perform phi_kiem` phát qua `perform` (đường đòn thường của game).
// `--state run|idle|meditate` ép trạng thái nền thay vì phát clip (đo vòng lặp). `--cpu 1` in ms/khung của xương + lớp phụ.
import { env, opt, num } from '../lib/env';
import { gm, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';

export default {
  name: 'ktlab',
  desc: 'Animation Tu Tiên Kiếm tu: chụp từng khung một clip trên sân khấu idle (có tạm dừng/bước thời gian), cho GIF trước/sau',
  usage: '--clip pose_kt_ult|--perform phi_kiem [--view 720p|390] [--cam iso|close|front|side] [--secs 3] [--fps 15] [--rate 1] [--query animx=0] [--crop 260] [--tag a]',
  async run(r) {
    void env;
    const view = opt('--view', '720p');
    const [w, h] = view === '390' ? [390, 844] : [1280, 720];
    const cam = opt('--cam', 'iso');
    const secs = num('--secs', 3);
    const fps = num('--fps', 15);
    const tag = opt('--tag', 'f');
    const q: Record<string, string | number> = { quiet: 1, room: 'v2', animlab: 1, god: 1 };
    const { page: pg } = await r.open({ name: 'KtLab', quality: 'high', viewport: [w, h], query: q, extra: `style=thuymac&${opt('--query', '')}`, seenIntro: true, look: { g: 'm' }, hide: 'hud' });
    pg.on('console', (m) => m.type() !== 'log' && m.type() !== 'debug' && console.log('[console]', m.text().slice(0, 300)));
    pg.on('response', (rs) => rs.status() >= 400 && console.log('[http]', rs.status(), rs.url().slice(0, 160)));
    pg.on('requestfailed', (rq) => console.log('[reqfail]', rq.url().slice(0, 160), rq.failure()?.errorText));
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await gm(pg, 'dvt v2');
    await waitLevel(pg, 'dien_vo_v2');
    await pg.evaluate((f) => window.__game!.labFloor(f), 'thuymac');
    await gm(pg, 'god on', 1500);
    await gm(pg, 'spawn clear', 1200);
    // chờ model thật (asset nạp lười): quá 60 s thì báo để khỏi chụp nhầm model khối
    await pg
      .waitForFunction(() => {
        const g = window.__game as unknown as Record<string, any>;
        const m = g.ents.players.get(g.sid)?.model;
        return !!m && m.constructor?.name !== 'Humanoid';
      }, undefined, { timeout: 60_000 })
      .catch(() => console.log('[ktlab] CẢNH BÁO: model vẫn là Humanoid (asset chưa nạp được)'));
    await pg.waitForTimeout(1500);
    const lab = () => pg.evaluate(() => window.__animlab);
    if (!(await lab())) throw new Error('thiếu window.__animlab (cần bản dev + animlab=1)');
    const hold = opt('--hold', '');
    if (hold) await pg.keyboard.down(hold); // vd. --hold d: chạy sang phải (chụp trực tiếp, không tạm dừng)
    if (opt('--live', '0') !== '1') await pg.evaluate(() => window.__animlab!.pause(true));
    if (cam !== 'iso') await pg.evaluate((c) => window.__animlab!.cam(c as never), cam);
    await pg.waitForTimeout(700);
    console.log('[model]', await pg.evaluate(() => {
      const g = window.__game as unknown as Record<string, any>;
      const m = g.ents.players.get(g.sid)?.model;
      return JSON.stringify({ cls: m?.constructor?.name, clips: m?.clips ? [...m.clips.keys()].slice(0, 80) : null, poses: m?.poses ? [...m.poses.keys()].length : null });
    }));
    const clip = opt('--clip', '');
    const perform = opt('--perform', '');
    const rate = num('--rate', 1);
    if (clip || perform) {
      const ok = await pg.evaluate(
        ([c, p, rt]) => {
          const g = window.__game as unknown as Record<string, any>;
          const m = g.ents.players.get(g.sid)?.model;
          return c ? (m?.playClip?.(c, rt) ?? null) : (m?.perform?.(p, { skill: p }) ?? null);
        },
        [clip, perform, rate] as const,
      );
      console.log('[ktlab]', clip || perform, 'ok=', ok);
      if (!ok) throw new Error(`model không phát được ${clip || perform}`);
    }
    const frames = Math.round(secs * fps);
    const crop = num('--crop', 0);
    for (let i = 0; i < frames; i++) {
      const pt = await pg.evaluate(() => window.__animlab!.scr().self);
      const clipRect = pt && crop > 0 ? { x: Math.max(0, Math.round(pt.x - crop / 2)), y: Math.max(0, Math.round(pt.y - crop * 0.7)), width: Math.min(crop, w), height: Math.min(Math.round(crop * 1.1), h) } : undefined;
      await snap(pg, r.out, `${tag}-${String(i).padStart(3, '0')}.png`, clipRect ? { clip: clipRect } : {});
      if (opt('--live', '0') === '1') await pg.waitForTimeout(1000 / fps);
      else {
        await pg.evaluate((ms) => window.__animlab!.step(ms), 1000 / fps);
        await pg.waitForTimeout(160);
      }
    }
    if (opt('--cpu', '0') === '1') {
      const cpu = await pg.evaluate(() => window.__animlab!.cpu());
      console.log('[cpu]', JSON.stringify(cpu));
    }
  },
} satisfies Scenario;
