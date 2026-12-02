// pnpm compat: kiểm tương thích trình duyệt cho game idle (M6-4, viết lại cho idle 02/12) bằng Playwright.
//
// Tự chạy `pnpm dev` ở cặp cổng riêng (PORT/CLIENT_PORT, mặc định 2645/5145), rồi với mỗi trình duyệt:
//   1. Dò tính năng ở một trang cùng origin: WebGPU (adapter, feature nén texture), WebGL2 (renderer,
//      extension nén), canPlayType Opus/WebM và AAC/M4A, giải mã từng file âm thanh trong
//      `audio/manifest.json` bằng OfflineAudioContext (không ra loa) theo đúng thứ tự chọn của audio.ts,
//      và nạp metadata của âm môi trường/nhạc bằng HTMLAudioElement (muted, volume 0, không play).
//   2. Mở sân khấu idle thật `?mute=1&debug=1&cine=0&auto=<tên>&style=thuymac&<cảnh>` ở mỗi preset (Thấp/Vừa/Cao; Chromium thêm một lượt ép
//      `renderer=webgl2`), chờ trận chạy: backend thật, thời gian vào game, ảnh chụp, KIỂM KHUNG ĐEN (lib/blackcheck.ts),
//      FPS và CPU `frame()` p50/p95 trong vài giây, draw call/tam giác, lỗi/cảnh báo console.
//      Cảnh đầu của `--scenes` chạy đủ preset; các cảnh sau chỉ ở preset Vừa (+ lượt ép WebGL2 của Chromium).
//   3. Ở preset Vừa của cảnh đầu: nạp mọi asset trong manifest qua `AssetCache` (GLB meshopt + texture), parse hai
//      texture KTX2 Basis mẫu (fixtures/) qua transcoder.
// Luôn tắt tiếng: URL có `?mute=1` (game không nạp file âm thanh), Chromium chạy `--mute-audio`, Firefox
// đặt `media.volume_scale = 0`; phần kiểm giải mã không phát gì ra loa. WebKit của Playwright chỉ gần
// đúng Safari (cùng engine, khác nền tảng: trên Windows không có codec hệ thống như macOS).
//
// Kết quả: bảng ra stdout, JSON + ảnh ở bench/results/compat-<ngày>/ (gitignore). Mã thoát 1 nếu có lượt hỏng (khung đen, lỗi console, backend lùi im lặng).
// Cờ: --browsers chrome,msedge,firefox,webkit (thêm chromium = Chromium của Playwright)
//     --presets low,medium,high   --scenes thiluyen[,hanhdao,aichu,thap,pvp|all]   --seconds 4 (đo FPS mỗi lượt)   --size 1280x720   --headed
//     --no-webgl2 (bỏ lượt ép WebGL2 trên Chromium)
//     --no-audio-live (bỏ lượt âm thanh thật: game không ?mute=1 nhưng âm lượng 0 + tắt tiếng mức trình duyệt)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, firefox, webkit, type Browser, type BrowserType, type Page } from 'playwright';
import { createDevServer, ROOT, sleep } from './lib/devserver';
import { args, opt, ports } from './lib/env';
import { CHROME_ARGS } from './lib/browser';
import { blackVerdict, frameStats } from './lib/blackcheck';
import { pickScenes, waitIdleStage, type IdleScene } from './lib/idleScenes';

const BROWSERS = opt('--browsers', 'chrome,msedge,firefox,webkit').split(',').filter(Boolean);
const PRESETS = opt('--presets', 'low,medium,high').split(',').filter(Boolean);
const SCENES = pickScenes(opt('--scenes', 'thiluyen'));
const SECONDS = Number(opt('--seconds', '4'));
const SIZE = opt('--size', '1280x720').split('x').map(Number);
const VW = SIZE[0] ?? 1280;
const VH = SIZE[1] ?? 720;
const HEADED = args.includes('--headed');
const WEBGL2_PASS = !args.includes('--no-webgl2');
const AUDIO_LIVE = !args.includes('--no-audio-live');
const { port: PORT, clientPort: CLIENT_PORT } = ports(2645, 5145);
const ORIGIN = `http://localhost:${CLIENT_PORT}`;
const FIXTURES = path.join(ROOT, 'tools/perf/fixtures');
const KTX2_SAMPLES = ['2d_etc1s.ktx2', '2d_uastc.ktx2'];
const dev = createDevServer({ port: PORT, clientPort: CLIENT_PORT, tag: 'compat', command: 'pnpm compat' });

declare global {
  interface Window {
    __compat: { rec: boolean; cpu: number[]; t0: number };
    __audioLive: { ok: number; fail: number; playing: string[] };
  }
}

/** Chạy trước script của game: đặt preset/chế độ điều khiển, bọc `__game.frame` để đo CPU khung. */
function initScript(o: { preset: string }): void {
  localStorage.setItem('dtl.quality', o.preset);
  const w = window;
  w.__compat = { rec: false, cpu: [], t0: 0 };
  let game: Record<string, any> | undefined;
  Object.defineProperty(window, '__game', {
    configurable: true,
    get: () => game,
    set: (g) => {
      game = g;
      queueMicrotask(() => {
        const frame = g.frame;
        g.frame = function compatFrame(this: unknown) {
          const t0 = performance.now();
          frame.call(g);
          if (w.__compat.rec) w.__compat.cpu.push(performance.now() - t0);
        };
      });
    },
  });
}

// ---------- dò tính năng ----------
type AudioCheck = {
  file: string;
  kind: string;
  canPlay: string;
  decoded: boolean;
  seconds: number | null;
  error?: string;
  chosen: boolean;
};
type Probe = {
  userAgent: string;
  webgpu: { api: boolean; adapter: string; features: string[]; error?: string };
  webgl2: { ok: boolean; renderer: string; compressed: string[] };
  canPlay: Record<string, string>;
  audio: AudioCheck[];
  streams: { file: string; ok: boolean; error?: string; seconds: number | null }[];
};

async function probe(page: Page): Promise<Probe> {
  await page.goto(`${ORIGIN}/audio/manifest.json`, { waitUntil: 'load' });
  return page.evaluate(async () => {
    const out: Probe = {
      userAgent: navigator.userAgent,
      webgpu: { api: 'gpu' in navigator, adapter: '', features: [] },
      webgl2: { ok: false, renderer: '', compressed: [] },
      canPlay: {},
      audio: [],
      streams: [],
    };
    try {
      const a = await (navigator as any).gpu?.requestAdapter();
      if (a) {
        const i = a.info ?? {};
        out.webgpu.adapter = [i.vendor, i.architecture, i.description].filter(Boolean).join(' / ') || '(có adapter)';
        out.webgpu.features = [...a.features].filter((f: string) => f.startsWith('texture-compression')).sort();
      } else if (out.webgpu.api) out.webgpu.error = 'requestAdapter() trả null';
    } catch (e) {
      out.webgpu.error = String(e);
    }
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      out.webgl2.ok = true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      out.webgl2.renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      out.webgl2.compressed = (gl.getSupportedExtensions() ?? []).filter((e) => /compressed|compression/.test(e)).sort();
    }
    // Cùng bảng MIME và thứ tự chọn với apps/client/src/game/audio/audio.ts.
    const MIME: Record<string, string[]> = {
      webm: ['audio/webm; codecs="opus"'],
      ogg: ['audio/ogg; codecs="opus"', 'audio/ogg; codecs="vorbis"'],
      m4a: ['audio/mp4; codecs="mp4a.40.2"'],
      mp3: ['audio/mpeg'],
    };
    const el = document.createElement('audio');
    for (const [ext, types] of Object.entries(MIME)) out.canPlay[ext] = types.map((t) => el.canPlayType(t) || '""').join(' | ');
    const typesOf = (f: string) => MIME[f.split('.').pop()!.toLowerCase()] ?? [];
    const playable = (f: string) => typesOf(f).some((t) => el.canPlayType(t) !== '');
    const m = await (await fetch('/audio/manifest.json')).json();
    const list = (s: any): string[] => (Array.isArray(s) ? s : typeof s === 'string' ? [s] : list(s?.src));
    const decodeAll = async (kind: string, srcs: string[]) => {
      const chosen = srcs.find(playable);
      for (const f of srcs) {
        const row: AudioCheck = {
          file: f,
          kind,
          canPlay: typesOf(f)
            .map((t) => el.canPlayType(t))
            .join('|'),
          decoded: false,
          seconds: null,
          chosen: f === chosen,
        };
        try {
          const buf = await (await fetch('/audio/' + f)).arrayBuffer();
          const ctx = new OfflineAudioContext(2, 44100, 44100);
          const ab = await ctx.decodeAudioData(buf);
          row.decoded = true;
          row.seconds = Math.round(ab.duration * 100) / 100;
        } catch (e) {
          row.error = String((e as Error)?.message ?? e).slice(0, 120);
        }
        out.audio.push(row);
      }
    };
    for (const [, s] of Object.entries(m.sprites ?? {})) await decodeAll('sprite', list(s));
    for (const [, s] of Object.entries(m.ambient ?? {})) await decodeAll('ambient', list((s as any).src));
    for (const [, s] of Object.entries(m.music ?? {})) await decodeAll('music', list((s as any).src));
    // Nhạc/âm môi trường phát dạng stream qua <audio>: chỉ nạp metadata của file được chọn, không play.
    const streams = [...Object.values(m.ambient ?? {}), ...Object.values(m.music ?? {})]
      .map((s: any) => list(s.src).find(playable))
      .filter(Boolean) as string[];
    for (const f of streams) {
      const a = new Audio();
      a.muted = true;
      a.volume = 0;
      a.preload = 'metadata';
      const r = await new Promise<{ ok: boolean; error?: string }>((res) => {
        const t = setTimeout(() => res({ ok: false, error: 'hết giờ' }), 8000);
        a.onloadedmetadata = () => (clearTimeout(t), res({ ok: true }));
        a.onerror = () => (clearTimeout(t), res({ ok: false, error: `MediaError ${a.error?.code}` }));
        a.src = '/audio/' + f;
      });
      out.streams.push({ file: f, ...r, seconds: Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null });
      a.removeAttribute('src');
      a.load();
    }
    return out;
  });
}

// ---------- chạy game ----------
type Assets = {
  glb: { id: string; ok: boolean; ms: number; meshes?: number; error?: string }[];
  ktx2: { file: string; ok: boolean; format?: string; error?: string }[];
  ktx2Config?: Record<string, boolean>;
};
type GameRun = {
  scene: string;
  preset: string;
  forced: string;
  ok: boolean;
  backend: string;
  adapter: string;
  pixelRatio: number;
  loadMs: number;
  fps: number;
  cpuP50: number;
  cpuP95: number;
  drawCalls: number;
  triangles: number;
  shot: string;
  /** Kiểm khung đen: độ sáng / độ lệch chuẩn vùng giữa; `black` là lý do nếu khung đen/phẳng. */
  frame?: { lum: number; std: number };
  black?: string;
  assets?: Assets;
  errors: string[];
  warnings: string[];
  fail?: string;
};

/** Bơm đủ khung để cảnh vẽ lại khi trình duyệt headless bóp requestAnimationFrame. */
async function waitFrames(page: Page, n: number, ms: number): Promise<void> {
  const f0 = await page.evaluate(() => window.__game!.frames as number);
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const f = await page.evaluate(() => window.__game!.frames as number);
    if (f - f0 >= n) return;
    await sleep(100);
  }
}

async function runGame(
  browser: Browser,
  label: string,
  outDir: string,
  scene: IdleScene,
  preset: string,
  forced: '' | 'webgl2',
  full: boolean,
): Promise<GameRun> {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  const warnings: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300));
    else if (m.type() === 'warning') warnings.push(m.text().slice(0, 300));
  });
  await ctx.addInitScript({ content: `globalThis.__name ??= (f) => f; (${initScript.toString()})(${JSON.stringify({ preset })});` });
  // đạo hiệu thử tối đa 14 ký tự (dài hơn bị từ chối đăng nhập, trang đứng ở màn đăng nhập mà không báo lỗi)
  const name = `C_${label.slice(0, 3)}${scene.id.slice(0, 2)}${preset.slice(0, 1)}${forced ? 'g' : ''}`;
  const run: GameRun = {
    scene: scene.id,
    preset,
    forced,
    ok: false,
    backend: '',
    adapter: '',
    pixelRatio: 0,
    loadMs: 0,
    fps: 0,
    cpuP50: 0,
    cpuP95: 0,
    drawCalls: 0,
    triangles: 0,
    shot: '',
    errors,
    warnings,
  };
  const t0 = Date.now();
  try {
    await page.goto(`${ORIGIN}/?mute=1&debug=1&cine=0&auto=${name}&style=thuymac${scene.query ? '&' + scene.query : ''}${forced ? '&renderer=webgl2' : ''}`, {
      waitUntil: 'load',
      timeout: 120_000,
    });
    await page.waitForFunction(
      () => {
        const g = window.__game;
        return !!g && g.frames > 30 && !!g.me?.();
      },
      undefined,
      { timeout: 150_000, polling: 250 },
    );
    run.loadMs = Date.now() - t0;
    Object.assign(
      run,
      await page.evaluate(async () => {
        const g = window.__game!;
        const be = g.renderer.backend;
        let adapter = '';
        if (be.isWebGPUBackend) {
          const i = be.adapter?.info ?? (await (navigator as any).gpu?.requestAdapter())?.info ?? {};
          adapter = [i.vendor, i.architecture, i.description].filter(Boolean).join(' / ');
        } else {
          const gl = be.gl as WebGL2RenderingContext | undefined;
          const ext = gl?.getExtension('WEBGL_debug_renderer_info');
          adapter = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
        }
        return { backend: be.isWebGPUBackend ? 'WebGPU' : 'WebGL2', adapter, pixelRatio: g.renderer.getPixelRatio() as number };
      }),
    );
    // Chờ sân khấu idle dựng xong và trận chạy, rồi thêm vài giây cho cảnh/asset ổn định.
    await waitIdleStage(page);
    await sleep(2500);
    await waitFrames(page, 20, 8000);
    // FPS + CPU khung.
    await page.evaluate(() => {
      const c = window.__compat;
      c.cpu = [];
      c.t0 = performance.now();
      c.rec = true;
    });
    await sleep(SECONDS * 1000);
    const perf = await page.evaluate(() => {
      const w = window;
      w.__compat.rec = false;
      const secs = (performance.now() - w.__compat.t0) / 1000;
      const cpu = [...w.__compat.cpu].sort((a, b) => a - b);
      const q = (k: number) => cpu[Math.min(cpu.length - 1, Math.floor(k * cpu.length))] ?? 0;
      const info = w.__game!.renderer.info.render;
      return { fps: cpu.length / secs, p50: q(0.5), p95: q(0.95), dc: info.drawCalls ?? info.calls, tri: info.triangles };
    });
    run.fps = Math.round(perf.fps * 10) / 10;
    run.cpuP50 = Math.round(perf.p50 * 100) / 100;
    run.cpuP95 = Math.round(perf.p95 * 100) / 100;
    run.drawCalls = perf.dc;
    run.triangles = perf.tri;
    run.shot = `${label}_${scene.id}_${preset}${forced ? '_webgl2' : ''}.png`;
    const buf = await page.screenshot({ path: path.join(outDir, run.shot) });
    run.frame = await frameStats(buf);
    run.black = blackVerdict(run.frame) ?? undefined;
    if (full) run.assets = await checkAssets(page);
    run.ok = !run.black && !run.errors.length && (forced ? /webgl/i.test(run.backend) : true);
    if (run.black) run.fail = run.black;
    else if (run.errors.length) run.fail = `${run.errors.length} lỗi console: ${run.errors[0]}`;
    else if (!run.ok) run.fail = `ép WebGL2 nhưng trang dùng ${run.backend}`;
  } catch (e) {
    run.fail = (e as Error).message.split('\n')[0];
    const st = await page.evaluate(() => ({ frames: window.__game?.frames, me: !!window.__game?.me?.(), idle: !!(window as unknown as { __idle?: unknown }).__idle })).catch(() => 'trang đã đóng');
    run.fail += ` | ${JSON.stringify(st)} | cảnh báo: ${warnings.slice(0, 3).join(' ; ').slice(0, 400)}`;
    try {
      run.shot = `${label}_${scene.id}_${preset}${forced ? '_webgl2' : ''}_FAIL.png`;
      await page.screenshot({ path: path.join(outDir, run.shot) });
    } catch {
      run.shot = '';
    }
  } finally {
    await ctx.close().catch(() => undefined);
  }
  return run;
}

/** Nạp mọi GLB trong manifest bằng AssetCache riêng (module của chính game qua Vite dev) + parse KTX2 mẫu. */
async function checkAssets(page: Page): Promise<Assets> {
  const samples = KTX2_SAMPLES.map((f) => ({ file: f, b64: fs.readFileSync(path.join(FIXTURES, f)).toString('base64') }));
  return page.evaluate(async (samples) => {
    const A = await import(/* @vite-ignore */ '/src/game/core/assets.ts' as string);
    const g = window.__game!;
    const out: Assets = { glb: [], ktx2: [] };
    const cache = new A.AssetCache();
    await cache.attach(g.renderer);
    const manifest = await cache.getManifest();
    for (const id of Object.keys(manifest.assets)) {
      const t0 = performance.now();
      try {
        const h = await cache.acquire(id);
        let meshes = 0;
        h.scene.traverse((o: any) => o.isMesh && meshes++);
        out.glb.push({ id, ok: true, ms: Math.round(performance.now() - t0), meshes });
        h.release();
      } catch (e) {
        out.glb.push({ id, ok: false, ms: Math.round(performance.now() - t0), error: String((e as Error)?.message ?? e).slice(0, 160) });
      }
    }
    const ktx2 = A.createKtx2Loader();
    try {
      await A.detectKtx2Support(ktx2, g.renderer);
      out.ktx2Config = { ...ktx2.workerConfig };
      for (const s of samples) {
        const bin = Uint8Array.from(atob(s.b64), (c) => c.charCodeAt(0));
        try {
          const tex: any = await new Promise((res, rej) => ktx2.parse(bin.buffer, res, rej));
          out.ktx2.push({
            file: s.file,
            ok: true,
            format: `${tex.format} ${tex.image?.width ?? tex.mipmaps?.[0]?.width}px ${tex.mipmaps?.length ?? 0} mip`,
          });
          tex.dispose();
        } catch (e) {
          out.ktx2.push({ file: s.file, ok: false, error: String((e as Error)?.message ?? e).slice(0, 160) });
        }
      }
    } finally {
      ktx2.dispose();
    }
    return out;
  }, samples);
}

// ---------- trình duyệt ----------
// ---------- âm thanh thật, không ra tiếng ----------
type AudioLive = {
  blockWebm: boolean;
  ok: boolean;
  fetched: { file: string; status: number }[];
  decodeOk: number;
  decodeFail: number;
  playing: string[];
  audioWarnings: string[];
  fail?: string;
};

/**
 * Chạy đường âm thanh của game như người chơi thật nhưng KHÔNG ra loa: URL không có `?mute=1` (để game
 * nạp và giải mã file), âm lượng master của game = 0 (localStorage `dtl.vol`), cộng tắt tiếng ở mức trình
 * duyệt (Chromium `--mute-audio`, Firefox `media.volume_scale = 0`). Chỉ gọi cho trình duyệt có hai lớp
 * tắt tiếng đó. `blockWebm`: trả 404 cho mọi .webm để thử đường lùi sang .m4a (giống Safari không có Opus).
 */
async function runAudioLive(browser: Browser, label: string, blockWebm: boolean): Promise<AudioLive> {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH } });
  const page = await ctx.newPage();
  const out: AudioLive = { blockWebm, ok: false, fetched: [], decodeOk: 0, decodeFail: 0, playing: [], audioWarnings: [] };
  page.on('console', (m) => {
    if (m.text().includes('[audio]') && m.type() !== 'info') out.audioWarnings.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => out.audioWarnings.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('response', (r) => {
    const u = new URL(r.url());
    if (/^\/audio\/(sfx|amb|music)\//.test(u.pathname)) out.fetched.push({ file: u.pathname.slice(7), status: r.status() });
  });
  if (blockWebm) await page.route('**/audio/**/*.webm', (r) => r.fulfill({ status: 404, body: '' }));
  await ctx.addInitScript({
    content: `globalThis.__name ??= (f) => f;
      localStorage.setItem('dtl.vol', JSON.stringify({ master: 0, music: 0, ambient: 0, sfx: 0, ui: 0 }));
      localStorage.setItem('dtl.mute', '0');
      localStorage.setItem('dtl.quality', 'low');
      window.__audioLive = { ok: 0, fail: 0, playing: [] };
      const BAC = window.BaseAudioContext || window.AudioContext;
      if (BAC) {
        const dec = BAC.prototype.decodeAudioData;
        BAC.prototype.decodeAudioData = function (buf, ...rest) {
          return dec.call(this, buf, ...rest).then((b) => (window.__audioLive.ok++, b), (e) => { window.__audioLive.fail++; throw e; });
        };
      }
      // <audio> của game không gắn vào DOM nên không bắt sự kiện ở document được: bọc play() để nghe từng phần tử.
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...rest) {
        if (!this.__live) {
          this.__live = true;
          this.addEventListener('playing', () => {
            if (this.currentSrc) window.__audioLive.playing.push(new URL(this.currentSrc).pathname.slice(7));
          });
        }
        return play.apply(this, rest);
      };`,
  });
  try {
    await page.goto(`${ORIGIN}/?game=sandbox&auto=A_${label.slice(0, 4)}${blockWebm ? '_m4a' : ''}`, { waitUntil: 'load', timeout: 120_000 });
    await page.waitForFunction(
      () => {
        const g = window.__game;
        return !!g && g.frames > 30 && !!g.me?.();
      },
      undefined,
      { timeout: 150_000, polling: 250 },
    );
    // Thao tác đầu tiên mở khóa AudioContext (unlockAudio trong keydown).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
    await page.keyboard.press('KeyW');
    await sleep(6000);
    const r = await page.evaluate(() => window.__audioLive);
    out.decodeOk = r.ok;
    out.decodeFail = r.fail;
    out.playing = [...new Set(r.playing)];
    out.ok = true;
  } catch (e) {
    out.fail = (e as Error).message.split('\n')[0];
  } finally {
    await ctx.close().catch(() => undefined);
  }
  return out;
}

async function launch(id: string): Promise<{ browser: Browser; type: BrowserType; name: string }> {
  if (id === 'chrome' || id === 'msedge')
    return {
      browser: await chromium.launch({ channel: id, headless: !HEADED, args: CHROME_ARGS }),
      type: chromium,
      name: id === 'chrome' ? 'Chrome' : 'Edge',
    };
  if (id === 'chromium')
    return { browser: await chromium.launch({ headless: !HEADED, args: CHROME_ARGS }), type: chromium, name: 'Chromium (Playwright)' };
  if (id === 'firefox')
    return {
      browser: await firefox.launch({ headless: !HEADED, firefoxUserPrefs: { 'media.volume_scale': '0.0' } }),
      type: firefox,
      name: 'Firefox (Playwright)',
    };
  if (id === 'webkit')
    return { browser: await webkit.launch({ headless: !HEADED }), type: webkit, name: 'WebKit (Playwright, gần đúng Safari)' };
  throw new Error('trình duyệt không hỗ trợ: ' + id);
}

type BrowserResult = { id: string; name: string; version: string; probe?: Probe; games: GameRun[]; audioLive: AudioLive[]; fail?: string };

async function main(): Promise<void> {
  const started = new Date();
  const outDir = path.join(ROOT, 'bench/results', `compat-${started.toLocaleDateString('sv-SE')}`);
  fs.mkdirSync(outDir, { recursive: true });
  await dev.start();
  const results: BrowserResult[] = [];
  try {
    for (const id of BROWSERS) {
      const res: BrowserResult = { id, name: id, version: '', games: [], audioLive: [] };
      results.push(res);
      let browser: Browser | null = null;
      try {
        const l = await launch(id);
        browser = l.browser;
        res.name = l.name;
        res.version = browser.version();
        console.log(`\n[compat] ${res.name} ${res.version}`);
        const ctx = await browser.newContext();
        await ctx.addInitScript({ content: 'globalThis.__name ??= (f) => f;' });
        const page = await ctx.newPage();
        res.probe = await probe(page);
        await ctx.close();
        const p = res.probe;
        console.log(
          `  WebGPU: ${p.webgpu.adapter || p.webgpu.error || (p.webgpu.api ? '?' : 'không có navigator.gpu')}; WebGL2: ${p.webgl2.ok ? p.webgl2.renderer : 'không'}`,
        );
        console.log(
          `  âm thanh: ${p.audio.filter((a) => a.chosen && a.decoded).length}/${p.audio.filter((a) => a.chosen).length} file được chọn giải mã được; stream ${p.streams.filter((s) => s.ok).length}/${p.streams.length}`,
        );
        const passes: { scene: IdleScene; preset: string; forced: '' | 'webgl2'; full: boolean }[] = [];
        SCENES.forEach((scene, si) => {
          for (const preset of si === 0 ? PRESETS : ['medium']) passes.push({ scene, preset, forced: '', full: si === 0 && preset === 'medium' });
          if (WEBGL2_PASS && l.type === chromium) passes.push({ scene, preset: 'medium', forced: 'webgl2', full: false });
        });
        for (const ps of passes) {
          process.stdout.write(`  ${ps.scene.id} ${ps.preset}${ps.forced ? ' (ép WebGL2)' : ''} … `);
          const g = await runGame(browser, id, outDir, ps.scene, ps.preset, ps.forced, ps.full);
          res.games.push(g);
          console.log(
            g.ok
              ? `${g.backend}, vào game ${(g.loadMs / 1000).toFixed(1)} s, ${g.fps} fps, CPU p95 ${g.cpuP95} ms, ${g.drawCalls} draw, ${g.triangles} tam giác, sáng ${g.frame?.lum}, ${g.errors.length} lỗi/${g.warnings.length} cảnh báo`
              : `LỖI: ${g.fail}${g.errors.slice(0, 3).map((e) => '\n      ' + e).join('')}`,
          );
          if (g.assets)
            console.log(
              `    asset: GLB ${g.assets.glb.filter((a) => a.ok).length}/${g.assets.glb.length}, KTX2 ${g.assets.ktx2.filter((a) => a.ok).length}/${g.assets.ktx2.length}`,
            );
        }
        // Âm thanh thật chỉ ở trình duyệt có tắt tiếng mức trình duyệt (WebKit của Playwright không có cờ đó).
        if (AUDIO_LIVE && (l.type === chromium || l.type === firefox)) {
          for (const blockWebm of [false, true]) {
            const a = await runAudioLive(browser, id, blockWebm);
            res.audioLive.push(a);
            const kinds = (f: string) => f.split('.').pop();
            console.log(
              `  âm thanh thật${blockWebm ? ' (chặn .webm)' : ''}: ${a.ok ? '' : 'LỖI ' + a.fail + '; '}tải ${a.fetched.filter((f) => f.status === 200).length} file (${[...new Set(a.fetched.filter((f) => f.status === 200).map((f) => kinds(f.file)))].join('/')}), ` +
                `giải mã ${a.decodeOk} đạt/${a.decodeFail} lỗi, đang phát: ${a.playing.join(', ') || 'không'}${a.audioWarnings.length ? `, ${a.audioWarnings.length} cảnh báo [audio]` : ''}`,
            );
          }
        }
      } catch (e) {
        res.fail = (e as Error).message.split('\n')[0];
        console.log(`  KHÔNG CHẠY ĐƯỢC: ${res.fail}`);
      } finally {
        await browser?.close().catch(() => undefined);
      }
    }
  } finally {
    dev.stop();
  }
  const out = path.join(outDir, 'compat.json');
  fs.writeFileSync(
    out,
    JSON.stringify(
      {
        kind: 'compat',
        date: started.toISOString(),
        machine: { platform: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0]?.model ?? '' },
        viewport: `${VW}x${VH}`,
        headless: !HEADED,
        scenes: SCENES.map((x) => x.id),
        results,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`\nĐã lưu ${path.relative(ROOT, out).replace(/\\/g, '/')} và ảnh trong cùng thư mục`);
  const failed = results
    .flatMap((r) => r.games.filter((g) => !g.ok).map((g) => `${r.name} ${g.scene} ${g.preset}${g.forced ? ' (WebGL2)' : ''}: ${g.fail}`))
    .concat(results.filter((r) => r.fail).map((r) => `${r.name}: ${r.fail}`));
  if (failed.length) {
    console.log(`\n${failed.length} lượt hỏng:\n  ` + failed.join('\n  '));
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error('[compat] lỗi:', e instanceof Error ? e.message : e);
  dev.stop();
  process.exit(1);
});
