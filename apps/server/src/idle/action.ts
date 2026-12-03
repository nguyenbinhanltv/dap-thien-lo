// Miền chơi tay (action mode, docs/handbook/action-mode.md): mở trận (kiểm điều kiện vào như cày/Ải Chủ, cấp token + kế hoạch),
// nhận kết quả CLIENT báo và cấp thưởng có giới hạn. Ngoại lệ có chủ đích với "server quyết định mọi thứ": chỉ kết quả trận do client quyết;
// thưởng vẫn do server tự tính, trong MỘT commit (transaction) có khóa idempotency `action:<charId>:<token>` và dòng sổ cái.
import {
  IDLE_C,
  ACTION_MAX_CYCLES,
  ACTION_PUMP_PAUSE_MS,
  ACTION_RUNS_PER_HOUR,
  actionFarmReward,
  actionMinDurMs,
  actionPaidFrom,
  actionRunLive,
  actionTotals,
  applyPills,
  applyReward,
  autoPushStep,
  bossAt,
  canEnter,
  checkActionClaim,
  consumePills,
  HERB_DROP_RATE,
  herbOfTier,
  herbTierOf,
  hordeMinDurMs,
  hordeSchedule,
  hordeTotals,
  isHordePlan,
  levelUp,
  makeRng,
  pillsValid,
  questEvent,
  rewardScale,
  SEA_MAX_CYCLES,
  simulateBattle,
  stageUnlocked,
  type IdleBuild,
  type IdleClientMsg,
  type IdleStageDef,
} from '@dtl/shared';
import { randomBytes } from 'node:crypto';
import { ITEM_SYS } from '@dtl/content';
import { actionPlan, buildOfState, hordePlan, IDLE_MARK_RULES, stageWaves } from '@dtl/content/idle-build';
import { BOSS_COOLDOWN_MS } from './boss';
import { FARM_GAP_SEC } from './farm';
import { ok, fail, none, snapshot, diff, ORE_BY_REALM, type Session, type IdleOutput } from './core';
import type { IdleService } from './service';

const HOUR_MS = 3_600_000;

/** Số trận chơi tay đã mở trong một giờ qua (cửa sổ trượt; dọn mốc cũ tại chỗ). */
function recentRuns(svc: IdleService, charId: number, now: number): number[] {
  const list = (svc.actionRuns.get(charId) ?? []).filter((t) => now - t < HOUR_MS);
  svc.actionRuns.set(charId, list);
  return list;
}

/** Chu kỳ cày idle (ms) của build ở (Ải, Tầng): trung bình 3 trận mô phỏng chính thức + nghỉ giữa trận (như `farmProfile`). */
function idleCycleMs(svc: IdleService, charId: number, build: IdleBuild, stage: IdleStageDef, tier: number): number {
  let secs = 0;
  for (let i = 0; i < 3; i++)
    secs += simulateBattle({ seed: svc.seedOf('action-cycle', charId, stage.id, tier, i), sideA: build, sideB: { waves: stageWaves(stage, tier) }, marks: IDLE_MARK_RULES, noEvents: true }).seconds;
  return (secs / 3 + FARM_GAP_SEC) * 1000;
}

export function actionStart(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.ACTION_START }>): IdleOutput {
  const rid = msg.reqId;
  const now = svc.now();
  if (s.action && actionRunLive(s.action, now)) return none(fail(rid, 'run_live'));
  s.action = null;
  const stage = svc.stage(msg.stage);
  if (!stage) return none(fail(rid, 'locked'));
  const runs = recentRuns(svc, s.charId, now);
  if (runs.length >= ACTION_RUNS_PER_HOUR) return none(fail(rid, 'run_cap'));
  const data = svc.deps.data;
  let changed = false;
  if (msg.mode === 'boss') {
    const boss = bossAt(data, stage.id, msg.tier);
    if (!boss) return none(fail(rid, 'locked'));
    if (!stageUnlocked(s.st, data, stage) || (s.st.best[stage.id] ?? 0) < boss.tier) return none(fail(rid, 'tier'));
    if (s.st.bossDone.includes(boss.id)) return none(fail(rid, 'boss_done'));
    if (pillsValid(s.st, msg.pills) !== 'ok') return none(fail(rid, 'no_pill'));
    if (now - s.lastBossAt < BOSS_COOLDOWN_MS) return none(fail(rid, 'busy'));
  } else if (!canEnter(s.st, data, stage, msg.tier)) {
    return none(fail(rid, stageUnlocked(s.st, data, stage) ? 'tier' : 'locked'));
  }
  const base = buildOfState(s.st);
  const build = msg.mode === 'boss' ? applyPills(base, msg.pills) : base;
  const seed = svc.seedOf('action', s.charId, s.st.seq, now, runs.length);
  // Biển Quái: SERVER dựng kế hoạch bầy quái (kể cả `horde.kit` từ HORDE_KITS theo hướng tu của nhân vật); client chỉ xin chế độ, không gửi kế hoạch
  const popts = { mode: msg.mode, stage: stage.id, tier: msg.tier, seed, ...(msg.low ? { low: true } : {}) };
  const plan = msg.horde ? hordePlan(build, popts) : actionPlan(build, popts);
  if (!plan) return none(fail(rid, 'internal'));
  // Cày tay cũng đặt mục tiêu cày (thưởng offline tiếp tục ở Ải/Tầng này khi rời game).
  if (msg.mode === 'farm' && !(s.st.farm && s.st.farm.stage === stage.id && s.st.farm.tier === msg.tier)) {
    const next = structuredClone(s.st);
    next.farm = { stage: stage.id, tier: msg.tier, batch: 0 };
    if (next.auto) next.auto = { ...next.auto, w: 0, l: 0 };
    next.lastReq = rid;
    if (!svc.apply(s, 'farm_ctl', next, {})) return none(fail(rid, 'internal'));
    changed = true;
  }
  // Đan tiêu ngay khi mở trận Ải Chủ (như `runBoss`): bỏ dở/hết hạn/báo sai cũng không dùng lại được.
  if (msg.mode === 'boss' && msg.pills?.length) {
    const next = structuredClone(s.st);
    const before = snapshot(next);
    consumePills(next, msg.pills);
    questEvent(next, s.charId, now, 'pill_use', msg.pills.length);
    next.lastReq = rid;
    if (!svc.apply(s, 'action', next, diff(before, snapshot(next)).ledger)) return none(fail(rid, 'internal'));
    changed = true;
  }
  if (msg.mode === 'boss') {
    s.lastBossAt = now;
    svc.bossAt.set(s.charId, now);
  }
  // Biển Quái: tổng = quái lính + tinh anh (`hordeTotals`; `actionTotals` chỉ đếm tinh anh); thời lượng tối thiểu theo lịch sinh của kế hoạch có bộ chiêu
  // (`hordeMinDurMs`: một bước có thể hạ hơn 100 con nên công thức 12 quái không dùng được). Trận Ải Chủ Biển Quái không có bầy: đi luật chơi tay.
  const horde = isHordePlan(plan) && plan.horde.total > 0 ? plan : null;
  const totals = horde ? hordeTotals(horde) : actionTotals(plan);
  const sched = horde ? hordeSchedule(horde) : undefined;
  const token = randomBytes(16).toString('hex');
  const minDurMs = sched ? hordeMinDurMs(sched, totals.total, totals.elites) : actionMinDurMs(totals.total);
  // Lịch sinh không khớp tổng (kế hoạch hỏng): không mở trận nào thắng được (trận bầy luôn mode 'farm', không đụng đan / giãn cách Ải Chủ ở trên).
  if (!Number.isFinite(minDurMs)) return none(fail(rid, 'internal'));
  const cycleMs = msg.mode === 'farm' ? idleCycleMs(svc, s.charId, base, stage, msg.tier) : 0;
  s.action = {
    token,
    mode: msg.mode,
    stage: stage.id,
    tier: msg.tier,
    total: totals.total,
    elites: totals.elites,
    minDurMs,
    cycleMs,
    maxSec: plan.maxSec,
    startedAt: now,
    // Phần thời gian đã trả trước (mốc chốt sổ: trận cày idle thắng ngay trước khi mở trận) không được tính lại; mốc lưu DB nên đúng cả sau khởi động lại.
    paidFrom: actionPaidFrom(now, s.st.lastSettleTs),
    maxCycles: horde ? SEA_MAX_CYCLES : ACTION_MAX_CYCLES,
    ...(sched ? { sched } : {}),
  };
  runs.push(now);
  return { res: ok(rid), battles: [], stateChanged: changed, action: { phase: 'start', reqId: rid, token, plan, minDurMs } };
}

export function actionFinish(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.ACTION_FINISH }>): IdleOutput {
  const rid = msg.reqId;
  const run = s.action;
  if (!run || run.token !== msg.token) return none(fail(rid, 'run_token'));
  const now = svc.now();
  const err = checkActionClaim(run, msg, now);
  if (err === 'run_fast') return none(fail(rid, 'run_fast'));
  // Mọi kết cục khác (hợp lệ hay không) tiêu token: không báo lại được.
  s.action = null;
  if (err) return none(fail(rid, err));
  const stage = svc.stage(run.stage);
  if (!stage) return none(fail(rid, 'internal'));
  const data = svc.deps.data;
  const next = structuredClone(s.st);
  const before = snapshot(next);
  const leveledFrom = next.level;
  next.lastReq = rid;
  const rng = makeRng(svc.seedOf('eco-action', s.charId, run.token));
  const farmHere = !!next.farm && next.farm.stage === stage.id;
  if (run.mode === 'farm') {
    // Thưởng chính theo thời gian tính từ `paidFrom` (sau phần chu kỳ cày idle đã trả trước), không từ lúc mở trận: mỗi giờ server chỉ trả một lần.
    const r = actionFarmReward(msg.kills, run.total, now - run.paidFrom, run.cycleMs, run.maxCycles);
    if (r.times > 0) applyReward(next, ITEM_SYS, stage.reward, r.times, rewardScale(stage, run.tier) * r.scaleMul, rng, ORE_BY_REALM);
    // Phần phụ của trận thắng chỉ tính khi thời gian thật ở server ≥ một trận farm idle cùng Ải/Tầng: client báo thắng nhanh hơn thì vẫn nhận thưởng
    // chính theo thời gian nhưng không đẩy tiến độ nhanh hơn idle. Tầng cao nhất xét từ lúc mở trận (chỉ tăng, trả hai lần cũng không lợi gì); Nhật Khóa,
    // Dược Liệu và bước thắng Tự Đẩy Tầng xét theo thời gian CHƯA trả (từ `paidFrom`) vì trận cày idle trả trước đã cho các phần đó.
    const winFull = msg.won && actionFarmReward(msg.kills, run.total, now - run.startedAt, run.cycleMs, run.maxCycles).times >= 1;
    const winPaid = msg.won && r.times >= 1;
    if (winFull && run.tier > (next.best[stage.id] ?? 0)) next.best[stage.id] = run.tier;
    if (winPaid) {
      questEvent(next, s.charId, now, 'farm_win', 1);
      if (rng() < HERB_DROP_RATE) {
        const h = herbOfTier(herbTierOf(next.level) + 1);
        const bag = (next.bag ??= {});
        bag[h] = (bag[h] ?? 0) + 1;
      }
    }
    if (farmHere) {
      (next.farm as NonNullable<typeof next.farm>).batch++;
      // Thắng đủ giờ nhưng phần lớn thời gian đã được trận cày idle trả: không tính thắng cũng không tính thua (tính thua sẽ hạ Tầng/dừng cày oan).
      if (winPaid || !winFull) autoPushStep(next, data, stage, winPaid);
    }
    levelUp(next, svc.gates);
  } else {
    const def = bossAt(data, stage.id, run.tier);
    if (!def) return none(fail(rid, 'internal'));
    if (msg.won && !next.bossDone.includes(def.id)) {
      next.bossDone.push(def.id);
      const f = next.farm;
      if (f && farmHere) f.tier = Math.max(f.tier, Math.min(stage.tiers, next.best[stage.id] ?? 0));
      applyReward(next, ITEM_SYS, def.firstClear, 1, 1, rng, ORE_BY_REALM);
      levelUp(next, svc.gates);
    }
  }
  const d = diff(before, snapshot(next));
  if (!svc.apply(s, 'action', next, d.ledger, `action:${s.charId}:${run.token}`)) {
    // Như `runFarm`/`runBoss`: phiên lệch DB thì bỏ phiên, client vào lại nạp trạng thái mới.
    svc.sessions.delete(s.charId);
    svc.onDrop?.(s.charId);
    return none(fail(rid, 'internal'));
  }
  // Vòng bơm cày idle nghỉ một nhịp: client chơi tay thường mở trận kế ngay sau.
  s.nextBattleAt = Math.max(s.nextBattleAt, now + ACTION_PUMP_PAUSE_MS);
  svc.nextAt.set(s.charId, s.nextBattleAt);
  const gotReward = run.mode === 'farm' ? msg.kills > 0 : msg.won;
  return {
    res: ok(rid),
    battles: [],
    stateChanged: true,
    action: { phase: 'finish', reqId: rid, token: run.token, won: msg.won, kills: msg.kills, reward: gotReward ? { ...d.reward, leveled: next.level > leveledFrom } : null },
  };
}
