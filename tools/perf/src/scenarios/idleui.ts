// UI idle (U10): chụp các trang giao diện idle bằng API giả cục bộ (`?ui=idle`, không cần đăng nhập) ở 1280×720 và 390×844,
// kiểm tràn ngang và lỗi console; `--fallback 1` chặn ảnh UI Kit để kiểm đường lùi CSS (lớp `tm-kit` phải tắt).
//   pnpm shots idleui [--only home,forge] [--fallback 1] [--query style=goc]
//   pnpm shots idleui --motion 1 [--game 1] [--only open,switch,...]: chuỗi khung GIỮA chuyển cảnh ở 0/90/180/300 ms (lib/uiMotion.ts);
//   `--game 1` chụp trên game thật (sân khấu 3D, theo --renderer) + kiểm khung đen; `--only top` (game) / `--only top-gain,top-spend,top-hover-gear,…` = cận cảnh hàng trên cùng;
//   `--only ore` (game) / `--only ore-gain,ore-ready,ore-spend,toast-expire,toast-pick,ore-hover,ore-press` = cận cảnh thanh Khoáng + toast;
//   `--only side` (game) / `--only side-toast-in,side-toast-out,side-auto-on,side-auto-off,side-hover-pick,side-press-pick,side-hover-auto,side-press-auto` = cận cảnh cụm nút trang chủ.
//   `--only stage` (game) / `--only stage-auto-off,stage-auto-on,stage-pick,stage-claim,stage-tier-up,stage-tier-down,stage-realm,stage-realm-back,stage-hover-range,stage-press-range,stage-page,stage-page-end,stage-focus-auto` = trang Chọn Ải.
//   `--only chal,chal-far` = thẻ Ải Chủ của Thiên Thử (save mid / far); trên game thật `--motion 1 --game 1 --only chal` (`?idle=mock&demo=far`).
//   `--only foot-cult,foot-cult-end,foot-cult-focus,foot-forge,…,foot-chal,…` = chân trang dính dùng chung `.idle-foot` của Tu Luyện / Luyện Bảo / Thiên Thử (vừa mở, cuộn hết cỡ, tiêu điểm vào hàng cuối).
// Luôn tắt tiếng (?mute=1).
import { opt } from '../lib/env';
import type { Scenario } from '../lib/scenario';
import type { Page } from 'playwright';
import { motionGame, motionViewer } from '../lib/uiMotion';

interface Shot {
  name: string;
  query: string;
  steps?: (pg: Page) => Promise<void>;
}

const back = (pg: Page) => pg.getByRole('button', { name: 'Về trận' }).click();
const towerTab = async (pg: Page) => { await pg.getByTestId('idle-ch-tower').click(); await pg.waitForTimeout(600); };
const SHOTS: Shot[] = [
  { name: 'home', query: 'tab=forge&battle=farm', steps: back },
  { name: 'forge', query: 'tab=forge' },
  { name: 'upgrade', query: 'tab=upgrade' },
  { name: 'stats', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-stat').click(); } },
  // Icon Đồ Phổ Thủy Mặc (atlas `icons-idle`): tab Trang Bị của Tu Luyện + Đồ Phổ Lục của Luyện Bảo
  { name: 'gear', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-gear').click(); await pg.waitForTimeout(600); } },
  { name: 'codex', query: 'tab=forge', steps: async (pg) => { await pg.getByTestId('idle-codex-toggle').click(); await pg.waitForTimeout(600); } },
  { name: 'stage', query: 'tab=stage&battle=farm' },
  { name: 'settings', query: 'tab=forge', steps: async (pg) => { await back(pg); await pg.getByRole('button', { name: 'Thiết Lập' }).first().click(); } },
  { name: 'arena', query: 'tab=arena' },
  { name: 'luandao', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); } },
  { name: 'luandao-board', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); await pg.getByTestId('arena-board').scrollIntoViewIfNeeded(); } },
  { name: 'luandao-battle', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); await pg.locator('[data-testid^=arena-opp-] button').first().click(); await pg.getByTestId('arena-skip').waitFor({ timeout: 20_000 }); await pg.waitForTimeout(1500); } },
  { name: 'shop', query: 'tab=forge', steps: async (pg) => { await back(pg); await pg.getByRole('button', { name: /Bảo Các/ }).first().click(); } },
  { name: 'kit', query: 'kit=1' },
  { name: 'kit-ctl', query: 'kit=1', steps: async (pg) => { await pg.locator('.tm-switch').first().scrollIntoViewIfNeeded(); } },
  { name: 'harvest', query: 'offline=6' },
  // Thẻ Ải Chủ (Thiên Thử, vòng #C3): save mid (hai thẻ đã hạ + thẻ sẵn sàng / khóa), far (cả cảnh giới đầu đã hạ, cảnh giới sau mở); `-done` cuộn tới thẻ đã hạ cuối
  { name: 'chal', query: 'tab=arena' },
  { name: 'chal-far', query: 'tab=arena&demo=far' },
  { name: 'chal-done', query: 'tab=arena&demo=far', steps: async (pg) => { await pg.evaluate(`[...document.querySelectorAll('.ch-boss .tm-card')].filter((c) => c.querySelector('.ch-seal') || c.classList.contains('is-lock')).pop()?.scrollIntoView({ block: 'center' })`); } },
  // Đạp Thiên Tháp (Thiên Thử): Tháp giả `tower=<tầng>` của trang xem; khóa cấp (save mid), đang leo + Kỷ lục mới, bảng Tháp của nhóm
  { name: 'tower', query: 'tab=arena&demo=far&tower=23', steps: towerTab },
  { name: 'tower-lock', query: 'tab=arena&tower=0', steps: towerTab },
  { name: 'tower-run', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerTab(pg); await pg.getByTestId('idle-tower-start').click(); await pg.getByTestId('idle-tower-next').click(); await pg.getByTestId('idle-tower-next').click(); await pg.waitForTimeout(900); } },
  { name: 'tower-board', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerTab(pg); await pg.getByTestId('idle-tower-board-toggle').click(); await pg.waitForTimeout(600); await pg.getByTestId('idle-tower-board-rows').scrollIntoViewIfNeeded(); } },
  // Tranh Thủy Mặc ngoài trang bị (atlas `icons-tm`/`icons-por`, `TmArt`): Pháp Lệnh (icon chiêu), Hướng Tu, Linh Bạn, Luyện Đan Phòng, Tông Môn
  { name: 'tactic', query: 'tab=upgrade&demo=far', steps: async (pg) => { await pg.getByTestId('idle-cult-tactic').click(); await pg.waitForTimeout(600); } },
  { name: 'path', query: 'tab=upgrade&demo=far', steps: async (pg) => { await pg.getByTestId('idle-cult-path').click(); await pg.waitForTimeout(600); } },
  { name: 'comp', query: 'tab=upgrade&demo=far', steps: async (pg) => { await pg.getByTestId('idle-cult-comp').click(); await pg.waitForTimeout(600); } },
  { name: 'alch', query: 'tab=forge&demo=far', steps: async (pg) => { await pg.getByTestId('idle-alch-open').click(); await pg.waitForTimeout(600); } },
  { name: 'sect', query: 'tab=arena&demo=far', steps: async (pg) => { await pg.getByTestId('idle-ch-sect').click(); await pg.waitForTimeout(600); } },
];
const VIEWS: Array<[string, number, number]> = [['1280', 1280, 720], ['390', 390, 844]];

export default {
  name: 'idleui',
  desc: 'Giao diện idle (kit Thủy Mặc): ảnh các trang ở 1280 và 390 px, kiểm tràn ngang, lỗi console, đường lùi khi chặn ảnh kit',
  usage: '[--only home,forge,...] [--fallback 1] [--query style=goc] [--motion 1 [--game 1]]',
  async run(r) {
    const only = opt('--only', '').split(',').filter(Boolean);
    const fallback = opt('--fallback', '0') === '1';
    const extra = opt('--query', 'style=goc');
    const bad: string[] = [];
    const motion = opt('--motion', '0') === '1';
    if (motion) await (opt('--game', '0') === '1' ? motionGame(r, only, extra, bad) : motionViewer(r, only, extra, bad));
    for (const [tag, width, height] of motion ? [] : VIEWS) {
      for (const s of SHOTS) {
        if (only.length && !only.includes(s.name)) continue;
        const pg = await r.browser.newPage({ viewport: { width, height } });
        pg.on('pageerror', (e) => r.errors.push(`${s.name}: ${e.message}`));
        pg.on('console', (m) => m.type() === 'error' && r.errors.push(`${s.name} console: ${m.text()}`));
        if (fallback) await pg.route('**/assets/ui/tm/*.webp', (x) => x.abort());
        await pg.goto(`http://localhost:${r.clientPort}/?mute=1&ui=idle&${extra}&${s.query}`);
        await pg.waitForSelector(s.name.startsWith('kit') ? '[data-testid=idle-kit]' : '[data-testid=idle-shell]', { timeout: 60_000 });
        await pg.waitForTimeout(1500);
        if (s.steps) await s.steps(pg);
        await pg.waitForTimeout(600);
        const kit = await pg.evaluate(() => document.documentElement.classList.contains('tm-kit'));
        if (kit === fallback) bad.push(`${s.name}@${tag}: tm-kit=${kit} (mong ${!fallback})`);
        const over = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 1) bad.push(`${s.name}@${tag}: tràn ngang ${over}px`);
        await pg.screenshot({ path: `${r.out}/${s.name}-${tag}${fallback ? '-fb' : ''}.png` });
        await pg.close();
      }
    }
    if (bad.length) {
      for (const b of bad) console.error('[idleui] ' + b);
      process.exitCode = 1;
    }
  },
} satisfies Scenario;
