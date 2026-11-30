// Miền kinh tế/phần thưởng: Nhật Khóa, Bảo Các, Linh Bạn, Luyện Đan, Thu Hoạch, Mốc Thưởng, Quét Ải, Tự Đẩy Tầng. CHỈ di chuyển mã từ service.ts (Q3).
import {
  IDLE_C,
  applyReward,
  autoOf,
  claimMilestone,
  shopBuy,
  shopClaimBanner,
  shopExchange,
  companionClaimFirst,
  companionSet,
  companionUp,
  questGold,
  alchClaim,
  alchStart,
  questClaim,
  questEvent,
  scanBoss,
  scanReward,
  levelUp,
  makeRng,
  stageUnlocked,
  type IdleClientMsg,
} from '@dtl/shared';
import { ITEM_SYS } from '@dtl/content';
import type { IdleService } from './service';
import { ok, fail, none, snapshot, diff, matsDelta, ORE_BY_REALM, type Session, type IdleOutput } from './core';

export function questClaimMsg(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.QUEST_CLAIM }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const r = questClaim(next, svc.deps.data, s.charId, svc.now(), msg.kind, msg.tier);
  if (r !== 'ok') return none(fail(rid, r));
  next.lastReq = rid;
  const d: Record<string, number> = {};
  if (next.linhThach !== s.st.linhThach) d.linhThach = next.linhThach - s.st.linhThach;
  const dt = (next.tickets ?? 0) - (s.st.tickets ?? 0);
  if (dt) d.ticket = dt;
  for (const [k, v] of Object.entries(next.bag ?? {})) if (v !== (s.st.bag?.[k] ?? 0)) d[`mat:${k}`] = v - (s.st.bag?.[k] ?? 0);
  if (!svc.apply(s, 'quest', next, d)) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function shop(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.SHOP_BUY | typeof IDLE_C.SHOP_EXCHANGE | typeof IDLE_C.SHOP_BANNER }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const now = svc.now();
  const r = msg.t === IDLE_C.SHOP_BUY ? shopBuy(next, svc.deps.data, now, msg.id) : msg.t === IDLE_C.SHOP_EXCHANGE ? shopExchange(next, svc.deps.data, now) : shopClaimBanner(next, svc.deps.data, now);
  if (r !== 'ok') return none(fail(rid, r));
  next.lastReq = rid;
  // Đồng hồ ngày: nếu trạng thái lưu còn ngày cũ mà vừa đổi mới thì đã cuộn trong `shop*` (ghi vào `next.shop`).
  const d = diff(snapshot(s.st), snapshot(next));
  const bagD = matsDelta(s.st, next);
  for (const [k, v] of Object.entries(bagD)) if (k.startsWith('mat:')) d.ledger[k] = v;
  if (!svc.apply(s, 'shop', next, d.ledger)) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function companion(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.COMP_CLAIM | typeof IDLE_C.COMP_SET | typeof IDLE_C.COMP_UP }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const now = svc.now();
  const r =
    msg.t === IDLE_C.COMP_CLAIM
      ? companionClaimFirst(next, msg.id)
      : msg.t === IDLE_C.COMP_SET
        ? companionSet(next, msg.id, now)
        : companionUp(next, msg.id, (min) => questGold(svc.deps.data, next.level, min));
  if (r !== 'ok') return none(fail(rid, r));
  next.lastReq = rid;
  if (!svc.apply(s, 'comp', next, matsDelta(s.st, next))) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function alchStartMsg(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.ALCH_START }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const now = svc.now();
  const r = alchStart(next, svc.deps.data, now, msg.slot, msg.recipe, msg.count, makeRng(svc.seedOf('alch', s.charId, s.st.seq, msg.slot)));
  if (r !== 'ok') return none(fail(rid, r));
  next.lastReq = rid;
  if (!svc.apply(s, 'alch', next, matsDelta(s.st, next))) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function alchClaimMsg(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.ALCH_CLAIM }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const r = alchClaim(next, svc.now(), msg.slot);
  if (typeof r === 'string') return none(fail(rid, r));
  questEvent(next, s.charId, svc.now(), 'alch_claim', 1);
  next.lastReq = rid;
  if (!svc.apply(s, 'alch', next, matsDelta(s.st, next))) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function harvest(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.HARVEST }>): IdleOutput {
  const rid = msg.reqId;
  const harvest = svc.deps.store.peekReport?.(s.charId) ?? null;
  return none({ reqId: rid, ok: true, harvest });
}

export function harvestAck(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.HARVEST_ACK }>): IdleOutput {
  const rid = msg.reqId;
  svc.deps.store.ackReport?.(s.charId);
  s.harvestPending = false;
  return none(ok(rid));
}

export function milestone(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.MILESTONE }>): IdleOutput {
  const rid = msg.reqId;
  const stage = svc.stage(msg.stage);
  if (!stage) return none(fail(rid, 'ms_bad'));
  if (!stageUnlocked(s.st, svc.deps.data, stage)) return none(fail(rid, 'locked'));
  const next = structuredClone(s.st);
  const before = snapshot(next);
  const leveledFrom = next.level;
  const r = claimMilestone(next, svc.deps.data, stage, msg.tier, makeRng(svc.seedOf('milestone', s.charId, s.st.seq, stage.id, msg.tier)), ORE_BY_REALM, ITEM_SYS);
  if (r !== 'ok') return none(fail(rid, r));
  levelUp(next, svc.gates);
  next.lastReq = rid;
  const d = diff(before, snapshot(next));
  const tickets = (next.tickets ?? 0) - (s.st.tickets ?? 0);
  if (tickets) d.ledger.ticket = tickets;
  if (!svc.apply(s, 'milestone', next, d.ledger)) return none(fail(rid, 'internal'));
  return none({ reqId: rid, ok: true, reward: { ...d.reward, tickets, leveled: next.level > leveledFrom } }, true);
}

export function scan(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.SCAN }>): IdleOutput {
  const rid = msg.reqId;
  const sc = scanBoss(s.st, svc.deps.data, msg.boss);
  if (!sc.ok) return none(fail(rid, sc.err));
  const stage = svc.stage(sc.boss.stage);
  if (!stage) return none(fail(rid, 'locked'));
  const next = structuredClone(s.st);
  const before = snapshot(next);
  const leveledFrom = next.level;
  const rw = scanReward(stage, sc.boss);
  next.tickets = (next.tickets ?? 0) - 1;
  applyReward(next, ITEM_SYS, rw.reward, rw.times, rw.scale, makeRng(svc.seedOf('scan', s.charId, s.st.seq, sc.boss.id)), ORE_BY_REALM);
  levelUp(next, svc.gates);
  next.lastReq = rid;
  const d = diff(before, snapshot(next));
  d.ledger.ticket = -1;
  if (!svc.apply(s, 'scan', next, d.ledger)) return none(fail(rid, 'internal'));
  return none({ reqId: rid, ok: true, reward: { ...d.reward, tickets: -1, leveled: next.level > leveledFrom } }, true);
}

export function autoPush(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.AUTO }>): IdleOutput {
  const rid = msg.reqId;
  const cur = autoOf(s.st);
  if (cur.push === msg.on) return none(ok(rid));
  const next = structuredClone(s.st);
  next.auto = { push: msg.on, w: 0, l: 0 };
  next.lastReq = rid;
  if (!svc.apply(s, 'auto', next, {})) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}
