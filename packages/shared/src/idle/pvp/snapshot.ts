// Snapshot phòng thủ (bất biến, có version). Server dựng từ trạng thái nhân vật; không bao giờ nhận từ client.
import { hashSeed } from '../rng';
import { IDLE_LT_MODEL, IDLE_PATHS } from '../economy';
import type { IdleBuild } from '../simtypes';

export const PVP_SNAP_VERSION = 1;
const SNAP_MAX_CHARS = 60_000;

export interface PvpSnapshot {
  v: typeof PVP_SNAP_VERSION;
  charId: number;
  name: string;
  path: string;
  /** Model nhân vật lúc chụp (chỉ hình; không có = Kiếm tu). Thêm 08/12, trường tùy chọn nên không đổi `v`. */
  model?: typeof IDLE_LT_MODEL;
  level: number;
  /** Lực chiến lúc chụp (để hiển thị/ghép; trận không dùng). */
  lc: number;
  ts: number;
  build: IdleBuild;
}

export const snapshotHash = (s: PvpSnapshot): number => hashSeed(JSON.stringify(s));

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Đọc snapshot từ chuỗi lưu. Sai version/hình dạng/quá cỡ/hướng tu đã gỡ (kể cả `tuyet_thuc` cũ, 08/12) → null (coi như không có phòng thủ, dựng lại khi vào Luận Đạo). */
export function parseSnapshot(raw: string): PvpSnapshot | null {
  if (typeof raw !== 'string' || raw.length > SNAP_MAX_CHARS) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(v) || v.v !== PVP_SNAP_VERSION) return null;
  if (!Number.isInteger(v.charId) || typeof v.name !== 'string' || typeof v.path !== 'string' || !(IDLE_PATHS as readonly string[]).includes(v.path) || !Number.isInteger(v.level) || !num(v.lc) || !num(v.ts)) return null;
  if (v.model !== undefined && v.model !== IDLE_LT_MODEL) return null;
  const b = v.build;
  if (!isObj(b) || typeof b.id !== 'string' || !isObj(b.stats) || !Array.isArray(b.basic) || !Array.isArray(b.skills) || !Array.isArray(b.tactics)) return null;
  if (!num(b.stats.hp) || !num(b.stats.atk) || b.stats.hp <= 0) return null;
  return v as unknown as PvpSnapshot;
}
