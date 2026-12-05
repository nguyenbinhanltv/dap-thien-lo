import { useEffect, useSyncExternalStore } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { checkSteps, loadRun, runCheck, stepLabel, summarize, type CheckDeps, type CheckResult, type CheckRun } from '../../game/dienvo/check';
import { takeErrors } from '../../game/dienvo/errlog';
import { moduleOfKind, pickItem } from '../../game/dienvo/library';
import { dvSelection } from '../../game/dienvo/selection';
import { logger } from '../../base/log';
import { openBlock } from './inspect/InspectBody';
import { abCheck, knobUndoCheck, probeCheck } from './inspect/selfCheck';
import { currentScenarioUrl } from './inspect/PresetPanel';
import { tuneRegistry } from '../../base/tune';
import { groupsFor } from './inspect/source';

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
      ctx.shell.setMod(m);
      if (first) await pickItem(ctx, first);
    },
    libShown: (m) => {
      const s = dvSelection.get();
      const el = document.querySelector('[data-testid="dienvo-lib-item"][aria-selected="true"]');
      return !!s && moduleOfKind(s.kind) === m && (el?.getClientRects().length ?? 0) > 0;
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
    meters: () => ctx.meters(),
    takeErrors,
    warmAction: () => ctx.act?.set({ autopilot: true, immortal: true }),
    wait: (ms) => new Promise((r) => window.setTimeout(r, ms)),
  };
}

const WHY: Record<CheckResult['why'][number], () => string> = {
  errors: () => t('dienvo.check.why_errors'),
  blank: () => t('dienvo.check.why_blank'),
  scene: () => t('dienvo.check.why_scene'),
  arena: () => t('dienvo.check.why_arena'),
  panel: () => t('dienvo.check.why_panel'),
};
const whyText = (w: CheckResult['why'][number]): string => WHY[w]();

/**
 * Trạng thái lượt kiểm ở cấp module (không theo một lần gắn nút): bước Thư viện (DV2-0b) đổi mô-đun nên Thanh tra (và nút này) gỡ ra rồi gắn lại
 * giữa chừng; lượt đang chạy vẫn là một, nút gắn lại chỉ đọc tiến độ, không chạy lượt thứ hai.
 */
let live: { started: boolean; busy: number | null; res: CheckResult[] | null } = { started: false, busy: null, res: null };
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
  setLive({ started: true, res: null, busy: run.next });
  void runCheck(depsOf(ctx), run, (r) => setLive({ busy: r.next })).then((out) => {
    if (!out) return; // trang đang tải lại: chạy tiếp sau khi bảng gắn lại
    // kết quả gồm cả phần trước lần tải lại (đã lưu trong run)
    setLive({ started: false, busy: null, res: out });
    (window as unknown as { __dienvoCheck?: unknown }).__dienvoCheck = { results: out, summary: summarize(out) };
  });
}

/**
 * Nút Kiểm toàn bộ (Đ4): đi qua mọi đấu trường (kể cả Chơi tay, tải lại trang một lần), mọi mục của Thanh tra (mô-đun Trận) và Thư viện từng mô-đun, rồi hiện tóm tắt.
 * Đang dở mà trang tải lại (vào/ra Chơi tay) thì tự chạy tiếp khi Thanh tra gắn lại (tiến độ ở sessionStorage).
 */
export function CheckButton({ ctx }: { ctx: DienVoCtx }) {
  const { busy, res } = useSyncExternalStore(subscribe, () => live);
  const total = checkSteps().length;

  useEffect(() => {
    const saved = loadRun();
    if (saved) go(ctx, saved);
    // chỉ khi gắn bảng
  }, []);

  const sum = res ? summarize(res) : null;
  return (
    <>
      <BrushButton size="s" variant="text" disabled={busy !== null} onClick={() => go(ctx, { next: 0, results: [] })} data-testid="dienvo-check">
        {busy !== null ? t('dienvo.check.busy', { n: busy, total }) : t('dienvo.check.btn')}
      </BrushButton>
      {sum && (
        <div className="dv-check" role="status" data-testid="dienvo-check-sum" data-ok={sum.failed.length === 0}>
          <b>{t('dienvo.check.sum', { passed: sum.passed, total: sum.total, errors: sum.errors })}</b>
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
