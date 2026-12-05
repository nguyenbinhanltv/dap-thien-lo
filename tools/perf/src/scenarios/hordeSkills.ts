// Biển Quái H4 `pnpm shots horde --mode skills`: đo và chụp BỘ CHIÊU VÙNG trong trận thật (`?dienvo=1&play=horde&hordeFill=<n>`, tự lái + bất tử).
// Mỗi (renderer × khung nhìn × hướng tu): lượt 1 đo khung (CPU `Game.frame()`, draw call) và gắn nhãn từng khung bằng mặt nạ chiêu đang vẽ
// (`HordeView.fxMask()`), tách riêng số đo lúc cự kiếm (`drop`) và mưa kiếm (`rain`) đang trên màn; lượt 2 chụp sáu ảnh cho mỗi chiêu
// (báo trước → trúng → tan; dừng thời gian hiển thị lúc chụp nên mốc ảnh đúng theo giây trận). Cùng ngưỡng G1 (desktop 300 con < 150 draw, CPU p95 < 8 ms; phone 150 con < 12 ms) áp cho CẢ các khung có chiêu.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Page } from 'playwright';
import { gameUrl, watchErrors } from '../lib/browser';
import { blackVerdict, frameStats } from '../lib/blackcheck';
import type { Run } from '../lib/scenario';
import { sheet, writeJson, type SheetRow } from '../lib/shot';
import { G1, summarize, type HordeSummary, type HordeView } from '../lib/horde';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Mốc chụp của mỗi chiêu (giây TRẬN kể từ lúc VFX của nó bật): báo trước → trúng → tan. Ảnh thứ `SHEET_SHOT` vào tờ ảnh. */
const SHOT_AT = [0.06, 0.2, 0.34, 0.5, 0.8, 1.3];
const SHEET_SHOT = 2;
/** Tốc độ thời gian hiển thị giữa hai ảnh (dừng hẳn lúc chụp). */
const SLOW = 0.2;
/** Trần chờ của lượt chụp (ms thật): tuyệt chiêu hồi 30 giây TRẬN, mà lúc chụp các chiêu khác trận chạy chậm ×0,2. */
const SHOT_LIMIT_MS = 150_000;

export interface SkillsOpts {
  renderers: string[];
  views: HordeView[];
  paths: string[];
  zoom: number;
  secs: number;
  style: string;
  level: number;
  /** Mốc chụp riêng (giây trận từ lúc ra chiêu, tăng dần); rỗng = `SHOT_AT`. Dùng để chụp chuỗi khung dày qua 5 nhịp của một chiêu. */
  at?: number[];
  /** Chỉ chụp các loại hình này (`fan`, `rain`…) hoặc các ô theo chỉ số trong bộ chiêu (`1` = mục thứ hai, #C6); rỗng = mọi chiêu của bộ chiêu. */
  kinds?: string[];
}

interface SkillsRow {
  renderer: string;
  backend: string;
  view: string;
  viewport: string;
  path: string;
  crowd: number;
  aliveAvg: number;
  kit: (string | null)[];
  all: HordeSummary;
  /** Chỉ các khung có VFX của loại hình đó đang vẽ (null = không gặp trong lúc đo). */
  byKind: Record<string, HordeSummary | null>;
  /** Số vết / lưỡi kiếm nhiều nhất cùng lúc, draw call của lớp vẽ bầy nhiều nhất. */
  decalsMax: number;
  bladesMax: number;
  hordeDrawsMax: number;
  /** Chi phí `HordeView` mỗi khung (đọc sự kiện + bể bản thể + VFX chiêu vùng), ms trung bình. */
  tickMs: number;
  dropped: number;
  shots: string[];
  /** Chiêu đang vẽ ở từng ảnh (`loại:pha:giây`). */
  acts: Record<string, string[]>;
  black: string[];
  errors: string[];
}

/** Bọc `__game.frame`: ghi [ms, draw, tam giác, mặt nạ chiêu] mỗi khung khi `rec` bật. */
async function installProbe(pg: Page): Promise<void> {
  await pg.evaluate(() => {
    const g = window.__game as unknown as Record<string, any>;
    const P = { rec: false, f: [] as number[][], raf: 0 };
    (window as unknown as { __hp: typeof P }).__hp = P;
    const frame = g.frame;
    g.frame = function (this: unknown) {
      const t0 = performance.now();
      frame.call(g);
      const dt = performance.now() - t0;
      if (P.rec)
        P.f.push([
          dt,
          g.renderer.info.render.drawCalls ?? g.renderer.info.render.calls,
          g.renderer.info.render.triangles,
          window.__action?.stage.horde?.fxMask() ?? 0,
        ]);
    };
  });
  await pg.evaluate(
    '(() => { const P = window.__hp; const t = () => { if (P.rec) P.raf++; requestAnimationFrame(t); }; requestAnimationFrame(t); })()',
  );
}

export async function runSkills(r: Run, o: SkillsOpts): Promise<string[]> {
  const rows: SkillsRow[] = [];
  const bad: string[] = [];
  const cells = new Map<string, { img: Buffer; caption: string }[]>();
  let gpu = '';
  for (const renderer of o.renderers) {
    for (const v of o.views) {
      const n = v.touch ? G1.phone.crowd : G1.desktop.crowd;
      const ctx = await r.browser.newContext({
        viewport: { width: v.width, height: v.height },
        deviceScaleFactor: v.dpr,
        ...(v.touch ? { hasTouch: true, isMobile: true } : {}),
      });
      await ctx.addInitScript((q) => {
        localStorage.setItem('dtl.quality', q);
        localStorage.setItem('dtl.qualityLock', '1');
      }, v.quality);
      for (const p of o.paths) {
        const tag = `${renderer}/${v.name}/${p}`;
        const pg = await ctx.newPage();
        const errs = watchErrors(pg, { tag, into: r.errors });
        const url = gameUrl(
          r.clientPort,
          {
            dienvo: 1,
            play: 'horde',
            hordeFill: n,
            zoom: o.zoom,
            auto: `hsk${Date.now() % 10000}`,
            style: o.style,
            level: o.level,
            path: p,
            ...(v.touch ? { touch: 1 } : {}),
          },
          { renderer },
        );
        await pg.goto(url, { waitUntil: 'load' });
        await pg.waitForFunction(() => !!window.__dienvo?.act && !!window.__action?.horde()?.ready, undefined, {
          timeout: 180_000,
          polling: 250,
        });
        await pg.evaluate(() => window.__dienvo!.act!.set({ autopilot: true, immortal: true }));
        await pg
          .waitForFunction((k) => (window.__action?.state().minions ?? 0) >= k * 0.9, n, { timeout: 60_000, polling: 250 })
          .catch(() => undefined);
        await wait(1500);
        await installProbe(pg);
        const backend = await pg.evaluate(() => window.__dienvo!.meters().backend.toLowerCase());
        gpu ||= await pg.evaluate(() => {
          const gl = document.createElement('canvas').getContext('webgl2');
          const ext = gl?.getExtension('WEBGL_debug_renderer_info');
          return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        });
        if (backend !== renderer) bad.push(`${tag}: backend thật là ${backend}`);

        // lượt 1: đo, không chụp (chụp làm lệch ms)
        await pg.evaluate(() => {
          const P = (window as unknown as { __hp: { rec: boolean; f: number[][]; raf: number } }).__hp;
          P.f = [];
          P.raf = 0;
          window.__action!.stage.horde?.resetStats();
          P.rec = true;
        });
        const alive: number[] = [];
        let decalsMax = 0;
        let bladesMax = 0;
        let hordeDrawsMax = 0;
        let press = 0;
        const t0 = Date.now();
        while (Date.now() - t0 < o.secs * 1000) {
          await wait(200);
          // bấm lần lượt cả năm ô (ô đang hồi thì mô phỏng bỏ qua): mọi chiêu ra ngay khi hồi xong, nặng hơn Pháp Lệnh tự đánh (vốn chờ điều kiện)
          const s = await pg.evaluate((slot) => {
            window.__action!.cast(slot);
            return { m: window.__action!.state().minions, h: window.__action!.horde() };
          }, press++ % 5);
          alive.push(s.m);
          decalsMax = Math.max(decalsMax, s.h?.fx.decals ?? 0);
          bladesMax = Math.max(bladesMax, s.h?.fx.blades ?? 0);
          hordeDrawsMax = Math.max(hordeDrawsMax, s.h?.draws ?? 0);
        }
        const m = await pg.evaluate(() => {
          const P = (window as unknown as { __hp: { rec: boolean; f: number[][]; raf: number } }).__hp;
          P.rec = false;
          return { f: P.f, raf: P.raf, horde: window.__action!.horde() };
        });
        const hv = m.horde;
        if (!hv || hv.error) bad.push(`${tag}: lớp vẽ bầy lỗi (${hv?.error ?? 'không có'})`);
        const kit = hv?.fx.kit ?? [];
        const byKind: Record<string, HordeSummary | null> = {};
        for (const kind of ['fan', 'rain', 'orbit', 'line', 'drop']) {
          let bits = 0;
          kit.forEach((k, i) => {
            if (k === kind) bits |= 1 << i;
          });
          const f = m.f.filter((x) => (x[3]! & bits) !== 0);
          byKind[kind] = bits && f.length ? summarize(f, 0, o.secs) : null;
        }
        // đối chứng trong cùng lượt đo: các khung KHÔNG có VFX chiêu vùng nào (máy đo có tải ngoài thì so hai cột này, không so với lượt khác)
        const idle = m.f.filter((x) => x[3] === 0);
        byKind.none = idle.length ? summarize(idle, 0, o.secs) : null;
        // theo từng ô của bộ chiêu (`#<i>`): tách hai chiêu cùng loại hình (Ngưng Thần Ấn r5 và Cổ Chỉ Trấn Thế r18 đều là `drop`, #C6)
        kit.forEach((k, i) => {
          const f = m.f.filter((x) => (x[3]! & (1 << i)) !== 0);
          byKind[`#${i}`] = k && f.length ? summarize(f, 0, o.secs) : null;
        });
        const all = summarize(m.f, m.raf, o.secs);

        // lượt 2: sáu ảnh cho mỗi chiêu từ lúc mặt nạ của nó vừa bật (báo trước → trúng → tan); thu gọn bảng phòng tập (F3) để thấy sân
        // bảng chỉ tự mở ở màn rộng hơn 700 px (`DvShell.shown`, vỏ `ui/dienvo/shell/Workbench`); màn dọc bấm F3 sẽ MỞ ngăn kéo che sân
        if ((pg.viewportSize()?.width ?? 1280) > 700) await pg.keyboard.press('F3');
        await wait(300);
        const files: string[] = [];
        const black: string[] = [];
        const seen = new Set<number>();
        const acts: Record<string, string[]> = {};
        const want = kit
          .map((k, i) => (k && (!o.kinds?.length || o.kinds.includes(k) || o.kinds.includes(String(i))) ? i : -1))
          .filter((i) => i >= 0);
        const shotAt = o.at?.length ? o.at : SHOT_AT;
        const t1 = Date.now();
        const my: { img: Buffer; caption: string }[] = [];
        // bộ canh trong trang: VFX của một chiêu CHƯA chụp vừa bật thì dừng thời gian hiển thị ngay khung đó (`Game.timeScale`, như nút dừng của phòng tập)
        await pg.evaluate(`(() => {
          const W = { want: 0, hit: -1 };
          window.__hsk = W;
          const t = () => {
            // chỉ bắt chiêu đang ở pha báo trước: chiêu ra từ trước (đang trúng / đang tan) không tính, chờ lần ra chiêu sau
            const m = window.__action?.stage.horde?.fxMask(true) ?? 0;
            if (W.hit < 0 && (m & W.want) !== 0) {
              for (let i = 0; i < 30; i++) if ((m & W.want & (1 << i)) !== 0) { W.hit = i; break; }
              window.__game.timeScale = 0;
            }
            requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        })()`);
        const setScale = (k: number) => pg.evaluate((x) => void ((window.__game as unknown as { timeScale: number }).timeScale = x), k);
        while (seen.size < want.length && Date.now() - t1 < SHOT_LIMIT_MS) {
          const bits = want.filter((k) => !seen.has(k)).reduce((m, k) => m | (1 << k), 0);
          const i = await pg.evaluate(
            ([slot, w]) => {
              const W = (window as unknown as { __hsk: { want: number; hit: number } }).__hsk;
              W.want = w!;
              if (W.hit < 0) window.__action!.cast(slot!);
              return W.hit;
            },
            [press++ % 5, bits],
          );
          if (i < 0) {
            await wait(40);
            continue;
          }
          seen.add(i);
          // chạy chậm ×0,2 giữa các ảnh, dừng hẳn lúc chụp: mốc ảnh tính bằng giây TRẬN kể từ lúc ra chiêu
          let at = 0;
          for (const [n, sec] of shotAt.entries()) {
            await setScale(SLOW);
            await wait(((sec - at) * 1000) / SLOW);
            await setScale(0);
            at = sec;
            await wait(60);
            const file = `skill-${renderer}-${v.name}-${p}-${i}-${kit[i]}-${n + 1}.png`;
            const png = await pg.screenshot({ path: path.join(r.out, file) });
            files.push(file);
            acts[file] = await pg.evaluate(() => window.__action!.horde()?.fx.list ?? []);
            const bv = blackVerdict(await frameStats(png));
            if (bv) black.push(`${file}: ${bv}`);
            if (n === SHEET_SHOT) my.push({ img: png, caption: `${renderer} · ${p} · ${kit[i]} · +${sec} s` });
          }
          await pg.evaluate(() => {
            (window as unknown as { __hsk: { hit: number } }).__hsk.hit = -1;
            (window.__game as unknown as { timeScale: number }).timeScale = 1;
          });
        }
        await setScale(1);
        if (seen.size < want.length)
          bad.push(`${tag}: chỉ gặp ${seen.size}/${want.length} chiêu của bộ chiêu trong ${SHOT_LIMIT_MS / 1000} s`);
        if (black.length) bad.push(...black.map((b) => `${tag}: ${b}`));
        cells.set(`${v.name}`, [...(cells.get(v.name) ?? []), ...my]);
        const row: SkillsRow = {
          renderer,
          backend,
          view: v.name,
          viewport: `${v.width}x${v.height}`,
          path: p,
          crowd: n,
          aliveAvg: Math.round(alive.reduce((a, b) => a + b, 0) / Math.max(1, alive.length)),
          kit,
          all,
          byKind,
          decalsMax,
          bladesMax,
          hordeDrawsMax,
          tickMs: hv ? +hv.tickMs.toFixed(3) : 0,
          dropped: hv?.dropped ?? 0,
          shots: files,
          acts,
          black,
          errors: [...errs],
        };
        rows.push(row);
        const lim = v.touch ? G1.phone.cpuMs : G1.desktop.cpuMs;
        // khoảng nhỏ (vài chục khung) thì p95 chỉ là một hai khung lẻ: chỉ xét loại hình có từ 60 khung
        const worst = Math.max(all.cpuP95Ms, ...Object.values(byKind).map((s) => (s && s.frames >= 60 ? s.cpuP95Ms : 0)));
        if (worst >= lim) bad.push(`${tag}: CPU p95 ${worst} ms (ngưỡng ${lim})`);
        if (!v.touch && all.drawMax >= G1.desktop.draw) bad.push(`${tag}: draw ${all.drawMax} (ngưỡng ${G1.desktop.draw})`);
        // xác đang tan cộng dồn với bầy được bơm đầy: chặn ngân sách tam giác (desktop 2 triệu, preset thấp 0,5 triệu)
        const triLim = v.touch ? 500_000 : 2_000_000;
        if (all.trisMax >= triLim) bad.push(`${tag}: ${all.trisMax} tam giác (ngưỡng ${triLim})`);
        const kd = (k: string) => (byKind[k] ? `${byKind[k]!.cpuAvgMs}/${byKind[k]!.cpuP95Ms} (${byKind[k]!.frames} khung)` : 'không gặp');
        console.log(
          `  ${renderer.padEnd(6)} ${v.name.padEnd(7)} ${p.padEnd(10)} ${n} lính (tb ${row.aliveAvg})  draw ${all.drawMax}  cpu ${all.cpuAvgMs}/${all.cpuP95Ms} ms  drop ${kd('drop')}  rain ${kd('rain')}  vết ${decalsMax} kiếm ${bladesMax}  ô ${kit.map((_, i) => `#${i} ${kd(`#${i}`)}`).join(', ')}  ảnh ${files.length}  lỗi ${errs.length}`,
        );
        await pg.close();
      }
      await ctx.close();
    }
  }
  // tờ ảnh: ảnh "trúng" của từng chiêu theo khung nhìn
  const sheetRows: SheetRow[] = [];
  for (const v of o.views) {
    const c = cells.get(v.name) ?? [];
    for (let i = 0; i < c.length; i += 5) sheetRows.push({ label: `${v.name} ${v.width}×${v.height}`, cells: c.slice(i, i + 5) });
    if (c.length) {
      const ctx = await r.browser.newContext();
      await sheet(ctx, path.join(r.out, `sheet-skills-${v.name}.jpg`), sheetRows.splice(0), {
        cell: v.touch ? 260 : 440,
        ratio: v.height / v.width,
        title: `Biển Quái H4: bộ chiêu vùng (style ${o.style})`,
      });
      await ctx.close();
    }
  }
  const errors = [...new Set(r.errors)];
  writeJson(r.out, 'report-skills.json', {
    mode: 'skills',
    ...o,
    views: o.views.map((v) => v.name),
    gpu,
    cores: os.cpus().length,
    cpu: os.cpus()[0]?.model ?? '',
    rows,
    errors,
    bad,
  });
  const cell = (s: HordeSummary | null) => (s ? `${s.cpuAvgMs} / ${s.cpuP95Ms} (${s.frames})` : '');
  const md = [
    `# Biển Quái H4: pnpm shots horde --mode skills (trận thật ?play=horde, style ${o.style}, camera ×${o.zoom}, cấp ${o.level}, ${o.secs} s mỗi dòng)`,
    '',
    `Máy đo: ${os.cpus()[0]?.model ?? '?'} (${os.cpus().length} luồng), GPU ${gpu || '?'}. CPU = thời gian \`Game.frame()\` trung bình / p95 ms (số khung).`,
    '',
    '| Renderer | Khung | Hướng tu | Lính (tb) | Draw (max) | Tam giác (max) | CPU mọi khung | khung không có chiêu | lúc cự kiếm (drop) | lúc mưa kiếm (rain) | lúc kiếm xoay (orbit) | lúc lưỡi trăng (line) | lúc quạt (fan) | Vết / kiếm (max) | Lớp vẽ bầy (ms/khung) | fps | theo ô (#i: tb / p95 (khung)) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(
      (x) =>
        `| ${x.backend} | ${x.view} ${x.viewport} | ${x.path} | ${x.crowd} (${x.aliveAvg}) | ${x.all.drawMax} | ${x.all.trisMax} | ${cell(x.all)} | ${cell(x.byKind.none ?? null)} | ${cell(x.byKind.drop ?? null)} | ${cell(x.byKind.rain ?? null)} | ${cell(x.byKind.orbit ?? null)} | ${cell(x.byKind.line ?? null)} | ${cell(x.byKind.fan ?? null)} | ${x.decalsMax} / ${x.bladesMax} | ${x.tickMs} | ${x.all.fps} | ${x.kit.map((_, i) => `#${i} ${cell(x.byKind[`#${i}`] ?? null)}`).join('; ')} |`,
    ),
    '',
    bad.length
      ? `## Trượt (${bad.length})\n\n` + bad.map((b) => `- ${b}`).join('\n')
      : 'Ngưỡng G1: ĐẠT ở mọi dòng (kể cả các khung có chiêu).',
    '',
    errors.length ? `## Lỗi console (${errors.length})\n\n` + errors.map((e) => `- ${e}`).join('\n') : 'Lỗi console: 0.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(r.out, 'report-skills.md'), md);
  console.log(md);
  if (errors.length) bad.push(`${errors.length} lỗi console`);
  return bad;
}
