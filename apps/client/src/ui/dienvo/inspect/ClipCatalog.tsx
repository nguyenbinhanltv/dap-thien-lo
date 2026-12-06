import { useEffect, useMemo, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { LAB_MODELS, type LabModel } from '../../../game/dienvo/clipLab';
import { CLIP_CATS, CLIP_OWNER, liveCatalog, srcText, useText, type ClipEntry } from '../../../game/dienvo/clipCatalog';
import { labModelName } from '../../../game/dienvo/viewer';
import { sec } from './LabControls';

/**
 * Danh mục clip của một nhân vật (Thanh tra mô-đun Nhân vật): MỌI clip của model đã nạp (bảng clip thật, gộp dữ liệu nguồn / vai trò của
 * `clipCatalog.ts`), theo nhóm như Thư viện; mỗi dòng: tên (bấm để soi), nguồn, độ dài, lặp/một lần, chỗ game dùng, cột ba model
 * (có / không có / có nhưng game không phát). "Phát lần lượt" soi lần lượt mọi clip của nhân vật (`clipTour.ts`).
 */
export function ClipCatalog({ ctx, model, current }: { ctx: DienVoCtx; model: LabModel; current: string }) {
  const lab = ctx.anim.lab;
  const tour = ctx.anim.tour;
  const [g, setG] = useState<LabModel>(model);
  const [, bump] = useState(0);
  useEffect(() => setG(model), [model]);
  useEffect(() => tour.onChange(() => bump((n) => n + 1)), [tour]);
  // bảng clip thật của model đã nạp (chưa nạp: dựng lại từ dữ liệu; `liveCatalog` nhớ theo danh sách tên); hai model kia để điền cột có / không
  const rows = liveCatalog(g, lab.clipsOf(g));
  const others = useMemo(() => LAB_MODELS.map((m) => ({ m, cat: liveCatalog(m, lab.clipsOf(m)) })), [lab, rows]).map(({ m, cat }) => ({
    m,
    names: new Set(cat.filter((e) => !e.unused).map((e) => e.name)),
    all: new Set(cat.map((e) => e.name)),
  }));
  const ts = tour.state;
  const play = (e: ClipEntry): void => void ctx.select('clip', e.name, CLIP_OWNER[g]);
  const runTour = (): void => {
    void tour.start(
      g,
      CLIP_OWNER[g],
      rows.map((r) => r.name),
      { select: (name, owner) => ctx.select('clip', name, owner), lab },
    );
  };
  return (
    <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-clipcat">
      <h4 className="dv-clip-h">{t('dienvo.clipcat.title', { n: rows.length })}</h4>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.anim.models')}>
        <small>{t('dienvo.clipcat.char')}</small>
        {LAB_MODELS.map((m) => (
          <button
            key={m}
            type="button"
            className="dv-tl-btn"
            aria-pressed={g === m}
            onClick={() => setG(m)}
            data-testid={`dienvo-clipcat-g-${m}`}
          >
            {labModelName(m)}
          </button>
        ))}
      </div>
      <div className="dv-clip-row">
        {ts.running ? (
          <>
            <button type="button" className="dv-tl-btn" onClick={() => tour.stop()} data-testid="dienvo-clipcat-tour-stop">
              {t('dienvo.clipcat.tour_stop')}
            </button>
            <span className="dv-mon-prog">{t('dienvo.clipcat.tour_at', { i: ts.i + 1, n: ts.n, clip: ts.clip })}</span>
          </>
        ) : (
          <>
            <button type="button" className="dv-tl-btn" onClick={runTour} data-testid="dienvo-clipcat-tour">
              {t('dienvo.clipcat.tour', { name: labModelName(g) })}
            </button>
            {ts.steps.length > 0 && ts.model === g && (
              <span className="dv-mon-prog">
                {t('dienvo.clipcat.tour_done', { n: ts.steps.filter((s) => s.played).length, all: ts.steps.length })}
              </span>
            )}
          </>
        )}
      </div>
      <p className="dv-hint">{t('dienvo.clipcat.legend')}</p>
      {CLIP_CATS.map((cat) => {
        const list = rows.filter((r) => r.cat === cat);
        if (!list.length) return null;
        return (
          <div key={cat} className="dv-cc-grp" data-cat={cat}>
            <h5 className="dv-cc-gh">
              {t(`dienvo.clipcat.cat.${cat}`)} <span>{list.length}</span>
            </h5>
            <ul className="dv-cc-list">
              {list.map((e) => (
                <li
                  key={e.name}
                  className="dv-cc-row"
                  data-unused={e.unused}
                  data-fb={e.fallbackOnly}
                  aria-current={e.name === current}
                  data-testid={`dienvo-clipcat-row-${e.name}`}
                >
                  <button type="button" className="dv-cc-name" onClick={() => play(e)} title={t('dienvo.clipcat.play_one')}>
                    {e.name}
                  </button>
                  <span className="dv-cc-meta">
                    {srcText(e)} · {sec(e.dur)} s · {t(e.loop ? 'dienvo.clipcat.loop' : 'dienvo.clipcat.once')}
                    {e.unused ? ` · ${t('dienvo.clipcat.unused')}` : e.fallbackOnly ? ` · ${t('dienvo.clipcat.fb_only')}` : ''}
                  </span>
                  <span className="dv-cc-has">
                    {others.map((o) => (
                      <i key={o.m} data-has={o.names.has(e.name) ? 'yes' : o.all.has(e.name) ? 'idle' : 'no'} title={labModelName(o.m)}>
                        {o.m === 'lt' ? 'LT' : o.m === 'f' ? t('dienvo.clipcat.short_f') : t('dienvo.clipcat.short_m')}
                      </i>
                    ))}
                  </span>
                  {e.uses.length > 0 && <small className="dv-cc-uses">{e.uses.map(useText).join(' · ')}</small>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
