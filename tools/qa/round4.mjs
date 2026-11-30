// Vòng QA tập trung: GM stage/boss, Bảo Các, Đan Phòng, Linh Bạn, Tặng Lễ, rớt mạng thật. Chrome GPU thật.
//   QA_OUT=<thư mục> DB_FILE=<db của server cổng 2777> node tools/qa/round2.mjs
import fs from 'node:fs';
import { execSync, spawn } from 'node:child_process';
import { chromium, open, shot, gm, log } from './idleqa.mjs';

const OUT = process.env.QA_OUT ?? 'idleqa-out';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'] });
const uniq = () => 'q' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4);
const tab = (pg, t) => pg.getByRole('button', { name: new RegExp('^' + t) }).first().click();
const tid = (pg, id) => pg.getByTestId(id).first();
const txt = (pg) => pg.evaluate(() => document.body.innerText);
async function closePanel(pg) { await pg.getByRole('button', { name: /Về trận|Đóng/ }).first().click({ timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(300); }
async function shots(pg, name) {
  await shot(pg, name, 'd');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(500);
  const over = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await shot(pg, name, 'm');
  await pg.setViewportSize({ width: 1280, height: 720 }); await pg.waitForTimeout(300);
  return over;
}
async function step(pg, name, fn) {
  const e0 = log.errors.length; let ok = true, note = '';
  try { note = (await fn()) ?? ''; } catch (e) { ok = false; note = String(e.message).split('\n')[0].slice(0, 200); }
  let over = 0; try { over = await shots(pg, name.replace(/\W+/g, '_')); } catch { /* trang đã đóng */ }
  if (over > 1) note += ` [tràn ngang mobile ${over}px]`;
  const errs = log.errors.slice(e0);
  results.push({ name, ok, note, errs });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${note}${errs.length ? ' ERR:' + errs.length : ''}`);
}

const { pg } = await open(browser, 'd', uniq());
await pg.getByTestId('idle-path-kiem_tu').click({ noWaitAfter: true }); await pg.getByTestId('idle-path-go').click({ noWaitAfter: true }); await pg.waitForTimeout(2000);
await gm(pg, 'level', 40); await gm(pg, 'gold', 3000000);
const t0 = Date.now();
await step(pg, '90 GM boss hạ Ải Chủ đầu tức thì', async () => { const r = await pg.evaluate(() => window.__idleGm('boss', 0, 'ac_nk_1')); await pg.waitForTimeout(1500); return JSON.stringify(r).slice(0, 80) + ` ${Date.now() - t0}ms`; });
for (const h of ['hb_thanh_diep_thao','hb_ngoc_tuy_chi','hb_tu_ha_lien_tam']) await pg.evaluate((h) => window.__idleGm('herb', 20, h), h);
await pg.evaluate(() => window.__idleGm('friend', 0, 'ban_thu'));
await step(pg, '91 GM stage nhảy Tầng', async () => { const r = await pg.evaluate(() => window.__idleGm('stage', 5, 'ai_nk_1')); await pg.waitForTimeout(800); return JSON.stringify(r).slice(0, 80); });
await step(pg, '92 Nhật Khóa panel (V1)', async () => { await tid(pg, 'idle-quest-open').click(); await pg.waitForTimeout(800); });
await closePanel(pg);
await step(pg, '93 Bảo Các nhận Gói + mua (V2)', async () => {
  await tab(pg, 'Bảo Các'); await pg.waitForTimeout(1000);
  await tid(pg, 'idle-shop-claim').click({ timeout: 4000 }).catch(() => {});
  const bs = await pg.locator('[data-testid^=idle-buy-]').all(); let n = 0;
  for (const b of bs.slice(0, 3)) { if (await b.isEnabled()) { await b.click(); n++; await pg.waitForTimeout(700); } }
  const over = await pg.evaluate(() => { const p = document.querySelector('[data-testid=idle-shop]'); if (!p) return -1; const pr = p.getBoundingClientRect(); return [...p.querySelectorAll('[data-testid^=idle-shop-]')].filter((c) => c.getBoundingClientRect().right > pr.right + 1).length; });
  return `mua ${n}/${bs.length}, thẻ tràn phải=${over}`;
});
await step(pg, '94 Tặng Lễ: đạo hữu thử + tặng', async () => { await pg.waitForTimeout(1500); await tid(pg, 'idle-gift').scrollIntoViewIfNeeded().catch(() => {}); const n = await pg.locator('[data-testid^=idle-friend-], [data-testid=idle-gift] [class*=gp-row]').count(); const b = pg.locator('[data-testid^=idle-gift-send-]').first(); let sent = 'không có nút'; if (await b.count()) { sent = (await b.isEnabled()) ? 'bấm' : 'nút khóa (cần Tín Vật?)'; if (await b.isEnabled()) { await b.click(); await pg.waitForTimeout(1200); } } return `${n} đạo hữu, tặng: ${sent}`; });
await closePanel(pg);
await step(pg, '95 Luyện Đan Bắt Đầu', async () => {
  await tab(pg, 'Luyện Bảo'); await tid(pg, 'idle-alch-open').click(); await pg.waitForTimeout(800);
  const rs = await pg.locator('[data-testid^=idle-alch-start-]').all(); let done = 0;
  for (const r of rs) { if (await r.isEnabled()) { await r.click(); await pg.waitForTimeout(1200); done++; break; } }
  if (!done) throw new Error('không có công thức nào bấm được dù đã cấp dược liệu');
  await pg.waitForTimeout(1500);
  return `${rs.length} công thức, bắt đầu ${done}; ` + ((await tid(pg, 'idle-alch').textContent()) ?? '').replace(/\s+/g, ' ').slice(0, 90);
});
await step(pg, '96 Linh Bạn nhận + nâng', async () => {
  await tid(pg, 'idle-alch-back').click().catch(() => {}); await closePanel(pg); await tab(pg, 'Tu Luyện'); await tid(pg, 'idle-cult-comp').click(); await pg.waitForTimeout(800);
  const cl = await pg.locator('[data-testid^=idle-comp-claim-]').all(); for (const c of cl) await c.click({ timeout: 2000 }).catch(() => {});
  await pg.waitForTimeout(1200);
  const up = await pg.locator('[data-testid^=idle-comp-up-]').all(); let u = 0;
  for (const c of up) { if (await c.isEnabled()) { await c.click({ timeout: 2000 }).catch(() => {}); u++; await pg.waitForTimeout(600); } }
  return `claim ${cl.length}, up ${u}/${up.length}`;
});
await step(pg, '97 Thiết Lập (cut-in)', async () => { await closePanel(pg); await pg.getByRole('button', { name: 'Thiết Lập' }).click(); await pg.waitForTimeout(800); return /cut-?in|Cut-?in/.test(await txt(pg)) ? 'có mục cut-in' : 'không thấy chữ cut-in'; });
await closePanel(pg);
await step(pg, '98 Tông Môn khiêu chiến', async () => { await tab(pg, 'Thiên Thử'); await tid(pg, 'idle-ch-sect').click(); await pg.waitForTimeout(800); await pg.getByRole('button', { name: /^Khiêu Chiến/ }).first().click({ timeout: 4000 }); await pg.waitForTimeout(8000); });
await step(pg, '99 Luận Đạo Đài', async () => { await closePanel(pg); await tab(pg, 'Thiên Thử'); await tid(pg, 'idle-ch-arena').click(); await pg.waitForTimeout(1500); return ((await tid(pg, 'idle-arena').textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ').slice(0, 90); });
await closePanel(pg);
await pg.waitForTimeout(1500);
const pid = execSync('netstat -ano').toString().split('\n').filter((l) => l.includes('LISTENING') && /:2777\s/.test(l)).map((l) => l.trim().split(/\s+/).pop())[0];
execSync(`taskkill /PID ${pid} /T /F`);
await step(pg, '100 server chết: biểu ngữ', async () => { await pg.waitForTimeout(3500); return 'link=' + (await tid(pg, 'idle-link').isVisible().catch(() => false)); });
spawn('pnpm', ['--filter', '@dtl/server', 'dev'], { shell: true, detached: true, stdio: 'ignore', env: { ...process.env, AUTH_DEV_BYPASS: '1', IDLE_DEV_GM: '1', PORT: '2777', DB_FILE: process.env.DB_FILE ?? 'qa.db', RATE_LIMIT_EXEMPT: 'loopback' } }).unref();
for (let i = 0; i < 30; i++) { try { const r = await fetch('http://localhost:2777/health'); if (r.ok) break; } catch { /* chưa lên */ } await new Promise((r) => setTimeout(r, 2000)); }
await step(pg, '101 server dựng lại: tự nối lại', async () => { await pg.waitForTimeout(25000); if (!(await tid(pg, 'idle-shell').isVisible().catch(() => false))) throw new Error('không tự vào lại: ' + (await txt(pg)).replace(/\s+/g, ' ').slice(0, 80)); });
await step(pg, '102 bấm Thử lại', async () => { const b = pg.getByRole('button', { name: 'Thử lại' }); if (!(await b.isVisible().catch(() => false))) return 'không có nút (đã tự nối)'; await b.click(); await pg.waitForTimeout(15000); if (!(await tid(pg, 'idle-shell').isVisible().catch(() => false))) throw new Error('Thử lại không vào được'); });
fs.writeFileSync(OUT + '/round4-results.json', JSON.stringify(results, null, 1));
fs.writeFileSync(OUT + '/round4-errors.txt', log.errors.join('\n'));
console.log('DONE');
await browser.close();
