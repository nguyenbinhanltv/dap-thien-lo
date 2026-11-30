// Ngoại tuyến + rớt mạng (khởi động lại server) + so VFX theo cờ, Chrome GPU thật. node tools/qa/net-vfx.mjs
import fs from 'node:fs';
import { execSync, spawn } from 'node:child_process';
import { chromium, open, shot, gm, log } from './idleqa.mjs';
const OUT = process.env.QA_OUT ?? 'idleqa-out';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'];
const res = [];
const note = (n, ok, d = '') => { res.push({ n, ok, d }); console.log(ok ? 'OK  ' : 'FAIL', n, d); };
const uniq = () => 'q' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4);
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ARGS });
async function start(br, path, name, extra) {
  const { ctx, pg } = await open(br, 'd', name, extra);
  if (await pg.getByTestId('idle-path-' + path).isVisible().catch(() => false)) { await pg.getByTestId('idle-path-' + path).click(); await pg.getByTestId('idle-path-go').click(); await pg.waitForTimeout(2000); }
  return { ctx, pg };
}
{
  const br = await launch();
  const name = uniq();
  let { ctx, pg } = await start(br, 'kiem_tu', name);
  const inShell = await pg.getByTestId('idle-shell').isVisible().catch(() => false);
  note('69 vào shell với Chrome GPU thật', inShell);
  await gm(pg, 'level', 25); await pg.waitForTimeout(20000);
  await ctx.close();
  await new Promise((r) => setTimeout(r, 75000));
  ({ ctx, pg } = await open(br, 'd', name));
  const h = await pg.getByTestId('idle-harvest').isVisible({ timeout: 10000 }).catch(() => false);
  await shot(pg, '70_offline_harvest', 'd');
  note('70 thu hoạch ngoại tuyến sau đóng/mở lại 75s (ngưỡng server 60s)', h, h ? ((await pg.getByTestId('idle-harvest').textContent()) ?? '').replace(/\s+/g, ' ').slice(0, 160) : 'không thấy hộp Thu Hoạch (có thể do ngưỡng tối thiểu)');
  await pg.getByRole('button', { name: /Nhận|Đóng|Xác nhận|Tiếp|Thu/ }).first().click({ timeout: 2000 }).catch(() => {});
  await pg.waitForTimeout(1500);
  // rớt mạng = giết tiến trình server đang nghe 2777 (tsx watch dựng lại)
  const pid = execSync('netstat -ano').toString().split('\n').filter((l) => l.includes('LISTENING') && /:2777\s/.test(l)).map((l) => l.trim().split(/\s+/).pop())[0];
  execSync(`taskkill /PID ${pid} /T /F`);
  await pg.waitForTimeout(3000);
  const banner = await pg.getByTestId('idle-link').isVisible().catch(() => false);
  await shot(pg, '71_net_down', 'd');
  note('71 server chết: hiện biểu ngữ mất kết nối', banner);
  await pg.waitForTimeout(4000);
  spawn('pnpm', ['--filter', '@dtl/server', 'dev'], { shell: true, detached: true, stdio: 'ignore', env: { ...process.env, AUTH_DEV_BYPASS: '1', IDLE_DEV_GM: '1', PORT: '2777', DB_FILE: '' + (process.env.DB_FILE ?? 'qa.db') + '', RATE_LIMIT_EXEMPT: 'loopback' } }).unref();
  for (let i = 0; i < 30; i++) { try { const r = await fetch('http://localhost:2777/health'); if (r.ok) break; } catch {} await new Promise((r) => setTimeout(r, 2000)); }
  await pg.waitForTimeout(25000);
  const stillBanner = await pg.getByTestId('idle-link').isVisible().catch(() => false);
  const shellOk = await pg.getByTestId('idle-shell').isVisible().catch(() => false);
  await shot(pg, '72_net_back', 'd');
  note('72 server dựng lại: tự nối lại và còn trong game', !stillBanner && shellOk, `banner=${stillBanner} shell=${shellOk}`);
  await br.close();
}
for (const [tag, q] of [['mac_dinh', ''], ['fxsh0', 'fxsh=0'], ['fxsh1', 'fxsh=1'], ['tmActor1', 'tmActor=1']]) {
  for (const p of ['kiem_tu', 'loi_tu', 'hon_tu']) {
    const br = await launch();
    try {
      const { pg } = await start(br, p, uniq(), q);
      await gm(pg, 'level', 30); await pg.waitForTimeout(7000);
      await shot(pg, `80_vfx_${tag}_${p}_a`, 'd'); await pg.waitForTimeout(2500); await shot(pg, `80_vfx_${tag}_${p}_b`, 'd');
      note(`80 VFX ${tag} ${p}`, true);
    } catch (e) { note(`80 VFX ${tag} ${p}`, false, String(e.message).slice(0, 100)); }
    await br.close();
  }
}
fs.writeFileSync(OUT + '/net-vfx-results.json', JSON.stringify(res, null, 1));
fs.writeFileSync(OUT + '/net-vfx-errors.txt', log.errors.join('\n'));
console.log('DONE');
