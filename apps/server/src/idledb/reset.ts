// Q1: reset tiến trình sang idle auto-battler. CHỈ chạy khi người dùng đồng ý, bằng `pnpm idle:reset` (tools/idleReset.ts), KHÔNG chạy trong migration.
// Giữ: accounts, invites, tên, ngoại hình (`appearance`, `look`, `root`), Tủ ngoại trang (`wardrobe`), `practice_snap`, toàn bộ lịch sử ledger.
// Xóa: cấp/Tu Vi/tiền/túi/trang bị/nhiệm vụ/vị trí/meta/nhánh công pháp, và mọi bảng idle (làm lại từ đầu).
// Sổ cái vẫn khớp: mỗi nhân vật được ghi dòng bù trừ (gold, item) trước khi xóa, rồi dòng cấp gói "Đạo Hữu Cũ" (có khóa idempotency).
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { WEAR_SLOTS } from '@dtl/shared';
import { ITEM } from '@dtl/content';
import { IDLE_ORES } from '@dtl/content/idle';
import { applyIdleDelta, idleKey, type IdleDelta } from './store';
import { IDLE_REALM_START } from './offline';

export const RESET_META_KEY = 'idle_reset_v1';
/** Ngoại trang riêng của gói "Đạo Hữu Cũ" (mẫu nội dung do bên content thêm; chưa có thì bỏ qua và báo trong kết quả). */
export const OLD_FRIEND_OUTFIT_ID = 'itm_dao_huu_cu';

/** Quy đổi gói "Đạo Hữu Cũ" từ cấp cũ — số khởi điểm, trần thấp (chờ người dùng duyệt). */
export interface OldFriendRates {
  /** Linh Thạch mỗi cấp cũ và trần. */
  goldPerLevel: number;
  goldCap: number;
  /** Khoáng Thạch hạng theo cảnh giới cũ: mỗi cấp cũ và trần (cùng hạng với cảnh giới đã đạt). */
  orePerLevel: number;
  oreCap: number;
}
export const DEFAULT_RATES: OldFriendRates = { goldPerLevel: 40, goldCap: 2000, orePerLevel: 3, oreCap: 60 };

export function oldFriendPack(level: number, r: OldFriendRates = DEFAULT_RATES): { gold: number; mats: Record<string, number> } {
  const lv = Math.max(1, Math.floor(level));
  let realm = 0;
  IDLE_REALM_START.forEach((s, i) => {
    if (lv >= s) realm = i;
  });
  const ore = IDLE_ORES.find((o) => o.realm === realm) ?? IDLE_ORES[IDLE_ORES.length - 1];
  const mats: Record<string, number> = {};
  const n = Math.min(r.oreCap, Math.floor(lv * r.orePerLevel));
  if (ore && n > 0) mats[ore.id] = n;
  return { gold: Math.min(r.goldCap, lv * r.goldPerLevel), mats };
}

/** Sao lưu DB đang mở bằng `VACUUM INTO` (nhất quán kể cả khi có WAL). Từ chối ghi đè. Trả đường dẫn đã ghi. */
export function backupDb(sqlite: Database.Database, dest: string): string {
  if (fs.existsSync(dest)) throw new Error(`file sao lưu đã tồn tại: ${dest}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  sqlite.prepare('VACUUM INTO ?').run(dest);
  if (!fs.existsSync(dest) || fs.statSync(dest).size === 0) throw new Error(`sao lưu không tạo được file: ${dest}`);
  const chk = new Database(dest, { readonly: true });
  try {
    const res = chk.pragma('integrity_check', { simple: true });
    if (res !== 'ok') throw new Error(`bản sao lưu hỏng (integrity_check: ${String(res)}): ${dest}`);
  } finally {
    chk.close();
  }
  return dest;
}

/** Tên file sao lưu có tag thời gian (UTC): `<tên>.pre-idle-YYYYMMDD-HHMMSS.db`. */
export function backupName(dbFile: string, now: number): string {
  const t = new Date(now).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const base = path.basename(dbFile, path.extname(dbFile));
  return `${base}.pre-idle-${t}.db`;
}

export interface ResetOptions {
  now?: number;
  rates?: OldFriendRates;
  /** Bỏ qua dấu mốc đã reset (chỉ dùng cho test hoặc ép chạy lại có chủ ý). */
  force?: boolean;
  /** Chạy thử: thực hiện đủ rồi hoàn tác, chỉ trả thống kê. */
  dryRun?: boolean;
  /** Id mẫu ngoại trang "Đạo Hữu Cũ". */
  outfitId?: string;
}

export interface ResetSummary {
  dryRun: boolean;
  characters: number;
  goldRemoved: number;
  itemsRemoved: number;
  goldGranted: number;
  oresGranted: number;
  outfitGranted: boolean;
  outfitMissing: boolean;
}

class Rollback extends Error {}

/** Reset tiến trình mọi nhân vật trong MỘT transaction. Gọi `backupDb` TRƯỚC khi gọi hàm này. */
export function resetIdleProgress(sqlite: Database.Database, opts: ResetOptions = {}): ResetSummary {
  const now = opts.now ?? Date.now();
  const rates = opts.rates ?? DEFAULT_RATES;
  const outfitId = opts.outfitId ?? OLD_FRIEND_OUTFIT_ID;
  const outfitOk = ITEM.get(outfitId) !== undefined;
  const sum: ResetSummary = { dryRun: !!opts.dryRun, characters: 0, goldRemoved: 0, itemsRemoved: 0, goldGranted: 0, oresGranted: 0, outfitGranted: false, outfitMissing: !outfitOk };

  const run = sqlite.transaction((): void => {
    if (!opts.force && sqlite.prepare('SELECT 1 FROM idle_meta WHERE key = ?').get(RESET_META_KEY)) throw new Error('đã reset trước đó (idle_meta), dùng force nếu thật sự muốn chạy lại');
    const chars = sqlite.prepare('SELECT id, level, gold, equip FROM characters ORDER BY id').all() as { id: number; level: number; gold: number; equip: string }[];
    const ledgerIns = sqlite.prepare('INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const c of chars) {
      sum.characters++;
      // Khóa chống reset hai lần cho cùng nhân vật.
      // `force` thêm hậu tố thời gian nên cho phép chạy lại có chủ ý (sẽ cấp thêm gói Đạo Hữu Cũ).
      ledgerIns.run(c.id, 'noop', '', 0, 'idle:reset', opts.force ? `${idleKey.reset(c.id)}:${now}` : idleKey.reset(c.id), now);

      // Bù trừ để ledger:check vẫn khớp: tiền và từng món đang giữ (túi + trang bị).
      if (c.gold !== 0) {
        ledgerIns.run(c.id, 'gold', '', -c.gold, 'idle:reset', null, now);
        sum.goldRemoved += c.gold;
      }
      const have = new Map<string, number>();
      for (const r of sqlite.prepare('SELECT item_id, qty FROM items WHERE char_id = ?').all(c.id) as { item_id: string; qty: number }[]) have.set(r.item_id, (have.get(r.item_id) ?? 0) + r.qty);
      let eq: Record<string, { id?: unknown } | null> = {};
      try {
        eq = JSON.parse(c.equip) as typeof eq;
      } catch {
        // ledger:check cũng coi equip hỏng là lỗi; ở đây chỉ bỏ qua phần trang bị.
      }
      for (const slot of WEAR_SLOTS) {
        const id = eq?.[slot]?.id;
        if (typeof id === 'string') have.set(id, (have.get(id) ?? 0) + 1);
      }
      for (const [id, qty] of have) {
        if (qty !== 0) ledgerIns.run(c.id, 'item', id, -qty, 'idle:reset', null, now);
        sum.itemsRemoved += qty;
      }

      // Nguyên liệu và mảnh Đồ Phổ đang giữ (nếu reset chạy lại sau khi đã chơi idle).
      for (const r of sqlite.prepare('SELECT mat_id, qty FROM materials WHERE char_id = ? AND qty <> 0').all(c.id) as { mat_id: string; qty: number }[]) ledgerIns.run(c.id, 'mat', r.mat_id, -r.qty, 'idle:reset', null, now);
      for (const r of sqlite.prepare('SELECT bp_id, shards FROM blueprints WHERE char_id = ? AND shards <> 0').all(c.id) as { bp_id: string; shards: number }[]) ledgerIns.run(c.id, 'shard', r.bp_id, -r.shards, 'idle:reset', null, now);

      // Xóa tiến trình.
      sqlite.prepare('DELETE FROM items WHERE char_id = ?').run(c.id);
      sqlite.prepare('DELETE FROM branches WHERE char_id = ?').run(c.id);
      for (const t of ['materials', 'blueprints', 'stage_progress', 'boss_clears', 'idle_tower', 'forge_jobs', 'idle_report', 'pvp_defense', 'pvp_rating']) {
        sqlite.prepare(`DELETE FROM ${t} WHERE char_id = ?`).run(c.id);
      }
      sqlite
        .prepare(
          `UPDATE characters SET level = 1, xp = 0, gold = 0, hp = 1, mp = 0, x = 0, y = 0, z = 0, room = '', equip = '{}',
             quests = '{"active":{},"done":[]}', meta = '{}', bk = 0, tele = '', path = '', method = '', kinh_mach = '{}', tactics = '',
             farm_stage = '', last_settle_ts = ?, offline_cap_h = 8, forge_slots = 1, enhance_pity = 0, updated_at = ?
           WHERE id = ?`,
        )
        .run(now, now, c.id);

      // Gói "Đạo Hữu Cũ".
      const pack = oldFriendPack(c.level, rates);
      const d: IdleDelta = { gold: pack.gold, mats: pack.mats };
      const res = applyIdleDelta(sqlite, c.id, d, 'idle:old_friend_pack', null, { now, nested: true });
      if (!res.ok) throw new Error(`cấp gói Đạo Hữu Cũ thất bại cho nhân vật ${c.id}: ${res.reason} ${res.detail ?? ''}`);
      sum.goldGranted += pack.gold;
      for (const n of Object.values(pack.mats)) sum.oresGranted += n;
      if (outfitOk) {
        sqlite.prepare('INSERT OR IGNORE INTO wardrobe (char_id, item_id, at) VALUES (?, ?, ?)').run(c.id, outfitId, now);
        sum.outfitGranted = true;
      }
    }
    sqlite.prepare('INSERT OR REPLACE INTO idle_meta (key, value) VALUES (?, ?)').run(RESET_META_KEY, JSON.stringify({ ts: now, characters: sum.characters }));
    if (opts.dryRun) throw new Rollback();
  });
  try {
    run.immediate();
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return sum;
}
