// UI idle (U10): chụp các trang giao diện idle bằng API giả cục bộ (`?ui=idle`, không cần đăng nhập) ở 1280×720 và 390×844,
// kiểm tràn ngang và lỗi console; `--fallback 1` chặn ảnh UI Kit để kiểm đường lùi CSS (lớp `tm-kit` phải tắt).
//   pnpm shots idleui [--only home,forge] [--fallback 1] [--query style=goc]
//   pnpm shots idleui --motion 1 [--game 1] [--only open,switch,...]: chuỗi khung GIỮA chuyển cảnh ở 0/90/180/300 ms (lib/uiMotion.ts);
//   `--game 1` chụp trên game thật (sân khấu 3D, theo --renderer) + kiểm khung đen; `--only top` (game) / `--only top-gain,top-spend,top-hover-gear,…` = cận cảnh hàng trên cùng;
//   `--only ore` (game) / `--only ore-gain,ore-ready,ore-spend,toast-expire,toast-pick,ore-hover,ore-press` = cận cảnh thanh Khoáng + toast;
//   `--only side` (game) / `--only side-toast-in,side-toast-out,side-auto-on,side-auto-off,side-hover-pick,side-press-pick,side-hover-auto,side-press-auto` = cận cảnh cụm nút trang chủ.
//   `--only stage` (game) / `--only stage-auto-off,stage-auto-on,stage-pick,stage-claim,stage-tier-up,stage-tier-down,stage-realm,stage-realm-back,stage-hover-range,stage-press-range,stage-page,stage-page-end,stage-focus-auto` = trang Chọn Ải.
//   `--only chal,chal-far,chal-ready` = thẻ Ải Chủ của Thiên Thử (save mid / far / ready: có thẻ sẵn sàng + hàng chọn đan); trên game thật `--motion 1 --game 1 --only chal` (`?idle=mock&demo=ready`).
//   `--only foot-cult,foot-cult-end,foot-cult-focus,foot-forge,…,foot-chal,…` = chân trang dính dùng chung `.idle-foot` của Tu Luyện / Luyện Bảo / Thiên Thử (vừa mở, cuộn hết cỡ, tiêu điểm vào hàng cuối).
//   `--only bar-forge,bar-cult,bar-chal,bar-stage` = thanh tiêu đề trang + toast đứng yên; game thật `--motion 1 --game 1 --only bar` (save ready + far: trang chủ + 3 trang).
//   `--only comp,comp-claim,comp-lock,comp-noart,comp-hover,comp-up,comp-set,comp-claimed` = trang Linh Bạn của Tu Luyện (vòng #C39).
//   `--only sect,sect-claim,sect-spent,sect-lock,sect-noart,sect-hover,sect-board,sect-hit,sect-hit-end,sect-claimed` = Tông Môn của Thiên Thử (vòng #C40, `sect=` giả).
//   `--only chal-ready-noart,gift-noart,shop-noart,forge-noart` = manifest bỏ ô tranh vật phẩm (đan, Dược Liệu, Khoáng, Tín Vật): ấn mực dự phòng (vòng #C64).
//   `--only gift,gift-empty,gift-spent,gift-hover,gift-claim,gift-claim-end,gift-send,gift-send-end,gift-all,pill-none` = hộp thư quà / Đạo Hữu cuối Bảo Các (vòng #C42, `gift=` giả) + dòng "Chưa có đan." của hàng chọn đan.
//   `--views 1280,390,360` chọn khung (mặc định 1280 + 390; 360 = 360×740).
// Luôn tắt tiếng (?mute=1).
import { opt } from '../lib/env';
import type { Scenario } from '../lib/scenario';
import type { Page } from 'playwright';
import { HOLD_TOAST, motionGame, motionViewer, readyPick, shotViews } from '../lib/uiMotion';

interface Shot {
  name: string;
  query: string;
  steps?: (pg: Page) => Promise<void>;
  /** Script chạy trước mã trang (vd. `HOLD_TOAST`). */
  init?: string;
  /** Chạy trước khi mở trang (vd. `noPortraits`: chặn route). */
  pre?: (pg: Page) => Promise<void>;
}

/** Thu Hoạch (vòng #C32): 0,8 s sau khi hộp gắn vào trang thì dừng mọi animation (animation đã xong không còn trong `getAnimations`, nên không tua lại được). */
const HOLD_HARVEST = `new MutationObserver((_, o) => { if (!document.querySelector('[data-testid=idle-harvest]')) return; o.disconnect(); setTimeout(() => { for (const a of document.getAnimations()) a.pause(); }, 800); }).observe(document, { childList: true, subtree: true });`;
/** Đột Phá (vòng #C34): `ms` sau khi màn gắn vào trang thì dừng mọi animation (giữ khoảnh khắc ấn đóng / chỉ số nổi để chụp). */
const holdDotpha = (ms: number): string =>
  `new MutationObserver((_, o) => { if (!document.querySelector('[data-testid=idle-dotpha]')) return; o.disconnect(); setTimeout(() => { for (const a of document.getAnimations()) a.pause(); }, ${ms}); }).observe(document, { childList: true, subtree: true });`;
/** Chờ toast nhắc việc hiện trong thanh tiêu đề trang (toast được `HOLD_TOAST` giữ đứng yên), rời chuột khỏi trang. */
const barToast = async (pg: Page): Promise<void> => {
  await pg.locator('.idle-page-h .tm-toast:not(.is-leaving)').first().waitFor({ timeout: 8000 }).catch(() => console.log('[idleui] không có toast trong thanh tiêu đề'));
  await pg.mouse.move(2, 2);
  await pg.waitForTimeout(400);
};
const back = (pg: Page) => pg.getByRole('button', { name: 'Về trận' }).click();
const shopTab = async (pg: Page): Promise<void> => { await back(pg); await pg.getByRole('button', { name: /Bảo Các/ }).first().click(); };
const oppList = async (pg: Page) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); await pg.getByTestId('arena-opponents').scrollIntoViewIfNeeded(); await pg.mouse.move(2, 2); await pg.waitForTimeout(500); };
/** Manifest atlas không có ô chân dung `por_*` (không lỗi mạng/console): chụp đường lùi ấn chữ đầu tên. */
const noPortraits = async (pg: Page): Promise<void> => {
  await pg.route('**/assets/ui/icons.json', async (route) => {
    const res = await route.fetch();
    const data = (await res.json()) as { icons: Record<string, unknown> };
    for (const k of Object.keys(data.icons)) if (k.startsWith('por_')) delete data.icons[k];
    await route.fulfill({ response: res, json: data });
  });
};
/** Manifest atlas không có ô tranh vật phẩm (đan `dan_*`, Dược Liệu `hb_*`, Khoáng `kt_*`, Tín Vật): chụp ấn mực dự phòng `ItemSeal` (vòng #C64). */
const noItemArt = async (pg: Page): Promise<void> => {
  await pg.route('**/assets/ui/icons.json', async (route) => {
    const res = await route.fetch();
    const data = (await res.json()) as { icons: Record<string, unknown> };
    for (const k of Object.keys(data.icons)) if (/^(dan_|hb_|kt_|tin_vat$)/.test(k)) delete data.icons[k];
    await route.fulfill({ response: res, json: data });
  });
};
const tacticTab = async (pg: Page) => { await pg.getByTestId('idle-cult-tactic').click(); await pg.waitForTimeout(600); await pg.evaluate(`document.querySelector('[data-testid=idle-cult-tactic]')?.scrollIntoView({ block: 'start' })`); await pg.mouse.move(2, 2); await pg.waitForTimeout(300); };
/** Pháp Lệnh, mở hàng "Đổi chiêu" của lệnh bài đầu, cuộn lệnh bài đó lên đầu khung. */
const tacticPick = async (pg: Page) => { await tacticTab(pg); await pg.locator('[data-rule="0"]').getByRole('button', { name: 'Đổi chiêu' }).click(); await pg.evaluate(`document.querySelector('[data-rule="0"]')?.scrollIntoView({ block: 'start' })`); };
/** Mở tab con Linh Bạn của Tu Luyện, cuộn trang Linh Bạn lên đầu khung, rời chuột (vòng #C39). */
const compTab = async (pg: Page) => { await pg.getByTestId('idle-cult-comp').click(); await pg.waitForTimeout(900); await pg.evaluate(`document.querySelector('[data-testid=idle-cult-comp]')?.scrollIntoView({ block: 'start' })`); await pg.mouse.move(2, 2); await pg.waitForTimeout(300); };
/** Mở Linh Bạn, bấm nút `id`, rời chuột, `ms` sau thì dừng mọi animation (khung GIỮA lúc ấn đóng). */
const compAct = (id: string, ms: number) => async (pg: Page) => {
  await compTab(pg);
  await pg.getByTestId(id).click();
  await pg.mouse.move(2, 2);
  await pg.waitForTimeout(ms);
  await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
};
/** Mở tab Tông Môn của Thiên Thử (API cục bộ có `sect=` giả, vòng #C40), rời chuột. */
const sectTab = async (pg: Page) => { await pg.getByTestId('idle-ch-sect').click(); await pg.waitForTimeout(900); await pg.evaluate(`document.querySelector('[data-testid=idle-sect]')?.closest('.idle-body')?.scrollTo(0, 0)`); await pg.mouse.move(2, 2); await pg.waitForTimeout(300); };
/** Mở Tông Môn (băng tông môn ở đầu khung), bấm nút `id`, rời chuột, `ms` sau thì dừng mọi animation (khung GIỮA lúc ấn đóng). */
const sectAct = (id: string, ms: number) => async (pg: Page) => {
  await sectTab(pg);
  await pg.getByTestId(id).click();
  await pg.mouse.move(2, 2);
  await pg.waitForTimeout(ms);
  await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
};
/** Mở Bảo Các (API cục bộ có `gift=` giả, vòng #C42), chờ trang nổi xong, cuộn hộp thư quà lên đầu khung, rời chuột. */
/**
 * Cuộn hộp quà lên đỉnh SAU khi mọi animation có hạn xong (vòng #C71): khung cuộn `.idle-body` còn đang `tm-mist-rise`
 * (`translateY` + `scale(0.985)`) thì `scrollIntoView` tính theo hình đã co, nên khi khung về cỡ thật đầu mục trồi ~20 px lên trên mép.
 * Cuộn lại lần nữa sau 0,7 s (idempotent) cho chắc khi hộp còn tự trồi lên lúc vào tầm nhìn.
 */
const giftTab = async (pg: Page) => { await shopTab(pg); await pg.waitForTimeout(900); await pg.evaluate(`Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))), new Promise((r) => setTimeout(r, 4000))])`); const top = `document.querySelector('[data-testid=idle-gift]')?.scrollIntoView({ block: 'start' })`; await pg.evaluate(top); await pg.mouse.move(2, 2); await pg.waitForTimeout(700); await pg.evaluate(top); await pg.waitForTimeout(400); };
/** Nút "Nhận" của thư mới nhất (thư 303 của mock) trong hộp thư quà: tìm theo vai + tên nút để bước chụp y hệt trước / sau khi sửa trang. */
const firstClaim = (pg: Page) => pg.getByTestId('idle-gift').getByRole('button').filter({ hasText: /^\s*Nhận\s*$/ }).first();
/** Mở hộp thư quà, bấm nút, rời chuột, `ms` sau thì dừng mọi animation (`ms` < 0: chờ hết nhịp, không dừng). */
const giftAct = (pick: (pg: Page) => ReturnType<Page['getByTestId']>, ms: number) => async (pg: Page) => {
  await giftTab(pg);
  await pick(pg).click();
  await pg.mouse.move(2, 2);
  await pg.waitForTimeout(Math.abs(ms));
  if (ms > 0) await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
};
const pathTab = async (pg: Page) => { await pg.getByTestId('idle-cult-path').click(); await pg.waitForTimeout(600); await pg.evaluate(`document.querySelector('[data-testid=idle-cult-path]')?.scrollIntoView({ block: 'start' })`); await pg.mouse.move(2, 2); await pg.waitForTimeout(300); };
/** Mở trang Thiết Lập từ trang chủ, chờ các đoạn nổi xong, rời chuột (vòng #C20). */
const openSettings = async (pg: Page) => { await back(pg); await pg.getByRole('button', { name: 'Thiết Lập' }).first().click(); await pg.waitForTimeout(900); await pg.mouse.move(2, 2); };
const gearTab = async (pg: Page) => { await pg.getByTestId('idle-cult-gear').click(); await pg.waitForTimeout(600); await pg.mouse.move(2, 2); await pg.waitForTimeout(300); };
/** Mở Trang bị (ghi nhận món đang mặc), sang Luyện Bảo luyện ×3 (món tốt hơn tự mặc), quay lại Trang bị: khung GIỮA lúc ấn đóng (160 ms). */
const gearEquip = async (pg: Page) => {
  await gearTab(pg);
  await back(pg);
  await pg.getByRole('button', { name: /Luyện Bảo/ }).first().click();
  await pg.waitForTimeout(800);
  await pg.getByRole('button', { name: '×3' }).click();
  await pg.getByTestId('idle-forge-go').click();
  await pg.waitForTimeout(1500);
  await back(pg);
  await pg.getByRole('button', { name: /Tu Luyện/ }).first().click();
  await pg.waitForTimeout(800);
  await pg.getByTestId('idle-cult-gear').click();
  await pg.mouse.move(2, 2);
  await pg.waitForTimeout(160);
  await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
};
const towerTab =async (pg: Page) => { await pg.getByTestId('idle-ch-tower').click(); await pg.waitForTimeout(600); };
/** Mở lượt leo rồi đánh `n` tầng; khu leo cuộn vào giữa khung trước lần bấm cuối, chuột rời trang. */
const towerRun = async (pg: Page, n: number): Promise<void> => {
  await towerTab(pg);
  await pg.getByTestId('idle-tower-start').click();
  for (let i = 0; i < n; i++) {
    await pg.getByTestId('idle-tower-next').waitFor();
    if (i === n - 1) await pg.evaluate(`document.querySelector('.tw-act')?.scrollIntoView({ block: 'center' })`);
    await pg.getByTestId('idle-tower-next').click();
  }
  await pg.mouse.move(2, 2);
};
/**
 * Nút chữ của kit (`BrushButton variant="text"`, vòng #C26): mở trang, rồi rê chuột / tiêu điểm bàn phím / giữ chuột nhấn lên một nút.
 * `sel` = nút đang chọn của cùng hàng (rê lên nó phải giữ vệt kim). Tiêu điểm: focus() rồi Tab, Shift+Tab để trình duyệt coi là bàn phím (:focus-visible).
 */
type TxtState = 'hover' | 'key' | 'press' | 'sel';
const txtShots = (key: string, query: string, open: (pg: Page) => Promise<void>, btn: string, sel: string): Shot[] =>
  (['hover', 'key', 'press', 'sel'] as TxtState[]).map((st) => ({
    name: `txt-${key}-${st}`,
    query,
    steps: async (pg: Page) => {
      await open(pg);
      await pg.mouse.move(2, 2);
      await pg.waitForTimeout(500);
      const b = pg.locator(st === 'sel' ? sel : btn).first();
      await b.scrollIntoViewIfNeeded();
      if (st === 'key') {
        await b.focus();
        await pg.keyboard.press('Tab');
        await pg.keyboard.press('Shift+Tab');
      } else {
        await b.hover();
        if (st === 'press') await pg.mouse.down();
      }
      await pg.waitForTimeout(400);
    },
  }));
const noop = async (): Promise<void> => {};
/** Thay mọi ảnh tranh màn hình (`assets/art/**` trừ manifest) bằng ảnh trong suốt 1 px: như CDN không tải được (không lỗi console), để chụp đường lùi CSS (vòng #C27). */
const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const noArt = async (pg: Page): Promise<void> => { await pg.route(/\/assets\/art\/.+\.(webp|png|jpe?g|avif)(\?|$)/, (x) => x.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG })); };
/** Trang Chọn Ải: cuộn khung chi tiết Ải cho đáy khung nằm trên chân trang dính (như người chơi cuộn), rời chuột. */
const stageCard = async (pg: Page): Promise<void> => {
  await pg.mouse.move(2, 2);
  await pg.evaluate(`document.querySelector('.ss2-card')?.scrollIntoView({ block: 'end' })`);
  await pg.waitForTimeout(400);
};
/** Mở Đồ Phổ Lục, chờ sương nổi xong, rời chuột. */
const codexOpen = async (pg: Page): Promise<void> => { await pg.getByTestId('idle-codex-toggle').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(1100); };
/** Cuộn thẻ đầu tiên khớp `sel` vào giữa màn (không có thì ghi log). */
const codexShow = async (pg: Page, sel: string): Promise<void> => {
  const ok = await pg.evaluate((q) => { const el = document.querySelector(q); el?.scrollIntoView({ block: 'center' }); return !!el; }, sel);
  if (!ok) console.log('[idleui] không có thẻ ' + sel);
  await pg.waitForTimeout(400);
};
const kmTab = async (pg: Page) => { await pg.getByTestId('idle-cult-km').click(); await pg.waitForTimeout(600); };
const SHOTS: Shot[] = [
  { name: 'home', query: 'tab=forge&battle=farm', steps: back },
  { name: 'forge', query: 'tab=forge' },
  // Luyện Bảo = lò luyện mực (vòng #C23): `-far` save xa (phẩm cao hơn trên dải tỉ lệ, thiếu khoáng: nút khóa), rê nút Luyện (gờ kim), giữa nhịp ấn kết quả đóng xuống
  // (×3, dừng animation ở 130 ms: `-stamp`), kết quả đã yên (`-made`); save new (vừa đủ khoáng) luyện một lần
  { name: 'forge-far', query: 'tab=forge&demo=far', steps: async (pg) => { await pg.mouse.move(2, 2); } },
  { name: 'forge-hover', query: 'tab=forge', steps: async (pg) => { await pg.getByTestId('idle-forge-go').hover(); await pg.waitForTimeout(400); } },
  { name: 'forge-stamp', query: 'tab=forge', steps: async (pg) => { await pg.getByRole('button', { name: '×3' }).click(); await pg.getByTestId('idle-forge-go').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(130); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'forge-made', query: 'tab=forge', steps: async (pg) => { await pg.getByRole('button', { name: '×3' }).click(); await pg.getByTestId('idle-forge-go').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(1400); } },
  { name: 'forge-new', query: 'tab=forge&demo=new', steps: async (pg) => { await pg.getByTestId('idle-forge-go').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(1400); } },
  { name: 'upgrade', query: 'tab=upgrade' },
  { name: 'stats', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-stat').click(); } },
  // Icon Đồ Phổ Thủy Mặc (atlas `icons-idle`): tab Trang Bị của Tu Luyện + Đồ Phổ Lục của Luyện Bảo
  { name: 'gear', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-gear').click(); await pg.waitForTimeout(600); } },
  // Thẻ "khí cụ" của tab Trang bị (vòng #C29): save xa (đủ 8 ô, phẩm cao) / save mới (ô trống = ấn mực dự phòng), rê một thẻ,
  // khoảnh khắc ấn đóng khi quay lại tab sau khi luyện được món mới ở Luyện Bảo (dừng animation ở 160 ms)
  { name: 'gear-far', query: 'tab=upgrade&demo=far', steps: gearTab },
  { name: 'gear-new', query: 'tab=upgrade&demo=new', steps: gearTab },
  { name: 'gear-hover', query: 'tab=upgrade', steps: async (pg) => { await gearTab(pg); await pg.getByTestId('idle-slot-weapon').hover(); await pg.waitForTimeout(400); } },
  { name: 'gear-equip', query: 'tab=upgrade', steps: gearEquip },
  // Dải "gáy sách" tab con Tu Luyện (vòng #C24): vừa chạm tab rồi để chuột nằm yên trên nó (`-tap`, trước: vệt mực đậm che chữ), rê tab khác,
  // tiêu điểm bàn phím (→ mở tab kế), giữa nhịp nét cọ vẽ ra / rút về (dừng animation ở 150 ms)
  { name: 'cult-tap', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-stat').click(); await pg.waitForTimeout(500); } },
  { name: 'cult-hover', query: 'tab=upgrade', steps: async (pg) => { await pg.mouse.move(2, 2); await pg.getByTestId('idle-cult-gear').hover(); await pg.waitForTimeout(400); } },
  { name: 'cult-key', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-km').focus(); await pg.keyboard.press('ArrowRight'); await pg.mouse.move(2, 2); await pg.waitForTimeout(500); } },
  { name: 'cult-switch', query: 'tab=upgrade', steps: async (pg) => { await pg.getByTestId('idle-cult-tactic').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(150); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'codex', query: 'tab=forge', steps: async (pg) => { await pg.getByTestId('idle-codex-toggle').click(); await pg.waitForTimeout(600); } },
  // Đồ Phổ Lục nhóm theo ô (vòng #C30): save mới / xa; rê một thẻ đã mở; cuộn tới thẻ khóa đầu tiên (ấn mực khô) và thẻ lò đang dùng (vành kim);
  // giữa nhịp sương nối đuôi (dừng animation ở 160 ms). Bộ chọn có cả lớp cũ (`.forge-codex-grid .tm-card`) để chụp được ảnh "trước".
  { name: 'codex-new', query: 'tab=forge&demo=new', steps: codexOpen },
  { name: 'codex-far', query: 'tab=forge&demo=far', steps: codexOpen },
  { name: 'codex-hover', query: 'tab=forge', steps: async (pg) => { await codexOpen(pg); await pg.locator('.dpl-card[data-state=have], .forge-codex-grid .tm-card:not(.is-lock)').first().hover(); await pg.waitForTimeout(400); } },
  { name: 'codex-locked', query: 'tab=forge', steps: async (pg) => { await codexOpen(pg); await codexShow(pg, '.dpl-card[data-state=locked], .forge-codex-grid .tm-card.is-lock'); } },
  { name: 'codex-cur', query: 'tab=forge', steps: async (pg) => { await codexOpen(pg); await codexShow(pg, '.dpl-card[data-cur], .forge-codex-grid .tm-card.is-sel'); } },
  { name: 'codex-in', query: 'tab=forge', steps: async (pg) => { await pg.getByTestId('idle-codex-toggle').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(160); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'stage', query: 'tab=stage&battle=farm' },
  // Khung chi tiết Ải (vòng #C27): cuộn khung lên trên chân trang "Dừng cày" (`-card`), tranh `ai_*` không tải (`-noart`: chặn ảnh art, dự phòng
  // núi mực + ấn tên Ải), rê / tiêu điểm bàn phím (→) trên nét cọ Tầng, Ải khóa đang chọn (`-lock`, save mid: Ải kế chưa mở)
  { name: 'stage-card', query: 'tab=stage&battle=farm', steps: stageCard },
  { name: 'stage-noart', query: 'tab=stage&battle=farm', pre: noArt, steps: stageCard },
  { name: 'stage-range-hover', query: 'tab=stage&battle=farm', pre: noArt, steps: async (pg) => { await stageCard(pg); await pg.locator('.ss2-card input[type=range]').hover(); await pg.waitForTimeout(400); } },
  { name: 'stage-range-key', query: 'tab=stage&battle=farm', pre: noArt, steps: async (pg) => { await stageCard(pg); await pg.locator('.ss2-card input[type=range]').focus(); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(500); } },
  { name: 'stage-lock', query: 'tab=stage&battle=farm', pre: noArt, steps: async (pg) => { await pg.locator('.ss2-path .tm-card.is-lock').first().click({ force: true }).catch(() => console.log('[idleui] không có Ải khóa')); await stageCard(pg); } },
  { name: 'settings', query: 'tab=forge', steps: async (pg) => { await back(pg); await pg.getByRole('button', { name: 'Thiết Lập' }).first().click(); } },
  // vòng #C20: cuộn Thiết Lập: cuộn tới đoạn công tắc (`-low`), rê một ấn chưa chọn (`-hover`), phím → trong nhóm ấn FPS (`-key`),
  // giữa nhịp mở trang (sương, dừng animation ở 120 ms: `-open`), vừa bấm chọn chất lượng khác (ấn đóng xuống, dừng ở 140 ms: `-picked`)
  { name: 'settings-low', query: 'tab=forge', steps: async (pg) => { await openSettings(pg); await pg.evaluate(`document.querySelector('[data-testid=idle-dot-km]')?.scrollIntoView({ block: 'center' })`); await pg.waitForTimeout(300); } },
  { name: 'settings-hover', query: 'tab=forge', steps: async (pg) => { await openSettings(pg); await pg.getByTestId('idle-fps-30').hover(); await pg.waitForTimeout(400); } },
  { name: 'settings-key', query: 'tab=forge', steps: async (pg) => { await openSettings(pg); await pg.getByTestId('idle-fps-0').focus(); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(500); } },
  { name: 'settings-open', query: 'tab=forge', steps: async (pg) => { await back(pg); await pg.getByRole('button', { name: 'Thiết Lập' }).first().click(); await pg.waitForTimeout(120); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'settings-picked', query: 'tab=forge', steps: async (pg) => { await openSettings(pg); await pg.getByTestId('idle-settings').getByRole('radiogroup').first().getByRole('radio').last().click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(140); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'arena', query: 'tab=arena' },
  { name: 'luandao', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); } },
  // Danh sách đối thủ Luận Đạo (vòng #C15): cuộn tới danh sách; `-hover` rê nút Khiêu chiến đầu (vành kim); `-noart` bỏ ô `por_*` khỏi manifest atlas (như tấm chưa tải / thiếu ô) (ấn chữ đầu tên dự phòng)
  { name: 'luandao-list', query: 'tab=arena', steps: oppList },
  { name: 'luandao-list-hover', query: 'tab=arena', steps: async (pg) => { await oppList(pg); await pg.locator('[data-testid^=arena-opp-] button').first().hover(); await pg.waitForTimeout(500); } },
  { name: 'luandao-list-noart', query: 'tab=arena', pre: noPortraits, steps: oppList },
  { name: 'luandao-board', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); await pg.getByTestId('arena-board').scrollIntoViewIfNeeded(); } },
  { name: 'luandao-battle', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); await pg.locator('[data-testid^=arena-opp-] button').first().click(); await pg.getByTestId('arena-skip').waitFor({ timeout: 20_000 }); await pg.waitForTimeout(1500); } },
  // Hộp trận Luận Đạo (vòng #C13): bấm Bỏ qua để thấy kết quả đã đóng ấn (thắng, Đạo Vị, thưởng) sau khi các nhịp nổi lên xong
  { name: 'luandao-result', query: 'tab=arena', steps: async (pg) => { await pg.getByRole('button', { name: 'Luận Đạo Đài' }).click(); await pg.waitForTimeout(600); await pg.locator('[data-testid^=arena-opp-] button').first().click(); await pg.getByTestId('arena-skip').click({ timeout: 20_000 }); await pg.getByTestId('arena-close').waitFor({ timeout: 5000 }); await pg.waitForTimeout(1200); } },
  { name: 'shop', query: 'tab=forge', steps: async (pg) => { await shopTab(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(700); } },
  // Bảo Các = sạp hàng giấy (vòng #C22): rê nút Mua (gờ kim), tiêu điểm bàn phím, giữa nhịp ấn "Đã mua" đóng xuống (dừng ở 110 ms),
  // sau khi mua/nhận hết (ấn "Đã mua" / "Đã nhận" thay nút); save mid có sẵn món Đạo Bài thiếu tiền (ấn mực khô, nút khóa)
  { name: 'shop-hover', query: 'tab=forge', steps: async (pg) => { await shopTab(pg); await pg.waitForTimeout(700); await pg.getByTestId('idle-buy-d_ore_50').hover(); await pg.waitForTimeout(400); } },
  { name: 'shop-key', query: 'tab=forge', steps: async (pg) => { await shopTab(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(700); await pg.getByTestId('idle-buy-d_ore_free').focus(); await pg.keyboard.press('Tab'); await pg.waitForTimeout(400); } },
  { name: 'shop-bought', query: 'tab=forge', steps: async (pg) => { await shopTab(pg); await pg.waitForTimeout(700); await pg.getByTestId('idle-buy-d_ore_50').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(110); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'shop-sold', query: 'tab=forge', steps: async (pg) => { await shopTab(pg); await pg.waitForTimeout(700); for (const id of ['idle-shop-claim', 'idle-buy-d_ore_free', 'idle-buy-d_ore_50', 'idle-buy-d_shard']) await pg.getByTestId(id).click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(1200); } },
  { name: 'kit', query: 'kit=1' },
  { name: 'kit-ctl', query: 'kit=1', steps: async (pg) => { await pg.locator('.tm-switch').first().scrollIntoViewIfNeeded(); } },
  { name: 'harvest', query: 'offline=6' },
  // Thu Hoạch (vòng #C32): save far 8 giờ (chạm trần, nhiều Khoáng/Đồ Phổ), 30 phút (ấn ghi "phút"); `-in` = khung giữa lúc ấn giờ đóng + dòng thưởng
  // nổi nối đuôi (dừng mọi animation 0,8 s sau khi hộp gắn vào trang: `HOLD_HARVEST`); `-hover` rê nút Nhận; `-claim` = khung giữa nhịp đóng ấn
  // "Nhận" (bấm, dừng ở 100 ms; hẹn giờ gỡ hộp của `usePresence` bị chặn để hộp còn đó lúc chụp)
  { name: 'harvest-far', query: 'offline=8&demo=far' },
  { name: 'harvest-min', query: 'offline=0.5' },
  { name: 'harvest-in', query: 'offline=6', init: HOLD_HARVEST },
  { name: 'harvest-hover', query: 'offline=6', steps: async (pg) => { await pg.getByTestId('idle-harvest-claim').hover(); await pg.waitForTimeout(400); } },
  {
    name: 'harvest-claim',
    query: 'offline=6',
    steps: async (pg) => {
      await pg.evaluate(() => { const st = window.setTimeout; (window as { setTimeout: unknown }).setTimeout = (f: () => void, ms?: number) => (ms === 180 || ms === 340 ? 0 : st(f, ms)); });
      await pg.getByTestId('idle-harvest-claim').click();
      await pg.waitForTimeout(100);
      await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
    },
  },
  // Đột Phá (vòng #C34, `?dotpha=16` = vào Trúc Cơ): `dotpha` = đã lắng (dừng 3 s sau khi màn gắn), `-in` = giữa lúc ấn mực đóng cạnh tên
  // cảnh giới + nét kim vuốt (1,9 s), `-rise` = chỉ số đang nổi khỏi sương nối đuôi (2,25 s), `-hover` rê nút xác nhận, `-out` = khung giữa nhịp
  // đóng ấn nút xác nhận (bấm, dừng ở 100 ms; chặn hẹn giờ gỡ màn 450 ms của DotPha để màn còn đó lúc chụp)
  { name: 'dotpha', query: 'dotpha=16', init: holdDotpha(3000), steps: async (pg) => { await pg.waitForTimeout(1200); } },
  { name: 'dotpha-in', query: 'dotpha=16', init: holdDotpha(1900) },
  { name: 'dotpha-rise', query: 'dotpha=16', init: holdDotpha(2250) },
  { name: 'dotpha-hover', query: 'dotpha=16', steps: async (pg) => { await pg.waitForTimeout(1500); await pg.getByTestId('idle-dotpha-ok').hover({ timeout: 2000 }).catch(() => console.log('[idleui] DotPha chưa có nút xác nhận')); await pg.waitForTimeout(400); } },
  {
    name: 'dotpha-out',
    query: 'dotpha=16',
    steps: async (pg) => {
      await pg.evaluate(() => { const st = window.setTimeout; (window as { setTimeout: unknown }).setTimeout = (f: () => void, ms?: number) => (ms === 450 ? 0 : st(f, ms)); });
      await pg.waitForTimeout(1500);
      await pg.getByTestId('idle-dotpha-ok').click({ timeout: 2000 }).catch(() => console.log('[idleui] DotPha chưa có nút xác nhận'));
      await pg.waitForTimeout(100);
      await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
    },
  },
  // Thẻ Ải Chủ (Thiên Thử, vòng #C3): save mid (hai thẻ đã hạ + thẻ sẵn sàng / khóa), far (cả cảnh giới đầu đã hạ, cảnh giới sau mở); `-done` cuộn tới thẻ đã hạ cuối
  { name: 'chal', query: 'tab=arena' },
  { name: 'chal-far', query: 'tab=arena&demo=far' },
  { name: 'chal-done', query: 'tab=arena&demo=far', steps: async (pg) => { await pg.evaluate(`[...document.querySelectorAll('.ch-boss .tm-card')].filter((c) => c.querySelector('.ch-seal') || c.classList.contains('is-lock')).pop()?.scrollIntoView({ block: 'center' })`); } },
  // Thẻ Ải Chủ sẵn sàng + hàng chọn đan (vòng #C5): save `ready` (Ải Chủ cuối cảnh giới đầu chờ thách, túi có đan), chọn sẵn một viên để thấy chip thường / đang chọn
  { name: 'chal-ready', query: 'tab=arena&demo=ready', steps: readyPick },
  // ấn mực dự phòng của tranh vật phẩm (vòng #C64): hàng chọn đan, Bảo Các (Khoáng), Tặng Lễ + Nhật Khóa (Tín Vật), Luyện Bảo (Khoáng ở giá)
  { name: 'chal-ready-noart', query: 'tab=arena&demo=ready', pre: noItemArt, steps: readyPick },
  // Đạp Thiên Tháp (Thiên Thử): Tháp giả `tower=<tầng>` của trang xem; khóa cấp (save mid), đang leo + Kỷ lục mới, bảng Tháp của nhóm
  { name: 'tower', query: 'tab=arena&demo=far&tower=23', steps: towerTab },
  { name: 'tower-lock', query: 'tab=arena&tower=0', steps: towerTab },
  // Khu leo Tháp (vòng #C36): sau hai tầng, cuộn tới khu leo; nhịp ấn tầng đang đóng (dừng animation 180 ms sau khi bấm); rê nút leo.
  { name: 'tower-act', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerRun(pg, 2); await pg.waitForTimeout(1200); } },
  { name: 'tower-hit', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerRun(pg, 1); await pg.waitForTimeout(180); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  { name: 'tower-hover', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerTab(pg); await pg.evaluate(`document.querySelector('.tw-act')?.scrollIntoView({ block: 'center' })`); await pg.getByTestId('idle-tower-start').hover(); await pg.waitForTimeout(400); } },
  { name: 'tower-run', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerTab(pg); await pg.getByTestId('idle-tower-start').click(); await pg.getByTestId('idle-tower-next').click(); await pg.getByTestId('idle-tower-next').click(); await pg.waitForTimeout(900); } },
  { name: 'tower-board', query: 'tab=arena&demo=far&tower=23', steps: async (pg) => { await towerTab(pg); await pg.getByTestId('idle-tower-board-toggle').click(); await pg.waitForTimeout(600); await pg.getByTestId('idle-tower-board-rows').scrollIntoViewIfNeeded(); } },
  // Tranh Thủy Mặc ngoài trang bị (atlas `icons-tm`/`icons-por`, `TmArt`): Pháp Lệnh (icon chiêu), Hướng Tu. Linh Bạn / Luyện Đan / Tông Môn chỉ có ở API server (test `TmArt.render.test.tsx`)
  { name: 'tactic', query: 'tab=upgrade&demo=far', steps: tacticTab },
  // vòng #C16: rê ▲ của lệnh bài thứ hai + một chip điều kiện; khung GIỮA lúc lệnh bài 1 trôi xuống qua sương (dừng mọi animation ở 150 ms)
  { name: 'tactic-hover', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticTab(pg); await pg.locator('[data-rule="1"] .cu-rule-move button').first().hover(); await pg.waitForTimeout(400); } },
  { name: 'tactic-move', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticTab(pg); await pg.locator('[data-rule="0"] .cu-rule-move button').last().click(); await pg.waitForTimeout(150); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  // vòng #C19: hàng "Đổi chiêu" mở ở lệnh bài 1 (`tactic-pick`), rê ấn thứ hai (`-hover`), phím → chuyển tiêu điểm sang ấn kế (`-key`),
  // khung GIỮA lúc hàng ấn hiện từ sương (`-open`, dừng animation ở 120 ms)
  { name: 'tactic-pick', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticPick(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(500); } },
  { name: 'tactic-pick-hover', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticPick(pg); await pg.waitForTimeout(500); await pg.locator('.cu-pick button').nth(1).hover(); await pg.waitForTimeout(400); } },
  { name: 'tactic-pick-key', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticPick(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(500); await pg.locator('.cu-pick button').first().focus(); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(400); } },
  { name: 'tactic-pick-open', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticPick(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(120); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  // chọn ấn thứ hai bằng phím (→ rồi Enter): khung GIỮA lúc hàng chìm vào sương + ấn mới đóng xuống lệnh bài (dừng ở 160 ms)
  { name: 'tactic-picked', query: 'tab=upgrade&demo=far', steps: async (pg) => { await tacticPick(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(500); await pg.locator('.cu-pick button').first().focus(); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(160); await pg.evaluate(() => { for (const a of document.getAnimations()) a.pause(); }); } },
  // Thanh tiêu đề trang có băng-rôn Thủy Mặc + toast nhắc việc đứng yên (vòng #C7): màn hẹp toast thành dải mực mỏng dưới thanh, băng-rôn không bị che
  { name: 'bar-forge', query: 'tab=forge', init: HOLD_TOAST, steps: barToast },
  { name: 'bar-cult', query: 'tab=upgrade', init: HOLD_TOAST, steps: barToast },
  { name: 'bar-chal', query: 'tab=arena&demo=ready', init: HOLD_TOAST, steps: barToast },
  { name: 'bar-stage', query: 'tab=stage&battle=farm', init: HOLD_TOAST, steps: barToast },
  // Tab Hướng Tu (vòng #C18): `path` = cấp 32 (thẻ Lâm Thồn nhận được), `path-new` = cấp thấp (thẻ khóa, ghi cấp mở), `path-hover` rê nút Nhận,
  // `path-taken` = đã dùng hình Lâm Thồn (thẻ hình dựng lại qua sương, nút về hình Kiếm tu)
  // nút chữ của kit (vòng #C26): ×1/×10/Tối Đa (Kinh Mạch), chip cảnh giới (Chọn Ải), tab đáy Thiên Thử, ×1/×3 (Luyện Bảo)
  ...txtShots('mode', 'tab=upgrade', kmTab, '.cu-mode button:not(.is-sel)', '.cu-mode button.is-sel'),
  ...txtShots('realm', 'tab=stage&battle=farm&demo=far', noop, '.ss2-chips button:not(.is-sel):not(.is-lock)', '.ss2-chips button.is-sel'),
  ...txtShots('chal', 'tab=arena', noop, '[data-testid=idle-ch-tower]', '.ch-strip button.is-sel'),
  ...txtShots('batch', 'tab=forge', noop, '.forge-batch button:not(.is-sel)', '.forge-batch button.is-sel'),
  { name: 'path', query: 'tab=upgrade&demo=far', steps: pathTab },
  { name: 'path-new', query: 'tab=upgrade&demo=new', steps: pathTab },
  { name: 'path-hover', query: 'tab=upgrade&demo=far', steps: async (pg) => { await pathTab(pg); await pg.getByTestId('idle-model-take').hover(); await pg.waitForTimeout(400); } },
  { name: 'path-taken', query: 'tab=upgrade&demo=far', steps: async (pg) => { await pathTab(pg); await pg.getByTestId('idle-model-take').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(900); } },
  // Linh Bạn (vòng #C39; API cục bộ có `view.companion` + `compClaim/compSet/compUp`): `comp` = save có bạn (`comp=1`), `comp-claim` = cấp ≥ 24 chưa có bạn,
  // `comp-lock` = cấp 12 (khóa), `comp-hover` rê nút Nâng, `comp-noart` = chặn ô chân dung (ấn mực dự phòng); khung GIỮA lúc ấn đóng (dừng animation):
  // `comp-up` (nâng cấp, 200 ms), `comp-set` (đổi bạn đi cùng, 200 ms), `comp-claimed` (nhận bạn đầu, 240 ms)
  { name: 'comp', query: 'tab=upgrade&demo=far&comp=1', steps: compTab },
  { name: 'comp-claim', query: 'tab=upgrade&demo=far', steps: compTab },
  { name: 'comp-lock', query: 'tab=upgrade', steps: compTab },
  { name: 'comp-noart', query: 'tab=upgrade&demo=far&comp=1', pre: noPortraits, steps: compTab },
  { name: 'comp-hover', query: 'tab=upgrade&demo=far&comp=1', steps: async (pg) => { await compTab(pg); await pg.getByTestId('idle-comp-up-lb_tuyet_vi_ho').hover(); await pg.waitForTimeout(400); } },
  { name: 'comp-up', query: 'tab=upgrade&demo=far&comp=1', steps: compAct('idle-comp-up-lb_tuyet_vi_ho', 200) },
  { name: 'comp-set', query: 'tab=upgrade&demo=far&comp=1', steps: compAct('idle-comp-set-lb_moc_giap_khoi', 200) },
  { name: 'comp-claimed', query: 'tab=upgrade&demo=far', steps: compAct('idle-comp-claim-lb_tuyet_vi_ho', 240) },
  // Tông Môn (vòng #C40; `sect=1|claim|spent` = Tông Môn Ải Chủ giả `sectMock.ts`): tuần đang đánh, boss đã hạ + thưởng tuần chờ nhận, hết lượt + Nhật Ải Chủ đã đánh,
  // khóa cấp (save mid), chặn ô chân dung (ấn mực dự phòng), rê nút Khiêu Chiến, bảng Công Trạng; khung GIỮA lúc ấn đóng: `sect-hit` (đánh một lượt, 220 ms),
  // `sect-hit-end` (sau khi nhịp xong), `sect-claimed` (nhận thưởng hạ boss, 220 ms)
  { name: 'sect', query: 'tab=arena&demo=far&sect=1', steps: sectTab },
  { name: 'sect-claim', query: 'tab=arena&demo=far&sect=claim', steps: sectTab },
  { name: 'sect-spent', query: 'tab=arena&demo=far&sect=spent', steps: sectTab },
  { name: 'sect-lock', query: 'tab=arena&sect=1', steps: sectTab },
  { name: 'sect-noart', query: 'tab=arena&demo=far&sect=1', pre: noPortraits, steps: sectTab },
  { name: 'sect-hover', query: 'tab=arena&demo=far&sect=1', steps: async (pg) => { await sectTab(pg); await pg.getByTestId('idle-sect-hit').hover(); await pg.waitForTimeout(400); } },
  { name: 'sect-board', query: 'tab=arena&demo=far&sect=1', steps: async (pg) => { await sectTab(pg); await pg.getByTestId('idle-sect-board-toggle').click(); await pg.waitForTimeout(900); await pg.getByTestId('idle-sect-board').scrollIntoViewIfNeeded(); await pg.mouse.move(2, 2); await pg.waitForTimeout(300); } },
  { name: 'sect-hit', query: 'tab=arena&demo=far&sect=1', steps: sectAct('idle-sect-hit', 220) },
  { name: 'sect-hit-end', query: 'tab=arena&demo=far&sect=1', steps: async (pg) => { await sectTab(pg); await pg.getByTestId('idle-sect-hit').click(); await pg.mouse.move(2, 2); await pg.waitForTimeout(1600); } },
  { name: 'sect-claimed', query: 'tab=arena&demo=far&sect=claim', steps: sectAct('idle-sect-claim-kill', 220) },
  // Tặng Lễ / Đạo Hữu (vòng #C42; `gift=1|empty|spent` = `giftMock.ts`): 3 thư chờ mở + 5 đạo hữu, hộp thư trống + chưa có đạo hữu, hết lượt + hết Tín Vật;
  // rê nút Nhận; khung GIỮA lúc ấn: `gift-claim` (mở thư đầu, 220 ms), `gift-send` (tặng đạo hữu đầu, 220 ms); `-end` = sau khi nhịp xong; `gift-all` = Nhận Hết giữa chừng.
  // `pill-none`: hàng chọn đan khi túi không có đan (save far, băng Tông Môn).
  { name: 'gift', query: 'tab=forge&gift=1', steps: giftTab },
  { name: 'gift-noart', query: 'tab=forge&gift=1', pre: noItemArt, steps: giftTab },
  { name: 'shop-noart', query: 'tab=forge', pre: noItemArt, steps: async (pg) => { await shopTab(pg); await pg.mouse.move(2, 2); await pg.waitForTimeout(700); } },
  { name: 'forge-noart', query: 'tab=forge', pre: noItemArt },
  { name: 'gift-empty', query: 'tab=forge&gift=empty', steps: giftTab },
  { name: 'gift-spent', query: 'tab=forge&gift=spent', steps: giftTab },
  { name: 'gift-hover', query: 'tab=forge&gift=1', steps: async (pg) => { await giftTab(pg); await firstClaim(pg).hover(); await pg.waitForTimeout(400); } },
  { name: 'gift-claim', query: 'tab=forge&gift=1', steps: giftAct((pg) => firstClaim(pg), 220) },
  { name: 'gift-claim-end', query: 'tab=forge&gift=1', steps: giftAct((pg) => firstClaim(pg), -1600) },
  { name: 'gift-send', query: 'tab=forge&gift=1', steps: giftAct((pg) => pg.getByTestId('idle-gift-send-11'), 220) },
  { name: 'gift-send-end', query: 'tab=forge&gift=1', steps: giftAct((pg) => pg.getByTestId('idle-gift-send-11'), -1600) },
  { name: 'gift-all', query: 'tab=forge&gift=1', steps: giftAct((pg) => pg.getByTestId('idle-gift-claim-all'), -2000) },
  { name: 'pill-none', query: 'tab=arena&demo=far&sect=1', steps: async (pg) => { await sectTab(pg); await pg.evaluate(`document.querySelector('[data-testid=idle-pill-picker]')?.scrollIntoView({ block: 'center' })`); await pg.waitForTimeout(300); } },
];

export default {
  name: 'idleui',
  desc: 'Giao diện idle (kit Thủy Mặc): ảnh các trang ở 1280 và 390 px, kiểm tràn ngang, lỗi console, đường lùi khi chặn ảnh kit',
  usage: '[--only home,forge,...] [--views 1280,390,360] [--fallback 1] [--query style=goc] [--motion 1 [--game 1]]',
  async run(r) {
    const only = opt('--only', '').split(',').filter(Boolean);
    const fallback = opt('--fallback', '0') === '1';
    const extra = opt('--query', 'style=goc');
    const bad: string[] = [];
    const motion = opt('--motion', '0') === '1';
    if (motion) await (opt('--game', '0') === '1' ? motionGame(r, only, extra, bad) : motionViewer(r, only, extra, bad));
    for (const [tag, width, height] of motion ? [] : shotViews()) {
      for (const s of SHOTS) {
        if (only.length && !only.includes(s.name)) continue;
        const pg = await r.browser.newPage({ viewport: { width, height } });
        pg.on('pageerror', (e) => r.errors.push(`${s.name}: ${e.message}`));
        pg.on('console', (m) => m.type() === 'error' && r.errors.push(`${s.name} console: ${m.text()}`));
        if (s.init) await pg.addInitScript(s.init);
        if (fallback) await pg.route('**/assets/ui/tm/*.webp', (x) => x.abort());
        if (s.pre) await s.pre(pg);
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
