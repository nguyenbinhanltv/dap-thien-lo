// Miền Ải Chủ: thử Ải Chủ (giãn cách, đan), trận Ải Chủ chính thức. CHỈ di chuyển mã từ service.ts (Q3).
import {
  IDLE_C,
  applyReward,
  bossAt,
  applyPills,
  consumePills,
  pillsValid,
  questEvent,
  levelUp,
  makeRng,
  stageUnlocked,
  type IdleBattleMsg,
  type IdleClientMsg,
  type IdleStageDef,
} from '@dtl/shared';
import { ITEM_SYS } from '@dtl/content';
import { bossBattle, buildOfState } from '@dtl/content/idle-build';
import type { IdleService } from './service';
import { ok, fail, none, snapshot, diff, battleMsg, ORE_BY_REALM, type Session, type IdleOutput } from './core';

/** Giãn cách tối thiểu giữa hai lần thử Ải Chủ (ms). */
export const BOSS_COOLDOWN_MS = 10_000;

export function bossRun(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.BOSS }>): IdleOutput {
  const rid = msg.reqId;
  const stage = svc.stage(msg.stage);
  const boss = stage && bossAt(svc.deps.data, stage.id, msg.tier);
  if (!stage || !boss) return none(fail(rid, 'locked'));
  if (!stageUnlocked(s.st, svc.deps.data, stage) || (s.st.best[stage.id] ?? 0) < boss.tier) return none(fail(rid, 'tier'));
  if (s.st.bossDone.includes(boss.id)) return none(fail(rid, 'boss_done'));
  if (pillsValid(s.st, msg.pills) !== 'ok') return none(fail(rid, 'no_pill'));
  const now = svc.now();
  if (now - s.lastBossAt < BOSS_COOLDOWN_MS) return none(fail(rid, 'busy'));
  s.lastBossAt = now;
  svc.bossAt.set(s.charId, now);
  const b = runBoss(svc, s, stage, boss.tier, rid, msg.pills);
  if (!b) return none(fail(rid, 'internal'));
  return { res: ok(rid), battles: [b], stateChanged: true };
}

export function runBoss(svc: IdleService, s: Session, stage: IdleStageDef, tier: number, rid: number, pills?: readonly string[]): IdleBattleMsg | null {
  const sb = bossBattle(stage.id, tier);
  const def = bossAt(svc.deps.data, stage.id, tier);
  if (!sb || !def) return null;
  const seed = svc.seedOf('boss', s.charId, s.st.seq, def.id);
  const r = svc.simulate(applyPills(buildOfState(s.st), pills), seed, sb, 120);
  const next = structuredClone(s.st);
  const before = snapshot(next);
  const leveledFrom = next.level;
  next.lastReq = rid;
  if (pills?.length) {
    consumePills(next, pills);
    questEvent(next, s.charId, svc.now(), 'pill_use', pills.length);
  }
  if (r.winner === 'A') {
    next.bossDone.push(def.id);
    // Đang cày chính Ải này thì giữ Tầng cao nhất đã thắng (không rơi về Tầng 1 sau khi hạ Ải Chủ).
    if (next.farm && next.farm.stage === stage.id) next.farm.tier = Math.max(next.farm.tier, Math.min(stage.tiers, next.best[stage.id] ?? 0));
    applyReward(next, ITEM_SYS, def.firstClear, 1, 1, makeRng(svc.seedOf('eco', s.charId, s.st.seq)), ORE_BY_REALM);
    levelUp(next, svc.gates);
  }
  const d = diff(before, snapshot(next));
  if (!svc.apply(s, 'boss', next, d.ledger)) {
    svc.sessions.delete(s.charId);
    svc.onDrop?.(s.charId);
    return null;
  }
  s.battleNo++;
  return battleMsg(s.battleNo, 'boss', stage.id, tier, s.battleNo, r, r.winner === 'A' ? { ...d.reward, leveled: next.level > leveledFrom } : null);
}
