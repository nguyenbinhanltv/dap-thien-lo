import { useEffect, useRef, useState, type RefObject } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { DvIco, type DvIcoName } from './Deco';

/** Số chữ số trục tối đa vẽ cùng lúc (trục ngang + trục sâu). */
const POOL = 36;

function Tool({ ico, label, on, off, onClick, testid }: { ico: DvIcoName; label: string; on?: boolean; off?: boolean; onClick(): void; testid: string }) {
  return (
    <button type="button" className="dv-st-b" aria-pressed={on} disabled={off} title={label} aria-label={label} onClick={onClick} data-testid={testid}>
      <DvIco name={ico} size={17} />
    </button>
  );
}

/**
 * Góc phải trên ô sân (DV2-V, theo concept): Di chuyển / Xoay (kéo trái tịnh tiến hay xoay camera tự do: `DvCamera.leftPan`), Căn tâm (khung lại
 * đối tượng đang Soi), Lưới (lưới đo trên sàn + trục số mét). Kèm lớp trục số mét dọc mép lưới (chữ DOM theo `viewer.axes`, 0 draw call), chỉ ở Soi.
 */
export function StageTools({ ctx, cell }: { ctx: DienVoCtx; cell: RefObject<HTMLDivElement | null> }) {
  const [, bump] = useState(0);
  useEffect(() => ctx.field.onChange(() => bump((n) => n + 1)), [ctx]);
  useEffect(() => ctx.viewer?.onChange(() => bump((n) => n + 1)), [ctx]);
  const v = ctx.viewer;
  const soi = ctx.field.mode === 'soi' && !!v?.active;
  const free = !!ctx.cam.freeCam;
  const setPan = (p: boolean): void => {
    ctx.cam.leftPan = p;
    bump((n) => n + 1);
  };
  return (
    <>
      <div className="dv-st" role="toolbar" aria-label={t('dienvo.stage.tools')} data-testid="dienvo-stage-tools">
        <Tool ico="move" label={t('dienvo.stage.move')} on={free && ctx.cam.leftPan} off={!free} onClick={() => setPan(true)} testid="dienvo-st-move" />
        <Tool ico="rotate" label={t('dienvo.stage.rotate')} on={free && !ctx.cam.leftPan} off={!free} onClick={() => setPan(false)} testid="dienvo-st-rotate" />
        <Tool ico="target" label={t('dienvo.stage.center')} off={!soi} onClick={() => v?.reframe()} testid="dienvo-st-center" />
        <Tool ico="grid" label={t('dienvo.stage.grid')} on={soi && !!v?.grid} off={!soi} onClick={() => v?.setGrid(!v.grid)} testid="dienvo-st-grid" />
      </div>
      {soi && <SoiAxes ctx={ctx} cell={cell} />}
      {soi && <MonOverlay ctx={ctx} cell={cell} />}
    </>
  );
}

/** Trục số mét: một bể chữ cố định, mỗi khung đặt lại vị trí/nội dung (không dựng lại React). */
function SoiAxes({ ctx, cell }: { ctx: DienVoCtx; cell: RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = (): void => {
      raf = requestAnimationFrame(loop);
      const host = box.current;
      const el = cell.current;
      const v = ctx.viewer;
      if (!host || !el || !v) return;
      const r = el.getBoundingClientRect();
      const ticks = v.axes({ left: r.left, top: r.top, width: r.width, height: r.height });
      const kids = host.children;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i] as HTMLElement;
        const tk = ticks[i];
        if (!tk) {
          if (k.style.display !== 'none') k.style.display = 'none';
          continue;
        }
        k.style.display = '';
        k.dataset.ax = tk.ax;
        const txt = String(tk.v).replace('-', '−');
        if (k.textContent !== txt) k.textContent = txt;
        k.style.transform = `translate(${Math.round(tk.x)}px, ${Math.round(tk.y)}px)`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ctx, cell]);
  return (
    <div ref={box} className="dv-axes" aria-hidden="true" data-testid="dienvo-axes">
      {Array.from({ length: POOL }, (_, i) => (
        <span key={i} style={{ display: 'none' }} />
      ))}
    </div>
  );
}

/**
 * Soi quái (DV2-4a): khung camera game 16:9 (giữa ô sân, nhãn camera + khoảng cách, cờ tràn khung) và nhãn đỉnh model cạnh thước đo. Chữ DOM,
 * vị trí đặt lại mỗi khung (không dựng lại React), 0 draw call.
 */
function MonOverlay({ ctx, cell }: { ctx: DienVoCtx; cell: RefObject<HTMLDivElement | null> }) {
  const frame = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = (): void => {
      raf = requestAnimationFrame(loop);
      const v = ctx.viewer;
      const el = cell.current;
      const fr = frame.current;
      const tg = tag.current;
      if (!v || !el || !fr || !tg) return;
      const r = el.getBoundingClientRect();
      const f = v.frameView();
      if (!f) {
        if (fr.style.display !== 'none') fr.style.display = 'none';
      } else {
        fr.style.display = '';
        fr.style.width = `${(f.w * 100).toFixed(2)}%`;
        fr.style.height = `${(f.h * 100).toFixed(2)}%`;
        const tone = f.fits === null ? '' : f.fits ? 'fit' : 'over';
        if (fr.dataset.tone !== tone) fr.dataset.tone = tone;
        const label = t(`dienvo.mon.cam.${f.cam}`, { m: f.dist }) + (f.fits === false ? ` · ${t('dienvo.mon.over_flag')}` : '');
        const lb = fr.firstElementChild as HTMLElement | null;
        if (lb && lb.textContent !== label) lb.textContent = label;
      }
      const tp = v.topTag();
      if (!tp) {
        if (tg.style.display !== 'none') tg.style.display = 'none';
      } else {
        tg.style.display = '';
        if (tg.textContent !== tp.text) tg.textContent = tp.text;
        tg.style.transform = `translate(${Math.round(tp.x - r.left)}px, ${Math.round(tp.y - r.top)}px)`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ctx, cell]);
  return (
    <div className="dv-mon-ov" aria-hidden="true">
      <div ref={frame} className="dv-mon-frame" style={{ display: 'none' }} data-testid="dienvo-mon-frame-box">
        <span />
      </div>
      <span ref={tag} className="dv-mon-top" style={{ display: 'none' }} data-testid="dienvo-mon-top" />
    </div>
  );
}
