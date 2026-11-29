// Điểm gắn của game idle trên server: một IdleService dùng chung mọi room `idle`.
// Store là SQLite (`SqliteIdleStore`, mọi đổi tiền/đồ qua `applyIdleDelta`); thu hoạch offline dùng `settleOffline` của idledb với hồ sơ cày
// từ mô phỏng chính thức. `IDLE_STORE=memory` (dev/thử) dùng bộ nhớ, mất khi khởi động lại.
import { randomBytes } from 'node:crypto';
import { IDLE_DATA } from '@dtl/content/idle';
import { sqlite } from '../db';
import { settleOffline } from '../idledb/offline';
import { IdleService } from './service';
import { PvpService } from './pvp';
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

export { IdleService } from './service';
export type { IdleStore, IdleCommit } from './store';
