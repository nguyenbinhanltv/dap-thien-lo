// pnpm check:black — kiểm sân khấu idle KHÔNG đen/phẳng ("màn hình đen, HUD vẫn chạy") trên WebGPU và WebGL2, cho từng cảnh idle thật.
//   pnpm check:black [--scenes hanhdao,thiluyen,aichu,thap,pvp|all] [--renderers webgpu,webgl2] [--view 1280x720] [--wait 4] [--style thuymac] [--out <thư mục>]
// Mỗi cặp (cảnh × renderer): mở game (tắt tiếng), chờ sân khấu idle dựng + trận chạy, chờ thêm `--wait` giây, chụp, đo độ sáng/độ lệch chuẩn vùng giữa
// (lib/blackcheck.ts), kiểm backend THẬT đúng như yêu cầu (lùi WebGL2 im lặng là lỗi khi đòi WebGPU) và console sạch. Mã thoát 1 nếu có cặp hỏng.
// Cảnh `?idle=mock` không cần server idle; cảnh `server` dùng server thật (đăng nhập thử). Tự chạy `pnpm dev` ở 2685/5185 (PORT/CLIENT_PORT đổi được) và tắt khi xong.
import fs from 'node:fs';
import path from 'node:path';
import type { Browser } from 'playwright';
import { launchChrome } from './lib/browser';
import { blackVerdict, frameStats, type FrameStats } from './lib/blackcheck';
import { createDevServer } from './lib/devserver';
import { list, num, opt, outDir, ports, size } from './lib/env';
import { openGame } from './lib/game';
import { pickScenes, waitIdleStage } from './lib/idleScenes';

interface Row {
  scene: string;
  renderer: string;
  backend: string;
  stats?: FrameStats;
  draw?: number;
  tris?: number;
  errors: number;
  fail: string | null;
  shot: string;
}

async function one(browser: Browser, out: string, clientPort: number, scene: ReturnType<typeof pickScenes>[number], renderer: string, view: [number, number], style: string, waitS: number): Promise<Row> {
  const errors: string[] = [];
  const row: Row = { scene: scene.id, renderer, backend: '', errors: 0, fail: null, shot: `${scene.id}-${renderer}.png` };
  let g: Awaited<ReturnType<typeof openGame>> | undefined;
  try {
    g = await openGame(browser, { clientPort, name: 'Black', renderer, viewport: view, quality: 'high', seenIntro: true, query: { style }, extra: scene.query, errors });
    await waitIdleStage(g.page);
    await g.page.waitForTimeout(waitS * 1000);
    const buf = await g.page.screenshot({ path: path.join(out, row.shot) });
    const info = await g.page.evaluate(() => {
      const i = window.__game!.info();
      return { backend: String(i.backend).toLowerCase(), draw: i.drawCalls as number, tris: i.triangles as number };
    });
    row.backend = info.backend;
    row.draw = info.draw;
    row.tris = info.tris;
    row.stats = await frameStats(buf);
    const bad = blackVerdict(row.stats);
    if (bad) row.fail = bad;
    else if (renderer === 'webgpu' && !/webgpu/.test(info.backend)) row.fail = `đòi WebGPU nhưng trang dùng ${info.backend} (lùi im lặng)`;
    else if (renderer === 'webgl2' && !/webgl/.test(info.backend)) row.fail = `đòi WebGL2 nhưng trang dùng ${info.backend}`;
  } catch (e) {
    row.fail = (e as Error).message.split('\n')[0] ?? 'lỗi';
    try {
      if (g) await g.page.screenshot({ path: path.join(out, row.shot.replace('.png', '-FAIL.png')) });
    } catch {
      /* trang đã đóng */
    }
  } finally {
    await g?.ctx.close().catch(() => undefined);
  }
  row.errors = new Set(errors).size;
  if (!row.fail && row.errors) row.fail = `${row.errors} lỗi console: ${[...new Set(errors)][0]?.slice(0, 160)}`;
  return row;
}

async function main(): Promise<void> {
  const scenes = pickScenes(opt('--scenes', 'hanhdao,thiluyen,aichu,thap,pvp'));
  const renderers = list('--renderers', 'webgpu,webgl2');
  const view = size('1280x720');
  const style = opt('--style', 'thuymac');
  const waitS = num('--wait', 4);
  const out = outDir('bench/results/black');
  fs.mkdirSync(out, { recursive: true });
  const { port, clientPort } = ports(2685, 5185);
  const dev = createDevServer({ port, clientPort, tag: 'check-black', command: 'pnpm check:black' });
  let browser: Browser | undefined;
  const rows: Row[] = [];
  try {
    await dev.start();
    browser = await launchChrome({ tag: 'check-black' });
    for (const scene of scenes) {
      for (const renderer of renderers) {
        const r = await one(browser, out, clientPort, scene, renderer, view, style, waitS);
        rows.push(r);
        console.log(`[check:black] ${scene.id.padEnd(9)} ${renderer.padEnd(6)} -> ${r.backend || '?'}: ${r.stats ? `sáng ${r.stats.lum}, lệch chuẩn ${r.stats.std}, ${r.draw} draw, ${r.tris} tam giác` : ''} ${r.fail ? `HỎNG: ${r.fail}` : 'đạt'}`);
      }
    }
  } finally {
    await browser?.close().catch(() => undefined);
    dev.stop();
  }
  fs.writeFileSync(path.join(out, 'black.json'), JSON.stringify({ view, style, rows }, null, 1) + '\n');
  const bad = rows.filter((r) => r.fail);
  console.log(`[check:black] ${rows.length - bad.length}/${rows.length} cặp đạt; ảnh ở ${out}`);
  if (bad.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('[check:black] lỗi:', e instanceof Error ? (e.stack ?? e.message) : e);
  process.exitCode = 1;
});
