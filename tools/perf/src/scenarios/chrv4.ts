// Nhân vật v4 (Tripo, `?chr=v4`): ảnh nam/nữ trong Sandbox (Diễn Võ Trường): đứng, chạy, đòn thường 1-2-3, chiêu, né, ngự kiếm, thiền.
//   pnpm shots chrv4 --out <thư mục> [--query style=thuymac] [--g m,f] [--only idle,perf,run,atk,cast,dodge,fly,med,turn,panel] [--view 720p|1080p]
// Luôn tắt tiếng. Không cần perf.lock (chỉ chụp ảnh).
import { opt } from '../lib/env';
import { gm, perfSample, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { snap } from '../lib/shot';
import { sleep } from '../lib/devserver';

export default {
  name: 'chrv4',
  desc: 'Nhân vật v4 Tripo: ảnh nam/nữ trong Sandbox (đứng, chạy, đòn thường, chiêu, né, ngự kiếm, thiền)',
  usage: '[--query style=thuymac] [--g m,f] [--only idle,perf,run,atk,cast,dodge,fly,med,turn,panel] [--view 720p|1080p]',
  async run(r) {
    const [w, h] = opt('--view', '720p') === '1080p' ? [1920, 1080] : [1280, 720];
    const only = opt('--only', 'idle,run,atk,cast,dodge,fly,med').split(',');
    for (const g of opt('--g', 'm,f').split(',')) {
      const { page: pg } = await r.open({
        name: 'V4' + g,
        quality: 'high',
        viewport: [w, h],
        query: { cam: 'iso', quiet: 1 },
        extra: opt('--query', ''),
        look: { g },
        seenIntro: true,
        warnings: true,
      });
      await waitInGame(pg);
      await skipCutscene(pg, 20);
      await gm(pg, 'dvt');
      await waitLevel(pg, 'dien_vo_v2');
      await pg.evaluate(() => window.__game!.labCamSet(9, 40));
      await sleep(2500);
      const tag = `v4-${g}`;
      const press = async (code: string, ms = 120) => {
        await pg.keyboard.down(code);
        await sleep(ms);
        await pg.keyboard.up(code);
      };
      if (only.includes('idle')) await snap(pg, r.out, `${tag}-idle.png`, { wait: 1500 });
      if (only.includes('perf')) {
        // Một mình trong phòng tập: draw call/tam giác của khung vừa vẽ + CPU khung trung bình (`cpuAvg` của HUD, đọc mỗi 0,6 s, lấy trung vị) và đồng hồ `anim`.
        // Dưới Chromium phần mềm số GPU không có nghĩa; CPU ms chỉ để so cùng máy, cùng lượt. Cần perf.lock (ghi file D:/claude-tmp/locks/perf.lock).
        const sample = async (): Promise<unknown> => {
          const c = await pg.evaluate(`(async () => {
            const g = window.__game; const v = [];
            for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 600)); v.push(g.cpuAvg); }
            v.sort((a, b) => a - b);
            const anim = (g.budgetStats || []).find((s) => s.name === 'anim' || s.key === 'anim');
            return { cpuMedian: Math.round(v[4] * 100) / 100, cpuMax: Math.round(v[7] * 100) / 100, anim: anim ? JSON.stringify(anim) : null };
          })()`);
          return { ...(await perfSample(pg)), ...(c as object) };
        };
        const a = await sample();
        await pg.keyboard.down('KeyW');
        await sleep(600);
        const b = await sample();
        await pg.keyboard.up('KeyW');
        console.log(`[chrv4] perf ${tag} idle=${JSON.stringify(a)} run=${JSON.stringify(b)}`);
        await pg.keyboard.down('KeyS');
        await sleep(1800);
        await pg.keyboard.up('KeyS');
      }
      if (only.includes('dbg')) {
        const out = await pg.evaluate(`(() => {
          const g = window.__game; const res = [];
          for (const p of g.ents.players.values()) {
            const m = p.model; const o = {};
            for (const n of ['dtl_sword', 'Spine02', 'Head', 'R_Hand', 'Hip']) {
              const b = m.rig.getObjectByName(n);
              if (!b) { o[n] = null; continue; }
              b.updateWorldMatrix(true, false);
              const e = b.matrixWorld.elements;
              o[n] = [e[12], e[13], e[14]].map((v) => Math.round(v * 1000) / 1000);
            }
            o.parent = m.rig.getObjectByName('dtl_sword') && m.rig.getObjectByName('dtl_sword').parent.name;
            o.rootScale = m.root.scale.toArray();
            const holder = m.inner.children.find((c) => c.children.length === 1 && c.children[0].isMesh && !c.children[0].isSkinnedMesh);
            if (holder) {
              const mesh = holder.children[0];
              mesh.geometry.computeBoundingBox();
              const bb = mesh.geometry.boundingBox;
              o.holder = { matrix: holder.matrix.elements.map((v) => Math.round(v * 1000) / 1000), meshScale: mesh.scale.toArray(), meshPos: mesh.position.toArray(), bb: [bb.min.toArray(), bb.max.toArray()].map((a) => a.map((v) => Math.round(v * 1000) / 1000)) };
            }
            res.push(o);
          }
          return res;
        })()`);
        console.log('[chrv4] dbg', JSON.stringify(out));
      }
      if (only.includes('turn')) {
        for (const [key, nm] of [['KeyD', 'right'], ['KeyS', 'front'], ['KeyA', 'left']] as const) {
          await pg.keyboard.down(key);
          await sleep(500);
          await pg.keyboard.up(key);
          await snap(pg, r.out, `${tag}-turn-${nm}.png`, { wait: 900 });
        }
      }
      if (only.some((k) => ['atk', 'cast'].includes(k))) {
        await gm(pg, 'dummy', 1800);
        await press('Tab', 80);
        await sleep(300);
      }
      if (only.includes('atk')) {
        for (let i = 1; i <= 3; i++) {
          await press('Digit1');
          await snap(pg, r.out, `${tag}-atk${i}.png`, { wait: 260 });
          await sleep(500);
        }
      }
      if (only.includes('cast')) {
        await press('Digit2');
        await snap(pg, r.out, `${tag}-cast.png`, { wait: 350 });
        await sleep(1200);
      }
      if (only.includes('dodge')) {
        await pg.keyboard.down('KeyD');
        await sleep(250);
        await press('Space');
        await snap(pg, r.out, `${tag}-dodge.png`, { wait: 160 });
        await pg.keyboard.up('KeyD');
        await sleep(900);
      }
      if (only.includes('fly')) {
        await press('KeyF', 150);
        await sleep(700);
        await pg.keyboard.down('KeyD');
        await sleep(500);
        await snap(pg, r.out, `${tag}-fly.png`, { wait: 200 });
        await pg.keyboard.up('KeyD');
        await press('KeyF', 150);
        await sleep(800);
      }
      if (only.includes('med')) {
        await press('KeyZ', 150);
        await snap(pg, r.out, `${tag}-meditate.png`, { wait: 3200 });
      }
      if (only.includes('meshes')) {
        // Liệt kê mesh đang vẽ (hiển thị + có hình học), gộp theo tên cha gần nhất có tên: để biết draw call/tam giác đến từ đâu
        const list = await pg.evaluate(`(() => {
          const g = window.__game; const out = {};
          const vis = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
          g.scene.traverse((o) => {
            if (!o.isMesh || !o.geometry || !vis(o)) return;
            const ge = o.geometry; const tris = ge.index ? ge.index.count / 3 : (ge.attributes.position ? ge.attributes.position.count / 3 : 0);
            let key = o.name || o.type; for (let p = o.parent, d = 0; p && d < 6; p = p.parent, d++) if (p.name) { key = p.name + '/' + key; break; }
            const e = out[key] || (out[key] = { n: 0, tris: 0 }); e.n++; e.tris += Math.round(tris * (o.count || 1));
          });
          return Object.entries(out).sort((a, b) => b[1].tris - a[1].tris).slice(0, 40);
        })()`);
        console.log('[chrv4] meshes ' + JSON.stringify(list));
        console.log('[chrv4] hulls ' + (await pg.evaluate(`(() => { const g = window.__game; const h = g.ents.inkHulls; let n = 0; g.scene.traverse((o) => { if (o.userData && o.userData.inkHullMesh) n++; }); return JSON.stringify({ search: location.search, hulls: !!h, keys: h ? Object.keys(h) : null, size: h && h.live ? h.live.size : null, marked: n }); })()`)));
      }
      if (only.includes('panel')) {
        // Bảng Nhân vật (CharPreview3D): nút thứ hai ở góc phải trên của HUD (hình người)
        await pg.mouse.click(w - 121, 38);
        await snap(pg, r.out, `${tag}-panel-tranh.png`, { wait: 1200 });
        await pg.mouse.click(Math.round(w * 0.518), Math.round(h * 0.33)); // tab "3D" của CharPreview3D
        await snap(pg, r.out, `${tag}-panel-3d.png`, { wait: 2500 });
      }
      await pg.context().close();
    }
  },
} satisfies Scenario;
