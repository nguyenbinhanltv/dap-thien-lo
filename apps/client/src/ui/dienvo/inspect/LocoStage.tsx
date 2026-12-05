import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { LocoRun } from '../../../game/dienvo/locomotion';
import { fmtNum, stats, type ProbeRun } from '../../../game/dienvo/probe';
import { ProbeChart } from './ProbePanel';
import './loco.css';

/** Kênh của dải đồ thị dưới ô sân (như concept: trượt chân + độ đổ thân). */
const STRIP = ['slip', 'lean'] as const;

/** LocoRun → dạng lần chạy của bộ đo (đồ thị dùng chung `ProbeChart`). */
const asRun = (r: LocoRun | null): ProbeRun | null => (r ? { id: 0, ms: r.ms, data: { slip: r.series.slip, lean: r.series.lean } } : null);

function Chips({ xs, tag }: { xs: Float32Array | undefined; tag: 'a' | 'b' }) {
  if (!xs) return null;
  const s = stats(xs);
  return (
    <span className="dv-loco-chips" data-run={tag}>
      <i className={tag === 'a' ? 'dv-pr-ka' : 'dv-pr-kb'} aria-hidden="true" />
      <span>
        {t('dienvo.loco.tb')} {s.n ? fmtNum(s.mean) : '–'}
      </span>
      <span>p95 {s.n ? fmtNum(s.p95) : '–'}</span>
      <span>max {s.n ? fmtNum(s.max) : '–'}</span>
    </span>
  );
}

/** Khung viền + nhãn của khung nhỏ bên hông (ảnh do WebGPU/WebGL2 vẽ thẳng lên canvas dưới, DOM chỉ là viền), bám đúng ô của sideView. */
function PipFrame({ ctx }: { ctx: DienVoCtx }) {
  const box = useRef<HTMLDivElement>(null);
  const lab = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const side = ctx.side;
    if (!side) return;
    // đặt lại vị trí + số đo ~4 lần/giây (không dựng lại React mỗi khung)
    const put = (): void => {
      const el = box.current;
      if (!el) return;
      const r = side.where();
      el.style.left = `${r.x}px`;
      el.style.top = `${r.y}px`;
      el.style.width = `${r.w}px`;
      el.style.height = `${r.h}px`;
      const s = side.stats();
      if (lab.current) lab.current.textContent = t('dienvo.loco.pip_label', { draw: s.draws, ms: s.ms.toFixed(2).replace('.', ',') });
    };
    put();
    const id = window.setInterval(put, 250);
    return () => window.clearInterval(id);
  }, [ctx]);
  return (
    <div className="dv-loco-pip" ref={box} data-testid="dienvo-loco-pipframe" aria-hidden="true">
      <span ref={lab} />
    </div>
  );
}

/**
 * Lớp phủ ô sân của phòng di chuyển (DV2-2c): viền + nhãn khung nhỏ bên hông khi bật; dải đồ thị A/B dưới ô sân (trượt chân, độ đổ thân: nét A mực,
 * B ngọc chồng lên nhau, chip tb/p95/max) khi đã có lần chạy. Chỉ mô-đun Nhân vật.
 */
export function LocoStage({ ctx }: { ctx: DienVoCtx }) {
  const L = ctx.loco;
  const [, bump] = useState(0);
  useEffect(() => L?.onChange(() => bump((n) => n + 1)), [L]);
  useEffect(() => ctx.side?.onChange(() => bump((n) => n + 1)), [ctx]);
  const a = useMemo(() => asRun(L?.a ?? null), [L?.a]);
  const b = useMemo(() => asRun(L?.b ?? null), [L?.b]);
  if (!L) return null;
  return (
    <>
      {ctx.side?.on && <PipFrame ctx={ctx} />}
      {(a || b) && (
        <div className="dv-loco-strip" role="group" aria-label={t('dienvo.loco.strip')} data-testid="dienvo-loco-strip">
          {STRIP.map((k) => (
            <div key={k} className="dv-loco-graph" data-ch={k}>
              <div className="dv-loco-gh">
                <b>{t(`dienvo.loco.ch.${k}`)}</b>
                <Chips xs={a?.data[k]} tag="a" />
                <Chips xs={b?.data[k]} tag="b" />
              </div>
              <ProbeChart name={k} a={a} b={b} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
