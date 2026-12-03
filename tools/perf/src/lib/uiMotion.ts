// Chuỗi khung GIỮA chuyển cảnh của vỏ UI idle (`pnpm shots idleui --motion 1`): mở/đổi/đóng trang tab, tab con, Thu Hoạch, Nhật Khóa, dock, hàng trên cùng, thanh Khoáng + toast, cụm nút trang chủ, trang Chọn Ải.
// Ảnh chụp thường lệch hàng chục ms nên không bắt được chuyển cảnh 180–320 ms; ở đây mọi animation bị DỪNG rồi tua đúng mốc
// (`document.getAnimations()` → `pause()` + `currentTime`; animation đã xong với fill `forwards` thì để yên), hẹn giờ ngắn của trang (gỡ trang đang đóng, gỡ bóng trang cũ) bị hoãn 4 s,
// nên mỗi khung là xác định. `--game 1`: cùng chuỗi mở/đổi/đóng trên GAME THẬT (sân khấu 3D `?idle=mock`, theo `--renderer`) + kiểm khung đen.
import fs from 'node:fs';
import type { Page } from 'playwright';
import { blackVerdict, frameStats } from './blackcheck';
import { opt } from './env';
import { waitIdleStage } from './idleScenes';
import type { Run } from './scenario';

/** `click` = bộ chọn phần tử bấm để kích hoạt; `appear` = chuyển cảnh chạy ngay lúc tải (dừng khi phần tử này vừa hiện). */
interface Motion {
  name: string;
  query: string;
  click?: string;
  appear?: string;
  /** Chuyển cảnh chạy khi phần tử này (đã từng hiện) vừa RỜI DOM: dừng ngay lúc ấy (toast hết hạn → cụm nút trang chủ dồn chỗ). */
  gone?: string;
  /** Bước chuẩn bị trước khi kích hoạt (mở sẵn panel…). */
  pre?: (pg: Page) => Promise<void>;
  /** Cần phần tử này mới chạy (API cục bộ của trang xem không có Nhật Khóa): thiếu thì bỏ qua, không tính lỗi. */
  needs?: string;
  /** Chỉ chụp vùng phần tử này (nới 28 px phía trên): cận cảnh thanh dock / hàng trên cùng. Nhiều bộ chọn cách nhau bằng ` + ` = khung bao tất cả. */
  clip?: string;
  /** Các mốc riêng (ms) thay cho `MOTION_T`. */
  t?: number[];
  /** Ẩn phần tử này trước khi chụp (lớp phủ che vùng cần xem; chỉ là việc của công cụ chụp). */
  hide?: string;
  /** Trạng thái tĩnh thay cho chuyển cảnh: rê chuột lên / nhấn giữ phần tử này rồi chụp MỘT khung. */
  hover?: string;
  press?: string;
}

export const MOTION_T = [0, 90, 180, 300];
/** Khung chụp theo bề rộng (`--views 1280,390,360`; mặc định 1280 + 390). 360×740 = điện thoại hẹp nhất cần soát (vòng #C7). */
const SIZES: Record<string, [number, number]> = { '1280': [1280, 720], '390': [390, 844], '360': [360, 740] };
export function shotViews(): Array<[string, number, number]> {
  return opt('--views', '1280,390')
    .split(',')
    .filter((v) => v in SIZES)
    .map((v) => [v, ...SIZES[v]!] as [string, number, number]);
}
const VIEWS = shotViews();
/**
 * Giữ toast nhắc việc đứng yên để chụp (chỉ việc của công cụ chụp): toast tự tắt sau 3 s theo `Date.now`, nên khi toast đầu tiên vừa hiện
 * thì đóng băng `Date.now` của trang (đồng hồ hiển thị; sân khấu 3D chạy theo `performance.now` nên không bị ảnh hưởng).
 */
export const HOLD_TOAST = `(() => {
  const real = Date.now.bind(Date);
  const mo = new MutationObserver(() => {
    if (!document.querySelector('.tm-toast:not(.is-leaving)')) return;
    const t = real();
    Date.now = () => t;
    mo.disconnect();
  });
  mo.observe(document, { subtree: true, childList: true });
})()`;
const TAB = (i: number): string => `.tm-tabbar .tm-bw-tab:nth-child(${i}) .tm-tab`;
const DOCK = '.idle-dock .tm-tabbar';
const TOP = '.idle-top';
const GEAR = '.idle-top .tm-bw:first-child button';
const PLUS = '.idle-top .tm-cur-p';
const FOOT = '.idle-dock';
const ORE = '.idle-dock .tm-ore';
const HARVEST = '[data-testid=idle-harvest]';
const SIDE = '.hh-side';
const AUTO = '[data-testid=idle-autopush]';
const PICK = '[data-testid=idle-pick-stage]';
const DOCK_TOAST = '.idle-dock .tm-toast';
const SS_AUTO = '.ss2-auto .tm-switch';
const SS_PATH = '.ss2-path';
const SS_CARD = (i: number): string => `.ss2-path .ss2-node:nth-child(${i}) .tm-card`;
const SS_MS = '.ss2-ms .tm-brush.is-sel';
const SS_TIER = '.ss2-tier';
const SS_NEXT = '.ss2-tier > :nth-child(3) button';
const SS_PREV = '.ss2-tier > :nth-child(1) button';
const SS_RANGE = '.ss2-tier .tm-range';
const SS_DETAIL = '.ss2-card';
const SS_CHIP = (i: number): string => `.ss2-chips > :nth-child(${i}) button`;
const SS_REALM = '.ss2-chips + .ss2-path';
const PAGE_H = '.idle-page-h';
/** Trang có chân trang dính: [tham số trang xem, bộ chọn các hàng phía trên chân trang (lấy hàng CUỐI)]. `ore=0`: thiếu Khoáng nên Luyện Bảo hiện thêm khối Cách Lấy. */
const FOOT_PAGES = {
  cult: ['tab=upgrade', '.cu-km .cu-row button'],
  forge: ['tab=forge&ore=0', '.forge-main > :not(.forge-act)'],
  chal: ['tab=arena', '.ch-body .tm-card'],
} as const;
/** Mở trang Chọn Ải từ cụm nút trang chủ rồi chờ trang loang xong. */
const openStage = async (pg: Page): Promise<void> => {
  await pg.evaluate(`document.querySelector('${PICK}')?.click()`); // bấm qua DOM: trên game thật HUD chơi tay phủ lên cụm nút
  await pg.waitForTimeout(900);
};
/** Cuộn một hàng của trang Chọn Ải ra giữa trang (màn thấp: hàng Mốc Thưởng / Tự Đẩy Tầng nằm dưới mép khung cuộn lúc trang vừa mở). */
const centerRow = async (pg: Page, sel: string): Promise<void> => {
  await pg.evaluate(`document.querySelector('${sel}')?.scrollIntoView({ block: 'center' })`);
  await pg.waitForTimeout(200);
};
const openStageAuto = async (pg: Page): Promise<void> => {
  await openStage(pg);
  await centerRow(pg, '.ss2-auto');
};
const openStageMs = async (pg: Page): Promise<void> => {
  await openStage(pg);
  await centerRow(pg, '.ss2-ms');
};
/** Cận cảnh cụm nút trang chủ: màn hẹp thì cả chân trang (cụm nút neo ngay trên toast), màn rộng thì riêng cột phải. */
const sideClip = (tag: string): string => (tag === '390' ? `${SIDE} + ${FOOT}` : SIDE);
/** Khung cắt quanh phần tử `sel` (nới lên trên cho phần tab chọn nhô khỏi dải mực). */
async function clipOf(pg: Page, sel: string): Promise<{ x: number; y: number; width: number; height: number } | undefined> {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const part of sel.split(' + ')) {
    const b = await pg.locator(part).first().boundingBox();
    if (!b) continue;
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.width);
    y1 = Math.max(y1, b.y + b.height);
  }
  if (x1 <= x0) return undefined;
  const x = Math.max(0, x0);
  const y = Math.max(0, y0 - 28);
  return { x, y, width: x1 - x, height: y1 - y };
}
const MOTIONS: Motion[] = [
  { name: 'open', query: 'tab=home', click: TAB(1) },
  { name: 'switch', query: 'tab=upgrade', click: TAB(3) },
  { name: 'close', query: 'tab=upgrade', click: '.idle-page-h > .tm-bw:last-child button' },
  { name: 'settings', query: 'tab=home', click: '.idle-top .tm-bw:first-child button' },
  { name: 'subtab', query: 'tab=upgrade', click: '[data-testid=idle-cult-stat]' },
  { name: 'harvest-open', query: 'tab=home&offline=6', appear: '[data-testid=idle-harvest]' },
  { name: 'harvest-close', query: 'tab=home&offline=6', click: '[data-testid=idle-harvest-claim]' },
  // Thanh dock đáp cú bấm (vòng #13): mảng ngà trượt gần / xa, tab khóa lắc (trạng thái mới chơi), bấm lại tab đang chọn (chỉ nhún); cận cảnh dock.
  { name: 'dock-open', query: 'tab=home', click: TAB(1), clip: DOCK },
  { name: 'dock-far', query: 'tab=upgrade', click: TAB(5), clip: DOCK },
  { name: 'dock-lock', query: 'tab=home&demo=new', click: TAB(2), clip: DOCK },
  { name: 'dock-same', query: 'tab=home', click: TAB(4), clip: DOCK },
  // Hàng trên cùng đáp lại (vòng #14): nhận Linh Thạch + lên cấp (Thu Hoạch cộng ngay lúc mở; ẩn lớp phủ Thu Hoạch để thấy hàng trên),
  // tiêu Linh Thạch (Kinh Mạch: số chìm, Lực chiến nảy), rê chuột / nhấn giữ nút Thiết Lập và dấu +; cận cảnh hàng trên.
  { name: 'top-gain', query: 'tab=home&offline=6', appear: '[data-testid=idle-harvest]', hide: '[data-testid=idle-harvest]', clip: TOP, t: [40, 140, 260, 420] },
  { name: 'top-level', query: 'tab=home&demo=new&offline=8', appear: '[data-testid=idle-harvest]', hide: '[data-testid=idle-harvest]', clip: TOP, t: [40, 140, 260, 420] },
  { name: 'top-spend', query: 'tab=upgrade', click: '[data-testid=idle-km-max]', clip: TOP, t: [40, 140, 260, 420], pre: async (pg) => { await pg.getByTestId('idle-cult-km').click(); await pg.waitForTimeout(700); } },
  { name: 'top-hover-gear', query: 'tab=home', hover: GEAR, clip: TOP },
  { name: 'top-hover-plus', query: 'tab=home', hover: PLUS, clip: TOP },
  { name: 'top-press-gear', query: 'tab=home', press: GEAR, clip: TOP },
  { name: 'top-press-plus', query: 'tab=home', press: PLUS, clip: TOP },
  // Thanh Khoáng + toast (vòng #15): Khoáng về lúc Thu Hoạch (nét cọ dâng, vừa ĐỦ thì lóe kim + toast Luyện Bảo nổi lên, toast cũ dồn chỗ),
  // tiêu Khoáng khi luyện, toast hết hạn chìm vào sương (dừng khi toast vừa mang lớp rời), bấm toast (toast dock chìm, toast trong tiêu đề trang nổi),
  // rê / nhấn thanh Khoáng; cận cảnh cả chân trang (toast + thanh Khoáng + dock).
  { name: 'ore-gain', query: 'tab=home&ore=6&offline=6', appear: HARVEST, hide: HARVEST, clip: FOOT, t: [40, 140, 260, 420, 620] },
  { name: 'ore-ready', query: 'tab=home&ore=6&offline=6', appear: HARVEST, hide: HARVEST, t: [260] },
  { name: 'ore-spend', query: 'tab=forge', click: '[data-testid=idle-forge-go]', clip: FOOT, t: [40, 140, 260, 420] },
  { name: 'toast-expire', query: 'tab=home', appear: '.tm-toast.is-leaving', clip: FOOT, t: [0, 60, 120, 170] },
  { name: 'toast-pick', query: 'tab=home', click: '.idle-dock .tm-toast', t: [0, 90, 180, 300] },
  { name: 'ore-hover', query: 'tab=home', hover: ORE, clip: FOOT },
  { name: 'ore-press', query: 'tab=home', press: ORE, clip: FOOT },
  // Cụm nút trang chủ (vòng #16): toast hiện / hết hạn thì cụm nút (màn hẹp neo ngay trên toast) trượt dồn chỗ; Tự Đẩy Tầng tắt → bật (loang kim) và
  // bật → tắt (kim rút); rê / nhấn Chọn Ải và Tự Đẩy Tầng. Cận cảnh cụm nút (+ chân trang ở màn hẹp).
  { name: 'side-toast-in', query: 'tab=home', appear: DOCK_TOAST, clip: 'side', t: [0, 90, 180, 300] },
  { name: 'side-toast-out', query: 'tab=home', gone: DOCK_TOAST, clip: 'side', t: [0, 90, 180, 300] },
  { name: 'side-auto-on', query: 'tab=home', click: AUTO, clip: 'side', t: [40, 120, 200, 300, 480], pre: async (pg) => { await pg.locator(AUTO).click(); await pg.waitForTimeout(900); } },
  { name: 'side-auto-off', query: 'tab=home', click: AUTO, clip: 'side', t: [40, 120, 200, 300] },
  { name: 'side-hover-pick', query: 'tab=home', hover: PICK, clip: 'side' },
  { name: 'side-press-pick', query: 'tab=home', press: PICK, clip: 'side' },
  { name: 'side-hover-auto', query: 'tab=home', hover: AUTO, clip: 'side' },
  { name: 'side-press-auto', query: 'tab=home', press: AUTO, clip: 'side' },
  // Trang Chọn Ải (vòng #17): công tắc Tự Đẩy Tầng bật → tắt (hạt ngọc trượt về, kim rút) và tắt → bật (hạt ngọc trượt, kim loang, quầng kim),
  // chọn thẻ Ải khác (thẻ lún rồi nở, vành kim lóe), nhận Mốc Thưởng (vệt lá vàng quét rồi chìm vào sương), rê / nhấn thẻ Ải; cận cảnh từng vùng.
  { name: 'stage-auto-off', query: 'tab=home', click: SS_AUTO, clip: '.ss2-auto', t: [40, 120, 200, 300], pre: openStageAuto },
  { name: 'stage-auto-on', query: 'tab=home', click: SS_AUTO, clip: '.ss2-auto', t: [40, 120, 200, 300, 480], pre: async (pg) => { await openStageAuto(pg); await pg.locator(SS_AUTO).click(); await pg.waitForTimeout(900); } },
  { name: 'stage-pick', query: 'tab=home', click: SS_CARD(2), clip: SS_PATH, t: [0, 50, 110, 180, 280], pre: openStage },
  { name: 'stage-claim', query: 'tab=home', click: SS_MS, clip: '.ss2-ms', t: [60, 200, 380, 560, 700, 820, 920], pre: openStageMs },
  { name: 'stage-hover-card', query: 'tab=home', hover: SS_CARD(2), clip: SS_PATH, pre: openStage },
  { name: 'stage-press-card', query: 'tab=home', press: SS_CARD(2), clip: SS_PATH, pre: openStage },
  { name: 'stage-page', query: 'tab=home', hover: '.ss2-card header', pre: openStage },
  // Phần còn lại của trang Chọn Ải (vòng #18): đổi Tầng bằng nút › / ‹ (con số Tầng + các số thưởng nảy / chìm), đổi chip cảnh giới (đường thẻ Ải nổi lên
  // từ sương lần lượt), rê / nhấn giữ hạt ngọc của thanh trượt Tầng (viền kim), và trang cuộn hết cỡ ở màn thấp (chân trang dính không đè nội dung).
  { name: 'stage-tier-up', query: 'tab=home', click: SS_NEXT, clip: SS_DETAIL, t: [60, 190, 420, 520], pre: openStage },
  { name: 'stage-tier-down', query: 'tab=home', click: SS_PREV, clip: SS_DETAIL, t: [60, 165, 385], pre: async (pg) => { await openStage(pg); await pg.locator(SS_NEXT).click(); await pg.waitForTimeout(900); } },
  { name: 'stage-realm', query: 'tab=home&demo=far', click: SS_CHIP(2), clip: SS_REALM, t: [0, 60, 120, 200, 320], pre: openStage },
  { name: 'stage-realm-back', query: 'tab=home&demo=far', click: SS_CHIP(1), clip: SS_REALM, t: [60, 120, 200], pre: async (pg) => { await openStage(pg); await pg.locator(SS_CHIP(2)).click(); await pg.waitForTimeout(900); } },
  { name: 'stage-hover-range', query: 'tab=home', hover: SS_RANGE, clip: SS_TIER, pre: openStage },
  { name: 'stage-press-range', query: 'tab=home', press: SS_RANGE, clip: SS_TIER, pre: openStage },
  // đưa tiêu điểm bàn phím vào công tắc Tự Đẩy Tầng: trình duyệt tự cuộn nó vào tầm nhìn (lề cuộn phải chừa chỗ cho chân trang dính)
  { name: 'stage-focus-auto', query: 'tab=home', hover: '.ss2-card header', pre: async (pg) => { await openStage(pg); await pg.evaluate(`document.querySelector('${SS_AUTO}')?.focus()`); await pg.waitForTimeout(300); } },
  { name: 'stage-page-end', query: 'tab=home', hover: '.ss2-card header', pre: async (pg) => { await openStage(pg); await pg.evaluate(`document.querySelector('.idle-page .idle-body')?.scrollTo(0, 99999)`); await pg.waitForTimeout(200); } },
  // Chân trang dính của ba trang còn lại (vòng #19; cùng MỘT lớp `.idle-foot` của vỏ với trang Chọn Ải): trang vừa mở, cuộn hết cỡ, và đưa tiêu điểm /
  // `scrollIntoView` vào hàng cuối phía trên chân trang (lề cuộn phải chừa chỗ cho chân trang + sương).
  ...(['cult', 'forge', 'chal'] as const).flatMap((id): Motion[] => {
    const [query, last] = FOOT_PAGES[id];
    return [
      { name: `foot-${id}`, query, hover: PAGE_H },
      { name: `foot-${id}-end`, query, hover: PAGE_H, pre: async (pg) => { await pg.evaluate(`document.querySelector('.idle-page .idle-body')?.scrollTo(0, 99999)`); await pg.waitForTimeout(200); } },
      { name: `foot-${id}-focus`, query, hover: PAGE_H, pre: async (pg) => { await pg.evaluate(`(() => { const all = document.querySelectorAll('${last}'); const el = all[all.length - 1]; el?.focus(); el?.scrollIntoView({ block: 'nearest' }); })()`); await pg.waitForTimeout(300); } },
    ];
  }),
  { name: 'quest-open', query: 'tab=home', click: '[data-testid=idle-quest-open]', needs: '[data-testid=idle-quest-open]' },
  {
    name: 'quest-close',
    query: 'tab=home',
    needs: '[data-testid=idle-quest-open]',
    click: '[data-testid=idle-quest-panel] .qp-h button',
    pre: async (pg) => {
      await pg.getByTestId('idle-quest-open').click();
      await pg.waitForTimeout(700);
    },
  },
];

// Mã chạy trong trang viết bằng CHUỖI (không phải hàm): tsx chèn `__name` vào hàm có tên, trình duyệt không có.
/** Hoãn hẹn giờ ngắn, bấm `sel`, chờ 2 khung rồi dừng mọi animation ở mốc `t` ms. Trả chuỗi lỗi ('' = ổn). */
const FREEZE = `(([sel, t]) => new Promise((res) => {
  const st = window.setTimeout;
  window.setTimeout = (f, ms, ...a) => st(f, typeof ms === 'number' && ms >= 100 && ms <= 500 ? ms + 4000 : ms, ...a);
  const el = document.querySelector(sel);
  if (!el) { window.setTimeout = st; return res('không thấy ' + sel); }
  el.click();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const a of document.getAnimations()) { if (a.playState === 'finished') continue; try { a.pause(); a.currentTime = t; } catch {} }
    window.setTimeout = st;
    res('');
  }));
}))`;
/** Cài trước khi trang chạy: `sel` vừa hiện thì dừng mọi animation ở mốc `t`. */
const FREEZE_ON_APPEAR = `(([sel, t]) => {
  const tick = () => {
    if (!document.querySelector(sel)) return requestAnimationFrame(tick);
    requestAnimationFrame(() => { for (const a of document.getAnimations()) { if (a.playState === 'finished') continue; try { a.pause(); a.currentTime = t; } catch {} } window.__frozen = true; });
  };
  requestAnimationFrame(tick);
})`;
/** Cài trước khi trang chạy: `sel` đã hiện rồi vừa rời DOM thì dừng mọi animation ở mốc `t` (kiểm mỗi lần DOM đổi: trước khi vẽ khung kế). */
const FREEZE_ON_GONE = `(([sel, t]) => {
  let seen = false;
  const mo = new MutationObserver(() => {
    const has = !!document.querySelector(sel);
    if (has) { seen = true; return; }
    if (!seen) return;
    mo.disconnect();
    // sau các MutationObserver của trang (đăng ký sau), trước khi vẽ: animation dồn chỗ đã được tạo
    queueMicrotask(() => { for (const a of document.getAnimations()) { if (a.playState === 'finished') continue; try { a.pause(); a.currentTime = t; } catch {} } window.__frozen = true; });
  });
  const start = () => mo.observe(document.documentElement, { childList: true, subtree: true });
  if (document.documentElement) start(); else document.addEventListener('readystatechange', start, { once: true });
})`;
const call = (fn: string, args: unknown[]): string => `${fn}(${JSON.stringify(args)})`;
const stamp = (t: number): string => String(t).padStart(3, '0');

/** Rê chuột lên (`press` = nhấn giữ) phần tử `sel`, chờ chuyển tiếp xong. */
async function pointAt(pg: Page, sel: string, press: boolean): Promise<string> {
  const b = await pg.locator(sel).first().boundingBox();
  if (!b) return 'không thấy ' + sel;
  await pg.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  if (press) await pg.mouse.down();
  await pg.waitForTimeout(320);
  return '';
}

/** Trang xem `?ui=idle` (không cần server): mỗi mốc một lần tải trang, ảnh `m-<tên>-<bề rộng>-<mốc>.png`. */
export async function motionViewer(r: Run, only: string[], extra: string, bad: string[]): Promise<void> {
  for (const [tag, width, height] of VIEWS) {
    for (const m of MOTIONS) {
      if (only.length && !only.includes(m.name)) continue;
      const still = m.hover ?? m.press;
      for (const t of still ? [0] : (m.t ?? MOTION_T)) {
        const pg = await r.browser.newPage({ viewport: { width, height } });
        pg.on('pageerror', (e) => r.errors.push(`${m.name}: ${e.message}`));
        pg.on('console', (x) => x.type() === 'error' && r.errors.push(`${m.name} console: ${x.text()}`));
        if (m.appear) await pg.addInitScript(call(FREEZE_ON_APPEAR, [m.appear, t]));
        if (m.gone) await pg.addInitScript(call(FREEZE_ON_GONE, [m.gone, t]));
        await pg.goto(`http://localhost:${r.clientPort}/?mute=1&ui=idle&${extra}&${m.query}`);
        await pg.waitForSelector('[data-testid=idle-shell]', { timeout: 60_000 });
        let err = '';
        if (m.appear || m.gone) await pg.waitForFunction('window.__frozen === true', undefined, { timeout: 30_000 });
        else {
          await pg.waitForTimeout(1500);
          if (m.needs && (await pg.locator(m.needs).count()) === 0) {
            if (t === 0) console.log(`[idleui] bỏ qua ${m.name}@${tag}: không có ${m.needs}`);
            await pg.close();
            break;
          }
          if (m.pre) await m.pre(pg);
          err = still ? await pointAt(pg, still, !!m.press) : ((await pg.evaluate(call(FREEZE, [m.click, t]))) as string);
        }
        if (m.hide) await pg.addStyleTag({ content: `${m.hide} { visibility: hidden !important; }` });
        if (err) bad.push(`${m.name}@${tag}: ${err}`);
        else await pg.screenshot({ path: `${r.out}/m-${m.name}-${tag}-${stamp(t)}.png`, clip: m.clip ? await clipOf(pg, m.clip === 'side' ? sideClip(tag) : m.clip) : undefined });
        await pg.close();
        if (err) break;
      }
    }
  }
}

/** Game thật (trận chơi tay thử cục bộ trên sân khấu 3D): mở → đổi → đóng trang tab trên MỘT trang; ảnh `g-<renderer>-…`, kiểm khung đen từng ảnh. */
export async function motionGame(r: Run, only: string[], extra: string, bad: string[]): Promise<void> {
  // [tên, trạng thái đầu (tab đang mở; 4 = Thí Luyện = trang chủ), bấm để chuyển cảnh]
  const all: Array<[string, number, number]> = [
    ['open', 4, 1],
    ['switch', 1, 3],
    ['close', 1, 4],
  ];
  const steps = all.filter(([n]) => !only.length || only.includes(n));
  const top = !only.length || only.includes('top');
  const ore = !only.length || only.includes('ore');
  const side = !only.length || only.includes('side');
  const stage = !only.length || only.includes('stage');
  if (only.includes('chal')) await gameChal(r, extra, bad);
  if (only.includes('bar')) await gameBar(r, extra, bad);
  for (const [tag, width, height] of steps.length || top || ore || side || stage ? VIEWS : []) {
    const { page: pg, ctx } = await r.open({
      name: 'InkUi',
      quality: 'high',
      viewport: [width, height],
      seenIntro: true,
      query: { quiet: 1, idle: 'mock', play: 'action', path: 'kiem_tu', level: 8, stage: 'ai_nk_1', tier: 1, seed: 1, style: 'thuymac' },
      extra,
    });
    await waitIdleStage(pg);
    await pg.waitForSelector('[data-testid=idle-shell]', { timeout: 60_000 });
    await pg.waitForTimeout(2500);
    for (const [name, from, to] of steps) {
      for (const t of MOTION_T) {
        if (from !== 4) {
          await pg.locator(TAB(from)).click();
          await pg.waitForTimeout(900);
        }
        const err = (await pg.evaluate(call(FREEZE, [TAB(to), t]))) as string;
        if (err) bad.push(`game ${name}@${tag}: ${err}`);
        const file = `${r.out}/g-${r.renderer}-${name}-${tag}-${stamp(t)}.png`;
        await pg.screenshot({ path: file });
        const v = blackVerdict(await frameStats(fs.readFileSync(file)));
        if (v) bad.push(`game ${name}@${tag} ${t} ms: ${v}`);
        await pg.screenshot({ path: `${r.out}/gd-${r.renderer}-${name}-${tag}-${stamp(t)}.png`, clip: await clipOf(pg, DOCK) }); // cận cảnh dock
        await pg.evaluate('document.getAnimations().forEach((a) => a.play())');
        await pg.waitForTimeout(4700); // hẹn giờ đã hoãn (gỡ trang đang đóng, gỡ bóng) chạy xong
        if ((await pg.locator('.idle-page:not(.is-leaving)').count()) > 0) {
          await pg.locator(TAB(4)).click(); // về trang chủ cho mốc kế
          await pg.waitForTimeout(900);
        }
      }
    }
    if (top) await gameTop(r, pg, tag, bad);
    if (ore) await gameOre(r, pg, tag, bad);
    if (side) await gameSide(r, pg, tag, bad);
    if (stage) await gameStage(r, pg, tag, bad);
    await ctx.close();
  }
}

/** Cuộn tới thẻ Ải Chủ sẵn sàng và chọn viên đan đầu (chip đang chọn bên cạnh chip thường). */
export const readyPick = async (pg: Page): Promise<void> => {
  await pg.evaluate(`document.querySelector('.ch-card-g[data-state=ready]')?.scrollIntoView({ block: 'center' })`);
  await pg.waitForTimeout(300);
  const chip = pg.locator('[data-testid=idle-pill-picker] [data-testid^=idle-pill-]').first();
  if (await chip.count()) await chip.click();
  await pg.mouse.move(2, 2);
  await pg.waitForTimeout(400);
};

/**
 * Thẻ Ải Chủ của Thiên Thử trên game thật (vòng #C3/#C5, chỉ khi `--only chal`): `?idle=mock&demo=ready` (save mẫu cấp 32 nên tab Thiên Thử mở; Ải Chủ cảnh giới đầu
 * đã hạ = có ấn Đã Hạ, trừ Ải Chủ cuối còn sẵn sàng; túi có đan). Ảnh `gh-<renderer>-chal-<khung>.png` (trang vừa mở) + `-done` (cuộn tới thẻ đã hạ cuối)
 * + `-ready` (thẻ sẵn sàng, chọn một viên đan), kiểm khung đen.
 */
async function gameChal(r: Run, extra: string, bad: string[]): Promise<void> {
  for (const [tag, width, height] of VIEWS) {
    const { page: pg, ctx } = await r.open({
      name: 'InkUi',
      quality: 'high',
      viewport: [width, height],
      seenIntro: true,
      query: { quiet: 1, idle: 'mock', demo: 'ready', play: 'action', path: 'kiem_tu', level: 8, stage: 'ai_nk_1', tier: 1, seed: 1, style: 'thuymac' },
      extra,
    });
    await waitIdleStage(pg);
    await pg.waitForSelector('[data-testid=idle-shell]', { timeout: 60_000 });
    await pg.waitForTimeout(2500);
    const shot = async (name: string): Promise<void> => {
      const file = `${r.out}/gh-${r.renderer}-${name}-${tag}.png`;
      await pg.screenshot({ path: file });
      const v = blackVerdict(await frameStats(fs.readFileSync(file)));
      if (v) bad.push(`game chal ${name}@${tag}: ${v}`);
    };
    await pg.locator(TAB(2)).click();
    await pg.waitForTimeout(900);
    if ((await pg.locator('[data-testid=idle-ch-boss]').count()) === 0) {
      bad.push(`game chal@${tag}: tab Thiên Thử không mở (khóa cấp?)`);
      await ctx.close();
      continue;
    }
    await pg.mouse.move(2, 400);
    await pg.waitForTimeout(900);
    await shot('chal');
    await pg.evaluate(`[...document.querySelectorAll('.ch-boss .tm-card')].filter((c) => c.querySelector('.ch-seal') || c.classList.contains('is-lock')).pop()?.scrollIntoView({ block: 'center' })`);
    await pg.waitForTimeout(400);
    await shot('chal-done');
    await readyPick(pg);
    await shot('chal-ready');
    await ctx.close();
  }
}

/**
 * Thanh tiêu đề trang + toast nhắc việc trên game thật (vòng #C7, chỉ khi `--only bar`): save `ready` và `far`, toast được giữ đứng yên (`HOLD_TOAST`);
 * ảnh trang chủ (HUD chơi tay, thẻ chân dung, icon chiêu) rồi từng trang tab có băng-rôn: `gb-<renderer>-<save>-<trang>-<khung>.png`, kiểm khung đen.
 */
async function gameBar(r: Run, extra: string, bad: string[]): Promise<void> {
  for (const demo of ['ready', 'far']) {
    for (const [tag, width, height] of VIEWS) {
      const { page: pg, ctx } = await r.open({
        name: 'InkUi',
        quality: 'high',
        viewport: [width, height],
        seenIntro: true,
        init: HOLD_TOAST,
        query: { quiet: 1, idle: 'mock', demo, play: 'action', path: 'kiem_tu', level: 8, stage: 'ai_nk_1', tier: 1, seed: 1, style: 'thuymac' },
        extra,
      });
      await waitIdleStage(pg);
      await pg.waitForSelector('[data-testid=idle-shell]', { timeout: 60_000 });
      await pg.waitForTimeout(2500);
      const shot = async (name: string): Promise<void> => {
        await pg.mouse.move(2, 400);
        await pg.waitForTimeout(700);
        const file = `${r.out}/gb-${r.renderer}-${demo}-${name}-${tag}.png`;
        await pg.screenshot({ path: file });
        const v = blackVerdict(await frameStats(fs.readFileSync(file)));
        if (v) bad.push(`game bar ${demo} ${name}@${tag}: ${v}`);
      };
      await shot('home');
      for (const [name, i] of [['cult', 1], ['chal', 2], ['forge', 3]] as const) {
        await pg.locator(TAB(i)).click();
        await pg.waitForTimeout(900);
        if ((await pg.locator('.idle-page-h .tm-toast:not(.is-leaving)').count()) === 0) console.log(`[idleui] game bar ${demo} ${name}@${tag}: không có toast trong thanh tiêu đề`);
        await shot(name);
      }
      await ctx.close();
    }
  }
  // màn chạm hẹp (cần ảo trái + cụm nút chiêu phải): chỉ trang chủ. `gb-<renderer>-touch-home-<khung>.png` = toast dock (dải mực #C8) được
  // giữ đứng yên (`HOLD_TOAST`, vòng #C10: trước đó màn chạm không giữ toast nên dải không bao giờ vào ảnh); `touch-calm` = chờ toast tắt hẳn.
  for (const [tag, width, height] of VIEWS.filter(([t]) => t !== '1280')) {
    for (const calm of [false, true]) {
      const { page: pg, ctx } = await r.open({
        name: 'InkUi',
        quality: 'high',
        viewport: [width, height],
        touch: true,
        seenIntro: true,
        ...(calm ? {} : { init: HOLD_TOAST }),
        query: { quiet: 1, idle: 'mock', demo: 'ready', play: 'action', path: 'kiem_tu', level: 8, stage: 'ai_nk_1', tier: 1, seed: 1, style: 'thuymac' },
        extra,
      });
      await waitIdleStage(pg);
      await pg.waitForSelector('[data-testid=idle-shell]', { timeout: 60_000 });
      await pg.waitForTimeout(2500);
      if (calm) {
        await pg.waitForSelector('.idle-dock .tm-toast', { state: 'detached', timeout: 15_000 }).catch(() => undefined);
        await pg.waitForTimeout(600);
      } else if ((await pg.locator('.idle-dock .tm-toast:not(.is-leaving)').count()) === 0) console.log(`[idleui] game bar touch@${tag}: không có toast trên dock`);
      // số đo bố cục đáy (vòng #C10): đỉnh khối ấn 2 × 2, khung cần ảo, đỉnh cụm chiêu, đỉnh dock (y theo khung nhìn)
      const geo = await pg.evaluate(`(() => { const b = (s) => { const e = document.querySelector(s); if (!e) return '-'; const r = e.getBoundingClientRect(); return Math.round(r.top) + '..' + Math.round(r.bottom); }; return 'side ' + b('.hh-side') + ', stick ' + b('.act-stick') + ', skills ' + b('.act-hud .act-bottom') + ', dock ' + b('.idle-dock'); })()`);
      console.log(`[idleui] game bar touch ${calm ? 'calm' : 'home'}@${tag}: ${String(geo)}`);
      // vòng #C12: khối ấn lùi khi trận chơi tay đang chạy (mờ + co), lùi sâu hơn khi giữ cần ảo, tỉnh lại khi chạm / tiêu điểm hoặc trận xong
      const touchShot = async (name: string): Promise<void> => {
        const seal = await pg.evaluate(`(() => { const e = document.querySelector('.hh-side > *'); if (!e) return '-'; const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return 'opacity ' + Number(s.opacity).toFixed(2) + ', scale ' + s.scale + ', ấn ' + Math.round(r.width) + '×' + Math.round(r.height) + ', fight ' + (document.querySelector('.act-hud')?.getAttribute('data-fight') ?? '-'); })()`);
        console.log(`[idleui] game bar touch ${name}@${tag}: ${String(seal)}`);
        const file = `${r.out}/gb-${r.renderer}-touch-${name}-${tag}.png`;
        await pg.screenshot({ path: file });
        const v = blackVerdict(await frameStats(fs.readFileSync(file)));
        if (v) bad.push(`game bar touch ${name}@${tag}: ${v}`);
      };
      await touchShot(calm ? 'calm' : 'home');
      if (!calm) {
        const box = await pg.locator('[data-testid=act-stick]').boundingBox();
        if (box) {
          const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
          await pg.mouse.move(cx, cy);
          await pg.mouse.down();
          await pg.mouse.move(cx + 18, cy - 30, { steps: 4 });
          await pg.waitForTimeout(900);
          await touchShot('held');
          await pg.mouse.up();
          await pg.mouse.move(0, 0);
        }
        await pg.evaluate(`document.querySelector('[data-testid=idle-pick-stage]')?.focus()`);
        await pg.waitForTimeout(700);
        await touchShot('wake');
        await pg.evaluate(`document.activeElement?.blur()`);
      } else {
        // trận xong (tự lái tới khi có kết quả): khối ấn về đủ đậm
        await pg.evaluate('window.__action?.autopilot(true)');
        const done = await pg.waitForSelector('[data-testid=act-result]', { timeout: 120_000 }).then(() => true, () => false);
        if (!done) console.log(`[idleui] game bar touch ended@${tag}: trận chưa xong sau 120 s`);
        await pg.waitForTimeout(900);
        await touchShot('ended');
      }
      await ctx.close();
    }
  }
}

/** Hàng trên cùng trên game thật (vòng #14): yên / rê Thiết Lập / rê dấu + / nhấn dấu + (cận cảnh `gt-…`), rồi tiêu Linh Thạch ở Kinh Mạch (số chìm, Lực chiến nảy). */
async function gameTop(r: Run, pg: Page, tag: string, bad: string[]): Promise<void> {
  const shot = async (name: string): Promise<void> => {
    const file = `${r.out}/gt-${r.renderer}-${name}-${tag}.png`;
    await pg.screenshot({ path: file });
    const v = blackVerdict(await frameStats(fs.readFileSync(file)));
    if (v) bad.push(`game top ${name}@${tag}: ${v}`);
    await pg.screenshot({ path: file, clip: await clipOf(pg, TOP) });
  };
  await pg.mouse.move(2, 400);
  await pg.waitForTimeout(300);
  await shot('rest');
  for (const [name, sel, press] of [['hover-gear', GEAR, false], ['hover-plus', PLUS, false], ['press-plus', PLUS, true]] as const) {
    const err = await pointAt(pg, sel, press);
    if (err) bad.push(`game top ${name}@${tag}: ${err}`);
    await shot(name);
    if (press) {
      await pg.mouse.move(2, 400); // thả ngoài nút: không mở trang
      await pg.mouse.up();
    }
  }
  await pg.locator(TAB(1)).click();
  await pg.waitForTimeout(900);
  const km = pg.getByTestId('idle-cult-km');
  if ((await km.count()) === 0) return;
  await km.click();
  await pg.waitForTimeout(700);
  for (const t of [140, 260, 420]) {
    if (await pg.getByTestId('idle-km-max').isDisabled()) break;
    const err = (await pg.evaluate(call(FREEZE, ['[data-testid=idle-km-max]', t]))) as string;
    if (err) bad.push(`game top spend@${tag}: ${err}`);
    await shot('spend-' + stamp(t));
    await pg.evaluate('document.getAnimations().forEach((a) => a.play())');
    await pg.waitForTimeout(900);
  }
}

/** Chân trang trên game thật (vòng #15): thanh Khoáng yên / rê / nhấn (cận cảnh `go-…`, kiểm khung đen trên ảnh đầy đủ), rồi luyện một món ở Luyện Bảo (Khoáng rút, con số chìm). */
async function gameOre(r: Run, pg: Page, tag: string, bad: string[]): Promise<void> {
  const shot = async (name: string): Promise<void> => {
    const file = `${r.out}/go-${r.renderer}-${name}-${tag}.png`;
    await pg.screenshot({ path: file });
    const v = blackVerdict(await frameStats(fs.readFileSync(file)));
    if (v) bad.push(`game ore ${name}@${tag}: ${v}`);
    await pg.screenshot({ path: file, clip: await clipOf(pg, FOOT) });
  };
  if ((await pg.locator('.idle-page:not(.is-leaving)').count()) > 0) {
    await pg.locator(TAB(4)).click();
    await pg.waitForTimeout(900);
  }
  if ((await pg.locator(ORE).count()) === 0) return;
  await pg.mouse.move(2, 400);
  await pg.waitForTimeout(300);
  await shot('rest');
  for (const [name, press] of [['hover', false], ['press', true]] as const) {
    const err = await pointAt(pg, ORE, press);
    if (err) bad.push(`game ore ${name}@${tag}: ${err}`);
    await shot(name);
    if (press) {
      await pg.mouse.move(2, 400); // thả ngoài thanh: không mở trang
      await pg.mouse.up();
    }
  }
  await pg.locator(TAB(3)).click();
  await pg.waitForTimeout(900);
  const go = pg.getByTestId('idle-forge-go');
  for (const t of [140, 260, 420]) {
    if ((await go.count()) === 0 || (await go.isDisabled())) break;
    const err = (await pg.evaluate(call(FREEZE, ['[data-testid=idle-forge-go]', t]))) as string;
    if (err) bad.push(`game ore spend@${tag}: ${err}`);
    await shot('spend-' + stamp(t));
    await pg.evaluate('document.getAnimations().forEach((a) => a.play())');
    await pg.waitForTimeout(900);
  }
}

/** Cụm nút trang chủ trên game thật (vòng #16): yên / rê / nhấn Chọn Ải, rồi Tự Đẩy Tầng đổi trạng thái hai lần (kim rút, loang kim); cận cảnh `gs-…`, kiểm khung đen trên ảnh đầy đủ. */
async function gameSide(r: Run, pg: Page, tag: string, bad: string[]): Promise<void> {
  const shot = async (name: string): Promise<void> => {
    const file = `${r.out}/gs-${r.renderer}-${name}-${tag}.png`;
    await pg.screenshot({ path: file });
    const v = blackVerdict(await frameStats(fs.readFileSync(file)));
    if (v) bad.push(`game side ${name}@${tag}: ${v}`);
    await pg.screenshot({ path: file, clip: await clipOf(pg, sideClip(tag)) });
  };
  if ((await pg.locator('.idle-page:not(.is-leaving)').count()) > 0) {
    await pg.locator(TAB(4)).click();
    await pg.waitForTimeout(900);
  }
  if ((await pg.locator(SIDE).count()) === 0) return;
  await pg.mouse.move(2, 400);
  await pg.waitForTimeout(300);
  await shot('rest');
  for (const [name, press] of [['hover', false], ['press', true]] as const) {
    const err = await pointAt(pg, PICK, press);
    if (err) bad.push(`game side ${name}@${tag}: ${err}`);
    await shot(name);
    if (press) {
      await pg.mouse.move(2, 400); // thả ngoài nút: không mở trang
      await pg.mouse.up();
    }
  }
  if ((await pg.locator(AUTO).count()) === 0) return;
  for (const t of [120, 120, 300, 300]) {
    const to = (await pg.locator(AUTO).getAttribute('aria-pressed')) === 'true' ? 'off' : 'on';
    const err = (await pg.evaluate(call(FREEZE, [AUTO, t]))) as string;
    if (err) bad.push(`game side auto@${tag}: ${err}`);
    await shot(`auto-${to}-${stamp(t)}`);
    await pg.evaluate('document.getAnimations().forEach((a) => a.play())');
    await pg.waitForTimeout(900);
  }
}

/** Trang Chọn Ải trên game thật (vòng #17, #18): trang yên, nhấn giữ hạt ngọc thanh trượt, tiêu điểm vào Tự Đẩy Tầng, rê / nhấn / chọn thẻ Ải, nhận Mốc Thưởng (nếu có), công tắc Tự Đẩy Tầng đổi trạng thái; cận cảnh `gc-…`, kiểm khung đen trên ảnh đầy đủ. */
async function gameStage(r: Run, pg: Page, tag: string, bad: string[]): Promise<void> {
  const shot = async (name: string, clip?: string): Promise<void> => {
    const file = `${r.out}/gc-${r.renderer}-${name}-${tag}.png`;
    await pg.screenshot({ path: file });
    const v = blackVerdict(await frameStats(fs.readFileSync(file)));
    if (v) bad.push(`game stage ${name}@${tag}: ${v}`);
    if (clip) await pg.screenshot({ path: file, clip: await clipOf(pg, clip) });
  };
  const frozen = async (name: string, sel: string, t: number, clip: string): Promise<void> => {
    const err = (await pg.evaluate(call(FREEZE, [sel, t]))) as string;
    if (err) bad.push(`game stage ${name}@${tag}: ${err}`);
    await shot(`${name}-${stamp(t)}`, clip);
    await pg.evaluate('document.getAnimations().forEach((a) => a.play())');
    await pg.waitForTimeout(1200);
  };
  if ((await pg.locator('.idle-page:not(.is-leaving)').count()) > 0) {
    await pg.locator(TAB(4)).click();
    await pg.waitForTimeout(900);
  }
  if ((await pg.locator(PICK).count()) === 0) return;
  await openStage(pg);
  await pg.mouse.move(2, 400);
  await pg.waitForTimeout(300);
  await shot('page');
  // Vòng #18: nhấn giữ hạt ngọc của thanh trượt Tầng (viền kim), rồi đưa tiêu điểm bàn phím vào công tắc Tự Đẩy Tầng (trình duyệt phải cuộn nó lên TRÊN chân trang dính).
  if ((await pg.locator(SS_RANGE).count()) > 0) {
    const err = await pointAt(pg, SS_RANGE, true);
    if (err) bad.push(`game stage press-range@${tag}: ${err}`);
    await shot('press-range', SS_TIER);
    await pg.mouse.up();
    await pg.mouse.move(2, 400);
  }
  if ((await pg.locator(SS_AUTO).count()) > 0) {
    await pg.evaluate(`document.querySelector('${SS_AUTO}')?.focus()`);
    await pg.waitForTimeout(300);
    await shot('focus-auto');
    await pg.evaluate(`document.querySelector('${SS_AUTO}')?.blur(); document.querySelector('.idle-page .idle-body')?.scrollTo(0, 0)`);
    await pg.waitForTimeout(200);
  }
  const cards = await pg.locator(`${SS_PATH} .tm-card`).count();
  const other = cards > 1 ? ((await pg.locator(SS_CARD(1)).getAttribute('aria-pressed')) === 'true' ? 2 : 1) : 0;
  if (other) {
    for (const [name, press] of [['hover', false], ['press', true]] as const) {
      const err = await pointAt(pg, SS_CARD(other), press);
      if (err) bad.push(`game stage ${name}@${tag}: ${err}`);
      await shot(name, SS_PATH);
      if (press) {
        await pg.mouse.move(2, 400); // thả ngoài thẻ: không chọn
        await pg.mouse.up();
      }
    }
    await frozen('pick', SS_CARD(other), 110, SS_PATH);
    await frozen('pick', SS_CARD(other === 1 ? 2 : 1), 280, SS_PATH);
  }
  await centerRow(pg, '.ss2-ms');
  for (const t of [200, 560, 820]) {
    if ((await pg.locator(SS_MS).count()) === 0) break;
    await frozen('claim', SS_MS, t, '.ss2-ms');
  }
  if ((await pg.locator(SS_AUTO).count()) === 0) return;
  await centerRow(pg, '.ss2-auto');
  for (const t of [120, 120, 200, 200]) {
    const to = (await pg.locator(SS_AUTO).isChecked()) ? 'off' : 'on';
    await frozen(`auto-${to}`, SS_AUTO, t, '.ss2-auto');
  }
}
