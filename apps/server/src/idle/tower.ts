// Miền Đạp Thiên Tháp: lượt leo, chốt mùa, bảng Tháp. CHỈ di chuyển mã từ service.ts (Q3).
import {
  IDLE_C,
  applyReward,
  applyPills,
  consumePills,
  pillsValid,
  questEvent,
  makeRng,
  simulateBattle,
  TOWER_GAP_MS,
  TOWER_MAX_FLOOR,
  TOWER_MIN_LEVEL,
  pvpSeasonEnd,
  towerReward,
  towerSeasonBest,
  towerSeasonOf,
  towerSeasonReward,
  realmOfLevel,
  TOWER_BOARD_SIZE,
  type IdleBattleMsg,
  type IdleCharState,
  type IdleClientMsg,
  type IdleViewState,
} from '@dtl/shared';
import { ITEM_SYS } from '@dtl/content';
import { buildOfState, IDLE_MARK_RULES, towerBattle } from '@dtl/content/idle-build';
import type { IdleService } from './service';
import { ok, fail, none, snapshot, diff, battleMsg, ORE_BY_REALM, type Session, type IdleOutput } from './core';

export function towerBoard(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.TOWER_BOARD }>): IdleOutput {
  const rid = msg.reqId;
  const season = towerSeasonOf(svc.now());
  const rows = svc.deps.towerBoard?.(season, TOWER_BOARD_SIZE) ?? [];
  return { res: ok(rid), battles: [], stateChanged: false, towerBoard: rows.map((r, i) => ({ rank: i + 1, name: r.name, floor: r.floor, mine: r.charId === s.charId })) };
}

export function towerRun(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.TOWER }>): IdleOutput {
  const rid = msg.reqId;
  if (s.st.level < TOWER_MIN_LEVEL) return none(fail(rid, 'level'));
  if (pillsValid(s.st, msg.pills) !== 'ok') return none(fail(rid, 'no_pill'));
  const now = svc.now();
  if (now - s.towerAt < TOWER_GAP_MS) return none(fail(rid, 'busy'));
  const sealed = settleTowerSeason(svc, s.charId, s.st, now);
  if (sealed.settled) {
    s.st = sealed.st;
    s.towerSettled = sealed.settled;
  }
  if (msg.start) {
    s.tower = { next: 1 };
    delete s.towerSettled;
  }
  else if (!s.tower) return none(fail(rid, 'tower_over'));
  s.towerAt = now;
  const b = runTower(svc, s, rid, now, msg.pills);
  if (!b) return none(fail(rid, 'internal'));
  return { res: ok(rid), battles: [b], stateChanged: true };
}

/**
 * Chốt mùa Tháp cũ: kỷ lục thuộc mùa trước thì trao thưởng một lần (Linh Thạch + Khoáng của cảnh giới) và đặt kỷ lục mùa về 0 (giữ toàn thời),
 * cùng một commit/sổ cái. Gọi lúc vào hub và trước mỗi lượt Tháp (phiên sống qua ranh giới mùa).
 */
export function settleTowerSeason(svc: IdleService, charId: number, st: IdleCharState, now: number): { st: IdleCharState; settled?: { season: number; floor: number; linhThach: number; ores: number } } {
  const season = towerSeasonOf(now);
  const t = st.tower;
  if (!t || t.season >= season) return { st };
  const next = structuredClone(st);
  const r = towerSeasonReward(t.floor);
  if (r.linhThach > 0) next.linhThach += r.linhThach;
  const ore = ORE_BY_REALM[realmOfLevel(st.level)] ?? ORE_BY_REALM[0];
  if (r.ores > 0 && ore) next.ores[ore] = (next.ores[ore] ?? 0) + r.ores;
  next.tower = { season, floor: 0, allTime: t.allTime };
  const delta: Record<string, number> = {};
  if (r.linhThach) delta.linhThach = r.linhThach;
  if (r.ores && ore) delta[`ore:${ore}`] = r.ores;
  const c = svc.commitNext(charId, 'tower', st, next, delta);
  if (!c) return { st };
  return { st: c, ...(r.linhThach > 0 ? { settled: { season: t.season, floor: t.floor, linhThach: r.linhThach, ores: r.ores } } : {}) };
}

export function towerView(svc: IdleService, s: Session): IdleViewState['tower'] {
  const season = towerSeasonOf(svc.now());
  return { season, seasonEndsAt: pvpSeasonEnd(season), seasonBest: towerSeasonBest(s.st.tower, season), allTime: s.st.tower?.allTime ?? 0, runNext: s.tower?.next ?? 0, minLevel: TOWER_MIN_LEVEL, ...(s.towerSettled ? { settled: s.towerSettled } : {}) };
}

/** Một tầng Đạp Thiên Tháp: HP/MP mang sang; thắng thì sang tầng kế, thua/hết tầng thì kết thúc lượt. Thưởng chỉ khi vượt kỷ lục mùa (mỗi tầng nhận một lần mỗi mùa). */
export function runTower(svc: IdleService, s: Session, rid: number, now: number, pills?: readonly string[]): IdleBattleMsg | null {
  const run = s.tower;
  if (!run) return null;
  const floor = run.next;
  const tb = towerBattle(floor);
  if (!tb) {
    s.tower = null;
    return null;
  }
  const seed = svc.seedOf('tower', s.charId, s.st.seq, floor);
  const build = applyPills(buildOfState(s.st), pills);
  const t0 = performance.now();
  const r = simulateBattle({ seed, sideA: build, sideB: tb.sideB, marks: IDLE_MARK_RULES, maxSec: 120, ...(run.hp !== undefined ? { startHp: run.hp } : {}), ...(run.mp !== undefined ? { startMp: run.mp } : {}) });
  svc.battlesRun++;
  svc.battleMs += performance.now() - t0;
  const season = towerSeasonOf(now);
  const best = towerSeasonBest(s.st.tower, season);
  const next = structuredClone(s.st);
  const before = snapshot(next);
  next.lastReq = rid;
  if (pills?.length) {
    consumePills(next, pills);
    questEvent(next, s.charId, svc.now(), 'pill_use', pills.length);
  }
  let newBest = false;
  const won = r.winner === 'A';
  if (won) questEvent(next, s.charId, svc.now(), 'tower_floor', 1);
  if (won && floor > best) {
    newBest = true;
    applyReward(next, ITEM_SYS, towerReward(tb.stage.reward, floor), 1, 1, makeRng(svc.seedOf('eco', s.charId, s.st.seq)), ORE_BY_REALM);
    next.tower = { season, floor, allTime: Math.max(floor, next.tower?.allTime ?? 0) };
  }
  const d = diff(before, snapshot(next));
  if (!svc.apply(s, 'tower', next, d.ledger)) {
    svc.sessions.delete(s.charId);
    svc.onDrop?.(s.charId);
    return null;
  }
  const over = !won || floor >= TOWER_MAX_FLOOR;
  if (over) s.tower = null;
  else s.tower = { next: floor + 1, hp: r.stats.hpEndA, mp: r.stats.mpEndA };
  s.battleNo++;
  const b = battleMsg(s.battleNo, 'tower', tb.stage.id, floor, s.battleNo, r, won && newBest ? { ...d.reward, leveled: false } : null);
  b.tower = { floor, over, newBest, hpFrac: Math.round((r.stats.hpEndA / Math.max(1, build.stats.hp)) * 1000) / 1000 };
  return b;
}
