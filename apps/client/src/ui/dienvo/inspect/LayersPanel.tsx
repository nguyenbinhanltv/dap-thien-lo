import { useEffect, useState, useSyncExternalStore } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { LayerWho } from '../../../game/dienvo/layerCtl';
import { DRAW_KINDS } from '../../../game/dienvo/debugDraw';
import { labModelName } from '../../../game/dienvo/viewer';
import { JadeSwitch } from '../../u2/tm';
import { knobFocus } from './focus';
import { openBlock } from './InspectBody';
import './layers.css';

/** Số với 2 số lẻ, dấu phẩy thập phân. */
const n2 = (v: number): string => v.toFixed(2).replace('.', ',');
const n1 = (v: number): string => v.toFixed(1).replace('.', ',');

/** Làm mới số đọc ~10 lần/giây khi mục đang hiện. */
function useTicker(ms = 100): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => bump((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}

const whoName = (w: LayerWho): string => (w === 'me' ? t('dienvo.layer.who_me') : labModelName(w));

/**
 * Mục "Lớp xử lý" của Thanh tra mô-đun Nhân vật (DV2-2b): mỗi lớp sau mixer một hàng theo đúng thứ tự áp: công tắc bật/tắt (qua sổ núm, có hoàn
 * tác), thanh trọng số đang áp (động, ~10 Hz) + độ lớn; bấm tên lớp thì mục Núm lọc đúng nhóm `anim.*` của lớp đó. Logic: game/dienvo/layerCtl.ts.
 */
export function LayersPanel({ ctx }: { ctx: DienVoCtx }) {
  useTicker();
  const L = ctx.layers;
  const focus = useSyncExternalStore(knobFocus.on, knobFocus.get, knobFocus.get);
  const rows = L.list();
  const subj = L.subject();
  const views = L.views();
  const lab = ctx.anim.lab;
  const clip = ctx.viewer?.active && ctx.viewer.shown.kind === 'clip';
  const pick = (id: (typeof rows)[number]): void => {
    if (focus?.layer === id.id) {
      knobFocus.set(null);
      return;
    }
    knobFocus.set({ layer: id.id, items: id.knobs });
    openBlock('knobs');
    window.setTimeout(() => document.querySelector('[data-testid="dienvo-ib-knobs"]')?.scrollIntoView({ block: 'nearest' }), 0);
  };
  return (
    <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-layers">
      <h4 className="dv-clip-h">{t('dienvo.layer.title')}</h4>
      <div className="dv-panel dv-lay">
        <div className="dv-clip-row" role="group" aria-label={t('dienvo.layer.who')}>
          <small>{t('dienvo.layer.who')}</small>
          <button type="button" className="dv-tl-btn" aria-pressed={L.who === null} onClick={() => (L.who = null)} data-testid="dienvo-layer-who-auto">
            {t('dienvo.layer.who_auto')}
          </button>
          {views.map((r) => (
            <button key={r.who} type="button" className="dv-tl-btn" aria-pressed={L.who === r.who} onClick={() => (L.who = r.who)} data-testid={`dienvo-layer-who-${r.who}`}>
              {whoName(r.who)}
            </button>
          ))}
        </div>
        <p className="dv-hint" data-testid="dienvo-layer-subject">
          {subj ? t('dienvo.layer.reading', { name: whoName(subj.who) }) : t('dienvo.layer.no_subject')}
        </p>
        {clip && (
          <label className="dv-clip-row dv-lay-drive">
            <small>{t('dienvo.layer.drive')}</small>
            <JadeSwitch checked={!!lab.drive} onChange={(e) => lab.setDrive(e.currentTarget.checked)} data-testid="dienvo-layer-drive" />
            <span className="dv-hint">{t('dienvo.layer.drive_hint')}</span>
          </label>
        )}
        <ol className="dv-lay-list" data-testid="dienvo-layer-list">
          {rows.map((r) => (
            <li key={r.id} className="dv-lay-row" data-layer={r.id} data-on={r.on} data-focus={focus?.layer === r.id} data-testid="dienvo-layer-row">
              <JadeSwitch
                checked={r.on}
                onChange={(e) => L.set(r.id, e.currentTarget.checked)}
                aria-label={t('dienvo.layer.toggle', { name: t(`dienvo.knob.layers.${r.id}`) })}
                data-testid={`dienvo-layer-on-${r.id}`}
              />
              <button
                type="button"
                className="dv-lay-name"
                onClick={() => pick(r)}
                title={t(`dienvo.layer.hint.${r.id}`)}
                aria-pressed={focus?.layer === r.id}
                data-testid={`dienvo-layer-name-${r.id}`}
              >
                {t(`dienvo.knob.layers.${r.id}`)}
              </button>
              <span className="dv-lay-bar" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={r.w} aria-label={t('dienvo.layer.weight')}>
                <i style={{ width: `${Math.round(r.w * 100)}%` }} />
              </span>
              <span className="dv-lay-w" data-testid={`dienvo-layer-w-${r.id}`}>
                {`w ${n2(r.w)}`}
              </span>
              <small className="dv-lay-v">{r.on ? `${n1(r.v)} ${r.unit}` : t('dienvo.layer.off')}</small>
            </li>
          ))}
        </ol>
        <div className="dv-clip-row">
          <button type="button" className="dv-tl-btn" disabled={rows.every((r) => r.on)} onClick={() => L.allOn()} data-testid="dienvo-layer-allon">
            {t('dienvo.layer.all_on')}
          </button>
          <span className="dv-hint">{t('dienvo.layer.note')}</span>
        </div>
      </div>
      <DebugDrawBlock ctx={ctx} />
    </section>
  );
}

/** Lớp vẽ kiểm tra (DV2-2b): bật/tắt từng loại; draw call của lớp vẽ không tính vào số đo của game. */
function DebugDrawBlock({ ctx }: { ctx: DienVoCtx }) {
  const d = ctx.debugDraw;
  const st = d.stats();
  return (
    <>
      <h4 className="dv-clip-h">{t('dienvo.draw.title')}</h4>
      <div className="dv-panel dv-lay" data-testid="dienvo-draw">
        <div className="dv-lay-kinds" role="group" aria-label={t('dienvo.draw.title')}>
          {DRAW_KINDS.map((k) => (
            <button key={k} type="button" className="dv-tl-btn dv-lay-kind" data-kind={k} aria-pressed={d.on[k]} onClick={() => d.set(k, !d.on[k])} data-testid={`dienvo-draw-${k}`}>
              <i aria-hidden="true" />
              {t(`dienvo.draw.${k}`)}
            </button>
          ))}
        </div>
        <div className="dv-clip-row">
          <button type="button" className="dv-tl-btn" onClick={() => d.set('all', !d.any)} data-testid="dienvo-draw-all">
            {d.any ? t('dienvo.draw.none') : t('dienvo.draw.all')}
          </button>
          <button type="button" className="dv-tl-btn" onClick={() => d.clearSteps()} data-testid="dienvo-draw-clear">
            {t('dienvo.draw.clear_steps')}
          </button>
          <small className="dv-hint" data-testid="dienvo-draw-stats">
            {t('dienvo.draw.stats', { n: st.segs, d: st.draws })}
          </small>
        </div>
      </div>
    </>
  );
}
