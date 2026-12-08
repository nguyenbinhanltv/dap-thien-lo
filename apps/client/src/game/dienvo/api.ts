// Mặt API agent thống nhất của Diễn Võ Trường (DV2-6b). Lớp mỏng trên các nhánh có sẵn của `__dienvo` (Thư viện, sổ núm, bộ chỉnh, Phòng di chuyển,
// bàn thử FX, mô-đun Quái, bộ đo, Kiểm toàn bộ) + phòng camera + nhật ký trận + chụp ảnh. Năm nhóm việc chuẩn: chọn đối tượng (`pick`), đặt núm
// (`knob`), chạy kịch bản (`run`), đọc số đo (`read`), chụp (`shot`); thêm `camRoom`, `events`, `help()`, `version`. Kiểu ở apiTypes.ts.
// Quy ước: lệnh bất đồng bộ trả Promise; mọi lỗi là `DvApiError` (mã + lệnh + lời rõ), không trả null im lặng thay cho lỗi. Không gửi gì lên server.
import type { KnobVal } from '../../base/tune';
import { logger } from '../../base/log';
import { DV_FIELDS, onReplayStage, type DvField } from './field';
import { DV_MODULES, type DvModule } from './modules';
import { findItem, groupItems, moduleOfKind, type DvLibrary } from './library';
import { dvSelection, type DvKind, type DvSel } from './selection';
import { filterRows, LOG_GROUPS, type DvEventLog, type LogGroup } from './eventLog';
import { runMarkdown } from './fxbenchData';
import type { DvCamRoom } from './camRoom';
import type { DvShot } from './shot';
import { DV_API_VERSION, DvApiError, type DvApi, type DvApiErrCode, type DvHelpRow, type DvKnobRow, type DvPickResult } from './apiTypes';
import type { DienVoCtx } from './mount';
import { CLIP_OWNER, liveCatalog } from './clipCatalog';
import { LAB_MODELS, type LabModel } from './clipLab';

/** Phần ngữ cảnh API cần (test dựng giả). */
export type ApiCtx = Pick<
  DienVoCtx,
  'stage' | 'act' | 'live' | 'meters' | 'time' | 'shell' | 'field' | 'viewer' | 'lib' | 'select' | 'probe' | 'tune' | 'presets' | 'mon' | 'fx' | 'loco' | 'scene' | 'anim'
>;

export interface ApiDeps {
  camRoom: DvCamRoom;
  events: DvEventLog;
  shot: DvShot;
  /** Bắt đầu Kiểm toàn bộ (`startCheck` của CheckButton); trả số bước. */
  check: () => { started: boolean; total: number };
  /** Kết quả Kiểm toàn bộ gần nhất (`window.__dienvoCheck`). */
  checkResult: () => unknown;
  /** URL kịch bản (sel + tune). */
  scenarioUrl: () => string;
  wait: (ms: number) => Promise<void>;
  log?: (msg: string) => void;
}

const KINDS: readonly DvKind[] = ['scene', 'skill', 'char', 'clip', 'monster', 'boss', 'item'];

/** Bảng lệnh của `help()` (theo thứ tự nhóm). Mô tả ngắn, tiếng Việt (công cụ dev, không phải chuỗi hiển thị của game). */
export const HELP: readonly DvHelpRow[] = [
  { cmd: 'version', group: 'meta', async: false, desc: 'phiên bản mặt API (semver)' },
  { cmd: 'help(filter?)', group: 'meta', async: false, desc: 'bảng lệnh này (lọc theo chữ)' },
  { cmd: 'pick.select(kind, id, owner?, { wait?, timeoutMs? })', group: 'pick', async: true, desc: 'chọn như bấm Thư viện, chờ Soi dựng xong', alias: 'select' },
  { cmd: 'pick.skill(id, owner?)', group: 'pick', async: true, desc: 'soi chiêu (owner = kiem_tu | lam_thon: model ra chiêu, mặc định kiem_tu)' },
  { cmd: 'pick.char(path)', group: 'pick', async: true, desc: 'soi nhân vật (kiem_tu | lam_thon)' },
  { cmd: 'pick.clip(name, owner?)', group: 'pick', async: true, desc: 'soi clip ba model', alias: 'anim.pickClip' },
  { cmd: 'pick.monster(id)', group: 'pick', async: true, desc: 'soi quái (monsters.json)', alias: 'mon.pick' },
  { cmd: 'pick.boss(id)', group: 'pick', async: true, desc: 'soi Ải Chủ (ac_*)' },
  { cmd: 'pick.item(id)', group: 'pick', async: true, desc: 'chọn món đồ (Đồ Phổ dp_*, q0–q5, bộ)' },
  { cmd: 'pick.scene(id)', group: 'pick', async: true, desc: 'áp cảnh/đấu trường (dummy, trial, monster, boss, tower, pvp, action, horde, Ải)' },
  { cmd: 'pick.field(soi|replay|action|horde)', group: 'pick', async: true, desc: "đổi chế độ sân ('reload' = trang tải lại)", alias: 'field.set' },
  { cmd: 'pick.module(battle|skill|char|monster|item|check)', group: 'pick', async: false, desc: 'đổi mô-đun', alias: 'shell.setMod' },
  { cmd: 'pick.current()', group: 'pick', async: false, desc: 'đối tượng + chế độ sân + mô-đun đang chọn', alias: 'selection' },
  { cmd: 'pick.list(kind?, q?, max?)', group: 'pick', async: false, desc: 'mục Thư viện (lọc loại + chữ)', alias: 'lib' },
  { cmd: 'knob.groups(prefix?)', group: 'knob', async: false, desc: "nhóm sổ núm ('anim.', 'vfx.', 'mon.', 'cam.')", alias: 'tune.groups' },
  { cmd: 'knob.list(group)', group: 'knob', async: false, desc: 'bảng núm của nhóm (giá trị, gốc, min/max, đã đổi)', alias: 'tune.list' },
  { cmd: 'knob.get(group, key)', group: 'knob', async: false, desc: 'đọc một núm', alias: 'tune.get' },
  { cmd: 'knob.set(group, key, v)', group: 'knob', async: false, desc: 'đặt núm (kẹp min/max), trả giá trị sau kẹp', alias: 'tune.set' },
  { cmd: 'knob.setMany({ nhóm: { khóa: v } })', group: 'knob', async: false, desc: 'đặt nhiều núm' },
  { cmd: 'knob.reset(group?, key?)', group: 'knob', async: false, desc: 'về gốc (không đối số = mọi nhóm)', alias: 'tune.reset / tune.resetAll' },
  { cmd: 'knob.dirty()', group: 'knob', async: false, desc: 'mọi núm lệch gốc', alias: 'tune.dirty' },
  { cmd: 'knob.preset.save(name) / apply(name) / list()', group: 'knob', async: true, desc: 'bộ chỉnh có tên', alias: 'presets.save / apply' },
  { cmd: 'knob.preset.capture(A|B) / use(A|B) / toggle()', group: 'knob', async: true, desc: 'khe A/B', alias: 'presets.capture / use / toggle' },
  { cmd: 'knob.preset.patch() / url() / snapshot()', group: 'knob', async: false, desc: 'bản vá hằng số, URL kịch bản, ảnh chụp núm', alias: 'presets.patchText' },
  { cmd: 'run.loco(id) / locoAll({ ids?, harness? }) / locoAb(id?)', group: 'run', async: true, desc: 'Phòng di chuyển (Chơi tay / Biển Quái)', alias: 'loco.run / runAll / ab' },
  { cmd: 'run.skills({ quick?, ids? })', group: 'run', async: true, desc: 'Chạy tất cả chiêu (bàn thử FX, có đo chói)', alias: 'fx.sweep' },
  { cmd: 'run.skill(id?)', group: 'run', async: true, desc: 'đo một lần phát timeline', alias: 'fx.measure' },
  { cmd: 'run.monsters({ sample?, ids? })', group: 'run', async: true, desc: 'Chạy tất cả quái', alias: 'mon.sweep' },
  { cmd: 'run.monAttack(basic|special)', group: 'run', async: true, desc: 'quái đang soi tung đòn (ba mốc, vùng thật)', alias: 'mon.attack' },
  { cmd: 'run.horde(n?, { measure? })', group: 'run', async: true, desc: 'bầy Biển Quái + đo G1', alias: 'mon.horde' },
  { cmd: 'run.probe(ms?)', group: 'run', async: true, desc: 'bộ đo (lần chạy thành B)', alias: 'probe.run' },
  { cmd: 'run.restart()', group: 'run', async: true, desc: 'phát lại từ đầu', alias: 'time.restart' },
  { cmd: 'run.check()', group: 'run', async: true, desc: 'bắt đầu Kiểm toàn bộ (tải lại trang giữa chừng; kết quả: read.check())' },
  { cmd: 'run.clipTour(m|f|lt?, { names? })', group: 'run', async: true, desc: 'Phát lần lượt mọi clip của một nhân vật trên hàng soi (Soi), trả từng bước' },
  { cmd: 'read.state()', group: 'read', async: false, desc: 'chế độ sân, mô-đun, lựa chọn, trận, Transport' },
  { cmd: 'read.meters()', group: 'read', async: false, desc: 'số đo chân (fps, CPU, draw, tam giác)', alias: 'meters()' },
  { cmd: 'read.probe()', group: 'read', async: false, desc: 'tb/p95/max A|B của bộ đo', alias: 'probe.summary' },
  { cmd: 'read.markdown(probe|loco|monsters|skills)', group: 'read', async: false, desc: 'bảng markdown lần gần nhất' },
  { cmd: 'read.last()', group: 'read', async: false, desc: 'kết quả gần nhất của mọi loại việc' },
  { cmd: 'read.mon()', group: 'read', async: false, desc: 'trạng thái quái đang soi', alias: 'mon.state' },
  { cmd: 'read.check()', group: 'read', async: false, desc: 'kết quả Kiểm toàn bộ gần nhất', alias: '__dienvoCheck' },
  { cmd: 'read.clips(m|f|lt?)', group: 'read', async: false, desc: 'danh mục mọi clip của nhân vật: nhóm, nguồn, độ dài, lặp, chỗ game dùng, dự phòng / không phát' },
  { cmd: 'shot.cell({ scale?, type?, quality? })', group: 'shot', async: true, desc: 'ảnh ô sân → { dataUrl, w, h }' },
  { cmd: 'shot.full(o?)', group: 'shot', async: true, desc: 'ảnh cả canvas → { dataUrl, w, h }' },
  { cmd: 'shot.blob(o?)', group: 'shot', async: true, desc: 'ảnh dạng Blob (trong trang)' },
  { cmd: 'shot.side(id?, o?)', group: 'shot', async: true, desc: 'tờ ảnh bên hông của kịch bản (PNG data URL)', alias: 'loco.sheet' },
  { cmd: 'camRoom.state()', group: 'camRoom', async: false, desc: 'phòng camera: camera, bộ số gốc, tràn khung từng camera' },
  { cmd: 'camRoom.frame(on, action|horde|replay?)', group: 'camRoom', async: false, desc: 'bật khung camera game trên sân Soi', alias: 'mon.frame' },
  { cmd: 'camRoom.ahead(m)', group: 'camRoom', async: false, desc: 'quái đứng xa tâm khung m mét' },
  { cmd: 'camRoom.previewBoss({ id?, cam?, ahead? })', group: 'camRoom', async: true, desc: 'soi Ải Chủ + khung boss, chờ đo tràn khung' },
  { cmd: 'camRoom.fit(timeoutMs?)', group: 'camRoom', async: true, desc: 'chờ đo khung xong' },
  { cmd: 'events.list({ groups?, q?, max? })', group: 'events', async: false, desc: 'nhật ký trận (cast | hit | death | wave | other)' },
  { cmd: 'events.seek(i | { t })', group: 'events', async: true, desc: 'tua tới dòng / giây rồi Dừng' },
  { cmd: 'events.source() / now() / clear()', group: 'events', async: false, desc: 'nguồn nhật ký, giây trận, xóa' },
];

/** Lọc bảng lệnh theo chữ (lệnh, nhóm, mô tả, bí danh). */
export function helpRows(filter = ''): DvHelpRow[] {
  const q = filter.trim().toLowerCase();
  return HELP.filter((r) => !q || `${r.cmd} ${r.group} ${r.desc} ${r.alias ?? ''}`.toLowerCase().includes(q));
}

const errOf = (cmd: string, e: unknown, code: DvApiErrCode = 'failed'): DvApiError =>
  e instanceof DvApiError ? e : new DvApiError(code, cmd, e instanceof Error ? e.message : String(e));

/** Bọc lệnh bất đồng bộ: mọi lỗi thành `DvApiError` (giữ lời gốc). */
async function guard<T>(cmd: string, f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    throw errOf(cmd, e);
  }
}

/** Bọc lệnh đồng bộ. */
function guardSync<T>(cmd: string, f: () => T): T {
  try {
    return f();
  } catch (e) {
    throw errOf(cmd, e);
  }
}

/** Dựng mặt API trên ngữ cảnh phòng tập. */
export function makeDvApi(ctx: ApiCtx, d: ApiDeps): DvApi {
  const log = d.log ?? ((m: string) => logger('dienvo').info(m));
  const fail = (code: DvApiErrCode, cmd: string, msg: string): never => {
    throw new DvApiError(code, cmd, msg);
  };
  const tune = (cmd: string) => ctx.tune ?? fail('unavailable', cmd, 'sổ núm chỉ có trong phòng tập bản dev (/dienvo)');
  const hasGroup = (cmd: string, g: string): void => {
    if (!tune(cmd).groups().includes(g)) fail('not_found', cmd, `không có nhóm núm '${g}' (có: ${tune(cmd).groups().join(', ')})`);
  };
  const fx = (cmd: string) => ctx.fx ?? fail('unavailable', cmd, 'bàn thử FX chỉ có ở sân khấu phát lại (Soi), không có ở Chơi tay / Biển Quái / /dienvo?gm=1');
  const loco = (cmd: string) => ctx.loco ?? fail('unavailable', cmd, 'Phòng di chuyển chỉ có ở Chơi tay / Biển Quái (/dienvo?play=action|horde)');
  const lib = (): DvLibrary => ctx.lib;
  const labModel = (cmd: string, g: unknown): LabModel => {
    if (g === undefined) return 'm';
    if (!LAB_MODELS.includes(g as LabModel)) fail('bad_arg', cmd, `model '${String(g)}' không có (${LAB_MODELS.join(' | ')})`);
    return g as LabModel;
  };

  /** Chờ Soi dựng xong lựa chọn `s` (Soi dựng lại khi chọn; Chơi tay thì trang tải lại nên không chờ). */
  const waitSoi = async (cmd: string, s: DvSel, timeoutMs: number): Promise<void> => {
    const v = ctx.viewer;
    if (!v || s.kind === 'scene') return;
    const t0 = performance.now();
    // một nhịp để `dvSelection` → `DvViewer.show` bắt đầu dựng
    await d.wait(0);
    while (v.busy || v.shown.kind !== s.kind || v.shown.id !== s.id) {
      if (performance.now() - t0 > timeoutMs) fail('timeout', cmd, `Soi chưa dựng xong ${s.kind} '${s.id}' sau ${timeoutMs} ms${v.error ? ` (lỗi dựng: ${v.error})` : ''}`);
      await d.wait(50);
    }
    if (v.error) fail('failed', cmd, `lỗi dựng Soi: ${v.error}`);
  };

  const select = (cmd: string, kind: DvKind, id: string, owner?: string, o: { wait?: boolean; timeoutMs?: number } = {}): Promise<DvPickResult> =>
    guard(cmd, async () => {
      if (!KINDS.includes(kind)) fail('bad_arg', cmd, `loại '${String(kind)}' không có (${KINDS.join(' | ')})`);
      if (typeof id !== 'string' || !id) fail('bad_arg', cmd, 'thiếu id');
      if (!findItem(lib(), kind, id, owner)) fail('not_found', cmd, `Thư viện không có ${kind} '${id}'${owner ? ` của ${owner}` : ''} (xem pick.list('${kind}'))`);
      // đổi loại sân khấu = tải lại trang: đối tượng (không phải cảnh) từ Chơi tay sang Soi; cảnh Chơi tay / Biển Quái từ sân khấu phát lại và ngược lại
      const actScene = id === 'action' || id === 'horde';
      const reload = kind === 'scene' ? (ctx.act ? !actScene : actScene) : !!ctx.act;
      await ctx.select(kind, id, owner);
      const sel: DvSel = { kind, id, ...(owner ? { owner } : {}) };
      if (o.wait !== false && !reload) await waitSoi(cmd, sel, o.timeoutMs ?? 30_000);
      return { sel, field: ctx.field.mode, module: ctx.shell.mod, reload };
    });

  const knobRows = (cmd: string, g: string): DvKnobRow[] => {
    hasGroup(cmd, g);
    return tune(cmd)
      .list(g)
      .map((k) => ({ key: k.key, v: k.v, base: k.base, kind: k.kind, ...(k.min !== undefined && { min: k.min }), ...(k.max !== undefined && { max: k.max }), ...(k.unit !== undefined && { unit: k.unit }), dirty: k.dirty }));
  };
  const knobSet = (cmd: string, g: string, k: string, v: KnobVal): KnobVal => {
    hasGroup(cmd, g);
    const t = tune(cmd);
    if (!t.list(g).some((x) => x.key === k)) fail('not_found', cmd, `nhóm '${g}' không có núm '${k}' (có: ${t.list(g).map((x) => x.key).join(', ')})`);
    try {
      t.set(g, k, v);
    } catch (e) {
      fail('bad_arg', cmd, e instanceof Error ? e.message : String(e));
    }
    return t.get(g, k);
  };

  const api: DvApi = {
    version: DV_API_VERSION,
    help(filter = '') {
      const rows = helpRows(filter);
      log(`__dienvo v${DV_API_VERSION}: ${rows.length} lệnh\n${rows.map((r) => `${r.async ? '⧗ ' : '  '}${r.cmd} — ${r.desc}${r.alias ? ` (cũ: ${r.alias})` : ''}`).join('\n')}`);
      return rows;
    },
    pick: {
      select: (kind, id, owner, o) => select('pick.select', kind, id, owner, o),
      skill: (id, owner = 'kiem_tu') => select('pick.skill', 'skill', id, owner),
      char: (path) => select('pick.char', 'char', path),
      clip: (name, owner = 'kiem_tu') => select('pick.clip', 'clip', name, owner),
      monster: (id) => select('pick.monster', 'monster', id),
      boss: (id) => select('pick.boss', 'boss', id),
      item: (id) => select('pick.item', 'item', id),
      scene: (id) => select('pick.scene', 'scene', id),
      field: (f) =>
        guard('pick.field', async () => {
          if (!DV_FIELDS.includes(f)) fail('bad_arg', 'pick.field', `chế độ sân '${String(f)}' không có (${DV_FIELDS.join(' | ')})`);
          const cur: DvField = ctx.field.mode;
          if (f === cur) return f;
          // Soi ↔ Phát lại đổi tại chỗ; sang/ra Chơi tay / Biển Quái là sân khấu khác loại → trang tải lại
          const inPlace = onReplayStage(f) && onReplayStage(cur);
          ctx.field.set(f);
          if (!inPlace) return 'reload' as const;
          if (f === 'soi' && ctx.viewer) await waitSoi('pick.field', ctx.viewer.shown, 30_000);
          return ctx.field.mode;
        }),
      module: (m: DvModule) =>
        guardSync('pick.module', () => {
          if (!DV_MODULES.includes(m)) fail('bad_arg', 'pick.module', `mô-đun '${String(m)}' không có (${DV_MODULES.join(' | ')})`);
          ctx.shell.setMod(m);
          return ctx.shell.mod;
        }),
      current: () => ({ sel: dvSelection.get(), field: ctx.field.mode, module: ctx.shell.mod }),
      list: (kind, q = '', max = 200) =>
        guardSync('pick.list', () => {
          if (kind !== undefined && !KINDS.includes(kind)) fail('bad_arg', 'pick.list', `loại '${String(kind)}' không có (${KINDS.join(' | ')})`);
          const s = q.trim().toLowerCase();
          const mods = kind ? [moduleOfKind(kind)] : DV_MODULES;
          const out: { kind: DvKind; id: string; owner?: string; label: string }[] = [];
          for (const m of mods)
            for (const g of lib()[m] ?? [])
              for (const it of groupItems(g)) {
                if (kind && it.kind !== kind) continue;
                if (s && !`${it.label} ${it.hay}`.toLowerCase().includes(s)) continue;
                out.push({ kind: it.kind, id: it.id, ...(it.owner ? { owner: it.owner } : {}), label: it.label });
                if (out.length >= max) return out;
              }
          return out;
        }),
    },
    knob: {
      groups: (prefix = '') => guardSync('knob.groups', () => tune('knob.groups').groups(prefix)),
      list: (g) => guardSync('knob.list', () => knobRows('knob.list', g)),
      get: (g, k) =>
        guardSync('knob.get', () => {
          hasGroup('knob.get', g);
          if (!tune('knob.get').list(g).some((x) => x.key === k)) fail('not_found', 'knob.get', `nhóm '${g}' không có núm '${k}'`);
          return tune('knob.get').get(g, k);
        }),
      set: (g, k, v) => guardSync('knob.set', () => knobSet('knob.set', g, k, v)),
      setMany: (vals) =>
        guardSync('knob.setMany', () => {
          const out: Record<string, Record<string, KnobVal>> = {};
          for (const [g, kv] of Object.entries(vals ?? {})) {
            out[g] = {};
            for (const [k, v] of Object.entries(kv ?? {})) out[g][k] = knobSet('knob.setMany', g, k, v);
          }
          return out;
        }),
      reset: (g, k) =>
        guardSync('knob.reset', () => {
          const t = tune('knob.reset');
          if (g === undefined) return t.resetAll();
          hasGroup('knob.reset', g);
          t.reset(g, k);
        }),
      dirty: () => guardSync('knob.dirty', () => tune('knob.dirty').dirty()),
      preset: {
        list: () => ctx.presets.list().map((p) => p.name),
        save: (name) =>
          guardSync('knob.preset.save', () => {
            const p = ctx.presets.save(name);
            if (!p) fail('bad_arg', 'knob.preset.save', `tên bộ chỉnh rỗng / không hợp lệ: '${String(name)}'`);
            return p!.name;
          }),
        apply: (name) =>
          guard('knob.preset.apply', async () => {
            if (!ctx.presets.get(name)) fail('not_found', 'knob.preset.apply', `không có bộ chỉnh '${name}' (có: ${ctx.presets.list().map((p) => p.name).join(', ') || 'rỗng'})`);
            return ctx.presets.apply(name);
          }),
        capture: (slot) =>
          guardSync('knob.preset.capture', () => {
            if (slot !== 'A' && slot !== 'B') fail('bad_arg', 'knob.preset.capture', `khe phải là 'A' | 'B', nhận '${String(slot)}'`);
            ctx.presets.capture(slot);
          }),
        use: (slot) =>
          guard('knob.preset.use', async () => {
            if (slot !== 'A' && slot !== 'B') fail('bad_arg', 'knob.preset.use', `khe phải là 'A' | 'B', nhận '${String(slot)}'`);
            if (!ctx.presets.ab[slot]) fail('not_found', 'knob.preset.use', `khe ${slot} trống (lưu bằng knob.preset.capture('${slot}'))`);
            return ctx.presets.use(slot);
          }),
        toggle: () => guard('knob.preset.toggle', () => ctx.presets.toggle()),
        snapshot: () => ctx.presets.snapshot(),
        patch: () => ctx.presets.patchText(),
        url: () => d.scenarioUrl(),
      },
    },
    run: {
      loco: (id, o = {}) => guard('run.loco', () => loco('run.loco').run(id, o)),
      locoAll: (o = {}) => guard('run.locoAll', () => loco('run.locoAll').runAll(o)),
      locoAb: (id = 'all') => guard('run.locoAb', () => loco('run.locoAb').ab(id)),
      skills: (o = {}) => guard('run.skills', () => fx('run.skills').sweep(o)),
      skill: (id) =>
        guard('run.skill', async () => {
          const b = fx('run.skill');
          const r = await b.measure(id ?? b.tlId);
          if (!r) fail('failed', 'run.skill', `không đo được timeline '${id ?? b.tlId}' (bàn thử chưa mở chiêu? dùng pick.skill(...) trước, chế độ Phát FX)`);
          return r;
        }),
      monsters: (o = {}) => guard('run.monsters', () => ctx.mon.sweep(o)),
      monAttack: (kind) =>
        guard('run.monAttack', async () => {
          if (!ctx.mon.strike()) fail('unavailable', 'run.monAttack', 'chưa soi quái/Ải Chủ (pick.monster(id) trước)');
          const r = await ctx.mon.attack(kind);
          if (!r) fail('failed', 'run.monAttack', `quái '${ctx.mon.state().id}' không ra được đòn '${kind ?? 'basic'}'`);
          return r!;
        }),
      horde: (n = 300, o = {}) =>
        guard('run.horde', async () => {
          const r = await ctx.mon.horde(n, o);
          if (!r) fail('unavailable', 'run.horde', 'không sinh được bầy (chưa soi quái?)');
          return r!;
        }),
      probe: (ms = 1000) =>
        guard('run.probe', async () => {
          if (!(ms > 0 && ms <= 60_000)) fail('bad_arg', 'run.probe', `ms phải trong (0, 60000], nhận ${String(ms)}`);
          return ctx.probe.run(ms);
        }),
      restart: () => guard('run.restart', () => ctx.time.restart()),
      check: () =>
        guard('run.check', async () => {
          const r = d.check();
          return { ...r, note: 'Kiểm toàn bộ tải lại trang ở bước Chơi tay rồi tự chạy tiếp; đọc kết quả bằng __dienvo.read.check() khi xong' };
        }),
      clipTour: (model, o = {}) =>
        guard('run.clipTour', async () => {
          const g = labModel('run.clipTour', model);
          if (!ctx.viewer) fail('unavailable', 'run.clipTour', 'hàng soi clip chỉ có ở sân khấu phát lại (Soi), không có ở Chơi tay / Biển Quái / /dienvo?gm=1');
          const lab = ctx.anim.lab;
          const all = liveCatalog(g, lab.clipsOf(g)).map((e) => e.name);
          const names = o.names ? o.names.filter((n) => all.includes(n)) : all;
          if (o.names && names.length !== o.names.length) fail('not_found', 'run.clipTour', `model '${g}' không có clip: ${o.names.filter((n) => !all.includes(n)).join(', ')}`);
          return ctx.anim.tour.start(g, CLIP_OWNER[g], names, { select: (n, owner) => select('run.clipTour', 'clip', n, owner), lab });
        }),
    },
    read: {
      state: () => ({
        version: DV_API_VERSION,
        field: ctx.field.mode,
        module: ctx.shell.mod,
        sel: dvSelection.get(),
        busy: !!ctx.viewer?.busy || d.events.busy || ctx.mon.run.running || !!ctx.loco?.busy,
        live: ctx.live(),
        paused: ctx.time.paused,
        rate: ctx.time.rate,
        clock: Math.round(ctx.time.clock * 1e4) / 1e4,
        frames: ctx.time.frames,
        stage: ctx.act ? 'action' : 'replay',
      }),
      meters: () => ctx.meters(),
      probe: () => ctx.probe.summary(),
      markdown: (kind) =>
        guardSync('read.markdown', () => {
          if (kind === 'probe') return ctx.probe.markdown();
          if (kind === 'monsters') return ctx.mon.markdown();
          if (kind === 'loco') return loco('read.markdown').markdown();
          if (kind === 'skills') return runMarkdown(fx('read.markdown').report);
          return fail('bad_arg', 'read.markdown', `loại '${String(kind)}' không có (probe | loco | monsters | skills)`);
        }),
      last: () => ({
        probe: ctx.probe.summary(),
        loco: ctx.loco?.b ?? null,
        skills: ctx.fx?.report ?? [],
        measure: ctx.fx?.lastMeasure ?? null,
        monsters: { rows: ctx.mon.rows.length, summary: ctx.mon.rows.length ? ctx.mon.summary() : null },
        check: d.checkResult(),
        cam: ctx.viewer ? d.camRoom.state() : null,
        seek: d.events.current,
      }),
      mon: () => ctx.mon.state(),
      check: () => d.checkResult(),
      clips: (model) =>
        guardSync('read.clips', () => {
          const g = labModel('read.clips', model);
          const real = ctx.anim.lab.clipsOf(g);
          return { model: g, owner: CLIP_OWNER[g], live: real.length > 0, clips: liveCatalog(g, real) };
        }),
    },
    shot: {
      cell: (o = {}) => guard('shot.cell', () => d.shot.take({ ...o, region: 'cell' })),
      full: (o = {}) => guard('shot.full', () => d.shot.take({ ...o, region: 'full' })),
      blob: (o = {}) => guard('shot.blob', () => d.shot.blob(o)),
      side: (id = 'straight', o = {}) =>
        guard('shot.side', async () => {
          const png = await loco('shot.side').sheet(id, o);
          if (!png) fail('failed', 'shot.side', `không chụp được tờ ảnh bên hông của '${id}'`);
          return png!;
        }),
    },
    camRoom: {
      state: () => d.camRoom.state(),
      frame: (on, cam) => guardSync('camRoom.frame', () => d.camRoom.set(on, cam)),
      ahead: (m) => guardSync('camRoom.ahead', () => d.camRoom.setAhead(m)),
      previewBoss: (o = {}) =>
        guard('camRoom.previewBoss', async () => {
          const s = await d.camRoom.previewBoss(o);
          if (s.subject === 'foe' && !s.measured) fail('timeout', 'camRoom.previewBoss', `chưa đo xong hộp bao của '${s.mon ?? s.sel?.id ?? '?'}' (thử lại camRoom.fit())`);
          return s;
        }),
      fit: (ms) => guard('camRoom.fit', () => d.camRoom.waitFit(ms)),
    },
    events: {
      source: () => d.events.source,
      list: (o = {}) =>
        guardSync('events.list', () => {
          const bad = (o.groups ?? []).filter((g) => !LOG_GROUPS.includes(g));
          if (bad.length) fail('bad_arg', 'events.list', `nhóm không có: ${bad.join(', ')} (${LOG_GROUPS.join(' | ')})`);
          const rows = filterRows(d.events.rows(), o.groups?.length ? new Set<LogGroup>(o.groups) : null, o.q ?? '');
          return o.max !== undefined ? rows.slice(0, o.max) : rows;
        }),
      seek: (target) =>
        guard('events.seek', async () => {
          if (!d.events.source) fail('unavailable', 'events.seek', 'không có trận để tua');
          if (d.events.busy) fail('busy', 'events.seek', 'đang tua (chờ lần tua trước xong)');
          if (typeof target === 'number') {
            const n = d.events.rows().length;
            if (!Number.isInteger(target) || target < 0 || target >= n) fail('not_found', 'events.seek', `không có dòng ${target} (nhật ký có ${n} dòng)`);
            return d.events.seek(target, { index: true });
          }
          if (!target || !Number.isFinite(target.t) || target.t < 0) fail('bad_arg', 'events.seek', 'cần số thứ tự dòng hoặc { t: giây ≥ 0 }');
          return d.events.seek(target.t);
        }),
      now: () => d.events.now(),
      clear: () => d.events.clear(),
    },
  };
  return api;
}
