// QA tự động game idle: chơi thử theo bước, chụp 1280×720 + 390×844, ghi lỗi console/pageerror/requestfailed.
//   node tools/qa/idleqa.mjs --out <dir> [--base http://localhost:5277] [--query fxsh=0] [--steps a,b]
// Luôn ?mute=1 + --mute-audio. Cần server IDLE_DEV_GM=1 + AUTH_DEV_BYPASS=1.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../perf/package.json', import.meta.url));
export const { chromium } = require('playwright');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const OUT = arg('out', (process.env.QA_OUT ?? 'idleqa-out'));
const BASE = arg('base', 'http://localhost:5277');
const QUERY = arg('query', '');
const ONLY = arg('steps', '').split(',').filter(Boolean);
const NAME = arg('name', 'qa' + Math.random().toString(36).slice(2, 7));
fs.mkdirSync(OUT, { recursive: true });
export const log = { errors: [], steps: [] };
const VIEWS = { d: { width: 1280, height: 720 }, m: { width: 390, height: 844 } };

export async function open(browser, view, name = NAME, extra = QUERY) {
  const ctx = await browser.newContext({ viewport: VIEWS[view] });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(20000);
  const tag = `${name}@${view}`;
  pg.on('console', (m) => { if (m.type() === 'error') log.errors.push(`[${tag}] console: ${m.text().slice(0, 300)}`); });
  pg.on('pageerror', (e) => log.errors.push(`[${tag}] pageerror: ${String(e).slice(0, 300)}`));
  pg.on('requestfailed', (r) => log.errors.push(`[${tag}] requestfailed: ${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ''}`));
  await pg.goto(`${BASE}/?game=idle&gm=1&mute=1&auto=${name}${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded' });
  await pg.getByTestId('idle-shell').first().waitFor({ timeout: 90_000 }).catch(() => log.errors.push(`[${tag}] không vào shell idle`));
  await pg.waitForTimeout(1500);
  return { ctx, pg };
}
export const shot = (pg, n, v) => pg.screenshot({ path: path.join(OUT, `${n}-${v}.png`) }).catch(() => undefined);
export const gm = (pg, ...a) => pg.evaluate((a) => window.__idleGm?.(...a), a);
export async function buttons(pg) {
  return pg.evaluate(() => [...document.querySelectorAll('button,[role=tab]')].filter((b) => b.offsetParent).map((b) => (b.dataset.testid ?? '') + '|' + (b.getAttribute('aria-label') ?? '') + '|' + b.textContent.trim().slice(0, 30)));
}
if (process.argv[1].endsWith('idleqa.mjs')) {
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const { pg } = await open(browser, 'd');
  await shot(pg, '00-start', 'd');
  console.log((await buttons(pg)).join('\n'));
  console.log('body:', (await pg.evaluate(() => document.body.innerText)).slice(0, 800));
  console.log(log.errors.join('\n'));
  await browser.close();
}
