import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { DvFxBench } from '../../../game/dienvo/fxbench';
import { DV_FX_LAYOUTS, DV_FX_QUALITIES, FX_DIST_RANGE, FX_STATE_RANGE, rowStatus, runMarkdown, runVerdict, type FxView } from '../../../game/dienvo/fxbenchData';
import { FX_DRAW_BUDGET, GLARE_LIMIT, fmtPct } from '../../../game/dienvo/fxMeterData';
import { FlagChips, FxMeterBlock, FxStrikeBlock } from './FxMeterPanel';
import { LONG_UYEN_STYLE_KEYS } from '../../../render/weapons/longUyen/sword';
import { BrushButton } from '../../u2/tm';
import { KnobRow } from './controls';
import type { KnobSpec, KnobVal } from './source';

// Bàn thử FX ở Thanh tra mô-đun Chiêu (DV2-3a): timeline phát, bố trí bia, biến trạng thái xem (Kiếm Ý/Ấn, cấp chiêu, fxq, phong cách kiếm,
// xem như FX của người khác), số làm nóng/đỉnh, Chạy hết. Biến trạng thái là của phòng tập (không phải `tunables`): không ghi gì ra ngoài.

// khớp giá trị đầu của `DvFxBench.view` (chấm "đã đổi" so với đây)
const DEF_VIEW: Pick<FxView, 'kiemY' | 'marks' | 'lv' | 'others' | 'pinSim'> = { kiemY: 0, marks: 0, lv: 1, others: false, pinSim: false };

const styleLabel = (k: string): string => t(`idle.set.sword.${k}`);
const qLabel = (q: string): string => t(`dienvo.disp.q_${q}`);

function useBench(fx: DvFxBench): void {
  const [, bump] = useState(0);
  useEffect(() => fx.onChange(() => bump((n) => n + 1)), [fx]);
}

/** Hàng danh sách có nhãn đọc được (EnumField chuẩn hiện chuỗi thô). */
function PickRow({ id, label, value, options, name, onPick, testid }: { id: string; label: string; value: string; options: readonly string[]; name(o: string): string; onPick(v: string): void; testid: string }) {
  return (
    <div className="dv-k" data-kind="enum" data-testid={testid}>
      <label htmlFor={id} className="dv-k-l">
        {label}
      </label>
      <span className="dv-k-c">
        <select id={id} className="dv-k-sel" value={value} onChange={(e) => onPick(e.currentTarget.value)}>
          {options.map((o) => (
            <option key={o} value={o}>
              {name(o)}
            </option>
          ))}
        </select>
      </span>
      <span className="dv-k-end" />
    </div>
  );
}

/** Hàng núm chuẩn cho một biến số/bật-tắt của bàn thử (chấm "đã đổi" so với mặc định, nút đặt lại). */
function ViewRow({ fx, k, spec }: { fx: DvFxBench; k: keyof typeof DEF_VIEW; spec: KnobSpec }) {
  const v = fx.view[k];
  const def = DEF_VIEW[k];
  const set = (x: KnobVal): void => fx.setView(k, (typeof def === 'number' ? Number(x) : Boolean(x)) as never);
  return <KnobRow group="dvfx" k={k} spec={spec} value={v} dirty={v !== def} onEdit={set} onCommit={() => undefined} onReset={() => set(def)} />;
}

function RunTable({ fx }: { fx: DvFxBench }) {
  const rows = fx.report;
  const [copied, setCopied] = useState(false);
  if (!rows.length) return null;
  const v = runVerdict(rows);
  const copy = (): void => {
    void navigator.clipboard?.writeText(runMarkdown(rows)).then(() => setCopied(true));
  };
  return (
    <div className="dv-fx-run" data-testid="dienvo-fx-report" data-ok={v.ok}>
      <p className="dv-hint" role="status">
        {t('dienvo.fx.run_sum', { played: v.played, total: v.total, errors: v.errors })} · {t('dienvo.fxm.run_sum', { measured: v.measured, flagged: v.flagged, warned: v.warned })}
        <BrushButton size="s" variant="ink" onClick={copy} data-testid="dienvo-fx-copy">
          {copied ? t('dienvo.fx.copied') : t('dienvo.fx.copy')}
        </BrushButton>
      </p>
      <div className="dv-fx-tblw">
        <table className="dv-fx-tbl">
          <thead>
            <tr>
              <th>{t('dienvo.fx.col_id')}</th>
              <th>{t('dienvo.fxm.col_thumb')}</th>
              <th>{t('dienvo.fxm.col_lum')}</th>
              <th>{t('dienvo.fxm.col_kf')}</th>
              <th>{t('dienvo.fx.col_draw')}</th>
              <th>{t('dienvo.fxm.col_flags')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const st = rowStatus(r);
              const tip = [
                t('dienvo.fxm.row_tip', { played: r.played ? '✓' : '✗', errors: r.errors.length, mesh: r.mesh, particles: r.particles, kiem: r.kiem, warm: Math.round(r.warmMs), tris: r.tris.toLocaleString('vi-VN'), at: r.at.toFixed(2) }),
                ...r.errors,
              ].join('\n');
              return (
                <tr key={`${r.owner}:${r.id}`} data-ok={st !== 'fail'} data-status={st} title={tip}>
                  <td>
                    <code>{r.id}</code>
                  </td>
                  <td className="dv-fxm-tcell">{r.thumb ? <img className="dv-fxm-tthumb" src={r.thumb} alt="" /> : '·'}</td>
                  <td>
                    {r.samples ? `${fmtPct(r.l235)} / ${fmtPct(r.l250)}` : '–'}
                    {r.samples > 0 && r.b235 >= 0.05 && <small className="dv-fxm-base">{t('dienvo.fxm.base_v', { a: fmtPct(r.b235), b: fmtPct(r.b250) })}</small>}
                  </td>
                  <td>
                    {r.busy}/{r.jobs}/{r.drops}
                  </td>
                  <td>
                    {r.draw0}→{r.draw}
                  </td>
                  <td className="dv-fxm-fcell">
                    {!r.played || r.errors.length ? (
                      <span className="dv-fxm-flag" data-tone="bad">
                        {r.played ? t('dienvo.fxm.flag_err', { n: r.errors.length }) : t('dienvo.fxm.flag_noplay')}
                      </span>
                    ) : null}
                    <FlagChips flags={r.flags} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Bàn thử FX (chỉ khi Soi chiêu; sân khác chỉ hiện gợi ý + Chạy hết). */
export function FxBenchPanel({ ctx }: { ctx: DienVoCtx }) {
  const fx = ctx.fx;
  if (!fx) return null;
  return (
    <>
      <FxBenchBody ctx={ctx} fx={fx} />
      <FxStrikeBlock ctx={ctx} fx={fx} />
    </>
  );
}

function FxBenchBody({ ctx, fx }: { ctx: DienVoCtx; fx: DvFxBench }) {
  useBench(fx);
  const on = fx.active && fx.mode === 'fx';
  const tls = fx.timelines();
  const w = fx.lastWarm;
  return (
    <section className="dv-group dv-fx" data-testid="dienvo-fx" data-on={on} data-running={fx.running}>
      <h4>{t('dienvo.fx.title')}</h4>
      {!on && <p className="dv-hint">{fx.skill ? t('dienvo.fx.hint_mode') : t('dienvo.fx.hint_pick')}</p>}
      {on && tls.length > 0 && (
        <PickRow
          id="dv-fx-tl"
          label={t('dienvo.fx.timeline')}
          value={fx.tlId}
          options={tls}
          name={(o) => (o === tls[0] ? t('dienvo.fx.tl_main', { id: o }) : o)}
          onPick={(id) => void fx.play(id)}
          testid="dienvo-fx-tl"
        />
      )}
      {on && (
        <>
          <PickRow id="dv-fx-layout" label={t('dienvo.fx.layout')} value={fx.opts.layout} options={DV_FX_LAYOUTS} name={(o) => (o === 'arc' ? t('dienvo.fx.layout_arc') : t('dienvo.fx.layout_row'))} onPick={(o) => fx.setOpts({ layout: o as 'row' | 'arc' })} testid="dienvo-fx-layout" />
          <KnobRow
            group="dvfx"
            k="dist"
            spec={{ v: 5, min: FX_DIST_RANGE[0], max: FX_DIST_RANGE[1], step: 0.5, unit: 'm', label: 'dienvo.fx.dist' }}
            value={fx.opts.dist}
            dirty={fx.opts.dist !== 5}
            onEdit={(v) => fx.setOpts({ dist: Number(v) })}
            onCommit={() => undefined}
            onReset={() => fx.setOpts({ dist: 5 })}
          />
        </>
      )}
      <h4 className="dv-fx-sub">{t('dienvo.fx.state')}</h4>
      <ViewRow fx={fx} k="kiemY" spec={{ v: DEF_VIEW.kiemY, min: FX_STATE_RANGE.kiemY[0], max: FX_STATE_RANGE.kiemY[1], step: 1, label: 'dienvo.fx.kiem_y' }} />
      <ViewRow fx={fx} k="marks" spec={{ v: DEF_VIEW.marks, min: FX_STATE_RANGE.marks[0], max: FX_STATE_RANGE.marks[1], step: 1, label: 'dienvo.fx.marks' }} />
      <ViewRow fx={fx} k="lv" spec={{ v: DEF_VIEW.lv, min: FX_STATE_RANGE.lv[0], max: FX_STATE_RANGE.lv[1], step: 1, label: 'dienvo.fx.lv' }} />
      <PickRow id="dv-fx-q" label={t('dienvo.fx.fxq')} value={fx.view.fxq} options={DV_FX_QUALITIES} name={qLabel} onPick={(q) => fx.setView('fxq', q as FxView['fxq'])} testid="dienvo-fx-q" />
      <PickRow id="dv-fx-style" label={t('dienvo.fx.style')} value={fx.view.style} options={LONG_UYEN_STYLE_KEYS} name={styleLabel} onPick={(s) => fx.setView('style', s as FxView['style'])} testid="dienvo-fx-style" />
      <ViewRow fx={fx} k="others" spec={{ v: false, label: 'dienvo.fx.others' }} />
      <ViewRow fx={fx} k="pinSim" spec={{ v: false, label: 'dienvo.fx.pin_sim' }} />
      <p className="dv-hint">{t('dienvo.fx.state_hint')}</p>
      {on && (
        <p className="dv-fx-stat" data-testid="dienvo-fx-stat">
          {w ? t('dienvo.fx.warm', { ms: Math.round(w.ms) }) : t('dienvo.fx.warm_none')} ·{' '}
          {t('dienvo.fx.peak', { draw: fx.peak.draw, mesh: fx.peak.mesh, particles: fx.peak.particles, kiem: fx.peak.kiem })}
        </p>
      )}
      <FxMeterBlock ctx={ctx} fx={fx} on={on} />
      <div className="dv-row">
        <BrushButton size="s" variant="ink" disabled={fx.running || fx.measuring} onClick={() => void fx.runAll(ctx.lib)} data-testid="dienvo-fx-runall">
          {fx.running ? t('dienvo.fx.running', { n: fx.report.length }) : t('dienvo.fx.run_all')}
        </BrushButton>
      </div>
      <RunTable fx={fx} />
      <p className="dv-hint">{t('dienvo.fxm.run_note', { white: fmtPct(GLARE_LIMIT.white), hot: fmtPct(GLARE_LIMIT.hot), draw: FX_DRAW_BUDGET })}</p>
    </section>
  );
}
