// Chuỗi khung GIỮA chuyển cảnh của vỏ UI idle (`pnpm shots idleui --motion 1`): mở/đổi/đóng trang tab, tab con, Thu Hoạch, Nhật Khóa.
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
  /** Chỉ chụp vùng phần tử này (nới 28 px phía trên): cận cảnh thanh dock. */
  clip?: string;
}

export const MOTION_T = [0, 90, 180, 300];
const VIEWS: Array<[string, number, number]> = [['1280', 1280, 720], ['390', 390, 844]];
const TAB = (i: number): string => `.tm-tabbar .tm-bw-tab:nth-child(${i}) .tm-tab`;
const DOCK = '.idle-dock .tm-tabbar';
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

/** Trang xem `?ui=idle` (không cần server): mỗi mốc một lần tải trang, ảnh `m-<tên>-<bề rộng>-<mốc>.png`. */
export async function motionViewer(r: Run, only: string[], extra: string, bad: string[]): Promise<void> {
  for (const [tag, width, height] of VIEWS) {
    for (const m of MOTIONS) {
      if (only.length && !only.includes(m.name)) continue;
      for (const t of MOTION_T) {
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
          err = (await pg.evaluate(call(FREEZE, [m.click, t]))) as string;
        }
        if (err) bad.push(`${m.name}@${tag}: ${err}`);
        else await pg.screenshot({ path: `${r.out}/m-${m.name}-${tag}-${stamp(t)}.png`, clip: m.clip ? await clipOf(pg, m.clip) : undefined });
        await pg.close();
        if (err) break;
      }
    }
  }
}

/** Game thật (trận chơi tay thử cục bộ trên sân khấu 3D): mở → đổi → đóng trang tab trên MỘT trang; ảnh `g-<renderer>-…`, kiểm khung đen từng ảnh. */
export async function motionGame(r: Run, extra: string, bad: string[]): Promise<void> {
  // [tên, trạng thái đầu (tab đang mở; 4 = Thí Luyện = trang chủ), bấm để chuyển cảnh]
  const steps: Array<[string, number, number]> = [
    ['open', 4, 1],
    ['switch', 1, 3],
    ['close', 1, 4],
  ];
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
    await ctx.close();
  }
}
