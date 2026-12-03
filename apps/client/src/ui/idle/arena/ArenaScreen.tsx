import { useEffect, useRef, useState } from 'react';
import { TICKS_PER_SEC, type PvpBattleMsg, type PvpErr, type PvpOpponent } from '@dtl/shared';
import { BrushButton, InkRing } from '../../u2/tm';
import './arena.css';
import { I, Sec, fmt, term } from '../common';
import { type ArenaApi, useArenaView } from './arenaApi';
import { daysLeft, minutesLeft, rewardParts, roundHp, roundTicks } from './model';
import { PortraitArt, TmArt, playerPortraitId, pvpTierArtId } from '../TmArt';
import { EmptyArt } from '../ScreenArt';

const tierName = (t: string): string => I('arena.tier.' + t);
const pathName = (p: string): string => I('arena.path.' + p);
const errText = (e: PvpErr): string => I('arena.err.' + e);
const oppName = (o: { name: string; ghost: boolean }): string => (o.ghost ? term('shadow') : o.name);

/** Phát lại hai lượt của một trận (thanh máu từ sự kiện server gửi) rồi hiện kết quả, Đạo Vị đổi và thưởng. */
export function ArenaBattle({ battle, onClose }: { battle: PvpBattleMsg; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [tick, setTick] = useState(0);
  const clock = useRef(0);
  const r = battle.rounds[round];
  const done = round >= battle.rounds.length - 1 && !!r && tick >= roundTicks(r) + 5;
  useEffect(() => {
    if (!r) return;
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      clock.current += ((now - prev) / 1000) * TICKS_PER_SEC;
      prev = now;
      const total = roundTicks(r) + 5;
      if (clock.current >= total) {
        if (round < battle.rounds.length - 1) {
          clock.current = 0;
          setTick(0);
          setRound(round + 1);
          return;
        }
        setTick(total);
        return;
      }
      setTick(clock.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [battle, round, r]);
  if (!r) return null;
  const hp = roundHp(r, tick);
  // Lượt đổi bên: phe A là phòng thủ.
  const you = r.swapped ? hp.b : hp.a;
  const foe = r.swapped ? hp.a : hp.b;
  const parts = rewardParts(battle.reward);
  const skip = (): void => {
    clock.current = 0;
    setRound(battle.rounds.length - 1);
    setTick(roundTicks(battle.rounds[battle.rounds.length - 1] ?? r) + 5);
  };
  return (
    <div className="idle-ui idle-hud idle-arena-battle" data-testid="arena-battle" role="dialog" aria-label={term('arena')}>
      <div className="idle-hud-top">
        <b>{oppName(battle.opp)}</b>
        <span className="idle-dim">
          {I('arena.round', { n: Math.min(round + 1, 2) })}
          {r.swapped ? ' · ' + I('arena.round.swapped') : ''}
        </span>
      </div>
      <div className="idle-hud-bars">
        <div className="idle-bar idle-bar-hp" role="progressbar" aria-label={I('hud.you')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(you * 100)}>
          <i style={{ width: `${you * 100}%` }} />
          <span>
            {I('hud.you')} {Math.round(you * 100)}%
          </span>
        </div>
        <div className="idle-bar idle-bar-foe" role="progressbar" aria-label={I('hud.foe')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(foe * 100)}>
          <i style={{ width: `${foe * 100}%` }} />
          <span>
            {oppName(battle.opp)} {Math.round(foe * 100)}%
          </span>
        </div>
      </div>
      <div className="idle-hud-ctl">
        {done ? (
          <>
            <b className="idle-hud-result" data-win={battle.won ? '1' : '0'} data-testid="arena-result">
              {battle.won ? I('arena.win') : I('arena.lose')}
            </b>
            <span className="idle-dim" data-testid="arena-delta">
              {I('arena.delta', { d: (battle.ratingDelta > 0 ? '+' : '') + battle.ratingDelta, r: battle.rating })}
            </span>
            <span className="idle-dim">{parts.length ? parts.map(([k, n]) => I('arena.reward.' + k, { n: fmt(n), coin: term('arenaCoin') })).join(' · ') : I('arena.reward.none')}</span>
            <BrushButton size="s" variant="gold" onClick={onClose} data-testid="arena-close">
              {I('arena.close')}
            </BrushButton>
          </>
        ) : (
          <BrushButton size="s" onClick={skip} data-testid="arena-skip">
            {I('arena.skip')}
          </BrushButton>
        )}
      </div>
    </div>
  );
}

/** Chữ đầu tên làm "ấn" chân dung tròn (chưa có tranh người chơi); Phân Ảnh dùng chữ đầu của thuật ngữ. */
const seal = (name: string): string => Array.from(name.trim())[0]?.toUpperCase() ?? '?';

/**
 * Màn Luận Đạo Đài (concept ns03 "Thủy Mặc sống"): thẻ Đạo Vị số thư pháp lớn trong vòng mực kim, phòng thủ, 5 đối thủ gợi ý (ấn chữ đầu tên,
 * Phân Ảnh gắn nhãn), "bảng vàng" xếp hạng mùa (khung gỗ mực viền kim, ba hạng đầu số trên vệt kim + vệt kim dưới dòng), thưởng mùa.
 */
export function ArenaScreen({ api }: { api: ArenaApi }) {
  const v = useArenaView(api);
  const [err, setErr] = useState<PvpErr | null>(null);
  const [busy, setBusy] = useState(false);
  const [battle, setBattle] = useState<PvpBattleMsg | null>(null);
  const [board, setBoard] = useState(() => api.board());
  useEffect(() => {
    void api.refreshState();
    void api.loadBoard();
  }, [api]);
  useEffect(() => api.subscribe(() => setBoard(api.board())), [api]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  if (!v) {
    return (
      <div className="idle-screen" data-testid="idle-arena">
        <p className="idle-note" role="status">
          {I('remote.connecting')}
        </p>
      </div>
    );
  }
  const clock = Math.max(now, v.now);
  const run = async (p: Promise<{ ok: boolean; err?: PvpErr }>): Promise<void> => {
    setBusy(true);
    const r = await p;
    setBusy(false);
    setErr(r.ok ? null : (r.err ?? 'internal'));
  };
  const attack = async (o: PvpOpponent): Promise<void> => {
    setBusy(true);
    const r = await api.attack(o.id);
    setBusy(false);
    if (r.ok) {
      setErr(null);
      setBattle(r.battle);
      void api.loadBoard();
    } else setErr(r.err);
  };
  if (!v.gate.ok)
    return (
      <div className="idle-screen" data-testid="idle-arena">
        <Sec title={term('arena')}>
          <EmptyArt kind="locked">{I('arena.gate', { n: v.gate.minLevel })}</EmptyArt>
        </Sec>
      </div>
    );
  const lockMin = v.defense ? minutesLeft(v.defense.lockedUntil, clock) : 0;
  const refreshMin = minutesLeft(v.canRefreshAt, clock);
  return (
    <div className="idle-screen ld" data-testid="idle-arena">
      {v.claim && (
        <section className="ld-claim">
          <TmArt id={pvpTierArtId(v.claim.tier)} size={40} fallback="seal" />
          <b>{I('arena.claim', { n: v.claim.season + 1, tier: tierName(v.claim.tier), rank: v.claim.rank })}</b>
          <small className="idle-dim">{rewardParts(v.claim.reward).map(([k, n]) => I('arena.reward.' + k, { n: fmt(n), coin: term('arenaCoin') })).join(' · ')}</small>
          <BrushButton variant="gold" icon="seal" disabled={busy} onClick={() => void run(api.claim())} data-testid="arena-claim">
            {I('arena.claim.btn')}
          </BrushButton>
        </section>
      )}
      <section className="ld-head">
        <InkRing size={84} tone="gold">
          <span className="ld-rating" data-testid="arena-rating">
            {v.rating}
            <small>{tierName(v.tier)}</small>
          </span>
        </InkRing>
        <div className="ld-head-b">
          <b className="ld-swash">{term('arena')}</b>
          <small className="idle-dim">
            {term('arenaRank')} · {I('arena.season', { n: v.season + 1, d: daysLeft(v.seasonEndsAt, clock) })}
          </small>
          <span className="ld-rec">
            <span>{I('arena.record', { w: v.wins, l: v.losses })}</span>
            <b data-testid="arena-attempts">{I('arena.attempts', { n: v.attemptsLeft, max: 5 })}</b>
          </span>
        </div>
        {/* Đạo Vị hiện tại: thẻ bài mực Thủy Mặc (atlas `tm`) */}
        <TmArt id={pvpTierArtId(v.tier)} size={56} fallback="seal" className="ld-tier-art" />
      </section>
      <section className="ld-def">
        <span>
          <b>{I('arena.defense')}</b>
          <small className="idle-dim">{v.defense ? I('arena.defense.lc', { lc: fmt(v.defense.lc) }) : I('arena.defense.none')}</small>
          <small className="idle-dim">{I('arena.defense.note')}</small>
        </span>
        <BrushButton size="s" disabled={busy || lockMin > 0} onClick={() => void run(api.setDefense())} data-testid="arena-defense">
          {lockMin > 0 ? I('arena.defense.locked', { m: lockMin }) : I('arena.defense.update')}
        </BrushButton>
      </section>
      <section className="ld-opps">
        <h4 className="ld-h">
          <span>{I('arena.opponents')}</span>
          <BrushButton size="s" variant="text" disabled={busy || refreshMin > 0} onClick={() => void run(api.list(true))} data-testid="arena-refresh">
            {refreshMin > 0 ? I('arena.refresh.in', { m: refreshMin }) : I('arena.refresh')}
          </BrushButton>
        </h4>
        <ul className="ld-list" data-testid="arena-opponents">
          {v.opponents.map((o) => (
            <li key={o.id} className="ld-opp" data-ghost={o.ghost ? '1' : undefined} data-testid={'arena-opp-' + o.id}>
              {/* chân dung theo hướng tu (Kiếm tu / Lâm Thồn); bóng ảnh mờ xám (arena.css) */}
              <span className="ld-por">
                <PortraitArt id={playerPortraitId(o.path)} size={40} fallback="user" />
              </span>
              <span className="ld-opp-b">
                <b>{oppName(o)}</b>
                <small className="idle-dim">
                  {I('arena.foe', { level: o.level, path: pathName(o.path) })} · {o.rating} {tierName(o.tier)}
                  {o.ghost ? ' · ' + I('arena.ghost.note') : ''}
                </small>
              </span>
              <BrushButton size="s" variant="gold" icon="sword" disabled={busy || v.attemptsLeft <= 0} onClick={() => void attack(o)}>
                {I('arena.challenge')}
              </BrushButton>
            </li>
          ))}
        </ul>
      </section>
      {err && (
        <p className="idle-note" role="alert" data-testid="arena-err">
          {errText(err)}
        </p>
      )}
      <section className="ld-board">
        <h4 className="ld-board-h">{I('arena.board')}</h4>
        {board.length === 0 ? (
          <EmptyArt kind="pvp" className="is-compact">{I('arena.board.empty')}</EmptyArt>
        ) : (
          <ol className="ld-rank" data-testid="arena-board">
            {board.map((b) => (
              <li key={b.rank} data-top={b.rank <= 3 ? '1' : undefined} data-mine={b.mine ? '1' : undefined}>
                <i className="ld-no">{b.rank}</i>
                <i className="ld-seal" aria-hidden="true">
                  {seal(b.name)}
                </i>
                <span className="ld-rank-b">
                  <b>{b.name}</b>
                  <small className="idle-dim ld-tier-line">
                    <TmArt id={pvpTierArtId(b.tier)} size={18} fallback="seal" />
                    {tierName(b.tier)} · {I('arena.record', { w: b.wins, l: b.losses })}
                  </small>
                </span>
                <b className="ld-pts">{b.rating}</b>
              </li>
            ))}
          </ol>
        )}
      </section>
      {battle && <ArenaBattle battle={battle} onClose={() => setBattle(null)} />}
    </div>
  );
}
