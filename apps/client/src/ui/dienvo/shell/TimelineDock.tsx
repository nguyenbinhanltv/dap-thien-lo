import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { DV_RATES, type DvRate } from '../../../game/dienvo/transport';
import type { DvMark, DvTrack } from '../../../game/dienvo/viewer';
import { DvIco, eventIco } from './Deco';
import { FxLane, type FxDrag } from './FxLane';
import './clip.css';
import './fxedit.css';

/** Giây với 3 số lẻ, dấu phẩy thập phân (giữ cột thẳng). */
const sec = (v: number): string => v.toFixed(3).replace('.', ',');
/** Mã thời gian `mm:ss,mmm` (đồng hồ của Thanh thời gian, như concept `00:02.400`). */
export function timecode(v: number): string {
  const ms = Math.max(0, Math.round(v * 1000));
  const m = Math.floor(ms / 60000);
  const sAll = (ms % 60000) / 1000;
  return `${String(m).padStart(2, '0')}:${sAll.toFixed(3).padStart(6, '0').replace('.', ',')}`;
}
/** Vạch nhỏ giữa hai vạch số của thước (4 vạch chia 5 khoảng). */
export function minorTicks(dur: number): number[] {
  const major = rulerTicks(dur);
  const step = major.length > 1 ? major[1]! - major[0]! : dur;
  const out: number[] = [];
  for (let i = 0; i * (step / 5) <= dur + 1e-6; i++) if (i % 5) out.push(Math.round(i * (step / 5) * 10000) / 10000);
  return out;
}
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
  /** Phiên bản trạng thái của bộ chỉnh sự kiện FX (DV2-3b: chọn, mắt/solo/khóa). */
  ev: number;
}

const read = (ctx: DienVoCtx): DockState => ({
  clock: ctx.time.clock,
  frames: ctx.time.frames,
  paused: ctx.time.paused,
  rate: ctx.time.rate,
  loop: ctx.time.loop,
  track: ctx.viewer?.active ? ctx.viewer.track() : null,
  ev: ctx.fxEdit?.ver ?? 0,
});

/** Chữ ký hàng + mốc của track (mốc chạm đất hiện muộn khi model nạp xong). */
const sig = (tk: DvTrack | null): string =>
  tk ? tk.rows.map((r) => `${r.key}:${r.label}:${r.t0}:${r.dur}:${r.marks?.length ?? 0}:${r.segs?.map((g) => g.t0).join(',') ?? ''}`).join('|') + `|${tk.dur}|${tk.span ? `${tk.span.a}-${tk.span.b}` : ''}` : '';

/** So trạng thái trừ chữ ký track (chữ ký tính một lần mỗi khung ở vòng rAF, không dựng lại cho bản cũ). */
const same = (a: DockState, b: DockState): boolean =>
  a.ev === b.ev &&
  a.frames === b.frames && a.paused === b.paused && a.rate === b.rate && a.loop === b.loop && Math.abs((a.track?.t ?? 0) - (b.track?.t ?? 0)) < 1e-3 && a.track?.rows.length === b.track?.rows.length && a.track?.active === b.track?.active && a.track?.kind === b.track?.kind;

/** Chú thích của một mốc (loại, chân, nguồn, giây). */
const markTitle = (m: DvMark): string =>
  m.kind === 'dmg' || m.kind === 'tele'
    ? t(m.kind === 'dmg' ? 'dienvo.mon.atk.mark_dmg' : 'dienvo.mon.atk.mark_tele', { t: sec(m.t) })
    : (m.kind === 'hit' ? t('dienvo.anim.mark_hit', { t: sec(m.t) }) : t('dienvo.anim.mark_foot', { side: t(`dienvo.anim.side.${m.side ?? 'L'}`), t: sec(m.t) })) + ` · ${t(m.src === 'data' ? 'dienvo.anim.src_data' : 'dienvo.anim.src_infer')}`;

/**
 * Thanh thời gian dưới sân (DV2-0c): Transport thật (Chạy/Dừng, Bước 1 khung, tốc độ 0,1–2×, Lặp, Phát lại, đồng hồ phòng tập) và track của đối tượng
 * đang Soi: chiêu = các sự kiện timeline FX, clip = một track độ dài clip, quái = các clip đòn (bấm để lặp). Playhead kim tuyến kéo được (tua clip; chiêu
 * chạy tới mốc bằng Bước). Chiêu ở Phát FX (DV2-3b, `track.edit`): mỗi hàng = một sự kiện thật — mắt tắt/bật, Solo, khóa, bấm chọn (viền kim, Thanh tra
 * hiện tham số), kéo thân dời mốc, kéo mép đổi thời lượng (hít 1/60 s, hoàn tác). Ở Chơi tay dải thu gọn chỉ còn hàng Transport.
 */
export function TimelineDock({ ctx }: { ctx: DienVoCtx }) {
  const [s, setS] = useState<DockState>(() => read(ctx));
  const [drag, setDrag] = useState<number | null>(null);
  // mắt của track: ẩn thanh trên Thanh thời gian (chỉ phần nhìn của bảng, không đổi FX)
  const [hid, setHid] = useState<ReadonlySet<string>>(() => new Set());
  const eye = (k: string): void => {
    const n = new Set(hid);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    setHid(n);
  };
  const lane = useRef<HTMLDivElement>(null);
  const fe = ctx.fxEdit;
  // kéo thanh sự kiện (DV2-3b): giữ mốc/thời lượng lúc nhấn + tỉ lệ px→giây của lúc nhấn (trục đổi độ dài trong lúc kéo)
  const edrag = useRef<FxDrag | null>(null);
  const rowOrder = useRef<string[]>([]);
  useEffect(() => {
    let raf = 0;
    let last = read(ctx);
    let lastSig = sig(last.track);
    const loop = (): void => {
      const n = read(ctx);
      const ns = sig(n.track);
      if (ns !== lastSig || !same(n, last)) {
        last = n;
        lastSig = ns;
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
  // Đang kéo một thanh sự kiện: giữ thứ tự hàng của lúc nhấn (hàng xếp theo mốc; React dời nút DOM khi thứ tự đổi làm Chromium bỏ pointer capture, cú kéo đứt).
  let rows = tk?.rows ?? [];
  if (edrag.current && rowOrder.current.length) {
    const pos = new Map(rowOrder.current.map((k, i) => [k, i]));
    rows = [...rows].sort((a, b) => (pos.get(a.key) ?? Infinity) - (pos.get(b.key) ?? Infinity));
  } else rowOrder.current = rows.map((r) => r.key);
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
        {/* Transport: ô vuông mực (Chạy/Dừng = ô kim khi đang chạy), như concept */}
        <span className="dv-tl-tp">
          <button type="button" className="dv-tl-sq" data-on={!s.paused} onClick={() => tr.toggle()} title={s.paused ? t('dienvo.time.play') : t('dienvo.time.pause')} aria-label={s.paused ? t('dienvo.time.play') : t('dienvo.time.pause')} data-testid="dienvo-tl-play">
            <DvIco name={s.paused ? 'play' : 'pause'} size={15} />
          </button>
          {tr.restartable && (
            <button type="button" className="dv-tl-sq" onClick={() => void tr.restart()} title={t('dienvo.time.restart')} aria-label={t('dienvo.time.restart')} data-testid="dienvo-tl-restart">
              <DvIco name="first" size={15} />
            </button>
          )}
          <button type="button" className="dv-tl-sq" onClick={() => tr.step(1)} title={`${t('dienvo.dock.step')}: ${t('dienvo.dock.step_hint')}`} aria-label={t('dienvo.dock.step')} data-testid="dienvo-tl-step">
            <DvIco name="step" size={15} />
          </button>
          {tr.hasLoop && (
            <button type="button" className="dv-tl-sq" aria-pressed={s.loop} onClick={() => tr.setLoop(!s.loop)} title={t('dienvo.time.loop')} aria-label={t('dienvo.time.loop')} data-testid="dienvo-tl-loop">
              <DvIco name="loop" size={15} />
            </button>
          )}
        </span>
        {tk && (
          <span className="dv-tl-at" data-testid="dienvo-tl-at" title={t('dienvo.dock.at', { t: sec(at), dur: sec(dur) })}>
            <b>{timecode(at)}</b>
            <span aria-hidden="true">/</span>
            {timecode(dur)}
          </span>
        )}
        <span className="dv-tl-clock" data-testid="dienvo-tl-clock" data-clock={s.clock.toFixed(4)} data-frames={s.frames}>
          {t('dienvo.dock.clock', { t: sec(s.clock), n: s.frames })}
        </span>
        {tk?.marks && (
          <span className="dv-tl-legend" data-testid="dienvo-tl-legend">
            <i className="dv-tl-mk" data-kind="hit" data-src="data" aria-hidden="true" />
            {t('dienvo.anim.legend_hit')}
            <i className="dv-tl-mk" data-kind="foot" data-src="infer" aria-hidden="true" />
            {t('dienvo.anim.legend_foot')}
            {/* đòn của quái (DV2-4b): khung sát thương của sim + vạch báo kín */}
            {tk.rows.some((r) => r.marks?.some((m) => m.kind === 'dmg')) && (
              <>
                <i className="dv-tl-mk" data-kind="dmg" data-src="data" aria-hidden="true" />
                {t('dienvo.mon.atk.legend_dmg')}
                <i className="dv-tl-mk" data-kind="tele" data-src="data" aria-hidden="true" />
                {t('dienvo.mon.atk.legend_tele')}
              </>
            )}
          </span>
        )}
        <label className="dv-tl-rate" title={t('dienvo.dock.rate')}>
          <span className="dv-vh">{t('dienvo.dock.rate')}</span>
          <select value={s.rate} onChange={(e) => tr.setRate(Number(e.target.value) as DvRate)} data-testid="dienvo-tl-rate">
            {[...DV_RATES].reverse().map((r) => (
              <option key={r} value={r}>{`×${r.toFixed(2).replace('.', ',')}`}</option>
            ))}
          </select>
        </label>
      </div>
      {!compact && (
        <div className="dv-tl-body">
          {!tk || !tk.rows.length ? (
            <p className="dv-hint dv-tl-empty" data-testid="dienvo-tl-empty">
              {!tk ? t('dienvo.dock.empty') : tk.kind === 'monster' || tk.kind === 'boss' ? t('dienvo.mon.dock_empty') : t('dienvo.dock.empty')}
            </p>
          ) : (
            <div className="dv-tl-grid" data-testid="dienvo-tl-tracks" data-kind={tk.kind}>
              <span className="dv-tl-corner">
                {tk.kind === 'monster' || tk.kind === 'boss' ? t('dienvo.mon.dock_corner') : ''}
                {tk.edit && fe && (
                  <button type="button" className="dv-tl-mini dv-fe-screen" aria-pressed={fe.screenOff} onClick={() => fe.setScreenOff(!fe.screenOff)} title={t('dienvo.fxedit.screen_off')} aria-label={t('dienvo.fxedit.screen_off')} data-testid="dienvo-fe-screen">
                    <DvIco name="flash" size={15} />
                  </button>
                )}
              </span>
              <div className="dv-tl-ruler" ref={lane} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-scrub={tk.scrub} data-testid="dienvo-tl-ruler">
                {tk.span && <span className="dv-fe-span" style={{ left: pct(tk.span.a), width: pct(tk.span.b - tk.span.a) }} aria-hidden="true" data-testid="dienvo-fe-span" />}
                {minorTicks(dur).map((v) => (
                  <i key={`m${v}`} className="dv-tl-minor" style={{ left: pct(v) }} />
                ))}
                {rulerTicks(dur).map((v) => (
                  <i key={v} style={{ left: pct(v) }}>
                    <small>{String(v).replace('.', ',')}</small>
                  </i>
                ))}
              </div>
              {rows.map((r, i) =>
                tk.edit && fe && r.idx !== undefined ? (
                  <FxLane key={r.key} fe={fe} row={r} n={i + 1} dur={dur} drag={edrag} ver={s.ev} />
                ) : (
                <div key={r.key} className="dv-tl-row" data-active={r.key === tk.active} data-hidden={hid.has(r.key)}>
                  <span className="dv-tl-hc">
                    <button type="button" className="dv-tl-mini" aria-pressed={!hid.has(r.key)} onClick={() => eye(r.key)} title={t('dienvo.dock.eye')} aria-label={`${t('dienvo.dock.eye')}: ${r.label}`} data-testid={`dienvo-tl-eye-${r.key}`}>
                      <DvIco name={hid.has(r.key) ? 'eyeOff' : 'eye'} size={16} />
                    </button>
                    {/* khóa track: chỉnh sự kiện là DV2-3 → khóa mờ */}
                    <button type="button" className="dv-tl-mini" disabled data-soon="true" title={t('dienvo.bar.soon_of', { name: t('dienvo.dock.lock') })} aria-label={t('dienvo.dock.lock')}>
                      <DvIco name="lock" size={15} />
                    </button>
                    <span className="dv-tl-n">{i + 1}</span>
                    <span className="dv-tl-ico" aria-hidden="true">
                      <DvIco name={r.type ? eventIco(r.type) : 'film'} size={14} />
                    </span>
                    <span className="dv-tl-name" title={r.label} data-testid={`dienvo-tl-row-${r.key}`}>
                      {r.label}
                    </span>
                  </span>
                  <div className="dv-tl-lane">
                    {!hid.has(r.key) && <b className="dv-tl-bar-seg" data-tone={r.tone} style={{ left: pct(r.t0), width: `max(6px, ${pct(r.dur)})` }} />}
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
                ),
              )}
              <div className="dv-tl-head" style={{ left: `calc(var(--dv-tl-name) + (100% - var(--dv-tl-name)) * ${Math.max(0, Math.min(1, at / dur))})` }} aria-hidden="true" data-testid="dienvo-tl-head" />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
