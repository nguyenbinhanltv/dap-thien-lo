// Tương thích trình duyệt cho game idle (P8): chạy luồng ?game=idle trên Chromium / Firefox / WebKit (thay Safari thật trên Windows).
//   pnpm exec tsx src/idlebrowsers.ts [--url http://localhost:2567] [--browsers chromium,firefox,webkit] [--out <thư mục>] [--query renderer=webgl2]
// Cần server có AUTH_DEV_BYPASS=1 (đăng nhập thử ?auto=<tên>). Luôn ?mute=1. Ghi lỗi console/pageerror/requestfailed, renderer thực dùng, ảnh từng bước.
import fs from 'node:fs';
import path from 'node:path';
import { chromium, firefox, webkit, type Browser, type Page } from 'playwright';

const arg = (n: string, d: string): string => {
  const i = process.argv.indexOf('--' + n);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : d;
};
const URL_BASE = arg('url', 'http://localhost:2567').replace(/\/$/, '');
const OUT = arg('out', path.join(process.env.TEMP ?? '.', 'idle-browsers'));
const EXTRA = arg('query', '');
const WHICH = arg('browsers', 'chromium,firefox,webkit').split(',');
const LAUNCHERS = { chromium, firefox, webkit } as const;

interface Step {
  name: string;
  ok: boolean;
  note?: string;
}

async function exists(pg: Page, id: string, ms = 20_000): Promise<boolean> {
  try {
    await pg.getByTestId(id).first().waitFor({ state: 'visible', timeout: ms });
    return true;
  } catch {
    return false;
  }
}

async function run(kind: keyof typeof LAUNCHERS): Promise<{ steps: Step[]; errors: string[]; renderer: string }> {
  const args = kind === 'chromium' ? ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : [];
  const browser: Browser = await LAUNCHERS[kind].launch({ headless: true, args });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const pg = await ctx.newPage();
  const errors: string[] = [];
  const steps: Step[] = [];
  pg.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`);
  });
  pg.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 300)}`));
  pg.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ''}`));
  const dir = path.join(OUT, kind);
  fs.mkdirSync(dir, { recursive: true });
  const shot = (n: string) => pg.screenshot({ path: path.join(dir, `${n}.png`) }).catch(() => undefined);
  const name = `bt${kind.slice(0, 2)}${Date.now().toString(36).slice(-4)}`;
  await pg.goto(`${URL_BASE}/?game=idle&mute=1&auto=${name}${EXTRA ? "&" + EXTRA : ""}`, { waitUntil: 'domcontentloaded' });
  const gl = await pg
    .evaluate(() => {
      const c = document.createElement('canvas');
      const g2 = c.getContext('webgl2');
      return { webgl2: !!g2, webgpu: 'gpu' in navigator };
    })
    .catch(() => ({ webgl2: false, webgpu: false }));
  steps.push({ name: 'webgl2 có sẵn', ok: gl.webgl2, note: `webgpu=${gl.webgpu}` });
  const shell = await exists(pg, 'idle-shell', 60_000);
  steps.push({ name: 'vào shell idle', ok: shell });
  await shot('1-shell');
  const picker = await exists(pg, 'idle-pathpick', 15_000);
  steps.push({ name: 'màn chọn hướng tu', ok: picker });
  if (picker) {
    await pg.getByTestId('idle-path-kiem_tu').first().click().catch(() => undefined);
    await shot('2-path');
    await pg.getByTestId('idle-path-go').first().click().catch(() => undefined);
  }
  const hud = await exists(pg, 'idle-hud', 60_000);
  steps.push({ name: 'HUD trận hiện', ok: hud });
  await pg.waitForTimeout(4000);
  await shot('3-battle');
  const canvas = await pg.evaluate(() => {
    const c = document.querySelector('canvas');
    return c ? `${c.width}x${c.height}` : 'không có canvas';
  });
  steps.push({ name: 'canvas', ok: canvas !== 'không có canvas', note: canvas });
  const renderer = await pg
    .evaluate(() => {
      const r = (window as unknown as { __game?: { renderer?: { backend?: { isWebGPUBackend?: boolean } } } }).__game?.renderer;
      return r ? (r.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2') : 'không rõ';
    })
    .catch(() => 'không rõ');
  const tabs: Array<[string, string, string[]]> = [
    ['Nâng cấp', 'panel Nâng cấp', ['idle-upgrade']],
    ['Trang bị', 'panel Trang bị / Pháp Lệnh', ['idle-build']],
    ['Luyện Bảo', 'panel Luyện Bảo', ['idle-forge']],
    ['Thí Luyện', 'panel Thí Luyện (Tháp)', ['idle-tower', 'idle-gated']],
    ['Luận Đạo', 'panel Luận Đạo', ['idle-arena', 'idle-gated']],
  ];
  for (const [tab, label, ids] of tabs) {
    await pg.getByRole('tab', { name: tab }).first().click({ timeout: 5000 }).catch(() => pg.getByText(tab, { exact: true }).first().click({ timeout: 5000 }).catch(() => undefined));
    let ok = false;
    for (const id of ids) ok = ok || (await exists(pg, id, 4000));
    steps.push({ name: label, ok });
    await shot('tab-' + tab.replace(/s+/g, '_'));
  }
  await shot('4-final');
  await browser.close();
  return { steps, errors: [...new Set(errors)], renderer };
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  const report: Record<string, unknown> = {};
  for (const k of WHICH) {
    console.log(`\n== ${k} ==`);
    try {
      const r = await run(k as keyof typeof LAUNCHERS);
      for (const s of r.steps) console.log(`${s.ok ? 'OK ' : 'LỖI'} ${s.name}${s.note ? ' — ' + s.note : ''}`);
      console.log(`renderer: ${r.renderer}; lỗi trình duyệt: ${r.errors.length}`);
      for (const e of r.errors.slice(0, 12)) console.log('  ' + e);
      report[k] = r;
    } catch (e) {
      console.log(`LỖI chạy ${k}: ${String(e).slice(0, 300)}`);
      report[k] = { fatal: String(e) };
    }
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
}
void main();
