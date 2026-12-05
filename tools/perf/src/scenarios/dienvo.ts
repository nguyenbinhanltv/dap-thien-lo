// Diễn Võ Trường (Đ4): đi qua mọi đấu trường (kể cả Chơi tay), mọi mục của Thanh tra ở mô-đun Trận (= thẻ cũ; vỏ "Xưởng" DV2-0a) và Thư viện (DV2-0b), mỗi bước một ảnh,
// đo khung đen (độ sáng/độ lệch chuẩn vùng giữa), gom lỗi console theo bước, rồi bấm nút "Kiểm toàn bộ" của bảng
// (cùng trình tự, chạy trong trình duyệt) và ghi tóm tắt. Báo cáo: <out>/report.json + report.md.
// Thoát khác 0 khi có lỗi console, khung đen hoặc bước "Kiểm toàn bộ" hỏng.
//   pnpm shots dienvo --out <thư mục> [--renderer webgl2] [--style thuymac|goc] [--level 20] [--nocheck 1]
// Luôn tắt tiếng (?mute=1, Chrome --mute-audio). Trình tự trong client: apps/client/src/game/dienvo/check.ts.
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { gameUrl, watchErrors } from '../lib/browser';
import { blackVerdict, frameStats, type FrameStats } from '../lib/blackcheck';
import { opt } from '../lib/env';
import type { Scenario } from '../lib/scenario';
import { writeJson } from '../lib/shot';

/** Giữ khớp DV_ARENAS / DV_SECTIONS / ACTION_SECTIONS / DV_MODULES của client (công cụ không import mã client). */
const REPLAY_ARENAS = ['dummy', 'stage', 'monster', 'boss', 'tower', 'pvp'];
const SECTIONS = ['scene', 'play', 'fx', 'time', 'hud', 'ui'];
const ACTION_SECTIONS = ['play', 'time', 'hud'];
const MODULES = ['battle', 'skill', 'char', 'monster', 'item', 'check'];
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

export default {
  name: 'dienvo',
  desc: 'Diễn Võ Trường: mọi đấu trường (kể cả Chơi tay) + mọi mục Thanh tra, mỗi bước một ảnh, khung đen, lỗi console, nút Kiểm toàn bộ; report.json/md',
  usage: '[--style thuymac|goc] [--level 20] [--nocheck 1]',
  async run(r) {
    const style = opt('--style', 'thuymac');
    const level = opt('--level', '20');
    const runCheck = opt('--nocheck', '0') !== '1';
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
      const row: Row = { step, file, frame, black: blackVerdict(frame), drawCalls: m.drawCalls, triangles: m.triangles, backend: m.backend, errors: all.slice(from) };
      rows.push(row);
      console.log(`  ${step.padEnd(14)} ${file}  lum ${frame.lum} std ${frame.std}  draw ${m.drawCalls}  ${row.black ?? 'ok'}  lỗi ${row.errors.length}`);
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

    const url = gameUrl(r.clientPort, { dienvo: 1, auto: `dvshot${Date.now() % 10000}`, style, level }, { renderer: r.renderer });
    await pg.goto(url, { waitUntil: 'load' });
    await pg.waitForFunction(() => !!window.__dienvo, undefined, { timeout: 120_000, polling: 250 });
    await wait(3000);

    // 0) vỏ "Xưởng" (DV2-0a): mọi mô-đun bấm được (chưa có nội dung thì hiện "sắp có"), phím 1/2/3 thu gọn/mở từng cột
    {
      const from = all.length;
      for (const m of MODULES) {
        await tid(pg, `dienvo-mod-${m}`).click();
        if (m !== 'battle') await tid(pg, 'dienvo-insp-soon').waitFor({ timeout: 10_000 });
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

    // 1) đấu trường phát lại
    for (const a of REPLAY_ARENAS) {
      const from = all.length;
      await openSec('scene');
      await tid(pg, `dienvo-arena-${a}`).click();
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

    // 4) nút Kiểm toàn bộ của bảng (tải lại trang hai lần: ra phát lại rồi vào lại Chơi tay)
    let check: Window['__dienvoCheck'] | null = null;
    if (runCheck) {
      await tid(pg, 'dienvo-check').click();
      await pg.waitForFunction(() => !!window.__dienvoCheck, undefined, { timeout: 300_000, polling: 500 });
      check = await pg.evaluate(() => window.__dienvoCheck!);
      await tid(pg, 'dienvo-check-sum').waitFor({ timeout: 10_000 });
      await pg.screenshot({ path: path.join(r.out, `${tag}-check.png`) });
      console.log(`  Kiểm toàn bộ: ${check!.summary.passed}/${check!.summary.total} qua, ${check!.summary.errors} lỗi console`);
    }
    await ctx.close();

    const black = rows.filter((x) => x.black);
    const errors = [...new Set(r.errors)];
    const failed = check?.summary.failed ?? [];
    const report = { renderer: tag, backend: rows[0]?.backend, style, level, url, rows, errors, check: check?.summary ?? null };
    writeJson(r.out, 'report.json', report);
    const md = [
      `# Diễn Võ Trường: pnpm shots dienvo (${tag}, backend ${report.backend}, style ${style})`,
      '',
      '| Bước | Ảnh | Độ sáng | Lệch chuẩn | Draw | Tam giác | Khung | Lỗi console |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...rows.map((x) => `| ${x.step} | ${x.file} | ${x.frame.lum} | ${x.frame.std} | ${x.drawCalls} | ${x.triangles} | ${x.black ?? 'ok'} | ${x.errors.length} |`),
      '',
      check ? `Kiểm toàn bộ (trong trình duyệt): ${check.summary.passed}/${check.summary.total} bước qua, ${check.summary.errors} lỗi console.` : 'Kiểm toàn bộ: bỏ qua (--nocheck 1).',
      ...failed.map((f) => `- hỏng ${f.step}: ${f.why.join(', ')}`),
      '',
      errors.length ? `## Lỗi console (${errors.length})\n\n` + errors.map((e) => `- ${e}`).join('\n') : 'Lỗi console: 0.',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(r.out, 'report.md'), md);
    console.log(`  báo cáo ${path.join(r.out, 'report.md')}`);

    const bad = [
      ...(errors.length ? [`${errors.length} lỗi console`] : []),
      ...black.map((x) => `${x.step}: ${x.black}`),
      ...failed.map((f) => `Kiểm toàn bộ hỏng ${f.step}: ${f.why.join(', ')}`),
    ];
    if (bad.length) throw new Error('[dienvo] ' + bad.join('; '));
  },
} satisfies Scenario;
