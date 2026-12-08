// IdleStore trên SQLite (P4): nối IdleService với lược đồ của P4-DB. MỌI đổi tiền/đồ/nguyên liệu/mảnh đi qua `applyIdleDelta`
// (một transaction, ledger, khóa idempotency, so sánh-và-đặt `last_settle_ts` qua `expectSettleTs`).
// Ánh xạ: level/xp/gold = cấp/Tu Vi/Linh Thạch; materials `kt_*` = Khoáng; blueprints.shards; stage_progress.best; boss_clears;
// farm_stage = "<Ải>:<Tầng>"; kinh_mach, tactics = JSON; `idle_state` = JSON { seq, lastReq, items, model? … } (trang bị đang mặc + bộ đếm + model nhân vật).
import type Database from 'better-sqlite3';
import { IDLE_GEAR_SLOTS, IDLE_LT_MODEL, IDLE_PATHS, SCAN_TICKET_ID, isBagMat, idleXpNeed, newCharState, type GearItem, type IdleCharState, type IdleHarvestReport } from '@dtl/shared';
import { applyIdleDelta, type IdleDelta } from '../idledb/store';
import type { IdleCommit, IdleStore } from './store';

interface Row {
  level: number;
  xp: number;
  gold: number;
  path: string;
  farm_stage: string;
  kinh_mach: string;
  tactics: string;
  last_settle_ts: number;
  idle_state: string;
}

interface Meta {
  seq: number;
  lastReq: number;
  items: Record<string, GearItem>;
  /** U3: Tự Đẩy Tầng, Mốc Thưởng đã nhận, Đồ Phổ đã xem (không phải tiền/vật phẩm: vé ở bảng `materials`). */
  auto?: IdleCharState['auto'];
  claimed?: string[];
  bpSeen?: string[];
  /** P7-1: Nhật Khóa / Tuần Khóa. */
  quest?: IdleCharState['quest'];
  alch?: IdleCharState['alch'];
  companion?: IdleCharState['companion'];
  shop?: IdleCharState['shop'];
  /** Model nhân vật (08/12, chỉ hình): `lam_thon`; không có = Kiếm tu. */
  model?: IdleCharState['model'];
}

const parse = <T>(s: string, d: T): T => {
  try {
    const v = JSON.parse(s) as unknown;
    return v && typeof v === 'object' ? (v as T) : d;
  } catch {
    return d;
  }
};

const ORE_PREFIX = 'kt_';
/** Vé Quét Ải nằm trong bảng `materials` (sổ cái `mat`) dưới id này. */
const TICKET_ID = SCAN_TICKET_ID;

export class SqliteIdleStore implements IdleStore {
  constructor(private readonly sqlite: Database.Database) {}

  load(charId: number): IdleCharState | null {
    const r = this.row(charId);
    if (!r || !r.idle_state) return null;
    return this.build(charId, r);
  }

  /** Nhân vật chưa có trạng thái idle: nhận cấp/Tu Vi/Linh Thạch/nguyên liệu đang có (sau reset Q1 là gói Đạo Hữu Cũ). */
  initial(charId: number, path: string, now: number): IdleCharState {
    const r = this.row(charId);
    const st = newCharState(path, now);
    if (!r) return st;
    const base = this.build(charId, { ...r, idle_state: '' });
    return { ...base, lastSettleTs: now, seq: 0, lastReq: -1, items: st.items, farm: null };
  }

  /** Xác nhận đã nhận báo cáo Thu Hoạch: xóa dòng `idle_report`. */
  ackReport(charId: number): void {
    this.sqlite.prepare('DELETE FROM idle_report WHERE char_id = ?').run(charId);
  }

  /** Báo cáo Thu Hoạch chưa xác nhận (bảng `idle_report`, do `settleOffline` ghi); chỉ đọc, xóa khi `ackReport`. */
  peekReport(charId: number): IdleHarvestReport | null {
    const r = this.sqlite.prepare('SELECT data FROM idle_report WHERE char_id = ?').get(charId) as { data: string } | undefined;
    if (!r) return null;
    const d = parse<Record<string, unknown>>(r.data, {});
    const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const rec = (v: unknown): Record<string, number> => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as object).filter(([, x]) => typeof x === 'number')) as Record<string, number> : {});
    if (typeof d.stageId !== 'string') return null;
    return {
      seconds: n(d.secs),
      capped: d.capped === true,
      runs: n(d.runs),
      stage: d.stageId,
      tier: n(d.tier),
      fellBack: d.fellBack === true,
      tuVi: n(d.tuVi),
      linhThach: n(d.linhThach),
      ores: rec(d.ores),
      shards: rec(d.shards),
      levelsGained: Math.max(0, n(d.levelTo) - n(d.levelFrom)),
    };
  }

  commit(c: IdleCommit): boolean {
    if (c.kind === 'create') {
      const d: IdleDelta = { set: { idle_state: this.metaJson(c.state), path: c.state.path, last_settle_ts: c.state.lastSettleTs } };
      return applyIdleDelta(this.sqlite, c.charId, d, 'idle:create', c.key, {}).ok;
    }
    const prev = c.prev;
    if (!prev) return false;
    const r = this.row(c.charId);
    if (!r || !r.idle_state || parse<Meta>(r.idle_state, { seq: -1, lastReq: -1, items: {} }).seq !== c.expectSeq) return false;
    const res = applyIdleDelta(this.sqlite, c.charId, this.toDelta(prev, c.state), `idle:${c.kind}`, c.key, { expectSettleTs: prev.lastSettleTs });
    return res.ok;
  }

  // ---- ánh xạ ----

  private row(charId: number): Row | undefined {
    return this.sqlite.prepare('SELECT level, xp, gold, path, farm_stage, kinh_mach, tactics, last_settle_ts, idle_state FROM characters WHERE id = ?').get(charId) as Row | undefined;
  }

  private build(charId: number, r: Row): IdleCharState {
    const meta = parse<Meta>(r.idle_state, { seq: 0, lastReq: -1, items: {} });
    const base = newCharState(IDLE_PATHS[0], r.last_settle_ts);
    const ores: Record<string, number> = {};
    let tickets = 0;
    const bag: Record<string, number> = {};
    for (const m of this.sqlite.prepare('SELECT mat_id, qty FROM materials WHERE char_id = ?').all(charId) as { mat_id: string; qty: number }[]) {
      if (m.mat_id.startsWith(ORE_PREFIX)) ores[m.mat_id] = m.qty;
      else if (m.mat_id === TICKET_ID) tickets = m.qty;
      else if (isBagMat(m.mat_id) && m.qty > 0) bag[m.mat_id] = m.qty;
    }
    const shards: Record<string, number> = {};
    for (const b of this.sqlite.prepare('SELECT bp_id, shards FROM blueprints WHERE char_id = ?').all(charId) as { bp_id: string; shards: number }[]) shards[b.bp_id] = b.shards;
    const best: Record<string, number> = {};
    for (const s of this.sqlite.prepare('SELECT stage_id, best FROM stage_progress WHERE char_id = ?').all(charId) as { stage_id: string; best: number }[]) best[s.stage_id] = s.best;
    const bossDone = (this.sqlite.prepare('SELECT boss_id FROM boss_clears WHERE char_id = ?').all(charId) as { boss_id: string }[]).map((b) => b.boss_id);
    const tw = this.sqlite.prepare('SELECT best, season, season_best FROM idle_tower WHERE char_id = ?').get(charId) as { best: number; season: number; season_best: number } | undefined;
    const [stage, tier] = r.farm_stage.split(':');
    const km = parse<Partial<IdleCharState['km']>>(r.kinh_mach, {});
    const tac = parse<{ tactics?: IdleCharState['tactics']; ult?: IdleCharState['ult'] }>(r.tactics, {});
    const items = { ...base.items };
    for (const slot of IDLE_GEAR_SLOTS) if (meta.items?.[slot]) items[slot] = meta.items[slot] as GearItem;
    return {
      v: 1,
      seq: Number.isInteger(meta.seq) ? meta.seq : 0,
      lastReq: Number.isInteger(meta.lastReq) ? meta.lastReq : -1,
      // hướng không còn (migration v14 đã đổi `tuyet_thuc`; đây chỉ là lưới an toàn) → Kiếm tu, để `refBuild` không ném lỗi
      path: (IDLE_PATHS as readonly string[]).includes(r.path) ? r.path : base.path,
      ...(meta.model === IDLE_LT_MODEL ? { model: IDLE_LT_MODEL } : {}),
      level: r.level,
      tuVi: r.xp,
      linhThach: r.gold,
      ores,
      shards,
      items,
      km: { cong: km.cong ?? 0, thu: km.thu ?? 0, menh: km.menh ?? 0 },
      tactics: Array.isArray(tac.tactics) ? tac.tactics : [],
      ...(tac.ult ? { ult: tac.ult } : {}),
      best,
      bossDone,
      ...(meta.auto ? { auto: meta.auto } : {}),
      ...(meta.claimed?.length ? { claimed: meta.claimed } : {}),
      ...(tickets ? { tickets } : {}),
      ...(Object.keys(bag).length ? { bag } : {}),
      ...(meta.quest ? { quest: meta.quest } : {}),
      ...(meta.alch ? { alch: meta.alch } : {}),
      ...(meta.companion ? { companion: meta.companion } : {}),
      ...(meta.shop ? { shop: meta.shop } : {}),
      ...(meta.bpSeen?.length ? { bpSeen: meta.bpSeen } : {}),
      ...(tw ? { tower: { season: tw.season, floor: tw.season_best, allTime: tw.best } } : {}),
      farm: stage && Number(tier) >= 1 ? { stage, tier: Number(tier), batch: 0 } : null,
      lastSettleTs: r.last_settle_ts,
    };
  }

  private metaJson(s: IdleCharState): string {
    return JSON.stringify({ seq: s.seq, lastReq: s.lastReq, items: s.items, ...(s.auto ? { auto: s.auto } : {}), ...(s.claimed?.length ? { claimed: s.claimed } : {}), ...(s.bpSeen?.length ? { bpSeen: s.bpSeen } : {}), ...(s.quest ? { quest: s.quest } : {}), ...(s.alch ? { alch: s.alch } : {}), ...(s.companion ? { companion: s.companion } : {}), ...(s.shop ? { shop: s.shop } : {}), ...(s.model ? { model: s.model } : {}) } satisfies Meta);
  }

  /** Suy ra `IdleDelta` từ chênh lệch hai trạng thái (mọi số nguyên; `applyIdleDelta` kiểm không âm). */
  private toDelta(a: IdleCharState, b: IdleCharState): IdleDelta {
    const d: IdleDelta = {};
    if (b.linhThach !== a.linhThach) d.gold = b.linhThach - a.linhThach;
    const mats: Record<string, number> = {};
    for (const k of new Set([...Object.keys(a.ores), ...Object.keys(b.ores)])) {
      const x = (b.ores[k] ?? 0) - (a.ores[k] ?? 0);
      if (x) mats[k] = x;
    }
    const dt = (b.tickets ?? 0) - (a.tickets ?? 0);
    if (dt) mats[TICKET_ID] = dt;
    for (const k of new Set([...Object.keys(a.bag ?? {}), ...Object.keys(b.bag ?? {})])) {
      const x = (b.bag?.[k] ?? 0) - (a.bag?.[k] ?? 0);
      if (x) mats[k] = x;
    }
    if (Object.keys(mats).length) d.mats = mats;
    const shards: Record<string, number> = {};
    for (const k of new Set([...Object.keys(a.shards), ...Object.keys(b.shards)])) {
      const x = (b.shards[k] ?? 0) - (a.shards[k] ?? 0);
      if (x) shards[k] = x;
    }
    if (Object.keys(shards).length) d.shards = shards;
    let xpGain = b.tuVi - a.tuVi;
    for (let l = a.level; l < b.level; l++) xpGain += idleXpNeed(l);
    if (xpGain) d.xpLog = xpGain;
    const stageBest: Record<string, number> = {};
    for (const [k, v] of Object.entries(b.best)) if (v > (a.best[k] ?? 0)) stageBest[k] = v;
    if (Object.keys(stageBest).length) d.stageBest = stageBest;
    if (b.tower && (b.tower.floor !== a.tower?.floor || b.tower.season !== a.tower?.season)) d.tower = { season: b.tower.season, floor: b.tower.floor };
    const clears = b.bossDone.filter((x) => !a.bossDone.includes(x));
    if (clears.length) d.bossClears = clears;
    const set: NonNullable<IdleDelta['set']> = { idle_state: this.metaJson(b), last_settle_ts: b.lastSettleTs };
    if (b.level !== a.level) set.level = b.level;
    if (b.tuVi !== a.tuVi || b.level !== a.level) set.xp = b.tuVi;
    const fs = (s: IdleCharState): string => (s.farm ? `${s.farm.stage}:${s.farm.tier}` : '');
    if (b.path !== a.path) set.path = b.path;
    if (fs(b) !== fs(a)) set.farm_stage = fs(b);
    if (JSON.stringify(b.km) !== JSON.stringify(a.km)) set.kinh_mach = JSON.stringify(b.km);
    if (JSON.stringify([b.tactics, b.ult ?? null]) !== JSON.stringify([a.tactics, a.ult ?? null])) set.tactics = JSON.stringify({ tactics: b.tactics, ...(b.ult ? { ult: b.ult } : {}) });
    d.set = set;
    return d;
  }
}
