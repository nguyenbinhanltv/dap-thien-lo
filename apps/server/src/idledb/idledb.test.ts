// P4-DB: lược đồ idle, giao dịch có ledger/idem, thu hoạch offline (chống tua đồng hồ), reset Q1 có sao lưu.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import type { IdleStageDef } from '@dtl/shared';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let DATA_VERSION: number;
let applyIdleDelta: typeof import('./store').applyIdleDelta;
let idleKey: typeof import('./store').idleKey;
let auditLedger: typeof import('./audit').auditLedger;
let settleOffline: typeof import('./offline').settleOffline;
let sampleFarm: typeof import('./offline').sampleFarm;
let addTuVi: typeof import('./offline').addTuVi;
let levelGate: typeof import('./offline').levelGate;
let resetIdleProgress: typeof import('./reset').resetIdleProgress;
let backupDb: typeof import('./reset').backupDb;
let oldFriendPack: typeof import('./reset').oldFriendPack;
let xpNeed: typeof import('@dtl/shared').xpNeed;

beforeAll(async () => {
  ({ openDb, DATA_VERSION } = await import('../db'));
  ({ applyIdleDelta, idleKey } = await import('./store'));
  ({ auditLedger } = await import('./audit'));
  ({ settleOffline, sampleFarm, addTuVi, levelGate } = await import('./offline'));
  ({ resetIdleProgress, backupDb, oldFriendPack } = await import('./reset'));
  ({ xpNeed } = await import('@dtl/shared'));
});

const T0 = 1_800_000_000_000;
const H = 3600_000;

const STAGE: IdleStageDef = {
  id: 'ai_test',
  realm: 0,
  order: 1,
  tiers: 10,
  enemyLevel: 1,
  levelPerTier: 1,
  growth: 1.07,
  waves: [],
  reward: { tuVi: 10, linhThach: 5, linhTran: 1, ores: { kt_thanh_mach: [1, 3] }, shards: { dp_weapon_r0: 0.5 } },
  rewardGrowth: 1.1,
  bosses: [],
};
const profile = { stageId: 'ai_test', tier: 1, cycleSec: 30, winProb: 1 };
const deps = { profile: () => profile, stageById: (id: string) => (id === 'ai_test' ? STAGE : undefined) };

function fresh() {
  const { sqlite } = openDb(':memory:');
  const mk = (name: string, level = 1) => Number(sqlite.prepare('INSERT INTO characters (account_id, name, level) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?, ?)').run(name, level).lastInsertRowid);
  return { sqlite, mk };
}
const gold = (s: Database.Database, id: number) => (s.prepare('SELECT gold FROM characters WHERE id = ?').get(id) as { gold: number }).gold;
const mat = (s: Database.Database, id: number, m: string) => (s.prepare('SELECT qty FROM materials WHERE char_id = ? AND mat_id = ?').get(id, m) as { qty: number } | undefined)?.qty ?? 0;

describe('lược đồ', () => {
  it('DB mới có bảng và cột idle, user_version = DATA_VERSION', () => {
    const { sqlite } = fresh();
    expect(sqlite.pragma('user_version', { simple: true })).toBe(DATA_VERSION);
    const tables = (sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name);
    for (const t of ['materials', 'blueprints', 'stage_progress', 'boss_clears', 'idle_tower', 'forge_jobs', 'idle_report', 'pvp_defense', 'pvp_rating', 'pvp_match', 'idle_meta']) expect(tables).toContain(t);
    const cols = (sqlite.prepare('PRAGMA table_info(characters)').all() as { name: string }[]).map((c) => c.name);
    for (const c of ['path', 'method', 'kinh_mach', 'tactics', 'farm_stage', 'last_settle_ts', 'offline_cap_h', 'forge_slots', 'enhance_pity']) expect(cols).toContain(c);
  });
  it('DB cũ (v7, chưa có cột idle) được ALTER và giữ dữ liệu', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-idle-')), 'v7.db');
    const a = openDb(file);
    a.sqlite.prepare("INSERT INTO characters (account_id, name, level, gold) VALUES (1, 'cu', 9, 77)").run();
    a.sqlite.exec('ALTER TABLE characters DROP COLUMN path; ALTER TABLE characters DROP COLUMN last_settle_ts; DROP TABLE materials; DROP TABLE idle_meta;');
    a.sqlite.pragma('user_version = 7');
    a.sqlite.close();
    const b = openDb(file);
    const row = b.sqlite.prepare("SELECT level, gold, path, last_settle_ts, offline_cap_h FROM characters WHERE name = 'cu'").get() as Record<string, unknown>;
    expect(row).toEqual({ level: 9, gold: 77, path: '', last_settle_ts: 0, offline_cap_h: 8 });
    expect(b.sqlite.prepare('SELECT COUNT(*) n FROM materials').get()).toEqual({ n: 0 });
  });
  it('materials/blueprints chặn số âm ở tầng DB', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    expect(() => sqlite.prepare("INSERT INTO materials (char_id, mat_id, qty) VALUES (?, 'x', -1)").run(id)).toThrow();
  });
});

describe('applyIdleDelta (transaction + idem + ledger)', () => {
  it('ghi tiền, nguyên liệu, mảnh, vật phẩm và ledger khớp', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    const r = applyIdleDelta(sqlite, id, { gold: 100, mats: { kt_thanh_mach: 5 }, shards: { dp_weapon_r0: 3 }, addItems: [{ id: 'itm_x', qty: 2 }, { id: 'itm_y', qty: 1, inst: { q: 2 } }] }, 't', 'k1', { now: T0 });
    expect(r).toEqual({ ok: true });
    expect(gold(sqlite, id)).toBe(100);
    expect(mat(sqlite, id, 'kt_thanh_mach')).toBe(5);
    expect(auditLedger(sqlite).problems).toEqual([]);
    expect((sqlite.prepare('SELECT COUNT(*) n FROM items WHERE char_id = ?').get(id) as { n: number }).n).toBe(2);
  });
  it('cùng khóa idem lần hai bị từ chối, không đổi gì', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    expect(applyIdleDelta(sqlite, id, { gold: 10 }, 't', 'dupkey', { now: T0 })).toEqual({ ok: true });
    expect(applyIdleDelta(sqlite, id, { gold: 10 }, 't', 'dupkey', { now: T0 })).toEqual({ ok: false, reason: 'dup' });
    expect(gold(sqlite, id)).toBe(10);
  });
  it('không cho âm; thất bại giữa chừng hoàn tác toàn bộ', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    applyIdleDelta(sqlite, id, { gold: 50 }, 't', null, { now: T0 });
    const r = applyIdleDelta(sqlite, id, { gold: 10, mats: { kt_thanh_mach: -1 } }, 't', 'k2', { now: T0 });
    expect(r).toMatchObject({ ok: false, reason: 'neg_mat' });
    expect(gold(sqlite, id)).toBe(50);
    expect(sqlite.prepare("SELECT 1 FROM ledger WHERE idem = 'k2'").get()).toBeUndefined();
    expect(applyIdleDelta(sqlite, id, { gold: -51 }, 't', null)).toMatchObject({ reason: 'neg_gold' });
    expect(applyIdleDelta(sqlite, id, { shards: { a: -1 } }, 't', null)).toMatchObject({ reason: 'neg_shard' });
  });
  it('lấy vật phẩm: ô khóa/thiếu số lượng bị từ chối; lấy đủ thì ledger âm', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    applyIdleDelta(sqlite, id, { addItems: [{ id: 'itm_x', qty: 3 }] }, 't', null, { now: T0 });
    expect(applyIdleDelta(sqlite, id, { takeItems: [{ slot: 0, qty: 4 }] }, 't', null)).toMatchObject({ reason: 'no_item' });
    sqlite.prepare('UPDATE items SET locked = 1 WHERE char_id = ?').run(id);
    expect(applyIdleDelta(sqlite, id, { takeItems: [{ slot: 0, qty: 1 }] }, 't', null)).toMatchObject({ reason: 'no_item' });
    sqlite.prepare('UPDATE items SET locked = 0 WHERE char_id = ?').run(id);
    expect(applyIdleDelta(sqlite, id, { takeItems: [{ slot: 0, qty: 3 }] }, 't', null, { now: T0 })).toEqual({ ok: true });
    expect(auditLedger(sqlite).problems).toEqual([]);
  });
  it('chỉ nhận cột trong danh sách trắng', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    expect(applyIdleDelta(sqlite, id, { set: { gold: 999 } as never }, 't', null)).toMatchObject({ reason: 'bad_set' });
    expect(gold(sqlite, id)).toBe(0);
  });
  it('expectSettleTs sai → stale (chống đua)', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    expect(applyIdleDelta(sqlite, id, { gold: 1 }, 't', null, { expectSettleTs: 5 })).toMatchObject({ reason: 'stale' });
  });
  it('kỷ lục Ải chỉ tăng; Tháp reset theo mùa nhưng giữ kỷ lục toàn thời', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    applyIdleDelta(sqlite, id, { stageBest: { s1: 5 }, tower: { season: 1, floor: 30 } }, 't', null, { now: T0 });
    applyIdleDelta(sqlite, id, { stageBest: { s1: 3 }, tower: { season: 2, floor: 10 } }, 't', null, { now: T0 });
    expect(sqlite.prepare('SELECT best FROM stage_progress WHERE char_id = ?').get(id)).toEqual({ best: 5 });
    expect(sqlite.prepare('SELECT best, season, season_best FROM idle_tower WHERE char_id = ?').get(id)).toEqual({ best: 30, season: 2, season_best: 10 });
  });
});

describe('Tu Vi và cổng cảnh giới', () => {
  it('cổng ở cuối đại cảnh giới, lên cấp tự động tới cổng', () => {
    expect(levelGate(1)).toBe(15);
    expect(levelGate(15)).toBe(15);
    expect(levelGate(16)).toBe(19);
    expect(levelGate(44)).toBe(47);
    const r = addTuVi(14, 0, xpNeed(14) * 3);
    expect(r.level).toBe(15);
    expect(r.xp).toBe(xpNeed(15));
  });
});

describe('sampleFarm', () => {
  it('xác định theo hạt; thắng 100% → số trận = ⌊giây/chu kỳ⌋', () => {
    const a = sampleFarm(STAGE, profile, 3600, 42);
    const b = sampleFarm(STAGE, profile, 3600, 42);
    expect(a).toEqual(b);
    expect(a.runs).toBe(120);
    expect(a.wins).toBe(120);
    expect(a.linhThach).toBe(600);
    expect(a.ores['kt_thanh_mach']).toBeGreaterThanOrEqual(120);
    expect(sampleFarm(STAGE, profile, 3600, 43)).not.toEqual(a);
  });
  it('xác suất thắng 0 → không thưởng; dữ liệu hỏng không nổ', () => {
    expect(sampleFarm(STAGE, { ...profile, winProb: 0 }, 3600, 1).wins).toBe(0);
    expect(sampleFarm(STAGE, { ...profile, cycleSec: 0 }, 3600, 1).runs).toBe(3600); // sàn 1 s
    expect(sampleFarm(STAGE, { ...profile, cycleSec: NaN }, 3600, 1).runs).toBe(0);
  });
});

describe('settleOffline', () => {
  it('lần đầu chỉ neo mốc, không thưởng', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    expect(settleOffline(sqlite, id, T0, deps).kind).toBe('init');
    expect(sqlite.prepare('SELECT last_settle_ts t FROM characters WHERE id = ?').get(id)).toEqual({ t: T0 });
    expect(gold(sqlite, id)).toBe(0);
  });
  it('thưởng theo thời gian vắng, dời mốc, ghi báo cáo, ledger khớp', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    settleOffline(sqlite, id, T0, deps);
    const r = settleOffline(sqlite, id, T0 + 1 * H, deps);
    expect(r.kind).toBe('settled');
    if (r.kind !== 'settled') return;
    expect(r.secs).toBe(3600);
    expect(r.gain.runs).toBe(120);
    expect(gold(sqlite, id)).toBe(r.gain.linhThach);
    expect(mat(sqlite, id, 'linh_tran')).toBe(r.gain.linhTran);
    expect(sqlite.prepare('SELECT last_settle_ts t FROM characters WHERE id = ?').get(id)).toEqual({ t: T0 + H });
    expect(JSON.parse((sqlite.prepare('SELECT data FROM idle_report WHERE char_id = ?').get(id) as { data: string }).data)).toMatchObject({ secs: 3600, wins: 120 });
    expect(auditLedger(sqlite).problems).toEqual([]);
  });
  it('trần 8 giờ, nâng 12 giờ bằng offline_cap_h', () => {
    const { sqlite, mk } = fresh();
    const a = mk('a');
    const b = mk('b');
    sqlite.prepare('UPDATE characters SET offline_cap_h = 12 WHERE id = ?').run(b);
    for (const id of [a, b]) settleOffline(sqlite, id, T0, deps);
    const ra = settleOffline(sqlite, a, T0 + 48 * H, deps);
    const rb = settleOffline(sqlite, b, T0 + 48 * H, deps);
    if (ra.kind !== 'settled' || rb.kind !== 'settled') throw new Error('phải thu hoạch');
    expect(ra.secs).toBe(8 * 3600);
    expect(ra.capped).toBe(true);
    expect(rb.secs).toBe(12 * 3600);
    // offline_cap_h bất thường (ví dụ 999) vẫn bị kẹp về 12.
    sqlite.prepare('UPDATE characters SET offline_cap_h = 999 WHERE id = ?').run(a);
    const rc = settleOffline(sqlite, a, T0 + 48 * H + 100 * H, deps);
    if (rc.kind !== 'settled') throw new Error('phải thu hoạch');
    expect(rc.secs).toBe(12 * 3600);
  });
  it('gọi lặp cùng lúc không cộng hai lần', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    settleOffline(sqlite, id, T0, deps);
    expect(settleOffline(sqlite, id, T0 + H, deps).kind).toBe('settled');
    const g = gold(sqlite, id);
    expect(settleOffline(sqlite, id, T0 + H, deps).kind).toBe('none'); // mốc đã dời tới T0+H
    expect(settleOffline(sqlite, id, T0 + H + 30_000, deps)).toMatchObject({ kind: 'none', why: 'short' });
    expect(gold(sqlite, id)).toBe(g);
    // Mô phỏng hai tiến trình cùng đọc mốc cũ: chỉ một lần thắng nhờ khóa idem/so sánh mốc.
    const stale = applyIdleDelta(sqlite, id, { gold: 1 }, 'x', idleKey.offline(id, T0), { expectSettleTs: T0 });
    expect(stale.ok).toBe(false);
  });
  it('đồng hồ server lùi: không thưởng và không kéo mốc lùi', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    settleOffline(sqlite, id, T0, deps);
    settleOffline(sqlite, id, T0 + 2 * H, deps);
    const g = gold(sqlite, id);
    expect(settleOffline(sqlite, id, T0 + 1 * H, deps)).toMatchObject({ kind: 'none', why: 'clock_back' });
    expect(gold(sqlite, id)).toBe(g);
    expect(sqlite.prepare('SELECT last_settle_ts t FROM characters WHERE id = ?').get(id)).toEqual({ t: T0 + 2 * H });
    // đồng hồ trở lại bình thường: tính tiếp từ mốc cũ, không bị thưởng đoạn đã lùi.
    const r = settleOffline(sqlite, id, T0 + 3 * H, deps);
    expect(r.kind === 'settled' && r.secs).toBe(3600);
  });
  it('mốc xa trong tương lai (hỏng) được neo lại, không thưởng', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    sqlite.prepare('UPDATE characters SET last_settle_ts = ? WHERE id = ?').run(T0 + 1000 * H, id);
    expect(settleOffline(sqlite, id, T0, deps).kind).toBe('reanchor');
    expect(sqlite.prepare('SELECT last_settle_ts t FROM characters WHERE id = ?').get(id)).toEqual({ t: T0 });
    expect(gold(sqlite, id)).toBe(0);
  });
  it('chưa có hồ sơ cày: dời mốc, không thưởng', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    settleOffline(sqlite, id, T0, deps);
    const r = settleOffline(sqlite, id, T0 + H, { profile: () => null });
    expect(r).toMatchObject({ kind: 'none', why: 'no_profile' });
    expect(sqlite.prepare('SELECT last_settle_ts t FROM characters WHERE id = ?').get(id)).toEqual({ t: T0 + H });
  });
  it('Tu Vi đủ thì lên cấp và dừng ở cổng Đột Phá', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a', 15);
    sqlite.prepare('UPDATE characters SET xp = ? WHERE id = ?').run(xpNeed(15) - 5, id);
    settleOffline(sqlite, id, T0, deps);
    const r = settleOffline(sqlite, id, T0 + 8 * H, deps);
    if (r.kind !== 'settled') throw new Error('phải thu hoạch');
    expect(r.level).toBe(15);
    expect((sqlite.prepare('SELECT xp FROM characters WHERE id = ?').get(id) as { xp: number }).xp).toBe(xpNeed(15));
  });
});

describe('reset Q1', () => {
  function seed() {
    const { sqlite, mk } = fresh();
    const id = mk('Lão Hữu', 20);
    sqlite.prepare("UPDATE characters SET appearance = '{\"g\":\"m\"}', look = 'L', root = 'kim', equip = ?, meta = '{\"x\":1}', room = 'test_arena', x = 5 WHERE id = ?").run(JSON.stringify({ weapon: { id: 'itm_kiem', n: 1 } }), id);
    // Dữ liệu "cũ" có ledger khớp: tiền, túi, trang bị.
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, ts) VALUES (?, 'gold', '', 500, 'old', 1), (?, 'item', 'itm_a', 4, 'old', 1), (?, 'item', 'itm_kiem', 1, 'old', 1)").run(id, id, id);
    sqlite.prepare('UPDATE characters SET gold = 500 WHERE id = ?').run(id);
    sqlite.prepare("INSERT INTO items (char_id, slot, item_id, qty) VALUES (?, 3, 'itm_a', 4)").run(id);
    sqlite.prepare("INSERT INTO wardrobe (char_id, item_id, at) VALUES (?, 'outfit_x', 1)").run(id);
    sqlite.prepare("INSERT INTO branches (char_id, method, tier, branch) VALUES (?, 'm', 1, 'b')").run(id);
    applyIdleDelta(sqlite, id, { mats: { kt_thanh_mach: 9 } }, 'pre', null, { now: 1 });
    return { sqlite, id };
  }
  it('sao lưu bằng VACUUM INTO, từ chối ghi đè', () => {
    const { sqlite } = seed();
    const dest = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-bak-')), 'b.db');
    backupDb(sqlite, dest);
    const copy = new Database(dest, { readonly: true });
    expect((copy.prepare('SELECT COUNT(*) n FROM characters').get() as { n: number }).n).toBe(1);
    copy.close();
    expect(() => backupDb(sqlite, dest)).toThrow(/đã tồn tại/);
  });
  it('chạy thử hoàn tác hoàn toàn', () => {
    const { sqlite, id } = seed();
    const sum = resetIdleProgress(sqlite, { dryRun: true, now: T0 });
    expect(sum).toMatchObject({ dryRun: true, characters: 1, goldRemoved: 500, itemsRemoved: 5 });
    expect(gold(sqlite, id)).toBe(500);
    expect((sqlite.prepare('SELECT level FROM characters WHERE id = ?').get(id) as { level: number }).level).toBe(20);
    expect(sqlite.prepare('SELECT 1 FROM idle_meta').get()).toBeUndefined();
  });
  it('giữ danh tính + tủ ngoại trang, xóa tiến trình, cấp gói, ledger vẫn khớp, không reset hai lần', () => {
    const { sqlite, id } = seed();
    const sum = resetIdleProgress(sqlite, { now: T0 });
    const pack = oldFriendPack(20);
    expect(sum.goldGranted).toBe(pack.gold);
    expect(sum).toMatchObject({ outfitGranted: true, outfitMissing: false });
    expect(sqlite.prepare("SELECT 1 FROM wardrobe WHERE char_id = ? AND item_id = 'itm_dao_huu_cu'").get(id)).toBeDefined();
    const c = sqlite.prepare('SELECT name, level, xp, gold, appearance, look, root, equip, meta, room, x, last_settle_ts FROM characters WHERE id = ?').get(id) as Record<string, unknown>;
    expect(c).toMatchObject({ name: 'Lão Hữu', level: 1, xp: 0, gold: pack.gold, appearance: '{"g":"m"}', look: 'L', root: 'kim', equip: '{}', meta: '{}', room: '', x: 0, last_settle_ts: T0 });
    expect((sqlite.prepare('SELECT COUNT(*) n FROM items WHERE char_id = ?').get(id) as { n: number }).n).toBe(0);
    expect((sqlite.prepare('SELECT COUNT(*) n FROM branches').get() as { n: number }).n).toBe(0);
    expect(sqlite.prepare("SELECT item_id FROM wardrobe WHERE char_id = ? AND item_id = 'outfit_x'").get(id)).toBeDefined();
    const oreId = Object.keys(pack.mats)[0] as string;
    expect(mat(sqlite, id, oreId)).toBe(pack.mats[oreId]);
    expect(mat(sqlite, id, 'kt_thanh_mach')).toBe(oreId === 'kt_thanh_mach' ? pack.mats[oreId] : 0);
    expect(auditLedger(sqlite).problems).toEqual([]);
    expect(() => resetIdleProgress(sqlite, { now: T0 + 1 })).toThrow(/đã reset/);
  });
  it('gói Đạo Hữu Cũ có trần thấp', () => {
    expect(oldFriendPack(47).gold).toBe(1880);
    expect(oldFriendPack(1000).gold).toBe(2000);
    expect(Object.values(oldFriendPack(1000).mats)[0]).toBe(60);
  });
});

describe('cứng hóa sau soát', () => {
  it('winProb NaN không thành thắng 100%; chu kỳ nhỏ và tầng quá lớn bị kẹp', () => {
    expect(sampleFarm(STAGE, { ...profile, winProb: NaN }, 3600, 1).runs).toBe(0);
    expect(sampleFarm(STAGE, { ...profile, cycleSec: 0.001 }, 3600, 1).runs).toBe(3600);
    const big = sampleFarm(STAGE, { ...profile, tier: 999 }, 30, 1);
    const top = sampleFarm(STAGE, { ...profile, tier: STAGE.tiers }, 30, 1);
    expect(big.linhThach).toBe(top.linhThach);
  });
  it('set kiểm kiểu và phạm vi', () => {
    const { sqlite, mk } = fresh();
    const id = mk('a');
    for (const bad of [{ level: 999 }, { xp: -1 }, { xp: Infinity }, { offline_cap_h: 99 }, { path: 5 }, { last_settle_ts: T0 * 10 }])
      expect(applyIdleDelta(sqlite, id, { set: bad as never }, 't', null, { now: T0 })).toMatchObject({ reason: 'bad_set' });
    expect(applyIdleDelta(sqlite, id, { set: { offline_cap_h: 12, path: 'kiem_tu' } }, 't', null, { now: T0 })).toEqual({ ok: true });
  });
});

describe('Q5: migration v8 → hiện tại và diễn tập sao lưu/khôi phục', () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dtl-q5-'));
  it('DB v8 (chưa có bảng Tông Môn/Nhật Ải Chủ) mở bằng mã hiện tại: lên DATA_VERSION, giữ dữ liệu + sổ cái khớp', () => {
    const file = path.join(tmp(), 'v8.db');
    const a = openDb(file);
    const id = Number(a.sqlite.prepare("INSERT INTO characters (account_id, name, level) VALUES (1, 'v8', 5)").run().lastInsertRowid);
    expect(applyIdleDelta(a.sqlite, id, { gold: 500, mats: { kt_thanh_mach: 3 } }, 't', 'v8k1', { now: T0 })).toEqual({ ok: true });
    a.sqlite.exec('DROP TABLE sect_week; DROP TABLE sect_hit; DROP TABLE sect_try; DROP TABLE day_boss;');
    a.sqlite.pragma('user_version = 8');
    a.sqlite.close();
    const b = openDb(file);
    expect(b.sqlite.pragma('user_version', { simple: true })).toBe(DATA_VERSION);
    const tables = (b.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((x) => x.name);
    for (const n of ['sect_week', 'sect_hit', 'sect_try', 'day_boss']) expect(tables).toContain(n);
    expect(gold(b.sqlite, id)).toBe(500);
    expect(auditLedger(b.sqlite).problems).toEqual([]);
    b.sqlite.close();
  });
  it('sao lưu (VACUUM INTO) rồi khôi phục sang file khác: dữ liệu và sổ cái y nguyên', () => {
    const dir = tmp();
    const live = openDb(path.join(dir, 'live.db'));
    const id = Number(live.sqlite.prepare("INSERT INTO characters (account_id, name, level) VALUES (1, 'bk', 7)").run().lastInsertRowid);
    applyIdleDelta(live.sqlite, id, { gold: 1234, shards: { dp_weapon_r0: 2 } }, 't', 'bk1', { now: T0 });
    const bak = backupDb(live.sqlite, path.join(dir, 'bak', 'game.20260101-000000.db'));
    applyIdleDelta(live.sqlite, id, { gold: 66 }, 't', 'bk2', { now: T0 }); // thay đổi SAU sao lưu không có trong bản khôi phục
    live.sqlite.close();
    fs.copyFileSync(bak, path.join(dir, 'restored.db')); // khôi phục = chép đè DB_FILE (đã tắt server)
    const r = openDb(path.join(dir, 'restored.db'));
    expect(gold(r.sqlite, id)).toBe(1234);
    expect(auditLedger(r.sqlite).problems).toEqual([]);
    r.sqlite.close();
  });
});
