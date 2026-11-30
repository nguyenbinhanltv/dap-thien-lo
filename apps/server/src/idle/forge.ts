// Miền rèn/nâng cấp: Pháp Lệnh, rèn trang bị, Kinh Mạch, đổi hướng tu, đánh dấu Đồ Phổ đã xem. CHỈ di chuyển mã từ service.ts (Q3).
import {
  IDLE_C,
  questEvent,
  newBlueprints,
  forgeOnce,
  kmUpgrade,
  makeRng,
  newCharState,
  IDLE_PATHS,
  isFreshIdleChar,
  IDLE_SPECIAL_PATH,
  specialPathReady,
  type IdleClientMsg,
  type IdleErr,
  type IdleForgeMade,
} from '@dtl/shared';
import { ITEM_SYS } from '@dtl/content';
import { idleSkillPool } from '@dtl/content/idle-build';
import type { IdleService } from './service';
import { ok, fail, none, snapshot, diff, type Session, type IdleOutput } from './core';

export function tactics(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.TACTICS }>): IdleOutput {
  const rid = msg.reqId;
  const pool = idleSkillPool(s.st.path, s.st.level);
  const used = new Set<string>();
  for (const r of msg.tactics) {
    const sk = pool.get(r.skill);
    if (!sk || sk.ult || used.has(r.skill)) return none(fail(rid, 'skill'));
    used.add(r.skill);
  }
  if (msg.ult) {
    const sk = pool.get(msg.ult.skill);
    if (!sk || !sk.ult || used.has(msg.ult.skill)) return none(fail(rid, 'skill'));
  }
  if (JSON.stringify([s.st.tactics, s.st.ult ?? null]) === JSON.stringify([msg.tactics, msg.ult ?? null])) return none(ok(rid));
  const next = structuredClone(s.st);
  next.tactics = msg.tactics;
  if (msg.ult) next.ult = msg.ult;
  else delete next.ult;
  next.lastReq = rid;
  if (!svc.apply(s, 'tactics', next, {})) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function forge(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.FORGE }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const rng = makeRng(svc.seedOf('forge', s.charId, s.st.seq, msg.slot));
  let made = 0;
  const madeList: IdleForgeMade[] = [];
  let firstErr: IdleErr = 'internal';
  const before = snapshot(next);
  const delta: Record<string, number> = {};
  for (let i = 0; i < (msg.count ?? 1); i++) {
    const r = forgeOnce(next, svc.deps.data, ITEM_SYS, msg.slot, rng);
    if (!r.ok) {
      if (made === 0) firstErr = r.err === 'linhThach' ? 'linh_thach' : r.err;
      break;
    }
    made++;
    madeList.push({ item: r.item, equipped: r.equipped });
    delta.forge = (delta.forge ?? 0) + 1;
    const ik = `item:${r.item.slot}:q${r.item.q}:i${r.item.ilvl}${r.equipped ? ':worn' : ':kept'}`;
    delta[ik] = (delta[ik] ?? 0) + 1;
  }
  if (made === 0) return none(fail(rid, firstErr));
  questEvent(next, s.charId, svc.now(), 'forge', made);
  Object.assign(delta, diff(before, snapshot(next)).ledger);
  next.lastReq = rid;
  if (!svc.apply(s, 'forge', next, delta)) return none(fail(rid, 'internal'));
  return none({ reqId: rid, ok: true, made: madeList }, true);
}

export function meridian(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.KM }>): IdleOutput {
  const rid = msg.reqId;
  const next = structuredClone(s.st);
  const before = next.linhThach;
  let levels = 0;
  let firstErr: IdleErr = 'internal';
  for (let i = 0; i < (msg.count ?? 1); i++) {
    const r = kmUpgrade(next, msg.line);
    if (r !== 'ok') {
      if (levels === 0) firstErr = r === 'cap' ? 'cap' : 'linh_thach';
      break;
    }
    levels++;
  }
  if (levels === 0) return none(fail(rid, firstErr));
  questEvent(next, s.charId, svc.now(), 'km', levels);
  next.lastReq = rid;
  if (!svc.apply(s, 'km', next, { linhThach: next.linhThach - before, kmLevels: levels })) return none(fail(rid, 'internal'));
  return none({ reqId: rid, ok: true, levels }, true);
}

export function blueprintsSeen(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.SEEN }>): IdleOutput {
  const rid = msg.reqId;
  const fresh = newBlueprints(s.st, svc.deps.data);
  if (!fresh.length) return none(ok(rid));
  const next = structuredClone(s.st);
  next.bpSeen = [...new Set([...(next.bpSeen ?? []), ...fresh])];
  next.lastReq = rid;
  if (!svc.apply(s, 'seen', next, {})) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}

export function changePath(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.PATH }>): IdleOutput {
  const rid = msg.reqId;
  const special = msg.path === IDLE_SPECIAL_PATH;
  if (!special && !(IDLE_PATHS as readonly string[]).includes(msg.path)) return none(fail(rid, 'bad_msg'));
  if (msg.path === s.st.path) return none(fail(rid, 'same_path'));
  if (special) {
    // Hướng đặc biệt: giữ nguyên tiến trình (cấp, trang bị, Khoáng...), chỉ đổi hướng và về Pháp Lệnh/ult mẫu; một chiều (sau đó hướng tu khóa như thường).
    if (!specialPathReady(s.st)) return none(fail(rid, 'level'));
    const sp = { ...structuredClone(s.st), path: IDLE_SPECIAL_PATH, tactics: [], ult: undefined, seq: s.st.seq, lastReq: rid };
    if (!svc.apply(s, 'path', sp, {})) return none(fail(rid, 'internal'));
    return none(ok(rid), true);
  }
  if (!isFreshIdleChar(s.st)) return none(fail(rid, 'path_locked'));
  // Như nhân vật mới tạo với hướng này: Pháp Lệnh/ult về mẫu, trang bị/Khoáng mặc định (fresh nên không mất gì).
  const next = { ...structuredClone(s.st), ...newCharState(msg.path, s.st.lastSettleTs), seq: s.st.seq, lastReq: rid };
  if (!svc.apply(s, 'path', next, {})) return none(fail(rid, 'internal'));
  return none(ok(rid), true);
}
