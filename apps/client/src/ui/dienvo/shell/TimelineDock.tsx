import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { DV_RATES, type DvRate } from '../../../game/dienvo/transport';
import type { DvMark, DvTrack } from '../../../game/dienvo/viewer';
import './clip.css';

/** Giây với 3 số lẻ, dấu phẩy thập phân (giữ cột thẳng). */
const sec = (v: number): string => v.toFixed(3).replace('.', ',');
/** Vạch thước trục: bước 0,1/0,25/0,5/1 s tùy độ dài. */
export function rulerTicks(dur: number): number[] {
  const step = dur <= 1.2 ? 0.1 : dur <= 3 ? 0.25 : dur <= 6 ? 0.5 : 1;
  const out: number[] = [];
  for (let i = 0; i * step <= dur + 1e-6; i++) out.push(Math.round(i * step * 1000) / 1000);
  return out;
}

interface DockState {
  clock: number;
  frames: number;
  paused: boolean;
  rate: DvRate;
  loop: boolean;
  track: DvTrack | null;
}

const read = (ctx: DienVoCtx): DockState => ({
  clock: ctx.time.clock,
  frames: ctx.time.frames,
  paused: ctx.time.paused,
  rate: ctx.time.rate,
  loop: ctx.time.loop,
  track: ctx.viewer?.active ? ctx.viewer.track() : null,
});

/** Chữ ký hàng + mốc của track (mốc chạm đất hiện muộn khi model nạp xong). */
const sig = (tk: DvTrack | null): string => (tk ? tk.rows.map((r) => `${r.key}:${r.label}:${r.t0}:${r.dur}:${r.marks?.length ?? 0}`).join('|') : '');

const same = (a: DockState, b: DockState): boolean =>
  sig(a.track) === sig(b.track) &&
  a.frames === b.frames && a.paused === b.paused && a.rate === b.rate && a.loop === b.loop && Math.abs((a.track?.t ?? 0) - (b.track?.t ?? 0)) < 1e-3 && a.track?.rows.length === b.track?.rows.length && a.track?.active === b.track?.active && a.track?.kind === b.track?.kind;

/** Chú thích của một mốc (loại, chân, nguồn, giây). */
const markTitle = (m: DvMark): string =>
  (m.kind === 'hit' ? t('dienvo.anim.mark_hit', { t: sec(m.t) }) : t('dienvo.anim.mark_foot', { side: t(`dienvo.anim.side.${m.side ?? 'L'}`), t: sec(m.t) })) + ` · ${t(m.src === 'data' ? 'dienvo.anim.src_data' : 'dienvo.anim.src_infer')}`;

/**
 * Thanh thời gian dưới sân (DV2-0c): Transport thật (Chạy/Dừng, Bước 1 khung, tốc độ 0,1–2×, Lặp, Phát lại, đồng hồ phòng tập) và track CHỈ ĐỌC của
 * đối tượng đang Soi: chiêu = các sự kiện timeline FX (thanh theo mốc/thời lượng), clip = một track độ dài clip, quái = các clip đòn (bấm để lặp).
 * Playhead kim tuyến kéo được (tua clip; chiêu chạy tới mốc bằng Bước). Chỉnh sự kiện là DV2-3. Ở Chơi tay dải thu gọn chỉ còn hàng Transport.
 */
export function TimelineDock({ ctx }: { ctx: DienVoCtx }) {
  const [s, setS] = useState<DockState>(() => read(ctx));
  const [drag, setDrag] = useState<number | null>(null);
  const lane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let last = read(ctx);
    const loop = (): void => {
      const n = read(ctx);
      if (!same(n, last)) {
        last = n;
        setS(n);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const off = ctx.time.onChange(() => setS(read(ctx)));
    return () => {
      cancelAnimationFrame(raf);
      off();
    };
  }, [ctx]);
  const tr = ctx.time;
  const compact = !!ctx.act;
  const tk = s.track;
  const dur = tk?.dur ?? 1;
  const at = drag ?? tk?.t ?? 0;
  const pct = (v: number): string => `${Math.max(0, Math.min(100, (v / dur) * 100))}%`;
  const tAt = (e: PointerEvent): number => {
    const r = lane.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return 0;
    return Math.max(0, Math.min(dur, ((e.clientX - r.left) / r.width) * dur));
  };
  const down = (e: PointerEvent<HTMLDivElement>): void => {
    if (!tk?.scrub) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const v = tAt(e);
    setDrag(v);
    if (tk.kind !== 'skill') ctx.viewer?.scrub(v);
  };
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    if (drag === null || !tk) return;
    const v = tAt(e);
    setDrag(v);
    if (tk.kind !== 'skill') ctx.viewer?.scrub(v);
  };
  const up = (e: PointerEvent<HTMLDivElement>): void => {
    if (drag === null) return;
    // chiêu: chạy tới mốc một lần khi thả (Bước nhiều khung), không bước lại theo từng lần rê chuột
    if (tk?.kind === 'skill') ctx.viewer?.scrub(tAt(e));
    setDrag(null);
  };
  return (
    <section className="dv-dock dv-col" data-compact={compact} aria-label={t('dienvo.dock.title')} data-testid="dienvo-dock">
      <div className="dv-tl-bar" role="toolbar" aria-label={t('dienvo.dock.title')}>
        <button type="button" className="dv-tl-btn" data-on={!s.paused} onClick={() => tr.toggle()} data-testid="dienvo-tl-play">
          {s.paused ? `▶ ${t('dienvo.time.play')}` : `❚❚ ${t('dienvo.time.pause')}`}
        </button>
        <button type="button" className="dv-tl-btn" onClick={() => tr.step(1)} title={t('dienvo.dock.step_hint')} data-testid="dienvo-tl-step">
          {`▸| ${t('dienvo.dock.step')}`}
        </button>
        {tr.hasLoop && (
          <button type="button" className="dv-tl-btn" aria-pressed={s.loop} onClick={() => tr.setLoop(!s.loop)} data-testid="dienvo-tl-loop">
            {`⟳ ${t('dienvo.time.loop')}`}
          </button>
        )}
        {tr.restartable && (
          <button type="button" className="dv-tl-btn" onClick={() => void tr.restart()} data-testid="dienvo-tl-restart">
            {`⏮ ${t('dienvo.time.restart')}`}
          </button>
        )}
        <label className="dv-tl-rate">
          <small>{t('dienvo.dock.rate')}</small>
          <select value={s.rate} onChange={(e) => tr.setRate(Number(e.target.value) as DvRate)} data-testid="dienvo-tl-rate">
            {[...DV_RATES].reverse().map((r) => (
              <option key={r} value={r}>{`${String(r).replace('.', ',')}×`}</option>
            ))}
          </select>
        </label>
        <span className="dv-tl-clock" data-testid="dienvo-tl-clock" data-clock={s.clock.toFixed(4)} data-frames={s.frames}>
          {t('dienvo.dock.clock', { t: sec(s.clock), n: s.frames })}
        </span>
        {tk?.marks && (
          <span className="dv-tl-legend" data-testid="dienvo-tl-legend">
            <i className="dv-tl-mk" data-kind="hit" data-src="data" aria-hidden="true" />
            {t('dienvo.anim.legend_hit')}
            <i className="dv-tl-mk" data-kind="foot" data-src="infer" aria-hidden="true" />
            {t('dienvo.anim.legend_foot')}
          </span>
        )}
        {tk && (
          <span className="dv-tl-at" data-testid="dienvo-tl-at">
            {t('dienvo.dock.at', { t: sec(at), dur: sec(dur) })}
          </span>
        )}
      </div>
      {!compact && (
        <div className="dv-tl-body">
          {!tk || !tk.rows.length ? (
            <p className="dv-hint dv-tl-empty" data-testid="dienvo-tl-empty">
              {!tk ? t('dienvo.dock.empty') : tk.kind === 'monster' || tk.kind === 'boss' ? t('dienvo.dock.no_attack') : t('dienvo.dock.empty')}
            </p>
          ) : (
            <div className="dv-tl-grid" data-testid="dienvo-tl-tracks" data-kind={tk.kind}>
              <span className="dv-tl-corner">{tk.kind === 'monster' || tk.kind === 'boss' ? t('dienvo.dock.pick_attack') : ''}</span>
              <div className="dv-tl-ruler" ref={lane} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-scrub={tk.scrub} data-testid="dienvo-tl-ruler">
                {rulerTicks(dur).map((v) => (
                  <i key={v} style={{ left: pct(v) }}>
                    <small>{String(v).replace('.', ',')}</small>
                  </i>
                ))}
              </div>
              {tk.rows.map((r) => (
                <div key={r.key} className="dv-tl-row" data-active={r.key === tk.active}>
                  <button type="button" className="dv-tl-name" onClick={() => ctx.viewer?.pickRow(r.key)} disabled={tk.kind !== 'monster' && tk.kind !== 'boss'} title={r.label} data-testid={`dienvo-tl-row-${r.key}`}>
                    {r.label}
                  </button>
                  <div className="dv-tl-lane">
                    <b className="dv-tl-bar-seg" data-tone={r.tone} style={{ left: pct(r.t0), width: `max(4px, ${pct(r.dur)})` }} />
                    {r.marks?.map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        className="dv-tl-mk"
                        data-kind={m.kind}
                        data-src={m.src}
                        data-side={m.side ?? ''}
                        data-t={m.t.toFixed(4)}
                        style={{ left: pct(m.t) }}
                        title={markTitle(m)}
                        aria-label={markTitle(m)}
                        onClick={() => ctx.viewer?.scrub(m.t)}
                        data-testid={`dienvo-tl-mark-${m.kind}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <div className="dv-tl-head" style={{ left: `calc(var(--dv-tl-name) + (100% - var(--dv-tl-name)) * ${Math.max(0, Math.min(1, at / dur))})` }} aria-hidden="true" data-testid="dienvo-tl-head" />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
