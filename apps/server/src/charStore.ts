// Nhân vật ở mức đăng nhập/sân khấu (W3a, 01/12): bản gọn thay `game/character.ts` của MMORPG (túi, trang bị, công pháp, bình cảnh… đã gỡ).
// Dòng `characters` là chung với idle (cấp/Tu Vi/Linh Thạch do IdleService ghi); ở đây chỉ tìm/tạo/đọc, KHÔNG ghi lại nhân vật cũ.
import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { type Appearance, type CharView, appearanceFromDb, defaultAppearance, isRootId, playerBaseStats, ROOT_IDS, type RootId, xpNeed } from '@dtl/shared';
import { APPEARANCE } from '@dtl/content';
import { characters, db, rootForName } from './db';

export interface StageChar {
  id: number;
  name: string;
  level: number;
  appearance: Appearance;
  view(): CharView;
}

export function findCharByAccount(accountId: number): number | null {
  const row = db.select({ id: characters.id }).from(characters).where(eq(characters.accountId, accountId)).get();
  return row ? row.id : null;
}

export function charNameTaken(name: string): boolean {
  return !!db.select({ id: characters.id }).from(characters).where(eq(characters.name, name)).get();
}

/** `appearance` phải đã qua `parseAppearance`; null = mặc định. Trả id nhân vật mới. */
export function createChar(accountId: number, name: string, appearance: Appearance | null = null, root: RootId | null = null): number {
  const base = playerBaseStats(1);
  const row = db
    .insert(characters)
    .values({
      accountId,
      name,
      level: 1,
      xp: 0,
      gold: 0,
      hp: base.hp,
      mp: base.mp,
      x: 0,
      y: 0,
      z: 0,
      room: '',
      appearance: JSON.stringify(appearance ?? defaultAppearance(APPEARANCE)),
      // Người chơi chọn thì theo, không thì thiên ý (ngẫu nhiên thật, server quyết).
      root: root ?? ROOT_IDS[randomInt(ROOT_IDS.length)],
      updatedAt: Date.now(),
    })
    .returning({ id: characters.id })
    .get();
  return row.id;
}

/** Đọc nhân vật cho sân khấu idle (không ghi gì). */
export function loadStageChar(id: number): StageChar {
  const row = db.select().from(characters).where(eq(characters.id, id)).get();
  if (!row) throw new Error('character not found: ' + id);
  const base = playerBaseStats(row.level);
  const root = isRootId(row.root) ? row.root : rootForName(row.name);
  return {
    id: row.id,
    name: row.name,
    level: row.level,
    appearance: appearanceFromDb(APPEARANCE, row.appearance),
    view: () => ({
      name: row.name,
      level: row.level,
      xp: Math.min(row.xp, xpNeed(row.level)),
      xpNeed: xpNeed(row.level),
      hp: Math.min(base.hp, Math.max(1, row.hp)),
      mhp: base.hp,
      mp: Math.min(base.mp, row.mp),
      mmp: base.mp,
      atk: base.atk,
      def: base.def,
      gold: row.gold,
      root,
      dao: '',
      bk: 0,
      trial: 0,
      retry: 0,
    }),
  };
}
