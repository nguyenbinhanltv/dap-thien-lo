// SQL của Luận Đạo Đài (P6): Đạo Vị theo mùa, snapshot phòng thủ, bảng xếp hạng, thưởng mùa chờ nhận.
// Chỉ đọc/ghi các bảng `pvp_*`; đổi tiền/nguyên liệu luôn qua `applyIdleDelta` ở `pvp.ts`.
import type Database from 'better-sqlite3';
import { PVP_CLAIM_MIN_MATCHES, PVP_RATING_START, parseSnapshot, pvpSoftReset, type PvpSnapshot } from '@dtl/shared';
import { idleKey } from '../idledb/store';

export interface RatingRow {
  season: number;
  charId: number;
  rating: number;
  wins: number;
  losses: number;
  day: number;
  attempts: number;
  refreshAt: number;
  refreshN: number;
}

interface RawRating {
  season: number;
  char_id: number;
  rating: number;
  wins: number;
  losses: number;
  day: number;
  attempts: number;
  refresh_at: number;
  refresh_n: number;
}
const toRow = (r: RawRating): RatingRow => ({ season: r.season, charId: r.char_id, rating: r.rating, wins: r.wins, losses: r.losses, day: r.day, attempts: r.attempts, refreshAt: r.refresh_at, refreshN: r.refresh_n });

/** Đạo Vị khởi đầu của nhân vật ở mùa `season`: reset mềm từ mùa gần nhất trước đó, không có thì 1000. */
export function startRating(db: Database.Database, season: number, charId: number): number {
  const prev = db.prepare('SELECT rating FROM pvp_rating WHERE char_id = ? AND season < ? ORDER BY season DESC LIMIT 1').get(charId, season) as { rating: number } | undefined;
  return prev ? pvpSoftReset(prev.rating) : PVP_RATING_START;
}

/** Đạo Vị hiện tại để so ghép (không tạo dòng). */
export function peekRating(db: Database.Database, season: number, charId: number): number {
  const r = db.prepare('SELECT rating FROM pvp_rating WHERE season = ? AND char_id = ?').get(season, charId) as { rating: number } | undefined;
  return r ? r.rating : startRating(db, season, charId);
}

/** Dòng Đạo Vị của mùa (tạo lười khi chưa có), đồng thời đưa `attempts` về 0 khi sang ngày mới. */
export function ensureRating(db: Database.Database, season: number, charId: number, day: number): RatingRow {
  let r = db.prepare('SELECT * FROM pvp_rating WHERE season = ? AND char_id = ?').get(season, charId) as RawRating | undefined;
  if (!r) {
    db.prepare('INSERT OR IGNORE INTO pvp_rating (season, char_id, rating, day) VALUES (?, ?, ?, ?)').run(season, charId, startRating(db, season, charId), day);
    r = db.prepare('SELECT * FROM pvp_rating WHERE season = ? AND char_id = ?').get(season, charId) as RawRating;
  }
  if (r.day !== day) {
    db.prepare('UPDATE pvp_rating SET day = ?, attempts = 0 WHERE season = ? AND char_id = ?').run(day, season, charId);
    r = { ...r, day, attempts: 0 };
  }
  return toRow(r);
}

export interface DefenseRow {
  snap: PvpSnapshot;
  lockedUntil: number;
  updatedAt: number;
}

/** Phòng thủ đã lưu; snapshot hỏng/sai version coi như không có. */
export function getDefense(db: Database.Database, charId: number): DefenseRow | null {
  const r = db.prepare('SELECT snap, locked_until, updated_at FROM pvp_defense WHERE char_id = ?').get(charId) as { snap: string; locked_until: number; updated_at: number } | undefined;
  if (!r) return null;
  const snap = parseSnapshot(r.snap);
  return snap ? { snap, lockedUntil: r.locked_until, updatedAt: r.updated_at } : null;
}

export function putDefense(db: Database.Database, snap: PvpSnapshot, lockedUntil: number, now: number): void {
  db.prepare('INSERT INTO pvp_defense (char_id, snap, locked_until, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (char_id) DO UPDATE SET snap = excluded.snap, locked_until = excluded.locked_until, updated_at = excluded.updated_at').run(
    snap.charId,
    JSON.stringify(snap),
    lockedUntil,
    now,
  );
}

/** Mọi phòng thủ hợp lệ trừ của `exceptId` (nhóm nhỏ; giới hạn cứng để một bảng phình không làm treo tick). */
export function defenseCandidates(db: Database.Database, exceptId: number, limit = 500): PvpSnapshot[] {
  const out: PvpSnapshot[] = [];
  for (const r of db.prepare('SELECT snap FROM pvp_defense WHERE char_id != ? LIMIT ?').all(exceptId, limit) as { snap: string }[]) {
    const s = parseSnapshot(r.snap);
    if (s) out.push(s);
  }
  return out;
}

export function playerName(db: Database.Database, charId: number): string {
  return (db.prepare('SELECT name FROM characters WHERE id = ?').get(charId) as { name: string } | undefined)?.name ?? '';
}

export interface BoardRow {
  charId: number;
  name: string;
  rating: number;
  wins: number;
  losses: number;
}

/** Top mùa: chỉ người đã đánh ít nhất một trận; Đạo Vị ↓, thắng ↓, id ↑. */
export function topBoard(db: Database.Database, season: number, limit: number): BoardRow[] {
  return (
    db
      .prepare(
        `SELECT r.char_id AS charId, c.name AS name, r.rating AS rating, r.wins AS wins, r.losses AS losses
         FROM pvp_rating r JOIN characters c ON c.id = r.char_id
         WHERE r.season = ? AND r.wins + r.losses >= 1
         ORDER BY r.rating DESC, r.wins DESC, r.char_id ASC LIMIT ?`,
      )
      .all(season, limit) as BoardRow[]
  );
}

/** Thứ hạng (1 = đầu) của nhân vật trong mùa, cùng luật sắp xếp với `topBoard`. */
export function rankOf(db: Database.Database, season: number, charId: number): number {
  const me = db.prepare('SELECT rating, wins FROM pvp_rating WHERE season = ? AND char_id = ?').get(season, charId) as { rating: number; wins: number } | undefined;
  if (!me) return 0;
  const n = db
    .prepare(
      `SELECT COUNT(*) AS n FROM pvp_rating WHERE season = ? AND wins + losses >= 1 AND char_id != ?
         AND (rating > ? OR (rating = ? AND (wins > ? OR (wins = ? AND char_id < ?))))`,
    )
    .get(season, charId, me.rating, me.rating, me.wins, me.wins, charId) as { n: number };
  return n.n + 1;
}

export interface PendingClaim {
  season: number;
  rating: number;
  rank: number;
}

/** Mùa đã kết thúc, đủ số trận mà chưa nhận thưởng (cũ nhất trước; khóa nhận = khóa ledger `season:<mùa>:<char>`). */
export function pendingClaim(db: Database.Database, charId: number, currentSeason: number): PendingClaim | null {
  const rows = db
    .prepare('SELECT season, rating FROM pvp_rating WHERE char_id = ? AND season < ? AND wins + losses >= ? ORDER BY season ASC LIMIT 12')
    .all(charId, currentSeason, PVP_CLAIM_MIN_MATCHES) as { season: number; rating: number }[];
  for (const r of rows) {
    if (db.prepare('SELECT 1 FROM ledger WHERE idem = ?').get(idleKey.season(r.season, charId))) continue;
    return { season: r.season, rating: r.rating, rank: rankOf(db, r.season, charId) };
  }
  return null;
}
