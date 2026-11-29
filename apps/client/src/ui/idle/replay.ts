/**
 * Phát lại nhật ký trận (`IdleBattleMsg.events`) cho HUD: thuần dữ liệu, không DOM. Client không tính kết quả, chỉ dựng lại thanh máu,
 * đợt, và nhật ký từ sự kiện server gửi (`spawn/wave/cast/hit/heal/death/enrage/end`). Tick = 0,1 s (`TICKS_PER_SEC`).
 */
import { TICKS_PER_SEC, type IdleBattleMsg, type IdleEvent } from '@dtl/shared';

export interface LogLine {
  t: number;
  kind: 'cast' | 'hit' | 'crit' | 'death' | 'wave' | 'enrage' | 'heal';
  /** id chiêu hoặc quái; `src`/`dst` là phe: 0 = người chơi, 1 = địch. */
  skill?: string;
  mon?: string;
  v?: number;
  src?: 0 | 1;
  dst?: 0 | 1;
}

export interface ReplayState {
  /** Tick đã phát tới. */
  tick: number;
  /** Chỉ số sự kiện kế tiếp chưa xử lý. */
  cursor: number;
  hp: number[];
  present: boolean[];
  dead: boolean[];
  wave: number;
  /** Chỉ số thực thể địch thuộc đợt hiện tại. */
  waveSet: number[];
  enraged: boolean;
  ended: boolean;
  log: LogLine[];
}

export const LOG_MAX = 40;

export function newReplay(msg: IdleBattleMsg): ReplayState {
  const n = Math.max(0, ...msg.entities.map((e) => e.idx)) + 1;
  const hp = new Array<number>(n).fill(0);
  for (const e of msg.entities) hp[e.idx] = e.hpMax;
  const present = new Array<boolean>(n).fill(false);
  for (const e of msg.entities) if (e.team === 0) present[e.idx] = true; // PvE: người chơi có mặt từ đầu, không có sự kiện spawn
  return { tick: 0, cursor: 0, hp, present, dead: new Array<boolean>(n).fill(false), wave: 0, waveSet: [], enraged: false, ended: false, log: [] };
}

const teamOf = (msg: IdleBattleMsg, idx: number | undefined): 0 | 1 => (msg.entities.find((e) => e.idx === idx)?.team ?? 1) as 0 | 1;
const idOf = (msg: IdleBattleMsg, idx: number | undefined): string | undefined => msg.entities.find((e) => e.idx === idx)?.id;

function apply(s: ReplayState, msg: IdleBattleMsg, e: IdleEvent): void {
  const line = (l: Omit<LogLine, 't'>): void => {
    s.log.push({ t: e.t, ...l });
    if (s.log.length > LOG_MAX) s.log.shift();
  };
  switch (e.e) {
    case 'spawn':
      if (e.a !== undefined) {
        s.present[e.a] = true;
        if (teamOf(msg, e.a) === 1 && !s.waveSet.includes(e.a)) s.waveSet.push(e.a);
      }
      break;
    case 'wave':
      s.wave = e.v ?? s.wave + 1;
      s.waveSet = [];
      line({ kind: 'wave', v: s.wave });
      break;
    case 'cast':
      line({ kind: 'cast', skill: e.s, src: teamOf(msg, e.a) });
      break;
    case 'hit':
      if (e.b !== undefined) s.hp[e.b] = Math.max(0, (s.hp[e.b] ?? 0) - (e.v ?? 0));
      line({ kind: e.c ? 'crit' : 'hit', v: e.v, skill: e.s, src: teamOf(msg, e.a), dst: teamOf(msg, e.b) });
      break;
    case 'heal': {
      const max = msg.entities.find((x) => x.idx === e.a)?.hpMax ?? 0;
      if (e.a !== undefined) s.hp[e.a] = Math.min(max, (s.hp[e.a] ?? 0) + (e.v ?? 0));
      if (e.s) line({ kind: 'heal', v: e.v, skill: e.s, src: teamOf(msg, e.a) });
      break;
    }
    case 'death':
      if (e.b !== undefined) {
        s.dead[e.b] = true;
        s.hp[e.b] = 0;
      }
      line({ kind: 'death', mon: idOf(msg, e.b), dst: teamOf(msg, e.b) });
      break;
    case 'enrage':
      s.enraged = true;
      line({ kind: 'enrage' });
      break;
    case 'end':
      s.ended = true;
      break;
    default:
      break;
  }
}

/** Phát tới `tick` (chỉ tiến). Trả chính `s`. */
export function advanceReplay(s: ReplayState, msg: IdleBattleMsg, tick: number): ReplayState {
  while (s.cursor < msg.events.length && msg.events[s.cursor]!.t <= tick) apply(s, msg, msg.events[s.cursor++]!);
  s.tick = Math.max(s.tick, tick);
  return s;
}

/** Tỉ lệ máu (0..1) phe người chơi và đợt địch hiện tại. */
export function hpFractions(s: ReplayState, msg: IdleBattleMsg): { you: number; foe: number } {
  const frac = (idxs: number[]): number => {
    let hp = 0;
    let max = 0;
    for (const i of idxs) {
      const m = msg.entities.find((x) => x.idx === i)?.hpMax ?? 0;
      max += m;
      hp += s.hp[i] ?? 0;
    }
    return max > 0 ? hp / max : 1;
  };
  const you = msg.entities.filter((e) => e.team === 0 && s.present[e.idx]).map((e) => e.idx);
  return { you: frac(you), foe: frac(s.waveSet) };
}

export const totalTicks = (msg: IdleBattleMsg): number => Math.max(1, Math.round(msg.seconds * TICKS_PER_SEC));
