import { useEffect, useRef, useState } from 'react';
import { TICKS_PER_SEC, type IdleBattleMsg } from '@dtl/shared';
import { t } from '@dtl/content';
import { Button } from '../u2/win';
import type { IdleApi } from './api';
import { I, bossName, fmt, stageName } from './common';
import { type LogLine, type ReplayState, advanceReplay, hpFractions, newReplay, totalTicks } from './replay';
import { getStageProbe } from './stageProbe';
import { HomeView } from './HomeHud';
import { stageOf } from './model';
import { IDLE_BOSSES } from './model';

export const SPEEDS = [1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];

const monName = (id?: string): string => (id ? t('mon.' + id) : '');

function logText(l: LogLine): string {
  const who = l.src === 0 ? I('log.you') : I('log.foe');
  switch (l.kind) {
    case 'wave':
      return I('log.wave', { n: l.v ?? 0 });
    case 'enrage':
      return I('log.enrage');
    case 'death':
      return l.dst === 0 ? I('log.you_fall') : I('log.kill', { mon: monName(l.mon) });
    case 'cast':
      return l.src === 0 ? I('log.cast', { skill: l.skill === 'basic' ? I('log.basic') : l.skill === 'special' ? I('log.special') : t('skill.' + l.skill + '.name') }) : '';
    case 'heal':
      return I('log.heal', { who, v: fmt(l.v ?? 0) });
    default:
      return I(l.kind === 'crit' ? 'log.crit' : 'log.hit', { who, v: fmt(l.v ?? 0) });
  }
}

/** Phần thân HUD tách ra để test/ảnh tĩnh dùng trực tiếp trên một trạng thái phát lại. */
export function BattleView({ msg, state, speed, onSpeed, onSkip }: { msg: IdleBattleMsg; state: ReplayState; speed: Speed; onSpeed: (s: Speed) => void; onSkip: () => void }) {
  // nhật ký chữ ẩn mặc định (sân khấu 3D đã có số sát thương, banner đợt, thanh máu); bấm "Nhật ký" để xem
  const [showLog, setShowLog] = useState(false);
  const f = hpFractions(state, msg);
  const stage = stageOf(msg.stage);
  const boss = msg.kind === 'boss' ? IDLE_BOSSES.find((b) => b.stage === msg.stage && b.tier === msg.tier) : null;
  const waves = msg.kind === 'farm' ? stage.waves.length : 1;
  const lines = state.log.filter((l) => logText(l)).slice(-6);
  const done = state.ended;
  return (
    <div className="idle-ui idle-hud" data-testid="idle-hud" data-enraged={state.enraged ? '1' : undefined}>
      <div className="idle-hud-top">
        <b>{msg.kind === 'tower' ? I('hud.tower') : boss ? bossName(boss.id) : stageName(msg.stage)}</b>
        <span className="idle-dim">
          {I('hud.tier', { n: msg.tier })} · {I('hud.wave', { n: Math.max(1, state.wave), max: waves })}
          {state.enraged ? ' · ' + I('hud.enrage') : ''}
        </span>
      </div>
      <div className="idle-hud-bars">
        <div className="idle-bar idle-bar-hp" role="progressbar" aria-label={I('hud.you')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f.you * 100)}>
          <i style={{ width: `${f.you * 100}%` }} />
          <span>{I('hud.you')} {Math.round(f.you * 100)}%</span>
        </div>
        <div className="idle-bar idle-bar-foe" role="progressbar" aria-label={I('hud.foe')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f.foe * 100)}>
          <i style={{ width: `${f.foe * 100}%` }} />
          <span>{I('hud.foe')} {Math.round(f.foe * 100)}%</span>
        </div>
      </div>
      {showLog && (
        <ul className="idle-hud-log" aria-live="off">
          {lines.map((l, i) => (
            <li key={l.t + ':' + i} data-k={l.kind}>
              {logText(l)}
            </li>
          ))}
        </ul>
      )}
      <div className="idle-hud-ctl">
        <Button size="s" pressed={showLog} onClick={() => setShowLog((v) => !v)} data-testid="idle-hud-logtoggle">
          {I('hud.log')}
        </Button>
        {done ? (
          <b className="idle-hud-result" data-win={msg.winner === 'A' ? '1' : '0'} data-testid="idle-hud-result">
            {msg.winner === 'A' ? I('hud.win') : msg.winner === 'timeout' ? I('hud.timeout') : I('hud.lose')}
          </b>
        ) : (
          <span className="idle-btnrow" role="group" aria-label={I('hud.speed')}>
            {SPEEDS.map((sp) => (
              <Button key={sp} size="s" pressed={sp === speed} onClick={() => onSpeed(sp)}>
                ×{sp}
              </Button>
            ))}
            <Button size="s" onClick={onSkip}>
              {I('hud.skip')}
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * HUD trận (mép trên giữa): hai thanh máu, đợt, tốc độ ×1/×2/×4, nhật ký, kết quả. Phát lại `api.battle()`;
 * ở bản cục bộ tự gọi `tickFarm()` khi đang cày và trận trước đã xong (server thật đẩy `IDLE_S.BATTLE` theo `nextInSec`).
 */
export function BattleHud({ api, autoFarm = true, variant = 'classic' }: { api: IdleApi; autoFarm?: boolean; variant?: 'classic' | 'home' }) {
  const [msg, setMsg] = useState<IdleBattleMsg | null>(() => api.battle());
  const [speed, setSpeed] = useState<Speed>(1);
  const [, force] = useState(0);
  const st = useRef<ReplayState | null>(null);
  const clock = useRef(0);
  // theo dõi trận mới do bất kỳ nơi nào tạo (boss, cày)
  useEffect(() => api.subscribe(() => {
    const b = api.battle();
    setMsg((cur) => (b && b !== cur ? b : cur));
  }), [api]);
  useEffect(() => {
    if (!msg) return;
    st.current = newReplay(msg);
    clock.current = 0;
    force((n) => n + 1);
  }, [msg]);
  useEffect(() => {
    if (!msg) return;
    let raf = 0;
    let prev = performance.now();
    let pause = 0;
    const loop = (now: number) => {
      const s = st.current;
      if (s && !s.ended) {
        const pr = getStageProbe();
        if (pr && pr.battleId() === msg.id) {
          // cùng trận với sân khấu 3D: theo đồng hồ của sân khấu (khớp cảnh, tốc độ, hit-stop)
          clock.current = pr.time() * TICKS_PER_SEC;
          if (pr.speed() !== speed) setSpeed(pr.speed());
        } else clock.current += ((now - prev) / 1000) * speed * TICKS_PER_SEC;
        // Mọi thứ HUD hiển thị (máu, đợt, cuồng nộ, kết quả, nhật ký) chỉ đổi khi có sự kiện mới được áp: không vẽ lại React ở
        // những khung không có sự kiện (trước đây vẽ lại mỗi khung, 120 lần/giây trên màn 120 Hz).
        const at = s.cursor;
        advanceReplay(s, msg, Math.min(clock.current, totalTicks(msg) + 1));
        if (s.cursor !== at) force((n) => n + 1);
      } else if (s?.ended && autoFarm && api.view().farm) {
        pause += now - prev;
        if (pause > 1500 / speed) {
          pause = 0;
          api.tickFarm();
        }
      }
      prev = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [msg, speed, api, autoFarm]);
  if (!msg || !st.current) return null;
  const onSpeed = (sp: Speed): void => {
    setSpeed(sp);
    getStageProbe()?.setSpeed(sp);
  };
  const onSkip = (): void => {
    getStageProbe()?.skip();
    advanceReplay(st.current!, msg, totalTicks(msg) + 1);
    force((n) => n + 1);
  };
  if (variant === 'home') return <HomeView api={api} msg={msg} state={st.current} speed={speed} onSpeed={onSpeed} onSkip={onSkip} />;
  return <BattleView msg={msg} state={st.current} speed={speed} onSpeed={onSpeed} onSkip={onSkip} />;
}
