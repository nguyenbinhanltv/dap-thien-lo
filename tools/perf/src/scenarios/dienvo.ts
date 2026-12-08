// Diễn Võ Trường (Đ4, DV2-0c): Soi mỗi loại đối tượng (mặc định khi mở), Thanh thời gian (Dừng → Bước = đúng một khung), Thư viện (DV2-0b),
// Thanh tra (DV2-1b: đổi một núm → chấm đã đổi → Ctrl+Z về gốc, Ctrl+Y làm lại; bộ đo 1 s có tóm tắt), rồi đi qua mọi đấu trường (kể cả Chơi tay)
// và mọi mục của Thanh tra ở mô-đun Trận (= thẻ cũ; vỏ "Xưởng" DV2-0a), mô-đun Vật phẩm (DV2-5a: lưới icon, ba cỡ, chọn món → thẻ, đổi phẩm),
// mỗi bước một ảnh,
// đo khung đen (độ sáng/độ lệch chuẩn vùng giữa), gom lỗi console theo bước, rồi bấm nút "Kiểm toàn bộ" của bảng
// (cùng trình tự, chạy trong trình duyệt) và ghi tóm tắt. Báo cáo: <out>/report.json + report.md.
// Thoát khác 0 khi có lỗi console, khung đen hoặc bước "Kiểm toàn bộ" hỏng.
// Bàn thử FX (DV2-3a): Phát FX lên bia, ảnh mốc trúng + % điểm chói, Chạy hết mọi timeline Kiếm tu + Lâm Thồn (bảng trong report).
// Sự kiện FX (DV2-3b): chọn sự kiện → đổi Cường độ → ảnh khác → Ctrl+Z về gốc → lặp đoạn → lưu thử (ghi một dòng rồi trả file y nguyên).
// Phòng di chuyển (DV2-2c): cả bộ kịch bản lái tự động ở Chơi tay (<tag>-loco.md + bảng trong report), ảnh khung nhỏ bên hông, tờ ảnh bên hông (`--noloco 1` bỏ qua).
// Đo FX (DV2-3c): Chạy hết có cột chói/pool/draw + ảnh chói nhất (<tag>-fx-sweep.md, <tag>-fxthumb/), nút "Đo một lần phát" (đồ thị), đòn quái ở mô-đun Chiêu
// (vạch báo + vùng thật + đo), kiểm khớp #C80 (Lôi Đình Kiếm Ý 5 Ngân Long ở trang chơi tay, bộ đọc của phòng tập so với harness #C80; `--noc80 1` bỏ qua).
//   pnpm shots dienvo --out <thư mục> [--renderer webgl2] [--style thuymac|goc] [--level 20] [--nocheck 1] [--nofx 1] [--noloco 1]
// Bộ hồi quy (DV2-6a): `--suite` chạy như trên (không cần người) + đo draw/CPU sân khấu chơi tay (cách `shots idlestage --mode action`), gom số đo thành MỐC
// (bảng chiêu, #C80, bảng quái, phòng di chuyển, sân khấu chơi tay) và so với mốc đã ghi (JSON ngoài repo, `--baseline <file>`, mặc định
// `D:\claude-tmp\dv2-baseline\<renderer>.json`; chưa có thì ghi mới); lùi quá ngưỡng (`tools/perf/src/lib/dvBaseline.ts` `REGRESS_TOL`) → thoát khác 0, trừ
// khi có `--allow-regress` (chỉ cảnh báo). `--full` = Kiểm toàn bộ bản đủ + đo sân khấu 40 s (bản ngắn 20 s). `--update-baseline` ghi đè mốc bằng lần này.
// `--suite` đặt `SHOT_GOTO_MS` mặc định 180 s (lần tải đầu khi ổ bận) nếu chưa đặt.
// Luôn tắt tiếng (?mute=1, Chrome --mute-audio). Trình tự trong client: apps/client/src/game/dienvo/check.ts.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page, Request } from 'playwright';
import { dienvoUrl, gameUrl, watchErrors } from '../lib/browser';
import { ROOT } from '../lib/devserver';
import { blackVerdict, frameStats, glarePct, imgDiff, type FrameStats } from '../lib/blackcheck';
import { compareBaseline, idleMark, locoMark, monSkew, parseBaseline, regressMarkdown, type DvBaseline, type IdleMark } from '../lib/dvBaseline';
import { env, flag, gotoMs, opt } from '../lib/env';
import { gm, waitLevel } from '../lib/game';
import type { Run, Scenario } from '../lib/scenario';
import { writeJson } from '../lib/shot';
import sharp from 'sharp';
import type { DienVoFxMeasure, DienVoFxRow, DienVoG1, DienVoMonRow } from '../lib/window';

/** Giữ khớp DV_ARENAS / DV_SECTIONS / ACTION_SECTIONS / DV_MODULES của client (công cụ không import mã client). */
const REPLAY_ARENAS = ['dummy', 'stage', 'monster', 'boss', 'tower', 'pvp'];
const SECTIONS = ['scene', 'play', 'fx', 'time', 'hud', 'ui', 'cam', 'log'];
const ACTION_SECTIONS = ['play', 'time', 'hud', 'log'];
const MODULES = ['battle', 'skill', 'char', 'monster', 'item', 'check'];
/** Giữ khớp SOI_STEPS (check.ts) và STEP_SEC (transport.ts). */
const SOI_KINDS = ['char', 'clip', 'skill', 'monster', 'boss', 'item'];
const STEP_SEC = 1 / 60;
/** Giữ khớp C80_REF / C80_TOL / GLARE_LIMIT của apps/client/src/game/dienvo/fxMeterData.ts (công cụ không import mã client). */
const C80_REF = { webgpu: { l250: 0.439, l235: 5.54 }, webgl2: { l250: 0.412, l235: 5.7 } } as const;
const C80_TOL = { l250: 0.1, l235: 0.8 } as const;
const C80_OFFS = [0.2, 0.3, 0.36, 0.44, 0.52, 0.6, 0.7];
const FLAG_MD: Record<string, string> = { glare: 'chói', hot: 'nóng', drop: 'bỏ ô', draw: 'draw', noread: 'không đọc' };

interface C80Row {
  off: number;
  app: { l235: number; l250: number; mean: number } | null;
  /** ảnh chụp trang (có HUD DOM, đúng cách #C80) */
  shot: { l235: number; l250: number; mean: number };
  /** ảnh chụp cùng khung chỉ còn canvas (ẩn HUD DOM): cái bộ đọc thấy */
  bare: { l235: number; l250: number; mean: number };
}
interface C80Result {
  renderer: string;
  ref: { l250: number; l235: number };
  app: { l250: number; l235: number; at250: number; at235: number };
  shot: { l250: number; l235: number };
  rows: C80Row[];
  path: string;
  /** khớp số #C80 trong sai số (cảnh báo khi lệch) */
  ok: boolean;
  /** bộ đọc khớp ảnh chụp của cùng khung ở mọi mốc (hỏng khi lệch) */
  okShot: boolean;
  dShot: { l250: number; l235: number };
}

/** % điểm luma ≥ 235 / ≥ 250 của ảnh chụp (luma Rec.709 trên RGB 8 bit, đúng công thức harness #C80 `loidinh.mjs`). */
async function lumaPct(png: Buffer): Promise<{ l235: number; l250: number; mean: number }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let hot = 0;
  let white = 0;
  for (let i = 0; i + 2 < data.length; i += info.channels) {
    const l = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    sum += l;
    if (l >= 235) hot++;
    if (l >= 250) white++;
  }
  const n = info.width * info.height;
  return { l235: (hot * 100) / n, l250: (white * 100) / n, mean: sum / n };
}

const pct2 = (v: number): string => v.toFixed(2);

/** Bảng "Chạy tất cả chiêu" bản đủ: ảnh thu nhỏ ra file (data URL → jpg), markdown kèm ảnh. Trả bảng; xóa `thumb` khỏi dòng (report.json gọn). */
function writeSweep(out: string, tag: string, rows: DienVoFxRow[]): string {
  const dir = `${tag}-fxthumb`;
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  const cols = ['timeline', 'chiêu', 'ảnh chói nhất', 'phát', 'lỗi', '≥235 đỉnh %', '≥250 đỉnh %', 'nền ≥235/≥250 %', 'lúc s', 'pool ô/job/bỏ', 'draw mốc→đỉnh', 'tam giác', 'cờ'];
  const lines = [`| ${cols.join(' | ')} |`, `|${cols.map(() => ' --- |').join('')}`];
  for (const x of rows) {
    let img = '–';
    const b64 = x.thumb.startsWith('data:image/') ? x.thumb.split(',')[1] : '';
    if (b64) {
      const f = `${dir}/${x.id}.jpg`;
      fs.writeFileSync(path.join(out, f), Buffer.from(b64, 'base64'));
      img = `![](${f})`;
    }
    x.thumb = img === '–' ? '' : img.slice(4, -1);
    const lum = x.samples ? [pct2(x.l235), pct2(x.l250), `${pct2(x.b235)} / ${pct2(x.b250)}`, x.at.toFixed(2)] : ['–', '–', '–', '–'];
    const flags = x.flags.map((f) => FLAG_MD[f] ?? f).join(', ') || '–';
    lines.push(`| ${[x.id, `${x.owner}:${x.skill}`, img, x.played ? 'có' : 'KHÔNG', x.errors.length, ...lum, `${x.busy}/${x.jobs}/${x.drops}`, `${x.draw0}→${x.draw}`, x.tris, flags].join(' | ')} |`);
  }
  const md = lines.join('\n');
  fs.writeFileSync(path.join(out, `${tag}-fx-sweep.md`), `# Chạy tất cả chiêu (${tag})\n\n${md}\n`);
  return md;
}

/** Mô-đun có cây ở Thư viện mà chọn mục không dựng lại trận (Trận: chọn cảnh = đổi đấu trường, đã đo ở bước đấu trường). Giữ khớp LIB_CHECK_MODULES. */
const LIB_MODULES = ['skill', 'char', 'monster', 'item'];

interface Row {
  step: string;
  file: string;
  frame: FrameStats;
  black: string | null;
  drawCalls: number;
  triangles: number;
  backend: string;
  errors: string[];
}

const tid = (pg: Page, id: string) => pg.locator(`[data-testid="${id}"]`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** File mốc mặc định của bộ hồi quy: `DV_BASELINE_DIR`, không thì `D:\claude-tmp\dv2-baseline` (Windows) / thư mục tạm của máy. */
const baselineFile = (tag: string): string =>
  path.resolve(opt('--baseline', path.join(env('DV_BASELINE_DIR', process.platform === 'win32' ? 'D:\\claude-tmp\\dv2-baseline' : path.join(os.tmpdir(), 'dv2-baseline')), `${tag}.json`)));

/**
 * Draw/CPU sân khấu chơi tay cho mốc (DV2-6a): đúng cách `pnpm shots idlestage --mode action` (trận thử cục bộ Kiếm tu cấp 8 Ải 1 Tầng 1, preset high,
 * nền Thủy Mặc, tự lái, bọc `Game.frame()`), `secs` giây.
 */
async function idlePerf(r: Run, secs: number): Promise<IdleMark & { backend: string }> {
  const { ctx, page: ip } = await r.open({
    name: 'DvIdle',
    quality: 'high',
    viewport: [1280, 720],
    seenIntro: true,
    query: { quiet: 1, room: 'v2', game: 'idle', idle: 'mock', play: 'action', path: 'kiem_tu', level: 8, stage: 'ai_nk_1', tier: 1, seed: 1, style: 'thuymac' },
  });
  try {
    await gm(ip, 'dvt v2');
    await waitLevel(ip, 'dien_vo_v2');
    if (!(await ip.evaluate(() => window.__game!.labFloor('thuymac')))) throw new Error('idle: không đặt được nền thuymac');
    await gm(ip, 'god on', 1500);
    await ip.waitForFunction(() => !!(window as unknown as { __action?: unknown }).__action, undefined, { timeout: 60_000 });
    await ip.evaluate(() => {
      (window as unknown as { __action: { autopilot(on: boolean): void } }).__action.autopilot(true);
      const g = window.__game as unknown as Record<string, any>;
      const P = { f: [] as number[][] };
      (window as unknown as { __ap: typeof P }).__ap = P;
      const frame = g.frame;
      g.frame = function (this: unknown) {
        const t0 = performance.now();
        frame.call(g);
        P.f.push([performance.now() - t0, g.renderer.info.render.drawCalls ?? g.renderer.info.render.calls, g.renderer.info.render.triangles]);
      };
    });
    await wait(secs * 1000);
    const f = await ip.evaluate(() => (window as unknown as { __ap: { f: number[][] } }).__ap.f);
    const backend = String((await ip.evaluate(() => window.__game!.info())).backend).toLowerCase();
    return { ...idleMark(f), backend };
  } finally {
    await ctx.close();
  }
}

export default {
  name: 'dienvo',
  desc: 'Diễn Võ Trường: mọi đấu trường (kể cả Chơi tay) + mọi mục Thanh tra, mỗi bước một ảnh, khung đen, lỗi console, nút Kiểm toàn bộ; report.json/md',
  usage: '[--style thuymac|goc] [--level 20] [--nocheck 1] [--nofx 1] [--noloco 1] [--noc80 1] [--suite [--full] [--baseline <file>] [--allow-regress] [--update-baseline] [--note <chữ>]]',
  prepare() {
    // bộ hồi quy chạy không người: lần tải đầu (ổ bận, Vite nạp module lần đầu) có thể quá 30 s của Playwright
    if (flag('--suite') && !process.env.SHOT_GOTO_MS) process.env.SHOT_GOTO_MS = '180000';
  },
  async run(r) {
    const suite = flag('--suite');
    const fullCheck = flag('--full') || opt('--full', '0') === '1';
    const allowRegress = flag('--allow-regress');
    const style = opt('--style', 'thuymac');
    const level = opt('--level', '20');
    const runCheck = opt('--nocheck', '0') !== '1';
    const runFx = opt('--nofx', '0') !== '1';
    const runLoco = opt('--noloco', '0') !== '1';
    const runC80 = opt('--noc80', '0') !== '1';
    const ctx = await r.browser.newContext({ viewport: { width: 1280, height: 720 } });
    const pg = await ctx.newPage();
    const all = watchErrors(pg, { into: r.errors });
    const rows: Row[] = [];
    const tag = r.renderer === 'webgl2' ? 'webgl2' : 'webgpu';

    const shoot = async (step: string, from: number): Promise<void> => {
      const file = `${tag}-${step.replace(':', '-')}.png`;
      const png = await pg.screenshot({ path: path.join(r.out, file) });
      const frame = await frameStats(png);
      const m = await pg.evaluate(() => window.__dienvo!.meters());
      const row: Row = {
        step,
        file,
        frame,
        black: blackVerdict(frame),
        drawCalls: m.drawCalls,
        triangles: m.triangles,
        backend: m.backend,
        errors: all.slice(from),
      };
      rows.push(row);
      console.log(
        `  ${step.padEnd(14)} ${file}  lum ${frame.lum} std ${frame.std}  draw ${m.drawCalls}  ${row.black ?? 'ok'}  lỗi ${row.errors.length}`,
      );
    };
    /** Mở mục của Thanh tra như người dùng: mô-đun Trận → bấm tiêu đề mục nếu đang gập → chờ ruột mục hiện. */
    const openSec = async (k: string): Promise<void> => {
      await tid(pg, 'dienvo-mod-battle').click();
      const h = tid(pg, `dienvo-sec-${k}`);
      if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click();
      await tid(pg, `dienvo-panel-${k}`).waitFor({ timeout: 10_000 });
    };
    const arenaOn = (a: string) =>
      pg.waitForFunction((x) => window.__dienvo?.scene.running.arena === x, a, { timeout: 60_000, polling: 250 });

    // trang riêng `/dienvo`; `field=soi`: mở Soi dù có `level` (tham số cảnh mở Phát lại); `/dienvo` trơn vào Soi đã có test ở field.test.ts
    const url = dienvoUrl(
      r.clientPort,
      { field: 'soi', auto: `dvshot${Date.now() % 10000}`, style, level },
      { renderer: r.renderer },
    );
    await pg.goto(url, { waitUntil: 'load', timeout: gotoMs() });
    await pg.waitForFunction(() => !!window.__dienvo, undefined, { timeout: 120_000, polling: 250 });
    await wait(3000);

    // 0) vỏ "Xưởng" (DV2-0a): mọi mô-đun bấm được (chưa có nội dung thì hiện "sắp có"), phím 1/2/3 thu gọn/mở từng cột
    {
      const from = all.length;
      for (const m of MODULES) {
        await tid(pg, `dienvo-mod-${m}`).click();
        // Thanh tra (DV2-1b): mọi mô-đun có tiêu đề đối tượng + mục Núm (có núm, hoặc "sắp có" khi sổ núm chưa có nhóm của mô-đun)
        await tid(pg, 'dienvo-insp-sel').waitFor({ timeout: 10_000 });
        // Vật phẩm (DV2-5a): không có mục Núm; Thanh tra có điều khiển thẻ món đồ, ô sân là tấm lưới icon
        if (m === 'item') {
          await tid(pg, 'dienvo-items-insp').waitFor({ timeout: 10_000 });
          await tid(pg, 'dienvo-items-grid').waitFor({ timeout: 10_000 });
        } else if ((await tid(pg, 'dienvo-ib-knobs').getAttribute('aria-expanded')) === 'true')
          await pg.locator('[data-testid="dienvo-insp-soon"], [data-testid="dienvo-knobs"]').first().waitFor({ timeout: 10_000 });
        // Thư viện (DV2-0b): mọi mô-đun trừ Kiểm có cây; Kiểm hiện "sắp có"
        await tid(pg, m === 'check' ? 'dienvo-lib-soon' : 'dienvo-lib-tree').waitFor({ timeout: 10_000 });
      }
      await tid(pg, 'dienvo-mod-battle').click();
      await tid(pg, 'dienvo-status').waitFor({ timeout: 10_000 });
      const shell = () => tid(pg, 'dienvo').evaluate((el) => [el.dataset.lib, el.dataset.insp, el.dataset.dock].join(','));
      if ((await shell()) !== 'true,true,true') all.push(`vỏ: cột không mở đủ lúc đầu (${await shell()})`);
      await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // phím cột không bắt khi đang gõ trong ô nhập
      for (const k of ['1', '2', '3']) await pg.keyboard.press(k);
      if ((await shell()) !== 'false,false,false') all.push(`vỏ: phím 1/2/3 không thu gọn cột (${await shell()})`);
      for (const k of ['1', '2', '3']) await pg.keyboard.press(k);
      if ((await shell()) !== 'true,true,true') all.push(`vỏ: phím 1/2/3 không mở lại cột (${await shell()})`);
      await wait(300);
      await shoot('shell', from);
    }

    // 0b) Soi: mỗi loại đối tượng một ảnh (chọn qua `__dienvo.select` như Thư viện sẽ làm), chờ dựng xong, không lỗi
    {
      const mode = await pg.evaluate(() => window.__dienvo!.field.mode);
      if (mode !== 'soi') all.push(`soi: sân mở ở ${mode}, không phải Soi`);
      await tid(pg, 'dienvo-field-soi').waitFor({ timeout: 10_000 });
      for (const k of SOI_KINDS) {
        const from = all.length;
        await pg.evaluate(async (x) => {
          const d = window.__dienvo!;
          const s = await d.viewer!.sample(x);
          if (!(await d.select(s.kind, s.id, s.owner))) throw new Error(`soi: Thư viện không có ${s.kind}:${s.id}`);
        }, k);
        await pg.waitForFunction(
          (x) => {
            const v = window.__dienvo?.viewer;
            return !!v && v.active && !v.busy && v.shown.kind === x;
          },
          k,
          { timeout: 60_000, polling: 250 },
        );
        await wait(k === 'skill' ? 6500 : 2500);
        const err = await pg.evaluate(() => window.__dienvo!.viewer!.error);
        if (err) all.push(`soi ${k}: lỗi dựng ${err}`);
        await shoot(`soi:${k}`, from);
      }
    }

    // 0c) Thanh thời gian: Dừng → Bước 1 khung → đồng hồ tăng đúng 1/60 s → Chạy lại
    {
      const from = all.length;
      await pg.evaluate(async (x) => {
        const d = window.__dienvo!;
        const s = await d.viewer!.sample(x);
        await d.select(s.kind, s.id, s.owner);
      }, 'skill');
      await wait(2500);
      const clock = async (): Promise<number> => Number(await tid(pg, 'dienvo-tl-clock').getAttribute('data-clock'));
      if (!(await pg.evaluate(() => window.__dienvo!.time.paused))) await tid(pg, 'dienvo-tl-play').click();
      await wait(400);
      const c0 = await clock();
      await tid(pg, 'dienvo-tl-step').click();
      await wait(500);
      const d = (await clock()) - c0;
      if (Math.abs(d - STEP_SEC) > 0.002) all.push(`thời gian: Bước 1 khung cộng ${d.toFixed(4)} s (cần ${STEP_SEC.toFixed(4)})`);
      console.log(`  thời gian: Bước 1 khung → đồng hồ +${d.toFixed(4)} s`);
      await shoot('time', from);
      await tid(pg, 'dienvo-tl-play').click();
    }

    // 0d) Clip ba model (DV2-2a): Soi clip `atk_1` (`CHECK_CLIP`) → cả ba model (Kiếm tu nam/nữ, Lâm Thồn) nạp → bấm mốc trúng đầu trên Thanh thời gian
    //     → Dừng, mọi model đứng đúng mốc (± 1 khung 1/30 s); rồi clip `base_run`: mốc chạm đất (suy từ xương chân) có ở cả ba model
    {
      const from = all.length;
      await tid(pg, 'dienvo-mod-char').click();
      await pg.evaluate(() => {
        window.__dienvo!.anim.pickClip('atk_1', 'kiem_tu');
        window.__dienvo!.anim.models('all');
      });
      const ready = (): Promise<boolean> =>
        pg
          .waitForFunction(
            () => {
              const l = window.__dienvo?.anim.lineup();
              return (
                !!l && window.__dienvo?.viewer?.shown.kind === 'clip' && l.models.length === 3 && l.models.every((m) => m.ready && m.hasA)
              );
            },
            undefined,
            { timeout: 60_000, polling: 250 },
          )
          .then(
            () => true,
            () => false,
          );
      if (!(await ready()))
        all.push(`clip ba model: model chưa nạp đủ (${JSON.stringify(await pg.evaluate(() => window.__dienvo!.anim.lineup().models))})`);
      await wait(1200);
      const hit = tid(pg, 'dienvo-tl-mark-hit').first();
      if (await hit.count()) {
        await hit.click();
        await wait(500);
        const l = await pg.evaluate(() => ({ paused: window.__dienvo!.time.paused, ...window.__dienvo!.anim.lineup() }));
        const off = l.models.filter((m) => Math.abs(m.tA - l.t) > 1 / 30 + 1e-6);
        if (!l.paused) all.push('clip ba model: bấm mốc không Dừng');
        if (Math.abs(l.t - 0.233) > 1 / 30 + 1e-3) all.push(`clip ba model: mốc trúng ở ${l.t.toFixed(3)} s (dữ liệu atk_1 0,233 s; Lâm Thồn 0,267 s)`);
        if (off.length) all.push(`clip ba model: model lệch mốc ${JSON.stringify(off)}`);
        console.log(
          `  clip ba model: atk_1 mốc trúng ${l.t.toFixed(3)} s, mốc từng model ${l.models.map((m) => `${m.g}=${m.tA.toFixed(3)}`).join(' ')}`,
        );
      } else all.push('clip ba model: Thanh thời gian không có mốc trúng của atk_1');
      await shoot('anim3', from);
      const from2 = all.length;
      await pg.evaluate(() => window.__dienvo!.anim.pickClip('base_run', 'kiem_tu'));
      await pg.waitForFunction(() => window.__dienvo?.anim.lineup().clip === 'base_run' && !window.__dienvo.viewer?.busy, undefined, {
        timeout: 30_000,
        polling: 250,
      });
      await ready();
      await wait(1000);
      const feet = await pg.evaluate(() =>
        window.__dienvo!.anim.marks().map((m) => ({ g: m.g, n: m.a.filter((x) => x.kind === 'foot' && x.src === 'infer').length })),
      );
      console.log(`  clip ba model: base_run mốc chạm đất (suy) ${feet.map((f) => `${f.g}=${f.n}`).join(' ')}`);
      if (feet.length !== 3 || feet.some((f) => f.n < 2)) all.push(`clip ba model: base_run thiếu mốc chạm đất ${JSON.stringify(feet)}`);
      await pg.evaluate(() => window.__dienvo!.time.setPaused(false));
      await wait(600);
      await shoot('anim-run', from2);

      // 0d') Lớp xử lý sau mixer (DV2-2b): clip `base_run`, chỉ Kiếm tu nam, "Chạy tại chỗ" → Dừng; mỗi lớp đang áp: tắt → khung xương đổi
      //      (≥ 2 mm), bật lại → về như cũ (≤ 0,5 mm); ảnh trước/sau khi tắt lớp nặng nhất; lớp vẽ kiểm tra bật hết → có nét, 1 draw, số đo trừ ra
      const from3 = all.length;
      await pg.evaluate(() => {
        const d = window.__dienvo!;
        d.anim.lab.setShow('m');
        d.anim.lab.setDrive(true);
        d.layers.allOn();
        d.time.setPaused(false);
      });
      await wait(1500);
      await pg.evaluate(() => window.__dienvo!.time.setPaused(true));
      await wait(300);
      // diff tính ở Node: hàm đặt tên trong `page.evaluate` bị tsx chèn `__name` (không có trong trang)
      const snap = async (): Promise<number[]> => pg.evaluate(() => Array.from(window.__dienvo!.layers.snapshot()));
      const diff = (a: number[], b: number[]): number => {
        if (a.length !== b.length || !a.length) return Infinity;
        let m = 0;
        for (let i = 0; i < a.length; i += 3) m = Math.max(m, Math.hypot(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, a[i + 2]! - b[i + 2]!));
        return m;
      };
      const rows = await pg.evaluate(() => window.__dienvo!.layers.list().map((r) => ({ id: r.id, w: r.w, v: r.v, unit: r.unit })));
      // chờ theo KHUNG (như `layerFlip` của bước Kiểm): lúc Dừng playhead vẫn nhích rất chậm, nên "về như cũ" so với độ trôi đo cùng số khung
      const frames = (n: number): Promise<void> =>
        pg.evaluate(async (k) => {
          for (let i = 0; i < k; i++) await new Promise((r) => requestAnimationFrame(() => r(0)));
        }, n);
      const lay = {
        rows: rows.map((r) => `${r.id}=${r.w.toFixed(2)}`),
        out: [] as { id: string; w: number; off: number; back: number; limit: number; need: number }[],
      };
      for (const r of rows.filter((x) => x.w > 0.02)) {
        const a = await snap();
        await pg.evaluate((id) => window.__dienvo!.layers.off(id), r.id);
        await frames(2);
        const b = await snap();
        await pg.evaluate((id) => window.__dienvo!.layers.on(id), r.id);
        await frames(2);
        const c = await snap();
        await frames(2);
        const drift = diff(c, await snap());
        // như `layerDiffMin`: lớp đo bằng cm đang dời ít chỉ cần dời nửa số đọc
        const need = r.unit === 'cm' ? Math.min(0.002, 0.005 * Math.abs(r.v)) : 0.002;
        lay.out.push({ id: r.id, w: r.w, off: diff(a, b), back: diff(a, c), limit: 0.0005 + 2 * drift, need });
      }
      console.log(`  lớp xử lý: trọng số ${lay.rows.join(' ')}`);
      for (const o of lay.out) {
        console.log(
          `    ${o.id.padEnd(8)} w ${o.w.toFixed(2)}  tắt → lệch ${(o.off * 1000).toFixed(1)} mm (cần ${(o.need * 1000).toFixed(1)})  bật lại → ${(o.back * 1000).toFixed(2)} mm (ngưỡng ${(o.limit * 1000).toFixed(2)})`,
        );
        if (!(o.off >= o.need)) all.push(`lớp xử lý: tắt ${o.id} không đổi hình (${(o.off * 1000).toFixed(2)} mm)`);
        if (!(o.back <= o.limit)) all.push(`lớp xử lý: bật lại ${o.id} không về như cũ (${(o.back * 1000).toFixed(2)} mm)`);
      }
      if (lay.out.length < 3) all.push(`lớp xử lý: chỉ ${lay.out.length} lớp đang áp khi chạy tại chỗ (${lay.rows.join(' ')})`);
      await tid(pg, 'dienvo-layers').waitFor({ timeout: 10_000 });
      await shoot('layers', from3);
      const heavy = [...lay.out].sort((a, b) => b.off - a.off)[0];
      if (heavy) {
        await pg.evaluate((id) => window.__dienvo!.layers.off(id), heavy.id);
        await wait(300);
        await shoot(`layers-off-${heavy.id}`, all.length);
        await pg.evaluate(() => window.__dienvo!.layers.allOn());
        await wait(200);
      }
      const from4 = all.length;
      const draw0 = await pg.evaluate(() => window.__dienvo!.meters().drawCalls);
      await pg.evaluate(() => window.__dienvo!.debugDraw.set('all', true));
      await wait(400);
      const dst = await pg.evaluate(() => ({ ...window.__dienvo!.debugDraw.stats(), draw: window.__dienvo!.meters().drawCalls }));
      console.log(`  lớp vẽ kiểm tra: ${dst.segs} nét, ${dst.draws} draw (đã trừ: số đo ${draw0} → ${dst.draw})`);
      if (!(dst.segs > 0) || dst.draws !== 1) all.push(`lớp vẽ kiểm tra: ${dst.segs} nét, ${dst.draws} draw`);
      if (Math.abs(dst.draw - draw0) > 2) all.push(`lớp vẽ kiểm tra: số đo draw đổi ${draw0} → ${dst.draw} (phải trừ lớp vẽ)`);
      await shoot('draw', from4);
      await pg.evaluate(() => {
        const d = window.__dienvo!;
        d.debugDraw.set('all', false);
        d.anim.lab.setDrive(false);
        d.anim.lab.setShow('all');
        d.time.setPaused(false);
      });
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 0e) Mô-đun Quái (DV2-4a): "Mở tất cả" (`__dienvo.mon.sweep()`: MỌI quái + MỌI Ải Chủ: tải được, lỗi console, chiều cao, lọt khung camera,
    //     số clip, clip chuẩn thiếu) → <tag>-mon-sweep.json + bảng trong report.md; rồi soi vài boss cao nhất, bật khung camera game (Biển Quái
    //     26 m), phát clip đòn: Thanh thời gian có mốc trúng (dữ liệu) hoặc ghi "chưa có mốc"; mỗi boss một ảnh.
    let monRows: DienVoMonRow[] = [];
    let monMd = '';
    let monG1: DienVoG1 | null = null;
    {
      const from = all.length;
      await tid(pg, 'dienvo-mod-monster').click();
      const t0 = Date.now();
      monRows = await pg.evaluate(() => window.__dienvo!.mon.sweep());
      monMd = await pg.evaluate(() => window.__dienvo!.mon.markdown());
      const sum = await pg.evaluate(() => window.__dienvo!.mon.summary());
      writeJson(r.out, `${tag}-mon-sweep.json`, { summary: sum, rows: monRows });
      console.log(
        `  quái: duyệt ${sum.total} mục trong ${((Date.now() - t0) / 1000).toFixed(0)} s: tải ${sum.loaded}, khối ${sum.block}, lỗi ${sum.errors}, tràn khung ${JSON.stringify(sum.over)}, thiếu clip chuẩn ${sum.missing}`,
      );
      // DV2-4b ("Chạy tất cả quái"): mỗi mục tung từng đòn trên ActionSim cục bộ; cờ thiếu clip / cỡ lạ / lệch khung trúng > 50 ms (cờ chỉ báo, không làm hỏng)
      console.log(
        `  quái: đòn đo được ${sum.attacks}, không ra đòn ${sum.harmless}, cờ ${JSON.stringify(sum.flags)}, lệch lớn nhất ${sum.skewMax} ms; tràn khung Biển Quái ${sum.overIds.horde.length}, Chơi tay ${sum.overIds.action.length}`,
      );
      for (const x of monRows.filter((x) => x.loaded && !x.harmless && !(x.atk.basic && x.atk.basic.dmg > 0)))
        all.push(`quái ${x.kind}:${x.id}: không đo được đòn thường trên mô phỏng`);
      for (const x of monRows.filter((x) => !x.loaded)) all.push(`quái ${x.kind}:${x.id}: không tải được (${x.why})`);
      for (const x of monRows.filter((x) => x.errors.length))
        all.push(`quái ${x.kind}:${x.id}: ${x.errors.length} lỗi console (${x.errors[0]})`);
      await tid(pg, 'dienvo-mon-table').waitFor({ timeout: 10_000 });
      await shoot('mon-sweep', from);
      // boss cao nhất (mỗi con quái một lần)
      const seen = new Set<string>();
      const tall = [...monRows]
        .filter((x) => x.loaded && !x.block)
        .sort((a, b) => b.top - a.top)
        .filter((x) => {
          if (seen.has(x.enemy)) return false;
          seen.add(x.enemy);
          return true;
        })
        .slice(0, 3);
      for (const x of tall) {
        const f2 = all.length;
        await pg.evaluate(({ id, kind }) => window.__dienvo!.mon.pick(id, kind), { id: x.id, kind: x.kind });
        await pg.waitForFunction(
          (e) => {
            const d = window.__dienvo!;
            return !d.viewer?.busy && d.mon.state().id === e && !!d.mon.state().size;
          },
          x.enemy,
          { timeout: 60_000, polling: 250 },
        );
        // clip đòn: clip của vai `attack` (không có thì clip đầu có mốc trúng)
        const clip = await pg.evaluate(() => {
          const cs = window.__dienvo!.mon.clips();
          return (cs.find((c) => c.roles.includes('attack')) ?? cs.find((c) => c.hits.length) ?? cs[0])?.name ?? '';
        });
        await pg.evaluate((c) => window.__dienvo!.mon.play(c), clip);
        await pg.evaluate(() => window.__dienvo!.mon.frame(true, 'horde'));
        await wait(1500);
        const hits = await pg.evaluate(() => window.__dienvo!.mon.marks().flatMap((m) => m.a.filter((k) => k.kind === 'hit')).length);
        const tl = await tid(pg, 'dienvo-tl-tracks')
          .innerText()
          .catch(() => '');
        const marked = hits > 0 ? (await tid(pg, 'dienvo-tl-mark-hit').count()) > 0 : tl.includes('chưa có mốc');
        if (!marked) all.push(`quái ${x.id}: clip ${clip} không có mốc trúng trên Thanh thời gian mà cũng không ghi "chưa có mốc"`);
        if (!(await tid(pg, 'dienvo-mon-frame-box').isVisible())) all.push(`quái ${x.id}: không thấy khung camera game`);
        const st = await pg.evaluate(() => window.__dienvo!.mon.state());
        console.log(
          `  quái ${x.id} (${x.enemy}): đỉnh ${st.size?.top.toFixed(2)} m, clip ${clip} mốc trúng ${hits}, khung Biển Quái ${st.fits.horde?.fits ? 'lọt' : 'TRÀN'} (cao ${Math.round((st.fits.horde?.fill ?? 0) * 100)}%)`,
        );
        await shoot(`mon-${x.id}`, f2);
      }
      // khung mặc định (bệ + bóng người + thước) của boss cuối
      if (tall.length) {
        const f3 = all.length;
        await pg.evaluate(() => window.__dienvo!.mon.frame(false));
        await wait(1200);
        await shoot('mon-soi', f3);
      }
      // DV2-4b: nút "Đánh" — Ải Chủ có đặc chiêu tung đặc chiêu (vạch báo + viền vùng thật + ba mốc trên Thanh thời gian), quái thường tung đòn thường;
      // thử cảm giác trúng đòn lên hình nộm; bầy Biển Quái 300 con của quái đang soi + đo G1 qua bộ đo
      {
        const pickMon = async (id: string, kind: 'monster' | 'boss', enemy: string): Promise<void> => {
          await pg.evaluate(({ id, kind }) => window.__dienvo!.mon.pick(id, kind), { id, kind });
          await pg.waitForFunction(
            (e) => {
              const d = window.__dienvo!;
              return !d.viewer?.busy && d.mon.state().id === e && !!d.mon.state().size && !!d.mon.strike()?.can.basic;
            },
            enemy,
            { timeout: 60_000, polling: 250 },
          );
        };
        const boss = monRows.find((x) => x.loaded && !x.block && x.kind === 'boss' && x.atk.special);
        const plain = monRows.find((x) => x.loaded && !x.block && x.kind === 'monster' && x.cls === 'mon');
        for (const [x, kind] of [
          [boss, 'special'],
          [plain, 'basic'],
        ] as const) {
          if (!x) {
            all.push(`quái: không có mục ${kind === 'special' ? 'Ải Chủ có đặc chiêu' : 'quái thường'} để thử nút Đánh`);
            continue;
          }
          const f4 = all.length;
          await pickMon(x.id, x.kind, x.enemy);
          // chụp giữa đòn (vạch báo đang kín dần + viền vùng thật), rồi chờ xong để đọc ba mốc
          const res = pg.evaluate((k) => window.__dienvo!.mon.attack(k), kind);
          await wait(kind === 'special' ? 450 : 200);
          await shoot(`mon-attack-${kind}-mid`, f4);
          const r4 = await res;
          await wait(150);
          const marks = await tid(pg, 'dienvo-tl-mark-dmg').count();
          console.log(
            `  đánh ${x.id} (${kind}): ${r4 ? `sát thương ${Math.round(r4.dmg * 1000)} ms, khung trúng ${r4.hit === null ? '–' : Math.round(r4.hit * 1000)} ms, vạch kín ${r4.tele === null ? '–' : Math.round(r4.tele * 1000)} ms, lệch ${r4.skewHit ?? '–'} ms, vùng ${r4.zone ? `${r4.zone.at} r=${r4.zone.r}` : '–'}` : 'KHÔNG ra đòn'}`,
          );
          if (!r4 || !(r4.dmg > 0)) all.push(`đánh ${x.id} (${kind}): không có khung sát thương`);
          else {
            if (!r4.zone) all.push(`đánh ${x.id} (${kind}): không dò được vùng sát thương thật`);
            if (kind === 'special' && r4.tele === null) all.push(`đánh ${x.id}: đặc chiêu không có vạch báo kín`);
            if (!marks) all.push(`đánh ${x.id} (${kind}): Thanh thời gian không có mốc sát thương`);
          }
          await shoot(`mon-attack-${kind}`, f4);
        }
        // cảm giác trúng đòn lên hình nộm (hiện hình nộm ở chỗ bia) và lên quái
        const f5 = all.length;
        const feel = await pg.evaluate(() => [window.__dienvo!.mon.hitfeel('dummy', 'all'), window.__dienvo!.mon.hitfeel('mon', 'knock')]);
        if (!feel[0] || !feel[1]) all.push(`cảm giác trúng đòn: ${JSON.stringify(feel)}`);
        await wait(60);
        await shoot('mon-feel', f5);
        // bầy 300 con của quái đang soi + G1 qua bộ đo (số đo nhanh; cổng thật là `pnpm shots horde --mode sim`)
        const f6 = all.length;
        const g1 = await pg.evaluate(() => window.__dienvo!.mon.horde(300, { measure: 2500 }));
        console.log(
          `  bầy trong phòng: ${g1 ? `${g1.crowd} con ${g1.mon}, draw p95 ${g1.drawP95}, CPU p95 ${g1.cpuP95} ms → G1 ${g1.ok ? 'đạt' : 'CHƯA đạt'} (${g1.view})` : 'không đo được'}`,
        );
        if (!g1 || g1.crowd < 300) all.push(`bầy trong phòng: ${g1 ? `chỉ ${g1.crowd} con` : 'không sinh/đo được'}`);
        await tid(pg, 'dienvo-mon-g1')
          .waitFor({ timeout: 10_000 })
          .catch(() => all.push('bầy trong phòng: Thanh tra không hiện bảng G1'));
        await shoot('mon-horde', f6);
        await pg.evaluate(() => window.__dienvo!.mon.horde(0));
        monG1 = g1;
      }
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 0b) Thư viện (DV2-0b): mỗi mô-đun chọn mục đầu (viền chọn + `__dienvo.selection` đúng loại), tìm "kiem" (không dấu) ở Chiêu ra kết quả
    {
      const from = all.length;
      for (const m of LIB_MODULES) {
        await tid(pg, `dienvo-mod-${m}`).click();
        const first = tid(pg, 'dienvo-lib-item').first();
        await first.waitFor({ timeout: 10_000 });
        const key = await first.getAttribute('data-key');
        await first.click();
        await pg.waitForTimeout(150);
        const sel = await pg.evaluate(() => window.__dienvo!.selection);
        const selected = await pg.locator(`[data-testid="dienvo-lib-item"][aria-selected="true"]`).count();
        const got = sel ? `${sel.kind}:${sel.owner ? `${sel.owner}:` : ''}${sel.id}` : 'null';
        if (got !== key || selected < 1) all.push(`thư viện ${m}: chọn ${key} nhưng lựa chọn = ${got}, viền chọn ${selected}`);
        console.log(`  lib:${m.padEnd(9)} chọn ${key}`);
      }
      await tid(pg, 'dienvo-mod-skill').click();
      await tid(pg, 'dienvo-lib-search').fill('kiem');
      await pg.waitForTimeout(200);
      const hits = await tid(pg, 'dienvo-lib-item').count();
      if (hits < 1) all.push('thư viện: tìm "kiem" không ra kết quả');
      console.log(`  lib: tìm "kiem" → ${hits} mục`);
      await shoot('lib', from);
      await tid(pg, 'dienvo-lib-search').fill('');
      // __dienvo.select cho agent: chọn cảnh = áp cảnh (về Hình nộm như lúc đầu)
      const ok = await pg.evaluate(() => window.__dienvo!.select('scene', 'dummy'));
      if (!ok) all.push('thư viện: __dienvo.select(scene, dummy) trả false');
      await arenaOn('dummy');
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 0c) Thanh tra (DV2-1b): đổi một núm số bằng ↑ trong ô số → chấm đã đổi → Ctrl+Z về gốc → Ctrl+Y làm lại → Ctrl+Z; bộ đo 1 s có tóm tắt A/B.
    // Sổ núm chưa có nhóm cam./stage. (DV2-1a chưa merge) thì dùng tạm nguồn mẫu `__dienvo.knobs.demo()` (không đổi gì trên sân).
    {
      const from = all.length;
      await tid(pg, 'dienvo-mod-battle').click();
      const expand = async (b: string): Promise<void> => {
        const h = tid(pg, `dienvo-ib-${b}`);
        if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click();
      };
      await expand('knobs');
      const demo = await pg.evaluate(() => {
        const g = window.__dienvo!.knobs.get()?.groups() ?? [];
        if (g.some((x) => x.id.startsWith('cam.') || x.id.startsWith('stage.'))) return false;
        window.__dienvo!.knobs.use(window.__dienvo!.knobs.demo());
        return true;
      });
      const row = pg.locator('[data-testid="dienvo-knob"][data-kind="num"]').first();
      await row.waitFor({ timeout: 10_000 });
      const knob = await row.getAttribute('data-knob');
      const input = row.locator('[data-testid="dienvo-knob-num"]');
      const v0 = await input.inputValue();
      const depth0 = await pg.evaluate(() => window.__dienvo!.undo.depth);
      const blur = () => pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await input.focus();
      await input.press('ArrowUp');
      if ((await row.getAttribute('data-dirty')) !== 'true') await input.press('ArrowDown'); // đang ở trần: ↑ không đổi
      await blur();
      const v1 = await input.inputValue();
      const dot = await row.locator('[data-testid="dienvo-knob-dirty"]').count();
      if (v1 === v0 || dot !== 1) all.push(`thanh tra: đổi núm ${knob} ${v0} → ${v1} nhưng chấm đã đổi = ${dot}`);
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(150);
      const back = await input.inputValue();
      if (back !== v0 || (await row.getAttribute('data-dirty')) !== 'false')
        all.push(`thanh tra: Ctrl+Z không về gốc (${knob}: ${back}, gốc ${v0})`);
      if ((await pg.evaluate(() => window.__dienvo!.undo.depth)) !== depth0)
        all.push('thanh tra: ngăn hoàn tác không về độ sâu cũ sau Ctrl+Z');
      await pg.keyboard.press('Control+y');
      await pg.waitForTimeout(150);
      if ((await input.inputValue()) !== v1) all.push(`thanh tra: Ctrl+Y không làm lại (${knob})`);
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(150);
      console.log(`  insp: núm ${knob} ${v0} → ${v1} → Ctrl+Z ${back}${demo ? ' (nguồn mẫu)' : ''}`);
      // bộ đo: hai lần 1 s → A/B
      await expand('probe');
      for (let i = 0; i < 2; i++) {
        await tid(pg, 'dienvo-probe-run').click();
        await pg.waitForFunction(() => !window.__dienvo!.probe.running, undefined, { timeout: 10_000, polling: 100 });
      }
      await tid(pg, 'dienvo-probe-sum').waitFor({ timeout: 10_000 });
      const sum = await pg.evaluate(() => window.__dienvo!.probe.summary());
      const fr = sum.find((x) => x.name === 'frame');
      if (!fr?.a?.n || !fr.b?.n) all.push(`thanh tra: bộ đo 1 s không có mẫu A/B (${JSON.stringify(sum)})`);
      console.log(
        `  insp: bộ đo frame A p95 ${fr?.a?.p95.toFixed(1)} ms (${fr?.a?.n} khung) · B p95 ${fr?.b?.p95.toFixed(1)} ms (${fr?.b?.n} khung)`,
      );
      await tid(pg, 'dienvo-probe-sum').scrollIntoViewIfNeeded();
      await shoot('insp', from);
      if (demo) await pg.evaluate(() => window.__dienvo!.knobs.use(null));
    }

    // 0e) Vật phẩm (DV2-5a): tấm lưới thay sân (thanh thời gian ẩn), đếm icon (thiếu = lỗi), ba cỡ đúng px thật của UI idle, nền tối/sáng,
    // bấm một ô → lựa chọn + viền chọn ở Thư viện + thẻ đúng món/phẩm, đổi phẩm ở Thanh tra → thẻ đổi, "rèn theo hạt giống" ra phẩm xác định.
    {
      const from = all.length;
      await tid(pg, 'dienvo-mod-item').click();
      await tid(pg, 'dienvo-items-grid').waitFor({ timeout: 10_000 });
      if ((await tid(pg, 'dienvo').getAttribute('data-dock')) !== 'false' || (await tid(pg, 'dienvo-dock').count()) > 0)
        all.push('vật phẩm: thanh thời gian chưa ẩn');
      await tid(pg, 'dienvo-items-q-all').click();
      // chờ manifest + tấm `idle` tải xong (ô đang tải không tính là thiếu)
      await pg
        .waitForFunction(() => !document.querySelector('[data-testid="dienvo-items-cell"][data-st="loading"]'), undefined, {
          timeout: 30_000,
          polling: 250,
        })
        .catch(() => undefined);
      const cnt = tid(pg, 'dienvo-items-count');
      const n = Object.fromEntries(
        await Promise.all(['total', 'ok', 'seal', 'missing'].map(async (k) => [k, Number(await cnt.getAttribute(`data-${k}`))] as const)),
      );
      const cells = await tid(pg, 'dienvo-items-cell').count();
      if (n.total !== 72 || cells !== 72 * 6) all.push(`vật phẩm: ${n.total} icon / ${cells} ô (cần 72 / 432)`);
      if (n.missing) all.push(`vật phẩm: ${n.missing} icon thiếu trong manifest`);
      console.log(`  items: ${n.total} icon · ${n.ok} có tranh · ${n.seal} rơi về ấn · ${n.missing} thiếu · ${cells} ô`);
      for (const [s, px] of [
        ['s', 34],
        ['m', 40],
        ['l', 48],
      ] as const) {
        await tid(pg, `dienvo-items-size-${s}`).click();
        const w = await tid(pg, 'dienvo-items-cell')
          .first()
          .locator('.gear-icon')
          .evaluate((el) => Math.round(el.getBoundingClientRect().width));
        if (w !== px) all.push(`vật phẩm: cỡ ${s} = ${w}px (cần ${px})`);
      }
      await tid(pg, 'dienvo-items-bg').click();
      if ((await tid(pg, 'dienvo-items').getAttribute('data-bg')) !== 'dark') all.push('vật phẩm: nút nền không đổi sang tối');
      await tid(pg, 'dienvo-items-bg').click();
      const cell = pg.locator('[data-testid="dienvo-items-cell"][data-id="dp_weapon_r3"][data-q="4"]');
      await cell.click();
      await pg.waitForTimeout(150);
      const sel = await pg.evaluate(() => window.__dienvo!.selection);
      const card = tid(pg, 'dienvo-items-card');
      const libSel = await pg.locator('[data-testid="dienvo-lib-item"][aria-selected="true"][data-key="item:dp_weapon_r3"]').count();
      if (
        sel?.id !== 'dp_weapon_r3' ||
        (await card.getAttribute('data-bp')) !== 'dp_weapon_r3' ||
        (await card.getAttribute('data-q')) !== '4' ||
        libSel < 1
      )
        all.push(
          `vật phẩm: bấm ô dp_weapon_r3/q4 → lựa chọn ${sel?.id}, thẻ ${await card.getAttribute('data-bp')}/q${await card.getAttribute('data-q')}, Thư viện ${libSel}`,
        );
      if ((await cell.getAttribute('aria-pressed')) !== 'true') all.push('vật phẩm: ô vừa bấm không có viền chọn');
      await pg.locator('#dv-it-q').selectOption('2');
      if ((await card.getAttribute('data-q')) !== '2')
        all.push(`vật phẩm: đổi phẩm ở Thanh tra → thẻ q${await card.getAttribute('data-q')} (cần 2)`);
      await pg.locator('#dv-it-q').selectOption('seed');
      const q1 = await card.getAttribute('data-q');
      await pg.locator('#dv-it-q').selectOption('seed');
      if (q1 === null || (await card.getAttribute('data-q')) !== q1) all.push('vật phẩm: phẩm rèn theo hạt giống không xác định');
      await pg.locator('#dv-it-set').selectOption('set_han_giao');
      const tiers = await tid(pg, 'dienvo-items-set').locator('li').count();
      if (tiers !== 2) all.push(`vật phẩm: bộ Hàn Giao Lân có ${tiers} bậc (sets.json: 2)`);
      await pg.locator('#dv-it-q').selectOption('4');
      console.log(`  items: chọn dp_weapon_r3 q4 → thẻ ok · rèn theo hạt giống q${q1} · bộ ${tiers} bậc`);
      await shoot('items', from);
      await pg.locator('#dv-it-set').selectOption('');
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 0f) Vật phẩm (DV2-5b): Mặc thử (dp_weapon_r3 phẩm 4 vào nhân vật mẫu Kiếm tu cấp 24, bộ đồ q2 +0 Đồ Phổ cấp 1 = build tham chiếu của
    // `pnpm idle:balance --level=24 --q=2`: LC/DPS/EHP trước phải khớp số của công cụ cân bằng) → So DPS (hai trận Hình nộm 30 s cùng hạt) →
    // Luyện Bảo 1000 lần (tổng 1000, xác định theo hạt) → Bấm thử rơi trên ô xem trước 3D (canvas vẫn vẽ) → tắt ô xem trước = canvas dừng vẽ
    // (draw 0) → mở lại vẽ tiếp. Cả bước không được có lời gọi mạng mới (fetch/xhr/websocket/POST).
    {
      const from = all.length;
      const calls: string[] = [];
      const onReq = (q: Request): void => {
        const k = q.resourceType();
        if (k === 'fetch' || k === 'xhr' || k === 'websocket' || k === 'eventsource' || q.method() !== 'GET')
          calls.push(`${q.method()} ${k} ${q.url()}`);
      };
      pg.on('request', onReq);
      await tid(pg, 'dienvo-mod-item').click();
      await pg.locator('[data-testid="dienvo-items-cell"][data-id="dp_weapon_r3"][data-q="4"]').click();
      await pg.locator('#dv-it-q').selectOption('4');
      const tryOn = tid(pg, 'dienvo-items-try');
      await tryOn.waitFor({ timeout: 10_000 });
      if ((await tryOn.getAttribute('data-level')) !== '24')
        all.push(`vật phẩm 5b: cấp nhân vật mẫu ${await tryOn.getAttribute('data-level')} (cần 24 = khí giai)`);
      // số của `pnpm idle:balance --paths=kiem_tu --level=24 --q=2 --plus=0 --bp=1` (giữ khớp itemLab.test.ts)
      const ref = { lc: 13439, dps: 1468, ehp: 19688 };
      for (const [k, want] of Object.entries(ref)) {
        const got = Math.round(Number(await tid(pg, 'dienvo-items-power').locator(`tr[data-k="${k}"]`).getAttribute('data-before')));
        if (got !== want) all.push(`vật phẩm 5b: ${k} trước ${got} ≠ idle:balance ${want}`);
      }
      for (const k of ['atk', 'dps', 'lc'] as const) {
        const tb = k === 'atk' ? 'dienvo-items-diff' : 'dienvo-items-power';
        if ((await tid(pg, tb).locator(`tr[data-k="${k}"]`).getAttribute('data-trend')) !== 'up')
          all.push(`vật phẩm 5b: mặc thử vũ khí q4 → ${k} không tăng`);
      }
      await tid(pg, 'dienvo-items-duel-run').click();
      const duel = tid(pg, 'dienvo-items-duel');
      await duel.waitFor({ timeout: 10_000 });
      const d0 = Number(await duel.getAttribute('data-dps-before'));
      const d1 = Number(await duel.getAttribute('data-dps-after'));
      if (Math.round(d0) !== ref.dps || !(d1 > d0))
        all.push(`vật phẩm 5b: So DPS trước ${d0.toFixed(0)} (cần ${ref.dps}) sau ${d1.toFixed(0)}`);
      console.log(`  items-lab: mặc thử dp_weapon_r3 q4 → LC/DPS/EHP trước khớp idle:balance · So DPS ${d0.toFixed(0)} → ${d1.toFixed(0)}`);
      const forge = tid(pg, 'dienvo-items-forge');
      await tid(pg, 'dienvo-items-forge-n-100').click();
      await tid(pg, 'dienvo-items-forge-n-1000').click();
      const c1 = (await forge.getAttribute('data-counts')) ?? '';
      const sum = c1.split(',').reduce((a, x) => a + Number(x), 0);
      await tid(pg, 'dienvo-items-forge-n-10000').click();
      await tid(pg, 'dienvo-items-forge-n-1000').click();
      if ((await forge.getAttribute('data-n')) !== '1000' || sum !== 1000 || (await forge.getAttribute('data-counts')) !== c1)
        all.push(
          `vật phẩm 5b: Luyện Bảo 1000 lần → n ${await forge.getAttribute('data-n')}, tổng ${sum}, lặp lại ${(await forge.getAttribute('data-counts')) === c1 ? 'khớp' : 'lệch'}`,
        );
      console.log(`  items-lab: Luyện Bảo 1000 lần → ${c1} (xác định theo hạt giống)`);
      await tid(pg, 'dienvo-items-drop').click();
      await wait(700);
      if ((await tid(pg, 'dienvo-items-preview').getAttribute('data-drops')) !== '1') all.push('vật phẩm 5b: bấm thử rơi không chạy');
      const drawPv = await pg.evaluate(() => window.__dienvo!.meters().drawCalls);
      if (!(drawPv > 0) || (await pg.evaluate(() => window.__dienvo!.eng.devHoldRender)))
        all.push(`vật phẩm 5b: ô xem trước mở mà canvas không vẽ (draw ${drawPv})`);
      await shoot('items-lab', from);
      await tid(pg, 'dienvo-items-pv-toggle').click();
      await wait(400);
      const hold = await pg.evaluate(() => ({ hold: window.__dienvo!.eng.devHoldRender, draw: window.__dienvo!.meters().drawCalls }));
      if (!hold.hold || hold.draw !== 0) all.push(`vật phẩm 5b: tắt ô xem trước mà canvas vẫn vẽ (hold ${hold.hold}, draw ${hold.draw})`);
      await pg.screenshot({ path: path.join(r.out, `${tag}-items-hold.png`) });
      await tid(pg, 'dienvo-items-pv-toggle').click();
      await tid(pg, 'dienvo-mod-battle').click();
      await wait(400);
      const back = await pg.evaluate(() => ({ hold: window.__dienvo!.eng.devHoldRender, draw: window.__dienvo!.meters().drawCalls }));
      if (back.hold || !(back.draw > 0)) all.push(`vật phẩm 5b: rời mô-đun mà canvas chưa vẽ lại (hold ${back.hold}, draw ${back.draw})`);
      console.log(`  items-lab: xem trước draw ${drawPv} · tắt ô → dừng vẽ (draw ${hold.draw}) · rời mô-đun → draw ${back.draw}`);
      pg.off('request', onReq);
      if (calls.length) all.push(`vật phẩm 5b: ${calls.length} lời gọi mạng mới: ${calls.slice(0, 3).join(' | ')}`);
    }

    // 0d) Sổ núm thật (DV2-1a): mô-đun Nhân vật có nhóm `anim.*`; đổi `anim.footPin/liftOn` ở Thanh tra → chấm đã đổi + object `FOOT_PIN`
    // của module game (cùng bản Vite đang chạy) đổi theo → Ctrl+Z về gốc.
    {
      const from = all.length;
      const groups = await pg.evaluate(() => window.__dienvo!.tune?.groups('anim.') ?? []);
      for (const g of ['anim.footPin', 'anim.chest', 'anim.body', 'anim.spring'])
        if (!groups.includes(g)) all.push(`sổ núm: thiếu nhóm ${g} (có: ${groups.join(', ') || 'không'})`);
      await tid(pg, 'dienvo-mod-char').click();
      const h = tid(pg, 'dienvo-ib-knobs');
      if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click();
      const row = pg.locator('[data-testid="dienvo-knob"][data-knob="anim.footPin/liftOn"]');
      await row.waitFor({ timeout: 10_000 });
      const footPin = () =>
        pg.evaluate(async () => {
          const m = (await import(/* @vite-ignore */ `${location.origin}/src/game/character/ikpose.ts`)) as {
            FOOT_PIN: { liftOn: number };
          };
          return m.FOOT_PIN.liftOn;
        });
      const input = row.locator('[data-testid="dienvo-knob-num"]');
      const f0 = await footPin();
      const v0 = await input.inputValue();
      await input.focus();
      await input.press('ArrowUp');
      await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const f1 = await footPin();
      const dot = await row.locator('[data-testid="dienvo-knob-dirty"]').count();
      const dirty = await pg.evaluate(() => window.__dienvo!.tune?.dirty() ?? {});
      if (f1 === f0 || dot !== 1 || !('anim.footPin.liftOn' in dirty))
        all.push(`sổ núm: đổi anim.footPin/liftOn ${v0} → ${await input.inputValue()} nhưng FOOT_PIN.liftOn ${f0} → ${f1}, chấm ${dot}`);
      await shoot('tune', from);
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(150);
      const f2 = await footPin();
      if (f2 !== f0 || (await row.getAttribute('data-dirty')) !== 'false')
        all.push(`sổ núm: Ctrl+Z không đưa FOOT_PIN.liftOn về gốc (${f2}, gốc ${f0})`);
      console.log(`  tune: nhóm ${groups.join(', ')} · FOOT_PIN.liftOn ${f0} → ${f1} → Ctrl+Z ${f2}`);
      await pg.evaluate(() => window.__dienvo!.tune?.resetAll());
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 0e) Bộ chỉnh A/B + xuất + JSON sống (DV2-1c): đổi `anim.footPin/liftOn` ở Thanh tra → Lưu vào A → đặt lại → Lưu vào B → phím `\` qua lại
    // (FOOT_PIN của module game đúng giá trị từng khe) → bản vá hằng số có dòng FOOT_PIN.liftOn → mở URL kịch bản (tải lại) áp lại đúng → chọn
    // một chiêu có FX: dòng "Lưu vào JSON" hiện, sửa sống một giá trị rồi hoàn lại (không ghi đĩa); cổng `/__dienvo/json`: đường dẫn xấu bị từ
    // chối, ghi lại y nguyên = không ghi. Xong mở lại URL ban đầu.
    {
      const from = all.length;
      const footPin = () =>
        pg.evaluate(async () => {
          const m = (await import(/* @vite-ignore */ `${location.origin}/src/game/character/ikpose.ts`)) as {
            FOOT_PIN: { liftOn: number };
          };
          return m.FOOT_PIN.liftOn;
        });
      const openIb = async (b: string): Promise<void> => {
        const h = tid(pg, `dienvo-ib-${b}`);
        if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click();
      };
      await pg.evaluate(() => window.__dienvo!.presets.clearSlots());
      await tid(pg, 'dienvo-mod-char').click();
      await openIb('knobs');
      await openIb('ab');
      await tid(pg, 'dienvo-presets').waitFor({ timeout: 10_000 });
      const f0 = await footPin();
      const input = pg.locator('[data-testid="dienvo-knob"][data-knob="anim.footPin/liftOn"] [data-testid="dienvo-knob-num"]');
      await input.focus();
      await input.press('ArrowUp');
      await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const f1 = await footPin();
      await tid(pg, 'dienvo-ab-save-A').click();
      await pg.evaluate(() => window.__dienvo!.tune?.resetAll());
      await tid(pg, 'dienvo-ab-save-B').click();
      await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const press = async (): Promise<number> => {
        await pg.keyboard.press('Backslash');
        await pg.waitForTimeout(250);
        return footPin();
      };
      const fa = await press();
      const fb = await press();
      const fa2 = await press();
      if (f1 === f0 || fa !== f1 || fb !== f0 || fa2 !== f1)
        all.push(`bộ chỉnh A/B: FOOT_PIN.liftOn gốc ${f0}, đổi ${f1}, \\ → ${fa}, \\ → ${fb}, \\ → ${fa2}`);
      const patch = await pg.evaluate(() => window.__dienvo!.presets.patchText());
      if (!patch.includes(`apps/client/src/game/character/ikpose.ts: FOOT_PIN.liftOn = ${f1}`))
        all.push(`bộ chỉnh: bản vá thiếu dòng FOOT_PIN.liftOn = ${f1}: ${patch.trim()}`);
      await tid(pg, 'dienvo-export-patch').click();
      await tid(pg, 'dienvo-preset-msg').waitFor({ timeout: 5_000 });
      await tid(pg, 'dienvo-presets').scrollIntoViewIfNeeded();
      await shoot('ab', from);
      console.log(`  ab: FOOT_PIN.liftOn gốc ${f0} · A ${fa} · B ${fb} · A ${fa2} · bản vá ${patch.trim().split('\n').length} dòng`);

      // URL kịch bản (tham số chia sẻ + `sel` + `tune`) → tải lại → áp lại đúng
      const shareU = await pg.evaluate(async () => {
        const m = (await import(/* @vite-ignore */ `${location.origin}/src/game/dienvo/presets.ts`)) as {
          scenarioUrl(h: string, s: unknown, sel: unknown, snap: unknown): string;
        };
        const d = window.__dienvo as unknown as { scene: { s: unknown }; selection: unknown; presets: { snapshot(): unknown } };
        return m.scenarioUrl(location.href, d.scene.s, d.selection, d.presets.snapshot());
      });
      await pg.evaluate(() => window.__dienvo!.tune?.resetAll());
      await pg.goto(shareU, { waitUntil: 'load', timeout: gotoMs() });
      await pg.waitForFunction(() => !!window.__dienvo, undefined, { timeout: 120_000, polling: 250 });
      await wait(1500);
      const fu = await footPin();
      if (fu !== f1) all.push(`URL kịch bản: FOOT_PIN.liftOn ${fu} sau khi mở lại (muốn ${f1}); URL ${shareU}`);
      console.log(`  ab: URL kịch bản ${shareU.length} ký tự → mở lại FOOT_PIN.liftOn ${fu}`);
      await pg.evaluate(() => window.__dienvo!.tune?.resetAll());

      // JSON sống: chiêu có FX → dòng Lưu vào JSON; sửa sống rồi hoàn lại
      const f2 = all.length;
      const sk = await pg.evaluate(() => {
        for (const g of window.__dienvo!.lib.skill ?? [])
          for (const it of g.items) if (it.fx?.length) return { id: it.id, owner: it.owner ?? '', fx: it.fx[0]! };
        return null;
      });
      if (!sk) all.push('JSON sống: không có chiêu nào có timeline FX');
      else {
        await pg.evaluate((s) => window.__dienvo!.select('skill', s.id, s.owner), sk);
        await tid(pg, 'dienvo-live').waitFor({ timeout: 10_000 });
        const file = `packages/content/data/fx/${sk.fx}.json`;
        const row = pg.locator(`[data-testid="dienvo-live-row"][data-path="${file}"]`);
        const n1 = await pg.evaluate(async (p) => {
          const L = window.__dienvo!.liveJson;
          const d = await L.load(p);
          const ev = (d.cur as { events?: { t?: number }[] }).events ?? [];
          if (!ev.length) return -1;
          await L.edit(p, '/events/0/t', (ev[0]!.t ?? 0) + 0.01);
          return L.patches(p).length;
        }, file);
        await pg.waitForTimeout(150);
        const shownN = await row.getAttribute('data-n');
        const saveOn = await row.locator('[data-testid="dienvo-live-save"]').isEnabled();
        await tid(pg, 'dienvo-live').scrollIntoViewIfNeeded();
        await shoot('live', f2);
        await row.locator('[data-testid="dienvo-live-revert"]').click();
        await pg.waitForTimeout(150);
        const left = await pg.evaluate(() => window.__dienvo!.liveJson.dirtyPaths());
        if (n1 !== 1 || shownN !== '1' || !saveOn || left.length)
          all.push(`JSON sống: sửa ${file} → ${n1} thay đổi, hàng hiện ${shownN}, nút Lưu ${saveOn}, sau hoàn lại còn ${left.join(',')}`);
        // cổng dev: chỉ máy này + đường dẫn trong data/**.json; ghi lại y nguyên thì không ghi gì
        // gọi từ Playwright (APIRequestContext, cùng origin như trang): mã 4xx cố ý không thành "lỗi console" của trang
        const origin = new URL(pg.url()).origin;
        const api = `${origin}/__dienvo/json`;
        const cur = (await (await pg.request.get(`${api}?path=${encodeURIComponent(file)}`)).json()) as { json: unknown };
        const post = (body: unknown, from = origin) =>
          pg.request.post(api, {
            headers: { 'content-type': 'application/json', 'x-dtl-lab': '1', origin: from },
            data: JSON.stringify(body),
          });
        const codes: number[] = [];
        for (const body of [
          { path: 'packages/content/data/../../package.json', json: {} },
          { path: 'packages/shared/src/props.dienvo.layout.json', json: {} },
          { path: 'packages/content/data/monsters.json', json: [] },
        ])
          codes.push((await post(body)).status());
        const xo = (await post({ path: file, json: cur.json }, 'http://localhost:4173')).status();
        const same = await post({ path: file, json: cur.json });
        const unchanged = !!((await same.json()) as { unchanged?: boolean }).unchanged;
        const enc = (await pg.request.get(`${api}?path=packages%2Fcontent%2Fdata%2F%252e%252e%2Fpackage.json`)).status();
        const gate = { up: codes[0], out: codes[1], mon: codes[2], enc, xo, same: same.status(), unchanged };
        if (
          gate.up !== 400 ||
          gate.out !== 400 ||
          gate.mon !== 400 ||
          gate.enc !== 400 ||
          gate.xo !== 403 ||
          gate.same !== 200 ||
          !gate.unchanged
        )
          all.push(`cổng /__dienvo/json: ${JSON.stringify(gate)}`);
        console.log(`  live: ${file} sửa sống ${n1} → hoàn lại; cổng ${JSON.stringify(gate)}`);
      }
      // về URL ban đầu (không mang `tune`/`sel` sang các bước sau)
      await pg.goto(url, { waitUntil: 'load', timeout: gotoMs() });
      await pg.waitForFunction(() => !!window.__dienvo, undefined, { timeout: 120_000, polling: 250 });
      await wait(3000);
      await pg.evaluate(() => window.__dienvo!.presets.clearSlots());
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 0f) Bàn thử FX (DV2-3a): Soi chiêu → "Phát FX" (bia 3 rồi 30) → ảnh đúng mốc trúng của vài timeline (Dừng + tua bằng `fx.scrub`, đo % điểm chói
    // ≥ 250 như #C80) → Chạy hết bản đủ (mọi timeline Kiếm tu + Lâm Thồn từ Thư viện): bảng vào báo cáo; hỏng khi có timeline không phát hoặc lỗi console.
    let fxRows: DienVoFxRow[] = [];
    let fxEditRes: {
      id: string;
      idx: number;
      v0: number;
      v1: number;
      at: number;
      noise: number;
      diff: number;
      undo: boolean;
      loop: boolean;
      save: string;
    } | null = null;
    const fxShots: { id: string; t: number; file: string; glare: number; draw: number }[] = [];
    let fxSweepMd = '';
    let fxMeasure: Omit<DienVoFxMeasure, 'samples' | 'thumb'> & { n: number } | null = null;
    let fxStrike: Omit<DienVoFxMeasure, 'samples' | 'thumb'> & { n: number } | null = null;
    let c80: C80Result | null = null;
    if (runFx) {
      const from = all.length;
      await pg.evaluate(async () => {
        const d = window.__dienvo!;
        const s = await d.viewer!.sample('skill');
        await d.select(s.kind, s.id, s.owner);
      });
      await pg.waitForFunction(
        () => !!window.__dienvo?.viewer && !window.__dienvo.viewer.busy && window.__dienvo.viewer.shown.kind === 'skill',
        undefined,
        { timeout: 60_000, polling: 250 },
      );
      await tid(pg, 'dienvo-soi-fxmode-fx').click();
      await pg.waitForFunction(() => !!window.__dienvo?.fx?.active && !window.__dienvo.viewer?.busy, undefined, {
        timeout: 60_000,
        polling: 250,
      });
      await tid(pg, 'dienvo-mod-skill').click();
      await tid(pg, 'dienvo-fx').waitFor({ timeout: 10_000 });
      for (const n of [3, 30]) {
        await tid(pg, `dienvo-soi-fxn-${n}`).click();
        await wait(2500);
        await shoot(`fx:n${n}`, from);
      }
      await tid(pg, 'dienvo-soi-fxn-3').click();
      // mốc trúng: chiêu có timing → mốc trúng đầu + 0,08 s; `__kiem`/startAt → 40% độ dài (≤ 1 s, lúc kiếm tới bia)
      // (không khai báo hàm lồng trong evaluate: tsx chèn `__name` không có ở trang)
      const all3 = await pg.evaluate(() =>
        (window.__dienvo!.lib.skill ?? []).flatMap((g) =>
          g.items.flatMap((it) => (it.fx ?? []).map((id) => ({ owner: it.owner ?? '', id }))),
        ),
      );
      const ids: string[] = [];
      for (const pick of [
        (x: { owner: string }) => x.owner === 'kiem_tu',
        (x: { owner: string }) => x.owner === 'tuyet_thuc',
        (x: { id: string }) => !x.id.endsWith('__kiem'),
      ]) {
        const hit = all3.find((x) => !ids.includes(x.id) && pick(x));
        if (hit) ids.push(hit.id);
      }
      await pg.evaluate(() => window.__dienvo!.time.setPaused(true));
      for (const id of ids) {
        const t = await pg.evaluate(async (x) => {
          const f = window.__dienvo!.fx!;
          if (!(await f.play(x))) return -1;
          const p = f.plan!;
          const at = p.start ? (p.hitAt[0] ?? 0) + 0.08 : Math.min(1, p.dur * 0.4);
          f.scrub(at);
          return at;
        }, id);
        if (t < 0) {
          all.push(`fx: không phát được ${id}`);
          continue;
        }
        await wait(1200);
        const file = `${tag}-fx-hit-${id}.png`;
        const png = await pg.screenshot({ path: path.join(r.out, file) });
        const glare = await glarePct(png);
        const draw = (await pg.evaluate(() => window.__dienvo!.meters())).drawCalls;
        fxShots.push({ id, t: Number(t.toFixed(2)), file, glare, draw });
        console.log(`  fx: ${id} mốc ${t.toFixed(2)} s · chói ${glare}% · draw ${draw}`);
      }
      await pg.evaluate(() => window.__dienvo!.time.setPaused(false));
      const t0 = Date.now();
      fxRows = await pg.evaluate(() => {
        const d = window.__dienvo!;
        return d.fx!.runAll(d.lib);
      });
      const bad = fxRows.filter((x) => !x.played || x.errors.length);
      for (const x of bad)
        all.push(
          `fx Chạy hết: ${x.owner}:${x.id} ${x.played ? '' : 'không phát; '}${x.errors.length} lỗi ${x.errors.slice(0, 2).join(' | ')}`,
        );
      console.log(`  fx Chạy hết: ${fxRows.length - bad.length}/${fxRows.length} đạt, ${Math.round((Date.now() - t0) / 1000)} s`);
      await tid(pg, 'dienvo-fx-report').scrollIntoViewIfNeeded();
      await shoot('fx:runall', from);
      // DV2-3c: bảng đủ kèm ảnh chói nhất; mọi dòng phải đọc được điểm ảnh (cờ chói/pool/draw là phát hiện, ghi vào bảng, không làm hỏng lần chạy)
      for (const x of fxRows) if (!x.samples) all.push(`fx đo: không đọc được điểm ảnh khi phát ${x.id}`);
      fxSweepMd = writeSweep(r.out, tag, fxRows);
      const flagged = fxRows.filter((x) => x.flags.length);
      console.log(
        `  fx đo: ${fxRows.filter((x) => x.samples).length}/${fxRows.length} dòng đo được; cờ ${flagged.map((x) => `${x.id}[${x.flags.join(',')}]`).join(' ') || 'không'}`,
      );

      // 0f') Đo một lần phát (DV2-3c): nút ở Thanh tra → đồ thị chói theo thời gian + chip + pool/draw + ảnh chói nhất
      {
        const f3 = all.length;
        await pg.evaluate(async () => {
          const d = window.__dienvo!;
          const s = d.fx!.catalog(d.lib, true)[0];
          if (s) await d.fx!.openTimeline(s.skill, s.owner, s.id);
        });
        await tid(pg, 'dienvo-fxm-run').click();
        await pg.waitForFunction(
          () => {
            const f = window.__dienvo?.fx;
            return !!f && !f.measuring && f.lastMeasure?.kind === 'fx';
          },
          undefined,
          { timeout: 60_000, polling: 250 },
        );
        fxMeasure = await pg.evaluate(() => {
          const { samples, thumb: _t, ...x } = window.__dienvo!.fx!.lastMeasure!;
          return { ...x, n: samples.length };
        });
        if (!fxMeasure.n) all.push(`fx đo: ${fxMeasure.id} không có mẫu (${fxMeasure.path})`);
        await tid(pg, 'dienvo-fxm-result').scrollIntoViewIfNeeded();
        await shoot('fx:measure', f3);
        const pk = fxMeasure.peak;
        console.log(
          `  fx đo: ${fxMeasure.id} ${fxMeasure.n} mẫu (${fxMeasure.path}, ${fxMeasure.readMs.toFixed(2)} ms/lần) · ≥235 ${pct2(pk.l235)}% · ≥250 ${pct2(pk.l250)}% lúc ${pk.at.toFixed(2)} s · pool ${pk.busy}/${pk.jobs}/${pk.drops} · draw ${pk.draw0}→${pk.draw}`,
        );
      }

      // 0f'') Đòn quái ở mô-đun Chiêu (DV2-3c): soi Ải Chủ mẫu → Đặc chiêu → "Đánh + đo": vạch báo + viền vùng thật (nút Đánh của mô-đun Quái) + số đo
      {
        const f4 = all.length;
        await tid(pg, 'dienvo-mod-skill').click();
        await tid(pg, 'dienvo-fxm-strike-pick').click();
        await pg.waitForFunction(() => !!window.__dienvo?.viewer?.monStrike && !window.__dienvo.viewer.busy, undefined, { timeout: 90_000, polling: 250 });
        await tid(pg, 'dienvo-fxm-strike-run').waitFor({ timeout: 10_000 });
        const sp = tid(pg, 'dienvo-mon-atk-kind-special');
        if ((await sp.count()) && (await sp.isEnabled())) await sp.click();
        await tid(pg, 'dienvo-fxm-strike-run').click();
        await pg.waitForFunction(
          () => {
            const f = window.__dienvo?.fx;
            return !!f && !f.measuring && f.lastMeasure?.kind === 'strike';
          },
          undefined,
          { timeout: 60_000, polling: 250 },
        );
        fxStrike = await pg.evaluate(() => {
          const { samples, thumb: _t, ...x } = window.__dienvo!.fx!.lastMeasure!;
          return { ...x, n: samples.length };
        });
        if (!fxStrike.n) all.push(`đòn quái (mô-đun Chiêu): ${fxStrike.id} không có mẫu`);
        if (!fxStrike.strike || fxStrike.strike.dmg < 0 || !fxStrike.strike.zone) all.push(`đòn quái (mô-đun Chiêu): ${fxStrike.id} không có khung sát thương / vùng thật`);
        await tid(pg, 'dienvo-fxm-strike').scrollIntoViewIfNeeded();
        await shoot('fx:strike', f4);
        const pk = fxStrike.peak;
        console.log(
          `  đòn quái (Chiêu): ${fxStrike.id} sát thương ${fxStrike.strike?.dmg ?? '–'} s · vùng r ${fxStrike.strike?.zone?.r.toFixed(2) ?? '–'} m · ${fxStrike.n} mẫu · ≥235 ${pct2(pk.l235)}% · ≥250 ${pct2(pk.l250)}% · draw ${pk.draw0}→${pk.draw}`,
        );
        // ở lại mô-đun Chiêu (bước Sự kiện FX dưới cần Thanh tra Chiêu; openTimeline tự đưa Soi về chiêu)
      }

      // 0g) Sự kiện FX (DV2-3b): timeline mẫu (mesh có `alpha`) → chọn sự kiện bằng track → ảnh A, A' (cùng khung: nhiễu) → đổi Cường độ → ảnh B phải
      // khác A rõ hơn nhiễu → Ctrl+Z thật về đúng gốc → Xem trước đoạn (lặp quanh sự kiện) phát được → lưu thử: ghi thật một giá trị → `git diff`
      // đúng một file một dòng → đặt lại + lưu → file y từng byte như cũ (finally luôn ghi lại bytes gốc nếu còn lệch).
      {
        const f2 = all.length;
        const s = await pg.evaluate(async () => {
          const d = window.__dienvo!;
          // danh mục đủ: bản rút gọn chỉ có timeline `__kiem` đầu, không có sự kiện `mesh`
          const x = d.fxEdit!.sample(d.fx!.catalog(d.lib, false));
          return x && (await d.fx!.openTimeline(x.skill, x.owner, x.id)) ? x : null;
        });
        if (!s) all.push('fxedit: không có/không mở được timeline mẫu');
        else {
          const file = path.join(ROOT, 'packages/content/data/fx', `${s.id}.json`);
          const raw0 = fs.readFileSync(file);
          // trả file FX về y nguyên cả khi tiến trình bị ngắt giữa hai lần ghi (SIGINT/SIGTERM của devserver gọi process.exit → 'exit')
          const restore = (): void => {
            try {
              if (!fs.readFileSync(file).equals(raw0)) fs.writeFileSync(file, raw0);
            } catch (e) {
              console.error(`fxedit: không trả lại được ${file}: ${String(e)}`);
            }
          };
          process.on('exit', restore);
          try {
            await tid(pg, `dienvo-fe-pick-${s.idx}`).click();
            await tid(pg, 'dienvo-fe-card').waitFor({ timeout: 10_000 });
            const v0 = (await pg.evaluate((i) => window.__dienvo!.fxEdit!.get(i, 'alpha'), s.idx)) as number;
            const v1 = v0 > 0.5 ? 0 : 1;
            // Solo sự kiện mẫu: các sự kiện khác (sét, hạt ngẫu nhiên, vệt) khác nhau giữa hai lần phát nên làm "nhiễu" A/A' lấn át thay đổi Cường độ
            await pg.evaluate((i) => {
              const fe = window.__dienvo!.fxEdit!;
              if (fe.solo !== i) fe.soloToggle(i);
              window.__dienvo!.time.setPaused(false);
            }, s.idx);
            // hình đã ra từ các vòng trước (vết cháy/nứt sống 2,4–2,6 s) không bị thu khi phát lại và cứ già thêm mỗi lần tua: chạy tiếp cho chúng tắt hẳn
            await wait(3500);
            // mốc giữa sự kiện (từ lúc bấm): dừng đồng hồ rồi tua nhanh tới đó, chờ vẽ
            const at = await pg.evaluate((i) => {
              const d = window.__dienvo!;
              const r = d.fxEdit!.list().find((x) => x.idx === i)!;
              const p = d.fx!.plan!;
              return Math.max(0, (r.t ?? 0) + (p.start ? (p.hitAt[0] ?? 0) : 0)) + Math.min(0.15, r.dur * 0.4);
            }, s.idx);
            await pg.evaluate(() => window.__dienvo!.time.setPaused(true));
            const snap = async (name: string): Promise<Buffer> => {
              await pg.evaluate((t) => window.__dienvo!.fx!.fireAt(t), at);
              await wait(700);
              // chỉ ô sân khấu: chữ của Thanh tra (giá trị vừa sửa, chấm đã đổi) không được tính là "ảnh khác"
              return tid(pg, 'dienvo-stage').screenshot({ path: path.join(r.out, `${tag}-fxedit-${name}.png`) });
            };
            const a = await snap('a');
            const a2 = await snap('a2');
            const okSet = await pg.evaluate(
              async ([i, v]) => {
                const fe = window.__dienvo!.fxEdit!;
                const ok = await fe.set(i, 'alpha', v);
                fe.commit();
                return ok;
              },
              [s.idx, v1] as const,
            );
            if (!okSet) all.push(`fxedit: không sửa được ${s.id}#${s.idx}.alpha`);
            const b = await snap('b');
            const noise = await imgDiff(a, a2);
            const diff = await imgDiff(a, b);
            fxEditRes = { id: s.id, idx: s.idx, v0, v1, at: Number(at.toFixed(3)), noise, diff, undo: false, loop: false, save: '' };
            if (!(diff > Math.max(0.05, noise * 3))) all.push(`fxedit: ảnh không đổi khi đổi Cường độ (${diff}% so với nhiễu ${noise}%)`);
            // Ctrl+Z thật (bộ nghe phím của vỏ), không đứng trong ô gõ
            await pg.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
            await pg.keyboard.press('Control+z');
            await wait(300);
            const back = await pg.evaluate(
              (i) => ({ v: window.__dienvo!.fxEdit!.get(i, 'alpha'), n: window.__dienvo!.fxEdit!.changes() }),
              s.idx,
            );
            fxEditRes.undo = back.v === v0 && back.n === 0;
            if (!fxEditRes.undo) all.push(`fxedit: Ctrl+Z không về gốc (${String(back.v)} ≠ ${v0}, ${back.n} thay đổi)`);
            // Xem trước đoạn: lặp quanh sự kiện (đồng hồ chạy lại)
            await pg.evaluate(() => window.__dienvo!.time.setPaused(false));
            await tid(pg, 'dienvo-fe-preview').click();
            await wait(1500);
            fxEditRes.loop = await pg.evaluate(() => window.__dienvo!.fxEdit!.previewOn && window.__dienvo!.fx!.playedEvents() > 0);
            if (!fxEditRes.loop) all.push('fxedit: Xem trước đoạn không phát');
            await shoot('fxedit:preview', f2);
            await tid(pg, 'dienvo-fe-preview-stop').click();
            // lưu thử: ghi thật một giá trị (đúng một dòng) rồi đặt lại + lưu (về y từng byte)
            const w1 = await pg.evaluate(
              async ([i, v]) => {
                const fe = window.__dienvo!.fxEdit!;
                await fe.set(i, 'alpha', v);
                fe.commit();
                return fe.save();
              },
              [s.idx, v1] as const,
            );
            const raw1 = fs.readFileSync(file, 'utf8').split('\n');
            const lines0 = raw0.toString('utf8').split('\n');
            const changed = raw1.length === lines0.length ? raw1.filter((l, j) => l !== lines0[j]).length : -1;
            const w2 = await pg.evaluate(
              async ([i, v]) => {
                const fe = window.__dienvo!.fxEdit!;
                await fe.set(i, 'alpha', v);
                fe.commit();
                return fe.save();
              },
              [s.idx, v0] as const,
            );
            const same = fs.readFileSync(file).equals(raw0);
            fxEditRes.save = `ghi ${w1.ok ? 'ok' : w1.err} · ${changed} dòng đổi · đặt lại ${w2.ok ? 'ok' : w2.err} · ${same ? 'file y nguyên' : 'FILE LỆCH'}`;
            if (!w1.ok || w1.unchanged || changed !== 1 || !w2.ok || !same) all.push(`fxedit: lưu thử hỏng (${fxEditRes.save})`);
            console.log(
              `  fxedit: ${s.id}#${s.idx} alpha ${v0}→${v1} · ảnh lệch ${diff}% (nhiễu ${noise}%) · Ctrl+Z ${fxEditRes.undo ? 'ok' : 'HỎNG'} · lặp ${fxEditRes.loop ? 'ok' : 'HỎNG'} · ${fxEditRes.save}`,
            );
          } finally {
            restore();
            process.off('exit', restore);
            await pg.evaluate(() => {
              const fe = window.__dienvo!.fxEdit!;
              if (fe.solo >= 0) fe.soloToggle(fe.solo);
              fe.preview(false);
              fe.revert();
              fe.select(-1);
              window.__dienvo!.time.setPaused(false);
            });
          }
        }
      }
      await tid(pg, 'dienvo-soi-fxmode-sim').click();
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 1) đấu trường phát lại (bấm đấu trường ở Soi tự sang Phát lại)
    for (const a of REPLAY_ARENAS) {
      const from = all.length;
      await openSec('scene');
      await tid(pg, `dienvo-arena-${a}`).click();
      await pg.waitForFunction(() => window.__dienvo?.field.mode === 'replay', undefined, { timeout: 30_000, polling: 250 });
      await arenaOn(a);
      await wait(3000);
      const err = await pg.evaluate(() => window.__dienvo!.scene.error);
      if (err) all.push(`arena ${a}: lỗi dựng trận ${err}`);
      await shoot(`arena:${a}`, from);
    }
    // 2) mọi mục (ở đấu trường cuối)
    for (const k of SECTIONS) {
      const from = all.length;
      await openSec(k);
      await wait(500);
      await shoot(`sec:${k}`, from);
    }

    // 2b) API agent (DV2-6b): chuỗi lệnh chuẩn pick → knob → run → read → shot KHÔNG qua UI, cộng nhật ký trận (tua tới một dòng) và phòng camera
    //     (xem trước khung boss). Ảnh từ `shot.cell` ra thư mục out (không ghi vào repo).
    const api = await (async () => {
      const from = all.length;
      const res = await pg.evaluate(async () => {
        const a = window.__dienvo!.api;
        // nhật ký trận của đấu trường Phát lại đang chạy: tua tới dòng giữa
        const ev = a.events.list();
        const mid = ev[Math.floor(ev.length / 2)];
        const seek = mid ? await a.events.seek(mid.i) : null;
        // pick → knob → run → read → shot
        await a.pick.field('soi');
        const boss = a.pick.list('boss', '', 1)[0];
        const pick = boss ? await a.pick.boss(boss.id) : null;
        const dist0 = a.knob.get('cam.action', 'dist');
        const dist1 = a.knob.set('cam.action', 'dist', 14);
        const cam = await a.camRoom.previewBoss({ cam: 'action', timeoutMs: 30_000 });
        const probe = await a.run.probe(500);
        const state = a.read.state();
        const shot = await a.shot.cell({ scale: 0.5 });
        a.knob.reset('cam.action');
        a.camRoom.frame(false);
        // mã lỗi rõ (không khai báo hàm có tên trong evaluate: tsx chèn `__name` không có trong trang)
        const codes: string[] = [];
        for (const f of [() => a.pick.monster('khong_co_quai_nay'), () => a.knob.set('cam.action', 'khong_co', 1)]) {
          try {
            await f();
            codes.push('none');
          } catch (e) {
            codes.push(String((e as { code?: string }).code ?? 'no-code'));
          }
        }
        return {
          version: a.version,
          help: a.help().length,
          events: ev.length,
          seek: seek && mid ? { row: mid.i, k: mid.k, frame: mid.frame, at: seek.frame } : null,
          pick: pick?.sel ?? null,
          knob: { dist0, dist1, back: a.knob.get('cam.action', 'dist') },
          cam: { mon: cam.mon, measured: cam.measured, camTop: cam.camTop, fits: cam.fits },
          probe: !!probe,
          state: { field: state.field, sel: state.sel, stage: state.stage },
          shot: { w: shot.w, h: shot.h, draws: shot.draws, dataUrl: shot.dataUrl },
          errs: { notFound: codes[0], badKnob: codes[1] },
        };
      });
      const shotFile = `${tag}-api-shot.png`;
      fs.writeFileSync(path.join(r.out, shotFile), Buffer.from(res.shot.dataUrl.split(',')[1] ?? '', 'base64'));
      const bad: string[] = [];
      if (!res.seek || Math.abs(res.seek.at - res.seek.frame) > 2) bad.push(`events.seek lệch khung (${JSON.stringify(res.seek)})`);
      if (!res.pick) bad.push('pick.boss: Thư viện không có Ải Chủ');
      if (res.knob.dist1 !== 14 || res.knob.back !== res.knob.dist0) bad.push(`knob cam.action.dist ${JSON.stringify(res.knob)}`);
      if (!res.cam.measured) bad.push('camRoom.previewBoss chưa đo xong');
      if (res.shot.w < 100 || res.shot.h < 100) bad.push(`shot.cell ${res.shot.w}×${res.shot.h}`);
      if (res.errs.notFound !== 'not_found' || res.errs.badKnob !== 'not_found') bad.push(`mã lỗi ${JSON.stringify(res.errs)}`);
      for (const b of bad) all.push(`api: ${b}`);
      console.log(
        `  api v${res.version}: ${res.help} lệnh · nhật ký ${res.events} dòng, tua dòng ${res.seek?.row} (${res.seek?.k}) khung ${res.seek?.frame} → ${res.seek?.at} · boss ${res.pick?.id} cao ${res.cam.camTop} m · ảnh ${res.shot.w}×${res.shot.h} draw ${res.shot.draws} · ${bad.length ? `HỎNG ${bad.length}` : 'ok'}`,
      );
      await shoot('api', from);
      return { ...res, shot: { w: res.shot.w, h: res.shot.h, draws: res.shot.draws, file: shotFile }, ok: bad.length === 0 };
    })();
    // 3) Chơi tay: trang tải lại sang ActionStage
    {
      const from = all.length;
      await openSec('scene');
      await tid(pg, 'dienvo-arena-action').click();
      await pg.waitForFunction(() => !!window.__dienvo?.act, undefined, { timeout: 120_000, polling: 250 });
      await pg.evaluate(() => window.__dienvo!.act!.set({ autopilot: true, immortal: true }));
      await wait(5000);
      await shoot('arena:action', from);
      for (const k of ACTION_SECTIONS) {
        const f2 = all.length;
        await openSec(k);
        await wait(500);
        await shoot(`action-sec:${k}`, f2);
      }
    }

    // 3b) Phòng di chuyển (DV2-2c): mô-đun Nhân vật, cả bộ kịch bản lái tự động (bảng → <tag>-loco.md), khung nhỏ bên hông (ảnh + draw riêng),
    //     tờ ảnh bên hông chạy thẳng (PNG ra thư mục out, không ghi vào repo)
    const loco: {
      md: string;
      frames: number;
      ms: number;
      pip: { draws: number; tris: number; ms: number } | null;
      sheet: string;
      per: { id: string; digest: Record<string, number> }[];
    } = {
      md: '',
      frames: 0,
      ms: 0,
      pip: null,
      sheet: '',
      per: [],
    };
    if (runLoco) {
      const from = all.length;
      await tid(pg, 'dienvo-mod-char').click();
      await tid(pg, 'dienvo-loco').waitFor({ timeout: 10_000 });
      const res = await pg.evaluate(async () => {
        const L = window.__dienvo!.loco!;
        const r = await L.runAll();
        return { md: L.markdown(), frames: r.frames, ms: r.ms, per: r.per.map((p) => ({ id: p.id, digest: { ...p.digest } })) };
      });
      Object.assign(loco, res);
      fs.writeFileSync(path.join(r.out, `${tag}-loco.md`), res.md);
      console.log(`  phòng di chuyển: ${res.frames} khung, ${Math.round(res.ms / 1000)} s → ${tag}-loco.md`);
      await shoot('loco:strip', from);
      const f2 = all.length;
      await pg.evaluate(() => window.__dienvo!.loco!.pip(true));
      await wait(1500);
      loco.pip = await pg.evaluate(() => window.__dienvo!.side!.stats());
      await shoot('loco:pip', f2);
      const png = await pg.evaluate(() => window.__dienvo!.loco!.sheet('straight', { every: 4, cols: 8, max: 32, from: 30 }));
      if (png) {
        loco.sheet = `${tag}-loco-sheet.png`;
        fs.writeFileSync(path.join(r.out, loco.sheet), Buffer.from(png.split(',')[1] ?? '', 'base64'));
      } else all.push('phòng di chuyển: tờ ảnh bên hông rỗng');
      await pg.evaluate(() => window.__dienvo!.loco!.pip(false));
      console.log(
        `  khung nhỏ bên hông: ${loco.pip?.draws ?? '?'} draw, ${loco.pip?.ms.toFixed(2) ?? '?'} ms; tờ ảnh ${loco.sheet || 'KHÔNG'}`,
      );
      await tid(pg, 'dienvo-mod-battle').click();
    }

    // 3c) Kiểm khớp #C80 (DV2-3c): đúng điều kiện harness `polish/c80/tool/loidinh.mjs` (trang chơi tay, Kiếm tu cấp 60, Ải ai_nk_1 tầng 1, seed 7, Ngân Long,
    // 1280×720, dừng vòng vẽ + bước tay 60 Hz, Lôi Đình Nhất Kiếm Kiếm Ý 5 lên điểm lệch 4 m ngang / 1 m về phía camera), nhưng % chói đọc bằng BỘ ĐỌC CỦA PHÒNG
    // TẬP (game/dienvo/fxMeter.ts nạp qua Vite dev, đủ điểm ảnh, cả canvas) ở đúng khung đó; kèm số tính từ ảnh chụp trang (cách #C80) để đối chiếu.
    // HỎNG khi bộ đọc lệch ảnh chụp của CHÍNH khung đó quá sai số (C80_TOL: kiểm dụng cụ đo). Lệch số #C80 (POLISH_LOG) chỉ CẢNH BÁO: số #C80 là đầu ra FX
    // của một thời điểm, chỉnh Lôi Đình/kiemFx sau này hợp lệ làm số đổi. Mã chạy trong trang viết dạng chuỗi (tsx không chèn `__name`).
    if (runC80) {
      const c80ctx = await r.browser.newContext({ viewport: { width: 1280, height: 720 } });
      const name = `dvc80${Date.now() % 100000}`;
      await c80ctx.addInitScript((n) => {
        localStorage.setItem('dtl.quality', 'high');
        localStorage.setItem('dtl.qualityLock', '1');
        localStorage.setItem('dtl.seen.sect.' + n, '1');
      }, name);
      const cp = await c80ctx.newPage();
      const c80err = watchErrors(cp, { into: r.errors, tag: 'c80' });
      const u = gameUrl(
        r.clientPort,
        { idle: 'mock', play: 'action', path: 'kiem_tu', level: 60, stage: 'ai_nk_1', tier: 1, style: 'thuymac', seed: 7, swordStyle: 'donghua', auto: name },
        { renderer: r.renderer },
      );
      await cp.goto(u, { waitUntil: 'load', timeout: 300_000 });
      await cp.waitForFunction(
        `(() => { const g = window.__game; const A = window.__action; return !!(g && A && A.state().steps >= 20 && g.skillFx && g.ents?.players?.get(g.sid)?.model?.rig); })()`,
        undefined,
        { timeout: 300_000, polling: 500 },
      );
      await cp.evaluate(`(async () => {
        const g = window.__game;
        const A = window.__action;
        A.setAuto(false);
        g.renderer.setAnimationLoop(null);
        let T = performance.now();
        performance.now = () => T;
        const M = await import('/src/game/dienvo/fxMeter.ts');
        const meter = new M.DvFxMeter({ canvas: g.renderer.domElement, cell: () => null, draws: () => g.lastRender.drawCalls, tris: () => g.lastRender.triangles });
        g.devPostRender = () => meter.post();
        const p = g.ents.players.get(g.sid);
        const o = p.model.root ?? p.model;
        const pos = o.position ?? { x: 0, y: 0, z: 0 };
        window.__c80 = { meter, pos: { x: pos.x, y: pos.y, z: pos.z }, step: (ms) => { T += ms; g.frame(); } };
      })()`);
      const ms = 1000 / 60;
      await cp.evaluate(`(() => { for (let i = 0; i < 30; i++) window.__c80.step(${ms}); })()`);
      await cp.evaluate(`(() => {
        const g = window.__game;
        const a = window.__c80.pos;
        const c = g.camera.position;
        const dx = a.x - c.x;
        const dz = a.z - c.z;
        const L = Math.hypot(dx, dz) || 1;
        const tx = a.x - (dz / L) * 4 - (dx / L) * 1;
        const tz = a.z + (dx / L) * 4 - (dz / L) * 1;
        g.skillFx.runner.v.kiem('loi_dinh_nhat_kiem', { actor: a, tx, ty: a.y, tz, cam: { x: c.x, y: c.y, z: c.z }, seed: 7, mine: true, kiemY: 5 });
      })()`);
      let t = 0;
      const crow: C80Row[] = [];
      for (const off of C80_OFFS) {
        const k = Math.round((off - t) * 60);
        // bước k−1 khung, hẹn đọc, bước khung cuối (đọc ngay sau khi vẽ khung đó: đúng khung mà ảnh chụp sau đó thấy)
        const app = (await cp.evaluate(`(async () => {
          const H = window.__c80;
          for (let i = 0; i < ${k} - 1; i++) H.step(${ms});
          let done = false;
          const pr = H.meter.read({ scale: 1, region: 'full' }).then((x) => ((done = true), x));
          H.step(${ms});
          // khung đầu có thể đang dựng shader (Game.frame về sớm, không vẽ): bước thêm tới khi đọc được, tối đa 10 khung
          for (let i = 0; i < 10 && !done; i++) {
            await new Promise((r) => setTimeout(r, 0));
            if (!done) H.step(${ms});
          }
          return await pr;
        })()`)) as { l235: number; l250: number; mean: number; path: string } | null;
        t = off;
        const png = await cp.screenshot({ path: path.join(r.out, `${tag}-c80-${String(Math.round(off * 1000)).padStart(4, '0')}ms.png`) });
        // cùng khung (vòng vẽ dừng), ẩn HUD DOM: bộ đọc chỉ thấy canvas, ảnh chụp trang có thêm chữ/khung HUD đè lên
        await cp.evaluate(`(() => { const st = document.createElement('style'); st.id = 'dvc80-bare'; st.textContent = 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }'; document.head.appendChild(st); })()`);
        const bare = await lumaPct(await cp.screenshot());
        await cp.evaluate(`document.getElementById('dvc80-bare')?.remove()`);
        crow.push({ off, app: app && { l235: app.l235, l250: app.l250, mean: app.mean }, shot: await lumaPct(png), bare });
      }
      const best = (k: 'l235' | 'l250', src: 'app' | 'shot') =>
        crow.reduce((m, x) => {
          const v = (src === 'app' ? x.app?.[k] : x.shot[k]) ?? 0;
          return v > m.v ? { v, at: x.off } : m;
        }, { v: 0, at: 0 });
      const ref = C80_REF[tag];
      const a250 = best('l250', 'app');
      const a235 = best('l235', 'app');
      const okC80 = crow.every((x) => !!x.app) && Math.abs(a250.v - ref.l250) <= C80_TOL.l250 && Math.abs(a235.v - ref.l235) <= C80_TOL.l235;
      const dShot = crow.reduce((m, x) => (x.app ? { l250: Math.max(m.l250, Math.abs(x.app.l250 - x.bare.l250)), l235: Math.max(m.l235, Math.abs(x.app.l235 - x.bare.l235)) } : m), { l250: 0, l235: 0 });
      const okShot = crow.every((x) => !!x.app) && dShot.l250 <= C80_TOL.l250 && dShot.l235 <= C80_TOL.l235;
      const path0 = String(await cp.evaluate(`window.__c80.meter.path`));
      c80 = { renderer: tag, ref, app: { l250: a250.v, l235: a235.v, at250: a250.at, at235: a235.at }, shot: { l250: best('l250', 'shot').v, l235: best('l235', 'shot').v }, rows: crow, path: path0, ok: okC80, okShot, dShot };
      console.log(
        `  #C80: phòng tập ≥250 ${pct2(a250.v)}% (lúc ${a250.at} s) · ≥235 ${pct2(a235.v)}% · ảnh chụp ${pct2(c80.shot.l250)} / ${pct2(c80.shot.l235)} · #C80 ${ref.l250} / ${ref.l235} → ${okC80 ? 'khớp' : 'LỆCH (cảnh báo)'} · bộ đọc vs ảnh chụp chỉ canvas lệch tối đa ${pct2(dShot.l250)} / ${pct2(dShot.l235)} → ${okShot ? 'khớp' : 'LỆCH'} (${path0}), lỗi trang ${c80err.length}`,
      );
      if (!okShot) all.push(`#C80: bộ đọc lệch ảnh chụp chỉ canvas cùng khung quá sai số (≥250 ${pct2(dShot.l250)}, ≥235 ${pct2(dShot.l235)} điểm %; sai số ±${C80_TOL.l250} / ±${C80_TOL.l235})`);
      if (!okC80) console.warn(`  CẢNH BÁO #C80: lệch số POLISH_LOG quá sai số (≥250 ${pct2(a250.v)} so với ${ref.l250} ±${C80_TOL.l250}; ≥235 ${pct2(a235.v)} so với ${ref.l235} ±${C80_TOL.l235}): FX Lôi Đình/kiemFx đã đổi từ #C80?`);
      await c80ctx.close();
    }

    // 3d) Bộ hồi quy (DV2-6a): draw/CPU sân khấu chơi tay cho mốc (bản ngắn 20 s, đủ 40 s)
    let idle: (IdleMark & { backend: string }) | null = null;
    if (suite) {
      idle = await idlePerf(r, fullCheck ? 40 : 20);
      console.log(`  sân khấu chơi tay (${idle.backend}): ${idle.frames} khung, draw p95 ${idle.drawP95} (max ${idle.drawMax}), CPU p95 ${idle.cpuP95} ms (tb ${idle.cpuAvg})`);
      if (idle.frames < 60) all.push(`sân khấu chơi tay: chỉ đo được ${idle.frames} khung`);
    }

    // 4) nút Kiểm toàn bộ của bảng (tải lại trang hai lần: ra phát lại rồi vào lại Chơi tay); `--full`: bản đủ của các bước hàng loạt
    let check: Window['__dienvoCheck'] | null = null;
    if (runCheck) {
      await tid(pg, 'dienvo-mod-battle').click();
      if (fullCheck) await tid(pg, 'dienvo-check-full').check();
      await tid(pg, 'dienvo-check').click();
      await pg.waitForFunction(() => !!window.__dienvoCheck, undefined, { timeout: fullCheck ? 1_800_000 : 300_000, polling: 500 });
      check = await pg.evaluate(() => window.__dienvoCheck!);
      await tid(pg, 'dienvo-check-sum').waitFor({ timeout: 10_000 });
      await pg.screenshot({ path: path.join(r.out, `${tag}-check.png`) });
      console.log(
        `  Kiểm toàn bộ${fullCheck ? ' (bản đủ)' : ''}: ${check!.summary.passed}/${check!.summary.total} qua, ${check!.summary.warned} cảnh báo, ${check!.summary.errors} lỗi console; nhóm ${check!.summary.groups.map((g) => `${g.group}=${g.status}${g.warn.length ? `[${g.warn.join(',')}]` : ''}`).join(' ')}`,
      );
    }
    await ctx.close();

    // 5) Bộ hồi quy (DV2-6a): gom số đo thành mốc, so với mốc đã ghi (ngoài repo), ghi bảng
    let regressMd = '';
    let regressN = 0;
    if (suite) {
      const commit = (() => {
        try {
          return execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
        } catch {
          return '';
        }
      })();
      const cur: DvBaseline = {
        v: 1,
        renderer: tag,
        at: new Date().toISOString(),
        commit,
        note: opt('--note', ''),
        full: fullCheck,
        skills: Object.fromEntries(
          fxRows.filter((x) => x.samples > 0).map((x) => [`${x.owner}:${x.id}`, { l235: x.l235, l250: x.l250, draw: x.draw, draw0: x.draw0, busy: x.busy, jobs: x.jobs, drops: x.drops }]),
        ),
        c80: c80 ? { l250: c80.app.l250, l235: c80.app.l235 } : null,
        mons: Object.fromEntries(monRows.filter((x) => x.loaded).map((x) => [`${x.kind}:${x.id}`, { skew: monSkew(x.atk), flags: [...x.flags].sort() }])),
        monOver: {
          horde: monRows.filter((x) => x.fits.horde === false).map((x) => `${x.kind}:${x.id}`).sort(),
          action: monRows.filter((x) => x.fits.action === false).map((x) => `${x.kind}:${x.id}`).sort(),
        },
        loco: Object.fromEntries(loco.per.map((p) => [p.id, locoMark(p.digest)])),
        idle: idle && { frames: idle.frames, drawP95: idle.drawP95, drawMax: idle.drawMax, cpuAvg: idle.cpuAvg, cpuP95: idle.cpuP95 },
      };
      writeJson(r.out, `${tag}-baseline-run.json`, cur);
      const file = baselineFile(tag);
      const base = fs.existsSync(file) ? parseBaseline(fs.readFileSync(file, 'utf8')) : null;
      if (base) {
        const rep = compareBaseline(base, cur);
        regressN = rep.regress;
        regressMd = regressMarkdown(rep, { baseFile: file, base });
        console.log(`  mốc: so với ${file} (${base.at}, ${base.commit}): ${rep.regress} lùi, ${rep.better} tốt lên, ${rep.added} mới, ${rep.gone} mất`);
        for (const x of rep.rows.filter((y) => y.kind === 'regress')) console.log(`    LÙI ${x.group} ${x.key} ${x.metric}: ${x.base} → ${x.cur} (ngưỡng ${x.tol ?? 'mới'})`);
      } else {
        regressMd = fs.existsSync(file) ? `Mốc \`${file}\` hỏng/sai phiên bản: đã ghi mốc mới.` : `Chưa có mốc: đã ghi mốc đầu tiên \`${file}\`.`;
        console.log(`  mốc: ${regressMd}`);
      }
      if (!base || flag('--update-baseline')) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(cur, null, 2) + '\n');
        if (base) console.log(`  mốc: đã ghi đè ${file} (--update-baseline)`);
      }
      fs.writeFileSync(path.join(r.out, `${tag}-baseline.md`), `# Bộ hồi quy Diễn Võ Trường (${tag})\n\n${regressMd}\n`);
    }

    const black = rows.filter((x) => x.black);
    const errors = [...new Set(r.errors)];
    const failed = check?.summary.failed ?? [];
    const report = {
      renderer: tag,
      backend: rows[0]?.backend,
      style,
      level,
      url,
      rows,
      errors,
      check: check?.summary ?? null,
      mon: monRows.length,
      idle,
      regress: suite ? { n: regressN, allow: allowRegress } : null,
      fx: { shots: fxShots, rows: fxRows, edit: fxEditRes, measure: fxMeasure, strike: fxStrike },
      c80,
      api,
    };
    writeJson(r.out, 'report.json', report);
    const groupsMd = check
      ? [
          '| Nhóm hàng loạt | Trạng thái | Cảnh báo |',
          '| --- | --- | --- |',
          ...check.summary.groups.map((g) => `| ${g.group} | ${{ pass: 'đạt', warn: 'cảnh báo', fail: 'HỎNG', none: 'chưa chạy' }[g.status]} | ${g.warn.join(', ') || '–'} |`),
          '',
        ]
      : [];
    const md = [
      `# Diễn Võ Trường: pnpm shots dienvo${suite ? ' --suite' : ''} (${tag}, backend ${report.backend}, style ${style})`,
      '',
      ...(suite
        ? [
            `## Bộ hồi quy (DV2-6a)${fullCheck ? ' — bản đủ' : ''}`,
            '',
            idle
              ? `Sân khấu chơi tay (${idle.backend}, ${idle.frames} khung): draw p95 ${idle.drawP95} (max ${idle.drawMax}), CPU p95 ${idle.cpuP95} ms (tb ${idle.cpuAvg}).`
              : 'Sân khấu chơi tay: không đo.',
            '',
            regressMd,
            '',
            ...groupsMd,
          ]
        : groupsMd),
      '| Bước | Ảnh | Độ sáng | Lệch chuẩn | Draw | Tam giác | Khung | Lỗi console |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...rows.map(
        (x) =>
          `| ${x.step} | ${x.file} | ${x.frame.lum} | ${x.frame.std} | ${x.drawCalls} | ${x.triangles} | ${x.black ?? 'ok'} | ${x.errors.length} |`,
      ),
      '',
      ...(fxRows.length
        ? [
            `## Bàn thử FX: Chạy tất cả chiêu (${fxRows.filter((x) => x.played && !x.errors.length).length}/${fxRows.length} đạt, DV2-3c: đo chói/pool/draw + ảnh chói nhất)`,
            '',
            fxSweepMd,
            '',
            '| Timeline | Chủ | Lưới | Hạt | Kiếm | Nóng ms |',
            '| --- | --- | --- | --- | --- | --- |',
            ...fxRows.map((x) => `| ${x.id} | ${x.owner} | ${x.mesh} | ${x.particles} | ${x.kiem} | ${Math.round(x.warmMs)} |`),
            '',
            ...(fxMeasure
              ? [
                  `Đo một lần phát (${fxMeasure.id}): ${fxMeasure.n} mẫu, đọc ${fxMeasure.path} ${fxMeasure.readMs.toFixed(2)} ms/lần, ≥235 đỉnh ${pct2(fxMeasure.peak.l235)}%, ≥250 đỉnh ${pct2(fxMeasure.peak.l250)}% lúc ${fxMeasure.peak.at.toFixed(2)} s, pool ${fxMeasure.peak.busy}/${fxMeasure.peak.jobs}/${fxMeasure.peak.drops}, draw ${fxMeasure.peak.draw0}→${fxMeasure.peak.draw}, tam giác ${fxMeasure.peak.tris}.`,
                  '',
                ]
              : []),
            ...(fxStrike
              ? [
                  `Đòn quái ở mô-đun Chiêu (${fxStrike.id}): sát thương ${fxStrike.strike?.dmg ?? '–'} s, vùng thật r ${fxStrike.strike?.zone?.r.toFixed(2) ?? '–'} m, ${fxStrike.n} mẫu, ≥235 đỉnh ${pct2(fxStrike.peak.l235)}%, ≥250 đỉnh ${pct2(fxStrike.peak.l250)}%, draw ${fxStrike.peak.draw0}→${fxStrike.peak.draw}.`,
                  '',
                ]
              : []),
            '| Ảnh mốc trúng | Mốc (s) | Chói ≥250 (%) | Draw |',
            '| --- | --- | --- | --- |',
            ...fxShots.map((x) => `| ${x.file} | ${x.t} | ${x.glare} | ${x.draw} |`),
            '',
          ]
        : []),
      ...(c80
        ? [
            `## Kiểm khớp #C80 (${c80.renderer}): số #C80 ${c80.ok ? 'khớp' : 'LỆCH (cảnh báo)'}, bộ đọc vs ảnh chụp chỉ canvas cùng khung ${c80.okShot ? 'khớp' : 'LỆCH'} (lệch tối đa ${pct2(c80.dShot.l250)} / ${pct2(c80.dShot.l235)}); sai số ±${C80_TOL.l250} (≥250) / ±${C80_TOL.l235} (≥235) điểm %`,
            '',
            '| Nguồn | ≥250 đỉnh % | ≥235 đỉnh % |',
            '| --- | --- | --- |',
            `| #C80 (POLISH_LOG, harness ảnh chụp) | ${c80.ref.l250} | ${c80.ref.l235} |`,
            `| Phòng tập (fxMeter, canvas, ${c80.path}) | ${pct2(c80.app.l250)} (lúc ${c80.app.at250} s) | ${pct2(c80.app.l235)} (lúc ${c80.app.at235} s) |`,
            `| Ảnh chụp trang lần này (cách #C80) | ${pct2(c80.shot.l250)} | ${pct2(c80.shot.l235)} |`,
            '',
            '| Mốc s | Phòng tập ≥235 / ≥250 / luma tb | Ảnh chụp chỉ canvas ≥235 / ≥250 / luma tb | Ảnh chụp trang (có HUD) ≥235 / ≥250 / luma tb |',
            '| --- | --- | --- | --- |',
            ...c80.rows.map(
              (x) =>
                `| ${x.off} | ${x.app ? `${pct2(x.app.l235)} / ${pct2(x.app.l250)} / ${x.app.mean.toFixed(1)}` : 'không đọc được'} | ${pct2(x.bare.l235)} / ${pct2(x.bare.l250)} / ${x.bare.mean.toFixed(1)} | ${pct2(x.shot.l235)} / ${pct2(x.shot.l250)} / ${x.shot.mean.toFixed(1)} |`,
            ),
            '',
          ]
        : []),
      ...(loco.md
        ? [
            `## Phòng di chuyển: cả bộ kịch bản (${loco.frames} khung, ${Math.round(loco.ms / 1000)} s)`,
            '',
            loco.md,
            `Khung nhỏ bên hông: ${loco.pip ? `${loco.pip.draws} draw, ${loco.pip.tris} tam giác, ${loco.pip.ms.toFixed(2)} ms` : '–'} · tờ ảnh: ${loco.sheet || '–'}`,
            '',
          ]
        : []),
      ...(fxEditRes
        ? [
            `## Sự kiện FX (DV2-3b): ${fxEditRes.id} events[${fxEditRes.idx}].alpha ${fxEditRes.v0} → ${fxEditRes.v1} (mốc ${fxEditRes.at} s)`,
            '',
            `Ảnh lệch ${fxEditRes.diff}% (nhiễu cùng khung ${fxEditRes.noise}%) · Ctrl+Z ${fxEditRes.undo ? 'về gốc' : 'HỎNG'} · Xem trước đoạn ${fxEditRes.loop ? 'phát' : 'HỎNG'} · ${fxEditRes.save}`,
            '',
          ]
        : []),
      check
        ? `Kiểm toàn bộ (trong trình duyệt${check.summary.full ? ', bản đủ' : ''}): ${check.summary.passed}/${check.summary.total} bước qua, ${check.summary.warned} có cảnh báo, ${check.summary.errors} lỗi console.`
        : 'Kiểm toàn bộ: bỏ qua (--nocheck 1).',
      ...failed.map((f) => `- hỏng ${f.step}: ${f.why.join(', ')}`),
      '',
      errors.length ? `## Lỗi console (${errors.length})\n\n` + errors.map((e) => `- ${e}`).join('\n') : 'Lỗi console: 0.',
      '',
      `API agent (DV2-6b) v${api.version}: ${api.ok ? 'pick → knob → run → read → shot chạy không qua UI' : 'HỎNG (xem lỗi console)'} · ${api.help} lệnh · nhật ký ${api.events} dòng, tua khung ${api.seek?.frame} → ${api.seek?.at} · khung boss ${api.pick?.id ?? '-'} ${api.cam.measured ? 'đo xong' : 'chưa đo'} · ảnh ${api.shot.file}.`,
      '',
      `## Mô-đun Quái: Chạy tất cả quái (${monRows.length} mục)`,
      '',
      monG1
        ? `Bầy trong phòng (DV2-4b, số đo nhanh): ${monG1.crowd} con ${monG1.mon}, draw p95 ${monG1.drawP95} (max ${monG1.drawMax}), CPU p95 ${monG1.cpuP95} ms (tb ${monG1.cpuAvg}) → G1 ${monG1.ok ? 'đạt' : 'chưa đạt'} (${monG1.view}).`
        : 'Bầy trong phòng: không đo.',
      '',
      monMd,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(r.out, 'report.md'), md);
    console.log(`  báo cáo ${path.join(r.out, 'report.md')}`);

    const bad = [
      ...(errors.length ? [`${errors.length} lỗi console`] : []),
      ...black.map((x) => `${x.step}: ${x.black}`),
      ...failed.map((f) => `Kiểm toàn bộ hỏng ${f.step}: ${f.why.join(', ')}`),
      ...(regressN && !allowRegress ? [`${regressN} chỉ số lùi so với mốc (xem ${tag}-baseline.md; --allow-regress để chỉ cảnh báo)`] : []),
    ];
    if (regressN && allowRegress) console.warn(`  CẢNH BÁO: ${regressN} chỉ số lùi so với mốc (--allow-regress: không làm hỏng lần chạy)`);
    if (bad.length) throw new Error('[dienvo] ' + bad.join('; '));
  },
} satisfies Scenario;
