import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { LAB_MODELS, type LabShow } from '../../../game/dienvo/clipLab';
import { clipNamesOf } from '../../../game/dienvo/library';
import { labModelName } from '../../../game/dienvo/viewer';
import { BLEND_MAX, FOOT_FPS } from '../../../game/dienvo/clipMarks';
import { NumField } from './controls';
import '../shell/clip.css';

/** Giây với 3 số lẻ, dấu phẩy thập phân. */
const sec = (v: number): string => v.toFixed(3).replace('.', ',');
const SHOWS: readonly LabShow[] = ['all', ...LAB_MODELS];
const DEFAULT_BLEND = { dur: 0.3, at: 0 };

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
  const clips = clipNamesOf(owner).map((c) => c.name).filter((c) => c !== st.clip);
  const blend = st.blend;
  const durA = lab.durA();
  const marks = lab.marks();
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
        <div className="dv-clip-row" role="group" aria-label={t('dienvo.anim.dir')}>
          <small>{t('dienvo.anim.dir')}</small>
          <button type="button" className="dv-tl-btn" aria-pressed={st.dir === 1} onClick={() => lab.setDir(1)} data-testid="dienvo-clip-fwd">
            {`▶ ${t('dienvo.anim.fwd')}`}
          </button>
          <button type="button" className="dv-tl-btn" aria-pressed={st.dir === -1} onClick={() => lab.setDir(-1)} data-testid="dienvo-clip-rev">
            {`◀ ${t('dienvo.anim.rev')}`}
          </button>
        </div>
        <label className="dv-clip-row">
          <small>{t('dienvo.anim.blend_to')}</small>
          <select
            value={blend?.clip ?? ''}
            onChange={(e) => lab.setBlend(e.target.value ? { clip: e.target.value, dur: blend?.dur ?? DEFAULT_BLEND.dur, at: blend?.at ?? Math.min(durA, durA * 0.5) } : null)}
            data-testid="dienvo-clip-blend"
          >
            <option value="">{t('dienvo.anim.blend_none')}</option>
            {clips.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        {blend && (
          <>
            <div className="dv-k" data-kind="num" data-testid="dienvo-clip-blend-dur">
              <NumField
                spec={{ v: DEFAULT_BLEND.dur, min: 0, max: BLEND_MAX, step: 0.05, unit: 's' }}
                value={blend.dur}
                onEdit={(d) => lab.setBlend({ ...blend, dur: d })}
                onCommit={() => undefined}
                label={t('dienvo.anim.blend_dur')}
                id="dv-clip-blend-dur"
              />
            </div>
            <div className="dv-k" data-kind="num" data-testid="dienvo-clip-blend-at">
              <NumField
                spec={{ v: 0, min: 0, max: Math.max(0.05, durA), step: 1 / FOOT_FPS, unit: 's' }}
                value={blend.at}
                onEdit={(a) => lab.setBlend({ ...blend, at: a })}
                onCommit={() => undefined}
                label={t('dienvo.anim.blend_at')}
                id="dv-clip-blend-at"
              />
            </div>
          </>
        )}
        <div className="dv-clip-row" data-testid="dienvo-clip-marks">
          <small>{t('dienvo.anim.marks')}</small>
          {marks.every((m) => !m.a.length && !m.b.length) ? (
            <span className="dv-hint">{t('dienvo.anim.no_marks')}</span>
          ) : (
            <span className="dv-clip-marks">
              {marks.flatMap((m) =>
                [...m.a, ...m.b].map((k, i) => (
                  <button
                    key={`${m.g}:${i}`}
                    type="button"
                    className="dv-clip-mark"
                    data-kind={k.kind}
                    data-src={k.src}
                    title={`${labModelName(m.g)} · ${t(k.src === 'data' ? 'dienvo.anim.src_data' : 'dienvo.anim.src_infer')}`}
                    onClick={() => lab.seek(k.t)}
                    data-testid={`dienvo-clip-mark-${k.kind}`}
                  >
                    {`${labModelName(m.g)} ${k.kind === 'hit' ? '◆' : `○${t(`dienvo.anim.side_s.${k.side ?? 'L'}`)}`} ${sec(k.t)}`}
                  </button>
                )),
              )}
            </span>
          )}
        </div>
        <p className="dv-hint">{t('dienvo.anim.marks_note')}</p>
      </div>
    </section>
  );
}
