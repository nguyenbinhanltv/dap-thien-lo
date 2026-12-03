// Chuỗi khung GIỮA chuyển cảnh của vỏ UI idle (`pnpm shots idleui --motion 1`): mở/đổi/đóng trang tab, tab con, Thu Hoạch, Nhật Khóa, dock, hàng trên cùng, thanh Khoáng + toast.
// Ảnh chụp thường lệch hàng chục ms nên không bắt được chuyển cảnh 180–320 ms; ở đây mọi animation bị DỪNG rồi tua đúng mốc
// (`document.getAnimations()` → `pause()` + `currentTime`; animation đã xong với fill `forwards` thì để yên), hẹn giờ ngắn của trang (gỡ trang đang đóng, gỡ bóng trang cũ) bị hoãn 4 s,
// nên mỗi khung là xác định. `--game 1`: cùng chuỗi mở/đổi/đóng trên GAME THẬT (sân khấu 3D `?idle=mock`, theo `--renderer`) + kiểm khung đen.
import fs from 'node:fs';
import type { Page } from 'playwright';
import { blackVerdict, frameStats } from './blackcheck';
import { waitIdleStage } from './idleScenes';
import type { Run } from './scenario';

/** `click` = bộ chọn phần tử bấm để kích hoạt; `appear` = chuyển cảnh chạy ngay lúc tải (dừng khi phần tử này vừa hiện). */
interface Motion {
  name: string;
  query: string;
  click?: string;
  appear?: string;
  /** Bước chuẩn bị trước khi kích hoạt (mở sẵn panel…). */
  pre?: (pg: Page) => Promise<void>;
  /** Cần phần tử này mới chạy (API cục bộ của trang xem không có Nhật Khóa): thiếu thì bỏ qua, không tính lỗi. */
  needs?: string;
  /** Chỉ chụp vùng phần tử này (nới 28 px phía trên): cận cảnh thanh dock / hàng trên cùng. */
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
const VIEWS: Array<[string, number, number]> = [['1280', 1280, 720], ['390', 390, 844]];
const TAB = (i: number): string => `.tm-tabbar .tm-bw-tab:nth-child(${i}) .tm-tab`;
const DOCK = '.idle-dock .tm-tabbar';
const TOP = '.idle-top';
const GEAR = '.idle-top .tm-bw:first-child button';
const PLUS = '.idle-top .tm-cur-p';
const FOOT = '.idle-dock';
const ORE = '.idle-dock .tm-ore';
const HARVEST = '[data-testid=idle-harvest]';
/** Khung cắt quanh phần tử `sel` (nới lên trên cho phần tab chọn nhô khỏi dải mực). */
async function clipOf(pg: Page, sel: string): Promise<{ x: number; y: number; width: number; height: number } | undefined> {
  const b = await pg.locator(sel).first().boundingBox();
  if (!b) return undefined;
  const y = Math.max(0, b.y - 28);
  return { x: Math.max(0, b.x), y, width: b.width, height: b.y + b.height - y };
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
        await pg.goto(`http://localhost:${r.clientPort}/?mute=1&ui=idle&${extra}&${m.query}`);
        await pg.waitForSelector('[data-testid=idle-shell]', { timeout: 60_000 });
        let err = '';
        if (m.appear) await pg.waitForFunction('window.__frozen === true', undefined, { timeout: 30_000 });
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
        else await pg.screenshot({ path: `${r.out}/m-${m.name}-${tag}-${stamp(t)}.png`, clip: m.clip ? await clipOf(pg, m.clip) : undefined });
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
  for (const [tag, width, height] of VIEWS) {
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
    await ctx.close();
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
