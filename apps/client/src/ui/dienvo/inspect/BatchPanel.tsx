import { t } from '@dtl/content';
import { BrushButton } from '../../u2/tm';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { BATCH_GROUPS, GROUP_STEPS, parseWarn, stepLabel, type BatchGroup, type CheckStatus, type CheckSummary } from '../../../game/dienvo/check';
import { checkPrefs, startCheck, useCheckBusy, useCheckFull, useCheckSummary } from '../CheckButton';

/** Tên nhóm (khóa literal để quét khóa i18n tĩnh). */
const groupLabel = (g: BatchGroup): string =>
  g === 'skill' ? t('dienvo.check.group_skill') : g === 'mon' ? t('dienvo.check.group_mon') : g === 'clip' ? t('dienvo.check.group_clip') : g === 'loco' ? t('dienvo.check.group_loco') : t('dienvo.check.group_item');
const statusLabel = (s: CheckStatus | 'none'): string =>
  s === 'pass' ? t('dienvo.check.st_pass') : s === 'warn' ? t('dienvo.check.st_warn') : s === 'fail' ? t('dienvo.check.st_fail') : t('dienvo.check.st_none');

/** Một mã cảnh báo (`glare:2`) → chữ hiển thị. */
function warnText(w: string): string {
  const p = parseWarn(w);
  if (!p) return w;
  const n = p.n;
  switch (p.code) {
    case 'glare':
      return t('dienvo.check.warn_glare', { n });
    case 'hot':
      return t('dienvo.check.warn_hot', { n });
    case 'drop':
      return t('dienvo.check.warn_drop', { n });
    case 'draw':
      return t('dienvo.check.warn_draw', { n });
    case 'noread':
      return t('dienvo.check.warn_noread', { n });
    case 'skew':
      return t('dienvo.check.warn_skew', { n });
    case 'size':
      return t('dienvo.check.warn_size', { n });
    case 'clip':
      return t('dienvo.check.warn_clip', { n });
    case 'over':
      return t('dienvo.check.warn_over', { n });
    case 'gait':
      return t('dienvo.check.warn_gait', { n });
  }
}

/**
 * Mục "Kiểm hàng loạt" của mô-đun Kiểm (DV2-6a, concept `dv2-6-check`): chạy cả bộ Kiểm toàn bộ hoặc chỉ các nhóm hàng loạt, bản ngắn (mặc định) hoặc bản đủ;
 * tóm tắt số nhóm đạt / cảnh báo / hỏng và một hàng mỗi nhóm (Chiêu · Quái · Clip · Phòng di chuyển · Vật phẩm) có ấn trạng thái, cảnh báo, bước hỏng.
 * So mốc số đo (lùi/tốt lên) chạy ở `pnpm shots dienvo --suite` (mốc là file ngoài repo, trình duyệt không đọc).
 */
export function BatchPanel({ ctx }: { ctx: DienVoCtx }) {
  const { busy, total } = useCheckBusy();
  const full = useCheckFull();
  const sum: CheckSummary | null = useCheckSummary();
  const groups = sum?.groups ?? BATCH_GROUPS.map((group) => ({ group, status: 'none' as const, warn: [] as string[] }));
  const count = (s: CheckStatus): number => groups.filter((g) => g.status === s).length;
  return (
    <section className="dv-batch" data-testid="dienvo-batch" aria-label={t('dienvo.check.batch_title')}>
      <h4 className="dv-fx-sub">{t('dienvo.check.batch_title')}</h4>
      <p className="dv-hint">{t('dienvo.check.batch_hint')}</p>
      <div className="dv-row dv-tools">
        <BrushButton size="s" variant="text" disabled={busy !== null} onClick={() => startCheck(ctx, { scope: 'batch' })} data-testid="dienvo-batch-run">
          {busy !== null ? t('dienvo.check.busy', { n: busy, total }) : t('dienvo.check.batch_run')}
        </BrushButton>
        <BrushButton size="s" variant="text" disabled={busy !== null} onClick={() => startCheck(ctx, { scope: 'all' })} data-testid="dienvo-batch-all">
          {t('dienvo.check.btn')}
        </BrushButton>
        <label className="dv-check-full" title={t('dienvo.check.full_hint')}>
          <input type="checkbox" checked={full} disabled={busy !== null} onChange={(e) => checkPrefs.setFull(e.target.checked)} data-testid="dienvo-batch-full" />
          {t('dienvo.check.full')}
        </label>
      </div>
      <div className="dv-batch-sum" role="status" data-testid="dienvo-batch-sum">
        {(['pass', 'warn', 'fail'] as const).map((s) => (
          <span key={s} className="dv-batch-tile" data-status={s}>
            <b>{count(s)}</b>
            <small>{statusLabel(s)}</small>
          </span>
        ))}
      </div>
      {sum && (
        <p className="dv-hint" data-testid="dienvo-batch-meta">
          {t('dienvo.check.batch_meta', {
            mode: sum.full ? t('dienvo.check.full') : t('dienvo.check.short'),
            scope: sum.scope === 'batch' ? t('dienvo.check.batch_run') : t('dienvo.check.btn'),
            passed: sum.passed,
            total: sum.total,
            errors: sum.errors,
          })}
        </p>
      )}
      <ul className="dv-batch-list">
        {groups.map((g) => {
          const failed = sum?.failed.filter((f) => GROUP_OF[f.step] === g.group) ?? [];
          return (
            <li key={g.group} className="dv-batch-row" data-status={g.status} data-testid={`dienvo-batch-${g.group}`}>
              <span className="dv-batch-name">{groupLabel(g.group)}</span>
              <span className="dv-batch-st">{statusLabel(g.status)}</span>
              {(g.warn.length > 0 || failed.length > 0) && (
                <small className="dv-batch-note">
                  {[...failed.map((f) => stepLabel(f.step)), ...g.warn.map(warnText)].join(' · ')}
                </small>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Bước → nhóm (ngược của `GROUP_STEPS`). */
const GROUP_OF: Readonly<Record<string, BatchGroup>> = Object.fromEntries(BATCH_GROUPS.flatMap((g) => GROUP_STEPS[g].map((s) => [s, g])));
