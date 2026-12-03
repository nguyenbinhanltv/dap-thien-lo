// Thu Hoạch offline không chồng lên thời gian đã trả trực tuyến: trận cày idle trả trước cả chu kỳ phía sau, nên mốc chốt sổ (`lastSettleTs`,
// cột `characters.last_settle_ts`) phải nằm ở cuối phần đã trả, kể cả khi rời hub ngay sau đó hoặc server khởi động lại (không có `leave`).
import { beforeAll, describe, expect, it } from 'vitest';
import { IDLE_C, type IdleActionMsg } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';
import { IdleService } from './service';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let SqliteIdleStore: typeof import('./sqliteStore').SqliteIdleStore;
let settleOffline: typeof import('../idledb/offline').settleOffline;
let auditLedger: typeof import('../idledb/audit').auditLedger;
beforeAll(async () => {
  ({ openDb } = await import('../db'));
  ({ SqliteIdleStore } = await import('./sqliteStore'));
  ({ settleOffline } = await import('../idledb/offline'));
  ({ auditLedger } = await import('../idledb/audit'));
});

/** Một "server": IdleService + SQLite + thu hoạch offline như `apps/server/src/idle/index.ts`. Gọi lại với cùng `sqlite` = khởi động lại (mất bộ nhớ). */
function world() {
  const { sqlite } = openDb(':memory:');
  const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES (1, ?)').run('offline').lastInsertRowid);
  const clock = { t: Date.now() };
  let req = 1;
  const boot = () => {
    const store = new SqliteIdleStore(sqlite);
    const svc: IdleService = new IdleService({
      store,
      data: IDLE_DATA,
      now: () => clock.t,
      secret: 'test',
      beforeLoad: (charId, now) => {
        const out = settleOffline(sqlite, charId, now, {
          seed: (c, last) => svc.seedFor('offline', c, last),
          profile: (c) => {
            const st = store.load(c.charId);
            return st ? svc.farmProfileOf(st) : null;
          },
        });
        if (out.kind === 'error') throw new Error(out.reason);
      },
    });
    const send = (m: Record<string, unknown> & { t: string }) => svc.handle(id, { reqId: req++, ...m } as never);
    return { svc, store, send };
  };
  const mark = () => (sqlite.prepare('SELECT last_settle_ts AS m FROM characters WHERE id = ?').get(id) as { m: number }).m;
  /** Số giây Thu Hoạch offline gần nhất (dòng sổ cái `offline secs=…`), 0 nếu không có. */
  const offlineSecs = () => {
    const r = sqlite.prepare("SELECT reason FROM ledger WHERE reason LIKE 'offline secs=%' ORDER BY id DESC LIMIT 1").get() as { reason: string } | undefined;
    return r ? Number(/secs=(\d+)/.exec(r.reason)![1]) : 0;
  };
  return { sqlite, id, clock, boot, mark, offlineSecs, advance: (ms: number) => (clock.t += ms) };
}

/** Vào hub lần đầu, đặt cày Ải đầu, để vòng bơm chạy một trận (thắng) → trả về mốc cuối chu kỳ đã trả. */
function farmOnce(w: ReturnType<typeof world>, b: ReturnType<ReturnType<typeof world>['boot']>): number {
  b.svc.join(w.id, 'kiem_tu');
  expect(b.send({ t: IDLE_C.FARM_START, stage: 'ai_nk_1', tier: 1 }).res).toMatchObject({ ok: true });
  w.advance(1000);
  const out = b.svc.tick();
  expect(out).toHaveLength(1);
  expect(out[0]!.battle.reward).not.toBeNull(); // thắng: đã trả trước cả chu kỳ
  return b.svc.sessions.get(w.id)!.nextBattleAt;
}

describe('Thu Hoạch offline không trả lại thời gian đã trả trực tuyến', () => {
  it('rời hub ngay sau khi vòng bơm trả trước một chu kỳ, vắng 70 s: offline chỉ tính từ cuối chu kỳ đã trả', () => {
    const w = world();
    const b = w.boot();
    const paidUntil = farmOnce(w, b);
    expect(paidUntil - w.clock.t).toBeGreaterThan(10_000);
    w.advance(500);
    b.svc.leave(w.id);
    expect(w.mark()).toBeGreaterThanOrEqual(paidUntil);
    w.clock.t = paidUntil + 70_000;
    b.svc.join(w.id);
    // commit rời hub tăng mốc thêm 1 ms (mốc tăng chặt) nên 69–70 s; trước bản vá ~114 s (gồm cả chu kỳ đã trả)
    expect(w.offlineSecs()).toBeGreaterThanOrEqual(69);
    expect(w.offlineSecs()).toBeLessThanOrEqual(70);
    expect(auditLedger(w.sqlite).problems).toEqual([]);
  });

  it('server khởi động lại (không có leave) ngay sau khi vòng bơm trả trước: mốc DB đã ở cuối chu kỳ', () => {
    const w = world();
    const paidUntil = farmOnce(w, w.boot());
    w.clock.t = paidUntil + 70_000;
    const b2 = w.boot(); // bộ nhớ mới: không phiên, không mốc trong RAM
    b2.svc.join(w.id);
    expect(w.offlineSecs()).toBe(70);
  });

  it('khởi động lại GIỮA chu kỳ đã trả: vòng bơm không chạy trận mới (trả lại phần còn lại) trước khi hết chu kỳ', () => {
    const w = world();
    const paidUntil = farmOnce(w, w.boot());
    w.advance(2000);
    const b2 = w.boot();
    b2.svc.join(w.id);
    expect(b2.svc.sessions.get(w.id)!.nextBattleAt).toBeGreaterThanOrEqual(paidUntil);
    expect(b2.svc.tick()).toHaveLength(0);
    w.clock.t = paidUntil + 1;
    expect(b2.svc.tick()).toHaveLength(1);
  });

  it('khởi động lại giữa chu kỳ đã trả rồi chơi tay: trận không được trả phần chu kỳ cày trước đó', () => {
    const w = world();
    const paidUntil = farmOnce(w, w.boot());
    w.advance(2000);
    const b2 = w.boot();
    b2.svc.join(w.id); // vắng < 60 s: không thu hoạch
    const a = b2.send({ t: IDLE_C.ACTION_START, mode: 'farm', stage: 'ai_nk_1', tier: 1 }).action as Extract<IdleActionMsg, { phase: 'start' }>;
    expect(b2.svc.sessions.get(w.id)!.action!.paidFrom).toBeGreaterThanOrEqual(paidUntil);
    expect(a.token).toBeTruthy();
  });

  it('rời hub giữa trận chơi tay (sau chu kỳ đã trả): trận mất, offline tính từ lúc rời, không trùng', () => {
    const w = world();
    const b = w.boot();
    const paidUntil = farmOnce(w, b);
    const a = b.send({ t: IDLE_C.ACTION_START, mode: 'farm', stage: 'ai_nk_1', tier: 1 }).action as Extract<IdleActionMsg, { phase: 'start' }>;
    w.clock.t = paidUntil + 20_000;
    const leftAt = w.clock.t;
    b.svc.leave(w.id);
    w.clock.t = leftAt + 70_000;
    b.svc.join(w.id);
    expect(w.offlineSecs()).toBe(70);
    // token của trận dở vô hiệu sau khi vào lại: phần 20 s chơi tay không được trả (cũng không trả hai lần)
    expect(b.send({ t: IDLE_C.ACTION_FINISH, token: a.token, won: false, kills: 1, elites: 0, bossKilled: false, durMs: 20_000 }).res).toMatchObject({ ok: false, err: 'run_token' });
    expect(auditLedger(w.sqlite).problems).toEqual([]);
  });
});
