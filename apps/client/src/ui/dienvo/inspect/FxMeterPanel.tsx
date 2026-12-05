import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { DvFxBench, FxMeasureRun } from '../../../game/dienvo/fxbench';
import { GLARE_LIMIT, curve, flagSevere, fmtPct, sampleStats, type FxFlag, type FxMeasure, type MeterRegion } from '../../../game/dienvo/fxMeterData';
import { fmtNum } from '../../../game/dienvo/probe';
import { StrikeBlock } from './MonAttackPanel';
import { DvIco } from '../shell/Deco';

// Đo FX theo thời gian ở Thanh tra mô-đun Chiêu (DV2-3c, concept dv2-2 "Brightness"): một lần phát → đồ thị % điểm chói ≥ 235 / ≥ 250 theo giây (đường
// ngưỡng nét đứt, chấm ở đỉnh), chip tb/p95/max, pool `KF`, draw/tam giác, ảnh khoảnh khắc chói nhất, cờ. Mục "Đòn quái": nút Đánh của mô-đun Quái
// (vạch báo + vùng sát thương thật) ngay trong mô-đun Chiêu, kèm đo. Logic ở game/dienvo/fxMeter.ts + fxbench.ts (`__dienvo.fx.measure`, `.measureStrike`).

const W = 300;
const H = 46;

/** Nhãn cờ (khóa literal để quét khóa i18n tĩnh). */
export const flagLabel = (f: FxFlag): string =>
  f === 'glare' ? t('dienvo.fxm.flag_glare') : f === 'hot' ? t('dienvo.fxm.flag_hot') : f === 'drop' ? t('dienvo.fxm.flag_drop') : f === 'draw' ? t('dienvo.fxm.flag_draw') : t('dienvo.fxm.flag_noread');

/** Chip cờ của một lần đo/dòng bảng (rỗng = "đạt"). */
export function FlagChips({ flags }: { flags: readonly FxFlag[] }) {
  if (!flags.length) return <span className="dv-fxm-flag" data-tone="ok">{t('dienvo.fxm.flag_none')}</span>;
  return (
    <>
      {flags.map((f) => (
        <span key={f} className="dv-fxm-flag" data-tone={flagSevere(f) ? 'bad' : 'warn'} data-flag={f}>
          {flagLabel(f)}
        </span>
      ))}
    </>
  );
}

/** Đồ thị nhỏ một kênh chói theo giây: vùng tô + đường, ngưỡng cờ nét đứt, chấm ở đỉnh. */
export function LumCurve({ m, k, limit }: { m: FxMeasure; k: 'l235' | 'l250'; limit: number }) {
  const pts = curve(m.samples, k);
  const tEnd = Math.max(0.5, m.samples.length ? m.samples[m.samples.length - 1]!.t : 0.5);
  const top = Math.max(limit * 1.25, ...pts.map((p) => p[1] * 1.1), 0.01);
  const x = (s: number): number => (Math.max(0, s) / tEnd) * W;
  const y = (v: number): number => H - 2 - (v / top) * (H - 4);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  const area = pts.length ? `${line}L${x(pts[pts.length - 1]![0]).toFixed(1)},${H - 2}L${x(pts[0]![0]).toFixed(1)},${H - 2}Z` : '';
  let pk = -1;
  for (let i = 0; i < pts.length; i++) if (pk < 0 || pts[i]![1] > pts[pk]![1]) pk = i;
  const over = pk >= 0 && pts[pk]![1] > limit;
  return (
    <svg className="dv-pr-chart dv-fxm-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('dienvo.fxm.chart', { k: k === 'l235' ? '235' : '250' })} data-testid={`dienvo-fxm-chart-${k}`}>
      <line className="dv-pr-axis" x1="0" y1={H - 2} x2={W} y2={H - 2} />
      <line className="dv-fxm-limit" x1="0" y1={y(limit)} x2={W} y2={y(limit)} />
      {area && <path className="dv-fxm-area" d={area} />}
      {line && <path className="dv-pr-b" d={line} />}
      {pk >= 0 && <circle className="dv-fxm-peak" data-over={over} cx={x(pts[pk]![0])} cy={y(pts[pk]![1])} r="2.6" />}
    </svg>
  );
}

/** Một kênh: tên + ngưỡng, đồ thị, chip tb/p95/max/đỉnh. */
function LumRow({ m, k }: { m: FxMeasure; k: 'l235' | 'l250' }) {
  const s = sampleStats(m.samples, k);
  const limit = k === 'l235' ? GLARE_LIMIT.hot : GLARE_LIMIT.white;
  return (
    <div className="dv-fxm-row" data-testid={`dienvo-fxm-${k}`} data-peak={m.peak[k].toFixed(3)}>
      <span className="dv-fxm-name">
        {k === 'l235' ? t('dienvo.fxm.l235') : t('dienvo.fxm.l250')}
        <small>{t('dienvo.fxm.limit', { v: fmtPct(limit) })}</small>
      </span>
      <LumCurve m={m} k={k} limit={limit} />
      <span className="dv-fxm-chips">
        <span>{t('dienvo.fxm.mean', { v: fmtPct(s.mean) })}</span>
        <span>{t('dienvo.fxm.p95', { v: fmtPct(s.p95) })}</span>
        <b data-over={s.max > limit}>{t('dienvo.fxm.max', { v: fmtPct(s.max) })}</b>
      </span>
    </div>
  );
}

/** Kết quả một lần đo: hai đồ thị chói, dòng pool/draw/đường đọc, ảnh chói nhất + cờ. */
export function MeasureView({ m }: { m: FxMeasureRun }) {
  const p = m.peak;
  return (
    <div className="dv-fxm-res" data-testid="dienvo-fxm-result" data-n={m.samples.length} data-path={m.path} data-kind={m.kind}>
      <p className="dv-hint">
        <code>{m.id}</code> · {t('dienvo.fxm.samples', { n: m.samples.length, ms: fmtNum(m.readMs), path: m.path === 'sync' ? t('dienvo.fxm.path_sync') : m.path === 'bitmap' ? t('dienvo.fxm.path_bitmap') : t('dienvo.fxm.path_none') })}
      </p>
      {m.samples.length > 0 ? (
        <>
          <LumRow m={m} k="l235" />
          <LumRow m={m} k="l250" />
        </>
      ) : (
        <p className="dv-mon-warn">{t('dienvo.fxm.no_read')}</p>
      )}
      <div className="dv-fxm-sum">
        {m.thumb && <img className="dv-fxm-thumb" src={m.thumb} alt={t('dienvo.fxm.thumb_alt', { s: p.at.toFixed(2) })} data-testid="dienvo-fxm-thumb" />}
        <dl className="dv-mon-size">
          <dt>{t('dienvo.fxm.peak_at')}</dt>
          <dd>{`${p.at.toFixed(2).replace('.', ',')} s`}</dd>
          <dt>{t('dienvo.fxm.base')}</dt>
          <dd data-testid="dienvo-fxm-base">{t('dienvo.fxm.base_v', { a: fmtPct(p.b235), b: fmtPct(p.b250) })}</dd>
          <dt>{t('dienvo.fxm.pool')}</dt>
          <dd data-tone={p.drops > 0 ? 'warn' : 'ok'} data-testid="dienvo-fxm-pool">
            {t('dienvo.fxm.pool_v', { busy: p.busy, jobs: p.jobs, drops: p.drops })}
          </dd>
          <dt>{t('dienvo.fxm.draw')}</dt>
          <dd>{t('dienvo.fxm.draw_v', { a: p.draw0, b: p.draw })}</dd>
          <dt>{t('dienvo.fxm.tris')}</dt>
          <dd>{p.tris.toLocaleString('vi-VN')}</dd>
        </dl>
      </div>
      <p className="dv-fxm-flags" data-testid="dienvo-fxm-flags">
        <FlagChips flags={m.flags} />
      </p>
    </div>
  );
}

function useBench(fx: DvFxBench): void {
  const [, bump] = useState(0);
  useEffect(() => fx.onChange(() => bump((n) => n + 1)), [fx]);
}

/** Mục "Đo FX" của bàn thử: nút đo một lần phát, vùng đo, kết quả lần đo gần nhất. */
export function FxMeterBlock({ ctx, fx, on }: { ctx: DienVoCtx; fx: DvFxBench; on: boolean }) {
  useBench(fx);
  const meter = ctx.fxMeter;
  const [region, setRegion] = useState<MeterRegion>(meter.region);
  const pick = (r: MeterRegion): void => {
    meter.region = r;
    setRegion(r);
  };
  const m = fx.lastMeasure;
  return (
    <div className="dv-fxm" data-testid="dienvo-fxm" data-busy={fx.measuring}>
      <h4 className="dv-fx-sub">
        <DvIco name="probe" size={14} /> {t('dienvo.fxm.title')}
      </h4>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.fxm.region')}>
        <small>{t('dienvo.fxm.region')}</small>
        {(['cell', 'full'] as const).map((r) => (
          <button key={r} type="button" className="dv-tl-btn" aria-pressed={region === r} onClick={() => pick(r)} data-testid={`dienvo-fxm-region-${r}`}>
            {r === 'cell' ? t('dienvo.fxm.region_cell') : t('dienvo.fxm.region_full')}
          </button>
        ))}
      </div>
      <div className="dv-clip-row">
        <button type="button" className="dv-tl-btn" disabled={!on || fx.measuring || fx.running} onClick={() => void fx.measure()} data-testid="dienvo-fxm-run">
          {fx.measuring ? t('dienvo.fxm.running') : t('dienvo.fxm.run')}
        </button>
      </div>
      {m && m.kind === 'fx' ? <MeasureView m={m} /> : <p className="dv-hint">{t('dienvo.fxm.hint')}</p>}
    </div>
  );
}

/**
 * Mục "Đòn quái" ở mô-đun Chiêu (DV2-3c): game chỉ có một loại FX của địch là vạch báo `vfx.hazard` của sân khấu chơi tay (timeline `mon_warn*`/`mon_boom*`
 * không còn được gọi ở game idle); vùng sát thương thật đè lên nó đã có ở nút "Đánh" của mô-đun Quái (DV2-4b). Ở đây chỉ nối: soi quái thì dùng lại đúng khối
 * Đánh đó + đo; chưa soi quái thì một nút soi Ải Chủ mẫu có đặc chiêu rồi quay về mô-đun Chiêu.
 */
export function FxStrikeBlock({ ctx, fx }: { ctx: DienVoCtx; fx: DvFxBench }) {
  useBench(fx);
  const v = ctx.viewer;
  const [busy, setBusy] = useState(false);
  const [, bump] = useState(0);
  // Soi dựng quái + nút Đánh chạy theo khung: làm mới như Thanh tra mô-đun Quái (sự kiện của Soi + nhịp nhẹ 300 ms), nhưng nhịp chỉ vẽ lại khi trạng thái đổi
  // hoặc đòn đang chạy (không có gì đổi thì không dựng lại khối)
  useEffect(() => {
    const f = (): void => bump((n) => n + 1);
    let last = '';
    const tick = (): void => {
      const s = v?.monStrike;
      const k = s?.running ? String(performance.now()) : `${s ? 'i' : 'n'}${v?.busy ? 'b' : ''}`;
      if (k !== last) {
        last = k;
        f();
      }
    };
    const off = v?.onChange(f);
    const id = window.setInterval(tick, 300);
    return () => {
      window.clearInterval(id);
      off?.();
    };
  }, [v]);
  if (!v) return null;
  const s = v.monStrike;
  const pickBoss = async (): Promise<void> => {
    setBusy(true);
    try {
      const sel = await v.sample('boss');
      await ctx.select(sel.kind, sel.id, sel.owner);
      // chọn quái đưa vỏ sang mô-đun Quái: quay lại mô-đun Chiêu, chờ Soi dựng xong
      ctx.shell.setMod('skill');
      for (let i = 0; i < 200 && (v.busy || !v.monStrike); i++) await new Promise((r) => window.setTimeout(r, 50));
    } finally {
      setBusy(false);
    }
  };
  const m = fx.lastMeasure;
  return (
    <section className="dv-group dv-fxm-strike" data-testid="dienvo-fxm-strike" data-on={!!s}>
      <h4>
        <DvIco name="sword" size={14} /> {t('dienvo.fxm.strike_title')}
      </h4>
      <p className="dv-hint">{t('dienvo.fxm.strike_note')}</p>
      {s ? (
        <>
          <StrikeBlock v={v} />
          <div className="dv-clip-row">
            <button type="button" className="dv-tl-btn" disabled={fx.measuring || fx.running || s.running} onClick={() => void fx.measureStrike()} data-testid="dienvo-fxm-strike-run">
              {fx.measuring ? t('dienvo.fxm.running') : t('dienvo.fxm.strike_run')}
            </button>
          </div>
          {m && m.kind === 'strike' && <MeasureView m={m} />}
        </>
      ) : (
        <div className="dv-clip-row">
          <button type="button" className="dv-tl-btn" disabled={busy} onClick={() => void pickBoss()} data-testid="dienvo-fxm-strike-pick">
            {t('dienvo.fxm.strike_pick')}
          </button>
        </div>
      )}
    </section>
  );
}
