// Miền cày Ải: bắt đầu/dừng cày, trận cày chính thức, hồ sơ cày cho thu hoạch offline. CHỈ di chuyển mã từ service.ts (Q3).
import {
  IDLE_C,
  applyReward,
  autoOf,
  autoPushStep,
  pushCeiling,
  HERB_DROP_RATE,
  herbOfTier,
  herbTierOf,
  questEvent,
  canEnter,
  levelUp,
  makeRng,
  rewardScale,
  simulateBattle,
  stageUnlocked,
  type IdleBattleMsg,
  type IdleCharState,
  type IdleClientMsg,
  type IdleData,
} from '@dtl/shared';
import { ITEM_SYS } from '@dtl/content';
import { buildOfState, IDLE_MARK_RULES, stageWaves } from '@dtl/content/idle-build';
import type { IdleService } from './service';
import { ok, fail, none, snapshot, diff, battleMsg, ORE_BY_REALM, type Session, type IdleOutput } from './core';

/** Khoảng nghỉ giữa hai trận cày (giây) ngoài thời gian trận: tải màn, hiển thị thưởng. */
export const FARM_GAP_SEC = 3;
/** Thu Hoạch offline với Tự Đẩy Tầng: chỉ lên Tầng khi xác suất thắng ≥ ngưỡng này (điểm cân bằng của luật 3 thắng lên / 2 thua lùi). */
export const PUSH_WIN_PROB = 0.62;

// ---- hồ sơ cày (thu hoạch offline) ----

export interface FarmProfileOut {
  stageId: string;
  tier: number;
  cycleSec: number;
  winProb: number;
  fellBack?: boolean;
}

/**
 * Hồ sơ cày của nhân vật từ mô phỏng chính thức (idle-design mục 8): 5 trận có hạt ở (Ải, Tầng) đang cày → chu kỳ và xác suất thắng;
 * xác suất < 0,5 thì tự lùi tới Tầng thấp nhất còn thắng ≥ 90% (`fellBack`). null = chưa chọn Ải.
 */
export function farmProfile(st: IdleCharState, data: IdleData, seedOf: (...p: (string | number)[]) => number): FarmProfileOut | null {
  const farm = st.farm;
  const stage = farm && data.stages.find((x) => x.id === farm.stage);
  if (!farm || !stage) return null;
  const build = buildOfState(st);
  const probe = (tier: number): { winProb: number; cycleSec: number } => {
    let w = 0;
    let secs = 0;
    for (let i = 0; i < 5; i++) {
      const r = simulateBattle({ seed: seedOf('profile', st.level, stage.id, tier, i), sideA: build, sideB: { waves: stageWaves(stage, tier) }, marks: IDLE_MARK_RULES, noEvents: true });
      if (r.winner === 'A') w++;
      secs += r.seconds;
    }
    return { winProb: w / 5, cycleSec: secs / 5 + FARM_GAP_SEC };
  };
  let tier = Math.min(farm.tier, stage.tiers);
  let p = probe(tier);
  let fellBack = false;
  // Tự Đẩy Tầng (bật): lên Tầng theo trần đang cho phép khi còn thắng đủ (cân bằng của luật thắng 3 lên / thua 2 lùi ≈ tỉ lệ thắng 0,62).
  if (autoOf(st).push && p.winProb >= PUSH_WIN_PROB) {
    const ceiling = pushCeiling(st, data, stage);
    for (let t = tier + 1; t <= ceiling; t++) {
      const q = probe(t);
      if (q.winProb < PUSH_WIN_PROB) break;
      tier = t;
      p = q;
    }
  }
  if (p.winProb < 0.5) {
    for (let t = tier - 1; t >= 1; t--) {
      const q = probe(t);
      tier = t;
      p = q;
      fellBack = true;
      if (q.winProb >= 0.9) break;
    }
  }
  return { stageId: stage.id, tier, cycleSec: p.cycleSec, winProb: p.winProb, ...(fellBack ? { fellBack: true } : {}) };
}

// ---- tiện ích ----

export function farmStart(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.FARM_START }>): IdleOutput {
  const rid = msg.reqId;
  const stage = svc.stage(msg.stage);
  if (!stage) return none(fail(rid, 'locked'));
  if (!canEnter(s.st, svc.deps.data, stage, msg.tier)) return none(fail(rid, stageUnlocked(s.st, svc.deps.data, stage) ? 'tier' : 'locked'));
  if (s.st.farm && s.st.farm.stage === stage.id && s.st.farm.tier === msg.tier) return none(ok(rid));
  const next = structuredClone(s.st);
  next.farm = { stage: stage.id, tier: msg.tier, batch: 0 };
  if (next.auto) next.auto = { ...next.auto, w: 0, l: 0 };
  next.lastReq = rid;
  if (!svc.apply(s, 'farm_ctl', next, {})) return none(fail(rid, 'internal'));
  s.nextBattleAt = Math.max(s.nextBattleAt, svc.now());
  return none(ok(rid), true);
}

export function farmStop(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.FARM_STOP }>): IdleOutput {
  const rid = msg.reqId;
  if (!s.st.farm) return none(fail(rid, 'no_farm'));
  const next = structuredClone(s.st);
  next.farm = null;
  next.lastReq = rid;
  if (!svc.apply(s, 'farm_ctl', next, {})) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function runFarm(svc: IdleService, s: Session, now: number): IdleBattleMsg | null {
  const farm = s.st.farm;
  const stage = farm && svc.stage(farm.stage);
  if (!farm || !stage) return null;
  const seed = svc.seedOf('farm', s.charId, s.st.seq, farm.batch);
  const r = svc.simulate(buildOfState(s.st), seed, { waves: stageWaves(stage, farm.tier) });
  const next = structuredClone(s.st);
  const before = snapshot(next);
  const leveledFrom = next.level;
  if (r.winner === 'A') {
    applyReward(next, ITEM_SYS, stage.reward, 1, rewardScale(stage, farm.tier), makeRng(svc.seedOf('eco', s.charId, s.st.seq)), ORE_BY_REALM);
    if (farm.tier > (next.best[stage.id] ?? 0)) next.best[stage.id] = farm.tier;
    levelUp(next, svc.gates);
    (next.farm as NonNullable<typeof next.farm>).batch++;
    autoPushStep(next, svc.deps.data, stage, true);
    questEvent(next, s.charId, svc.now(), 'farm_win', 1);
    // Dược Liệu rơi (≈ 0,15/trận thắng), bậc theo cảnh giới.
    if (makeRng(svc.seedOf('herb', s.charId, s.st.seq))() < HERB_DROP_RATE) {
      const h = herbOfTier(herbTierOf(next.level) + 1);
      const bag = (next.bag ??= {});
      bag[h] = (bag[h] ?? 0) + 1;
    }
  } else {
    (next.farm as NonNullable<typeof next.farm>).batch++;
    autoPushStep(next, svc.deps.data, stage, false);
  }
  const d = diff(before, snapshot(next));
  if (!svc.apply(s, 'farm', next, d.ledger)) {
    svc.sessions.delete(s.charId);
    svc.onDrop?.(s.charId);
    return null;
  }
  s.battleNo++;
  const nextInSec = next.farm ? r.seconds + FARM_GAP_SEC : undefined;
  s.nextBattleAt = now + (nextInSec ?? FARM_GAP_SEC) * 1000;
  svc.nextAt.set(s.charId, s.nextBattleAt);
  // Trận thắng đã trả thưởng cho cả chu kỳ [now, nextBattleAt]: trận chơi tay mở trong khoảng này không được trả lại phần đó (`actionPaidFrom`).
  if (r.winner === 'A') svc.farmPaidUntil.set(s.charId, Math.max(svc.farmPaidUntil.get(s.charId) ?? 0, now + (r.seconds + FARM_GAP_SEC) * 1000));
  return battleMsg(s.battleNo, 'farm', stage.id, farm.tier, s.battleNo, r, r.winner === 'A' ? { ...d.reward, leveled: next.level > leveledFrom } : null, nextInSec);
}
