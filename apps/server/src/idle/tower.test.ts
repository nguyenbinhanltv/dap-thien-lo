import { describe, expect, it } from 'vitest';
import { IDLE_C, PVP_EPOCH, PVP_SEASON_MS, TOWER_GAP_MS, TOWER_MIN_LEVEL, towerSeasonReward, type IdleCharState } from '@dtl/shared';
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

describe('chọn hướng tu (server)', () => {
  it('chỉ nhân vật mới chọn được; đặt lại Pháp Lệnh mặc định; kiểm đầu vào; khóa sau khi chơi', () => {
    rid = 1;
    const { svc, store } = mk();
    svc.join(1);
    const send = (path: string) => svc.handle(1, { t: IDLE_C.PATH, reqId: rid++, path });
    expect(svc.view(1)).toMatchObject({ pathLocked: false });
    expect(send('kiem_tu').res).toMatchObject({ ok: false, err: 'same_path' });
    expect(send('khong_co').res).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(svc.sessions.get(1)!.st.tactics).toEqual([]);
    const live = svc.sessions.get(1)!;
    live.st.tactics = [{ slot: 0, skill: 'skl_kiem_khi_tram', when: { kind: 'ready' } }];
    expect(send('dan_su').res?.ok).toBe(true);
    const st = store.states.get(1) as IdleCharState;
    expect(st.path).toBe('dan_su');
    expect(st.tactics).toEqual([]);
    expect(st.level).toBe(1);
    expect(svc.view(1)).toMatchObject({ path: 'dan_su', pathLocked: false });
    expect(send('loi_tu').res?.ok).toBe(true);
    expect(store.ledger.filter((l) => l.kind === 'path')).toHaveLength(2);
    // bắt đầu cày thì khóa
    expect(svc.handle(1, { t: IDLE_C.FARM_START, reqId: rid++, stage: 'ai_nk_1', tier: 1 }).res?.ok).toBe(true);
    expect(svc.view(1)).toMatchObject({ pathLocked: true });
    expect(send('the_tu').res).toMatchObject({ ok: false, err: 'path_locked' });
    expect((store.states.get(1) as IdleCharState).path).toBe('loi_tu');
  });

  it('khóa cả khi chỉ có tiền, Khoáng, cấp hoặc Kinh Mạch', () => {
    const cases: [string, (st: IdleCharState) => void][] = [
      ['linhThach', (st) => void (st.linhThach = 5)],
      ['ores', (st) => void (st.ores.kt_thanh_mach = 1)],
      ['level', (st) => void (st.level = 2)],
      ['km', (st) => void (st.km.cong = 1)],
      ['bossDone', (st) => void st.bossDone.push('ac_nk_1')],
    ];
    for (const [name, mut] of cases) {
      rid = 1;
      const { svc } = mk();
      svc.join(1);
      mut(svc.sessions.get(1)!.st);
      expect(svc.handle(1, { t: IDLE_C.PATH, reqId: rid++, path: 'the_tu' }).res, name).toMatchObject({ ok: false, err: 'path_locked' });
    }
  });
});

describe('thưởng mùa và bảng Tháp (server)', () => {
  it('sang mùa mới: vào hub chốt thưởng một lần (Linh Thạch + Khoáng), kỷ lục mùa về 0, toàn thời giữ', () => {
    rid = 1;
    const store = new MemoryIdleStore();
    let t = PVP_EPOCH + 1000;
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'test' });
    svc.join(1);
    const live = svc.sessions.get(1)!.st;
    live.level = 16;
    live.tower = { season: 0, floor: 23, allTime: 23 };
    t += PVP_SEASON_MS + 5;
    svc.leave(1);
    const j = svc.join(1);
    const r = towerSeasonReward(23);
    expect(r.linhThach).toBe(460);
    const after = store.states.get(1) as IdleCharState;
    expect(after.linhThach).toBe(r.linhThach);
    expect(after.ores.kt_huyen_thiet).toBe(r.ores);
    expect(after.tower).toEqual({ season: 1, floor: 0, allTime: 23 });
    expect(j.state.tower?.season).toBe(1);
    expect(svc.view(1)?.tower).toMatchObject({ seasonBest: 0, allTime: 23, settled: { season: 0, floor: 23, linhThach: 460 } });
    const kinds = store.ledger.filter((l) => l.kind === 'tower');
    expect(kinds).toHaveLength(1);
    // vào lại không chốt lần hai
    svc.leave(1);
    svc.join(1);
    expect((store.states.get(1) as IdleCharState).linhThach).toBe(r.linhThach);
    expect(store.ledger.filter((l) => l.kind === 'tower')).toHaveLength(1);
  });

  it('dưới ngưỡng thì không có thưởng nhưng mùa vẫn đặt lại', () => {
    expect(towerSeasonReward(4)).toEqual({ linhThach: 0, ores: 0 });
    expect(towerSeasonReward(50).ores).toBe(2 * 10 + 10);
  });

  it('bảng Tháp: hạng, tên, đánh dấu mình; không có nguồn thì rỗng', () => {
    rid = 1;
    const store = new MemoryIdleStore();
    const t = PVP_EPOCH + 1000;
    const rows = [
      { charId: 2, name: 'Mặc Tử Hàn', floor: 31 },
      { charId: 1, name: 'Lạc Thanh Vân', floor: 12 },
    ];
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'test', towerBoard: () => rows });
    svc.join(1);
    const out = svc.handle(1, { t: IDLE_C.TOWER_BOARD, reqId: rid++ });
    expect(out.res?.ok).toBe(true);
    expect(out.towerBoard).toEqual([
      { rank: 1, name: 'Mặc Tử Hàn', floor: 31, mine: false },
      { rank: 2, name: 'Lạc Thanh Vân', floor: 12, mine: true },
    ]);
    const bare = new IdleService({ store: new MemoryIdleStore(), data: IDLE_DATA, now: () => t, secret: 'test' });
    bare.join(1);
    expect(bare.handle(1, { t: IDLE_C.TOWER_BOARD, reqId: 1 }).towerBoard).toEqual([]);
  });
});

describe('hướng đặc biệt Tuyệt Thức Kiếm Tu (Lâm Thồn)', () => {
  it('cấp < 30 bị từ chối; đủ cấp nhận được, giữ tiến trình, về Pháp Lệnh mẫu, một chiều; nhận lại báo same_path', () => {
    const { svc, store } = mk();
    svc.join(1);
    const send = (path: string) => svc.handle(1, { t: IDLE_C.PATH, reqId: rid++, path });
    const st = () => store.states.get(1) as IdleCharState;
    expect(send('tuyet_thuc').res).toMatchObject({ ok: false, err: 'level' });
    const live = svc.sessions.get(1)!.st;
    live.level = 30;
    live.linhThach = 777;
    live.tactics = [{ slot: 0, skill: 'skl_kiem_khi_tram', when: { kind: 'ready' } }];
    expect(send('tuyet_thuc').res?.ok).toBe(true);
    expect(st()).toMatchObject({ path: 'tuyet_thuc', level: 30, linhThach: 777, tactics: [] });
    expect(send('tuyet_thuc').res).toMatchObject({ ok: false, err: 'same_path' });
    // một chiều: hướng thường vẫn khóa vì nhân vật không còn mới
    expect(send('the_tu').res).toMatchObject({ ok: false, err: 'path_locked' });
    // chạy được trận với hướng đặc biệt (build tham chiếu + nội tại + Pháp Lệnh mẫu)
    const farm = svc.handle(1, { t: IDLE_C.FARM_START, reqId: rid++, stage: 'ai_nk_1', tier: 1 });
    expect(farm.res?.ok).toBe(true);
  });
});
