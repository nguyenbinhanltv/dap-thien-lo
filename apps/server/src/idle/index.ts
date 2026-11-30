// Điểm gắn của game idle trên server: một IdleService dùng chung mọi room `idle`.
// Store là SQLite (`SqliteIdleStore`, mọi đổi tiền/đồ qua `applyIdleDelta`); thu hoạch offline dùng `settleOffline` của idledb với hồ sơ cày
// từ mô phỏng chính thức. `IDLE_STORE=memory` (dev/thử) dùng bộ nhớ, mất khi khởi động lại.
import { randomBytes } from 'node:crypto';
import { IDLE_DATA } from '@dtl/content/idle';
import { pvpDayOf, pvpSeasonOf } from '@dtl/shared';
import { config } from '../config';
import { sqlite } from '../db';
import { ensureRating } from './pvpdb';
import { settleOffline } from '../idledb/offline';
import { IdleService } from './service';
import { PvpService } from './pvp';
import { SectService } from './sect';
import { GiftService } from './gift';
import { SqliteIdleStore } from './sqliteStore';
import { towerBoardRows } from './towerdb';
import { MemoryIdleStore, type IdleStore } from './store';

export function createIdleStore(): IdleStore {
  return process.env.IDLE_STORE === 'memory' ? new MemoryIdleStore() : new SqliteIdleStore(sqlite);
}

const store = createIdleStore();
const secret = randomBytes(16).toString('hex');

export const idleService: IdleService = new IdleService({
  store,
  data: IDLE_DATA,
  secret,
  devGm: config.idleDevGm,
  ...(config.idleDevGm && store instanceof SqliteIdleStore
    ? {
        devFriend: (name: string) => {
          try {
            const now = Date.now();
            sqlite
              .prepare("INSERT INTO characters (account_id, name, level, path, last_settle_ts, idle_state) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?, 10, 'kiem_tu', ?, ?)")
              .run(name, now, JSON.stringify({ seq: 0, lastReq: -1, items: {} }));
            return true;
          } catch {
            return false; // trùng tên
          }
        },
        devPvp: (charId: number, rating: number) => {
          const now = Date.now();
          const season = pvpSeasonOf(now);
          ensureRating(sqlite, season, charId, pvpDayOf(now));
          sqlite.prepare('UPDATE pvp_rating SET rating = ?, attempts = 0, refresh_at = 0 WHERE season = ? AND char_id = ?').run(rating, season, charId);
          return true;
        },
      }
    : {}),
  ...(store instanceof SqliteIdleStore ? { towerBoard: (season: number, limit: number) => towerBoardRows(sqlite, season, limit) } : {}),
  beforeLoad:
    store instanceof SqliteIdleStore
      ? (charId, now) => {
          const out = settleOffline(sqlite, charId, now, {
            seed: (id, last) => idleService.seedFor('offline', id, last),
            profile: (c) => {
              const st = store.load(c.charId);
              return st ? idleService.farmProfileOf(st) : null;
            },
          });
          if (out.kind === 'error') throw new Error(`settleOffline: ${out.reason}${out.detail ? ` (${out.detail})` : ''}`);
        }
      : undefined,
});

/** Luận Đạo Đài (P6): cần SQLite (bảng pvp_*, ledger); với `IDLE_STORE=memory` thì không có (null). */
export const pvpService: PvpService | null =
  store instanceof SqliteIdleStore
    ? new PvpService({
        sqlite,
        loadState: (id) => store.load(id),
        secret: process.env.IDLE_PVP_SECRET || secret, // đặt IDLE_PVP_SECRET để dựng lại seed trận sau khi khởi động lại
        ...(process.env.IDLE_PVP_MIN_LEVEL ? { minLevel: Math.max(1, Number(process.env.IDLE_PVP_MIN_LEVEL) || 16) } : {}),
        onChanged: (id) => idleService.reload(id),
      })
    : null;

/** Tông Môn Ải Chủ + Nhật Ải Chủ (P7-5): cần SQLite; với `IDLE_STORE=memory` thì không có (null). */
export const sectService: SectService | null =
  store instanceof SqliteIdleStore
    ? new SectService({ sqlite, data: IDLE_DATA, loadState: (id) => store.load(id), secret: process.env.IDLE_PVP_SECRET || secret, onChanged: (id) => idleService.reload(id) })
    : null;

/** Tặng Lễ / Đạo Hữu (P7-7): cần SQLite; với `IDLE_STORE=memory` thì không có (null). */
export const giftService: GiftService | null = store instanceof SqliteIdleStore ? new GiftService({ sqlite, data: IDLE_DATA, loadState: (id) => store.load(id), onChanged: (id) => idleService.reload(id) }) : null;

export { IdleService } from './service';
export type { IdleStore, IdleCommit } from './store';
