import { useEffect, useState } from 'react';
import type { IdleErr, SectErr } from '@dtl/shared';
import { BrushBar, BrushButton, InkRing, PaperCard } from '../../u2/tm';
import { type IdleApi, useIdleView } from '../api';
import { I, fmtTime, term } from '../common';
import { PillPicker } from '../PillPicker';
import { pillPick } from '../pillpick';
import { type SectApi, useSectView } from './sectApi';
import { sectBossName } from './sect';
import '../alch.css';
import { PortraitArt } from '../TmArt';
import { EmptyArt } from '../ScreenArt';

/**
 * Tông Môn Ải Chủ + Nhật Ải Chủ + Công Trạng Bảng (P7-6, kit `tm`). Chỉ hiển thị `SectView` do server dựng: thanh máu chung (phần nghìn máu boss
 * cả nhóm đã gây / mục tiêu), lượt còn lại, điểm Công Trạng của mình. Đánh/nhận thưởng gửi `idle.sect.*`; server kiểm lượt, đan, thưởng.
 */
export function SectPanel({ api, sect }: { api: IdleApi; sect: SectApi }) {
  const v = useIdleView(api);
  const s = useSectView(sect);
  const [err, setErr] = useState<SectErr | IdleErr | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ f: number; score: number; won: boolean; echo: string[]; day: boolean } | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  useEffect(() => {
    void sect.refreshState();
  }, [sect]);
  useEffect(() => {
    if (showBoard) void sect.loadBoard();
  }, [showBoard, sect]);
  const rows = sect.board();
  if (!s) return <p className="idle-note">{I('sect.loading')}</p>;
  if (!s.gate.ok) return <EmptyArt kind="locked">{I('sect.need', { n: s.gate.minLevel })}</EmptyArt>;
  const run = async (day: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const pills = pillPick.prune(v.bag);
    const r = await (day ? sect.dayHit(pills) : sect.hit(pills));
    setBusy(false);
    if (!r.ok) return setErr(r.err);
    setErr(null);
    if (pills.length) pillPick.clear();
    setLast({ f: r.battle.f, score: r.battle.score, won: r.battle.winner === 'A', echo: r.battle.echo, day });
  };
  const claim = (what: 'kill' | 'week') => void sect.claim(what).then((r) => setErr(r.ok ? null : r.err));
  const left = Math.max(0, s.weekEndsAt - s.now);
  const fill = s.target > 0 ? Math.min(s.target, s.total) : 0;
  return (
    <div className="idle-screen sp" data-testid="idle-sect">
      <PaperCard className="sp-boss">
        <InkRing size={56} tone="gold">
          <PortraitArt id={s.boss} size={50} />
        </InkRing>
        <b>{sectBossName(s.boss)}</b>
        <small className="idle-dim">{term('sectBoss')} · {I('sect.left', { t: fmtTime(left / 1000) })}</small>
        <BrushBar value={fill} max={Math.max(1, s.target)} label={I('sect.hp')} tone={s.total >= s.target ? 'jade' : 'ink'} text={`${Math.round((100 * fill) / Math.max(1, s.target))}%`} />
        <small>{I('sect.mine', { score: s.myScore, rank: s.myRank || '—', n: s.myAttempts })}</small>
        <PillPicker v={v} />
        <BrushButton variant="gold" size="l" icon="sword" locked={s.attemptsLeft <= 0 || busy} title={s.attemptsLeft <= 0 ? I('err.attempts') : undefined} onClick={() => void run(false)} data-testid="idle-sect-hit">
          {I('sect.hit', { n: s.attemptsLeft })}
        </BrushButton>
        {s.killReady && (
          <BrushButton variant="gold" size="s" icon="scroll" dot dotLabel={I('dot.label')} onClick={() => claim('kill')} data-testid="idle-sect-claim-kill">
            {I('sect.claim.kill')}
          </BrushButton>
        )}
        {s.weekClaim && (
          <BrushButton variant="gold" size="s" icon="scroll" dot dotLabel={I('dot.label')} onClick={() => claim('week')} data-testid="idle-sect-claim-week">
            {I('sect.claim.week', { rank: s.weekClaim.rank })}
          </BrushButton>
        )}
      </PaperCard>
      <PaperCard className="sp-day" locked={s.dayDone}>
        <b>{term('dailyBoss')}</b>
        <small className="idle-dim">{s.dayDone ? I('sect.day.done') : I('sect.day.rule')}</small>
        <BrushButton variant="ink" size="s" icon="sword" locked={s.dayDone || busy} onClick={() => void run(true)} data-testid="idle-day-hit">
          {I('sect.day.go')}
        </BrushButton>
      </PaperCard>
      {last && (
        <p className="idle-note" role="status" data-testid="idle-sect-last">
          {I(last.day ? 'sect.last.day' : 'sect.last', { pct: (last.f * 100).toFixed(1).replace('.', ','), score: last.score })}
          {last.won ? ' · ' + I('sect.last.win') : ''}
          {last.echo.length ? ' · ' + I('sect.echo', { names: last.echo.join(', ') }) : ''}
        </p>
      )}
      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}
      <BrushButton variant="text" size="s" icon="scroll" selected={showBoard} onClick={() => setShowBoard((b) => !b)} data-testid="idle-sect-board-toggle">
        {term('sectRank')}
      </BrushButton>
      {showBoard && (
        <ol className="sp-board" data-testid="idle-sect-board">
          {rows.length === 0 && <li className="idle-dim">{I('sect.board.none')}</li>}
          {rows.map((r) => (
            <li key={r.rank} className={r.mine ? 'sp-mine' : undefined}>
              <b>{r.rank}</b> {r.name} · {r.score} · {I('sect.board.n', { n: r.attempts })}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
