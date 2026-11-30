// Mốc Thưởng, Tự Đẩy Tầng, Quét Ải, chấm báo/khóa tab (U3): qua IdleService + SQLite (ledger/đối soát).
import { describe, expect, it } from 'vitest';
import { AUTO_PUSH_LOSSES, AUTO_PUSH_WINS, IDLE_C, parseIdleMsg, type IdleCharState, type IdleViewState } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';
import { openDb } from '../db';
import { auditLedger } from '../idledb/audit';
import { applyIdleDelta } from '../idledb/store';
import { IdleService } from './service';
import { MemoryIdleStore } from './store';
import { SqliteIdleStore } from './sqliteStore';

function memSvc() {
  const store = new MemoryIdleStore();
  let t = 1_000_000;
  const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 's' });
  const patch = (id: number, f: (st: IdleCharState) => void) => {
    const st = store.states.get(id) as IdleCharState;
    f(st);
    svc.reload(id);
  };
  return { store, svc, patch, advance: (ms: number) => (t += ms) };
}
/** View đầy đủ: server luôn gửi các trường U3 (kiểu để optional cho client cục bộ). */
const view = (svc: IdleService, id: number): Required<IdleViewState> => svc.view(id) as Required<IdleViewState>;
let rid = 1;
const send = (svc: IdleService, id: number, t: string, p: Record<string, unknown>) => svc.handle(id, parseIdleMsg(t, { reqId: rid++, ...p })!);

describe('Mốc Thưởng', () => {
  it('khóa tới khi đạt; nhận một lần; thưởng không Tu Vi + vé; ledger', () => {
    const { svc, store, patch } = memSvc();
    svc.join(1);
    expect(view(svc, 1).stageMilestones.ai_nk_1).toEqual([]);
    expect(send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 10 }).res).toMatchObject({ ok: false, err: 'ms_unreached' });
    patch(1, (st) => (st.best.ai_nk_1 = 10));
    expect(view(svc, 1).badges.milestone).toBe(2); // T5 và T10
    const r = send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 10 });
    expect(r.res?.ok).toBe(true);
    expect(r.res?.reward?.tickets).toBe(1);
    expect(r.res?.reward?.linhThach).toBeGreaterThan(0);
    expect(r.res?.reward?.tuVi).toBe(0);
    const v = view(svc, 1);
    expect(v.stageMilestones.ai_nk_1).toEqual([10]);
    expect(v.tickets).toBe(1);
    expect(v.badges.milestone).toBe(1);
    expect(send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 10 }).res).toMatchObject({ ok: false, err: 'ms_claimed' });
    expect(store.ledger.filter((l) => l.kind === 'milestone')).toHaveLength(1);
    expect(store.ledger.find((l) => l.kind === 'milestone')!.delta.ticket).toBe(1);
  });

  it('mốc Ải Chủ (tier 0) cần hạ Ải Chủ cuối, thêm mảnh; tier/stage sai bị từ chối', () => {
    const { svc, patch } = memSvc();
    svc.join(1);
    patch(1, (st) => (st.bossDone = ['ac_nk_1']));
    expect(send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 0 }).res).toMatchObject({ err: 'ms_unreached' });
    patch(1, (st) => (st.bossDone = ['ac_nk_1', 'ac_nk_1_b']));
    const r = send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 0 });
    expect(r.res?.reward?.tickets).toBe(3);
    expect(Object.values(r.res?.reward?.shards ?? {}).reduce((a, c) => a + c, 0)).toBeGreaterThanOrEqual(1);
    expect(send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 7 }).res).toMatchObject({ err: 'ms_bad' });
    expect(send(svc, 1, IDLE_C.MILESTONE, { stage: 'khong_co', tier: 5 }).res).toMatchObject({ err: 'ms_bad' });
    expect(send(svc, 1, IDLE_C.MILESTONE, { stage: 'ai_nk_3', tier: 5 }).res).toMatchObject({ err: 'locked' });
    expect(parseIdleMsg(IDLE_C.MILESTONE, { reqId: 1, stage: 'ai_nk_1', tier: 21 })).toBeNull();
  });

  it('view có bossLc cho mọi Ải Chủ', () => {
    const { svc } = memSvc();
    svc.join(1);
    const lc = view(svc, 1).bossLc;
    expect(lc.ac_nk_1).toBeGreaterThan(0);
    expect(lc.ac_nk_1_b).toBeGreaterThan(lc.ac_nk_1!);
  });
});

describe('Quét Ải', () => {
  it('chỉ Ải Chủ đã hạ, tốn 1 vé, thưởng vào sổ cái', () => {
    const { svc, store, patch } = memSvc();
    svc.join(1);
    expect(send(svc, 1, IDLE_C.SCAN, { boss: 'ac_nk_1' }).res).toMatchObject({ err: 'not_done' });
    patch(1, (st) => (st.bossDone = ['ac_nk_1']));
    expect(send(svc, 1, IDLE_C.SCAN, { boss: 'ac_nk_1' }).res).toMatchObject({ err: 'ticket' });
    patch(1, (st) => (st.tickets = 2));
    const r = send(svc, 1, IDLE_C.SCAN, { boss: 'ac_nk_1' });
    expect(r.res?.ok).toBe(true);
    expect(r.res?.reward?.tuVi).toBeGreaterThan(0);
    expect(view(svc, 1).tickets).toBe(1);
    expect(send(svc, 1, IDLE_C.SCAN, { boss: 'ac_nk_1_b' }).res).toMatchObject({ err: 'not_done' });
    expect(send(svc, 1, IDLE_C.SCAN, { boss: 'khong_co' }).res).toMatchObject({ err: 'locked' });
    expect(store.ledger.find((l) => l.kind === 'scan')!.delta.ticket).toBe(-1);
  });
});

describe('Tự Đẩy Tầng', () => {
  it('bật mặc định; tắt/bật qua idle.auto; không đổi thì không commit', () => {
    const { svc, store } = memSvc();
    svc.join(1);
    expect(view(svc, 1).autoPush).toBe(true);
    expect(send(svc, 1, IDLE_C.AUTO, { on: true }).res?.ok).toBe(true);
    expect(store.states.get(1)!.seq).toBe(0);
    send(svc, 1, IDLE_C.AUTO, { on: false });
    expect(view(svc, 1).autoPush).toBe(false);
    expect(parseIdleMsg(IDLE_C.AUTO, { reqId: 1, on: 1 })).toBeNull();
  });

  it(`thắng ${AUTO_PUSH_WINS} liên tiếp → lên Tầng (tối đa best+1); tắt thì giữ Tầng`, () => {
    for (const push of [true, false]) {
      const { svc, patch, advance } = memSvc();
      svc.join(1);
      patch(1, (st) => {
        st.level = 12;
        st.km = { cong: 60, thu: 60, menh: 60 };
        st.auto = { push, w: 0, l: 0 };
      });
      send(svc, 1, IDLE_C.FARM_START, { stage: 'ai_nk_1', tier: 1 });
      for (let i = 0; i < AUTO_PUSH_WINS; i++) {
        const out = svc.tick();
        expect(out[0]!.battle.winner).toBe('A');
        advance(((out[0]!.battle.nextInSec ?? 3) + 1) * 1000);
      }
      const v = view(svc, 1);
      expect(v.farm!.tier).toBe(push ? 2 : 1);
      expect(v.farm!.tier).toBeLessThanOrEqual((v.best.ai_nk_1 ?? 0) + 1);
    }
  });

  it(`thua ${AUTO_PUSH_LOSSES} liên tiếp mới lùi Tầng (bật); tắt thì lùi ngay`, () => {
    for (const push of [true, false]) {
      const { svc, patch, advance } = memSvc();
      svc.join(1);
      // Tầng 20 với đồ mặc định cấp 1: chắc chắn thua.
      patch(1, (st) => {
        st.best.ai_nk_1 = 19;
        st.farm = { stage: 'ai_nk_1', tier: 20, batch: 0 };
        st.auto = { push, w: 0, l: 0 };
      });
      const o1 = svc.tick();
      expect(o1[0]!.battle.winner).toBe('B');
      expect(view(svc, 1).farm!.tier).toBe(push ? 20 : 19);
      advance(((o1[0]!.battle.nextInSec ?? 3) + 1) * 1000);
      if (push) {
        svc.tick();
        expect(view(svc, 1).farm!.tier).toBe(19);
      }
    }
  });
});

describe('Chấm báo và khóa tab', () => {
  it('khóa Thiên Thử tới cấp 16, Bảo Các sau Ải Chủ đầu; Đồ Phổ mới tắt khi idle.seen', () => {
    const { svc, patch } = memSvc();
    svc.join(1);
    let v = view(svc, 1);
    expect(v.locks).toEqual({ thienThu: { open: false, minLevel: 16 }, baoCac: { open: false } });
    patch(1, (st) => {
      st.level = 16;
      st.bossDone = ['ac_nk_1'];
      st.shards.dp_weapon_r0 = 999;
      st.linhThach = 1e6;
    });
    v = view(svc, 1);
    expect(v.locks.thienThu.open).toBe(true);
    expect(v.locks.baoCac.open).toBe(true);
    expect(v.badges.km).toBe(true);
    expect(v.badges.newBp).toContain('dp_weapon_r0');
    send(svc, 1, IDLE_C.SEEN, { what: 'bp' });
    expect(view(svc, 1).badges.newBp).toEqual([]);
  });
});

describe('Lưu SQLite và đối soát sổ cái', () => {
  it('Mốc Thưởng/Quét lưu qua DB: vé trong materials, đã nhận giữ sau nạp lại, ledger khớp', () => {
    const { sqlite } = openDb(':memory:');
    const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES (1, ?)').run('lad').lastInsertRowid);
    const store = new SqliteIdleStore(sqlite);
    let t = Date.now();
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 's' });
    svc.join(id);
    applyIdleDelta(sqlite, id, { stageBest: { ai_nk_1: 10 }, bossClears: ['ac_nk_1'] }, 'test', 'test:seed');
    svc.reload(id);
    expect(send(svc, id, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 10 }).res?.ok).toBe(true);
    expect(send(svc, id, IDLE_C.SCAN, { boss: 'ac_nk_1' }).res?.ok).toBe(true);
    send(svc, id, IDLE_C.AUTO, { on: false });
    t += 1000;
    svc.leave(id);
    const st = store.load(id)!;
    expect(st.claimed).toEqual(['ai_nk_1:10']);
    expect(st.tickets ?? 0).toBe(0);
    expect(st.auto?.push).toBe(false);
    const j = svc.join(id).state;
    expect(j.claimed).toEqual(['ai_nk_1:10']);
    expect(send(svc, id, IDLE_C.MILESTONE, { stage: 'ai_nk_1', tier: 10 }).res).toMatchObject({ err: 'ms_claimed' });
    expect(auditLedger(sqlite).problems ?? []).toEqual([]);
  });
});

describe('idle.km count', () => {
  it('nâng nhiều cấp một lệnh trong một commit, dừng khi hết tiền/trần; count ngoài miền bị từ chối', () => {
    const { svc, store, patch } = memSvc();
    svc.join(1);
    patch(1, (st) => (st.linhThach = 100_000));
    const seq0 = store.states.get(1)!.seq;
    const r = send(svc, 1, IDLE_C.KM, { line: 'cong', count: 5 });
    expect(r.res).toMatchObject({ ok: true, levels: 5 });
    expect(view(svc, 1).km.cong).toBe(5);
    expect(store.states.get(1)!.seq).toBe(seq0 + 1);
    expect(store.ledger.at(-1)!.delta.kmLevels).toBe(5);
    patch(1, (st) => (st.linhThach = 300));
    const part = send(svc, 1, IDLE_C.KM, { line: 'cong', count: 100 });
    expect(part.res?.ok).toBe(true);
    expect(part.res!.levels!).toBeLessThan(100);
    expect(send(svc, 1, IDLE_C.KM, { line: 'cong', count: 50 }).res).toMatchObject({ ok: false, err: 'linh_thach' });
    expect(parseIdleMsg(IDLE_C.KM, { reqId: 1, line: 'cong', count: 0 })).toBeNull();
    expect(parseIdleMsg(IDLE_C.KM, { reqId: 1, line: 'cong', count: 101 })).toBeNull();
    expect(parseIdleMsg(IDLE_C.KM, { reqId: 1, line: 'cong' })).toMatchObject({ count: 1 });
  });
});
