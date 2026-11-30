// Kho dữ liệu idle (P4-DB): CỬA DUY NHẤT để đổi tiền / vật phẩm / nguyên liệu / mảnh Đồ Phổ của nhân vật trong chế độ idle.
// Quy tắc bất biến: mọi thay đổi chạy trong MỘT transaction (BEGIN IMMEDIATE), có khóa idempotency và dòng ledger.
//   kind='gold'  ref=''         Linh Thạch (cột `characters.gold`)
//   kind='mat'   ref=<mat_id>   Khoáng Thạch / Linh Trần / Đạo Bài (bảng `materials`)
//   kind='shard' ref=<bp_id>    mảnh Đồ Phổ (bảng `blueprints.shards`)
//   kind='item'  ref=<item_id>  vật phẩm/trang bị trong túi (bảng `items`, dùng chung với hệ cũ)
//   kind='xp'    ref=''         Tu Vi (chỉ để truy vết, không đối soát)
// `pnpm ledger:check` đối soát gold, mat, shard, item với số dư hiện có.
import type Database from 'better-sqlite3';
import { INV_SIZE, MAX_LEVEL } from '@dtl/shared';

/** Cột `characters` mà `IdleDelta.set` được phép đặt (danh sách trắng, tên cột = tên SQL). */
const SETTABLE = ['level', 'xp', 'farm_stage', 'last_settle_ts', 'offline_cap_h', 'forge_slots', 'enhance_pity', 'path', 'method', 'kinh_mach', 'tactics', 'idle_state'] as const;
export type SettableCol = (typeof SETTABLE)[number];

export interface IdleItemAdd {
  id: string;
  qty: number;
  /** JSON `ItemInst` (trang bị đã roll). Có `inst` thì không gộp chồng. */
  inst?: unknown;
  plus?: number;
}

export interface IdleDelta {
  /** Δ Linh Thạch (âm = tiêu). Số dư không được âm. */
  gold?: number;
  /** Δ nguyên liệu theo id (âm = tiêu). */
  mats?: Record<string, number>;
  /** Δ mảnh Đồ Phổ theo bp id. */
  shards?: Record<string, number>;
  /** Vật phẩm nhận vào túi. */
  addItems?: IdleItemAdd[];
  /** Vật phẩm lấy khỏi túi theo ô (phân giải, dùng làm nguyên liệu). */
  takeItems?: { slot: number; qty: number }[];
  /** Δ Tu Vi chỉ để ghi ledger `xp` (giá trị thật đặt qua `set.xp`/`set.level`). */
  xpLog?: number;
  /** Đặt tuyệt đối vài cột của nhân vật (xem `SETTABLE`). */
  set?: Partial<Record<SettableCol, number | string>>;
  /** Đặt cấp Đồ Phổ (tuyệt đối). */
  bpLevels?: Record<string, number>;
  /** Kỷ lục Tầng theo Ải (chỉ tăng). */
  stageBest?: Record<string, number>;
  /** Ải Chủ vừa hạ. */
  bossClears?: string[];
  /** Kỷ lục Tháp: `{ season, floor }`. */
  tower?: { season: number; floor: number };
  /** Báo cáo Thu Hoạch cho client (ghi đè `idle_report`, cùng transaction). */
  report?: unknown;
}

export interface ApplyOpts {
  /** Chống tua/đua: giao dịch chỉ chạy nếu `characters.last_settle_ts` đang đúng giá trị này (so sánh-và-đặt trong transaction). */
  expectSettleTs?: number;
  /** Giờ ghi ledger (mặc định `Date.now()`); test truyền cố định. */
  now?: number;
  /** Đang nằm trong transaction ngoài (reset): dùng savepoint thay vì BEGIN IMMEDIATE. */
  nested?: boolean;
}

export type IdleFail = 'dup' | 'no_char' | 'neg_gold' | 'neg_mat' | 'neg_shard' | 'no_item' | 'bag_full' | 'stale' | 'bad_set' | 'db';
export type IdleResult = { ok: true } | { ok: false; reason: IdleFail; detail?: string };

class Abort extends Error {
  constructor(
    readonly reason: IdleFail,
    readonly detail?: string,
  ) {
    super(reason);
  }
}

interface LedgerRow {
  kind: string;
  ref: string;
  delta: number;
}

/** Khóa idempotency chuẩn (idle-design mục 10). Mỗi khóa tạo ở một chỗ để không lệch định dạng. */
export const idleKey = {
  offline: (charId: number, lastSettleTs: number) => `offline:${charId}:${lastSettleTs}`,
  farm: (charId: number, batchId: string) => `farm:${charId}:${batchId}`,
  boss: (charId: number, bossId: string, attempt: number) => `boss:${charId}:${bossId}:${attempt}`,
  forge: (charId: number, slot: number, n: number) => `forge:${charId}:${slot}:${n}`,
  enhance: (charId: number, invSlot: number, n: number) => `enhance:${charId}:${invSlot}:${n}`,
  salvage: (charId: number, n: string) => `salvage:${charId}:${n}`,
  pvp: (matchId: string, charId: number) => `pvp:${matchId}:${charId}`,
  season: (season: number, charId: number) => `season:${season}:${charId}`,
  daily: (day: number, charId: number) => `daily:${day}:${charId}`,
  // P7 (kế hoạch Linh Bạn / Tông Môn / Luyện Đan Phòng / Nhật Khóa).
  quest: (kind: 'daily' | 'weekly', period: number, charId: number, id: string) => `${kind}:${period}:${charId}:${id}`,
  comp: (charId: number, id: string, level: number) => `comp:${charId}:${id}:${level}`,
  compFirst: (charId: number) => `compfirst:${charId}`,
  alch: (charId: number, slot: number, n: number) => `alch:${charId}:${slot}:${n}`,
  alchClaim: (charId: number, slot: number, n: number) => `alchclaim:${charId}:${slot}:${n}`,
  sect: (week: number, charId: number, day: number, n: number) => `sect:${week}:${charId}:${day}:${n}`,
  sectKill: (week: number, charId: number) => `sectkill:${week}:${charId}`,
  sectWeek: (week: number, charId: number) => `sectweek:${week}:${charId}`,
  dayBoss: (day: number, charId: number) => `dayboss:${day}:${charId}`,
  gift: (id: number) => `gift:${id}`,
  giftClaim: (id: number) => `giftclaim:${id}`,
  reset: (charId: number) => `idle-reset:${charId}`,
};

function checkInt(n: number, what: string): void {
  if (!Number.isSafeInteger(n)) throw new Abort('db', `${what} không phải số nguyên an toàn`);
}

/**
 * Áp một `IdleDelta` lên nhân vật `charId` nguyên tử. `idem` bắt buộc cho mọi nguồn có thể lặp (thu hoạch, trận, rèn…);
 * truyền null chỉ cho thao tác người dùng đơn lẻ không thể phát lại. Trùng khóa → `{ok:false, reason:'dup'}`, không đổi gì.
 */
export function applyIdleDelta(sqlite: Database.Database, charId: number, d: IdleDelta, reason: string, idem: string | null, opts: ApplyOpts = {}): IdleResult {
  const now = opts.now ?? Date.now();
  const run = sqlite.transaction((): void => {
    const ch = sqlite.prepare('SELECT gold, last_settle_ts FROM characters WHERE id = ?').get(charId) as { gold: number; last_settle_ts: number } | undefined;
    if (!ch) throw new Abort('no_char');
    if (idem && sqlite.prepare('SELECT 1 FROM ledger WHERE idem = ?').get(idem)) throw new Abort('dup');
    if (opts.expectSettleTs !== undefined && ch.last_settle_ts !== opts.expectSettleTs) throw new Abort('stale');

    const rows: LedgerRow[] = [];

    // Linh Thạch.
    if (d.gold) {
      checkInt(d.gold, 'gold');
      if (ch.gold + d.gold < 0) throw new Abort('neg_gold');
      sqlite.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').run(d.gold, charId);
      rows.push({ kind: 'gold', ref: '', delta: d.gold });
    }

    // Nguyên liệu.
    for (const [id, delta] of Object.entries(d.mats ?? {})) {
      if (!delta) continue;
      checkInt(delta, `mat ${id}`);
      const cur = (sqlite.prepare('SELECT qty FROM materials WHERE char_id = ? AND mat_id = ?').get(charId, id) as { qty: number } | undefined)?.qty ?? 0;
      if (cur + delta < 0) throw new Abort('neg_mat', id);
      // UPDATE trước, INSERT sau: `INSERT … ON CONFLICT` với qty âm vi phạm CHECK (qty >= 0) trước khi xử lý xung đột (lỗi khi tiêu nguyên liệu).
      if (sqlite.prepare('UPDATE materials SET qty = qty + ? WHERE char_id = ? AND mat_id = ?').run(delta, charId, id).changes === 0)
        sqlite.prepare('INSERT INTO materials (char_id, mat_id, qty) VALUES (?, ?, ?)').run(charId, id, delta);
      rows.push({ kind: 'mat', ref: id, delta });
    }

    // Mảnh Đồ Phổ.
    for (const [id, delta] of Object.entries(d.shards ?? {})) {
      if (!delta) continue;
      checkInt(delta, `shard ${id}`);
      const cur = (sqlite.prepare('SELECT shards FROM blueprints WHERE char_id = ? AND bp_id = ?').get(charId, id) as { shards: number } | undefined)?.shards ?? 0;
      if (cur + delta < 0) throw new Abort('neg_shard', id);
      if (sqlite.prepare('UPDATE blueprints SET shards = shards + ? WHERE char_id = ? AND bp_id = ?').run(delta, charId, id).changes === 0)
        sqlite.prepare('INSERT INTO blueprints (char_id, bp_id, shards, level) VALUES (?, ?, ?, 0)').run(charId, id, delta);
      rows.push({ kind: 'shard', ref: id, delta });
    }
    for (const [id, lv] of Object.entries(d.bpLevels ?? {})) {
      checkInt(lv, `bpLevel ${id}`);
      sqlite
        .prepare('INSERT INTO blueprints (char_id, bp_id, shards, level) VALUES (?, ?, 0, ?) ON CONFLICT (char_id, bp_id) DO UPDATE SET level = excluded.level')
        .run(charId, id, lv);
    }

    // Vật phẩm lấy ra (theo ô) trước, nhận vào sau: phân giải xong có chỗ trống cho đồ mới trong cùng giao dịch.
    const itemDelta = new Map<string, number>();
    for (const t of d.takeItems ?? []) {
      checkInt(t.qty, 'take qty');
      if (t.qty <= 0) throw new Abort('no_item', `ô ${t.slot}`);
      const row = sqlite.prepare('SELECT item_id, qty, locked FROM items WHERE char_id = ? AND slot = ?').get(charId, t.slot) as { item_id: string; qty: number; locked: number } | undefined;
      if (!row || row.qty < t.qty || row.locked) throw new Abort('no_item', `ô ${t.slot}`);
      if (row.qty === t.qty) sqlite.prepare('DELETE FROM items WHERE char_id = ? AND slot = ?').run(charId, t.slot);
      else sqlite.prepare('UPDATE items SET qty = qty - ? WHERE char_id = ? AND slot = ?').run(t.qty, charId, t.slot);
      itemDelta.set(row.item_id, (itemDelta.get(row.item_id) ?? 0) - t.qty);
    }
    for (const a of d.addItems ?? []) {
      checkInt(a.qty, 'add qty');
      if (a.qty <= 0) throw new Abort('no_item', a.id);
      const inst = a.inst === undefined ? null : JSON.stringify(a.inst);
      const stack = inst === null && !a.plus ? (sqlite.prepare('SELECT slot FROM items WHERE char_id = ? AND item_id = ? AND inst IS NULL AND plus = 0 AND locked = 0 ORDER BY slot LIMIT 1').get(charId, a.id) as { slot: number } | undefined) : undefined;
      if (stack) sqlite.prepare('UPDATE items SET qty = qty + ? WHERE char_id = ? AND slot = ?').run(a.qty, charId, stack.slot);
      else {
        const used = new Set((sqlite.prepare('SELECT slot FROM items WHERE char_id = ?').all(charId) as { slot: number }[]).map((r) => r.slot));
        let slot = 0;
        while (slot < INV_SIZE && used.has(slot)) slot++;
        if (slot >= INV_SIZE) throw new Abort('bag_full', a.id);
        sqlite.prepare('INSERT INTO items (char_id, slot, item_id, qty, plus, inst, locked) VALUES (?, ?, ?, ?, ?, ?, 0)').run(charId, slot, a.id, a.qty, a.plus ?? 0, inst);
      }
      itemDelta.set(a.id, (itemDelta.get(a.id) ?? 0) + a.qty);
    }
    for (const [id, delta] of itemDelta) if (delta) rows.push({ kind: 'item', ref: id, delta });

    if (d.xpLog) rows.push({ kind: 'xp', ref: '', delta: Math.round(d.xpLog) });

    // Tiến trình.
    for (const [id, tier] of Object.entries(d.stageBest ?? {})) {
      sqlite
        .prepare('INSERT INTO stage_progress (char_id, stage_id, best, cleared_at) VALUES (?, ?, ?, ?) ON CONFLICT (char_id, stage_id) DO UPDATE SET best = MAX(best, excluded.best), cleared_at = CASE WHEN excluded.best > best THEN excluded.cleared_at ELSE cleared_at END')
        .run(charId, id, tier, now);
    }
    for (const b of d.bossClears ?? []) sqlite.prepare('INSERT OR IGNORE INTO boss_clears (char_id, boss_id, at) VALUES (?, ?, ?)').run(charId, b, now);
    if (d.tower) {
      sqlite
        .prepare(
          `INSERT INTO idle_tower (char_id, best, season, season_best) VALUES (?, ?, ?, ?)
           ON CONFLICT (char_id) DO UPDATE SET best = MAX(best, excluded.best),
             season_best = CASE WHEN season = excluded.season THEN MAX(season_best, excluded.season_best) ELSE excluded.season_best END,
             season = excluded.season`,
        )
        .run(charId, d.tower.floor, d.tower.season, d.tower.floor);
    }

    if (d.report !== undefined) {
      sqlite
        .prepare('INSERT INTO idle_report (char_id, ts, data) VALUES (?, ?, ?) ON CONFLICT (char_id) DO UPDATE SET ts = excluded.ts, data = excluded.data')
        .run(charId, now, JSON.stringify(d.report));
    }

    // Cột nhân vật (danh sách trắng).
    const set = Object.entries(d.set ?? {});
    if (set.length) {
      for (const [k, v] of set) {
        if (!(SETTABLE as readonly string[]).includes(k)) throw new Abort('bad_set', k);
        const isStr = k === 'farm_stage' || k === 'path' || k === 'method' || k === 'kinh_mach' || k === 'tactics' || k === 'idle_state';
        if (isStr ? typeof v !== 'string' || v.length > 4000 : typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw new Abort('bad_set', k);
        if (k === 'level' && (v as number) > MAX_LEVEL) throw new Abort('bad_set', k);
        if (k === 'last_settle_ts' && (v as number) > now + 36 * 3600_000) throw new Abort('bad_set', k);
        if (k === 'offline_cap_h' && v !== 8 && v !== 12) throw new Abort('bad_set', k);
      }
      const cols = set.map(([k]) => `${k} = ?`).join(', ');
      sqlite.prepare(`UPDATE characters SET ${cols} WHERE id = ?`).run(...set.map(([, v]) => v), charId);
    }

    // Ledger: dòng đầu mang khóa idem; không có thay đổi nào mà có idem thì ghi `noop` để vẫn khóa được.
    if (idem && rows.length === 0) rows.push({ kind: 'noop', ref: '', delta: 0 });
    const ins = sqlite.prepare('INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
    rows.forEach((r, i) => ins.run(charId, r.kind, r.ref, r.delta, reason, i === 0 ? idem : null, now));
  });
  try {
    if (opts.nested) run();
    else run.immediate();
    return { ok: true };
  } catch (e) {
    if (e instanceof Abort) return { ok: false, reason: e.reason, ...(e.detail ? { detail: e.detail } : {}) };
    const msg = String((e as Error)?.message ?? e);
    if (msg.includes('UNIQUE') && idem) return { ok: false, reason: 'dup' };
    return { ok: false, reason: 'db', detail: msg };
  }
}
