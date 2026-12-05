import { memo, type MutableRefObject, type PointerEvent } from 'react';
import { t } from '@dtl/content';
import type { DvFxEdit } from '../../../game/dienvo/fxEdit';
import { snapFrame } from '../../../game/dienvo/fxEditData';
import type { DvTrackRow } from '../../../game/dienvo/viewer';
import { DvIco, eventIco } from './Deco';

/** Một lần kéo thanh sự kiện: chỉ số, kiểu (thân/mép), mốc + thời lượng lúc nhấn, x lúc nhấn, giây mỗi px (theo trục lúc nhấn), độ dời đã gửi. */
export interface FxDrag {
  idx: number;
  mode: 'move' | 'start' | 'end';
  orig: { t: number; dur: number };
  x0: number;
  secPerPx: number;
  sent: number;
  pointer: number;
}

const pctOf = (v: number, dur: number): string => `${Math.max(0, Math.min(100, (v / dur) * 100))}%`;

/**
 * Hàng track của MỘT sự kiện FX (DV2-3b, Phát FX): mắt (tắt/bật thật qua `FX_LAYER_OFF`), Solo, khóa, số + icon + nhãn (bấm = chọn); trên làn: thanh của mỗi
 * lần phát (neo `hit` × mốc trúng; lần đầu là thanh chính có hai mép kéo được). Chọn = viền kim. Kéo thân = dời mốc `t`, kéo mép phải = thời lượng, mép trái
 * = dời mốc giữ điểm tắt; hít khung 1/60 s; thả chuột = niêm một bước hoàn tác (Ctrl+Z).
 */
interface FxLaneProps {
  fe: DvFxEdit;
  row: DvTrackRow;
  n: number;
  dur: number;
  drag: MutableRefObject<FxDrag | null>;
  /** Phiên bản trạng thái của bộ chỉnh (`fe.ver`): chọn/mắt/solo/khóa đổi thì vẽ lại hàng. */
  ver: number;
}

const segsSame = (a: DvTrackRow['segs'], b: DvTrackRow['segs']): boolean => a === b || (!!a && !!b && a.length === b.length && a.every((g, i) => g.t0 === b[i]!.t0 && g.dur === b[i]!.dur));
const rowSame = (a: DvTrackRow, b: DvTrackRow): boolean =>
  a === b || (a.key === b.key && a.idx === b.idx && a.label === b.label && a.t0 === b.t0 && a.dur === b.dur && a.tone === b.tone && a.skip === b.skip && a.type === b.type && segsSame(a.segs, b.segs));

/** Hàng chỉ vẽ lại khi dữ liệu hàng hay trạng thái bộ chỉnh đổi (Thanh thời gian vẽ lại mỗi khung khi playhead chạy; track mới mỗi lần đọc). */
export const FxLane = memo(FxLaneRow, (p, q) => p.fe === q.fe && p.n === q.n && p.dur === q.dur && p.drag === q.drag && p.ver === q.ver && rowSame(p.row, q.row));

function FxLaneRow({ fe, row: r, n, dur, drag }: FxLaneProps) {
  const idx = r.idx!;
  const shown = fe.shown(idx);
  const sel = fe.sel === idx;
  const locked = fe.lock.has(idx);
  const solo = fe.solo === idx;
  const start = (e: PointerEvent<HTMLElement>, mode: FxDrag['mode']): void => {
    if (e.button !== 0) return;
    e.stopPropagation();
    fe.select(idx);
    if (locked) return;
    const laneEl = e.currentTarget.closest('.dv-tl-lane');
    const w = laneEl?.getBoundingClientRect().width ?? 0;
    if (w <= 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { idx, mode, orig: fe.span(idx), x0: e.clientX, secPerPx: dur / w, sent: 0, pointer: e.pointerId };
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId || d.idx !== idx) return;
    const dt = snapFrame((e.clientX - d.x0) * d.secPerPx);
    if (Math.abs(dt - d.sent) < 1e-6) return;
    d.sent = dt;
    void fe.drag(idx, d.mode, d.orig, dt);
  };
  const end = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    fe.commit();
  };
  const segs = r.segs?.length ? r.segs : [{ t0: r.t0, dur: r.dur }];
  return (
    <div className="dv-tl-row dv-fe-row" data-sel={sel} data-off={!shown} data-lock={locked} data-skip={!!r.skip} data-idx={idx} data-testid={`dienvo-fe-row-${idx}`}>
      <span className="dv-tl-hc">
        <button type="button" className="dv-tl-mini" aria-pressed={shown} onClick={() => fe.eye(idx)} title={t('dienvo.fxedit.eye')} aria-label={`${t('dienvo.fxedit.eye')}: ${r.label}`} data-testid={`dienvo-fe-eye-${idx}`}>
          <DvIco name={shown ? 'eye' : 'eyeOff'} size={16} />
        </button>
        <button type="button" className="dv-tl-mini dv-fe-solo" aria-pressed={solo} onClick={() => fe.soloToggle(idx)} title={t('dienvo.fxedit.solo')} aria-label={`${t('dienvo.fxedit.solo')}: ${r.label}`} data-testid={`dienvo-fe-solo-${idx}`}>
          <DvIco name="target" size={14} />
        </button>
        <button type="button" className="dv-tl-mini dv-fe-lock" aria-pressed={locked} onClick={() => fe.lockToggle(idx)} title={t('dienvo.fxedit.lock')} aria-label={`${t('dienvo.fxedit.lock')}: ${r.label}`} data-testid={`dienvo-fe-lock-${idx}`}>
          <DvIco name="lock" size={15} />
        </button>
        <span className="dv-tl-n">{n}</span>
        <span className="dv-tl-ico" aria-hidden="true">
          <DvIco name={eventIco(r.type ?? '')} size={14} />
        </span>
        <button type="button" className="dv-tl-name" onClick={() => fe.select(sel ? -1 : idx)} aria-pressed={sel} title={r.skip ? `${r.label} · ${t('dienvo.fxedit.skip')}` : r.label} data-testid={`dienvo-fe-pick-${idx}`}>
          {r.label}
        </button>
      </span>
      <div className="dv-tl-lane">
        {!r.skip &&
          segs.map((g, i) =>
            i === 0 ? (
              <b
                key={i}
                className="dv-tl-bar-seg dv-fe-bar"
                data-tone={r.tone}
                data-sel={sel}
                style={{ left: pctOf(Math.max(0, g.t0), dur), width: `max(8px, ${pctOf(g.dur, dur)})` }}
                onPointerDown={(e) => start(e, 'move')}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                onLostPointerCapture={end}
                title={t('dienvo.fxedit.bar_hint', { t: g.t0.toFixed(3).replace('.', ','), dur: g.dur.toFixed(3).replace('.', ',') })}
                data-testid={`dienvo-fe-bar-${idx}`}
              >
                <i className="dv-fe-edge" data-edge="start" onPointerDown={(e) => start(e, 'start')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} aria-hidden="true" />
                <i className="dv-fe-edge" data-edge="end" onPointerDown={(e) => start(e, 'end')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} aria-hidden="true" />
              </b>
            ) : (
              <b key={i} className="dv-tl-bar-seg dv-fe-echo" data-tone={r.tone} style={{ left: pctOf(Math.max(0, g.t0), dur), width: `max(6px, ${pctOf(g.dur, dur)})` }} aria-hidden="true" />
            ),
          )}
      </div>
    </div>
  );
}
