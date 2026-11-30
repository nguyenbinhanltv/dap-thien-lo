// Vòng QA phần cuối: ngoại tuyến, rớt mạng, so VFX theo cờ, đo khung. node tools/qa/perf.mjs (đo khung Chrome GPU thật)
import fs from 'node:fs';
import { chromium, open, shot, gm, log } from './idleqa.mjs';
const OUT = process.env.QA_OUT ?? 'idleqa-out';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
const res = [];
const note = (n, ok, d = '') => { res.push({ n, ok, d }); console.log(ok ? 'OK  ' : 'FAIL', n, d); };
const uniq = () => 'q' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4);
async function start(br, path, name, extra) {
  const { ctx, pg } = await open(br, 'd', name, extra);
  if (await pg.getByTestId('idle-path-' + path).isVisible().catch(() => false)) { await pg.getByTestId('idle-path-' + path).click(); await pg.getByTestId('idle-path-go').click(); await pg.waitForTimeout(2000); }
  return { ctx, pg };
}
// 4. Đo khung NOVSYNC ở sân khấu đông quái (cấp 30, x1)
{
  const br = await chromium.launch({ channel: 'chrome', headless: true, args: ARGS });
  const { pg } = await start(br, 'kiem_tu', uniq(), 'debug=1');
  await gm(pg, 'level', 40); await pg.waitForTimeout(10000);
  const m = await pg.evaluate(() => new Promise((resolve) => {
    const ts = []; let last = performance.now(); const t0 = last;
    const tick = () => { const n = performance.now(); ts.push(n - last); last = n; if (n - t0 < 20000) requestAnimationFrame(tick); else resolve(ts); };
    requestAnimationFrame(tick);
  }));
  const info = await pg.evaluate(() => window.__game?.info?.() ?? null);
  const mem = await pg.evaluate(() => ({ heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) }));
  m.sort((a, b) => a - b);
  const avg = m.reduce((a, b) => a + b, 0) / m.length, p95 = m[Math.floor(m.length * 0.95)], p99 = m[Math.floor(m.length * 0.99)];
  note('90 đo khung NOVSYNC 20s (Chrome + GPU thật nếu có)', true, JSON.stringify({ frames: m.length, avgMs: +avg.toFixed(1), p95Ms: +p95.toFixed(1), p99Ms: +p99.toFixed(1), info, mem }));
  await br.close();
}
fs.writeFileSync(OUT + '/perf-results.json', JSON.stringify(res, null, 1));
console.log('DONE');
