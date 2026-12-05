import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { DvFxBench } from '../../../game/dienvo/fxbench';
import { DV_FX_LAYOUTS, DV_FX_QUALITIES, FX_DIST_RANGE, FX_STATE_RANGE, runMarkdown, runVerdict, type FxView } from '../../../game/dienvo/fxbenchData';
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
        {t('dienvo.fx.run_sum', { played: v.played, total: v.total, errors: v.errors })}
        <BrushButton size="s" variant="ink" onClick={copy} data-testid="dienvo-fx-copy">
          {copied ? t('dienvo.fx.copied') : t('dienvo.fx.copy')}
        </BrushButton>
      </p>
      <div className="dv-fx-tblw">
        <table className="dv-fx-tbl">
          <thead>
            <tr>
              <th>{t('dienvo.fx.col_id')}</th>
              <th>{t('dienvo.fx.col_played')}</th>
              <th>{t('dienvo.fx.col_err')}</th>
              <th>{t('dienvo.fx.col_draw')}</th>
              <th>{t('dienvo.fx.col_pool')}</th>
              <th>{t('dienvo.fx.col_warm')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.owner}:${r.id}`} data-ok={r.played && !r.errors.length} title={r.errors.join('\n') || undefined}>
                <td>
                  <code>{r.id}</code>
                </td>
                <td>{r.played ? '✓' : '✗'}</td>
                <td>{r.errors.length}</td>
                <td>{r.draw}</td>
                <td>
                  {r.mesh}/{r.particles}/{r.kiem}
                </td>
                <td>{r.warmMs ? Math.round(r.warmMs) : '·'}</td>
              </tr>
            ))}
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
  return <FxBenchBody ctx={ctx} fx={fx} />;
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
      <div className="dv-row">
        <BrushButton size="s" variant="ink" disabled={fx.running} onClick={() => void fx.runAll(ctx.lib)} data-testid="dienvo-fx-runall">
          {fx.running ? t('dienvo.fx.running', { n: fx.report.length }) : t('dienvo.fx.run_all')}
        </BrushButton>
      </div>
      <RunTable fx={fx} />
    </section>
  );
}
