// Điểm vào duy nhất của phòng tập Diễn Võ Trường. Chỉ trang quản trị `/dienvo` (entry dev `src/dienvo/boot.tsx`) gọi, qua móc sân khấu
// `game/engine/stageHooks.ts`; game không import thư mục này, `vite build` không có entry đó nên thư mục này và ui/dienvo không vào bundle
// production. Không ghi gì lên server hay nhân vật thật.
// Hai sân khấu: phát lại (`mountDienVo`, `IdleStage`) và Chơi tay (`mountDienVoAction`, `ActionStage`, Đ3); cùng một vỏ "Xưởng" (DV2-0a, ui/dienvo/shell).
// Chế độ sân (DV2-0c, field.ts): Soi + Phát lại chạy trên `IdleStage` (đổi tại chỗ), Chơi tay + Biển Quái trên `ActionStage`.
import { createRoot, type Root } from 'react-dom/client';
import { createElement } from 'react';
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';
import type { ActionStage } from '../action/actionStage';
import { AnimBench } from './anim';
import { FLAGS } from '../../base/flags';
import { DvCamera, actionCamHost, idleCamHost, type DvCamHost } from './camera';
import { DvHud } from './hud';
import { Scene, needsApplyOnMount, scenarioFromQuery } from './scene';
import { DvShell } from './modules';
import { Transport } from './transport';
import { sampleMeters, type Meters } from './meters';
import { DvAction } from './action';
import { DV_CROWD_MON, DvCrowd } from './crowd';
import { installErrLog, takeErrors } from './errlog';
import { DvFxBench, attachFxChannels } from './fxbench';
import { DvFxMeter, attachMeterProbe } from './fxMeter';
import { DvFxEdit } from './fxEdit';
import { previewSpan } from './fxEditData';
import type { DvLive } from './status';
import { DvFieldCtl, fieldFromQuery, selFromQuery, type DvField } from './field';
import { buildLibrary, findItem, persistSelection, pickItem, type DvLibrary } from './library';
import { dvSelection, type DvKind, type DvSel } from './selection';
import { addDevTick } from './ticks';
import { DvViewer } from './viewer';
import { DvViewOffset } from './viewOffset';
import { Workbench } from '../../ui/dienvo/shell/Workbench';
import { tuneRegistry } from '../../base/tune';
import { dvTune, type DvTune } from './tune';
import { knobHub } from '../../ui/dienvo/inspect/source';
import { get as storeGet, set as storeSet } from '../../ui/store';
import { Probe, attachMeterChannels } from './probe';
import { DvMonHorde, frameCpuMeter } from './monHorde';
import { dvUndo, type UndoStack } from './undo';
import { DvPresets, urlState } from './presets';
import { installLiveHot, liveData, type LiveData } from './liveData';
import { DvLayers } from './layerCtl';
import { DvDebugDraw } from './debugDraw';
import { DvMonApi } from './monApi';
import { DvLoco } from './locomotion';
import { DvSideView, sideRect } from './sideView';
import { DvEventLog, type ActionLogSrc } from './eventLog';
import { DvCamRoom } from './camRoom';
import { DvShot } from './shot';
import { makeDvApi } from './api';
import type { DvApi } from './apiTypes';
import { startCheck } from '../../ui/dienvo/CheckButton';
import { checkSteps } from './check';
import { currentScenarioUrl } from '../../ui/dienvo/inspect/PresetPanel';

export interface DienVoCtx {
  eng: Game;
  /** Sân khấu phát lại (null ở đấu trường Chơi tay). */
  stage: IdleStage | null;
  /** Đấu trường Chơi tay (null ở sân khấu phát lại). */
  act: DvAction | null;
  /** Trạng thái trận đang chạy (thanh trạng thái). */
  live(): DvLive;
  /** Số đo mới nhất (cập nhật mỗi 250 ms). */
  meters(): Meters;
  cam: DvCamera;
  time: Transport;
  scene: Scene;
  anim: AnimBench;
  hud: DvHud;
  /** Vỏ "Xưởng" (DV2-0a): mô-đun, mục mở của Thanh tra, cột hiện, F3. */
  shell: DvShell;
  /** Spike Biển Quái H0: bầy quái giả vẽ bằng VAT (`?crowd=<n>`, núm ở mục Chơi tay). */
  crowd: DvCrowd;
  /** Chế độ sân (DV2-0c): Soi · Phát lại · Chơi tay · Biển Quái. */
  field: DvFieldCtl;
  /** Chế độ Soi (null ở sân khấu Chơi tay/Biển Quái và `/dienvo?gm=1`). */
  viewer: DvViewer | null;
  /** Căn tâm camera vào ô sân (`camera.setViewOffset`). */
  view: DvViewOffset;
  /** Thư viện (DV2-0b): cây đối tượng theo mô-đun, dựng từ dữ liệu thật. */
  lib: DvLibrary;
  /**
   * Chọn một mục như bấm ở Thư viện (cảnh thì áp luôn); false nếu không có mục đó. Cho agent: `__dienvo.select('skill', id, 'kiem_tu')`.
   * Mục không phải cảnh đưa sân sang Soi (DV2-0c; ở Chơi tay/Biển Quái thì tải lại trang vào Soi).
   */
  select(kind: DvKind, id: string, owner?: string): Promise<boolean>;
  /** Đối tượng đang chọn (`dvSelection`, selection.ts). */
  readonly selection: DvSel | null;
  /** Ngăn hoàn tác của mọi lần sửa núm (DV2-1b, undo.ts): Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y. */
  undo: UndoStack;
  /** Bộ đo (DV2-1b, probe.ts): kênh `frame` (ms khung) + `draw`; `run(ms)`, `start()`, `stop()`, `summary()`, `csv()`, `markdown()`. */
  probe: Probe;
  /** Nguồn núm của Thanh tra (DV2-1b, ui/dienvo/inspect/source.ts): `get()`, `use(src|null)` thay tạm, `demo()` nguồn mẫu. */
  knobs: typeof knobHub;
  /** Sổ núm `tunables()` (DV2-1a, base/tune.ts) cho agent: `__dienvo.tune.groups('anim.')`, `.list('anim.footPin')`, `.set('anim.chest', 'aimMax', 12)`, `.dirty()`. */
  tune: DvTune | null;
  /** Bộ chỉnh có tên + khe A/B + xuất (DV2-1c, presets.ts): `save(name)`, `apply(name)`, `capture('A')`, `toggle()`, `compare(probe)`, `patchText()`. */
  presets: DvPresets;
  /** JSON sống (DV2-1c, liveData.ts; `live()` là trạng thái trận): `load(path)`, `edit(path, ptr, v)`, `patches(path)`, `save(path)` (cổng dev `/__dienvo/json`), `revert(path)`. */
  liveJson: LiveData;
  /**
   * Lớp xử lý sau mixer của nhân vật (DV2-2b, layerCtl.ts): `list()` (bật/tắt + trọng số đang áp), `on(id)`/`off(id)`/`allOn()`, `weights(who?)`,
   * `who` ('me' | 'm' | 'f' | 'lt' | null = tự chọn), `snapshot()`.
   */
  layers: DvLayers;
  /** Lớp vẽ kiểm tra (DV2-2b, debugDraw.ts): `set(kind|'all', on)`, `on`, `stats()`, `cost()` (draw call đã trừ khỏi số đo), `clearSteps()`. */
  debugDraw: DvDebugDraw;
  /**
   * Mô-đun Quái (DV2-4a, monApi.ts) cho agent: `pick(id)`, `state()`, `clips()`, `play(clip)`, `seek(t)`, `blend(b)`, `marks()`, `frame(on, cam)`,
   * `measure()`, `sweep({ sample })` (Mở tất cả), `stop()`, `rows`, `summary()`, `markdown()`. Ở Chơi tay/Biển Quái không có Soi: chọn quái tải lại trang.
   */
  mon: DvMonApi;
  /**
   * Bàn thử FX (DV2-3a, fxbench.ts; null ở Chơi tay/Biển Quái và `/dienvo?gm=1`): `play(id)`, `setView(k, v)` (trạng thái xem), `setOpts({count, layout, dist})`,
   * `runAll(lib, {quick})` (Chạy hết), `report`, `lastWarm`. Agent: `__dienvo.fx`. DV2-3c: `measure(id?, {everyMs, thumb})` (một lần phát → mẫu theo thời gian:
   * % luma ≥ 235/≥ 250, pool KF, draw/tam giác, ảnh chói nhất, cờ), `sweep({quick})` (= Chạy hết qua Thư viện, mỗi dòng có cột đo + ảnh), `measureStrike(kind?)`
   * (đòn quái đang soi: vạch báo + vùng thật + đo), `lastMeasure`.
   */
  fx: DvFxBench | null;
  /**
   * Bộ chỉnh sự kiện FX (DV2-3b, fxEdit.ts; null khi không có bàn thử): track = sự kiện thật của timeline đang phát ở Phát FX. Agent: `__dienvo.fxEdit`
   * (`list()`, `select(i)`, `set(i, khóa, giá trị)`, `get(i, khóa)`, `fields(i)`, `eye(i)`, `soloToggle(i)`, `preview(on)`, `save()`, `revert()`).
   */
  fxEdit: DvFxEdit | null;
  /**
   * Phòng di chuyển (DV2-2c, locomotion.ts; null ở Soi/Phát lại): `run(id)`, `runAll()`, `ab(id|'all')`, `markdown()`, `pip(on)`, `sheet(id)` (PNG data URL),
   * `stillCheck()` (soát DV2-2b), `a`/`b` (tóm tắt + kênh mỗi khung). Kịch bản: `LOCO_SCRIPTS`.
   */
  loco: DvLoco | null;
  /** Khung nhỏ nhìn bên hông (DV2-2c, sideView.ts; null ở Soi/Phát lại): `set(on)`, `stats()` (draw call / ms riêng của khung nhỏ). */
  side: DvSideView | null;
  /**
   * Bộ đọc điểm ảnh + pool của phép đo FX (DV2-3c, fxMeter.ts; mọi sân khấu): `read({ scale, region })` (đọc lẻ ở khung kế: % điểm luma ≥ 235/≥ 250),
   * `last`, `path` (sync | bitmap), `readMs`, `region` ('cell' | 'full'). Bàn thử dùng nó cho `fx.measure` / `fx.sweep`; bộ đo thêm kênh `fx.l235`/`fx.l250`
   * (chỉ đọc ở mô-đun Chiêu), `fx.kfBusy`/`fx.kfJobs`/`fx.kfDrop`, `tris`.
   */
  fxMeter: DvFxMeter;
  /**
   * Mặt API agent thống nhất (DV2-6b, api.ts / apiTypes.ts): cùng các nhóm phơi thẳng ở `__dienvo` bên dưới. Nhóm cũ ở trên giữ nguyên (bí danh);
   * bảng lệnh: `__dienvo.help()`.
   */
  api: DvApi;
  readonly version: string;
  help: DvApi['help'];
  /** Chọn đối tượng / chế độ sân / mô-đun. */
  pick: DvApi['pick'];
  /** Sổ núm + bộ chỉnh A/B. */
  knob: DvApi['knob'];
  /** Chạy kịch bản (Phòng di chuyển, Chạy tất cả chiêu/quái, đòn quái, bộ đo, Kiểm toàn bộ). */
  run: DvApi['run'];
  /** Đọc số đo / trạng thái / kết quả gần nhất. */
  read: DvApi['read'];
  /** Chụp ảnh ô sân / canvas / tờ ảnh bên hông (data URL). */
  shot: DvApi['shot'];
  /** Phòng camera (khung camera game trên sân Soi, khung boss, tràn khung). */
  camRoom: DvApi['camRoom'];
  /** Nhật ký sự kiện trận (API). */
  events: DvApi['events'];
  /** Nhật ký sự kiện trận (lớp; Thanh tra mục Nhật ký trận). */
  eventLog: DvEventLog;
}

/** Lựa chọn từ URL (`sel=`, `owner=`) đặt một lần khi gắn bảng (trước lựa chọn đã nhớ của Thư viện). */
function initSelection(): void {
  const s = selFromQuery(location.search);
  if (s) dvSelection.set(s);
}

/** Phần ngữ cảnh do từng loại sân khấu dựng; Thư viện + lựa chọn do khung chung gắn thêm. */
type StageCtx = Omit<
  DienVoCtx,
  | 'lib'
  | 'select'
  | 'selection'
  | 'undo'
  | 'probe'
  | 'knobs'
  | 'tune'
  | 'presets'
  | 'liveJson'
  | 'layers'
  | 'debugDraw'
  | 'mon'
  | 'loco'
  | 'side'
  | 'fxMeter'
  | 'api'
  | 'version'
  | 'help'
  | 'pick'
  | 'knob'
  | 'run'
  | 'read'
  | 'shot'
  | 'camRoom'
  | 'events'
  | 'eventLog'
> & {
  /** Nguồn nhật ký trận của Chơi tay (null ở sân khấu phát lại). */
  actLog: ActionLogSrc | null;
  dispose(): void;
};

/** Bầy quái giả của spike H0: theo `?crowd=` lúc mở (kèm camera xa), không thì chờ núm ở bảng. */
function makeCrowd(eng: Game, target: () => { x: number; z: number }, cam: DvCamHost): DvCrowd {
  const crowd = new DvCrowd(eng, target, cam);
  if (FLAGS.crowd > 0) {
    crowd.setFar(true);
    void crowd.set(FLAGS.crowd, FLAGS.crowdMon ?? DV_CROWD_MON, FLAGS.crowdLod);
  } else crowd.lod = FLAGS.crowdLod;
  return crowd;
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;

/** Khung chung: host DOM, đo fps, vỏ React, `__dienvo`, dọn khi engine đóng. */
function mountPanel(eng: Game, make: (fps: () => number) => StageCtx): void {
  if (host) return;
  // lỗi console/trang cho "Kiểm toàn bộ" (Đ4)
  const dropErrLog = installErrLog();
  host = document.createElement('div');
  host.dataset.testid = 'dienvo-host';
  document.body.appendChild(host);
  root = createRoot(host);
  // fps tự đo bằng rAF (engine chỉ giữ CPU ms)
  let frames = 0;
  let last = performance.now();
  let fps = 0;
  let raf = 0;
  const loop = (now: number): void => {
    frames++;
    if (now - last >= 500) {
      fps = Math.round((frames * 1000) / (now - last));
      frames = 0;
      last = now;
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const ctx = make(() => fps) as StageCtx & DienVoCtx;
  // Thư viện + hợp đồng chọn đối tượng (DV2-0b): nhớ lựa chọn qua lần tải trang, phơi `select`/`selection` cho agent
  const lib = buildLibrary({ gm: FLAGS.dienvoGm });
  const dropSel = persistSelection(lib);
  ctx.lib = lib;
  ctx.select = async (kind, id, owner) => {
    const it = findItem(lib, kind, id, owner);
    if (!it) return false;
    await pickItem(ctx, it);
    return true;
  };
  Object.defineProperty(ctx, 'selection', { get: () => dvSelection.get(), enumerable: true });
  // bầy Biển Quái + G1 của mô-đun Quái (DV2-4b) dựng sau bộ đo (bên dưới); host đọc muộn
  let monHorde: DvMonHorde | null = null;
  ctx.mon = new DvMonApi({
    select: (kind, id) => ctx.select(kind, id),
    viewer: () => ctx.viewer,
    get horde() {
      return monHorde;
    },
  });
  // chọn đối tượng (không phải cảnh) ở Thư viện/palette/`select` → sân sang Soi (DV2-0c). Gắn SAU khi khôi phục lựa chọn đã nhớ:
  // mở URL cũ (Phát lại, Chơi tay) không tự nhảy sang Soi
  const dropFollow = dvSelection.on((s) => {
    if (s && s.kind !== 'scene') ctx.field.set('soi', s);
  });
  // Thanh tra (DV2-1b): hoàn tác, bộ đo (2 kênh mẫu từ số đo của chân), nguồn núm = sổ núm thật (DV2-1a, base/tune.ts)
  ctx.undo = dvUndo;
  // Lớp xử lý + lớp vẽ kiểm tra của mô-đun Nhân vật (DV2-2b); draw call của lớp vẽ không tính vào số đo (chân, bộ đo, Kiểm toàn bộ)
  const layers = new DvLayers(eng, () => ctx.anim.lab, tuneRegistry, dvUndo);
  ctx.layers = layers;
  const dbg = new DvDebugDraw(eng.scene, () => layers.views().map((r) => r.view));
  ctx.debugDraw = dbg;
  let dropDbgTick = (): void => undefined;
  // gắn lại móc khung mỗi lần bật lớp vẽ: chạy SAU các móc đã có (hàng soi clip cập nhật model trước khi vẽ đoạn)
  const dropDbgSub = dbg.onChange(() => {
    dropDbgTick();
    dropDbgTick = addDevTick(eng, () => dbg.tick());
  });
  const gameMeters = ctx.meters;
  ctx.meters = () => {
    const m = gameMeters();
    m.drawCalls = Math.max(0, m.drawCalls - dbg.cost());
    return m;
  };
  const probe = new Probe();
  const dropProbe = attachMeterChannels(probe, () => Math.max(0, eng.lastRender.drawCalls - dbg.cost()));
  // kênh FX (DV2-3a): lưới trong pool, hạt, instance bộ Kiếm tu, lượt phát của bàn thử
  const dropFxProbe = attachFxChannels(probe, eng, ctx.fx);
  // kênh G1 (DV2-4b): ms CPU của `Game.frame()` (bọc như `pnpm shots horde`) + số quái của bầy; nút sinh bầy / đo G1 ở mô-đun Quái
  const cpuMeter = frameCpuMeter(eng);
  // phép đo FX (DV2-3c): đọc điểm ảnh ngay sau khi cảnh chính vẽ, TRƯỚC khung nhỏ bên hông (khung nhỏ vẽ đè một góc canvas)
  const fxMeter = new DvFxMeter({
    canvas: eng.renderer.domElement,
    cell: () => (ctx.shell.shown ? (ctx.view.el?.getBoundingClientRect() ?? null) : null),
    draws: () => Math.max(0, eng.lastRender.drawCalls - dbg.cost()),
    tris: () => eng.lastRender.triangles,
    // giữ mức đồ họa trong lúc đo (chỉ trong bộ nhớ, không ghi localStorage như nút "Giữ mức cố định")
    holdQuality: () => {
      if (storeGet().qualityLock) return () => undefined;
      storeSet({ qualityLock: true });
      return () => storeSet({ qualityLock: false });
    },
  });
  // kênh `cpu` không gồm ms đọc điểm ảnh của phép đo FX (đọc nằm trong `Game.frame()`, chờ GPU vẽ xong khung)
  const dropG1Probe = [probe.channel('cpu', () => Math.max(0, cpuMeter.last() - fxMeter.frameMs), 'ms'), probe.channel('crowd', () => ctx.crowd.n)];
  monHorde = new DvMonHorde({
    crowd: ctx.crowd,
    probe,
    mon: () => ctx.viewer?.monBench?.id ?? null,
    view: () => (window.innerWidth <= 700 ? 'phone' : 'desktop'),
  });
  ctx.probe = probe;
  ctx.knobs = knobHub;
  knobHub.setDefault(tuneRegistry);
  ctx.tune = tuneRegistry ? dvTune(tuneRegistry) : null;
  // Bộ chỉnh A/B + JSON sống (DV2-1c); URL kịch bản có `tune`/`sel` thì áp lại đúng (URL cũ không có: không đổi gì)
  ctx.liveJson = liveData;
  const dropHot = installLiveHot(liveData);
  ctx.presets = new DvPresets({ src: () => tuneRegistry, undo: dvUndo, live: liveData });
  // Phòng di chuyển + khung nhỏ bên hông (DV2-2c): chỉ sân khấu Chơi tay / Biển Quái (cần `ActionSim` cục bộ)
  const me = () => eng.ents.players.get(eng.sid)?.model ?? null;
  const side = ctx.act
    ? new DvSideView(eng, me, () => {
        const r = document.querySelector('[data-testid="dienvo-stage"]')?.getBoundingClientRect() ?? null;
        return sideRect(r && r.width > 0 ? r : null, window.innerWidth);
      })
    : null;
  ctx.fxMeter = fxMeter;
  const dropMeterProbe = attachMeterProbe(
    probe,
    fxMeter,
    () => ctx.shell.mod === 'skill',
    () => eng.lastRender.triangles,
    (f) => ctx.shell.onChange(f),
  );
  if (ctx.fx) {
    ctx.fx.meter = fxMeter;
    ctx.fx.lib = lib;
    ctx.fx.viewer = ctx.viewer;
  }
  // chụp ảnh cho agent (DV2-6b): cùng chỗ đọc điểm ảnh của phép đo FX (ngay sau khi vẽ, trước khung nhỏ bên hông)
  const shot = new DvShot({
    canvas: eng.renderer.domElement,
    cell: () => (ctx.shell.shown ? (ctx.view.el?.getBoundingClientRect() ?? null) : null),
    draws: () => Math.max(0, eng.lastRender.drawCalls - dbg.cost()),
  });
  eng.devPostRender = side
    ? () => {
        fxMeter.post();
        shot.post();
        side.render(1 / 60);
      }
    : () => {
        fxMeter.post();
        shot.post();
      };
  ctx.side = side;
  ctx.loco = ctx.act && side ? new DvLoco({ eng, act: ctx.act, time: ctx.time, probe, presets: ctx.presets, side, me }) : null;
  // nhật ký sự kiện trận + phòng camera + mặt API agent (DV2-6b)
  const wait = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));
  const eventLog = new DvEventLog({
    replay: () => ctx.stage,
    action: ctx.actLog,
    time: ctx.time,
    frame: () => new Promise((r) => requestAnimationFrame(() => r())),
  });
  ctx.eventLog = eventLog;
  const camRoom = new DvCamRoom({
    viewer: () => ctx.viewer,
    field: () => ctx.field.mode,
    toSoi: () => ctx.field.set('soi'),
    select: (kind, id) => ctx.select(kind, id),
    sample: async (k) => (ctx.viewer ? ctx.viewer.sample(k) : null),
    resume: () => ctx.time.setPaused(false),
    wait,
  });
  const api = makeDvApi(ctx, {
    camRoom,
    events: eventLog,
    shot,
    check: () => {
      startCheck(ctx);
      return { started: true, total: checkSteps().length };
    },
    checkResult: () => (window as unknown as { __dienvoCheck?: unknown }).__dienvoCheck ?? null,
    scenarioUrl: () => currentScenarioUrl(ctx),
    wait,
  });
  Object.assign(ctx, {
    api,
    version: api.version,
    help: api.help,
    pick: api.pick,
    knob: api.knob,
    run: api.run,
    read: api.read,
    shot: api.shot,
    camRoom: api.camRoom,
    events: api.events,
  });
  const fromUrl = urlState(location.search);
  if (fromUrl.snap) void ctx.presets.applySnap(fromUrl.snap, false);
  if (fromUrl.sel) {
    const s = fromUrl.sel;
    // cảnh đã nằm trong tham số kịch bản: chỉ đánh dấu chọn, không dựng lại trận
    if (findItem(lib, s.kind, s.id, s.owner)) {
      if (s.kind === 'scene') dvSelection.set(s);
      else void ctx.select(s.kind, s.id, s.owner);
    }
  }
  root.render(createElement(Workbench, { ctx }));
  (window as unknown as { __dienvo?: unknown }).__dienvo = ctx;
  const stopWhenGone = window.setInterval(() => {
    if (!eng.disposed) return;
    window.clearInterval(stopWhenGone);
    cancelAnimationFrame(raf);
    ctx.mon.stop();
    eventLog.dispose();
    shot.dispose();
    ctx.loco?.dispose();
    ctx.side?.dispose();
    eng.devPostRender = null;
    dropMeterProbe();
    fxMeter.dispose();
    ctx.dispose();
    dropDbgSub();
    dropDbgTick();
    dbg.dispose();
    layers.allOn();
    layers.dispose();
    dropFollow();
    dropProbe();
    dropFxProbe();
    for (const d of dropG1Probe) d();
    cpuMeter.dispose();
    monHorde?.dispose();
    monHorde = null;
    probe.dispose();
    dvUndo.clear();
    knobHub.use(null);
    dropHot();
    dropSel();
    dropErrLog();
    root?.unmount();
    host?.remove();
    host = null;
    root = null;
  }, 1000);
}

/** Sân khấu phát lại (`IdleStage`): mọi đấu trường trừ Chơi tay. */
export function mountDienVo(eng: Game, stage: IdleStage): void {
  mountPanel(eng, (fps) => {
    const camHost = idleCamHost(stage);
    const cam = new DvCamera(eng, camHost);
    const aim = { x: 0, z: 0 };
    const crowd = makeCrowd(
      eng,
      () => {
        aim.x = stage.director.pose.tx;
        aim.z = stage.director.pose.tz;
        return aim;
      },
      camHost,
    );
    const time = new Transport(eng, stage);
    const offClock = addDevTick(eng, (dt) => time.tick(dt));
    // bảng bắt đầu từ đúng kịch bản của trận đầu (frameLoop dựng theo cùng tham số URL)
    const scene = new Scene(stage, scenarioFromQuery(location.search));
    const anim = new AnimBench(eng);
    // Soi (DV2-0c): mặc định khi mở `/dienvo` không có tham số cảnh; `/dienvo?gm=1` luôn Phát lại (trận của server)
    const viewer = FLAGS.dienvoGm ? null : new DvViewer(eng, stage, cam, anim, time);
    // Bàn thử FX (DV2-3a): Soi chiêu ở chế độ Phát FX; mở chiêu = chọn như Thư viện (sân sang Soi) rồi chờ Soi dựng xong
    const fx: DvFxBench | null = viewer
      ? new DvFxBench(eng, {
          open: async (skill, owner) => {
            dvSelection.set({ kind: 'skill', id: skill, ...(owner ? { owner } : {}) });
            const wait = async (): Promise<void> => {
              for (let i = 0; i < 200 && (viewer.busy || viewer.shown.id !== skill); i++)
                await new Promise((r) => window.setTimeout(r, 50));
            };
            await wait();
            // chiêu đã đang soi ở Trận mô phỏng (chọn lại cùng chiêu không dựng lại): dựng lại ở Phát FX
            if (!fx?.active) await viewer.show(viewer.sel);
          },
          mode: (m) => viewer.setFxMode(m),
          takeErrors,
          step: (n) => time.step(n),
        })
      : null;
    if (viewer) viewer.fx = fx;
    const offFx = fx ? addDevTick(eng, (dt) => fx.tick(dt)) : () => undefined;
    // Bộ chỉnh sự kiện (DV2-3b): theo timeline của bàn thử (đổi/đóng → bỏ chọn, bật lại mọi lớp); sửa đi qua JSON sống + ngăn hoàn tác chung
    const fxEdit: DvFxEdit | null = fx
      ? new DvFxEdit(liveData, dvUndo, {
          get tlId() {
            return fx.tlId;
          },
          get active() {
            return fx.active;
          },
          replan: () => fx.replan(),
          setSpan: (sp) => fx.setSpan(sp),
          fire: () => fx.refire(),
          // đoạn lặp xem trước theo mốc thật của sự kiện trong kế hoạch đang phát
          spanFor: (idx) => {
            const row = fx.plan?.rows.find((r) => r.idx === idx);
            return row && fx.plan ? previewSpan(row, fx.plan.dur) : null;
          },
        })
      : null;
    const offFxEdit = fx && fxEdit ? fx.onChange(() => fxEdit.bind(fx.active && fx.mode === 'fx' ? fx.tlId : '')) : () => undefined;

    const start: DvField = FLAGS.dienvoGm ? 'replay' : fieldFromQuery(location.search);
    const field = new DvFieldCtl(start, {
      swap: (to, rebuild) => {
        if (to === 'soi') viewer?.activate();
        else {
          viewer?.deactivate();
          if (rebuild) void scene.apply();
        }
      },
      scenario: () => scene.s,
    });
    // chọn đấu trường ở nhóm Cảnh (hay Kiểm toàn bộ) khi đang Soi: rời Soi rồi dựng trận kịch bản
    scene.preApply = () => field.markReplay();
    initSelection();
    if (start === 'soi') viewer?.activate();
    // URL chia sẻ (`?arena=` khác Hình nộm): dựng lại ngay để trận đầu đúng kịch bản (frameLoop chỉ dựng được Hình nộm/Ải Chủ kiểu cũ)
    else if (!FLAGS.dienvoGm) void scene.init().then(() => (needsApplyOnMount(location.search, scene.s) ? scene.apply() : undefined));
    const hud = new DvHud(eng, stage, () => (FLAGS.dienvoGm ? (stage.myPath?.() ?? 'kiem_tu') : scene.s.path));
    // nối server thật (`/dienvo?gm=1`): sân khấu phát trận của server, phòng tập không dựng trận mock
    if (FLAGS.dienvoGm) time.restartable = false;
    else time.onRestart = () => (field.mode === 'soi' && viewer ? viewer.restart() : scene.apply());
    const live = (): DvLive => {
      const st = stage.status();
      return { ended: st.ended, winner: st.winner, time: st.time };
    };
    const view = new DvViewOffset(eng.camera, eng.renderer.domElement);
    if (viewer) viewer.cellFit = () => view.fit();
    const ctx = {
      eng,
      stage,
      act: null,
      live,
      meters: () => sampleMeters(eng, fps()),
      cam,
      time,
      scene,
      anim,
      hud,
      shell: new DvShell(),
      crowd,
      field,
      viewer,
      view,
      fx,
      fxEdit,
      actLog: null,
    };
    return {
      ...ctx,
      dispose: () => {
        viewer?.dispose();
        offFxEdit();
        fxEdit?.dispose();
        offFx();
        fx?.dispose();
        view.dispose();
        offClock();
        crowd.dispose();
        cam.dispose();
        time.dispose();
        anim.dispose();
        hud.dispose();
      },
    };
  });
}

/** Đấu trường Chơi tay (Đ3, `/dienvo?play=action`): `ActionStage` thật + núm dev (`DvAction`); kế hoạch cục bộ, không server, không thưởng. */
export function mountDienVoAction(eng: Game, stage: ActionStage): void {
  mountPanel(eng, (fps) => {
    const act = new DvAction(stage);
    const camHost = actionCamHost(stage);
    const cam = new DvCamera(eng, camHost);
    const aim = { x: 0, z: 0 };
    const crowd = makeCrowd(
      eng,
      () => {
        const me = stage.src.sim.ent(0);
        if (me) {
          aim.x = me.x;
          aim.z = me.z;
        }
        return aim;
      },
      camHost,
    );
    const time = new Transport(eng, null);
    const offClock = addDevTick(eng, (dt) => time.tick(dt));
    const scene = new Scene(null, { ...scenarioFromQuery(location.search), arena: 'action' }, { action: true, runner: (s) => act.load(s) });
    // Chơi tay / Biển Quái: đổi sang Soi hay Phát lại là sân khấu khác loại → tải lại trang (field.ts)
    const field = new DvFieldCtl(FLAGS.horde ? 'horde' : 'action', { swap: () => undefined, scenario: () => scene.s });
    initSelection();
    // frameLoop dựng trận đầu theo mặc định riêng của `?play=action` (cấp 8…): dựng lại ngay theo kịch bản của bảng
    void scene.apply();
    time.onRestart = () => act.restart();
    const anim = new AnimBench(eng);
    const hud = new DvHud(eng, stage, () => scene.s.path);
    const view = new DvViewOffset(eng.camera, eng.renderer.domElement);
    // nhật ký sự kiện trận (DV2-6b): cue mỗi khung qua móc `devCues` (Phòng di chuyển nối chuỗi móc này khi chạy kịch bản)
    const actLog: ActionLogSrc = {
      run: () => stage.src,
      time: () => stage.src.sim.time,
      ended: () => stage.src.sim.ended,
      idOf: (i) => stage.src.ent(i)?.id ?? '',
      listen: (f) => {
        stage.devCues = (cues) => f(cues);
        return () => {
          stage.devCues = null;
        };
      },
      restart: () => act.restart(),
    };
    const ctx = {
      eng,
      stage: null,
      act,
      live: () => act.live(),
      meters: () => sampleMeters(eng, fps()),
      cam,
      time,
      scene,
      anim,
      hud,
      shell: new DvShell(),
      crowd,
      field,
      viewer: null,
      view,
      fx: null,
      fxEdit: null,
      actLog,
    };
    return {
      ...ctx,
      dispose: () => {
        view.dispose();
        offClock();
        crowd.dispose();
        act.dispose();
        cam.dispose();
        time.dispose();
        anim.dispose();
        hud.dispose();
      },
    };
  });
}
