// Migration v14 (08/12): nhân vật `tuyet_thuc` → kiem_tu + model Lâm Thồn; giữ cấp/tiền/đồ/tiến trình, Pháp Lệnh về mẫu, phòng thủ Luận Đạo dựng lại,
// ledger `noop` idempotent, có sao lưu trước. Nạp lại qua SqliteIdleStore ra trạng thái Kiếm tu mang `model: 'lam_thon'` và dựng build được.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseSnapshot } from '@dtl/shared';
import { buildOfState } from '@dtl/content/idle-build';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let DATA_VERSION: number;
let auditLedger: typeof import('./audit').auditLedger;
let mod: typeof import('./lamThonModel');
let Store: typeof import('../idle/sqliteStore').SqliteIdleStore;
let applyIdleDelta: typeof import('./store').applyIdleDelta;

beforeAll(async () => {
  ({ openDb, DATA_VERSION } = await import('../db'));
  ({ auditLedger } = await import('./audit'));
  mod = await import('./lamThonModel');
  ({ SqliteIdleStore: Store } = await import('../idle/sqliteStore'));
  ({ applyIdleDelta } = await import('./store'));
});

const LT_TACTICS = JSON.stringify({ tactics: [{ slot: 0, skill: 'skl_ho_phong_hoan_vu', when: { kind: 'ready' } }], ult: { skill: 'skl_co_chi_tran_the', when: { kind: 'target_elite' } } });
const IDLE_STATE = JSON.stringify({
  seq: 41,
  lastReq: 77,
  items: { weapon: { slot: 'weapon', q: 3, ilvl: 34, bp: 2, plus: 4 }, helm: { slot: 'helm', q: 2, ilvl: 33, bp: 1 } },
  claimed: ['ai_nk_1:t10'],
  auto: { push: false, w: 2, l: 0 },
});

function setup() {
  const { sqlite } = openDb(':memory:');
  let acc = 0;
  const mk = (name: string, p: string, o: { level?: number; gold?: number; idle?: string; method?: string; tactics?: string } = {}) =>
    Number(
      sqlite
        .prepare('INSERT INTO characters (account_id, name, level, gold, path, method, meta, tactics, kinh_mach, idle_state, farm_stage) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(++acc, name, o.level ?? 36, o.gold ?? 0, p, o.method ?? '', JSON.stringify({ method: o.method ?? '', paths: ['tuyet_thuc'] }), o.tactics ?? LT_TACTICS, '{"cong":7,"thu":5,"menh":3}', o.idle ?? IDLE_STATE, 'ai_nk_3:7').lastInsertRowid,
    );
  return { sqlite, mk };
}
const row = (s: Database.Database, id: number) =>
  s.prepare('SELECT level, xp, gold, path, method, tactics, kinh_mach, farm_stage, idle_state FROM characters WHERE id = ?').get(id) as {
    level: number;
    xp: number;
    gold: number;
    path: string;
    method: string;
    tactics: string;
    kinh_mach: string;
    farm_stage: string;
    idle_state: string;
  };

describe('Lâm Thồn thành model (v14, 08/12)', () => {
  it('tuyet_thuc → kiem_tu + model lam_thon; giữ cấp/Kinh Mạch/Ải/trang bị/bộ đếm; Pháp Lệnh về mẫu; Kiếm tu không đổi', () => {
    const { sqlite, mk } = setup();
    const lt = mk('lamthon', 'tuyet_thuc', { method: 'tuyet_thuc_quyet' });
    const kt = mk('kiem', 'kiem_tu', { tactics: '{}', idle: '{"seq":3,"lastReq":1,"items":{}}' });
    const ktBefore = row(sqlite, kt);
    const before = row(sqlite, lt);
    expect(mod.countLamThonChars(sqlite)).toBe(1);
    const sum = mod.migrateLamThonModel(sqlite, 1_800_000_000_000);
    expect(sum).toEqual({ migrated: 1, modeled: 1, defensesDropped: 0 });
    const r = row(sqlite, lt);
    expect(r).toMatchObject({ path: 'kiem_tu', method: 'lac_kiem_quyet', tactics: '{}', level: before.level, gold: before.gold, kinh_mach: before.kinh_mach, farm_stage: before.farm_stage });
    const st = JSON.parse(r.idle_state) as Record<string, unknown>;
    expect(st).toEqual({ ...(JSON.parse(IDLE_STATE) as object), model: 'lam_thon' });
    expect(row(sqlite, kt)).toEqual(ktBefore);
    expect(mod.countLamThonChars(sqlite)).toBe(0);
  });

  it('tiền/Khoáng/mảnh không đổi, ledger noop idempotent, chạy lại không đổi gì, sổ cái khớp', () => {
    const { sqlite, mk } = setup();
    const id = mk('a', 'tuyet_thuc');
    // tiền/Khoáng/mảnh vào qua sổ cái như thật, để đối soát cuối bài khớp
    expect(applyIdleDelta(sqlite, id, { gold: 4321, mats: { kt_huyen_thiet: 12 }, shards: { bp_x: 5 } }, 'test', 'seed:' + id).ok).toBe(true);
    const gold = () => row(sqlite, id).gold;
    const mats = () => sqlite.prepare('SELECT mat_id, qty FROM materials WHERE char_id = ?').all(id);
    const bps = () => sqlite.prepare('SELECT bp_id, shards, level FROM blueprints WHERE char_id = ?').all(id);
    const [g0, m0, b0] = [gold(), mats(), bps()];
    mod.migrateLamThonModel(sqlite, 5);
    expect(gold()).toBe(g0);
    expect(mats()).toEqual(m0);
    expect(bps()).toEqual(b0);
    const rows = sqlite.prepare("SELECT kind, ref, delta, reason, idem FROM ledger WHERE char_id = ? AND reason = 'idle:lamthon'").all(id);
    expect(rows).toEqual([{ kind: 'noop', ref: 'tuyet_thuc', delta: 0, reason: 'idle:lamthon', idem: mod.lamThonModelKey(id) }]);
    expect(mod.migrateLamThonModel(sqlite, 9).migrated).toBe(0);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM ledger WHERE idem = ?').get(mod.lamThonModelKey(id))).toEqual({ n: 1 });
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
  });

  it('xóa phòng thủ Luận Đạo của Lâm Thồn (dựng lại ở lần vào sau), giữ của người khác và Đạo Vị; snapshot tuyet_thuc cũ không còn đọc được', () => {
    const { sqlite, mk } = setup();
    const a = mk('a', 'tuyet_thuc');
    const b = mk('b', 'kiem_tu', { tactics: '{}' });
    const old = JSON.stringify({ v: 1, charId: a, name: 'a', path: 'tuyet_thuc', level: 36, lc: 1, ts: 1, build: { id: 'x', stats: { hp: 1, atk: 1 }, basic: [], skills: [], tactics: [] } });
    expect(parseSnapshot(old)).toBeNull();
    const ins = sqlite.prepare('INSERT INTO pvp_defense (char_id, snap, locked_until, updated_at) VALUES (?, ?, 0, 0)');
    ins.run(a, old);
    ins.run(b, '{}');
    sqlite.prepare('INSERT INTO pvp_rating (season, char_id, rating) VALUES (1, ?, 1337)').run(a);
    expect(mod.migrateLamThonModel(sqlite).defensesDropped).toBe(1);
    expect(sqlite.prepare('SELECT char_id FROM pvp_defense').all()).toEqual([{ char_id: b }]);
    expect(sqlite.prepare('SELECT rating FROM pvp_rating WHERE char_id = ?').get(a)).toEqual({ rating: 1337 });
  });

  it('nhân vật chưa có trạng thái idle: chỉ đổi hướng (không gắn model)', () => {
    const { sqlite, mk } = setup();
    const id = mk('moi', 'tuyet_thuc', { idle: '' });
    expect(mod.migrateLamThonModel(sqlite)).toMatchObject({ migrated: 1, modeled: 0 });
    expect(row(sqlite, id)).toMatchObject({ path: 'kiem_tu', idle_state: '' });
  });

  it('nạp lại qua SqliteIdleStore: Kiếm tu mang model Lâm Thồn, Pháp Lệnh mẫu, build Kiếm tu (không chiêu Tuyệt Thức) mang model', () => {
    const { sqlite, mk } = setup();
    const id = mk('lt', 'tuyet_thuc', { level: 36, gold: 0 });
    mod.migrateLamThonModel(sqlite);
    const st = new Store(sqlite).load(id)!;
    expect(st).toMatchObject({ path: 'kiem_tu', model: 'lam_thon', level: 36, seq: 41, lastReq: 77, tactics: [], km: { cong: 7, thu: 5, menh: 3 }, farm: { stage: 'ai_nk_3', tier: 7 } });
    expect(st.ult).toBeUndefined();
    expect(st.items.weapon).toMatchObject({ q: 3, ilvl: 34, plus: 4 });
    const b = buildOfState(st);
    expect(b).toMatchObject({ path: 'kiem_tu', model: 'lam_thon', ult: { skill: 'skl_van_kiem_quy_tong' } });
    expect('passive' in b).toBe(false);
    for (const s of b.skills) expect(s.id).not.toMatch(/mai_hoa|ngung_than|ho_phong|co_chi|phong_anh/);
  });

  it('mở DB cũ (user_version 13): sao lưu trước, rồi migrate trong openDb', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-lt-'));
    const file = path.join(dir, 'game.db');
    {
      const { sqlite } = openDb(file);
      sqlite
        .prepare("INSERT INTO characters (account_id, name, level, gold, path, method, idle_state, tactics) VALUES (1, 'cu', 40, 0, 'tuyet_thuc', 'tuyet_thuc_quyet', ?, ?)")
        .run(IDLE_STATE, LT_TACTICS);
      sqlite.pragma('user_version = 13'); // giả lập DB trước đợt này
      sqlite.close();
    }
    const { sqlite } = openDb(file);
    expect(row(sqlite, 1)).toMatchObject({ path: 'kiem_tu', method: 'lac_kiem_quyet', level: 40, tactics: '{}' });
    expect((JSON.parse(row(sqlite, 1).idle_state) as { model?: string }).model).toBe('lam_thon');
    expect(sqlite.pragma('user_version', { simple: true })).toBe(DATA_VERSION);
    const baks = fs.readdirSync(path.join(dir, 'backup')).filter((f) => f.includes('pre-lamthon'));
    expect(baks).toHaveLength(1);
    const bak = new Database(path.join(dir, 'backup', baks[0]!), { readonly: true });
    expect((bak.prepare('SELECT path FROM characters WHERE id = 1').get() as { path: string }).path).toBe('tuyet_thuc');
    bak.close();
    sqlite.close();
  });
});
