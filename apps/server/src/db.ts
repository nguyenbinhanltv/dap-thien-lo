import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import {
  DISPLAY_SLOTS,
  initialBottleneck,
  INV_SIZE,
  isDisplaySlot,
  isEquipSlot,
  isRootId,
  isWearSlot,
  ELEM_ROOT_IDS,
  TRUC_CO_LEVEL,
  HOA_THAN_LEVEL,
  xpNeed,
  at,
} from '@dtl/shared';
import { ITEM } from '@dtl/content';
import { config } from './config';
import { log } from './log';
import { backupBeforeKiemTuOnly, migrateKiemTuOnly } from './idledb/kiemtuOnly';

export const accounts = sqliteTable('accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** 'g:<google sub>' hoặc 'dev:<tên>'. */
  sub: text('sub').notNull().unique(),
  email: text('email').notNull().default(''),
  createdAt: integer('created_at').notNull(),
});

export const invites = sqliteTable('invites', {
  email: text('email').primaryKey(),
});

export const characters = sqliteTable('characters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accountId: integer('account_id').notNull().unique(),
  name: text('name').notNull().unique(),
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  gold: integer('gold').notNull().default(0),
  hp: integer('hp').notNull().default(1),
  mp: integer('mp').notNull().default(0),
  x: real('x').notNull().default(0),
  y: real('y').notNull().default(0),
  z: real('z').notNull().default(0),
  room: text('room').notNull().default(''),
  equip: text('equip').notNull().default('{}'),
  quests: text('quests').notNull().default('{"active":{},"done":[]}'),
  meta: text('meta').notNull().default('{}'),
  /** Ngoại hình JSON `{"g":"m","dye":"attire_sect"}` (quyết định 6.4b); '' = nhân vật cũ, màu theo tên. */
  appearance: text('appearance').notNull().default(''),
  /** Tủ ngoại trang (P4): JSON `OutfitLook` (ghi đè hiển thị theo ô + nhuộm 3 kênh); rỗng = không dùng. */
  look: text('look').notNull().default(''),
  /** Linh căn ngũ hành (`RootId`); '' chỉ tồn tại tới lần migration/nạp đầu, sau đó luôn có. */
  root: text('root').notNull().default(''),
  /** Bình cảnh đã vượt cao nhất: 0, 5, 10 hoặc 15 (Phase 3-7). */
  bk: integer('bk').notNull().default(0),
  /** Truyền Tống Trận đã mở khóa (M-4): mảng JSON id (`TELE_PADS`), không gồm trận mở sẵn; '' = chưa qua migration. */
  tele: text('tele').notNull().default(''),
  updatedAt: integer('updated_at').notNull().default(0),
  // ---- Idle auto-battler (P4-DB, DATA_VERSION 8). Trục cảnh giới dùng lại `level`/`xp` (cấp 1–47 / Tu Vi), tiền mềm dùng lại `gold` (= Linh Thạch). ----
  /** Hướng tu (`kiem_tu`, `the_tu`…); '' = chưa chọn. */
  path: text('path').notNull().default(''),
  /** Công pháp đang dùng; '' = chưa chọn. */
  method: text('method').notNull().default(''),
  /** Kinh Mạch JSON `{"cong":n,"thu":n,"menh":n}`. */
  kinhMach: text('kinh_mach').notNull().default('{}'),
  /** Pháp Lệnh (JSON `IdleTacticRule[]`); '' = dùng mẫu của hướng tu. */
  tactics: text('tactics').notNull().default(''),
  /** Điểm cày hiện tại `"<stageId>:<tier>"`; '' = chưa đặt (tự chọn theo hồ sơ cày). */
  farmStage: text('farm_stage').notNull().default(''),
  /** Mốc thu hoạch gần nhất (ms, giờ server). 0 = chưa từng thu hoạch; chỉ đổi trong giao dịch có ledger. */
  lastSettleTs: integer('last_settle_ts').notNull().default(0),
  /** Trần offline (giờ): 8, nâng 12 bằng Tụ Linh Trận. */
  offlineCapH: integer('offline_cap_h').notNull().default(8),
  /** Số lò Luyện Bảo đã mở (1..FORGE_SLOTS_MAX). */
  forgeSlots: integer('forge_slots').notNull().default(1),
  /** Bảo hiểm cường hóa (%) tích lũy sau thất bại (mục 7). */
  enhancePity: integer('enhance_pity').notNull().default(0),
});

export const items = sqliteTable(
  'items',
  {
    charId: integer('char_id').notNull(),
    slot: integer('slot').notNull(),
    itemId: text('item_id').notNull(),
    qty: integer('qty').notNull(),
    plus: integer('plus').notNull().default(0),
    /** Phần đã roll của trang bị (JSON `ItemInst`: phẩm, ilvl, dòng chính/phụ, ngọc, ràng buộc); NULL = đồ cũ/vật phẩm thường. */
    inst: text('inst'),
    /** Ô khóa (TD-A): 1 = không bán/phân giải/làm nguyên liệu/gộp khi sắp xếp. */
    locked: integer('locked').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.slot] })],
);

/** Tủ ngoại trang (P4): món đã mở khóa theo nhân vật, vĩnh viễn (bán/phân giải món vẫn còn). Chỉ ghi trong `Character.tx`. */
export const wardrobe = sqliteTable(
  'wardrobe',
  {
    charId: integer('char_id').notNull(),
    itemId: text('item_id').notNull(),
    at: integer('at').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.itemId] })],
);

/**
 * Nhánh công pháp đã chọn (VS-2d): mỗi nhân vật, mỗi công pháp, mỗi mốc cảnh giới một dòng. Chỉ ghi trong `Character.tx`
 * (có khóa chống trùng và dòng ledger). Đổi công pháp không xóa: quay lại công pháp cũ thì nhánh cũ còn.
 */
export const branches = sqliteTable(
  'branches',
  {
    charId: integer('char_id').notNull(),
    method: text('method').notNull(),
    tier: integer('tier').notNull(),
    branch: text('branch').notNull(),
    at: integer('at').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.method, t.tier] })],
);

export const ledger = sqliteTable('ledger', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  charId: integer('char_id').notNull(),
  /** 'gold' | 'item' | 'noop'. */
  kind: text('kind').notNull(),
  ref: text('ref').notNull().default(''),
  delta: integer('delta').notNull(),
  reason: text('reason').notNull(),
  /** Khóa chống xử lý trùng; duy nhất nếu có. */
  idem: text('idem').unique(),
  ts: integer('ts').notNull(),
});

/**
 * Nguyên liệu dạng số (idle): Khoáng Thạch (`kt_*`), Linh Trần (`linh_tran`), Đạo Bài (`dao_bai`)… Mọi thay đổi chạy trong
 * `applyIdleDelta` (idle/store.ts) và có dòng ledger `kind='mat'`, `ref=<mat_id>`.
 */
export const materials = sqliteTable(
  'materials',
  {
    charId: integer('char_id').notNull(),
    matId: text('mat_id').notNull(),
    qty: integer('qty').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.matId] })],
);

/** Đồ Phổ theo nhân vật: `shards` = mảnh đang giữ (ledger `kind='shard'`), `level` 0 = chưa mở, 1.. = cấp Đồ Phổ. */
export const blueprints = sqliteTable(
  'blueprints',
  {
    charId: integer('char_id').notNull(),
    bpId: text('bp_id').notNull(),
    shards: integer('shards').notNull().default(0),
    level: integer('level').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.bpId] })],
);

/** Tầng cao nhất đã thắng theo Ải. */
export const stageProgress = sqliteTable(
  'stage_progress',
  {
    charId: integer('char_id').notNull(),
    stageId: text('stage_id').notNull(),
    best: integer('best').notNull().default(0),
    clearedAt: integer('cleared_at').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.stageId] })],
);

/** Ải Chủ đã hạ (mở cổng Ải/Đột Phá). */
export const bossClears = sqliteTable(
  'boss_clears',
  {
    charId: integer('char_id').notNull(),
    bossId: text('boss_id').notNull(),
    at: integer('at').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.charId, t.bossId] })],
);

/** Đạp Thiên Tháp: kỷ lục toàn thời và của mùa hiện tại (mùa 14 ngày, reset theo mùa). */
export const idleTower = sqliteTable('idle_tower', {
  charId: integer('char_id').primaryKey(),
  best: integer('best').notNull().default(0),
  season: integer('season').notNull().default(0),
  seasonBest: integer('season_best').notNull().default(0),
});

/** Lò Luyện Bảo đang chạy: chi phí đã trừ lúc bắt đầu (ledger `forge:<charId>:<seq>`); nhận món khi `doneAt` đến. */
export const forgeJobs = sqliteTable(
  'forge_jobs',
  {
    charId: integer('char_id').notNull(),
    slot: integer('slot').notNull(),
    bpId: text('bp_id').notNull(),
    ilvl: integer('ilvl').notNull(),
    /** Hạt roll chốt lúc bắt đầu (không chọn lại được bằng cách thoát/vào). */
    seed: integer('seed').notNull(),
    startedAt: integer('started_at').notNull(),
    doneAt: integer('done_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.charId, t.slot] })],
);

/** Báo cáo Thu Hoạch gần nhất (JSON) để client hiển thị sau đăng nhập. */
export const idleReport = sqliteTable('idle_report', {
  charId: integer('char_id').primaryKey(),
  ts: integer('ts').notNull(),
  data: text('data').notNull(),
});

/** Luận Đạo Đài (P6; bảng có sẵn để di trú một lần, P4 chưa ghi): snapshot phòng thủ khóa, Đạo Vị, trận. */
export const pvpDefense = sqliteTable('pvp_defense', {
  charId: integer('char_id').primaryKey(),
  snap: text('snap').notNull(),
  lockedUntil: integer('locked_until').notNull().default(0),
  updatedAt: integer('updated_at').notNull().default(0),
});
export const pvpRating = sqliteTable(
  'pvp_rating',
  {
    season: integer('season').notNull(),
    charId: integer('char_id').notNull(),
    rating: integer('rating').notNull().default(1000),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    /** Ngày (UTC, số ngày từ epoch) của `attempts`. */
    day: integer('day').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    /** Làm mới gợi ý đối thủ: mốc lần gần nhất (ms) và bộ đếm (hạt ghép). */
    refreshAt: integer('refresh_at').notNull().default(0),
    refreshN: integer('refresh_n').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.season, t.charId] })],
);
export const pvpMatch = sqliteTable('pvp_match', {
  id: text('id').primaryKey(),
  season: integer('season').notNull(),
  attacker: integer('attacker').notNull(),
  /** char_id phòng thủ, hoặc số âm nếu là Phân Ảnh. */
  defender: integer('defender').notNull(),
  seed: integer('seed').notNull(),
  winner: text('winner').notNull(),
  ratingDelta: integer('rating_delta').notNull().default(0),
  ts: integer('ts').notNull(),
});

/** Dấu mốc một lần của idle (vd. `idle_reset_v1`). */
export const idleMeta = sqliteTable('idle_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

const DDL = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS invites (email TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  gold INTEGER NOT NULL DEFAULT 0,
  hp INTEGER NOT NULL DEFAULT 1,
  mp INTEGER NOT NULL DEFAULT 0,
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  z REAL NOT NULL DEFAULT 0,
  room TEXT NOT NULL DEFAULT '',
  equip TEXT NOT NULL DEFAULT '{}',
  quests TEXT NOT NULL DEFAULT '{"active":{},"done":[]}',
  meta TEXT NOT NULL DEFAULT '{}',
  appearance TEXT NOT NULL DEFAULT '',
  look TEXT NOT NULL DEFAULT '',
  root TEXT NOT NULL DEFAULT '',
  bk INTEGER NOT NULL DEFAULT 0,
  tele TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS items (
  char_id INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  item_id TEXT NOT NULL,
  qty INTEGER NOT NULL,
  plus INTEGER NOT NULL DEFAULT 0,
  inst TEXT,
  locked INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, slot)
);
CREATE TABLE IF NOT EXISTS wardrobe (
  char_id INTEGER NOT NULL,
  item_id TEXT NOT NULL,
  at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, item_id)
);
CREATE TABLE IF NOT EXISTS branches (
  char_id INTEGER NOT NULL,
  method TEXT NOT NULL,
  tier INTEGER NOT NULL,
  branch TEXT NOT NULL,
  at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, method, tier)
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  char_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  idem TEXT UNIQUE,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_char ON ledger (char_id);
CREATE TABLE IF NOT EXISTS practice_snap (
  char_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS materials (
  char_id INTEGER NOT NULL,
  mat_id TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (char_id, mat_id)
);
CREATE TABLE IF NOT EXISTS blueprints (
  char_id INTEGER NOT NULL,
  bp_id TEXT NOT NULL,
  shards INTEGER NOT NULL DEFAULT 0 CHECK (shards >= 0),
  level INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, bp_id)
);
CREATE TABLE IF NOT EXISTS stage_progress (
  char_id INTEGER NOT NULL,
  stage_id TEXT NOT NULL,
  best INTEGER NOT NULL DEFAULT 0,
  cleared_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, stage_id)
);
CREATE TABLE IF NOT EXISTS boss_clears (
  char_id INTEGER NOT NULL,
  boss_id TEXT NOT NULL,
  at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, boss_id)
);
CREATE TABLE IF NOT EXISTS idle_tower (
  char_id INTEGER PRIMARY KEY,
  best INTEGER NOT NULL DEFAULT 0,
  season INTEGER NOT NULL DEFAULT 0,
  season_best INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS forge_jobs (
  char_id INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  bp_id TEXT NOT NULL,
  ilvl INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  done_at INTEGER NOT NULL,
  PRIMARY KEY (char_id, slot)
);
CREATE TABLE IF NOT EXISTS idle_report (
  char_id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pvp_defense (
  char_id INTEGER PRIMARY KEY,
  snap TEXT NOT NULL,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pvp_rating (
  season INTEGER NOT NULL,
  char_id INTEGER NOT NULL,
  rating INTEGER NOT NULL DEFAULT 1000,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  day INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  refresh_at INTEGER NOT NULL DEFAULT 0,
  refresh_n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (season, char_id)
);
CREATE TABLE IF NOT EXISTS pvp_match (
  id TEXT PRIMARY KEY,
  season INTEGER NOT NULL,
  attacker INTEGER NOT NULL,
  defender INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  winner TEXT NOT NULL,
  rating_delta INTEGER NOT NULL DEFAULT 0,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS idle_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sect_week (
  week INTEGER PRIMARY KEY,
  boss TEXT NOT NULL,
  target INTEGER NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  n_active INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sect_hit (
  week INTEGER NOT NULL,
  char_id INTEGER NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  kill_claimed INTEGER NOT NULL DEFAULT 0,
  week_claimed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (week, char_id)
);
CREATE TABLE IF NOT EXISTS sect_try (
  week INTEGER NOT NULL,
  char_id INTEGER NOT NULL,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL,
  milli INTEGER NOT NULL,
  PRIMARY KEY (week, char_id, day, n)
);
CREATE TABLE IF NOT EXISTS idle_gift (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_char INTEGER NOT NULL,
  to_char INTEGER NOT NULL,
  item TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL,
  day INTEGER NOT NULL,
  claimed_at INTEGER,
  claim_day INTEGER
);
CREATE INDEX IF NOT EXISTS idle_gift_to ON idle_gift (to_char, claimed_at);
CREATE INDEX IF NOT EXISTS idle_gift_from ON idle_gift (from_char, day);
CREATE TABLE IF NOT EXISTS day_boss (
  char_id INTEGER NOT NULL,
  day INTEGER NOT NULL,
  milli INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_id, day)
);
`;

/**
 * Cột thêm sau khi bảng đã có dữ liệu: `CREATE TABLE IF NOT EXISTS` không thêm cột vào bảng cũ nên phải ALTER.
 * Mỗi cột mới trong DDL ở trên (sau bản đầu) phải có một dòng ở đây.
 */
const ADDED_COLUMNS: [table: string, column: string, ddl: string][] = [
  ['characters', 'appearance', "TEXT NOT NULL DEFAULT ''"],
  ['items', 'inst', 'TEXT'],
  ['items', 'locked', 'INTEGER NOT NULL DEFAULT 0'],
  ['characters', 'root', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'bk', 'INTEGER NOT NULL DEFAULT 0'],
  ['characters', 'tele', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'look', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'path', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'method', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'kinh_mach', "TEXT NOT NULL DEFAULT '{}'"],
  ['characters', 'tactics', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'farm_stage', "TEXT NOT NULL DEFAULT ''"],
  ['characters', 'last_settle_ts', 'INTEGER NOT NULL DEFAULT 0'],
  ['characters', 'offline_cap_h', 'INTEGER NOT NULL DEFAULT 8'],
  ['characters', 'forge_slots', 'INTEGER NOT NULL DEFAULT 1'],
  ['characters', 'enhance_pity', 'INTEGER NOT NULL DEFAULT 0'],
  // Trạng thái idle không quan hệ (P4 server, -333): JSON { seq, lastReq, items } — trang bị đang mặc + bộ đếm commit/yêu cầu. Chỉ đổi qua applyIdleDelta (`set.idle_state`).
  ['characters', 'idle_state', "TEXT NOT NULL DEFAULT ''"],
  // Luận Đạo Đài (P6): làm mới gợi ý đối thủ miễn phí 1 lần/giờ.
  ['pvp_rating', 'refresh_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['pvp_rating', 'refresh_n', 'INTEGER NOT NULL DEFAULT 0'],
];

/** Phiên bản dữ liệu (PRAGMA user_version). 1 = trang bị 8 ô (Phase 3-1); 2 = linh căn + bình cảnh (Phase 3-7); 3 = Truyền Tống Trận (M-4); 4 = thang 28 cấp (E1-C: tu vi Trúc Cơ, bình cảnh); 6 = trần cấp 32 (DV-3K: tu vi cấp 28 từng là trần `99.999.999` nên bị kẹp về `xpNeed(28)`); 7 = tủ ngoại trang P4 (điền `wardrobe` từ túi + trang bị hiện có); 5 = túi 120 ô + cột `items.locked` (TD-A; không cần đổi dữ liệu: túi chỉ là các hàng theo ô, đồ cũ ở ô 0–29 giữ nguyên). */
export const DATA_VERSION = 10;
// 10 = 01/12 chỉ giữ Kiếm tu + Lâm Thồn: nhân vật ở 8 hướng đã gỡ ép về kiem_tu (`idledb/kiemtuOnly.ts`, có sao lưu trước, ledger `noop` idempotent).
// 9 = P7-5: sect_week/sect_hit/sect_try/day_boss (Tông Môn Ải Chủ, Nhật Ải Chủ); chỉ thêm bảng, không đổi dữ liệu cũ.
// 8 = idle (P4-DB): bảng materials/blueprints/stage_progress/boss_clears/idle_tower/forge_jobs/idle_report/pvp_*/idle_meta và cột idle của
// `characters`. KHÔNG đổi dữ liệu cũ: reset tiến trình là script riêng `pnpm idle:reset` (có sao lưu), không chạy trong migration.

/**
 * Chuyển trang bị từ 3 ô (weapon/robe/accessory) sang 8 ô: `accessory` đi vào ô đúng loại của mẫu
 * (ngọc bội → jade, giới chỉ → ring). Chỉ đổi chỗ, không tạo hay mất vật phẩm nên không ghi ledger.
 * Khóa lạ khác được đưa về túi. Chạy một lần (user_version), idempotent.
 */
function migrateEquipSlots(sqlite: Database.Database): void {
  const rows = sqlite.prepare('SELECT id, equip FROM characters').all() as { id: number; equip: string }[];
  const upd = sqlite.prepare('UPDATE characters SET equip = ? WHERE id = ?');
  const usedSlots = sqlite.prepare('SELECT slot FROM items WHERE char_id = ?');
  const putItem = sqlite.prepare('INSERT INTO items (char_id, slot, item_id, qty, plus, inst) VALUES (?, ?, ?, 1, ?, ?)');
  for (const r of rows) {
    let eq: Record<string, { id: string; n: number; plus?: number; inst?: unknown }>;
    try {
      eq = JSON.parse(r.equip) as typeof eq;
    } catch {
      continue;
    }
    if (!eq || typeof eq !== 'object') continue;
    const out: typeof eq = {};
    const stray: { id: string; n: number; plus?: number; inst?: unknown }[] = [];
    let changed = false;
    for (const [k, it] of Object.entries(eq)) {
      if (!it || typeof it.id !== 'string') {
        changed = true;
        continue;
      }
      if (isWearSlot(k)) {
        out[k] = it;
        continue;
      }
      changed = true;
      const kind = ITEM.get(it.id)?.kind;
      if (isEquipSlot(kind) && !out[kind] && !eq[kind]) out[kind] = it;
      else stray.push(it);
    }
    if (!changed) continue;
    if (stray.length) {
      const used = new Set((usedSlots.all(r.id) as { slot: number }[]).map((x) => x.slot));
      for (const it of stray) {
        let i = 0;
        while (i < INV_SIZE && used.has(i)) i++;
        if (i >= INV_SIZE) {
          // Không xảy ra với dữ liệu 3 ô cũ (accessory luôn có ô); chỉ là lưới an toàn cho khóa lạ.
          log.warn('[migrate] túi đầy, bỏ vật phẩm không có ô:', r.id, it.id);
          continue;
        }
        used.add(i);
        putItem.run(r.id, i, it.id, it.plus ?? 0, it.inst ? JSON.stringify(it.inst) : null);
      }
    }
    upd.run(JSON.stringify(out), r.id);
  }
}

/** Linh căn xác định theo tên cho nhân vật cũ (cùng tên luôn ra cùng linh căn, không cần ngẫu nhiên). */
export function rootForName(name: string): (typeof ELEM_ROOT_IDS)[number] {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  // Chỉ trên năm nguồn ngũ hành: thêm Lôi (TN-1) không được làm đổi nguồn của nhân vật cũ.
  return at(ELEM_ROOT_IDS, h % ELEM_ROOT_IDS.length, 'ELEM_ROOT_IDS');
}

/**
 * Phase 3-7: gán linh căn cho nhân vật chưa có và đặt bình cảnh đã vượt theo cấp hiện tại
 * (người đã qua tầng 5/10 không bị chặn lại). Không đụng vật phẩm/tiền nên không ghi ledger. Idempotent.
 */
function migrateRealm(sqlite: Database.Database): void {
  const rows = sqlite.prepare('SELECT id, name, level, root FROM characters').all() as {
    id: number;
    name: string;
    level: number;
    root: string;
  }[];
  const upd = sqlite.prepare('UPDATE characters SET root = ?, bk = ? WHERE id = ?');
  for (const r of rows) upd.run(isRootId(r.root) ? r.root : rootForName(r.name), initialBottleneck(r.level), r.id);
}

/** M-4: nhân vật cũ chưa có cột `tele`. Truyền Tống Trận đã gỡ (X3): chỉ đánh dấu đã qua migration (mảng rỗng), không đụng vật phẩm/tiền. Idempotent. */
export function migrateTele(sqlite: Database.Database): void {
  sqlite.prepare("UPDATE characters SET tele = '[]' WHERE tele = ''").run();
}

/** `xpNeed` cũ của cấp Trúc Cơ 16–18 trước E1-C (30k/50k/70k); cấp 18 từng là trần nên tu vi ở đó không bị chặn ở mức này. */
const legacyTrucCoNeed = (level: number) => 30_000 + (level - TRUC_CO_LEVEL) * 20_000;

/**
 * E1-C: thang 28 cấp đổi `xpNeed` cấp 16–18 (30k/50k/70k → 56k/59k/62k) và thêm bình cảnh ở Trúc Cơ 17/19.
 * Nhân vật đang ở cấp 16–18 giữ **tỉ lệ** tiến độ trong cấp (tu vi nhân `xpNeed` mới / cũ, tối đa bằng đầy), nên không mất
 * tiến độ tương đối; người ở cấp 18 từng không bị chặn (cấp tối đa cũ) nên tu vi thừa bị chặn ở mức đầy và vẫn lên được cấp 19.
 * `bk` nâng lên bình cảnh đã vượt theo cấp (người ở 18 đã qua nút 17). Không đụng vật phẩm/tiền nên không ghi ledger.
 * Chỉ chạy một lần nhờ `user_version` (gọi lại sẽ nhân tỉ lệ lần nữa), xem `migrate`.
 */
/** DV-3K: cấp 28 hết là trần (`xpNeed` 99.999.999 → 234.000): tu vi tích thừa bị kẹp về mức đầy để không lên thẳng cấp 29 khi nâng trần. Chạy một lần (user_version). */
export function migrateHoaThanXp(sqlite: Database.Database): void {
  sqlite.prepare('UPDATE characters SET xp = MIN(xp, ?) WHERE level = ?').run(xpNeed(HOA_THAN_LEVEL), HOA_THAN_LEVEL);
}

function migrateTrucCoXp(sqlite: Database.Database): void {
  const rows = sqlite.prepare('SELECT id, level, xp, bk FROM characters WHERE level >= ? AND level <= 18').all(TRUC_CO_LEVEL) as {
    id: number;
    level: number;
    xp: number;
    bk: number;
  }[];
  const upd = sqlite.prepare('UPDATE characters SET xp = ?, bk = ? WHERE id = ?');
  for (const r of rows) {
    const oldNeed = legacyTrucCoNeed(r.level);
    const newNeed = xpNeed(r.level);
    const xp = Math.min(newNeed, Math.round((Math.max(0, r.xp) * newNeed) / oldNeed));
    upd.run(xp, Math.max(r.bk, initialBottleneck(r.level)), r.id);
  }
}

/**
 * Tủ ngoại trang (P4): điền `wardrobe` từ mọi món có hình trên người đang nằm ở túi hoặc trang bị của từng nhân vật.
 * Không tạo/mất vật phẩm hay tiền nên không ghi ledger. Idempotent (INSERT OR IGNORE).
 */
export function migrateWardrobe(sqlite: Database.Database): void {
  const ins = sqlite.prepare('INSERT OR IGNORE INTO wardrobe (char_id, item_id, at) VALUES (?, ?, ?)');
  const now = Date.now();
  const show = (id: unknown): id is string => typeof id === 'string' && isDisplaySlot(ITEM.get(id)?.kind);
  for (const r of sqlite.prepare('SELECT char_id, item_id FROM items').all() as { char_id: number; item_id: string }[]) {
    if (show(r.item_id)) ins.run(r.char_id, r.item_id, now);
  }
  for (const r of sqlite.prepare('SELECT id, equip FROM characters').all() as { id: number; equip: string }[]) {
    let eq: Record<string, { id?: unknown } | null> = {};
    try {
      eq = JSON.parse(r.equip) as typeof eq;
    } catch {
      continue;
    }
    if (!eq || typeof eq !== 'object') continue;
    for (const slot of DISPLAY_SLOTS) {
      const id = eq[slot]?.id;
      if (show(id)) ins.run(r.id, id, now);
    }
  }
}


function migrate(sqlite: Database.Database): void {
  // Một transaction: lỗi giữa chừng thì không để DB nửa vời (SQLite cho ALTER trong transaction).
  sqlite.transaction(() => {
    for (const [table, column, ddl] of ADDED_COLUMNS) {
      const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
      if (!cols.some((c) => c.name === column)) sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
    }
    const v = sqlite.pragma('user_version', { simple: true }) as number;
    if (v < 1) migrateEquipSlots(sqlite);
    if (v < 2) migrateRealm(sqlite);
    if (v < 3) migrateTele(sqlite);
    if (v < 4) migrateTrucCoXp(sqlite);
    if (v < 6) migrateHoaThanXp(sqlite);
    if (v < 7) migrateWardrobe(sqlite);
    if (v < 10) migrateKiemTuOnly(sqlite);
    if (v < DATA_VERSION) sqlite.pragma(`user_version = ${DATA_VERSION}`);
  })();
}

export function openDb(file: string = config.dbFile) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  // Checkpoint WAL ít lần hơn (mặc định 1000 trang ~ 4 MB): mỗi lần checkpoint fsync đồng bộ ngay trong commit của nhịp bơm idle (Q1.3).
  sqlite.pragma('wal_autocheckpoint = 8000');
  sqlite.exec(DDL);
  if ((sqlite.pragma('user_version', { simple: true }) as number) < 10) {
    const bak = backupBeforeKiemTuOnly(sqlite, file);
    if (bak) log.info(`[migrate] đã sao lưu DB trước khi ép hướng tu về Kiếm tu: ${bak}`);
  }
  migrate(sqlite);
  return { sqlite, db: drizzle(sqlite) };
}

const opened = openDb();
export const sqlite = opened.sqlite;
export const db = opened.db;
