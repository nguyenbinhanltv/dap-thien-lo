// Điểm gắn của game idle trên server: một IdleService dùng chung mọi room `idle`.
// Store hiện là bộ nhớ (mất khi khởi động lại): worker DB thay bằng SQLite (`createIdleStore`) cùng giao diện `IdleStore`.
import { IDLE_DATA } from '@dtl/content/idle';
import { IdleService } from './service';
import { MemoryIdleStore, type IdleStore } from './store';

export function createIdleStore(): IdleStore {
  return new MemoryIdleStore();
}

export const idleService = new IdleService({ store: createIdleStore(), data: IDLE_DATA });

export { IdleService } from './service';
export type { IdleStore, IdleCommit } from './store';
