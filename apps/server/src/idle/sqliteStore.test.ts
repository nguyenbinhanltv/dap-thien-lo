// IdleService + SqliteIdleStore trên DB thật (bộ nhớ): đổi tiền/đồ qua applyIdleDelta, sổ cái đối soát được, thu hoạch offline với hồ sơ cày.
import { beforeAll, describe, expect, it } from 'vitest';
import { IDLE_C } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let IdleService: typeof import('./service').IdleService;
let SqliteIdleStore: typeof import('./sqliteStore').SqliteIdleStore;
let settleOffline: typeof import('../idledb/offline').settleOffline;
let auditLedger: typeof import('../idledb/audit').auditLedger;

beforeAll(async () => {
  ({ openDb } = await import('../db'));
  ({ IdleService } = await import('./service'));
  ({ SqliteIdleStore } = await import('./sqliteStore'));
  ({ settleOffline } = await import('../idledb/offline'));
  ({ auditLedger } = await import('../idledb/audit'));
});

const T0 = Date.now();

function setup() {
  const { sqlite } = openDb(':memory:');
  const mk = (name: string) => Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?)').run(name).lastInsertRowid);
  let t = T0;
  const store = new SqliteIdleStore(sqlite);
  const svc: InstanceType<typeof IdleService> = new IdleService({
    store,
    data: IDLE_DATA,
    now: () => t,
    secret: 'test',
    beforeLoad: (charId, now) => {
      settleOffline(sqlite, charId, now, {
        profile: (c) => {
          const st = store.load(c.charId);
          return st ? svc.farmProfileOf(st) : null;
        },
      });
    },
  });
  return { sqlite, mk, svc, store, advance: (ms: number) => (t += ms), now: () => t };
}

const row = (s: ReturnType<typeof setup>['sqlite'], id: number) => s.prepare('SELECT level, xp, gold, farm_stage, last_settle_ts, idle_state FROM characters WHERE id = ?').get(id) as { level: number; xp: number; gold: number; farm_stage: string; last_settle_ts: number; idle_state: string };

describe('IdleService + SQLite', () => {
  it('vào hub lần đầu tạo trạng thái idle; vào lại nạp đúng', () => {
    const { svc, mk, sqlite } = setup();
    const id = mk('a');
    const j = svc.join(id, 'kiem_tu');
    expect(j.created).toBe(true);
    const r = row(sqlite, id);
    expect(r.idle_state).not.toBe('');
    expect(r.last_settle_ts).toBe(T0);
    const j2 = svc.join(id);
    expect(j2.created).toBe(false);
    expect(j2.state.path).toBe('kiem_tu');
  });

  it('cày: thưởng vào DB qua applyIdleDelta, sổ cái khớp số dư, khóa idempotency không trùng', () => {
    const { svc, mk, sqlite, advance } = setup();
    const id = mk('a');
    svc.join(id);
    expect(svc.handle(id, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 }).res?.ok).toBe(true);
    expect(row(sqlite, id).farm_stage).toBe('ai_nk_1:1');
    for (let i = 0; i < 6; i++) {
      svc.tick();
      advance(60_000);
    }
    const r = row(sqlite, id);
    expect(r.gold).toBeGreaterThan(0);
    expect(r.last_settle_ts).toBeGreaterThan(T0);
    const ore = sqlite.prepare("SELECT COALESCE(SUM(qty),0) AS q FROM materials WHERE char_id = ? AND mat_id LIKE 'kt_%'").get(id) as { q: number };
    expect(ore.q).toBeGreaterThan(0);
    const keys = sqlite.prepare('SELECT idem FROM ledger WHERE idem IS NOT NULL AND char_id = ?').all(id) as { idem: string }[];
    expect(new Set(keys.map((k) => k.idem)).size).toBe(keys.length);
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
    // trạng thái nạp lại từ DB khớp phiên
    const loaded = new SqliteIdleStore(sqlite).load(id)!;
    expect(loaded.linhThach).toBe(r.gold);
    // Tự Đẩy Tầng bật mặc định: sau vài trận thắng liên tiếp Tầng đã tăng (lưu cùng farm_stage).
    expect(loaded.farm?.stage).toBe('ai_nk_1');
    expect(loaded.farm?.tier).toBeGreaterThanOrEqual(1);
    expect(`${loaded.farm?.stage}:${loaded.farm?.tier}`).toBe(row(sqlite, id).farm_stage);
  });

  it('rèn: trừ Khoáng/Linh Thạch trong DB, trang bị lưu và nạp lại được', () => {
    const { svc, mk, sqlite } = setup();
    const id = mk('a');
    svc.join(id);
    sqlite.prepare("INSERT INTO blueprints (char_id, bp_id, shards, level) VALUES (?, 'dp_weapon_r0', 3, 0)").run(id);
    sqlite.prepare("INSERT INTO materials (char_id, mat_id, qty) VALUES (?, 'kt_thanh_mach', 500)").run(id);
    sqlite.prepare('UPDATE characters SET gold = 500 WHERE id = ?').run(id);
    svc.join(id); // nạp lại số dư vừa nạp trực tiếp
    const fr = svc.handle(id, { t: IDLE_C.FORGE, reqId: 1, slot: 'weapon', count: 2 });
    expect(fr.res).toMatchObject({ reqId: 1, ok: true });
    expect(fr.res?.made).toHaveLength(2);
    expect(fr.res?.made?.[0]?.item.slot).toBe('weapon');
    const ore = (sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'kt_thanh_mach'").get(id) as { qty: number }).qty;
    expect(ore).toBeLessThan(500);
    expect(row(sqlite, id).gold).toBeLessThan(500);
    const st = new SqliteIdleStore(sqlite).load(id)!;
    expect(st.items.weapon).toBeDefined();
    expect(st.seq).toBeGreaterThan(0);
  });

  it('commit lệch mốc (phiên khác ghi trước) bị DB từ chối, phiên bị hủy', () => {
    const { svc, mk, sqlite } = setup();
    const id = mk('a');
    svc.join(id);
    svc.handle(id, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
    sqlite.prepare('UPDATE characters SET last_settle_ts = last_settle_ts + 5 WHERE id = ?').run(id);
    expect(svc.tick()).toHaveLength(0);
    expect(svc.sessions.has(id)).toBe(false);
  });

  it('thu hoạch offline khi vào lại: dùng hồ sơ cày từ mô phỏng, cộng thưởng, dời mốc', () => {
    const { svc, mk, sqlite, advance } = setup();
    const id = mk('a');
    svc.join(id);
    svc.handle(id, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
    svc.tick();
    svc.leave(id);
    const before = row(sqlite, id);
    advance(4 * 3600_000);
    svc.join(id);
    const after = row(sqlite, id);
    expect(after.gold).toBeGreaterThan(before.gold + 100);
    expect(after.last_settle_ts).toBeGreaterThan(before.last_settle_ts);
    const rep = sqlite.prepare('SELECT data FROM idle_report WHERE char_id = ?').get(id) as { data: string } | undefined;
    expect(JSON.parse(rep!.data)).toMatchObject({ stageId: 'ai_nk_1' });
    expect(JSON.parse(rep!.data).secs).toBeGreaterThan(3 * 3600);
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
    // nhận báo cáo Thu Hoạch một lần
    const h1 = svc.handle(id, { t: IDLE_C.HARVEST, reqId: 100 });
    expect(h1.res?.ok).toBe(true);
    expect(h1.res?.harvest).toMatchObject({ stage: 'ai_nk_1', capped: false });
    expect(h1.res!.harvest!.runs).toBeGreaterThan(50);
    // chưa xác nhận (rớt mạng) → vẫn nhận lại được; xác nhận rồi mới hết
    expect(svc.handle(id, { t: IDLE_C.HARVEST, reqId: 101 }).res?.harvest).toEqual(h1.res!.harvest);
    expect(svc.handle(id, { t: IDLE_C.HARVEST_ACK, reqId: 102 }).res?.ok).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.HARVEST, reqId: 103 }).res).toEqual({ reqId: 103, ok: true, harvest: null });
    // vào lại ngay không thưởng thêm
    const g = row(sqlite, id).gold;
    svc.leave(id);
    svc.join(id);
    expect(row(sqlite, id).gold).toBe(g);
  });

  it('Character.save của game cũ không ghi đè cấp/Tu Vi/Linh Thạch của nhân vật idle', async () => {
    const { sqlite, db } = await import('../db');
    const { Character } = await import('../game/character');
    void db;
    const c = Character.create(9001, 'idleguard', undefined, null);
    const id = c.id;
    const store = new SqliteIdleStore(sqlite);
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => T0, secret: 't' });
    svc.join(id);
    sqlite.prepare('UPDATE characters SET level = 7, xp = 123, gold = 456 WHERE id = ?').run(id);
    c.level = 1;
    c.xp = 0;
    c.save();
    const r = sqlite.prepare('SELECT level, xp, gold FROM characters WHERE id = ?').get(id) as { level: number; xp: number; gold: number };
    expect(r).toEqual({ level: 7, xp: 123, gold: 456 });
    // giao dịch đổi Linh Thạch của hệ cũ bị từ chối với nhân vật idle (số dư trong bộ nhớ đã cũ)
    expect(c.tx('test', null, (d) => (d.gold += 10, true))).toBe(false);
    expect((sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(id) as { gold: number }).gold).toBe(456);
    // nhân vật chưa có trạng thái idle vẫn lưu như cũ
    const c2 = Character.create(9002, 'oldguard', undefined, null);
    c2.level = 3;
    c2.save();
    expect((sqlite.prepare('SELECT level FROM characters WHERE id = ?').get(c2.id) as { level: number }).level).toBe(3);
  });

  it('hồ sơ cày tự lùi Tầng khi xác suất thắng thấp', () => {
    const { svc, mk } = setup();
    const id = mk('a');
    svc.join(id);
    const s = svc.sessions.get(id)!;
    s.st.farm = { stage: 'ai_nk_1', tier: 10, batch: 0 };
    s.st.level = 1;
    const p = svc.farmProfileOf(s.st);
    expect(p).not.toBeNull();
    expect(p!.tier).toBeLessThanOrEqual(10);
    if (p!.fellBack) expect(p!.tier).toBeLessThan(10);
    expect(svc.farmProfileOf({ ...s.st, farm: null })).toBeNull();
  });
  it('Đạp Thiên Tháp: kỷ lục ghi vào idle_tower cùng transaction, nạp lại đúng, sổ cái đối soát được', () => {
    const { svc, mk, sqlite, advance } = setup();
    const id = mk('thap');
    sqlite.prepare('UPDATE characters SET level = 16 WHERE id = ?').run(id);
    svc.join(id, 'kiem_tu');
    const live = svc.sessions.get(id);
    if (live) for (const it of Object.values(live.st.items)) Object.assign(it, { ilvl: 16, q: 2 });
    const o = svc.handle(id, { t: IDLE_C.TOWER, reqId: 1, start: true });
    expect(o.res?.ok).toBe(true);
    const won = o.battles[0]?.winner === 'A';
    const tw = sqlite.prepare('SELECT best, season_best FROM idle_tower WHERE char_id = ?').get(id) as { best: number; season_best: number } | undefined;
    if (won) {
      expect(tw).toEqual({ best: 1, season_best: 1 });
      expect(svc.view(id)?.tower.allTime).toBe(1);
      svc.leave(id);
      advance(1000);
      svc.join(id, 'kiem_tu');
      expect(svc.view(id)?.tower.seasonBest).toBe(1);
    } else {
      expect(tw).toBeUndefined();
    }
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
  });
  it('hướng tu: người mới luôn là Kiếm tu; đổi sang hướng đã gỡ bị từ chối; nhận Lâm Thồn ở cấp 30 lưu DB và nạp lại đúng', () => {
    const { svc, mk, sqlite, advance } = setup();
    const id = mk('huongtu');
    svc.join(id, 'kiem_tu');
    const pathOf = () => (sqlite.prepare('SELECT path FROM characters WHERE id = ?').get(id) as { path: string }).path;
    expect(svc.handle(id, { t: IDLE_C.PATH, reqId: 1, path: 'dan_su' }).res).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(svc.handle(id, { t: IDLE_C.PATH, reqId: 2, path: 'tuyet_thuc' }).res).toMatchObject({ ok: false, err: 'level' });
    expect(pathOf()).toBe('kiem_tu');
    sqlite.prepare('UPDATE characters SET level = 30 WHERE id = ?').run(id);
    svc.leave(id);
    advance(1000);
    svc.join(id);
    expect(svc.handle(id, { t: IDLE_C.PATH, reqId: 3, path: 'tuyet_thuc' }).res?.ok).toBe(true);
    expect(pathOf()).toBe('tuyet_thuc');
    svc.leave(id);
    advance(1000);
    svc.join(id);
    expect(svc.view(id)).toMatchObject({ path: 'tuyet_thuc' });
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
  });
  it('Tháp: bảng mùa từ idle_tower ghép tên; chốt mùa ghi sổ cái và đối soát được', async () => {
    const { towerBoardRows } = await import('./towerdb');
    const { svc, mk, sqlite, advance } = setup();
    const a = mk('thapA');
    const b = mk('thapB');
    sqlite.prepare('UPDATE characters SET level = 16 WHERE id IN (?, ?)').run(a, b);
    for (const [id, floor] of [[a, 14], [b, 30]] as const) {
      svc.join(id, 'kiem_tu');
      sqlite.prepare('INSERT INTO idle_tower (char_id, best, season, season_best) VALUES (?, ?, 0, ?)').run(id, floor, floor);
      svc.leave(id);
    }
    expect(towerBoardRows(sqlite, 0, 10).map((r) => [r.name, r.floor])).toEqual([['thapB', 30], ['thapA', 14]]);
    advance(15 * 86_400_000);
    svc.join(a, 'kiem_tu');
    const seasonNow = svc.view(a)!.tower.season;
    expect(seasonNow).toBeGreaterThanOrEqual(0);
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
  });
});

describe('Nhật Khóa / Tuần Khóa + SQLite (P7-1)', () => {
  it('sự kiện km cộng tiến độ; nhận rương ghi Tín Vật + Linh Thạch vào DB, sổ cái khớp, không nhận hai lần', async () => {
    const { questPick, questDayOf, questWeekOf } = await import('@dtl/shared');
    const { sqlite, mk, svc, now } = setup();
    const id = mk('q');
    svc.join(id);
    expect(svc.view(id)?.quest?.daily.quests).toHaveLength(3);
    // Đặt tiến độ đủ cho cả 3 nhiệm vụ ngày (như đã chơi đủ), qua đúng đường lưu của store.
    const day = questDayOf(now());
    const prog = Object.fromEntries(questPick('daily', day, id, 1).map((q) => [q.id, q.target]));
    const meta = JSON.parse(row(sqlite, id).idle_state) as Record<string, unknown>;
    meta.quest = { day, week: questWeekOf(now()), d: prog, w: {}, dc: [], wc: [] };
    sqlite.prepare('UPDATE characters SET idle_state = ? WHERE id = ?').run(JSON.stringify(meta), id);
    svc.reload(id);
    const v = svc.view(id)!;
    expect(v.quest!.daily.points).toBe(60);
    expect(v.badges?.quest).toBe(3);
    let rid = 1;
    for (const tier of [1, 2, 3]) expect(svc.handle(id, { t: IDLE_C.QUEST_CLAIM, reqId: rid++, kind: 'daily', tier }).res?.ok).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.QUEST_CLAIM, reqId: rid++, kind: 'daily', tier: 1 }).res).toMatchObject({ ok: false, err: 'q_claimed' });
    expect(svc.handle(id, { t: IDLE_C.QUEST_CLAIM, reqId: rid++, kind: 'weekly', tier: 1 }).res).toMatchObject({ ok: false, err: 'q_unmet' });
    const tin = sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'tin_vat'").get(id) as { qty: number };
    expect(tin.qty).toBe(4);
    expect(svc.view(id)?.bag?.tin_vat).toBe(4);
    expect(svc.view(id)?.tickets).toBe(1);
    expect(auditLedger(sqlite).problems).toEqual([]);
    // Nạp lại từ DB: rương đã nhận vẫn còn.
    svc.reload(id);
    expect(svc.view(id)?.quest?.daily.chests.every((c) => c.claimed)).toBe(true);
  });

  it('nâng Kinh Mạch cộng tiến độ nhiệm vụ km (sự kiện từ server)', async () => {
    const { questPick, questDayOf } = await import('@dtl/shared');
    const { sqlite, mk, svc, now } = setup();
    const id = mk('k');
    svc.join(id);
    const day = questDayOf(now());
    if (!questPick('daily', day, id, 1).some((q) => q.event === 'km')) return; // bộ ngày này không có nhiệm vụ km
    sqlite.prepare('UPDATE characters SET gold = 100000 WHERE id = ?').run(id);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'gold', '', 100000, 'test', 'test-gold', ?)").run(id, now());
    svc.reload(id);
    expect(svc.handle(id, { t: IDLE_C.KM, reqId: 1, line: 'cong', count: 3 }).res?.ok).toBe(true);
    expect(svc.view(id)?.quest?.daily.quests.find((q) => q.event === 'km')?.progress).toBeGreaterThanOrEqual(3);
  });
});

describe('Luyện Đan Phòng + SQLite (P7-2)', () => {
  const giveMat = (sqlite: ReturnType<typeof setup>['sqlite'], id: number, mat: string, qty: number, now: number) => {
    sqlite.prepare('INSERT INTO materials (char_id, mat_id, qty) VALUES (?, ?, ?) ON CONFLICT (char_id, mat_id) DO UPDATE SET qty = qty + excluded.qty').run(id, mat, qty);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'mat', ?, ?, 'test', ?, ?)").run(id, mat, qty, `test-${mat}-${id}-${Math.random()}`, now);
  };

  it('luyện đan: trừ Dược Liệu + Linh Thạch, chờ đủ giờ mới thu, đan vào túi/DB, sổ cái khớp', () => {
    const { sqlite, mk, svc, advance, now } = setup();
    const id = mk('alch');
    svc.join(id);
    sqlite.prepare('UPDATE characters SET gold = 5000 WHERE id = ?').run(id);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'gold', '', 5000, 'test', ?, ?)").run(id, `g-${id}`, now());
    giveMat(sqlite, id, 'hb_thanh_diep_thao', 10, now());
    // chưa hạ Ải Chủ đầu → khóa
    svc.reload(id);
    expect(svc.handle(id, { t: IDLE_C.ALCH_START, reqId: 1, slot: 0, recipe: 'rc_dan_manh_luc_1', count: 1 }).res).toMatchObject({ ok: false, err: 'alch_locked' });
    const meta = JSON.parse(row(sqlite, id).idle_state) as Record<string, unknown>;
    sqlite.prepare("INSERT INTO boss_clears (char_id, boss_id) VALUES (?, 'x_test')").run(id);
    sqlite.prepare('UPDATE characters SET idle_state = ? WHERE id = ?').run(JSON.stringify(meta), id);
    svc.reload(id);
    expect(svc.handle(id, { t: IDLE_C.ALCH_START, reqId: 2, slot: 0, recipe: 'rc_dan_manh_luc_1', count: 2 }).res?.ok).toBe(true);
    const herb = sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'hb_thanh_diep_thao'").get(id) as { qty: number };
    expect(herb.qty).toBe(10 - 4);
    expect(svc.handle(id, { t: IDLE_C.ALCH_CLAIM, reqId: 3, slot: 0 }).res).toMatchObject({ ok: false, err: 'alch_wait' });
    advance(11 * 60_000);
    expect(svc.view(id)?.badges?.alch).toBe(1);
    expect(svc.handle(id, { t: IDLE_C.ALCH_CLAIM, reqId: 4, slot: 0 }).res?.ok).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.ALCH_CLAIM, reqId: 5, slot: 0 }).res).toMatchObject({ ok: false, err: 'alch_empty' });
    const pill = sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'dan_manh_luc_1'").get(id) as { qty: number };
    expect(pill.qty).toBe(2);
    expect(svc.view(id)?.bag?.dan_manh_luc_1).toBe(2);
    expect(auditLedger(sqlite).problems).toEqual([]);
    svc.reload(id);
    expect(svc.view(id)?.alch?.slots.every((s) => s === null)).toBe(true);
  });

  it('dùng đan ở Tháp: phải có trong túi (no_pill), có thì bị trừ đúng 1 viên; Luận Đạo không nhận đan', () => {
    const { sqlite, mk, svc, now } = setup();
    const id = mk('pill');
    svc.join(id);
    sqlite.prepare('UPDATE characters SET level = 20 WHERE id = ?').run(id);
    svc.reload(id);
    expect(svc.handle(id, { t: IDLE_C.TOWER, reqId: 1, start: true, pills: ['dan_manh_luc_1'] }).res).toMatchObject({ ok: false, err: 'no_pill' });
    giveMat(sqlite, id, 'dan_manh_luc_1', 1, now());
    svc.reload(id);
    const out = svc.handle(id, { t: IDLE_C.TOWER, reqId: 2, start: true, pills: ['dan_manh_luc_1'] });
    expect(out.res?.ok).toBe(true);
    expect(out.battles).toHaveLength(1);
    const left = sqlite.prepare("SELECT qty FROM materials WHERE char_id = ? AND mat_id = 'dan_manh_luc_1'").get(id) as { qty: number };
    expect(left.qty).toBe(0);
    expect(auditLedger(sqlite).problems).toEqual([]);
  });
});

describe('Linh Bạn + SQLite (P7-3)', () => {
  const give = (sqlite: ReturnType<typeof setup>['sqlite'], id: number, mat: string, qty: number, now: number) => {
    sqlite.prepare('INSERT INTO materials (char_id, mat_id, qty) VALUES (?, ?, ?) ON CONFLICT (char_id, mat_id) DO UPDATE SET qty = qty + excluded.qty').run(id, mat, qty);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'mat', ?, ?, 'test', ?, ?)").run(id, mat, qty, `t-${mat}-${id}-${Math.random()}`, now);
  };

  it('khóa tới cấp 24; nhận mẫu đầu, nâng cấp bằng mảnh + Linh Thạch, đổi bạn bị khóa 10 phút; sổ cái khớp, nạp lại đúng', () => {
    const { sqlite, mk, svc, advance, now } = setup();
    const id = mk('lb');
    svc.join(id);
    expect(svc.handle(id, { t: IDLE_C.COMP_CLAIM, reqId: 1, id: 'lb_tuyet_vi_ho' }).res).toMatchObject({ ok: false, err: 'comp_locked' });
    sqlite.prepare('UPDATE characters SET level = 24, gold = 100000 WHERE id = ?').run(id);
    sqlite.prepare("INSERT INTO ledger (char_id, kind, ref, delta, reason, idem, ts) VALUES (?, 'gold', '', 100000, 'test', ?, ?)").run(id, `g-${id}`, now());
    give(sqlite, id, 'lb_tuyet_vi_ho', 5, now());
    give(sqlite, id, 'lb_da_dang_linh', 1, now());
    svc.reload(id);
    expect(svc.view(id)?.badges?.companion).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.COMP_CLAIM, reqId: 2, id: 'lb_da_dang_linh' }).res).toMatchObject({ ok: false, err: 'comp_bad' });
    expect(svc.handle(id, { t: IDLE_C.COMP_CLAIM, reqId: 3, id: 'lb_tuyet_vi_ho' }).res?.ok).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.COMP_CLAIM, reqId: 4, id: 'lb_moc_giap_khoi' }).res).toMatchObject({ ok: false, err: 'comp_have' });
    const lc1 = svc.view(id)!.lc.lc;
    expect(svc.handle(id, { t: IDLE_C.COMP_UP, reqId: 5, id: 'lb_tuyet_vi_ho' }).res?.ok).toBe(true);
    expect(svc.view(id)?.companion?.models.find((m) => m.id === 'lb_tuyet_vi_ho')?.level).toBe(2);
    expect(svc.view(id)!.lc.lc).toBeGreaterThanOrEqual(lc1);
    // mở Dạ Đăng Linh bằng 1 mảnh, đặt đi cùng: lần đổi đầu (chưa từng đổi) vẫn chịu khóa theo switchedAt = 0 → được
    expect(svc.handle(id, { t: IDLE_C.COMP_UP, reqId: 6, id: 'lb_da_dang_linh' }).res?.ok).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.COMP_SET, reqId: 7, id: 'lb_da_dang_linh' }).res?.ok).toBe(true);
    expect(svc.handle(id, { t: IDLE_C.COMP_SET, reqId: 8, id: 'lb_tuyet_vi_ho' }).res).toMatchObject({ ok: false, err: 'comp_lock' });
    advance(10 * 60_000 + 1);
    expect(svc.handle(id, { t: IDLE_C.COMP_SET, reqId: 9, id: 'lb_tuyet_vi_ho' }).res?.ok).toBe(true);
    expect(auditLedger(sqlite).problems).toEqual([]);
    svc.reload(id);
    expect(svc.view(id)?.companion?.active).toBe('lb_tuyet_vi_ho');
  });
});
