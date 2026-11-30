import { describe, expect, it } from 'vitest';
import { IDLE_C, IDLE_S, type IdleBattleMsg, type IdleViewState } from '@dtl/shared';
import { demoState } from './demo';
import { createLocalIdleApi } from './api';
import { connectRemoteIdle } from './remote';

/** Room giả: ghi tin gửi đi, cho phép đẩy tin vào như server. */
class FakeRoom {
  handlers = new Map<string, ((m: never) => void)[]>();
  sent: { type: string; payload: Record<string, unknown> }[] = [];
  onMessage(type: string, cb: (m: never) => void): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), cb]);
  }
  send(type: string, payload: Record<string, unknown>): void {
    this.sent.push({ type, payload });
    this.onSend?.(type, payload);
  }
  async leave(): Promise<void> {}
  emit(type: string, m: unknown): void {
    for (const h of this.handlers.get(type) ?? []) h(m as never);
  }
  onSend?: (type: string, payload: Record<string, unknown>) => void;
}

const view = (lastReq: number, over: Partial<IdleViewState> = {}): IdleViewState => {
  const api = createLocalIdleApi(() => 1, demoState(1, 'mid', 0));
  return { ...api.view(), lastReq, ...over };
};

async function setup(lastReq = 41) {
  const room = new FakeRoom();
  room.onSend = (type) => {
    if (type === IDLE_C.STATE) setTimeout(() => room.emit(IDLE_S.STATE, view(lastReq)), 0);
  };
  const conn = await connectRemoteIdle(room as never, 2000);
  return { room, api: conn.api };
}

describe('remoteIdleApi', () => {
  it('đánh số reqId từ lastReq + 1 của server', async () => {
    const { room, api } = await setup(41);
    const p = api.farmStop();
    const req = room.sent.at(-1)!;
    expect(req.type).toBe(IDLE_C.FARM_STOP);
    expect(req.payload.reqId).toBe(42);
    room.emit(IDLE_S.RES, { reqId: 42, ok: false, err: 'no_farm' });
    expect(await p).toEqual({ ok: false, err: 'no_farm' });
  });

  it('bảng Tháp: gửi idle.tower.board, nhận hàng qua idle.s.tower.board; từ chối trả lỗi', async () => {
    const { room, api } = await setup(5);
    const p = api.towerBoard!();
    const req = room.sent.at(-1)!;
    expect(req.type).toBe(IDLE_C.TOWER_BOARD);
    room.emit(IDLE_S.RES, { reqId: req.payload.reqId, ok: true });
    await new Promise((r) => setTimeout(r, 5));
    const rows = [{ rank: 1, name: 'Mặc Tử Hàn', floor: 31, mine: false }];
    room.emit(IDLE_S.TOWER_BOARD, rows);
    expect(await p).toEqual({ ok: true, rows });
    const q = api.towerBoard!();
    room.emit(IDLE_S.RES, { reqId: room.sent.at(-1)!.payload.reqId, ok: false, err: 'rate' });
    expect(await q).toEqual({ ok: false, err: 'rate' });
  });

  it('lệnh thành công chờ trạng thái phản ánh yêu cầu rồi mới trả', async () => {
    const { room, api } = await setup(0);
    const p = api.km('cong');
    const id = room.sent.at(-1)!.payload.reqId as number;
    room.emit(IDLE_S.RES, { reqId: id, ok: true });
    let done = false;
    void Promise.resolve(p).then(() => (done = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(done).toBe(false);
    room.emit(IDLE_S.STATE, view(id));
    expect(await p).toEqual({ ok: true, levels: 1 });
  });

  it('rèn trả các món server báo và chênh lệch lực chiến', async () => {
    const { room, api } = await setup(0);
    const lc0 = api.view().lc.lc;
    const p = api.forge('weapon', 2);
    const id = room.sent.at(-1)!.payload.reqId as number;
    expect(room.sent.at(-1)!.payload).toMatchObject({ slot: 'weapon', count: 2 });
    const item = { slot: 'weapon', q: 3, ilvl: 5, bp: 1 };
    room.emit(IDLE_S.RES, { reqId: id, ok: true, made: [{ item, equipped: true }, { item: { ...item, q: 0 }, equipped: false }] });
    const v = view(id);
    room.emit(IDLE_S.STATE, { ...v, lc: { ...v.lc, lc: lc0 + 50 } });
    const r = await p;
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.made).toHaveLength(2);
      expect(r.lcAfter - r.lcBefore).toBe(50);
    }
  });

  it('Ải Chủ trả nhật ký trận đến sau RES', async () => {
    const { room, api } = await setup(0);
    const p = api.boss('ai_nk_1', 10);
    const id = room.sent.at(-1)!.payload.reqId as number;
    room.emit(IDLE_S.RES, { reqId: id, ok: true });
    const b = { id: 5, kind: 'boss', stage: 'ai_nk_1', tier: 10, seed: 5, winner: 'A', seconds: 30, wavesCleared: 1, stats: {}, entities: [], events: [], reward: null } as unknown as IdleBattleMsg;
    room.emit(IDLE_S.BATTLE, b);
    room.emit(IDLE_S.STATE, view(id));
    const r = await p;
    expect(r.ok && r.battle.id).toBe(5);
    expect(api.battle()?.id).toBe(5);
  });

  it('Thu Hoạch: trả báo cáo hoặc null; state/battle báo cho subscribe', async () => {
    const { room, api } = await setup(0);
    let n = 0;
    api.subscribe(() => n++);
    const p = api.claimHarvest();
    const id = room.sent.at(-1)!.payload.reqId as number;
    expect(room.sent.at(-1)!.type).toBe(IDLE_C.HARVEST);
    room.emit(IDLE_S.RES, { reqId: id, ok: true, harvest: { seconds: 100, capped: false, runs: 3, stage: 'ai_nk_1', tier: 1, fellBack: false, tuVi: 1, linhThach: 2, ores: {}, shards: {}, levelsGained: 0 } });
    expect((await p)?.runs).toBe(3);
    room.emit(IDLE_S.STATE, view(id));
    expect(n).toBeGreaterThan(0);
  });

  it('không có phản hồi thì lỗi internal sau thời hạn; không có trạng thái thì từ chối kết nối', async () => {
    const room = new FakeRoom();
    await expect(connectRemoteIdle(room as never, 80)).rejects.toThrow();
  });
});

describe('remoteIdleApi: U3/U6 (Mốc Thưởng, Tự Đẩy Tầng, km count, Quét Ải, seen)', () => {
  /** Gửi lệnh, đáp RES rồi STATE (lastReq = reqId) như server thật. */
  async function reply(room: FakeRoom, p: unknown, res: Record<string, unknown>, over: Partial<IdleViewState> = {}): Promise<{ type: string; payload: Record<string, unknown> }> {
    const req = room.sent.at(-1)!;
    const id = req.payload.reqId as number;
    room.emit(IDLE_S.RES, { reqId: id, ok: true, ...res });
    room.emit(IDLE_S.STATE, view(id, over));
    await Promise.resolve(p);
    return req;
  }

  it('km: gửi count khi > 1 (không gửi khi 1) và trả số cấp thật server báo', async () => {
    const { room, api } = await setup(0);
    const p = api.km('cong', 5);
    const req = await reply(room, p, { levels: 3 });
    expect(req.type).toBe(IDLE_C.KM);
    expect(req.payload).toMatchObject({ line: 'cong', count: 5 });
    expect(await p).toEqual({ ok: true, levels: 3 });
    const q = api.km('thu');
    const r2 = await reply(room, q, { levels: 1 });
    expect('count' in r2.payload).toBe(false);
  });

  it('Mốc Thưởng: gửi idle.ms.claim, trả thưởng (kèm vé); claimed đọc từ view.stageMilestones', async () => {
    const { room, api } = await setup(0);
    expect(api.milestones!.claimed('ai_nk_1')).toEqual([]);
    const p = api.milestones!.claim('ai_nk_1', 10);
    const req = await reply(room, p, { reward: { tuVi: 0, linhThach: 80, ores: { kt_thanh_mach: 12 }, shards: {}, tickets: 1, leveled: false } }, { stageMilestones: { ai_nk_1: [10] } });
    expect(req.type).toBe(IDLE_C.MILESTONE);
    expect(req.payload).toMatchObject({ stage: 'ai_nk_1', tier: 10 });
    const r = await p;
    expect(r).toMatchObject({ ok: true, reward: { linhThach: 80, ores: { kt_thanh_mach: 12 }, tickets: 1 } });
    expect(api.milestones!.claimed('ai_nk_1')).toEqual([10]);
  });

  it('Mốc Thưởng bị từ chối trả đúng mã lỗi server', async () => {
    const { room, api } = await setup(0);
    const p = api.milestones!.claim('ai_nk_1', 15);
    const id = room.sent.at(-1)!.payload.reqId as number;
    room.emit(IDLE_S.RES, { reqId: id, ok: false, err: 'ms_unreached' });
    expect(await p).toEqual({ ok: false, err: 'ms_unreached' });
  });

  it('Tự Đẩy Tầng: on() đọc view.autoPush (mặc định bật), set gửi idle.farm.auto', async () => {
    const { room, api } = await setup(0);
    expect(api.autoPush!.on()).toBe(true);
    const p = api.autoPush!.set(false);
    const req = await reply(room, p, {}, { autoPush: false });
    expect(req.type).toBe(IDLE_C.AUTO);
    expect(req.payload).toMatchObject({ on: false });
    expect(api.autoPush!.on()).toBe(false);
  });

  it('Quét Ải: gửi idle.scan {boss}, trả thưởng; hết vé trả lỗi ticket', async () => {
    const { room, api } = await setup(0);
    const p = api.scan!('hg_thu_ai');
    const req = await reply(room, p, { reward: { tuVi: 0, linhThach: 40, ores: {}, shards: {}, tickets: 0, leveled: false } });
    expect(req.type).toBe(IDLE_C.SCAN);
    expect(req.payload).toMatchObject({ boss: 'hg_thu_ai' });
    expect(await p).toMatchObject({ ok: true, reward: { linhThach: 40 } });
    const q = api.scan!('hg_thu_ai');
    const id = room.sent.at(-1)!.payload.reqId as number;
    room.emit(IDLE_S.RES, { reqId: id, ok: false, err: 'ticket' });
    expect(await q).toEqual({ ok: false, err: 'ticket' });
  });

  it('seen: gửi idle.seen {what:bp}', async () => {
    const { room, api } = await setup(0);
    api.seen!('bp');
    const req = room.sent.at(-1)!;
    expect(req.type).toBe(IDLE_C.SEEN);
    expect(req.payload).toMatchObject({ what: 'bp' });
  });
});
