import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { FLAGS } from '../../../base/flags';
import { DV_FIELDS, onReplayStage, type DvField } from '../../../game/dienvo/field';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { findItem, type DvLibrary } from '../../../game/dienvo/library';
import type { DvSel } from '../../../game/dienvo/selection';

/** Tên đối tượng đang soi: nhãn mục Thư viện nếu có, không thì theo loại (đọc được, không phải id khi có chuỗi). */
export function selName(s: DvSel, lib?: DvLibrary): string {
  const it = lib ? findItem(lib, s.kind, s.id, s.owner) : null;
  if (it) return it.label;
  switch (s.kind) {
    case 'skill':
      return t(`skill.${s.id}.name`);
    case 'char':
      return t(`dienvo.path.${s.id === 'tuyet_thuc' ? 'tuyet_thuc' : 'kiem_tu'}`);
    case 'monster':
    case 'boss':
      return s.id.includes(':') ? s.id : t(`mon.${s.id}`);
    default:
      return s.id;
  }
}

/** Nhãn loại đối tượng (khóa `dienvo.soi.kind.*`). */
export const kindLabel = (k: DvSel['kind']): string => t(`dienvo.soi.kind.${k}`);

/**
 * Hàng nút ở mép trên ô sân (DV2-0c): chế độ sân Soi · Phát lại · Chơi tay · Biển Quái (Chơi tay/Biển Quái là sân khấu khác loại: tải lại trang),
 * và ở Soi: đối tượng đang soi, số hình nộm 1–3, ghi chú (vật phẩm sắp có, chưa chọn gì, lỗi dựng).
 */
export function FieldBar({ ctx }: { ctx: DienVoCtx }) {
  const [, bump] = useState(0);
  useEffect(() => ctx.field.onChange(() => bump((n) => n + 1)), [ctx]);
  useEffect(() => ctx.viewer?.onChange(() => bump((n) => n + 1)), [ctx]);
  const cur = ctx.field.mode;
  const v = cur === 'soi' ? ctx.viewer : null;
  const pick = (f: DvField): void => ctx.field.set(f, ctx.viewer?.sel ?? null);
  // `?dienvo=gm`: sân khấu phát trận của server, chỉ có Phát lại
  const fields = FLAGS.dienvoGm ? (['replay'] as const) : DV_FIELDS;
  return (
    <div className="dv-fieldbar" data-testid="dienvo-fieldbar">
      <nav className="dv-fields" role="tablist" aria-label={t('dienvo.field.label')}>
        {fields.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            className="dv-field"
            aria-selected={cur === f}
            title={onReplayStage(f) === onReplayStage(cur) ? undefined : t('dienvo.field.reload')}
            onClick={() => pick(f)}
            data-testid={`dienvo-field-${f}`}
          >
            {t(`dienvo.field.${f}`)}
          </button>
        ))}
      </nav>
      {v && (
        <div className="dv-soi" data-testid="dienvo-soi" data-kind={v.shown.kind} data-busy={v.busy}>
          <span className="dv-soi-what">
            <small>{kindLabel(v.shown.kind)}</small>
            <b data-testid="dienvo-soi-name">{selName(v.shown, ctx.lib)}</b>
          </span>
          {/* số hình nộm chỉ có nghĩa khi soi chiêu (đòn vào nhiều mục tiêu); clip/nhân vật đứng một mình (DV2-2b) */}
          {v.shown.kind === 'skill' && (
            <span className="dv-soi-dum" role="group" aria-label={t('dienvo.soi.dummies')}>
              <small>{t('dienvo.soi.dummies')}</small>
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" className="dv-field" aria-pressed={v.dummies === n} onClick={() => v.setDummies(n)} data-testid={`dienvo-soi-dum-${n}`}>
                  {n}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
      {v && (v.error || v.note || !v.sel) && (
        <p className="dv-soi-note" role="status" data-testid="dienvo-soi-note">
          {v.error ? v.error : v.note === 'item' ? t('dienvo.soi.item_soon') : v.note === 'scene' ? t('dienvo.soi.scene_note') : t('dienvo.soi.default')}
        </p>
      )}
    </div>
  );
}
