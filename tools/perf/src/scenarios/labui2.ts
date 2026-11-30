// labui v2 (luôn bật, vào ?room=v2; M3 phần UI): bấm thật qua cả 8 màn S0–S7 ở 720p và 1080p.
//   pnpm shots labui2 --out <thư mục> [--query style=dahoa] [--only 720,1080]
// Kiểm: bảng nằm trong khung nhìn và không đè chat/thanh máu; HUD thử (S4) không che giữa màn; mọi nút của bảng có kích thước thật;
// tương phản chữ WCAG AA (màu chữ tính toán so với nền đặc gần nhất) ở từng màn; làm việc thật (gọi quái, phát hiệu ứng, đổi nền); 0 lỗi console.
import { opt } from '../lib/env';
import { gm, skipCutscene, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { sleep } from '../lib/devserver';
import { snap } from '../lib/shot';

const SCREENS = ['hub', 'auto', 'build', 'set', 'spawn', 'time', 'room', 'log', 'kit'] as const;
const SIZES: Record<string, [number, number]> = { '720': [1280, 720], '1080': [1920, 1080] };

export default {
  name: 'labui2',
  desc: 'labui v2: tám màn S0–S7 ở 720p/1080p, khung, tương phản, việc làm thật',
  usage: '[--query style=dahoa] [--only 720,1080]',
  env: { RATE_LIMIT_EXEMPT: 'loopback' },
  async run(r) {
    const only = opt('--only', '720,1080').split(',').filter(Boolean);
    const query = opt('--query', '');
    const checks: { name: string; ok: boolean; note?: string }[] = [];
    const check = (name: string, ok: boolean, note?: string) => {
      checks.push({ name, ok, note });
      console.log(`  ${ok ? 'ĐẠT ' : 'HỎNG'} ${name}${note ? ' — ' + note : ''}`);
    };
    for (const sz of only) {
      const vp = SIZES[sz];
      if (!vp) continue;
      const { page: pg } = await r.open({ name: 'LabUi2', quality: 'high', viewport: vp, query: { cam: 'iso', quiet: 1, room: 'v2' }, extra: query, seenIntro: true });
      await skipCutscene(pg, 20);
      await gm(pg, 'dvt');
      await waitLevel(pg, 'dien_vo_v2');
      await gm(pg, 'scene soi_thuong', 3000);
      await pg.keyboard.press('F3');
      await sleep(700);
      await snap(pg, r.out, `${sz}-open.jpg`, { wait: 200 });
      const has = await pg.locator('.lab2-panel').count();
      check(`${sz}p: F3 mở bảng labui v2 (không phải bảng cũ)`, has === 1 && (await pg.locator('.debug-panel').count()) === 0);
      for (const s of SCREENS) {
        await pg.locator('.lab2-panel [role="tab"]', { hasText: new RegExp('^' + (await tabLabel(pg, s)) + '$') }).click();
        await sleep(350);
        const m = await pg.evaluate(`(() => {
          var p = document.querySelector('.lab2-panel').getBoundingClientRect();
          function hit(sel) { return [].slice.call(document.querySelectorAll(sel)).some(function (e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top; }); }
          var h = document.querySelector('.lab2-hud'); var hr = h ? h.getBoundingClientRect() : null;
          var dead = [].slice.call(document.querySelectorAll('.lab2-panel button, .lab2-hud button')).filter(function (b) { var r = b.getBoundingClientRect(); return r.width === 0 || r.height === 0; }).length;
          var body = document.querySelector('.lab2-body'); var tabs = document.querySelector('.lab2-panel [role="tablist"]');
          return { inView: p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight, chat: hit('.u2h-chat'), bars: hit('.u2h-barrow'), w: Math.round(p.width), h: Math.round(p.height),
            hudMid: !!hr && hr.left < innerWidth * 0.6, hudIn: !!hr && hr.right <= innerWidth && hr.bottom <= innerHeight, dead: dead,
            tabsOverflow: tabs ? tabs.scrollWidth > tabs.clientWidth + 1 : false, bodyScroll: body ? body.scrollHeight > body.clientHeight : false };
        })()`) as { inView: boolean; chat: boolean; bars: boolean; w: number; h: number; hudMid: boolean; hudIn: boolean; dead: number; tabsOverflow: boolean; bodyScroll: boolean };
        check(`${sz}p ${s}: bảng trong khung, không đè chat/thanh máu`, m.inView && !m.chat && !m.bars, `${m.w}×${m.h}`);
        check(`${sz}p ${s}: HUD thử ở mép phải, không che giữa màn`, !m.hudMid && m.hudIn);
        check(`${sz}p ${s}: không nút kích thước 0, tab không tràn ngang`, m.dead === 0 && !m.tabsOverflow, `${m.dead} nút 0px, tab tràn ${m.tabsOverflow}`);
        const bad = await contrastFails(pg);
        check(`${sz}p ${s}: tương phản chữ ≥ 4,5 (3 cho chữ lớn)`, bad.length === 0, bad.slice(0, 4).join(' | '));
        await snap(pg, r.out, `${sz}-${s}.jpg`, { wait: 150 });
      }
      const sides = await pg.locator('[data-testid="lab2-sides"]').count();
      check(`${sz}p: HUD thử có thanh hai phe + đợt, màn Trận dùng cùng dữ liệu`, sides >= 1, `${sides} khối`);
      // Việc làm thật.
      await pg.locator('.lab2-panel [role="tab"]', { hasText: new RegExp('^' + (await tabLabel(pg, 'spawn')) + '$') }).click();
      const before = await pg.evaluate(() => window.__game!.ents.monsters.size);
      await pg.locator('[data-testid="lab2-spawn-find"]').fill('soi');
      await pg.locator('[data-testid="lab2-spawn-list"] .lab2-row').first().click();
      await pg.locator('.lab2-body .k-btn', { hasText: /^Gọi$/ }).first().click();
      await sleep(2000);
      const after = await pg.evaluate(() => window.__game!.ents.monsters.size);
      check(`${sz}p: S3 gọi quái (tìm + chọn + Gọi) thêm quái vào phòng`, after > before, `${before} → ${after}`);
      await pg.locator('.lab2-panel [role="tab"]', { hasText: new RegExp('^' + (await tabLabel(pg, 'room')) + '$') }).click();
      await pg.locator('.lab2-swatch[data-floor="light"]').click();
      await sleep(600);
      const fl = await pg.evaluate(() => (window.__game!.vdWonders as { floor?: string } | null)?.floor);
      check(`${sz}p: S6 thẻ nền "light" đổi nền sàn`, fl === 'light', String(fl));
      await pg.locator('.lab2-panel [role="tab"]', { hasText: new RegExp('^' + (await tabLabel(pg, 'time')) + '$') }).click();
      await pg.locator('[data-testid="lab2-tl-list"] .lab2-row').first().click();
      const marks = await pg.locator('.lab2-mark').count();
      check(`${sz}p: S5 dòng thời gian có mốc từ timeline thật`, marks > 0, `${marks} mốc`);
      await pg.locator('.lab2-lane').first().click({ position: { x: 40, y: 8 } });
      await sleep(300);
      const ts = await pg.evaluate(() => window.__game!.timeScale);
      check(`${sz}p: S5 bấm trục tua dừng hình (timeScale 0)`, ts === 0, String(ts));
      await pg.evaluate(() => void (window.__game!.timeScale = 1));
      await snap(pg, r.out, `${sz}-work.jpg`, { wait: 200 });
      await pg.close();
    }
    const failed = checks.filter((c) => !c.ok);
    console.log(`labui2: ${checks.length - failed.length}/${checks.length} đạt`);
    if (failed.length) process.exitCode = 1;
  },
} satisfies Scenario;

/** Nhãn tab của màn (đọc từ DOM theo thứ tự, tránh viết cứng chữ Việt trong kịch bản). */
async function tabLabel(pg: import('playwright').Page, s: (typeof SCREENS)[number]): Promise<string> {
  const labels = await pg.locator('.lab2-panel [role="tab"]').allInnerTexts();
  return (labels[SCREENS.indexOf(s)] ?? '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Tương phản chữ WCAG: màu chữ đã tính so với nền đặc gần nhất đi lên cây; trả danh sách phần tử dưới ngưỡng. */
async function contrastFails(pg: import('playwright').Page): Promise<string[]> {
  return pg.evaluate(`(() => {
    function parse(c) { var m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; var p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    function lum(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
    function bg(e) { for (var n = e; n; n = n.parentElement) { var c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0.95) return c; } return { r: 255, g: 255, b: 255, a: 1 }; }
    var out = [];
    [].slice.call(document.querySelectorAll('.lab2-panel *, .lab2-hud *')).forEach(function (e) {
      var own = [].slice.call(e.childNodes).filter(function (n) { return n.nodeType === 3 && n.textContent.trim(); });
      if (!own.length) return;
      var r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return;
      var cs = getComputedStyle(e); var fg = parse(cs.color); if (!fg) return;
      var b = bg(e); var l1 = lum(fg), l2 = lum(b); var ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      var px = parseFloat(cs.fontSize); var bold = parseInt(cs.fontWeight, 10) >= 700; var large = px >= 24 || (px >= 18.66 && bold);
      if (ratio < (large ? 3 : 4.5) && !e.disabled && !e.closest('[disabled]')) out.push(e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] + ' "' + own[0].textContent.trim().slice(0, 18) + '" ' + ratio.toFixed(2));
    });
    return out;
  })()`) as Promise<string[]>;
}
