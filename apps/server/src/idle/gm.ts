// Miền GM dev/QA (`IDLE_DEV_GM`): mọi lệnh qua `commit` + sổ cái kind `gm`; tắt thì trả `gm_off`. CHỈ di chuyển mã từ service.ts (Q3).
import {
  IDLE_C,
  companionDef,
  TIN_VAT_ID,
  herbOfTier,
  HERB_IDS,
  herbTierOf,
  TOWER_MAX_FLOOR,
  towerSeasonOf,
  type IdleClientMsg,
} from '@dtl/shared';
import type { IdleService } from './service';
import { ok, fail, none, snapshot, diff, type Session, type IdleOutput } from './core';

export function handleGm(svc: IdleService, s: Session, msg: Extract<IdleClientMsg, { t: typeof IDLE_C.GM }>): IdleOutput {
  const rid = msg.reqId;
  if (!svc.deps.devGm) return none(fail(rid, 'gm_off'));
  const next = structuredClone(s.st);
  const before = snapshot(next);
  next.lastReq = rid;
  switch (msg.cmd) {
    case 'level':
      if (msg.n < 1 || msg.n > 47) return none(fail(rid, 'bad_msg'));
      next.level = msg.n;
      next.tuVi = 0;
      break;
    case 'gold':
      next.linhThach += msg.n;
      break;
    case 'ore': {
      if (!msg.id || !svc.deps.data.ores.some((o) => o.id === msg.id)) return none(fail(rid, 'bad_msg'));
      next.ores[msg.id] = (next.ores[msg.id] ?? 0) + msg.n;
      break;
    }
    case 'tower': {
      if (msg.n > TOWER_MAX_FLOOR) return none(fail(rid, 'bad_msg'));
      next.tower = { season: towerSeasonOf(svc.now()), floor: msg.n, allTime: Math.max(msg.n, next.tower?.allTime ?? 0) };
      break;
    }
    case 'stage': {
      const st = msg.id ? svc.stage(msg.id) : undefined;
      if (!st || msg.n < 1 || msg.n > st.tiers) return none(fail(rid, 'bad_msg'));
      next.best[st.id] = Math.max(next.best[st.id] ?? 0, msg.n);
      break;
    }
    case 'boss': {
      const b = msg.id ? svc.deps.data.bosses.find((x) => x.id === msg.id) : undefined;
      if (!b) return none(fail(rid, 'bad_msg'));
      next.best[b.stage] = Math.max(next.best[b.stage] ?? 0, b.tier);
      if (!next.bossDone.includes(b.id)) next.bossDone = [...next.bossDone, b.id];
      break;
    }
    case 'herb': {
      const hid = msg.id ?? herbOfTier(herbTierOf(next.level) + 1);
      if (!(HERB_IDS as readonly string[]).includes(hid) || msg.n < 1) return none(fail(rid, 'bad_msg'));
      const bag = (next.bag ??= {});
      bag[hid] = (bag[hid] ?? 0) + msg.n;
      break;
    }
    case 'shard': {
      if (!msg.id || !companionDef(msg.id) || msg.n < 1) return none(fail(rid, 'bad_msg'));
      const bag = (next.bag ??= {});
      bag[msg.id] = (bag[msg.id] ?? 0) + msg.n;
      break;
    }
    case 'tinvat': {
      if (msg.n < 1) return none(fail(rid, 'bad_msg'));
      const bag = (next.bag ??= {});
      bag[TIN_VAT_ID] = (bag[TIN_VAT_ID] ?? 0) + msg.n;
      break;
    }
    case 'friend':
      if (!msg.id || !svc.deps.devFriend?.(msg.id)) return none(fail(rid, 'bad_msg'));
      return none(ok(rid), true);
    case 'pvp':
      if (!svc.deps.devPvp?.(s.charId, msg.n)) return none(fail(rid, 'internal'));
      return none(ok(rid), true);
  }
  const d = diff(before, snapshot(next));
  if (!svc.apply(s, 'gm', next, d.ledger)) return none(fail(rid, 'internal'));
  s.tower = null;
  return none(ok(rid), true);
}
