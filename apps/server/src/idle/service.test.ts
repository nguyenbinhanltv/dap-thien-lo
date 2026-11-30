import { describe, expect, it } from 'vitest';
import { IDLE_C, type IdleCharState } from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';
import { IdleService, BOSS_COOLDOWN_MS } from './service';
import { MemoryIdleStore } from './store';

function mk(extra: Partial<ConstructorParameters<typeof IdleService>[0]> = {}) {
  const store = new MemoryIdleStore();
  let t = 1_000_000;
  const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, ...extra });
  return { store, svc, advance: (ms: number) => (t += ms) };
}

describe('IdleService', () => {
  it('tạo trạng thái mới, hướng tu hợp lệ mới có tác dụng', () => {
    const { svc, store } = mk();
    const j = svc.join(1, 'the_tu');
    expect(j.created).toBe(true);
    expect(j.state.path).toBe('the_tu');
    expect(svc.join(2, 'hack').state.path).toBe('kiem_tu');
    expect(store.states.get(1)?.seq).toBe(0);
    const again = svc.join(1, 'kiem_tu');
    expect(again.created).toBe(false);
    expect(again.replaced).toBe(true);
    expect(again.state.path).toBe('the_tu');
  });

  it('cày: chỉ vào Ải/Tầng hợp lệ; tick chạy trận, thưởng đúng và ghi sổ cái', () => {
    const { svc, store, advance } = mk();
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_2', tier: 1 }).res).toEqual({ reqId: 1, ok: false, err: 'locked' });
    expect(svc.handle(1, { t: IDLE_C.FARM_START, reqId: 2, stage: 'ai_nk_1', tier: 5 }).res).toEqual({ reqId: 2, ok: false, err: 'tier' });
    expect(svc.handle(1, { t: IDLE_C.FARM_START, reqId: 3, stage: 'khong_co', tier: 1 }).res?.ok).toBe(false);
    const r = svc.handle(1, { t: IDLE_C.FARM_START, reqId: 4, stage: 'ai_nk_1', tier: 1 });
    expect(r.res?.ok).toBe(true);
    const out = svc.tick();
    expect(out).toHaveLength(1);
    const b = out[0]!.battle;
    expect(b.kind).toBe('farm');
    expect(b.events.length).toBeGreaterThan(5);
    expect(b.entities.length).toBeGreaterThan(1);
    expect(b.nextInSec).toBeGreaterThan(0);
    const st = store.states.get(1) as IdleCharState;
    if (b.winner === 'A') {
      expect(st.linhThach).toBeGreaterThan(0);
      expect(st.best.ai_nk_1).toBe(1);
      expect(b.reward?.linhThach).toBeGreaterThan(0);
    }
    expect(svc.tick()).toHaveLength(0);
    advance(((b.nextInSec ?? 0) + 1) * 1000);
    expect(svc.tick()).toHaveLength(1);
    expect(store.ledger.filter((l) => l.kind === 'farm')).toHaveLength(2);
    expect(new Set(store.ledger.map((l) => l.key)).size).toBe(store.ledger.length);
  });

  it('reqId trùng không áp hai lần (idempotent)', () => {
    const { svc, store } = mk();
    svc.join(1);
    const msg = { t: IDLE_C.FARM_START, reqId: 9, stage: 'ai_nk_1', tier: 1 } as const;
    const a = svc.handle(1, msg);
    const seq = store.states.get(1)?.seq;
    const b = svc.handle(1, msg);
    expect(b.res).toEqual(a.res);
    expect(store.states.get(1)?.seq).toBe(seq);
  });

  it('đổi/dừng/vào lại hub không bỏ qua giãn cách giữa các trận cày', () => {
    const { svc } = mk();
    svc.join(1);
    svc.handle(1, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
    expect(svc.tick()).toHaveLength(1);
    svc.handle(1, { t: IDLE_C.FARM_START, reqId: 2, stage: 'ai_nk_1', tier: 1 }); // cùng mục tiêu: không đổi gì
    svc.handle(1, { t: IDLE_C.FARM_STOP, reqId: 3 });
    svc.handle(1, { t: IDLE_C.FARM_START, reqId: 4, stage: 'ai_nk_1', tier: 1 });
    expect(svc.tick()).toHaveLength(0);
    svc.leave(1);
    svc.join(1);
    expect(svc.tick()).toHaveLength(0);
  });

  it('hạt RNG trộn bí mật server: hai server khác bí mật cho kết quả rèn/thưởng khác', () => {
    const run = (secret: string) => {
      const { svc, store } = mk({ secret });
      svc.join(1);
      for (const st of [svc.sessions.get(1)!.st, store.states.get(1)!]) {
        st.shards.dp_weapon_r0 = 3;
        st.ores.kt_thanh_mach = 1e6;
        st.linhThach = 1e6;
      }
      for (let i = 0; i < 20; i++) svc.handle(1, { t: IDLE_C.FORGE, reqId: i + 1, slot: 'weapon', count: 3 });
      return JSON.stringify(store.ledger.map((l) => l.delta));
    };
    expect(run('a')).toBe(run('a'));
    expect(run('a')).not.toBe(run('b'));
  });

  it('reqId nhảy quá xa lastReq bị từ chối, không khóa nhân vật', () => {
    const { svc } = mk();
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.KM, reqId: 2_000_000_000, line: 'cong' }).res).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(svc.handle(1, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 }).res?.ok).toBe(true);
  });

  it('dừng cày; dừng khi không cày bị từ chối', () => {
    const { svc } = mk();
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.FARM_STOP, reqId: 1 }).res).toEqual({ reqId: 1, ok: false, err: 'no_farm' });
    svc.handle(1, { t: IDLE_C.FARM_START, reqId: 2, stage: 'ai_nk_1', tier: 1 });
    expect(svc.handle(1, { t: IDLE_C.FARM_STOP, reqId: 3 }).res?.ok).toBe(true);
    expect(svc.tick()).toHaveLength(0);
  });

  it('rèn: chưa mở Đồ Phổ / thiếu nguyên liệu bị từ chối, đủ thì trừ đúng', () => {
    const { svc, store } = mk();
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.FORGE, reqId: 1, slot: 'weapon', count: 1 }).res).toEqual({ reqId: 1, ok: false, err: 'locked' });
    const s = svc.sessions.get(1)!;
    // mô phỏng đã cày: chỉnh phiên + store để thử đường rèn
    for (const st of [s.st, store.states.get(1)!]) st.shards.dp_weapon_r0 = 3;
    expect(svc.handle(1, { t: IDLE_C.FORGE, reqId: 2, slot: 'weapon', count: 1 }).res).toEqual({ reqId: 2, ok: false, err: 'ore' });
    for (const st of [s.st, store.states.get(1)!]) {
      st.ores.kt_thanh_mach = 1000;
      st.linhThach = 1000;
    }
    const r = svc.handle(1, { t: IDLE_C.FORGE, reqId: 3, slot: 'weapon', count: 2 });
    expect(r.res?.ok).toBe(true);
    const st = store.states.get(1)!;
    expect(st.ores.kt_thanh_mach).toBeLessThan(1000);
    expect(st.linhThach).toBeLessThan(1000);
    expect(store.ledger.at(-1)?.delta.forge).toBeGreaterThan(0);
  });

  it('Kinh Mạch: thiếu Linh Thạch bị từ chối', () => {
    const { svc } = mk();
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.KM, reqId: 1, line: 'cong' }).res).toEqual({ reqId: 1, ok: false, err: 'linh_thach' });
  });

  it('Pháp Lệnh: chỉ chiêu của hướng tu đã mở; ult đúng loại', () => {
    const { svc } = mk();
    svc.join(1, 'kiem_tu');
    svc.sessions.get(1)!.st.level = 20;
    const good = svc.handle(1, {
      t: IDLE_C.TACTICS,
      reqId: 1,
      tactics: [{ slot: 0, skill: 'skl_hoanh_kiem_pha_mach', when: { kind: 'ready' } }],
      ult: { skill: 'skl_van_kiem_quy_tong', when: { kind: 'ready' } },
    });
    expect(good.res?.ok).toBe(true);
    const bads = ['skl_kim_cuong_bat_hoai', 'skl_van_kiem_quy_tong', 'khong_co'];
    let id = 10;
    for (const skill of bads) expect(svc.handle(1, { t: IDLE_C.TACTICS, reqId: id++, tactics: [{ slot: 0, skill, when: { kind: 'ready' } }] }).res).toMatchObject({ ok: false, err: 'skill' });
    expect(svc.handle(1, { t: IDLE_C.TACTICS, reqId: id++, tactics: [], ult: { skill: 'skl_hoanh_kiem_pha_mach', when: { kind: 'ready' } } }).res).toMatchObject({ ok: false, err: 'skill' });
  });

  it('Ải Chủ: cần đã thắng tầng cuối; có giãn cách giữa các lần thử', () => {
    const { svc, advance, store } = mk();
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.BOSS, reqId: 1, stage: 'ai_nk_1', tier: 10 }).res).toMatchObject({ ok: false, err: 'tier' });
    expect(svc.handle(1, { t: IDLE_C.BOSS, reqId: 2, stage: 'ai_nk_1', tier: 3 }).res).toMatchObject({ ok: false, err: 'locked' });
    const s = svc.sessions.get(1)!;
    for (const st of [s.st, store.states.get(1)!]) {
      st.best.ai_nk_1 = 10;
      st.level = 5;
    }
    const a = svc.handle(1, { t: IDLE_C.BOSS, reqId: 3, stage: 'ai_nk_1', tier: 10 });
    expect(a.res?.ok).toBe(true);
    expect(a.battles).toHaveLength(1);
    expect(a.battles[0]!.kind).toBe('boss');
    expect(svc.handle(1, { t: IDLE_C.BOSS, reqId: 4, stage: 'ai_nk_1', tier: 10 }).res?.ok).toBe(false);
    advance(BOSS_COOLDOWN_MS + 1);
  });

  it('hạ Ải Chủ khi đang cày chính Ải đó: giữ Tầng cao nhất đã thắng, không rơi về Tầng 1', () => {
    const { svc, store } = mk();
    svc.join(1);
    const s = svc.sessions.get(1)!;
    for (const st of [s.st, store.states.get(1)!]) {
      st.best.ai_nk_1 = 14;
      st.level = 5;
      st.farm = { stage: 'ai_nk_1', tier: 1, batch: 0 };
      for (const it of Object.values(st.items)) Object.assign(it, { ilvl: 40, q: 4 });
    }
    const a = svc.handle(1, { t: IDLE_C.BOSS, reqId: 1, stage: 'ai_nk_1', tier: 10 });
    expect(a.battles[0]!.winner).toBe('A');
    expect((store.states.get(1) as IdleCharState).farm?.tier).toBe(14);
  });

  it('lệnh GM idle: tắt thì gm_off; bật thì đặt cấp/tiền/Khoáng/kỷ lục Tháp và ghi sổ cái', () => {
    const off = mk();
    off.svc.join(1);
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 1, cmd: 'gold', n: 5 }).res).toMatchObject({ ok: false, err: 'gm_off' });
    const store = new MemoryIdleStore();
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => 1_000_000, devGm: true });
    svc.join(1);
    let id = 1;
    const gm = (cmd: 'level' | 'gold' | 'ore' | 'tower', n: number, oid?: string) => svc.handle(1, { t: IDLE_C.GM, reqId: id++, cmd, n, ...(oid ? { id: oid } : {}) }).res;
    expect(gm('level', 30)?.ok).toBe(true);
    expect(gm('gold', 5000)?.ok).toBe(true);
    expect(gm('ore', 100, 'kt_thanh_mach')?.ok).toBe(true);
    expect(gm('ore', 1, 'khong_co')).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm('level', 99)).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm('tower', 20)?.ok).toBe(true);
    const st = store.states.get(1) as IdleCharState;
    expect(st.level).toBe(30);
    expect(st.linhThach).toBe(5000);
    expect(st.ores.kt_thanh_mach).toBe(100);
    expect(st.tower?.floor).toBe(20);
    expect(store.ledger.filter((l) => l.kind === 'gm').length).toBe(4);
  });

  it('lệnh GM stage/boss: nhảy Tầng và hạ Ải Chủ (chỉ khi devGm), sai id/Tầng thì bad_msg', () => {
    const off = mk();
    off.svc.join(1);
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 1, cmd: 'stage', n: 5, id: 'ai_nk_1' }).res).toMatchObject({ ok: false, err: 'gm_off' });
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 2, cmd: 'boss', n: 0, id: 'ac_nk_1' }).res).toMatchObject({ ok: false, err: 'gm_off' });
    const store = new MemoryIdleStore();
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => 1_000_000, devGm: true });
    svc.join(1);
    let id = 1;
    const gm = (cmd: 'stage' | 'boss', n: number, oid?: string) => svc.handle(1, { t: IDLE_C.GM, reqId: id++, cmd, n, ...(oid ? { id: oid } : {}) }).res;
    expect(gm('stage', 5, 'ai_khong_co')).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm('stage', 9999, 'ai_nk_1')).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm('stage', 5)).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm('stage', 5, 'ai_nk_1')?.ok).toBe(true);
    expect(gm('stage', 3, 'ai_nk_1')?.ok).toBe(true); // không hạ Tầng đã đạt
    expect((store.states.get(1) as IdleCharState).best.ai_nk_1).toBe(5);
    expect(gm('boss', 0, 'khong_co')).toMatchObject({ ok: false, err: 'bad_msg' });
    const boss = IDLE_DATA.bosses.find((b) => b.id === 'ac_nk_1')!;
    expect(gm('boss', 0, 'ac_nk_1')?.ok).toBe(true);
    const st = store.states.get(1) as IdleCharState;
    expect(st.bossDone).toContain('ac_nk_1');
    expect(st.best[boss.stage]).toBeGreaterThanOrEqual(boss.tier);
  });

  it('lệnh GM herb/friend: cấp Dược Liệu để nấu đan, tạo đạo hữu thử (chỉ khi devGm; sai id thì bad_msg)', () => {
    const off = mk();
    off.svc.join(1);
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 1, cmd: 'herb', n: 5 }).res).toMatchObject({ ok: false, err: 'gm_off' });
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 2, cmd: 'friend', n: 0, id: 'ban_thu' }).res).toMatchObject({ ok: false, err: 'gm_off' });
    const store = new MemoryIdleStore();
    const made: string[] = [];
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => 1_000_000, devGm: true, devFriend: (n) => (made.includes(n) ? false : !!made.push(n)) });
    svc.join(1);
    let id = 1;
    const gm = (cmd: 'herb' | 'friend', n: number, oid?: string) => svc.handle(1, { t: IDLE_C.GM, reqId: id++, cmd, n, ...(oid ? { id: oid } : {}) }).res;
    expect(gm('herb', 7)?.ok).toBe(true);
    expect(gm('herb', 3, 'hb_ngoc_tuy_chi')?.ok).toBe(true);
    expect(gm('herb', 1, 'khong_co')).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm('herb', 0)).toMatchObject({ ok: false, err: 'bad_msg' });
    const bag = (store.states.get(1) as IdleCharState).bag ?? {};
    expect(bag.hb_ngoc_tuy_chi).toBe(3);
    expect(Object.values(bag).reduce((a, b) => a + b, 0)).toBe(10);
    expect(gm('friend', 0, 'ban_thu')?.ok).toBe(true);
    expect(gm('friend', 0, 'ban_thu')).toMatchObject({ ok: false, err: 'bad_msg' }); // trùng tên
    expect(gm('friend', 0)).toMatchObject({ ok: false, err: 'bad_msg' });
  });

  it('tick có ngân sách thời gian: 100 phiên đến hạn cùng lúc không dồn vào một nhịp, không phiên nào đói', () => {
    const { svc, advance } = mk();
    let fake = 0;
    svc.clock = () => fake;
    const N = 100;
    for (let i = 1; i <= N; i++) {
      svc.join(i);
      svc.handle(i, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
    }
    // mô phỏng mỗi trận tốn 3 ms: đồng hồ giả nhích mỗi lần `runFarm` gọi `apply`... đo bằng số trận chạy trong nhịp
    const orig = (svc as unknown as { runFarm: (s: unknown, n: number) => unknown }).runFarm.bind(svc);
    (svc as unknown as { runFarm: (s: unknown, n: number) => unknown }).runFarm = (s, n) => {
      fake += 3;
      return orig(s, n);
    };
    const seen = new Set<number>();
    let worst = 0;
    for (let k = 0; k < 400 && seen.size < N; k++) {
      advance(500);
      fake = 0;
      const out = svc.tick(8);
      worst = Math.max(worst, out.length);
      for (const o of out) seen.add(o.charId);
    }
    expect(worst).toBeLessThanOrEqual(3); // 8 ms ÷ 3 ms/trận: không quá 3 trận mỗi nhịp
    expect(seen.size).toBe(N); // trễ nhưng không bỏ ai
  });

  it('lệnh GM shard: cấp mảnh Linh Bạn (chỉ devGm, id phải là mẫu lb_*)', () => {
    const off = mk();
    off.svc.join(1);
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 1, cmd: 'shard', n: 3, id: 'lb_da_dang_linh' }).res).toMatchObject({ ok: false, err: 'gm_off' });
    const store = new MemoryIdleStore();
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => 1_000_000, devGm: true });
    svc.join(1);
    let id = 1;
    const gm = (n: number, oid?: string) => svc.handle(1, { t: IDLE_C.GM, reqId: id++, cmd: 'shard', n, ...(oid ? { id: oid } : {}) }).res;
    expect(gm(3, 'lb_da_dang_linh')?.ok).toBe(true);
    expect(gm(2, 'lb_da_dang_linh')?.ok).toBe(true);
    expect(gm(1, 'khong_co')).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm(1)).toMatchObject({ ok: false, err: 'bad_msg' });
    expect(gm(0, 'lb_da_dang_linh')).toMatchObject({ ok: false, err: 'bad_msg' });
    expect((store.states.get(1) as IdleCharState).bag?.lb_da_dang_linh).toBe(5);
  });

  it('lệnh GM tinvat: cấp Tín Vật để thử Tặng Lễ (chỉ devGm, n ≥ 1)', () => {
    const off = mk();
    off.svc.join(1);
    expect(off.svc.handle(1, { t: IDLE_C.GM, reqId: 1, cmd: 'tinvat', n: 3 }).res).toMatchObject({ ok: false, err: 'gm_off' });
    const store = new MemoryIdleStore();
    const svc = new IdleService({ store, data: IDLE_DATA, now: () => 1_000_000, devGm: true });
    svc.join(1);
    expect(svc.handle(1, { t: IDLE_C.GM, reqId: 1, cmd: 'tinvat', n: 4 }).res?.ok).toBe(true);
    expect(svc.handle(1, { t: IDLE_C.GM, reqId: 2, cmd: 'tinvat', n: 0 }).res).toMatchObject({ ok: false, err: 'bad_msg' });
    expect((store.states.get(1) as IdleCharState).bag?.tin_vat).toBe(4);
  });

  it('commit lệch seq (phiên khác ghi trước) hủy phiên, không áp thưởng', () => {
    const { svc, store } = mk();
    svc.join(1);
    svc.handle(1, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
    store.states.get(1)!.seq += 5;
    expect(svc.tick()).toHaveLength(0);
    expect(svc.sessions.has(1)).toBe(false);
  });

  it('thu hoạch offline do phụ thuộc cung cấp được gọi khi vào lại', () => {
    let called = 0;
    const { svc, store } = mk({
      settleOffline: (st) => {
        called++;
        st.tuVi += 50;
        return { summary: { tuVi: 50 } };
      },
    });
    svc.join(1);
    svc.leave(1);
    expect(called).toBe(0);
    const j = svc.join(1);
    expect(called).toBe(1);
    expect(j.state.tuVi).toBe(50);
    expect(store.ledger.some((l) => l.kind === 'offline')).toBe(true);
  });

  it('tải: 20 người cày, mỗi trận < 50 ms trung bình', () => {
    const { svc, advance } = mk();
    for (let c = 1; c <= 20; c++) {
      svc.join(c);
      svc.handle(c, { t: IDLE_C.FARM_START, reqId: 1, stage: 'ai_nk_1', tier: 1 });
    }
    const t0 = performance.now();
    let n = 0;
    for (let i = 0; i < 3; i++) {
      n += svc.tick(Infinity).length; // không ngân sách: đo giá thành từng trận
      advance(60_000);
    }
    expect(n).toBeGreaterThanOrEqual(40);
    expect((performance.now() - t0) / n).toBeLessThan(50);
    expect(svc.stats().battles).toBe(n);
  });
});
