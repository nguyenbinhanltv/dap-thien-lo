// Animation Tu Tiên của Kiếm tu trên sân khấu idle THẬT (camera idle thật, đường ống phát trận thật): phòng thử thuần client `?idle=mock&lab=<id chiêu>` (chỉ dev),
// chụp liên tiếp ~8 khung/s ở 1280×720 hoặc 390×844 rồi ghép GIF bằng tools/perf/ktgif.py. Luôn tắt tiếng.
//   pnpm shots ktstage --out <thư mục> --lab skl_kiem_khi_tram [--view 720p|390] [--secs 6] [--dummies 2] [--model lam_thon] [--level 60] [--tag u] [--crop 360] [--dpr 3] [--cam side|front|top] [--dist m] [--pitch rad] [--yaw rad] [--ty m] [--show sword] [--cpu 1] [--slow 0.25]
//   cận kiếm: --show sword [--dist 1.3] (bản sao kiếm nằm ngang trước camera); phong cách kiếm Long Uyên: --query swordStyle=donghua|khackim|uminh (mặc định thuymac)
//   --lab basic = đòn thường (chiêu mặc định của build tham chiếu)
import { opt, num } from '../lib/env';
import type { Scenario } from '../lib/scenario';

export default {
  name: 'ktstage',
  desc: 'Sân khấu idle thật + phòng thử thuần client: chụp liên tiếp một chiêu của Kiếm tu để làm GIF (clip kt_*, kiếm bay, lớp thân)',
  usage: '--lab <id chiêu|basic> [--view 720p|390] [--secs 6] [--dummies 2] [--model lam_thon] [--level 60] [--tag u] [--crop 360] [--dpr 3] [--cam side|front|top] [--dist m] [--pitch rad] [--yaw rad] [--ty m] [--show sword] [--cpu 1] [--slow 0.25] [--gender m|f] [--chr hi] [--query pf=0]',
  async run(r) {
    const view = opt('--view', '720p');
    const [w, h] = view === '390' ? [390, 844] : [1280, 720];
    const lab = opt('--lab', 'basic');
    const secs = num('--secs', 6);
    const tag = opt('--tag', 'u');
    const { page: pg } = await r.open({
      name: 'KtStage',
      quality: 'high',
      viewport: [w, h],
      dpr: num('--dpr', 1),
      query: { idle: 'mock', quiet: 1, lab: lab === 'basic' ? '' : lab, path: 'kiem_tu', ...(opt('--model', '') ? { model: opt('--model', '') } : {}), level: opt('--level', '60'), dummies: opt('--dummies', '2'), style: 'thuymac', ...(opt('--chr', '') ? { chr: opt('--chr', '') } : {}) },
      extra: opt('--query', ''),
      seenIntro: true,
      look: { g: opt('--gender', 'm') },
    });
    await pg.waitForFunction(() => !!(window as unknown as { __idle?: unknown }).__idle, undefined, { timeout: 90_000 });
    // chờ model người chơi thật (asset nạp lười)
    await pg
      .waitForFunction(
        () => {
          const g = window.__game as unknown as Record<string, any> | undefined;
          const m = g?.ents?.players?.get(g.sid)?.model;
          return !!m && m.constructor?.name !== 'Humanoid';
        },
        undefined,
        { timeout: 60_000 },
      )
      .catch(() => console.log('[ktstage] CẢNH BÁO: model người chơi chưa nạp (Humanoid)'));
    await pg.waitForTimeout(1500);
    const model = await pg.evaluate(() => {
      const g = window.__game as unknown as Record<string, any>;
      return g?.ents?.players?.get(g.sid)?.model?.constructor?.name ?? null;
    });
    console.log('[ktstage] model:', model, 'lab:', lab);
    // ghi lại clip/pose mà sân khấu thật sự gọi (`playClip` của clipApi, `perform` của đường FX cũ) để kiểm kt_* có được dùng, không rơi về fallback
    await pg.evaluate(() => {
      const g = window.__game as unknown as Record<string, any>;
      const m = g?.ents?.players?.get(g.sid)?.model;
      const w = window as unknown as { __ktCalls: string[] };
      w.__ktCalls = [];
      if (!m) return;
      const pc = m.playClip?.bind(m);
      if (pc) m.playClip = (n: string, r?: number) => {
        const ok = pc(n, r);
        w.__ktCalls.push(`playClip:${n}${ok ? '' : ':FALSE'}`);
        return ok;
      };
      const pf = m.perform?.bind(m);
      if (pf) m.perform = (id: string, o?: unknown) => {
        w.__ktCalls.push(`perform:${id}`);
        return pf(id, o);
      };
    });
    // camera cận (chỉ dev): ghi đè pose của Director để thấy rõ pose khi camera toàn cảnh quá xa. side = từ phía nam nhìn ngang người, front = nhìn thẳng mặt (hero quay +x), top = trên xuống (như camera top-down)
    const cam = opt('--cam', '');
    if (cam) {
      const preset = { side: { yaw: Math.PI, pitch: 0.22, dist: 5.5 }, front: { yaw: Math.PI / 2, pitch: 0.22, dist: 5.5 }, top: { yaw: Math.PI, pitch: 1.3, dist: 9 } }[cam as 'side' | 'front' | 'top'];
      if (!preset) throw new Error(`--cam ${cam}: chỉ side|front|top`);
      const o = { yaw: num('--yaw', preset.yaw), pitch: num('--pitch', preset.pitch), dist: num('--dist', preset.dist), ty: num('--ty', 1.0) };
      await pg.evaluate((c) => {
        const d = (window as unknown as { __idle: { director: Record<string, any> } }).__idle.director;
        const orig = d.update.bind(d);
        d.update = (dt: number, subs: Array<{ x: number; z: number; w: number }>) => {
          const base = orig(dt, subs);
          const me = subs.find((x) => x.w === 2) ?? subs[0];
          return me ? { ...base, tx: me.x, ty: c.ty, tz: me.z, dist: c.dist, yaw: c.yaw, pitch: c.pitch, fov: 30 } : base;
        };
      }, o);
      await pg.waitForTimeout(800);
    }
    // cận cảnh kiếm (chỉ dev): --show sword dựng một bản sao kiếm đang cầm (Long Uyên hoặc jian) nằm ngang trước camera, cách nhân vật 3 m, camera nhìn thẳng mặt lưỡi
    if (opt('--show', '') === 'sword') {
      const ok = await pg.evaluate((dist) => {
        const g = window.__game as unknown as Record<string, any>;
        const m = g?.ents?.players?.get(g.sid)?.model;
        const lu = m?.longUyen;
        const src = lu?.root ?? null;
        if (!src) return 'không có kiếm Long Uyên';
        const c = src.clone();
        c.scale.setScalar(1);
        // bản sao không được nhân vật cập nhật: hiện đủ hào quang + hạt
        c.traverse((o: any) => {
          o.visible = true;
          if (o.isMesh) o.userData.luFade = 1;
        });
        const p = m.root.position;
        c.position.set(p.x + 3, 1.2, p.z);
        g.scene.add(c);
        const d = (window as unknown as { __idle: { director: Record<string, any> } }).__idle.director;
        const orig = d.update.bind(d);
        const tx = c.position.x;
        const tz = c.position.z;
        d.update = (dt: number, subs: unknown) => ({ ...orig(dt, subs), tx, ty: 1.2, tz, dist, yaw: Math.PI, pitch: 0.05, fov: 30 });
        (window as unknown as { __showSword: unknown }).__showSword = c;
        return 'ok';
      }, num('--dist', 1.3));
      await pg.waitForTimeout(2500);
      // camera đã yên: xoay bản sao cho mặt lưỡi (+Z) nhìn camera, mũi sang phải; đặt hai cờ để tiện chụp thái cực và hào quang
      await pg.evaluate((dist) => {
        const g = window.__game as unknown as Record<string, any>;
        const c = (window as unknown as { __showSword: any }).__showSword;
        if (!c) return;
        // đặt trước camera theo hướng nhìn (toạ độ đạo diễn là hệ sân khấu, không chắc trùng thế giới)
        const cam = g.camera;
        const fwd = cam.getWorldDirection(c.position.clone());
        c.position.copy(cam.position).addScaledVector(fwd, dist);
        c.lookAt(cam.position);
        c.rotateZ(-Math.PI / 2);
        c.translateY(-0.45);
        c.updateMatrixWorld(true);
      }, num('--dist', 1.3) + 0.3);
      console.log('[ktstage] cận kiếm:', ok);
    }
    // gọi thẳng một clip của model (khi lab không có sự kiện đó): --play react_stun[:rate] | --knock 1 (hất ngã rồi đứng dậy)
    const play = opt('--play', '');
    const knock = opt('--knock', '0') === '1';
    if (play || knock) {
      const res = await pg.evaluate(
        ([pl, kn]) => {
          const g = window.__game as unknown as Record<string, any>;
          const m = g?.ents?.players?.get(g.sid)?.model;
          if (!m) return 'không có model';
          if (kn) {
            m.knockdown?.();
            return 'knockdown';
          }
          const [name, rate] = pl.split(':');
          return `playClip ${name}: ${m.playClip?.(name, rate ? Number(rate) : 1)}`;
        },
        [play, knock] as const,
      );
      console.log('[ktstage] gọi tay:', res);
    }
    // làm chậm lớp hình (`eng.timeScale` của Diễn Võ: sân khấu, VFX, hạt, animation cùng chậm) để chụp đủ pha của VFX ngắn: --slow 0.25
    const slow = num('--slow', 1);
    if (slow !== 1) await pg.evaluate((s) => void ((window.__game as unknown as { timeScale: number }).timeScale = s), slow);
    const t0 = Date.now();
    let i = 0;
    const crop = num('--crop', 0);
    while (Date.now() - t0 < secs * 1000) {
      let clip: { x: number; y: number; width: number; height: number } | undefined;
      if (crop > 0) {
        // cắt quanh nhân vật: chiếu vị trí gốc model lên màn hình (camera idle thật)
        const pt = await pg.evaluate(() => {
          const g = window.__game as unknown as Record<string, any>;
          const m = g?.ents?.players?.get(g.sid)?.model;
          if (!m) return null;
          const v = m.root.position.clone();
          v.y += 0.9;
          v.project(g.camera);
          return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
        });
        if (pt) {
          const cw = Math.min(crop, w);
          const ch = Math.min(Math.round(crop * 0.8), h);
          clip = { x: Math.max(0, Math.min(w - cw, Math.round(pt.x - cw / 2))), y: Math.max(0, Math.min(h - ch, Math.round(pt.y - ch / 2))), width: cw, height: ch };
        }
      }
      await pg.screenshot({ path: `${r.out}/${tag}-${String(i).padStart(3, '0')}.png`, ...(clip ? { clip } : {}) });
      i++;
    }
    console.log(`[ktstage] ${i} khung / ${secs}s`);
    const calls = await pg.evaluate(() => (window as unknown as { __ktCalls?: string[] }).__ktCalls ?? []);
    const count = new Map<string, number>();
    for (const c of calls) count.set(c, (count.get(c) ?? 0) + 1);
    console.log('[ktstage] gọi clip:', JSON.stringify([...count.entries()]));
    if (opt('--cpu', '0') === '1') {
      const st = await pg.evaluate(() => {
        const g = window.__game as unknown as { perf?: () => unknown; info?: () => unknown };
        return JSON.stringify(g.info?.() ?? null).slice(0, 400);
      });
      console.log('[info]', st);
    }
    await pg.close();
  },
} satisfies Scenario;
