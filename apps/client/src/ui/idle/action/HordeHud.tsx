import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { BrushBar } from '../../u2/tm';
import type { ActionHudSnap } from '../../../game/action/actionStore';
import { hordeStore, type HordeHudSnap } from '../../../game/action/hordeStore';
import { I } from '../common';
import './horde.css';

/**
 * HUD Biển Quái (`?play=horde`, docs/handbook/horde.md mục H6), thay dải trên của HUD chơi tay khi trận có bầy quái lính:
 *  - `HordeTop`: máu của mình, "Hạ n · Còn m", dải thủy triều ba pha (đang dâng / rút / tinh anh tới, mốc tinh anh ở từng pha), thanh máu gộp của tinh anh.
 *    Vẽ lại bằng React chỉ khi ảnh chụp đã lượng tử đổi (`ActionStage` báo tối đa 8 lần/giây ở Biển Quái, `hordeStore` vài lần/giây).
 *  - `HordeTram`: chuỗi "Trảm ×N". Số đổi mỗi loạt hạ nên ghi THẲNG vào DOM qua `hordeStore.subscribeTram` (không render lại React);
 *    chữ nảy bằng Web Animations (transform/opacity), bỏ khi giảm chuyển động.
 * Bố cục ngang (1280×720) và dọc (390×844) ngang hàng: xem `horde.css`. Chỉ hiển thị, không quyết định gì.
 */

/** Giảm chuyển động: theo hệ điều hành hoặc cờ của app (`data-reduce-motion` trên <html>, ui/u2/shell/motion.ts). */
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const calm = (): boolean => {
  const f = typeof document !== 'undefined' ? document.documentElement.dataset.reduceMotion : undefined;
  if (f === '1' || f === 'true') return true;
  if (f === '0' || f === 'false') return false;
  return !!mq?.matches;
};

const POP: Keyframe[] = [
  { transform: 'scale(1.34) rotate(-3deg)', opacity: 0.55 },
  { transform: 'scale(0.96) rotate(-3deg)', opacity: 1, offset: 0.55 },
  { transform: 'scale(1) rotate(-3deg)', opacity: 1 },
];
const STROKE: Keyframe[] = [
  { transform: 'scaleX(0.15)', opacity: 0.95 },
  { transform: 'scaleX(1)', opacity: 0.8, offset: 0.5 },
  { transform: 'scaleX(1.06)', opacity: 0.45 },
];

/** Bậc của chuỗi "Trảm": chữ lớn dần và ngả kim ở mốc 50 / 150. */
export function tramTier(n: number): 0 | 1 | 2 {
  return n >= 150 ? 2 : n >= 50 ? 1 : 0;
}

/** Trạng thái một đoạn của dải thủy triều: pha đã qua, pha hiện tại, pha chưa tới. */
export function segState(i: number, phase: number): 'done' | 'now' | 'todo' {
  return i < phase ? 'done' : i === phase ? 'now' : 'todo';
}

export function HordeTop({ snap, sea: seaProp, title }: { snap: ActionHudSnap; sea?: HordeHudSnap; title: string }) {
  // tự nghe kho Biển Quái (gốc HUD chỉ nghe cờ `live`); `sea` truyền vào chỉ để test dựng tĩnh
  const live = useSyncExternalStore(hordeStore.subscribe, hordeStore.snap, hordeStore.snap);
  const sea = seaProp ?? live;
  // dev: đếm số lần vẽ lại bằng React (công cụ đo kiểm HUD không vẽ lại mỗi khung)
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    const w = window as unknown as { __hordeHudRenders?: number };
    w.__hordeHudRenders = (w.__hordeHudRenders ?? 0) + 1;
  }
  const hpPct = Math.max(0, Math.min(100, Math.round((snap.hp / Math.max(1, snap.hpMax)) * 100)));
  const left = Math.max(0, snap.total - snap.kills);
  const mode = sea.mode === 'peak' && sea.boss ? 'boss' : sea.mode;
  const tide = sea.phases > 0 ? I('horde.tide', { n: Math.min(sea.phases, sea.phase + 1), max: sea.phases }) : '';
  return (
    <div className="hd-top" data-testid="hd-top">
      <div className="hd-row">
        <span className="hd-title">
          <b>{title}</b> {I('hud.tier', { n: snap.tier })}
        </span>
        <span className="hd-count" data-testid="hd-kills">
          <b>{I('horde.kills', { n: snap.kills })}</b>
          <i>{I('horde.left', { n: left })}</i>
        </span>
      </div>
      <BrushBar value={hpPct} max={100} label={I('hud.you')} tone="jade" text={`${I('hud.you')} ${hpPct}%`} />
      {sea.phases > 0 && (
        <div className="hd-tide" data-mode={mode} data-testid="hd-tide" role="img" aria-label={`${tide}, ${I('horde.tide.' + mode)}`}>
          <span className="hd-tide-n">{tide}</span>
          <div className="hd-segs" aria-hidden="true">
            {Array.from({ length: sea.phases }, (_, i) => {
              const st = segState(i, sea.phase);
              const peak = sea.peaks[i] ?? -1;
              return (
                <i key={i} className="hd-seg" data-s={st} style={{ '--f': st === 'done' ? 1 : st === 'now' ? sea.frac : 0 } as CSSProperties}>
                  {peak >= 0 && <u className="hd-peak" data-hit={st === 'done' || (st === 'now' && sea.frac >= peak) ? '1' : '0'} style={{ left: `${Math.round(peak * 100)}%` }} />}
                </i>
              );
            })}
          </div>
          <span className="hd-tide-m" data-testid="hd-tide-mode">
            {I('horde.tide.' + mode)}
          </span>
        </div>
      )}
      {sea.elites > 0 && (
        <div className="hd-elite" data-testid="hd-elite">
          <BrushBar value={sea.eliteHp} max={200} label={I(sea.boss ? 'horde.boss' : 'horde.elite', { n: sea.elites })} tone="gold" text={I(sea.boss ? 'horde.boss' : 'horde.elite', { n: sea.elites })} />
        </div>
      )}
    </div>
  );
}

export function HordeTram() {
  const box = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLElement>(null);
  const stroke = useRef<HTMLElement>(null);
  useEffect(() => {
    let seq = hordeStore.tram().seq;
    let shown = -1;
    let pop: Animation | null = null;
    let line: Animation | null = null;
    const draw = (): void => {
      const el = box.current;
      const t = hordeStore.tram();
      if (!el) return;
      if (t.n !== shown) {
        shown = t.n;
        el.dataset.on = t.n > 0 ? '1' : '0';
        if (t.n > 0) {
          if (num.current) num.current.textContent = String(t.n);
          el.dataset.tier = String(tramTier(t.n));
        }
      }
      if (t.seq !== seq) {
        seq = t.seq;
        if (t.n > 0 && !calm() && typeof el.animate === 'function') {
          // một hoạt ảnh mỗi phần tử: loạt mới hủy cú nảy đang chạy (không chồng 3–5 hoạt ảnh lúc hạ dồn dập)
          pop?.cancel();
          line?.cancel();
          pop = el.animate(POP, { duration: t.size >= 20 ? 320 : 220, easing: 'cubic-bezier(0.2, 1.3, 0.4, 1)' });
          line = stroke.current?.animate?.(STROKE, { duration: 420, easing: 'ease-out' }) ?? null;
        }
      }
    };
    draw();
    return hordeStore.subscribeTram(draw);
  }, []);
  return (
    <div className="hd-tram" data-on="0" data-tier="0" data-testid="hd-tram" ref={box} aria-hidden="true">
      <span className="hd-tram-w">{I('horde.tram')}</span>
      <span className="hd-tram-x">×</span>
      <b className="hd-tram-n" ref={num}>
        0
      </b>
      <i className="hd-tram-s" ref={stroke} />
    </div>
  );
}
