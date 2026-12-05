import { useEffect, useRef, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { checkSteps, loadRun, runCheck, stepLabel, summarize, type CheckDeps, type CheckResult, type CheckRun } from '../../game/dienvo/check';
import { takeErrors } from '../../game/dienvo/errlog';

/** Nối bộ chạy "Kiểm toàn bộ" vào bảng thật. */
function depsOf(ctx: DienVoCtx): CheckDeps {
  return {
    actionMode: ctx.scene.actionMode,
    setArena: (a) => ctx.scene.set({ arena: a }),
    setSec: (k) => ctx.shell.openSec(k),
    running: () => ({ arena: ctx.scene.running.arena, error: ctx.scene.error }),
    // mục đã mở VÀ thật sự hiện (Thanh tra không bị thu gọn bằng phím 2)
    panelShown: (k) => (document.querySelector(`[data-testid="dienvo-panel-${k}"]`)?.getClientRects().length ?? 0) > 0,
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
 * Nút Kiểm toàn bộ (Đ4): đi qua mọi đấu trường (kể cả Chơi tay, tải lại trang một lần) và mọi mục của Thanh tra (mô-đun Trận), rồi hiện tóm tắt.
 * Đang dở mà trang tải lại (vào/ra Chơi tay) thì tự chạy tiếp khi Thanh tra gắn lại (tiến độ ở sessionStorage).
 */
export function CheckButton({ ctx }: { ctx: DienVoCtx }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [res, setRes] = useState<CheckResult[] | null>(null);
  const started = useRef(false);
  const total = checkSteps().length;

  const go = (run: CheckRun): void => {
    if (started.current) return;
    started.current = true;
    setRes(null);
    setBusy(run.next);
    void runCheck(depsOf(ctx), run, (r) => setBusy(r.next)).then((out) => {
      if (!out) return; // trang đang tải lại: chạy tiếp sau khi bảng gắn lại
      // kết quả gồm cả phần trước lần tải lại (đã lưu trong run)
      setRes(out);
      setBusy(null);
      started.current = false;
      (window as unknown as { __dienvoCheck?: unknown }).__dienvoCheck = { results: out, summary: summarize(out) };
    });
  };

  useEffect(() => {
    const saved = loadRun();
    if (saved) go(saved);
    // chỉ khi gắn bảng
  }, []);

  const sum = res ? summarize(res) : null;
  return (
    <>
      <BrushButton size="s" variant="text" disabled={busy !== null} onClick={() => go({ next: 0, results: [] })} data-testid="dienvo-check">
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
