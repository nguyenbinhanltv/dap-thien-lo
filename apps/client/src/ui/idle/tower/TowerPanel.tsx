import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { TOWER_BOSS_EVERY, TOWER_ELITE_EVERY, TOWER_MAX_FLOOR, type IdleErr } from '@dtl/shared';
import { BrushButton, InkRing, MIST_EASE, PulseText, TOP_GLINT_MS, TmIcon, inkMotionOff, topGlint } from '../../u2/tm';
import { play } from '../../u2/tm/topbar';
import { type IdleApi, useIdleView } from '../api';
import { I, term } from '../common';
import { TowerBoard } from './TowerBoard';
import { PillPicker } from '../PillPicker';
import { pillPick } from '../pillpick';
import { type TowerRung, towerRungs } from './towerView';
import './tower.css';
import { TmArt } from '../TmArt';

const timeLeft = (ms: number): string => {
  const left = Math.max(0, ms);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  return d > 0 ? I('tower.left.dh', { d, h }) : I('tower.left.h', { h });
};

/** Tháp trượt khi leo: thời lượng một lần dời cửa sổ tầng (ms), cùng nhịp "đáp" của số ở hàng trên cùng. */
const CLIMB_MS = 520;

/**
 * Tháp mực: năm tầng quanh tầng sắp đánh, dưới → trên (DOM theo thứ tự tăng để trình đọc màn hình đọc từ thấp lên; CSS lật `column-reverse`).
 * Ngọn tháp chìm vào sương; tầng đã qua thếp kim, tầng sắp đánh viền ngọc thở nhẹ, tầng tinh anh / Ải Chủ có ấn riêng.
 * Khi cửa sổ dời (leo lên một tầng), cả chồng tầng trượt từ chỗ cũ về chỗ mới nên tầng vừa qua "lún" xuống dưới chân, tầng mới nổi ra từ sương.
 */
function TowerSpire({ rungs, locked }: { rungs: TowerRung[]; locked: boolean }) {
  const stack = useRef<HTMLOListElement | null>(null);
  const start = rungs[0]?.floor ?? 1;
  const last = useRef(start);
  useLayoutEffect(() => {
    const d = start - last.current;
    last.current = start;
    const el = stack.current;
    const h = (el?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
    if (!el || d === 0 || Math.abs(d) > 3 || !h || inkMotionOff()) return;
    const a = play(el, [{ transform: `translateY(${-d * h}px)` }, { transform: 'translateY(0px)' }], CLIMB_MS, MIST_EASE);
    return () => a?.cancel();
  }, [start]);
  return (
    <div className="tw-spire" data-locked={locked ? '1' : undefined} aria-hidden="true">
      <i className="tw-finial" />
      <div className="tw-tilt">
        <ol ref={stack} className="tw-stack">
          {rungs.map((r) => (
            <li
              key={r.floor}
              className="tw-rung"
              data-state={r.state}
              data-kind={r.kind === 'normal' ? undefined : r.kind}
              data-best={r.best ? '1' : undefined}
            >
              <i className="tw-eave" />
              <span className="tw-fl">
                {r.kind !== 'normal' && <TmIcon name={r.kind === 'boss' ? 'boss' : 'sword'} size={12} />}
                <b>{r.floor}</b>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <i className="tw-base" />
    </div>
  );
}

/** Dấu "Kỷ lục mới": ấn kim, vệt lá vàng quét qua MỘT lần khi vừa hiện (cùng vệt của hàng trên cùng). */
function NewBest() {
  const glint = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (inkMotionOff()) return;
    const a = play(glint.current, topGlint(), TOP_GLINT_MS * 1.4);
    return () => a?.cancel();
  }, []);
  return (
    <span className="tw-best" data-testid="idle-tower-newbest">
      {I('tower.newbest')}
      <span className="tm-cur-glint">
        <i ref={glint} />
      </span>
    </span>
  );
}

/**
 * Đạp Thiên Tháp: mở lượt leo, đánh từng tầng (HP/MP mang sang, thua thì dừng), xem kỷ lục mùa và toàn thời. Server quyết định mọi thứ.
 * Vòng tinh chỉnh #C2 ("Cổ Tịch Sống"): thẻ đầu có tháp mực năm tầng + tên tháp trên vệt mực + hai ấn kỷ lục số thư pháp; nút cọ kim `tm-weighty`;
 * dòng kết quả nổi lên từ sương, Kỷ lục mới lóe lá vàng; bảng Tháp của nhóm thành "bảng vàng" (TowerBoard.tsx). Chỉ đọc số server gửi.
 * Vòng #C36 (khu leo dưới thẻ đầu): luật = mảnh giấy xé có nét cọ dọc; nút leo đứng trên vũng mực loang (rê loang rộng, nhấn lún);
 * dòng kết quả = "nhật ký leo": ấn số tầng đóng xuống, mực loang từ trái sang, nét cọ ngọc theo máu còn mang sang tầng sau.
 */
export function TowerPanel({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [err, setErr] = useState<IdleErr | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ floor: number; won: boolean; newBest: boolean; hpFrac: number } | null>(null);
  const tw = v.tower;
  const locked = v.level < tw.minLevel;
  const inRun = tw.runNext > 0;
  const go = async (start: boolean): Promise<void> => {
    if (!api.tower || busy) return;
    setBusy(true);
    const pills = pillPick.prune(v.bag);
    const r = await api.tower(start, pills);
    setBusy(false);
    if (!r.ok) return setErr(r.err);
    setErr(null);
    if (pills.length) pillPick.clear();
    const t = r.battle.tower;
    if (t) setLast({ floor: t.floor, won: r.battle.winner === 'A', newBest: t.newBest, hpFrac: t.hpFrac });
  };
  return (
    <div className="idle-screen tw tm-weighty" data-testid="idle-tower">
      <section className="tw-head">
        <TowerSpire rungs={towerRungs(tw.seasonBest, tw.runNext)} locked={locked} />
        <div className="tw-head-b">
          <span className="tw-title">
            {/* dấu Đạp Thiên Tháp: tháp chín tầng nét cọ (atlas `tm`) */}
            <TmArt id="tower_mark" size={40} fallback="up" />
            <h4 className="tw-swash">{term('tower')}</h4>
          </span>
          <small className="tw-season">{I('tower.season', { n: tw.season + 1, left: timeLeft(tw.seasonEndsAt - v.now) })}</small>
          <div className="tw-recs">
            <div className="tw-rec" data-tone="gold">
              <InkRing size={54} tone="gold">
                <PulseText value={tw.seasonBest}>{tw.seasonBest}</PulseText>
              </InkRing>
              <small>{I('tower.best.season')}</small>
            </div>
            <div className="tw-rec">
              <InkRing size={54}>
                <PulseText value={tw.allTime}>{tw.allTime}</PulseText>
              </InkRing>
              <small>{I('tower.best.all')}</small>
            </div>
          </div>
        </div>
      </section>
      <p className="tw-rule">{I('tower.rule', { elite: TOWER_ELITE_EVERY, boss: TOWER_BOSS_EVERY, max: TOWER_MAX_FLOOR })}</p>
      {tw.settled && (
        <p className="tw-settled" data-testid="idle-tower-settled">
          {I('tower.settled', { floor: tw.settled.floor, linh: tw.settled.linhThach, ores: tw.settled.ores })}
        </p>
      )}
      {locked ? (
        <div className="tw-act">
          <BrushButton variant="gold" size="l" icon="up" locked title={I('tower.need', { n: tw.minLevel })}>
            {I('tower.start')}
          </BrushButton>
          <small className="idle-dim tw-need">{I('tower.need', { n: tw.minLevel })}</small>
        </div>
      ) : !api.tower ? (
        <p className="idle-note">{I('tower.local')}</p>
      ) : (
        <div className="tw-act" data-run={inRun ? '1' : undefined}>
          <PillPicker v={v} />
          {inRun ? (
            <BrushButton variant="gold" size="l" icon="up" disabled={busy} onClick={() => void go(false)} data-testid="idle-tower-next">
              {I('tower.next', { n: tw.runNext })}
            </BrushButton>
          ) : (
            <BrushButton variant="gold" size="l" icon="up" disabled={busy} onClick={() => void go(true)} data-testid="idle-tower-start">
              {I('tower.start')}
            </BrushButton>
          )}
        </div>
      )}
      {last && (
        <p
          className="tw-last"
          key={`${last.floor}:${last.won ? 1 : 0}`}
          data-won={last.won ? '1' : '0'}
          role="status"
          data-testid="idle-tower-last"
        >
          {/* ấn số tầng vừa đánh đóng xuống (chỉ hình; câu đầy đủ ở dòng chữ) */}
          <i className="tw-last-seal" aria-hidden="true">
            {last.floor}
          </i>
          <span className="tw-last-t">
            <span>
              {last.won ? I('tower.last.win', { n: last.floor, hp: Math.round(last.hpFrac * 100) }) : I('tower.last.lose', { n: last.floor })}
            </span>
            {/* máu mang sang tầng sau: nét cọ ngọc (chỉ hình, số đã ở câu trên) */}
            {last.won && <i className="tw-hp" aria-hidden="true" style={{ '--tw-hp': Math.max(0, Math.min(1, last.hpFrac)) } as CSSProperties} />}
          </span>
          {last.newBest && <NewBest />}
        </p>
      )}
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
      <TowerBoard api={api} />
      <small className="idle-dim tw-hint">{I('tower.reward.hint', { n: TOWER_BOSS_EVERY })}</small>
    </div>
  );
}
