// Bảng Đạp Thiên Tháp của mùa (cả nhóm bạn): đọc `idle_tower` ghép tên nhân vật.
import type Database from 'better-sqlite3';

export interface TowerBoardRow {
  charId: number;
  name: string;
  floor: number;
}

/** Top theo kỷ lục mùa (tầng giảm dần, id tăng dần); chỉ người đã leo qua ít nhất một tầng trong mùa này. */
export function towerBoardRows(db: Database.Database, season: number, limit: number): TowerBoardRow[] {
  return db
    .prepare(
      `SELECT t.char_id AS charId, c.name AS name, t.season_best AS floor
       FROM idle_tower t JOIN characters c ON c.id = t.char_id
       WHERE t.season = ? AND t.season_best >= 1
       ORDER BY t.season_best DESC, t.char_id ASC LIMIT ?`,
    )
    .all(season, limit) as TowerBoardRow[];
}
