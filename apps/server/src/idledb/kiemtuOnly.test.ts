// Migration 01/12: nhân vật ở 8 hướng đã gỡ → kiem_tu (giữ cấp/tiền/đồ), Lâm Thồn giữ nguyên, ledger idempotent, có sao lưu.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let DATA_VERSION: number;
let auditLedger: typeof import('./audit').auditLedger;
let mod: typeof import('./kiemtuOnly');

beforeAll(async () => {
  ({ openDb, DATA_VERSION } = await import('../db'));
  ({ auditLedger } = await import('./audit'));
  mod = await import('./kiemtuOnly');
});

function setup() {
  const { sqlite } = openDb(':memory:');
  let acc = 0;
  const mk = (name: string, p: string, method: string, level = 12, gold = 345) => {
    const meta = JSON.stringify({ method, paths: ['loi_tu', 'tuyet_thuc'], stars: 4, skillLv: { skl_phi_kiem: 2 } });
    const id = Number(
      sqlite.prepare('INSERT INTO characters (account_id, name, level, gold, path, method, meta, tactics) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(++acc, name, level, gold, p, method, meta, '{"tactics":[{"slot":0,"skill":"skl_x","when":{"kind":"ready"}}]}').lastInsertRowid,
    );
    return id;
  };
  return { sqlite, mk };
}
const row = (s: Database.Database, id: number) => s.prepare('SELECT level, gold, path, method, meta, tactics FROM characters WHERE id = ?').get(id) as { level: number; gold: number; path: string; method: string; meta: string; tactics: string };

describe('ép hướng tu về Kiếm tu (01/12)', () => {
  it('8 hướng đã gỡ → kiem_tu, giữ cấp/tiền; Pháp Lệnh về mẫu; công pháp Sandbox về Lạc Kiếm Quyết; Kiếm tu và Lâm Thồn không đổi', () => {
    const { sqlite, mk } = setup();
    const removed = ['the_tu', 'dan_su', 'hon_tu', 'dao_tu', 'co_than', 'co_tu', 'loi_tu', 'cam_che_su'];
    const ids = removed.map((p, i) => mk('c' + i, p, mod.REMOVED_METHODS[i]!));
    const kt = mk('kiem', 'kiem_tu', 'lac_kiem_quyet');
    const lt = mk('lamthon', 'tuyet_thuc', 'tuyet_thuc_quyet');
    const none = mk('moi', '', 'bat_dong_kim_than'); // chưa chọn hướng nhưng Sandbox đã tu công pháp đã gỡ
    const before = row(sqlite, lt);
    expect(mod.countRemovedPathChars(sqlite)).toBe(8);
    const sum = mod.migrateKiemTuOnly(sqlite, 1_800_000_000_000);
    expect(sum.migrated).toBe(8);
    for (const id of ids) {
      const r = row(sqlite, id);
      expect(r).toMatchObject({ path: 'kiem_tu', method: 'lac_kiem_quyet', level: 12, gold: 345, tactics: '{}' });
      const meta = JSON.parse(r.meta) as Record<string, unknown>;
      expect(meta.method).toBe('lac_kiem_quyet');
      expect(meta.paths).toEqual(['tuyet_thuc']);
      expect(meta.stars).toBeUndefined();
      expect(meta.skillLv).toEqual({ skl_phi_kiem: 2 });
    }
    expect(row(sqlite, lt)).toEqual(before);
    expect(row(sqlite, kt).path).toBe('kiem_tu');
    expect(row(sqlite, none)).toMatchObject({ path: '', method: 'lac_kiem_quyet' });
    expect(mod.countRemovedPathChars(sqlite)).toBe(0);
  });

  it('ghi dòng ledger noop idempotent, chạy lại không đổi gì, sổ cái vẫn khớp', () => {
    const { sqlite, mk } = setup();
    const id = mk('a', 'the_tu', 'bat_dong_kim_than', 12, 0); // gold 0: nhân vật thử không có dòng ledger cấp tiền
    mod.migrateKiemTuOnly(sqlite, 5);
    const rows = sqlite.prepare("SELECT kind, ref, delta, reason, idem FROM ledger WHERE char_id = ? AND reason = 'idle:kiemtu'").all(id);
    expect(rows).toEqual([{ kind: 'noop', ref: 'the_tu', delta: 0, reason: 'idle:kiemtu', idem: mod.kiemTuOnlyKey(id) }]);
    const again = mod.migrateKiemTuOnly(sqlite, 9);
    expect(again.migrated).toBe(0);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM ledger WHERE idem = ?").get(mod.kiemTuOnlyKey(id))).toEqual({ n: 1 });
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
  });

  it('xóa phòng thủ Luận Đạo đã lưu của người bị ép (dựng lại ở lần vào Luận Đạo sau), giữ của người khác và điểm Đạo Vị', () => {
    const { sqlite, mk } = setup();
    const a = mk('a', 'dan_su', 'thanh_moc_dan_kinh');
    const b = mk('b', 'kiem_tu', 'lac_kiem_quyet');
    const ins = sqlite.prepare('INSERT INTO pvp_defense (char_id, snap, locked_until, updated_at) VALUES (?, ?, 0, 0)');
    ins.run(a, '{}');
    ins.run(b, '{}');
    sqlite.prepare('INSERT INTO pvp_rating (season, char_id, rating) VALUES (1, ?, 1337)').run(a);
    const sum = mod.migrateKiemTuOnly(sqlite);
    expect(sum.defensesDropped).toBe(1);
    expect(sqlite.prepare('SELECT char_id FROM pvp_defense').all()).toEqual([{ char_id: b }]);
    expect(sqlite.prepare('SELECT rating FROM pvp_rating WHERE char_id = ?').get(a)).toEqual({ rating: 1337 });
  });

  it('dọn nhánh công pháp đã gỡ nhưng giữ nhánh Lạc Kiếm Quyết', () => {
    const { sqlite, mk } = setup();
    const a = mk('a', 'the_tu', 'bat_dong_kim_than');
    // bảng `branches` đã bỏ ở v12 (dropMmorpg): dựng lại như DB cũ để thử bước dọn nhánh của migration v10
    sqlite.exec('CREATE TABLE IF NOT EXISTS branches (char_id INTEGER NOT NULL, method TEXT NOT NULL, tier INTEGER NOT NULL, branch TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (char_id, method, tier))');
    const ins = sqlite.prepare('INSERT INTO branches (char_id, method, tier, branch, at) VALUES (?, ?, ?, ?, 0)');
    ins.run(a, 'bat_dong_kim_than', 16, 'chan_dia');
    ins.run(a, 'lac_kiem_quyet', 16, 'pha_mach');
    mod.migrateKiemTuOnly(sqlite);
    expect(sqlite.prepare('SELECT method FROM branches WHERE char_id = ?').all(a)).toEqual([{ method: 'lac_kiem_quyet' }]);
  });

  it('mở DB cũ (user_version < 10): sao lưu trước, rồi migrate trong openDb', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-kt-'));
    const file = path.join(dir, 'game.db');
    {
      const { sqlite } = openDb(file);
      sqlite.prepare("INSERT INTO characters (account_id, name, level, gold, path, method) VALUES (1, 'cu', 20, 99, 'loi_tu', 'cuu_tieu_loi_kinh')").run();
      sqlite.pragma('user_version = 9'); // giả lập DB trước đợt này
      sqlite.close();
    }
    const { sqlite } = openDb(file);
    expect(row(sqlite, 1)).toMatchObject({ path: 'kiem_tu', method: 'lac_kiem_quyet', level: 20, gold: 99 });
    expect(sqlite.pragma('user_version', { simple: true })).toBe(DATA_VERSION);
    const baks = fs.readdirSync(path.join(dir, 'backup')).filter((f) => f.includes('pre-kiemtu'));
    expect(baks).toHaveLength(1);
    const bak = new Database(path.join(dir, 'backup', baks[0]!), { readonly: true });
    expect((bak.prepare('SELECT path FROM characters WHERE id = 1').get() as { path: string }).path).toBe('loi_tu');
    bak.close();
    sqlite.close();
  });
});
