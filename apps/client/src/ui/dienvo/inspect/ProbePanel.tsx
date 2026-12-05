import { useEffect, useMemo, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../../u2/tm';
import { downsample, fmtNum, type Probe, type ProbeRun, type Stats } from '../../../game/dienvo/probe';

/** Số điểm tối đa mỗi đường của đồ thị (max theo ô: giữ đỉnh giật khung). */
const PTS = 120;
const W = 300;
const H = 44;

/** Đường SVG (`d`) của một dãy trên khung w × h; mẫu NaN (kênh thưa, DV2-2c) ngắt nét. */
export function linePath(xs: readonly number[], lo: number, hi: number, w = W, h = H): string {
  if (!xs.length) return '';
  const dx = xs.length > 1 ? w / (xs.length - 1) : 0;
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i]!;
    if (!Number.isFinite(v)) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${(i * dx).toFixed(1)},${(h - 2 - ((v - lo) / (hi - lo)) * (h - 4)).toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Khoảng trục dọc của cả hai lần chạy (min → max, nới 10% hai đầu; dãy phẳng thì nới ±1) để thấy rõ dao động nhỏ. Bỏ mẫu NaN. */
export function yRange(xs: readonly number[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of xs) {
    if (!Number.isFinite(v)) continue;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  if (lo === Infinity) return [0, 1];
  const pad = hi - lo > 1e-6 ? (hi - lo) * 0.1 : 1;
  return [lo - pad, hi + pad];
}

/** Đồ thị nhỏ A/B của một kênh (SVG, chỉ vẽ lại khi lần chạy đổi). A nét mực, B nét ngọc; trục dọc chung min → max của cả hai lần. */
export function ProbeChart({ name, a, b }: { name: string; a: ProbeRun | null; b: ProbeRun | null }) {
  const pa = useMemo(() => (a?.data[name] ? downsample(a.data[name]!, PTS) : []), [a, name]);
  const pb = useMemo(() => (b?.data[name] ? downsample(b.data[name]!, PTS) : []), [b, name]);
  const [lo, hi] = yRange([...pa, ...pb]);
  return (
    <svg className="dv-pr-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('dienvo.inspect.probe_chart', { name })} data-testid="dienvo-probe-chart">
      <line className="dv-pr-axis" x1="0" y1={H - 2} x2={W} y2={H - 2} />
      {pa.length > 0 && <path className="dv-pr-a" d={linePath(pa, lo, hi)} />}
      {pb.length > 0 && <path className="dv-pr-b" d={linePath(pb, lo, hi)} />}
    </svg>
  );
}

/** Ô tb/p95/max; lần chạy không có mẫu nào của kênh (kênh thưa `loco.*` ngoài phòng di chuyển) thì gạch. */
const cells = (s: Stats | null) => (s && s.n ? [fmtNum(s.mean), fmtNum(s.p95), fmtNum(s.max)] : ['–', '–', '–']);

/** Chép văn bản; trình duyệt chặn clipboard thì trả false (bảng hiện ô để tự chép). */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Mục Số đo của Thanh tra (DV2-1b): đo 1 s hoặc bắt đầu/dừng tay, A = lần trước (hoặc đã ghim), B = lần mới nhất; bảng tb/p95/max và
 * đồ thị nhỏ từng kênh; chép CSV / bảng markdown. Logic ở game/dienvo/probe.ts (`__dienvo.probe`).
 */
export function ProbePanel({ probe }: { probe: Probe }) {
  const [, bump] = useState(0);
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState('');
  useEffect(() => probe.on(() => bump((n) => n + 1)), [probe]);
  // đang đo: cập nhật số khung 4 lần/giây (không vẽ lại mỗi khung)
  useEffect(() => {
    if (!probe.running) return;
    const id = window.setInterval(() => bump((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [probe, probe.running]);
  const sum = probe.summary();
  const has = !!(probe.a || probe.b);
  const out = (text: string): void => {
    void copy(text).then((ok) => {
      setMsg(ok ? t('dienvo.inspect.copied') : t('dienvo.share.manual'));
      setManual(ok ? '' : text);
      window.setTimeout(() => setMsg(''), 2500);
    });
  };
  return (
    <div className="dv-probe" data-testid="dienvo-probe" data-running={probe.running}>
      <div className="dv-row dv-tools">
        <BrushButton size="s" variant="text" disabled={probe.running} onClick={() => void probe.run(1000)} data-testid="dienvo-probe-run">
          {t('dienvo.inspect.probe_1s')}
        </BrushButton>
        <BrushButton size="s" variant="text" onClick={() => (probe.running ? probe.stop() : probe.start())} data-testid="dienvo-probe-toggle">
          {probe.running ? t('dienvo.inspect.probe_stop') : t('dienvo.inspect.probe_start')}
        </BrushButton>
        <BrushButton size="s" variant="text" selected={probe.pinned} aria-pressed={probe.pinned} onClick={() => probe.pinA()} data-testid="dienvo-probe-pin">
          {t('dienvo.inspect.probe_pin')}
        </BrushButton>
      </div>
      {probe.running && (
        <p className="dv-hint" role="status">
          {t('dienvo.inspect.probe_busy', { n: probe.frames })}
        </p>
      )}
      {has ? (
        <>
          <table className="dv-pr-sum" data-testid="dienvo-probe-sum">
            <thead>
              <tr>
                <th>{t('dienvo.inspect.probe_ch')}</th>
                <th colSpan={3}>
                  <i className="dv-pr-ka" aria-hidden="true" /> A · {t('dienvo.inspect.probe_cols')}
                </th>
                <th colSpan={3}>
                  <i className="dv-pr-kb" aria-hidden="true" /> B · {t('dienvo.inspect.probe_cols')}
                </th>
              </tr>
            </thead>
            <tbody>
              {sum.map((s) => (
                <tr key={s.name} data-ch={s.name}>
                  <th scope="row">
                    {s.name}
                    {s.unit && <small> {s.unit}</small>}
                  </th>
                  {[...cells(s.a), ...cells(s.b)].map((c, i) => (
                    <td key={i}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {sum.map((s) => (
            <div key={s.name} className="dv-pr-row">
              <span className="dv-pr-name">
                {s.name}
                <small>
                  {fmtNum(Math.min(s.a?.min ?? Infinity, s.b?.min ?? Infinity))}–{fmtNum(Math.max(s.a?.max ?? 0, s.b?.max ?? 0))}
                </small>
              </span>
              <ProbeChart name={s.name} a={probe.a} b={probe.b} />
            </div>
          ))}
          <div className="dv-row dv-tools">
            <BrushButton size="s" variant="text" onClick={() => out(probe.csv())} data-testid="dienvo-probe-csv">
              {t('dienvo.inspect.probe_csv')}
            </BrushButton>
            <BrushButton size="s" variant="text" onClick={() => out(probe.markdown())} data-testid="dienvo-probe-md">
              {t('dienvo.inspect.probe_md')}
            </BrushButton>
            <BrushButton size="s" variant="text" onClick={() => probe.clear()} data-testid="dienvo-probe-clear">
              {t('dienvo.inspect.probe_clear')}
            </BrushButton>
          </div>
          {msg && (
            <span className="dv-hint" role="status">
              {msg}
            </span>
          )}
          {manual && <textarea className="dv-wide dv-pr-manual" readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />}
        </>
      ) : (
        !probe.running && <p className="dv-hint">{t('dienvo.inspect.probe_empty')}</p>
      )}
    </div>
  );
}
