import { useEffect, useSyncExternalStore } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { checkSteps, loadRun, runCheck, stepLabel, summarize, warnList, type CheckDeps, type CheckResult, type CheckRun, type CheckScope, type CheckSummary, type WarnCode } from '../../game/dienvo/check';
import { takeErrors } from '../../game/dienvo/errlog';
import { runVerdict } from '../../game/dienvo/fxbenchData';
import { fxEditCheck } from '../../game/dienvo/fxEditCheck';
import { STEP_SEC } from '../../game/dienvo/transport';
import { soiSample } from '../../game/dienvo/viewer';
import { labCheck } from '../../game/dienvo/clipLab';
import { LAYER_CHECK_CLIP, layersCheck } from '../../game/dienvo/layerCtl';
import { locoAllCheck, locoCheck } from '../../game/dienvo/locomotion';
import { sweepSummary } from '../../game/dienvo/monSweep';
import { itemCheck } from '../../game/dienvo/itemLab';
import { moduleOfKind, pickItem } from '../../game/dienvo/library';
import { dvSelection } from '../../game/dienvo/selection';
import { labBench } from '../../game/dienvo/itemLab';
import { logger } from '../../base/log';
import { openBlock } from './inspect/InspectBody';
import { abCheck, knobUndoCheck, probeCheck } from './inspect/selfCheck';
import { currentScenarioUrl } from './inspect/PresetPanel';
import { tuneRegistry } from '../../base/tune';
import { groupsFor } from './inspect/source';

const sleep = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));
/** Chờ đúng `n` khung vẽ. */
const frames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await new Promise<void>((r) => requestAnimationFrame(() => r()));
};

/** Chờ Soi dựng xong (tối đa ~8 s). */
async function soiSettled(ctx: DienVoCtx): Promise<void> {
  for (let i = 0; i < 80 && ctx.viewer?.busy; i++) await sleep(100);
}

/** Nối bộ chạy "Kiểm toàn bộ" vào bảng thật. */
function depsOf(ctx: DienVoCtx): CheckDeps {
  return {
    actionMode: ctx.scene.actionMode,
    setArena: (a) => {
      // bước Thư viện đổi mô-đun: về Trận trước (đổi loại sân khấu thì trang tải lại với mô-đun đã nhớ, nút này phải gắn lại để chạy tiếp)
      ctx.shell.setMod('battle');
      return ctx.scene.set({ arena: a });
    },
    setSec: (k) => ctx.shell.openSec(k),
    running: () => ({ arena: ctx.scene.running.arena, error: ctx.scene.error }),
    // mục đã mở VÀ thật sự hiện (Thanh tra không bị thu gọn bằng phím 2)
    panelShown: (k) => (document.querySelector(`[data-testid="dienvo-panel-${k}"]`)?.getClientRects().length ?? 0) > 0,
    pickLib: async (m) => {
      ctx.shell.setShown(true);
      if (!ctx.shell.cols.lib) ctx.shell.toggleCol('lib');
      const first = ctx.lib[m][0]?.items[0];
      // Vật phẩm (DV2-5b): ô xem trước 3D tắt thì canvas dừng vẽ (draw 0 = "khung trống"); bước kiểm luôn mở ô xem trước
      if (m === 'item') labBench().set({ preview: true });
      ctx.shell.setMod(m);
      if (first) await pickItem(ctx, first);
    },
    libShown: (m) => {
      const s = dvSelection.get();
      const el = document.querySelector('[data-testid="dienvo-lib-item"][aria-selected="true"]');
      const shown = (q: string): boolean => (document.querySelector(q)?.getClientRects().length ?? 0) > 0;
      // Vật phẩm (DV2-5a): tấm lưới + thẻ món đồ của mục vừa chọn cũng phải hiện
      const items = m !== 'item' || (shown('[data-testid="dienvo-items-grid"]') && shown(`[data-testid="dienvo-items-card"][data-bp="${CSS.escape(s?.id ?? '')}"]`));
      return !!s && moduleOfKind(s.kind) === m && (el?.getClientRects().length ?? 0) > 0 && items;
    },
    inspect: async () => {
      // Thanh tra mô-đun Trận, mục Núm mở; sổ núm chưa có nhóm cam./stage. thì dùng tạm nguồn mẫu (không đổi gì trên sân)
      ctx.shell.setShown(true);
      if (!ctx.shell.cols.insp) ctx.shell.toggleCol('insp');
      ctx.shell.setMod('battle');
      openBlock('knobs');
      const demo = groupsFor(ctx.knobs.get(), 'battle').length ? null : ctx.knobs.demo();
      if (demo) ctx.knobs.use(demo);
      try {
        const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
        const src = ctx.knobs.get()!;
        const k = await knobUndoCheck({
          src,
          undo: ctx.undo,
          mod: 'battle',
          wait,
          dotShown: (g, key) => (document.querySelector(`[data-knob="${CSS.escape(`${g}/${key}`)}"] [data-testid="dienvo-knob-dirty"]`)?.getClientRects().length ?? 0) > 0,
        });
        if (!k.ok) logger('dienvo').warn(`Kiểm Thanh tra: núm ${k.knob} hỏng ${k.why.join(', ')}`);
        const p = await probeCheck(ctx.probe, 1000);
        return k.ok && p;
      } finally {
        if (demo) ctx.knobs.use(null);
      }
    },
    ab: async () => {
      // Bộ chỉnh (DV2-1c): sổ núm thật (nhóm anim.* luôn có), phím `\` thật qua bộ nghe của vỏ
      ctx.shell.setShown(true);
      if (!ctx.shell.cols.insp) ctx.shell.toggleCol('insp');
      openBlock('ab');
      if (!tuneRegistry) return false;
      const r = await abCheck({
        p: ctx.presets,
        src: tuneRegistry,
        undo: ctx.undo,
        press: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '\\', code: 'Backslash' })),
        url: () => currentScenarioUrl(ctx),
        wait: (ms) => new Promise<void>((res) => window.setTimeout(res, ms)),
      });
      if (!r.ok) logger('dienvo').warn(`Kiểm Bộ chỉnh: núm ${r.knob} hỏng ${r.why.join(', ')}`);
      return r.ok;
    },
    fx: async (full) => {
      // Bàn thử FX (DV2-3a): Chạy hết rút gọn (mỗi chiêu một timeline game phát; bản đủ = Chạy tất cả chiêu) ở Soi chiêu chế độ Phát FX.
      // DV2-3c: mỗi dòng còn phải đọc được điểm ảnh (bộ đo chói chạy được); cờ chói/pool/draw không làm hỏng bước, thành cảnh báo của nhóm Chiêu (DV2-6a)
      if (!ctx.fx) return true;
      const rows = await ctx.fx.runAll(ctx.lib, { quick: !full });
      const v = runVerdict(rows);
      const ok = v.ok && v.measured === v.total;
      const cnt: Partial<Record<WarnCode, number>> = {};
      for (const r of rows) for (const f of r.flags) cnt[f] = (cnt[f] ?? 0) + 1;
      if (!ok) logger('dienvo').warn(`Kiểm Phát FX: ${v.played}/${v.total} phát được, ${v.errors} lỗi console, ${v.measured}/${v.total} đo được chói`);
      else if (v.flagged || v.warned) logger('dienvo').info(`Kiểm Phát FX: cờ ${rows.filter((r) => r.flags.length).map((r) => `${r.id}[${r.flags.join(',')}]`).join(' ')}`);
      return { ok, warn: warnList(cnt) };
    },
    item: async (full) => {
      // Vật phẩm (DV2-5b, DV2-6a): Mặc thử/So DPS/Luyện Bảo bằng công thức thật, không cần sân
      const why = itemCheck(full);
      if (why) logger('dienvo').warn(`Kiểm Vật phẩm hỏng: ${why}`);
      return !why;
    },
    fxedit: async () => {
      // Sự kiện FX (DV2-3b): chọn sự kiện của timeline mẫu → đổi cường độ → lặp đoạn → Ctrl+Z thật → lưu thử (không đổi file)
      const fx = ctx.fx;
      const fe = ctx.fxEdit;
      if (!fx || !fe) return true;
      const was = fx.mode;
      ctx.shell.setShown(true);
      if (!ctx.shell.cols.insp) ctx.shell.toggleCol('insp');
      try {
        const r = await fxEditCheck(
          {
            edit: fe,
            open: (skill, owner, id) => fx.openTimeline(skill, owner, id),
            played: () => fx.playedEvents(),
            pressUndo: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true })),
            wait: sleep,
          },
          // danh mục ĐỦ: bản rút gọn chỉ có timeline đầu mỗi hướng tu (bộ Kiếm tu `__kiem` không có sự kiện `mesh` nên không có mẫu); dừng ở mẫu đầu nên rẻ
          fx.catalog(ctx.lib, false),
        );
        if (!r.ok) logger('dienvo').warn(`Kiểm Sự kiện FX: ${r.id}#${r.idx}.${r.key} hỏng ${r.why.join(', ')}`);
        return r.ok;
      } finally {
        if (was !== 'fx') fx.restoreMode(was);
      }
    },
    meters: () => ctx.meters(),
    takeErrors,
    warmAction: () => ctx.act?.set({ autopilot: true, immortal: true }),
    soi: async (k) => {
      // Chơi tay không có Soi: chọn mẫu rồi `select` tải lại trang vào Soi
      const sel = ctx.viewer ? await ctx.viewer.sample(k) : await soiSample(k);
      await ctx.select(sel.kind, sel.id, sel.owner);
      await sleep(50);
      await soiSettled(ctx);
    },
    soiOk: (k) => {
      const v = ctx.viewer;
      return !!v && v.active && ctx.field.mode === 'soi' && v.shown.kind === k && !v.busy && !v.error;
    },
    stepClock: async () => {
      const tr = ctx.time;
      const was = tr.paused;
      tr.setPaused(true);
      await sleep(150);
      const c0 = tr.clock;
      tr.step(1);
      await sleep(300);
      const d = tr.clock - c0;
      if (!was) tr.setPaused(false);
      return d > 0 ? d : d === 0 ? 0 : -STEP_SEC;
    },
    inSoi: () => ctx.field.mode === 'soi',
    anim: async (full) => {
      const why = await labCheck(ctx.anim.lab, {
        select: async (clip) => {
          await ctx.select('clip', clip, 'kiem_tu');
          await sleep(50);
          await soiSettled(ctx);
        },
        sleep,
        full,
      });
      // bước tua Dừng Transport: chạy lại cho các bước sau
      ctx.time.setPaused(false);
      if (why) logger('dienvo').warn(`Kiểm clip ba model hỏng: ${why}`);
      return !why;
    },
    layers: async () => {
      const lab = ctx.anim.lab;
      const r = await layersCheck(ctx.layers, {
        sleep,
        frames,
        prepare: async () => {
          await ctx.select('clip', LAYER_CHECK_CLIP, 'kiem_tu');
          await sleep(50);
          await soiSettled(ctx);
          lab.setShow('m');
          lab.setDrive(true);
          ctx.time.setPaused(false);
          for (let i = 0; i < 80 && !lab.views().length; i++) await sleep(250);
          return lab.views().length > 0;
        },
        pause: (on) => ctx.time.setPaused(on),
        draw: async () => {
          ctx.debugDraw.set('all', true);
          await sleep(200);
          const n = ctx.debugDraw.stats().segs;
          ctx.debugDraw.set('all', false);
          return n;
        },
      });
      lab.setDrive(false);
      lab.setShow('all');
      if (r.err) logger('dienvo').warn(`Kiểm lớp xử lý hỏng: ${r.err} (đã thử ${r.tried.join(', ')})`);
      return !r.err;
    },
    mon: async (full) => {
      const rows = await ctx.mon.sweep({ sample: !full });
      // mục đầu của bước kế chọn lại từ đầu: bỏ khung camera game đã bật (nếu có)
      ctx.viewer?.setFrame(false);
      // DV2-4b (bản rút gọn của "Chạy tất cả quái"): mỗi mục mẫu phải đo được đòn thường trên mô phỏng cục bộ (cue → sát thương)
      const bad = rows.filter((r) => !r.loaded || r.errors.length || !(r.top > 0) || (!r.harmless && !(r.atk.basic && r.atk.basic.dmg > 0)));
      if (bad.length) logger('dienvo').warn(`Kiểm quái hỏng: ${bad.map((r) => `${r.id}(${r.why || r.errors.length || (r.top > 0 ? 'atk' : 'h0')})`).join(', ')}`);
      const skew = rows.filter((r) => r.flags.includes('skew'));
      if (skew.length) logger('dienvo').info(`Kiểm quái: lệch khung trúng > 50 ms ở ${skew.map((r) => r.id).join(', ')} (cờ, không làm hỏng bước)`);
      // DV2-6a: cờ (lệch, cỡ lạ, thiếu clip) và mục tràn khung camera game (Chơi tay / Biển Quái) = cảnh báo của nhóm Quái
      const sum = sweepSummary(rows);
      const over = new Set([...sum.overIds.action, ...sum.overIds.horde]).size;
      return { ok: rows.length > 0 && !bad.length, warn: warnList({ skew: sum.flags.skew, size: sum.flags.size, clip: sum.flags.clip, over }) };
    },
    loco: async (full) => {
      const L = ctx.loco;
      if (!L) {
        logger('dienvo').warn('Kiểm phòng di chuyển hỏng: no-loco');
        return false;
      }
      if (full) {
        // bản đủ (DV2-6a): cả bộ kịch bản của sân hiện tại (Chơi tay 13, Biển Quái 9)
        const r = locoAllCheck(await L.runAll().catch(() => null), L.scripts().length);
        if (r.why) logger('dienvo').warn(`Kiểm phòng di chuyển (cả bộ) hỏng: ${r.why}`);
        return { ok: !r.why, warn: warnList({ gait: r.gait }) };
      }
      const why = locoCheck(await L.run('straight').catch(() => null));
      if (why) logger('dienvo').warn(`Kiểm phòng di chuyển hỏng: ${why}`);
      return !why;
    },
    wait: (ms) => new Promise((r) => window.setTimeout(r, ms)),
  };
}

const WHY: Record<CheckResult['why'][number], () => string> = {
  errors: () => t('dienvo.check.why_errors'),
  blank: () => t('dienvo.check.why_blank'),
  scene: () => t('dienvo.check.why_scene'),
  arena: () => t('dienvo.check.why_arena'),
  panel: () => t('dienvo.check.why_panel'),
  soi: () => t('dienvo.check.why_soi'),
  time: () => t('dienvo.check.why_time'),
};
const whyText = (w: CheckResult['why'][number]): string => WHY[w]();

/**
 * Trạng thái lượt kiểm ở cấp module (không theo một lần gắn nút): bước Thư viện (DV2-0b) đổi mô-đun nên Thanh tra (và nút này) gỡ ra rồi gắn lại
 * giữa chừng; lượt đang chạy vẫn là một, nút gắn lại chỉ đọc tiến độ, không chạy lượt thứ hai.
 */
let live: { started: boolean; busy: number | null; res: CheckResult[] | null; total: number; full: boolean; scope: CheckScope } = {
  started: false,
  busy: null,
  res: null,
  total: checkSteps().length,
  full: false,
  scope: 'all',
};
const subs = new Set<() => void>();
const setLive = (p: Partial<typeof live>): void => {
  live = { ...live, ...p };
  for (const f of subs) f();
};
const subscribe = (f: () => void): (() => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

function go(ctx: DienVoCtx, run: CheckRun): void {
  if (live.started) return;
  const full = !!run.full;
  const scope = run.scope ?? 'all';
  setLive({ started: true, res: null, busy: run.next, total: checkSteps(scope).length, full, scope });
  void runCheck(depsOf(ctx), run, (r) => setLive({ busy: r.next })).then((out) => {
    if (!out) return; // trang đang tải lại: chạy tiếp sau khi bảng gắn lại
    // kết quả gồm cả phần trước lần tải lại (đã lưu trong run)
    setLive({ started: false, busy: null, res: out });
    (window as unknown as { __dienvoCheck?: unknown }).__dienvoCheck = { results: out, summary: summarize(out, { full, scope }) };
  });
}

/** Lựa chọn "Bản đủ" (nhớ trong phiên, chỉ bộ nhớ). */
const prefs = { full: false };
const prefSubs = new Set<() => void>();

/**
 * Bắt đầu một lượt Kiểm toàn bộ (nút ▷ của thanh trên, DV2-V; nút ở mô-đun Trận và mô-đun Kiểm); đang chạy thì bỏ qua.
 * `full` = bản đủ của các bước hàng loạt, `scope: 'batch'` = chỉ các nhóm hàng loạt (DV2-6a). Không ghi gì thì theo lựa chọn đang nhớ (`checkPrefs`).
 */
export const startCheck = (ctx: DienVoCtx, o: { full?: boolean; scope?: CheckScope } = {}): void =>
  go(ctx, { next: 0, results: [], full: o.full ?? prefs.full, scope: o.scope ?? 'all' });

export const checkPrefs = {
  get full(): boolean {
    return prefs.full;
  },
  setFull(v: boolean): void {
    prefs.full = v;
    for (const f of prefSubs) f();
  },
};
export function useCheckFull(): boolean {
  return useSyncExternalStore(
    (f) => {
      prefSubs.add(f);
      return () => void prefSubs.delete(f);
    },
    () => prefs.full,
  );
}

/** Bước đang chạy của lượt kiểm (null = rảnh) và tổng số bước, cho nút ở thanh trên. */
export function useCheckBusy(): { busy: number | null; total: number } {
  const { busy, total } = useSyncExternalStore(subscribe, () => live, () => live);
  return { busy, total };
}

/** Kết quả lượt kiểm vừa xong (null = chưa có / đang chạy), cho mục Kiểm hàng loạt (DV2-6a). */
export function useCheckSummary(): CheckSummary | null {
  const { res, full, scope } = useSyncExternalStore(subscribe, () => live, () => live);
  return res ? summarize(res, { full, scope }) : null;
}

/**
 * Chạy tiếp lượt kiểm đang dở sau khi trang tải lại (vào/ra Chơi tay, vào Soi). Gắn ở vỏ (luôn có), không ở nút: trang tải lại có thể mở
 * mô-đun khác Trận (Soi theo lựa chọn đã nhớ), khi đó Thanh tra không có nút này.
 */
export function useCheckResume(ctx: DienVoCtx): void {
  useEffect(() => {
    const saved = loadRun();
    if (saved) go(ctx, saved);
    // chỉ khi gắn vỏ
  }, []);
}

/**
 * Nút Kiểm toàn bộ (Đ4, DV2-0c): Soi mỗi loại đối tượng + Thanh thời gian, rồi mọi đấu trường (kể cả Chơi tay, tải lại trang một lần), mọi mục của Thanh tra
 * (mô-đun Trận) và Thư viện từng mô-đun, rồi hiện tóm tắt.
 * Đang dở mà trang tải lại (vào/ra Chơi tay) thì tự chạy tiếp khi vỏ gắn lại (tiến độ ở sessionStorage, `useCheckResume`).
 */
export function CheckButton({ ctx }: { ctx: DienVoCtx }) {
  const { busy, res, total, full, scope } = useSyncExternalStore(subscribe, () => live);
  const want = useCheckFull();

  const sum = res ? summarize(res, { full, scope }) : null;
  return (
    <>
      <BrushButton size="s" variant="text" disabled={busy !== null} onClick={() => startCheck(ctx)} data-testid="dienvo-check">
        {busy !== null ? t('dienvo.check.busy', { n: busy, total }) : t('dienvo.check.btn')}
      </BrushButton>
      <label className="dv-check-full" title={t('dienvo.check.full_hint')}>
        <input type="checkbox" checked={want} disabled={busy !== null} onChange={(e) => checkPrefs.setFull(e.target.checked)} data-testid="dienvo-check-full" />
        {t('dienvo.check.full')}
      </label>
      {sum && (
        <div className="dv-check" role="status" data-testid="dienvo-check-sum" data-ok={sum.failed.length === 0} data-warned={sum.warned}>
          <b>{t('dienvo.check.sum', { passed: sum.passed, total: sum.total, errors: sum.errors })}</b>
          {sum.warned > 0 && <span className="dv-hint">{t('dienvo.check.sum_warn', { n: sum.warned })}</span>}
          {sum.failed.map((f) => (
            <span key={f.step} className="dv-hint" data-testid={`dienvo-check-fail-${f.step.replace(':', '-')}`}>
              {`${stepLabel(f.step)}: ${f.why.map(whyText).join(', ')}`}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
