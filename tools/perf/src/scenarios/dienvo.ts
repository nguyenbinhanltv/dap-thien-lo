// Diễn Võ Trường (Đ4): đi qua mọi đấu trường (kể cả Chơi tay), mọi mục của Thanh tra ở mô-đun Trận (= thẻ cũ; vỏ "Xưởng" DV2-0a), Thư viện (DV2-0b)
// và Thanh tra (DV2-1b: đổi một núm → chấm đã đổi → Ctrl+Z về gốc, Ctrl+Y làm lại; bộ đo 1 s có tóm tắt), mô-đun Vật phẩm (DV2-5a: lưới icon,
// ba cỡ, chọn món → thẻ, đổi phẩm), mỗi bước một ảnh,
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
      if (back !== v0 || (await row.getAttribute('data-dirty')) !== 'false') all.push(`thanh tra: Ctrl+Z không về gốc (${knob}: ${back}, gốc ${v0})`);
      if ((await pg.evaluate(() => window.__dienvo!.undo.depth)) !== depth0) all.push('thanh tra: ngăn hoàn tác không về độ sâu cũ sau Ctrl+Z');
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
      console.log(`  insp: bộ đo frame A p95 ${fr?.a?.p95.toFixed(1)} ms (${fr?.a?.n} khung) · B p95 ${fr?.b?.p95.toFixed(1)} ms (${fr?.b?.n} khung)`);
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
      if ((await tid(pg, 'dienvo').getAttribute('data-dock')) !== 'false' || (await tid(pg, 'dienvo-dock').count()) > 0) all.push('vật phẩm: thanh thời gian chưa ẩn');
      await tid(pg, 'dienvo-items-q-all').click();
      // chờ manifest + tấm `idle` tải xong (ô đang tải không tính là thiếu)
      await pg.waitForFunction(() => !document.querySelector('[data-testid="dienvo-items-cell"][data-st="loading"]'), undefined, { timeout: 30_000, polling: 250 }).catch(() => undefined);
      const cnt = tid(pg, 'dienvo-items-count');
      const n = Object.fromEntries(await Promise.all(['total', 'ok', 'seal', 'missing'].map(async (k) => [k, Number(await cnt.getAttribute(`data-${k}`))] as const)));
      const cells = await tid(pg, 'dienvo-items-cell').count();
      if (n.total !== 72 || cells !== 72 * 6) all.push(`vật phẩm: ${n.total} icon / ${cells} ô (cần 72 / 432)`);
      if (n.missing) all.push(`vật phẩm: ${n.missing} icon thiếu trong manifest`);
      console.log(`  items: ${n.total} icon · ${n.ok} có tranh · ${n.seal} rơi về ấn · ${n.missing} thiếu · ${cells} ô`);
      for (const [s, px] of [['s', 34], ['m', 40], ['l', 48]] as const) {
        await tid(pg, `dienvo-items-size-${s}`).click();
        const w = await tid(pg, 'dienvo-items-cell').first().locator('.gear-icon').evaluate((el) => Math.round(el.getBoundingClientRect().width));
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
      if (sel?.id !== 'dp_weapon_r3' || (await card.getAttribute('data-bp')) !== 'dp_weapon_r3' || (await card.getAttribute('data-q')) !== '4' || libSel < 1)
        all.push(`vật phẩm: bấm ô dp_weapon_r3/q4 → lựa chọn ${sel?.id}, thẻ ${await card.getAttribute('data-bp')}/q${await card.getAttribute('data-q')}, Thư viện ${libSel}`);
      if ((await cell.getAttribute('aria-pressed')) !== 'true') all.push('vật phẩm: ô vừa bấm không có viền chọn');
      await pg.locator('#dv-it-q').selectOption('2');
      if ((await card.getAttribute('data-q')) !== '2') all.push(`vật phẩm: đổi phẩm ở Thanh tra → thẻ q${await card.getAttribute('data-q')} (cần 2)`);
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
          const m = (await import(/* @vite-ignore */ `${location.origin}/src/game/character/ikpose.ts`)) as { FOOT_PIN: { liftOn: number } };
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
      if (f2 !== f0 || (await row.getAttribute('data-dirty')) !== 'false') all.push(`sổ núm: Ctrl+Z không đưa FOOT_PIN.liftOn về gốc (${f2}, gốc ${f0})`);
      console.log(`  tune: nhóm ${groups.join(', ')} · FOOT_PIN.liftOn ${f0} → ${f1} → Ctrl+Z ${f2}`);
      await pg.evaluate(() => window.__dienvo!.tune?.resetAll());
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
