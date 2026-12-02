// Diễn Võ Trường (Đ4): đi qua mọi đấu trường (kể cả Chơi tay) và mọi thẻ của bảng phòng tập, mỗi bước một ảnh,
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

/** Giữ khớp DV_ARENAS / DV_TABS / ACTION_TABS của client (công cụ không import mã client). */
const REPLAY_ARENAS = ['dummy', 'stage', 'monster', 'boss', 'tower', 'pvp'];
const TABS = ['scene', 'play', 'fx', 'time', 'hud', 'ui'];
const ACTION_TABS = ['play', 'time', 'hud'];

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
  desc: 'Diễn Võ Trường: mọi đấu trường (kể cả Chơi tay) + mọi thẻ, mỗi bước một ảnh, khung đen, lỗi console, nút Kiểm toàn bộ; report.json/md',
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
    const arenaOn = (a: string) =>
      pg.waitForFunction((x) => window.__dienvo?.scene.running.arena === x, a, { timeout: 60_000, polling: 250 });

    const url = gameUrl(r.clientPort, { dienvo: 1, auto: `dvshot${Date.now() % 10000}`, style, level }, { renderer: r.renderer });
    await pg.goto(url, { waitUntil: 'load' });
    await pg.waitForFunction(() => !!window.__dienvo, undefined, { timeout: 120_000, polling: 250 });
    await wait(3000);

    // 1) đấu trường phát lại
    for (const a of REPLAY_ARENAS) {
      const from = all.length;
      await tid(pg, 'dienvo-tab-scene').click();
      await tid(pg, `dienvo-arena-${a}`).click();
      await arenaOn(a);
      await wait(3000);
      const err = await pg.evaluate(() => window.__dienvo!.scene.error);
      if (err) all.push(`arena ${a}: lỗi dựng trận ${err}`);
      await shoot(`arena:${a}`, from);
    }
    // 2) mọi thẻ (ở đấu trường cuối)
    for (const k of TABS) {
      const from = all.length;
      await tid(pg, `dienvo-tab-${k}`).click();
      await tid(pg, `dienvo-panel-${k}`).waitFor({ timeout: 10_000 });
      await wait(500);
      await shoot(`tab:${k}`, from);
    }
    // 3) Chơi tay: trang tải lại sang ActionStage
    {
      const from = all.length;
      await tid(pg, 'dienvo-tab-scene').click();
      await tid(pg, 'dienvo-arena-action').click();
      await pg.waitForFunction(() => !!window.__dienvo?.act, undefined, { timeout: 120_000, polling: 250 });
      await pg.evaluate(() => window.__dienvo!.act!.set({ autopilot: true, immortal: true }));
      await wait(5000);
      await shoot('arena:action', from);
      for (const k of ACTION_TABS) {
        const f2 = all.length;
        await tid(pg, `dienvo-tab-${k}`).click();
        await tid(pg, `dienvo-panel-${k}`).waitFor({ timeout: 10_000 });
        await wait(500);
        await shoot(`action-tab:${k}`, f2);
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
