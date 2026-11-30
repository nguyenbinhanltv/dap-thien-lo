// Kịch bản chơi thử vòng QA: node tools/qa/play.mjs --out <dir> [--query fxsh=0] [--only a,b]
import fs from 'node:fs';
import { chromium, open, shot, gm, buttons, log } from './idleqa.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const OUT = arg('out', (process.env.QA_OUT ?? 'idleqa-out'));
const ONLY = arg('only', '').split(',').filter(Boolean);
const results = [];
const RES = arg('res','play3');
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const uniq = () => 'q' + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4);

async function shots(pg, name) {
  await shot(pg, name, 'd');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(500);
  const over = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await shot(pg, name, 'm');
  await pg.setViewportSize({ width: 1280, height: 720 }); await pg.waitForTimeout(300);
  return over;
}
async function step(pg, name, fn) {
  if (ONLY.length && !ONLY.some((o) => name.startsWith(o))) return;
  const e0 = log.errors.length; let ok = true, note = '';
  try { note = (await fn()) ?? ''; } catch (e) { ok = false; note = String(e.message).split('\n')[0].slice(0, 200); }
  let over = 0; try { over = await shots(pg, name.replace(/\W+/g, '_')); } catch {}
  if (over > 1) note += ` [tràn ngang mobile ${over}px]`;
  const errs = log.errors.slice(e0);
  results.push({ name, ok, note, errs });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${note}${errs.length ? ' ERR:' + errs.length : ''}`);
}
const tab = (pg, t) => pg.getByRole('button', { name: new RegExp('^' + t) }).first().click();
const tid = (pg, id) => pg.getByTestId(id).first();
const txt = (pg) => pg.evaluate(() => document.body.innerText);
const state = (pg) => pg.evaluate(() => window.__idleView?.() ?? null).catch(() => null);

async function newChar(path, view = 'd', extra) {
  const br = await chromium.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  const { pg } = await open(br, view, uniq(), extra);
  await pg.getByTestId('idle-path-' + path).click(); await pg.getByTestId('idle-path-go').click();
  await pg.waitForTimeout(2000);
  return pg;
}
async function closePanel(pg) { await pg.getByRole('button', { name: /Về trận|Đóng/ }).first().click({ timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(300); }



const A = await newChar('kiem_tu');
await gm(A, 'level', 40); await gm(A, 'gold', 3000000);
await A.waitForTimeout(1500);
await step(A, '50 vượt Ải Chủ đầu (chờ Tầng 10)', async () => {
  await closePanel(A);
  await A.getByRole('button',{name:'×4'}).click().catch(()=>{});
  for (let i = 0; i < 150; i++) { const dis = await tid(A, 'idle-hud-boss').isDisabled().catch(() => true); if (!dis) break; await A.waitForTimeout(10000); }
  const stageTxt = (await txt(A)).match(/Tầng \d+/g)?.slice(0, 3).join(',');
  await tid(A, 'idle-hud-boss').click({ timeout: 3000 });
  await A.waitForTimeout(500);
  for (let i = 0; i < 60; i++) { if (await tid(A, 'idle-hud-result').isVisible().catch(() => false)) break; await A.waitForTimeout(2000); }
  return stageTxt + ' / ' + ((await tid(A, 'idle-hud-result').textContent().catch(() => '')) ?? '').slice(0, 100);
});
await A.waitForTimeout(3000); await closePanel(A);
await step(A, '51 Bảo Các mở sau Ải Chủ', async () => { await tab(A, 'Bảo Các'); await A.waitForTimeout(1000); return ((await tid(A, 'idle-shop').textContent().catch(() => '')) ?? '').slice(0, 200); });
await step(A, '52 Bảo Các: Gói Đạo Hữu Mới nhận 1 lần', async () => { await tid(A, 'idle-shop-claim').click(); await A.waitForTimeout(1200); const again = await tid(A, 'idle-shop-claim').isVisible().catch(() => false); return 'nút còn=' + again; });
await step(A, '53 Bảo Các: mua Hằng Ngày', async () => { const bs = await A.locator('[data-testid^=idle-buy-]').all(); let n = 0; for (const b of bs.slice(0, 3)) { if (await b.isEnabled()) { await b.click(); n++; await A.waitForTimeout(700); } } return `${bs.length} ô, mua ${n}`; });
await step(A, '54 Bảo Các: Đổi Khoáng', async () => { await tid(A, 'idle-shop-exchange').click({ timeout: 3000 }); await A.waitForTimeout(1000); });
await step(A, '55 Luyện Đan Phòng sau Ải Chủ', async () => { await tab(A, 'Luyện Bảo'); await tid(A, 'idle-alch-open').click(); await A.waitForTimeout(800); return ((await tid(A, 'idle-alch').textContent()).slice(0, 150)); });
await step(A, '56 Luyện Đan: nấu', async () => { const rs = await A.locator('[data-testid^=idle-alch-start-]').all(); if (!rs.length) throw new Error('không có nút nấu'); await rs[0].click(); await A.waitForTimeout(1500); return rs.length + ' công thức'; });
await step(A, '57 Luyện Đan: nhận đan / chọn trước Ải Chủ', async () => { const cl = await A.locator('[data-testid^=idle-alch-claim-]').all(); for (const c of cl) await c.click({ timeout: 1500 }).catch(() => {}); await tid(A, 'idle-alch-back').click().catch(() => {}); await tab(A, 'Thiên Thử'); await A.waitForTimeout(600); return 'claim buttons=' + cl.length; });
await step(A, '58 Linh Bạn (cấp 40): nhận + nâng', async () => { await closePanel(A); await tab(A, 'Tu Luyện'); await tid(A, 'idle-cult-comp').click(); await A.waitForTimeout(800); const sets = await A.locator('[data-testid^=idle-comp-up-]').all(); for (const u of sets) await u.click({ timeout: 1500 }).catch(() => {}); await A.waitForTimeout(800); return sets.length + ' linh bạn'; });
await step(A, '59 Tông Môn: khiêu chiến', async () => { await tab(A, 'Thiên Thử'); await tid(A, 'idle-ch-sect').click(); await A.waitForTimeout(800); await A.getByRole('button', { name: /^Khiêu Chiến/ }).first().click({ timeout: 3000 }); await A.waitForTimeout(8000); });
await step(A, '61 Tặng Lễ: danh sách đạo hữu', async () => { await closePanel(A); await tab(A, 'Bảo Các'); await A.waitForTimeout(1200); const fr = await A.locator('[data-testid^=idle-friend-]').count(); return fr + ' đạo hữu'; });
await step(A, '62 Tặng Lễ: tặng', async () => { const b = A.locator('[data-testid^=idle-gift-send-]').first(); await b.click({ timeout: 3000 }); await A.waitForTimeout(1500); return ((await tid(A, 'idle-gift').textContent()) ?? '').slice(0, 120); });
fs.writeFileSync(OUT + '/' + RES + '-results.json', JSON.stringify(results, null, 1));
fs.writeFileSync(OUT + '/' + RES + '-errors.txt', log.errors.join('\n'));
console.log('DONE');
await browser.close();
