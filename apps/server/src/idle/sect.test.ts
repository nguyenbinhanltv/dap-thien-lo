// Tông Môn Ải Chủ + Nhật Ải Chủ trên SQLite thật (bộ nhớ): lượt/ngày, máu chung cộng dồn, thưởng qua ledger, chống nhận hai lần, tuần cũ, đan.
import { beforeAll, describe, expect, it } from 'vitest';
import { SECT_C, SECT_DAILY_ATTEMPTS, SECT_GAP_MS, QUEST_DAY_MS, PVP_EPOCH, sectWeekOf } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let IdleService: typeof import('./service').IdleService;
let SqliteIdleStore: typeof import('./sqliteStore').SqliteIdleStore;
let SectService: typeof import('./sect').SectService;
let auditLedger: typeof import('../idledb/audit').auditLedger;

beforeAll(async () => {
  ({ openDb } = await import('../db'));
  ({ IdleService } = await import('./service'));
  ({ SqliteIdleStore } = await import('./sqliteStore'));
  ({ SectService } = await import('./sect'));
  ({ auditLedger } = await import('../idledb/audit'));
});

// Giờ thật (DB từ chối mốc tương lai); ngày/tuần của quest tính từ PVP_EPOCH và kẹp ≥ 0 nên các test tự nhảy ngày bằng `advance`.
const T0 = Date.now();
void PVP_EPOCH;

function setup() {
  const { sqlite } = openDb(':memory:');
  let t = T0;
  const store = new SqliteIdleStore(sqlite);
  const idle = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'x' });
  const sect = new SectService({ sqlite, data: IDLE_DATA, loadState: (id) => store.load(id), secret: 's', now: () => t, onChanged: (id) => idle.reload(id) });
  let rid = 1;
  const mk = (name: string, level = 20): number => {
    const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?)').run(name).lastInsertRowid);
    idle.join(id);
    sqlite.prepare('UPDATE characters SET level = ? WHERE id = ?').run(level, id);
    idle.reload(id);
    return id;
  };
  const hit = (id: number, pills?: string[]) => sect.handle(id, { t: SECT_C.HIT, reqId: rid++, ...(pills ? { pills } : {}) });
  const day = (id: number) => sect.handle(id, { t: SECT_C.DAY, reqId: rid++ });
  const state = (id: number) => sect.handle(id, { t: SECT_C.STATE, reqId: rid++ }).view!;
  return { sqlite, sect, mk, hit, day, state, advance: (ms: number) => (t += ms), now: () => t, rid: () => rid++ };
}

describe('Tông Môn Ải Chủ', () => {
  it('cổng cấp 16; mỗi ngày 3 lượt, cách nhau ≥ 3 s; máu chung và điểm cộng dồn', () => {
    const h = setup();
    const low = h.mk('thap', 10);
    expect(h.hit(low).res).toMatchObject({ ok: false, err: 'gate' });
    const a = h.mk('a');
    const first = h.hit(a);
    expect(first.res.ok).toBe(true);
    expect(first.battle?.score).toBeGreaterThanOrEqual(0);
    expect(h.hit(a).res).toMatchObject({ ok: false, err: 'busy' });
    for (let i = 1; i < SECT_DAILY_ATTEMPTS; i++) {
      h.advance(SECT_GAP_MS + 1);
      expect(h.hit(a).res.ok).toBe(true);
    }
    h.advance(SECT_GAP_MS + 1);
    expect(h.hit(a).res).toMatchObject({ ok: false, err: 'attempts' });
    const v = h.state(a);
    expect(v.attemptsLeft).toBe(0);
    expect(v.myAttempts).toBe(3);
    const total = (h.sqlite.prepare('SELECT total FROM sect_week').get() as { total: number }).total;
    expect(v.total).toBe(total);
    expect(v.myScore).toBe(total);
    // người thứ hai cộng vào cùng thanh máu
    const b = h.mk('b');
    h.hit(b);
    expect(h.state(b).total).toBeGreaterThanOrEqual(total);
    // sang ngày: có lượt lại
    h.advance(3 * QUEST_DAY_MS);
    expect(h.state(a).attemptsLeft).toBe(3);
    expect(h.hit(a).res.ok).toBe(true);
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('hạ boss: cần đủ mục tiêu + ≥ 3 lượt, nhận một lần; tuần cũ chốt theo hạng, nhận một lần', () => {
    const h = setup();
    const a = h.mk('a');
    const b = h.mk('b');
    for (let i = 0; i < 3; i++) {
      h.hit(a);
      h.advance(SECT_GAP_MS + 1);
    }
    h.hit(b);
    expect(h.sect.handle(a, { t: SECT_C.CLAIM, reqId: h.rid(), what: 'kill' }).res).toMatchObject({ ok: false, err: 'nothing' });
    h.sqlite.prepare('UPDATE sect_week SET target = 1').run();
    expect(h.sect.handle(b, { t: SECT_C.CLAIM, reqId: h.rid(), what: 'kill' }).res).toMatchObject({ ok: false, err: 'nothing' }); // b mới 1 lượt
    const gold0 = (h.sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(a) as { gold: number }).gold;
    expect(h.sect.handle(a, { t: SECT_C.CLAIM, reqId: h.rid(), what: 'kill' }).res.ok).toBe(true);
    expect(h.sect.handle(a, { t: SECT_C.CLAIM, reqId: h.rid(), what: 'kill' }).res).toMatchObject({ ok: false, err: 'nothing' });
    expect((h.sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'tin_vat'").get(a) as { qty: number }).qty).toBe(2);
    expect((h.sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(a) as { gold: number }).gold).toBeGreaterThan(gold0);
    // tuần cũ: dựng dòng tuần trước cho a (≥ 5 lượt)
    const week = sectWeekOf(h.now());
    h.sqlite.prepare('INSERT INTO sect_hit (week, char_id, score, attempts) VALUES (?, ?, 500, 6)').run(week - 1, a);
    expect(h.state(a).weekClaim?.week).toBe(week - 1);
    expect(h.sect.handle(a, { t: SECT_C.CLAIM, reqId: h.rid(), what: 'week' }).res.ok).toBe(true);
    expect(h.sect.handle(a, { t: SECT_C.CLAIM, reqId: h.rid(), what: 'week' }).res).toMatchObject({ ok: false, err: 'nothing' });
    expect((h.sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'dao_bai'").get(a) as { qty: number }).qty).toBe(3);
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('Nhật Ải Chủ: một lượt mỗi ngày; đan phải có trong túi và bị trừ đúng 1 viên', () => {
    const h = setup();
    const a = h.mk('a');
    expect(h.hit(a, ['dan_manh_luc_1']).res).toMatchObject({ ok: false, err: 'no_pill' });
    h.sqlite.prepare("INSERT INTO materials (char_id, mat_id, qty) VALUES (?, 'dan_manh_luc_1', 1)").run(a);
    h.sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'mat', 'dan_manh_luc_1', 1, 'test', 'pill-t', ?)").run(a, h.now());
    expect(h.day(a).res.ok).toBe(true);
    expect(h.day(a).res).toMatchObject({ ok: false });
    h.advance(SECT_GAP_MS + 1);
    expect(h.day(a).res).toMatchObject({ ok: false, err: 'done' });
    h.advance(SECT_GAP_MS + 1);
    expect(h.hit(a, ['dan_manh_luc_1']).res.ok).toBe(true);
    expect((h.sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'dan_manh_luc_1'").get(a) as { qty: number }).qty).toBe(0);
    h.advance(SECT_GAP_MS + 1);
    expect(h.hit(a, ['dan_manh_luc_1']).res).toMatchObject({ ok: false, err: 'no_pill' });
    expect(auditLedger(h.sqlite).problems).toEqual([]);
  });

  it('bảng Công Trạng sắp theo điểm; tuần mới bắt đầu từ 0; hai service cùng DB không vượt 3 lượt/ngày', () => {
    const h = setup();
    const a = h.mk('a');
    const b = h.mk('b');
    h.hit(a);
    h.advance(SECT_GAP_MS + 1);
    h.hit(b);
    const board = h.sect.handle(a, { t: SECT_C.BOARD, reqId: h.rid() }).board!;
    expect(board.length).toBe(2);
    expect(board[0]!.score).toBeGreaterThanOrEqual(board[1]!.score);
    expect(board.filter((r) => r.mine)).toHaveLength(1);
    // service thứ hai trên cùng DB (mô phỏng hai tiến trình): tổng lượt/ngày của a không vượt 3
    const { SectService: S } = { SectService };
    const other = new S({ sqlite: h.sqlite, data: IDLE_DATA, loadState: (id) => new SqliteIdleStore(h.sqlite).load(id), secret: 's', now: () => h.now() });
    let okCount = 1; // đã 1 lượt ở trên
    for (let i = 0; i < 6; i++) {
      h.advance(SECT_GAP_MS + 1);
      const svc = i % 2 ? other : h.sect;
      if (svc.handle(a, { t: SECT_C.HIT, reqId: 900 + i }).res.ok) okCount++;
    }
    expect(okCount).toBe(3);
    h.advance(14 * QUEST_DAY_MS);
    expect(h.state(a).total).toBe(0);
    expect(h.state(a).myScore).toBe(0);
  });
});
