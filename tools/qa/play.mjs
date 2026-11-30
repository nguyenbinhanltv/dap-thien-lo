// Kịch bản chơi thử vòng QA: node tools/qa/play.mjs --out <dir> [--query fxsh=0] [--only a,b]
import fs from 'node:fs';
import { chromium, open, shot, gm, buttons, log } from './idleqa.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const OUT = arg('out', (process.env.QA_OUT ?? 'idleqa-out'));
const ONLY = arg('only', '').split(',').filter(Boolean);
const results = [];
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

// ───── 1. Người mới
const pg = await newChar('kiem_tu');
await step(pg, '01 người mới vào game', async () => (await txt(pg)).includes('Lực chiến') ? '' : Promise.reject(new Error('không thấy HUD')));
await step(pg, '02 tự cày 20s', async () => { await pg.waitForTimeout(20000); return (await txt(pg)).match(/Ải \d+ · T\d+/)?.[0] ?? ''; });
await gm(pg, 'level', 12); await gm(pg, 'gold', 300000); await pg.waitForTimeout(1200);
await step(pg, '03 Tu Luyện: Chỉ Số', async () => { await tab(pg, 'Tu Luyện'); await pg.waitForTimeout(800); });
await step(pg, '04 Kinh Mạch x1/x10/Tối Đa', async () => {
  await tid(pg, 'idle-cult-km').click(); await pg.getByRole('button', { name: '×10' }).click(); await pg.getByRole('button', { name: /Nâng \+/ }).first().click(); await pg.waitForTimeout(500);
  const n1 = await txt(pg); await tid(pg, 'idle-km-max').click(); await pg.waitForTimeout(800);
  return (await tid(pg, 'idle-km-note').textContent().catch(() => '')) ?? '';
});
await step(pg, '05 Trang bị', async () => { await tid(pg, 'idle-cult-gear').click(); await pg.waitForTimeout(600); });
await step(pg, '06 Pháp Lệnh', async () => { await tid(pg, 'idle-cult-tactic').click(); await pg.waitForTimeout(600); });
await step(pg, '07 Hướng Tu (khóa)', async () => { await tid(pg, 'idle-cult-path').click(); await pg.waitForTimeout(600); return (await tid(pg, 'idle-special-path').textContent().catch(() => '')).slice(0, 80); });
await step(pg, '08 Linh Bạn (cấp 12)', async () => { await tid(pg, 'idle-cult-comp').click(); await pg.waitForTimeout(600); });
await step(pg, '09 Luyện Bảo x1 + Tự Luyện', async () => {
  await tab(pg, 'Luyện Bảo'); await pg.waitForTimeout(600);
  for (let i = 0; i < 6; i++) { await tid(pg, 'idle-forge-go').click({ timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(400); }
  await pg.getByRole('button', { name: 'Tự Luyện Bảo' }).click().catch(() => {}); await pg.waitForTimeout(1500);
  return ((await tid(pg, 'idle-forged').textContent().catch(() => '')) ?? '').slice(0, 80);
});
await step(pg, '10 Đồ Phổ Lục', async () => { await tid(pg, 'idle-codex-toggle').click(); await pg.waitForTimeout(600); });
await step(pg, '11 Thiên Thử (khóa dưới cấp 16)', async () => { await tab(pg, 'Thiên Thử'); await pg.waitForTimeout(800); });
await gm(pg, 'level', 30); await pg.waitForTimeout(1500);
await step(pg, '12 Chọn Ải + vào Ải 1', async () => { await tab(pg, 'Thí Luyện'); await tid(pg, 'idle-pick-stage').click(); await pg.waitForTimeout(800); });
await step(pg, '13 Ải Chủ (Thiên Thử)', async () => { await tab(pg, 'Thiên Thử'); await tid(pg, 'idle-ch-boss').click(); await pg.waitForTimeout(800); return (await txt(pg)).includes('Khiêu Chiến') ? '' : 'không có nút'; });
await step(pg, '14 Đạp Thiên Tháp', async () => { await tid(pg, 'idle-ch-tower').click(); await pg.waitForTimeout(800); await tid(pg, 'idle-tower-start').click(); await pg.waitForTimeout(6000); });
await step(pg, '15 Luận Đạo Đài (PvP)', async () => { await tab(pg, 'Thiên Thử'); await tid(pg, 'idle-ch-arena').click(); await pg.waitForTimeout(1500); await gm(pg, 'pvp', 1200); await tid(pg, 'arena-refresh').click().catch(() => {}); await pg.waitForTimeout(800); return (await txt(pg)).slice(0, 0); });
await step(pg, '16 Thiết Lập', async () => { await pg.getByRole('button', { name: 'Thiết Lập' }).click(); await pg.waitForTimeout(800); for (const id of ['idle-fps-30', 'idle-power-low']) await tid(pg, id).click({ timeout: 1500 }).catch(() => {}); });
fs.writeFileSync(OUT + '/play-results.json', JSON.stringify(results, null, 1));
fs.writeFileSync(OUT + '/play-errors.txt', log.errors.join('\n'));
console.log('DONE');
await browser.close();
