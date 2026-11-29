import { describe, expect, it } from 'vitest';
import { IDLE_C, PVP_EPOCH, PVP_SEASON_MS, TOWER_GAP_MS, TOWER_MIN_LEVEL, type IdleCharState } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';
import { IdleService } from './service';
import { MemoryIdleStore } from './store';

function mk(now = PVP_EPOCH + 1000) {
  const store = new MemoryIdleStore();
  let t = now;
  const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'test' });
  return { store, svc, advance: (ms: number) => (t += ms) };
}
const power = (svc: IdleService, id: number, level: number): void => {
  const s = svc.sessions.get(id);
  if (!s) throw new Error('no session');
  s.st.level = level;
  for (const it of Object.values(s.st.items)) {
    it.ilvl = level;
    it.q = 2;
  }
};
let rid = 1;
const tower = (svc: IdleService, start: boolean) => svc.handle(1, { t: IDLE_C.TOWER, reqId: rid++, start });

describe('Đạp Thiên Tháp (server)', () => {
  it('chưa đủ cấp thì bị từ chối', () => {
    rid = 1;
    const { svc } = mk();
    svc.join(1);
    expect(tower(svc, true).res).toMatchObject({ ok: false, err: 'level' });
    expect(TOWER_MIN_LEVEL).toBe(16);
  });

  it('đánh tiếp khi chưa mở lượt thì lỗi; mở lượt chạy tầng 1, ghi kỷ lục và thưởng qua sổ cái', () => {
    rid = 1;
    const { svc, store } = mk();
    svc.join(1);
    power(svc, 1, 16);
    expect(tower(svc, false).res).toMatchObject({ ok: false, err: 'tower_over' });
    const o = tower(svc, true);
    expect(o.res?.ok).toBe(true);
    const b = o.battles[0]!;
    expect(b.kind).toBe('tower');
    expect(b.tier).toBe(1);
    expect(b.tower?.floor).toBe(1);
    expect(b.events.length).toBeGreaterThan(3);
    const st = store.states.get(1) as IdleCharState;
    if (b.winner === 'A') {
      expect(b.tower?.newBest).toBe(true);
      expect(st.tower?.floor).toBe(1);
      expect(st.tower?.allTime).toBe(1);
      expect(st.linhThach).toBeGreaterThan(0);
      expect(b.reward?.linhThach).toBeGreaterThan(0);
      expect(svc.view(1)?.tower.runNext).toBe(2);
    }
    expect(store.ledger.filter((l) => l.kind === 'tower')).toHaveLength(1);
  });

  it('giãn cách giữa hai tầng; HP mang sang; thua thì kết thúc lượt; không nhận thưởng lại tầng đã qua', () => {
    rid = 1;
    const { svc, advance, store } = mk();
    svc.join(1);
    power(svc, 1, 16);
    tower(svc, true);
    expect(tower(svc, false).res).toMatchObject({ ok: false, err: 'busy' });
    let floors = 1;
    let last = store.states.get(1)!.linhThach;
    for (let i = 0; i < 80; i++) {
      advance(TOWER_GAP_MS + 1);
      const o = tower(svc, false);
      if (!o.res?.ok) break;
      floors++;
      const b = o.battles[0]!;
      if (b.winner === 'A') expect(store.states.get(1)!.linhThach).toBeGreaterThanOrEqual(last);
      last = store.states.get(1)!.linhThach;
      if (b.tower?.over) break;
    }
    expect(floors).toBeGreaterThan(1);
    expect(svc.view(1)?.tower.runNext).toBe(0);
    const best = store.states.get(1)!.tower!.floor;
    expect(best).toBeGreaterThanOrEqual(1);
    // lượt vừa kết thúc: mở lượt mới ngay vẫn bị giãn cách
    expect(tower(svc, true).res).toMatchObject({ ok: false, err: 'busy' });
    // mở lượt mới: các tầng ≤ kỷ lục không thưởng nữa
    advance(TOWER_GAP_MS + 1);
    const before = store.states.get(1)!.linhThach;
    const again = tower(svc, true);
    if (again.battles[0]?.winner === 'A') {
      expect(again.battles[0]?.tower?.newBest).toBe(false);
      expect(store.states.get(1)!.linhThach).toBe(before);
    }
  });

  it('sang mùa mới: kỷ lục mùa về 0, kỷ lục toàn thời giữ', () => {
    rid = 1;
    const { svc, advance, store } = mk();
    svc.join(1);
    power(svc, 1, 16);
    tower(svc, true);
    const st = store.states.get(1) as IdleCharState;
    if (!st.tower) return;
    advance(PVP_SEASON_MS);
    const v = svc.view(1)!;
    expect(v.tower.seasonBest).toBe(0);
    expect(v.tower.allTime).toBe(st.tower.allTime);
  });
});

describe('đổi hướng tu (server)', () => {
  it('lần đầu miễn phí, lần sau tốn Linh Thạch; đổi xóa Pháp Lệnh và lượt Tháp; kiểm đầu vào', () => {
    rid = 1;
    const { svc, store } = mk();
    svc.join(1);
    const send = (path: string) => svc.handle(1, { t: IDLE_C.PATH, reqId: rid++, path });
    expect(svc.view(1)?.pathChange).toMatchObject({ free: true, cost: 0 });
    expect(send('kiem_tu').res).toMatchObject({ ok: false, err: 'same_path' });
    expect(send('khong_co').res).toMatchObject({ ok: false, err: 'bad_msg' });
    const live = svc.sessions.get(1)!;
    live.st.tactics = [{ slot: 0, skill: 'skl_kiem_khi_tram', when: { kind: 'ready' } }];
    expect(send('dan_su').res?.ok).toBe(true);
    let st = store.states.get(1) as IdleCharState;
    expect(st.path).toBe('dan_su');
    expect(st.tactics).toEqual([]);
    expect(st.pathChanges).toBe(1);
    const cost = svc.view(1)!.pathChange.cost;
    expect(svc.view(1)!.pathChange.free).toBe(false);
    expect(cost).toBeGreaterThan(0);
    // thiếu Linh Thạch
    expect(send('the_tu').res).toMatchObject({ ok: false, err: 'linh_thach' });
    live.st.linhThach = cost + 5;
    expect(send('the_tu').res?.ok).toBe(true);
    st = store.states.get(1) as IdleCharState;
    expect(st.path).toBe('the_tu');
    expect(st.linhThach).toBe(5);
    expect(st.pathChanges).toBe(2);
    expect(store.ledger.filter((l) => l.kind === 'path')).toHaveLength(2);
  });
});
