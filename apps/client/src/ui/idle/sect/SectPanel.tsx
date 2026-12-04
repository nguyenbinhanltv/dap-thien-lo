import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { IdleErr, SectErr } from '@dtl/shared';
import { BrushBar, BrushButton, PaperCard } from '../../u2/tm';
import { type IdleApi, useIdleView } from '../api';
import { I, fmtTime, term } from '../common';
import { PillPicker } from '../PillPicker';
import { pillPick } from '../pillpick';
import { type SectApi, useSectView } from './sectApi';
import { sectBossName } from './sect';
import '../alch.css';
import './sect.css';
import { PortraitArt } from '../TmArt';
import { EmptyArt } from '../ScreenArt';
import { sealGlyph } from '../TacticsPanel';

/** Khoảnh khắc ấn (chỉ hình, sau khi lệnh thành công): đánh Tông Môn / Nhật Ải Chủ, nhận thưởng hạ boss / tuần. */
type Fx = { kind: 'hit' | 'day' | 'kill' | 'week'; n: number };

/** Ấn chữ đầu tên (luôn có, dưới tranh; tranh chỉ hiện khi ô atlas tải được: CDN lỗi thì ấn là thứ người chơi thấy). */
function Seal({ name, className }: { name: string; className: string }) {
  const g = sealGlyph(name);
  return (
    <span className={className} data-n={g.length} aria-hidden="true">
      {[...g].map((ch, j) => (
        <i key={j}>{ch}</i>
      ))}
    </span>
  );
}

/**
 * Tông Môn Ải Chủ + Nhật Ải Chủ + Công Trạng Bảng (P7-6, kit `tm`; vòng tinh chỉnh #C40 "Cổ Tịch Sống", kiểu ở `sect.css`).
 * Băng tông môn: ấn mực boss tuần (chữ đầu tên, tranh phủ lên khi có) + tên thư pháp + hạn tuần, máu chung thành nét cọ dài, ba ô "của bạn"
 * (Công Trạng lớn nhất, hạng là ấn, lượt), nút Khiêu Chiến trên vũng mực, nút nhận thưởng. Nhật Ải Chủ là dải giấy có ấn riêng; lượt vừa đánh
 * là "ghi chép" mực loang với ấn điểm đóng xuống; Công Trạng Bảng là các dòng cuộn giấy (ấn hạng, tên, nét cọ điểm theo người đầu bảng, lượt).
 * Chỉ hiển thị `SectView` do server dựng; đánh/nhận thưởng gửi `idle.sect.*`; server kiểm lượt, đan, thưởng.
 */
export function SectPanel({ api, sect }: { api: IdleApi; sect: SectApi }) {
  const v = useIdleView(api);
  const s = useSectView(sect);
  const [err, setErr] = useState<SectErr | IdleErr | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ f: number; score: number; won: boolean; echo: string[]; day: boolean; n: number } | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const [fx, setFx] = useState<Fx | null>(null);
  const seq = useRef(0);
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
    const n = ++seq.current;
    setLast({ f: r.battle.f, score: r.battle.score, won: r.battle.winner === 'A', echo: r.battle.echo, day, n });
    setFx({ kind: day ? 'day' : 'hit', n });
  };
  const claim = (what: 'kill' | 'week') =>
    void sect.claim(what).then((r) => {
      setErr(r.ok ? null : r.err);
      if (r.ok) setFx({ kind: what, n: ++seq.current });
    });
  const left = Math.max(0, s.weekEndsAt - s.now);
  const fill = s.target > 0 ? Math.min(s.target, s.total) : 0;
  const down = s.target > 0 && s.total >= s.target;
  const pct = Math.round((100 * fill) / Math.max(1, s.target));
  const boss = sectBossName(s.boss);
  const k = fx?.n ?? 0;
  const top = Math.max(1, ...rows.map((r) => r.score));
  return (
    <div className="idle-screen sp tm-weighty" data-testid="idle-sect">
      <section className="sp-banner tm-mist-rise" data-down={down || undefined} data-fx={fx?.kind}>
        <div className="sp-top">
          {/* ấn tông môn của boss tuần: ấn chữ (luôn có) dưới tranh; boss đã hạ thì nét cọ kim chém chéo qua ấn */}
          <span className="sp-crest" key={'c' + (fx && fx.kind !== 'day' ? k : 0)}>
            <Seal name={boss} className="sp-seal" />
            <PortraitArt id={s.boss} size={64} fallback="boss" tone="gold" />
            <i className="sp-slash" aria-hidden="true" />
          </span>
          <div className="sp-head">
            <small className="sp-kicker">{term('sectBoss')}</small>
            <b className="sp-name">{boss}</b>
            <small className="sp-left">{I('sect.left', { t: fmtTime(left / 1000) })}</small>
          </div>
        </div>
        <div className="sp-hp" key={'h' + (fx?.kind === 'hit' ? k : 0)}>
          <BrushBar value={fill} max={Math.max(1, s.target)} label={I('sect.hp')} tone={down ? 'jade' : 'ink'} text={`${pct}%`} />
          <small className="sp-hp-l">{I('sect.hp')}</small>
        </div>
        {/* "của bạn": Công Trạng (chữ lớn nhất) · hạng (ấn) · lượt; câu đầy đủ ở title */}
        <dl className="sp-mine" title={I('sect.mine', { score: s.myScore, rank: s.myRank || '—', n: s.myAttempts })}>
          <div className="sp-m-score">
            <dt>{term('merit')}</dt>
            <dd key={'s' + (fx?.kind === 'hit' ? k : 0)}>{s.myScore}</dd>
          </div>
          <div className="sp-m-rank" data-top={s.myRank > 0 && s.myRank <= 3 ? s.myRank : undefined}>
            <dt>{I('sect.my.rank')}</dt>
            <dd>{s.myRank || '—'}</dd>
          </div>
          <div className="sp-m-n">
            <dt>{I('sect.my.n')}</dt>
            <dd>{s.myAttempts}</dd>
          </div>
        </dl>
        <div className="sp-act">
          <PillPicker v={v} />
          <BrushButton variant="gold" size="l" icon="sword" locked={s.attemptsLeft <= 0 || busy} title={s.attemptsLeft <= 0 ? I('err.attempts') : undefined} onClick={() => void run(false)} data-testid="idle-sect-hit">
            {I('sect.hit', { n: s.attemptsLeft })}
          </BrushButton>
        </div>
        {(s.killReady || s.weekClaim) && (
          <div className="sp-claims">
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
          </div>
        )}
      </section>
      <PaperCard className="sp-day" locked={s.dayDone}>
        <span className="sp-day-por" key={'d' + (fx?.kind === 'day' ? k : 0)} data-fx={fx?.kind === 'day' || undefined}>
          <Seal name={term('dailyBoss')} className="sp-seal sp-seal-s" />
        </span>
        <span className="sp-day-t">
          <b>{term('dailyBoss')}</b>
          <small>{s.dayDone ? I('sect.day.done') : I('sect.day.rule')}</small>
        </span>
        <BrushButton variant="ink" size="s" icon="sword" locked={s.dayDone || busy} onClick={() => void run(true)} data-testid="idle-day-hit">
          {I('sect.day.go')}
        </BrushButton>
      </PaperCard>
      {last && (
        <p className="sp-last" key={last.n} data-day={last.day || undefined} data-won={last.won || undefined} role="status" data-testid="idle-sect-last">
          {/* ấn điểm Công Trạng vừa ghi đóng xuống (chỉ hình; câu đầy đủ bên cạnh) */}
          <i className="sp-last-seal" aria-hidden="true">
            {last.day ? `${Math.round(last.f * 100)}%` : `+${last.score}`}
          </i>
          <span className="sp-last-t">
            <span>
              {I(last.day ? 'sect.last.day' : 'sect.last', { pct: (last.f * 100).toFixed(1).replace('.', ','), score: last.score })}
              {last.won ? ' · ' + I('sect.last.win') : ''}
            </span>
            {last.echo.length > 0 && <small className="sp-echo">{I('sect.echo', { names: last.echo.join(', ') })}</small>}
          </span>
        </p>
      )}
      {err && (
        <p className="idle-note idle-warn sp-err" role="alert">
          {I('err.' + err)}
        </p>
      )}
      <div className="sp-board-h">
        <BrushButton variant="text" size="s" icon="scroll" selected={showBoard} onClick={() => setShowBoard((b) => !b)} data-testid="idle-sect-board-toggle">
          {term('sectRank')}
        </BrushButton>
      </div>
      {showBoard && (
        <ol className="sp-board" data-testid="idle-sect-board">
          {rows.length === 0 && <li className="idle-dim sp-none">{I('sect.board.none')}</li>}
          {rows.map((r, i) => (
            <li
              key={r.rank}
              className="sp-row tm-mist-rise"
              style={{ '--sp-i': i, '--sp-f': r.score / top } as CSSProperties}
              data-mine={r.mine || undefined}
              data-top={r.rank <= 3 ? r.rank : undefined}
            >
              <b className="sp-rk">{r.rank}</b>
              <span className="sp-who">{r.name}</span>
              <span className="sp-pts">
                <i className="sp-pts-bar" aria-hidden="true" />
                <b>{r.score}</b>
              </span>
              <small className="sp-tries">{I('sect.board.n', { n: r.attempts })}</small>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
