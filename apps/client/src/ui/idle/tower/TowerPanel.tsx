import { useState } from 'react';
import { TOWER_BOSS_EVERY, TOWER_ELITE_EVERY, TOWER_MAX_FLOOR, type IdleErr } from '@dtl/shared';
import { Button } from '../../u2/win';
import { type IdleApi, useIdleView } from '../api';
import { I, Sec, term } from '../common';
import { TowerBoard } from './TowerBoard';
import { PillPicker } from '../PillPicker';
import { pillPick } from '../pillpick';

const timeLeft = (ms: number): string => {
  const left = Math.max(0, ms);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  return d > 0 ? I('tower.left.dh', { d, h }) : I('tower.left.h', { h });
};

/** Đạp Thiên Tháp: mở lượt leo, đánh từng tầng (HP/MP mang sang, thua thì dừng), xem kỷ lục mùa và toàn thời. Server quyết định mọi thứ. */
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
    <Sec title={term('tower')} aside={<small>{I('tower.season', { n: tw.season + 1, left: timeLeft(tw.seasonEndsAt - v.now) })}</small>}>
      <div className="idle-tower" data-testid="idle-tower">
        <div className="idle-row">
          <span>{I('tower.best.season')}</span>
          <b>{I('tower.floor', { n: tw.seasonBest })}</b>
        </div>
        <div className="idle-row">
          <span>{I('tower.best.all')}</span>
          <b>{I('tower.floor', { n: tw.allTime })}</b>
        </div>
        <p className="idle-note">{I('tower.rule', { elite: TOWER_ELITE_EVERY, boss: TOWER_BOSS_EVERY, max: TOWER_MAX_FLOOR })}</p>
        {tw.settled && (
          <p className="idle-note" data-testid="idle-tower-settled">
            {I('tower.settled', { floor: tw.settled.floor, linh: tw.settled.linhThach, ores: tw.settled.ores })}
          </p>
        )}
        {locked ? (
          <p className="idle-note">{I('tower.need', { n: tw.minLevel })}</p>
        ) : !api.tower ? (
          <p className="idle-note">{I('tower.local')}</p>
        ) : (
          <div className="idle-actions idle-actions-left">
            <PillPicker v={v} />
            {inRun ? (
              <Button size="s" variant="primary" disabled={busy} onClick={() => void go(false)} data-testid="idle-tower-next">
                {I('tower.next', { n: tw.runNext })}
              </Button>
            ) : (
              <Button size="s" variant="primary" disabled={busy} onClick={() => void go(true)} data-testid="idle-tower-start">
                {I('tower.start')}
              </Button>
            )}
          </div>
        )}
        {last && (
          <p className="idle-note" data-testid="idle-tower-last">
            {last.won ? I('tower.last.win', { n: last.floor, hp: Math.round(last.hpFrac * 100) }) : I('tower.last.lose', { n: last.floor })}
            {last.newBest ? ` · ${I('tower.newbest')}` : ''}
          </p>
        )}
        {err && (
          <p className="idle-note idle-warn" role="alert">
            {I('err.' + err)}
          </p>
        )}
        <TowerBoard api={api} />
        <small className="idle-dim">{I('tower.reward.hint', { n: TOWER_BOSS_EVERY })}</small>
      </div>
    </Sec>
  );
}
