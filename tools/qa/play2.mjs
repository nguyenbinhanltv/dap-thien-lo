// Kịch bản chơi thử vòng QA: node tools/qa/play.mjs --out <dir> [--query fxsh=0] [--only a,b]
import fs from 'node:fs';
import { chromium, open, shot, gm, buttons, log } from './idleqa.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const OUT = arg('out', (process.env.QA_OUT ?? 'idleqa-out'));
const ONLY = arg('only', '').split(',').filter(Boolean);
const results = [];
const RES = arg('res','play2');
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
  const { pg } = await open(browser, view, uniq(), extra);
  await pg.getByTestId('idle-path-' + path).click(); await pg.getByTestId('idle-path-go').click();
  await pg.waitForTimeout(2000);
  return pg;
}
async function closePanel(pg) { await pg.getByRole('button', { name: /Về trận|Đóng/ }).first().click({ timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(300); }


const PATHS = ['kiem_tu','the_tu','dan_su','hon_tu','dao_tu','co_than','co_tu','loi_tu','cam_che_su'];
// ───── 2. Chín hướng tu + chiến đấu + chiêu
for (const p of PATHS) {
  const pg = await newChar(p);
  await gm(pg, 'level', 20); await gm(pg, 'gold', 100000);
  await step(pg, `20 hướng ${p}: sân khấu 12s`, async () => { await pg.waitForTimeout(12000); const t = await txt(pg); if (!t.includes('Lực chiến')) throw new Error('mất HUD'); return t.match(/Lực chiến [\d.,k]+/)?.[0]; });
  await pg.context().close();
}
// ───── 3. Tuyệt Thức Kiếm Tu (cấp 30)
{
  const pg = await newChar('kiem_tu');
  await gm(pg, 'level', 29); await pg.waitForTimeout(1000);
  await step(pg, '30 Tuyệt Thức khóa ở cấp 29', async () => { await tab(pg, 'Tu Luyện'); await tid(pg, 'idle-cult-path').click(); await pg.waitForTimeout(500); const dis = await tid(pg, 'idle-special-take').isDisabled(); if (!dis) throw new Error('nút Tuyệt Thức mở ở cấp 29'); });
  await gm(pg, 'level', 30); await pg.waitForTimeout(1200);
  await step(pg, '31 Tuyệt Thức nhận ở cấp 30', async () => { await tid(pg, 'idle-special-take').click(); await pg.waitForTimeout(2500); return (await tid(pg, 'idle-special-path').textContent().catch(() => '')).slice(0, 80); });
  await step(pg, '32 Tuyệt Thức: sân khấu chiến đấu', async () => { await closePanel(pg); await pg.waitForTimeout(8000); });
  await pg.context().close();
}
// ───── 4. P7 trên một tài khoản
const pg = await newChar('kiem_tu');
await gm(pg, 'level', 30); await gm(pg, 'gold', 2000000); await pg.waitForTimeout(1200);
await step(pg, '40 Nhật Khóa / Mốc Thưởng', async () => { await closePanel(pg); await tid(pg, 'idle-quest-open').click(); await pg.waitForTimeout(800); const t = await txt(pg); await pg.getByRole('button', { name: /Nhận|rương/i }).first().click({ timeout: 1500 }).catch(() => {}); return ''; });
await step(pg, '41 Nhật Khóa: nhận rương', async () => { const chests = await pg.locator('[data-testid^=idle-quest-chest-]').all(); let n = 0; for (const c of chests) { if (await c.isEnabled().catch(() => false)) { await c.click({ timeout: 1500 }).catch(() => {}); n++; } } return `${chests.length} rương, bấm ${n}`; });
await step(pg, '42 Luyện Đan Phòng mở', async () => { await closePanel(pg); await tab(pg, 'Luyện Bảo'); await tid(pg, 'idle-alch-open').click(); await pg.waitForTimeout(800); return (await tid(pg, 'idle-alch').textContent()).slice(0, 100); });
await step(pg, '43 Luyện Đan: nấu 1 đan', async () => { const rs = await pg.locator('[data-testid^=idle-alch-start-]').all(); if (!rs.length) throw new Error('không có nút nấu'); await rs[0].click(); await pg.waitForTimeout(1500); return `${rs.length} công thức`; });
await step(pg, '44 Linh Bạn (cấp 30)', async () => { await tid(pg, 'idle-alch-back').click().catch(() => {}); await tab(pg, 'Tu Luyện'); await tid(pg, 'idle-cult-comp').click(); await pg.waitForTimeout(800); const ups = await pg.locator('[data-testid^=idle-comp-up-]').all(); for (const u of ups.slice(0, 1)) await u.click({ timeout: 1500 }).catch(() => {}); await pg.waitForTimeout(800); return `${ups.length} linh bạn`; });
await step(pg, '45 Tông Môn Ải Chủ', async () => { await tab(pg, 'Thiên Thử'); await tid(pg, 'idle-ch-sect').click(); await pg.waitForTimeout(1000); return (await tid(pg, 'idle-sect').textContent().catch(() => '')).slice(0, 120); });
await step(pg, '46 Công Trạng Bảng (Tông Môn)', async () => { await tid(pg, 'idle-sect-board-toggle').click(); await pg.waitForTimeout(800); });
await step(pg, '47 Thiên Thử: Ải Chủ rồi Khoáng Cảnh khóa', async () => { await tid(pg, 'idle-ch-ore').click({ timeout: 1500 }).catch(() => {}); });
await step(pg, '48 Tặng Lễ', async () => { await closePanel(pg); await pg.getByRole('button', { name: /Tặng Lễ|Đạo Hữu/ }).first().click({ timeout: 2500 }).catch(() => { throw new Error('không thấy lối vào Tặng Lễ'); }); await pg.waitForTimeout(800); });
await step(pg, '49 Bảo Các (sau Ải Chủ đầu)', async () => { await closePanel(pg); const dis = await pg.getByRole('button', { name: /^Bảo Các/ }).first().isDisabled().catch(() => null); return 'nút bị khóa=' + dis; });
fs.writeFileSync(OUT + '/' + RES + '-results.json', JSON.stringify(results, null, 1));
fs.writeFileSync(OUT + '/' + RES + '-errors.txt', log.errors.join('\n'));
console.log('DONE');
await browser.close();
