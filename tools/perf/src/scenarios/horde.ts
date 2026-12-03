// Biển Quái H0 (cổng G1): đo spike vẽ bầy quái bằng VAT + một draw call ở đấu trường Chơi tay của Diễn Võ Trường.
// Mỗi (renderer × khung nhìn × cỡ bầy): draw call, tam giác, CPU `Game.frame()` trung bình/p95 (gồm lái bầy + ghi/tải bộ đệm bản thể), fps, chi phí riêng của bầy,
// thời gian nướng và bộ nhớ VAT; một ảnh mỗi bước, đo khung đen, gom lỗi console. Khung "phone" (390×844, cảm ứng, preset low, LOD 2) đo thêm một lượt
// với CPU bị bóp ×N (CDP `Emulation.setCPUThrottlingRate`) làm số đại diện cho điện thoại tầm trung.
//   pnpm shots horde --out <thư mục> [--renderers webgpu,webgl2] [--views desktop,phone] [--sizes 0,150,300,500,1000] [--mon mon_soi_xam]
//                    [--secs 6] [--style thuymac|goc] [--throttle 4] [--lock 0]
// Ngưỡng G1: desktop 300 con < 150 draw và CPU p95 < 8 ms; phone (preset) 150 con CPU p95 < 12 ms; số bóp CPU là dòng tham khảo. Thoát khác 0 khi có lỗi console,
// khung đen, backend thật khác backend yêu cầu, hoặc trượt ngưỡng. Số ms cần perf.lock (không ai chạy Chromium đo khác cùng lúc); `--lock 0` bỏ qua.
// Luôn tắt tiếng (?mute=1, Chrome --mute-audio). Kết quả ghi ở docs/handbook/horde.md.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright';
import { gameUrl, watchErrors } from '../lib/browser';
import { blackVerdict, frameStats } from '../lib/blackcheck';
import { list, num, opt } from '../lib/env';
import type { Scenario } from '../lib/scenario';
import { sheet, writeJson, type SheetRow } from '../lib/shot';
import { hordeGate, summarize, type HordeRow, type HordeView } from '../lib/horde';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOCK = 'D:/claude-tmp/locks/perf.lock';

const VIEWS: Record<string, HordeView> = {
  desktop: { name: 'desktop', width: 1280, height: 720, dpr: 1, touch: false, quality: 'medium', lod: 1 },
  phone: { name: 'phone', width: 390, height: 844, dpr: 2, touch: true, quality: 'low', lod: 2 },
};

/** Bọc `__game.frame` một lần: ghi [ms, draw, tam giác] mỗi khung khi `rec` bật; đếm rAF để ra fps thật của trang. */
async function installProbe(pg: Page): Promise<void> {
  await pg.evaluate(() => {
    const g = window.__game as unknown as Record<string, any>;
    const P = { rec: false, f: [] as number[][], raf: 0 };
    (window as unknown as { __hp: typeof P }).__hp = P;
    const frame = g.frame;
    g.frame = function (this: unknown) {
      const t0 = performance.now();
      frame.call(g);
      const dt = performance.now() - t0;
      if (P.rec) P.f.push([dt, g.renderer.info.render.drawCalls ?? g.renderer.info.render.calls, g.renderer.info.render.triangles]);
    };
  });
  // chuỗi thô: tsx chèn `__name` cho hàm có tên khai báo trong `evaluate`, trình duyệt không có
  await pg.evaluate('(() => { const P = window.__hp; const t = () => { if (P.rec) P.raf++; requestAnimationFrame(t); }; requestAnimationFrame(t); })()');
}

async function sample(pg: Page, secs: number): Promise<{ f: number[][]; raf: number; crowd: NonNullable<ReturnType<NonNullable<Window['__dienvo']>['crowd']['stats']>> | null }> {
  await pg.evaluate(() => {
    const P = (window as unknown as { __hp: { rec: boolean; f: number[][]; raf: number } }).__hp;
    P.f = [];
    P.raf = 0;
    window.__dienvo!.crowd.resetStats();
    P.rec = true;
  });
  await wait(secs * 1000);
  return pg.evaluate(() => {
    const P = (window as unknown as { __hp: { rec: boolean; f: number[][]; raf: number } }).__hp;
    P.rec = false;
    return { f: P.f, raf: P.raf, crowd: window.__dienvo!.crowd.stats() };
  });
}

export default {
  name: 'horde',
  desc: 'Biển Quái H0 (cổng G1): bầy quái VAT 0/150/300/500/1000 con ở Diễn Võ Chơi tay, WebGPU + WebGL2, desktop + phone; draw/tam giác/CPU/fps, nướng VAT, ảnh + tờ ảnh, report.json/md',
  usage: '[--renderers webgpu,webgl2] [--views desktop,phone] [--sizes 0,150,300,500,1000] [--mon mon_soi_xam] [--secs 6] [--style thuymac|goc] [--throttle 4] [--lock 0]',
  async run(r) {
    const renderers = list('--renderers', 'webgpu,webgl2');
    const views = list('--views', 'desktop,phone').map((v) => VIEWS[v] ?? VIEWS.desktop!);
    const sizes = list('--sizes', '0,150,300,500,1000').map(Number);
    const mon = opt('--mon', 'mon_soi_xam');
    const secs = num('--secs', 6);
    const style = opt('--style', 'thuymac');
    const throttle = num('--throttle', 4);
    const useLock = opt('--lock', '1') !== '0';
    if (useLock) {
      for (let i = 0; fs.existsSync(LOCK); i++) {
        if (i === 0) console.log('  perf.lock đang có: chờ lượt đo khác (tối đa 15 phút)…');
        if (i > 180) throw new Error('perf.lock vẫn còn sau 15 phút');
        await wait(5000);
      }
      fs.mkdirSync(path.dirname(LOCK), { recursive: true });
      fs.writeFileSync(LOCK, `horde ${new Date().toISOString()}`);
    }
    const rows: HordeRow[] = [];
    const shots = new Map<string, Buffer>();
    const bad: string[] = [];
    let gpu = '';
    try {
      for (const renderer of renderers) {
        for (const v of views) {
          const ctx = await r.browser.newContext({
            viewport: { width: v.width, height: v.height },
            deviceScaleFactor: v.dpr,
            ...(v.touch ? { hasTouch: true, isMobile: true } : {}),
          });
          await ctx.addInitScript((q) => {
            localStorage.setItem('dtl.quality', q);
            localStorage.setItem('dtl.qualityLock', '1');
          }, v.quality);
          const pg = await ctx.newPage();
          const errs = watchErrors(pg, { tag: `${renderer}/${v.name}`, into: r.errors });
          const url = gameUrl(
            r.clientPort,
            { dienvo: 1, play: 'action', auto: `horde${Date.now() % 10000}`, style, level: 20, crowdMon: mon, crowdLod: v.lod, ...(v.touch ? { touch: 1 } : {}) },
            { renderer },
          );
          await pg.goto(url, { waitUntil: 'load' });
          await pg.waitForFunction(() => !!window.__dienvo?.act && !!window.__dienvo.crowd, undefined, { timeout: 180_000, polling: 250 });
          await pg.evaluate(() => {
            window.__dienvo!.act!.set({ autopilot: true, immortal: true });
            window.__dienvo!.crowd.setFar(true);
          });
          await wait(4000);
          await installProbe(pg);
          const backend = await pg.evaluate(() => window.__dienvo!.meters().backend.toLowerCase());
          gpu ||= await pg.evaluate(() => {
            const gl = document.createElement('canvas').getContext('webgl2');
            const ext = gl?.getExtension('WEBGL_debug_renderer_info');
            return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
          });
          if (backend !== renderer) bad.push(`${renderer}/${v.name}: backend thật là ${backend}`);
          const cdp = await ctx.newCDPSession(pg);
          for (const n of sizes) {
            const from = errs.length;
            await pg.evaluate((k) => window.__dienvo!.crowd.set(k), n);
            const err = await pg.evaluate(() => window.__dienvo!.crowd.error);
            if (err) bad.push(`${renderer}/${v.name}/${n}: ${err}`);
            await wait(2500);
            const s = await sample(pg, secs);
            // lượt bóp CPU: chỉ khung phone (số đại diện điện thoại tầm trung)
            let slow: ReturnType<typeof summarize> | null = null;
            if (v.touch && throttle > 1) {
              await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
              await wait(1500);
              const t = await sample(pg, secs);
              slow = summarize(t.f, t.raf, secs);
              await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
              await wait(500);
            }
            const file = `${renderer}-${v.name}-${String(n).padStart(4, '0')}.png`;
            const png = await pg.screenshot({ path: path.join(r.out, file) });
            shots.set(`${renderer}/${v.name}/${n}`, png);
            const frame = await frameStats(png);
            const black = blackVerdict(frame);
            if (black) bad.push(`${renderer}/${v.name}/${n}: ${black}`);
            const row: HordeRow = {
              renderer,
              backend,
              view: v.name,
              viewport: `${v.width}x${v.height}`,
              quality: v.quality,
              crowd: n,
              ...summarize(s.f, s.raf, secs),
              throttle: slow ? throttle : 1,
              slowCpuAvgMs: slow?.cpuAvgMs ?? null,
              slowCpuP95Ms: slow?.cpuP95Ms ?? null,
              slowFps: slow?.fps ?? null,
              crowdTickMs: s.crowd ? +s.crowd.tickMs.toFixed(3) : 0,
              lod: s.crowd?.lod ?? v.lod,
              crowdTris: s.crowd ? Math.round(s.crowd.triangles) : 0,
              bakeMs: s.crowd ? +s.crowd.bakeMs.toFixed(1) : null,
              loadMs: s.crowd ? +s.crowd.loadMs.toFixed(1) : null,
              vat: s.crowd ? { ...s.crowd.vat, frames: s.crowd.frames, verts: s.crowd.verts } : null,
              uploadBytes: s.crowd?.uploadBytes ?? 0,
              file,
              lum: frame.lum,
              std: frame.std,
              black,
              errors: errs.slice(from),
            };
            rows.push(row);
            console.log(
              `  ${renderer.padEnd(6)} ${v.name.padEnd(7)} ${String(n).padStart(4)} con  draw ${row.drawMax}  tri ${row.trisMax}  cpu ${row.cpuAvgMs}/${row.cpuP95Ms} ms  fps ${row.fps}` +
                (slow ? `  ×${throttle}: ${row.slowCpuAvgMs}/${row.slowCpuP95Ms} ms fps ${row.slowFps}` : '') +
                `  bầy ${row.crowdTickMs} ms  ${black ?? 'ok'}  lỗi ${row.errors.length}`,
            );
          }
          await ctx.close();
        }
      }
    } finally {
      if (useLock) fs.rmSync(LOCK, { force: true });
    }

    // tờ ảnh: 300 và 1000 con (hoặc hai cỡ lớn nhất đã đo) trên từng renderer × khung nhìn
    const pickSizes = [300, 1000].filter((n) => sizes.includes(n));
    const show = pickSizes.length ? pickSizes : sizes.slice(-2);
    const sheetRows: SheetRow[] = [];
    for (const v of views) {
      const cells = renderers.flatMap((rd) =>
        show.flatMap((n) => {
          const img = shots.get(`${rd}/${v.name}/${n}`);
          const row = rows.find((x) => x.renderer === rd && x.view === v.name && x.crowd === n);
          return img && row ? [{ img, caption: `${rd} · ${n} con · draw ${row.drawMax} · cpu p95 ${row.cpuP95Ms} ms · fps ${row.fps}` }] : [];
        }),
      );
      if (cells.length) sheetRows.push({ label: `${v.name} ${v.width}×${v.height} (preset ${v.quality}, LOD ${v.lod})`, cells });
    }
    if (sheetRows.length) {
      const ctx = await r.browser.newContext();
      for (const row of sheetRows) {
        const v = views.find((x) => row.label.startsWith(x.name))!;
        await sheet(ctx, path.join(r.out, `sheet-${v.name}.jpg`), [row], { cell: v.touch ? 300 : 520, ratio: v.height / v.width, title: `Biển Quái H0: ${mon}, style ${style}` });
      }
      await ctx.close();
    }

    const gate = hordeGate(rows);
    const errors = [...new Set(r.errors)];
    writeJson(r.out, 'report.json', { mon, style, secs, throttle, sizes, gpu, cores: os.cpus().length, cpu: os.cpus()[0]?.model ?? '', rows, gate, errors });
    const md = [
      `# Biển Quái H0: pnpm shots horde (${mon}, style ${style}, ${secs} s mỗi bước)`,
      '',
      `Máy đo: ${os.cpus()[0]?.model ?? '?'} (${os.cpus().length} luồng), GPU ${gpu || '?'}. fps bị khóa theo nhịp màn hình của Chrome headless.`,
      '',
      '| Renderer | Khung | Bầy | Draw (max) | Tam giác (max) | CPU tb (ms) | CPU p95 (ms) | fps | CPU p95 bóp ×' + throttle + ' (ms) | fps bóp | Bầy (ms/khung) |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      ...rows.map(
        (x) =>
          `| ${x.backend} | ${x.view} ${x.viewport} | ${x.crowd} | ${x.drawMax} | ${x.trisMax} | ${x.cpuAvgMs} | ${x.cpuP95Ms} | ${x.fps} | ${x.slowCpuP95Ms ?? ''} | ${x.slowFps ?? ''} | ${x.crowdTickMs} |`,
      ),
      '',
      '## Nướng VAT',
      '',
      ...[...new Map(rows.filter((x) => x.vat).map((x) => [`${x.renderer}/${x.view}`, x])).values()].map(
        (x) =>
          `- ${x.backend} ${x.view}: LOD ${x.lod} (${x.vat!.verts} đỉnh, ${x.crowdTris} tam giác), ${x.vat!.frames} khung, texture ${x.vat!.width}×${x.vat!.height}, ${(x.vat!.bytes / 1048576).toFixed(2)} MB, nướng ${x.bakeMs} ms (nạp + nướng ${x.loadMs} ms)`,
      ),
      '',
      '## Cổng G1',
      '',
      ...gate.map((g) => `- ${g.pass ? 'ĐẠT' : g.info ? 'KHÔNG ĐẠT' : 'TRƯỢT'} ${g.name}: ${g.detail}`),
      '',
      errors.length ? `## Lỗi console (${errors.length})\n\n` + errors.map((e) => `- ${e}`).join('\n') : 'Lỗi console: 0.',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(r.out, 'report.md'), md);
    console.log(md);
    bad.push(...gate.filter((g) => !g.pass && !g.info).map((g) => `G1 trượt ${g.name}: ${g.detail}`));
    if (errors.length) bad.push(`${errors.length} lỗi console`);
    if (bad.length) throw new Error('[horde] ' + bad.join('; '));
  },
} satisfies Scenario;
