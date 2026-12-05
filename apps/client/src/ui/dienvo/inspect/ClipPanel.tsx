import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { LAB_MODELS, type LabShow } from '../../../game/dienvo/clipLab';
import { clipNamesOf } from '../../../game/dienvo/library';
import { labModelName } from '../../../game/dienvo/viewer';
import { LabControls, sec } from './LabControls';
import '../shell/clip.css';

const SHOWS: readonly LabShow[] = ['all', ...LAB_MODELS];

/**
 * Mục Clip của Thanh tra mô-đun Nhân vật (DV2-2a): khi Soi một clip, chọn hiện cả ba model hay một, hòa sang clip B (thời gian hòa + mốc bắt đầu),
 * chiều phát (xuôi/ngược), trạng thái từng model và danh sách mốc TRÚNG (dữ liệu) / CHẠM ĐẤT (suy) bấm để tua. Logic ở game/dienvo/clipLab.ts.
 */
export function ClipPanel({ ctx }: { ctx: DienVoCtx }) {
  const v = ctx.viewer;
  const lab = ctx.anim.lab;
  const [, bump] = useState(0);
  useEffect(() => {
    const f = (): void => bump((n) => n + 1);
    const offs = [v?.onChange(f), lab.onChange(f)];
    // trạng thái nạp model + mốc hiện muộn: làm mới nhẹ
    const id = window.setInterval(f, 300);
    return () => {
      window.clearInterval(id);
      for (const o of offs) o?.();
    };
  }, [v, lab]);
  if (!v?.active || v.shown.kind !== 'clip') {
    return v?.active ? (
      <p className="dv-hint" data-testid="dienvo-clip-hint">
        {t('dienvo.anim.pick_hint')}
      </p>
    ) : null;
  }
  const st = lab.state();
  const owner = v.shown.owner === 'tuyet_thuc' ? 'tuyet_thuc' : 'kiem_tu';
  const clips = clipNamesOf(owner).map((c) => c.name);
  const blend = st.blend;
  return (
    <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-clip">
      <h4 className="dv-clip-h">{t('dienvo.anim.lab_title')}</h4>
      <div className="dv-panel dv-clip">
        <div className="dv-clip-row" role="group" aria-label={t('dienvo.anim.models')}>
          <small>{t('dienvo.anim.models')}</small>
          {SHOWS.map((s) => (
            <button key={s} type="button" className="dv-tl-btn" aria-pressed={st.show === s} onClick={() => lab.setShow(s)} data-testid={`dienvo-clip-show-${s}`}>
              {s === 'all' ? t('dienvo.anim.all3') : labModelName(s)}
            </button>
          ))}
        </div>
        <ul className="dv-clip-models" data-testid="dienvo-clip-models">
          {st.models.map((m) => (
            <li key={m.g} data-ready={m.ready} data-has={m.hasA}>
              <b>{labModelName(m.g)}</b>
              <span>
                {!m.ready
                  ? t('dienvo.anim.loading')
                  : !m.hasA
                    ? t('dienvo.anim.no_clip')
                    : t('dienvo.anim.at', { t: sec(m.tA), dur: sec(m.durA) }) + (blend && m.hasB ? ` · ${t('dienvo.anim.weight', { w: m.w.toFixed(2).replace('.', ',') })}` : '')}
              </span>
            </li>
          ))}
        </ul>
        <LabControls lab={lab} clips={clips} name={labModelName} tid="clip" noMarks={t('dienvo.anim.no_marks')} />
        <p className="dv-hint">{t('dienvo.anim.marks_note')}</p>
      </div>
    </section>
  );
}
