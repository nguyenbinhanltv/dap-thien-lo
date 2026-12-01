import { beforeAll, describe, expect, it } from 'vitest';
import { S, type MethodMsg } from '@dtl/shared';
import { groundAt } from '../testArena';

// VS-2a: tài nguyên riêng của công pháp (Kiếm ý / Huyết khí / Đan hỏa). Server tích, xả, rụng; client chỉ nhận số.
process.env.DB_FILE = ':memory:';

type Sim = import('./sim').SandboxSim;
type Ent = import('./sim').PlayerEnt;
let SandboxSim: typeof import('./sim').SandboxSim;
let WorldState: typeof import('../state').WorldState;
let Character: typeof import('./character').Character;
let MONSTER: typeof import('@dtl/content').MONSTER;

beforeAll(async () => {
  ({ SandboxSim } = await import('./sim'));
  ({ WorldState } = await import('../state'));
  ({ Character } = await import('./character'));
  ({ MONSTER } = await import('@dtl/content'));
});

const X = 2040;
const Z = 2040;
let nextAcc = 7000;

function setup(level = 10) {
  const sent: { to: string; type: string; msg: unknown }[] = [];
  const host = { broadcast: () => undefined };
  const sim: Sim = new SandboxSim(new WorldState(), host as never, {
    levelId: 'test_arena',
    roomName: 'test',
    spawn: { x: X, z: Z },
    respawn: { x: X, z: Z },
    persistPosition: false,
  });
  // Chiêu không niệm áp tại `hitAt`: test "xả" đòn chờ ngay lúc bấm (như method.test.ts).
  const raw = sim.onSkill.bind(sim);
  sim.onSkill = (pl: Ent, msg: unknown) => {
    raw(pl, msg);
    const st = pl.flow.pending;
    if (st) {
      st.at = sim.now;
      (sim as unknown as { resolvePending(p: Ent): void }).resolvePending(pl);
    }
  };
  const join = (name: string, method?: string, lv = level): Ent => {
    const char = Character.create(nextAcc++, name + nextAcc);
    char.level = lv;
    char.recalc();
    char.hp = char.mhp;
    char.mp = char.mmp;
    const client = { sessionId: name + nextAcc, send: (type: string, msg: unknown) => sent.push({ to: name, type, msg }) };
    const p = sim.addPlayer(client as never, char, true, 's' + nextAcc);
    p.move.x = X;
    p.move.z = Z;
    p.move.y = groundAt(X, Z);
    if (method) sim.onMethod(p, { method });
    return p;
  };
  const mon = (x = X + 6, z = Z) => {
    const m = sim.spawnMonster(MONSTER.get('mon_soi_xam')!, 10, x, z, null);
    m.s.hp = m.s.mhp = 1_000_000;
    return m;
  };
  const fresh = (e: Ent) => {
    e.gcdAt = 0;
    e.cds.clear();
    e.char.mp = e.char.mmp;
    e.lastCombatAt = 0;
    e.skillCount = 0;
  };
  const finishCast = (e: Ent) => (sim as unknown as { finishCast(p: Ent): void }).finishCast(e);
  const tickMethods = () => (sim as unknown as { tickMethods(): void }).tickMethods();
  const live = (e: Ent) => (sim as unknown as { combat: { liveRes(p: Ent): number } }).combat.liveRes(e);
  return { sim, sent, join, mon, fresh, finishCast, tickMethods, live };
}

describe('Kiếm ý (Lạc Kiếm Quyết)', () => {
  it('đòn thường trúng đích tích 1 ô; chiêu mở màn tích sẵn (Kiếm Khí Trảm 2 ô, Thiên Kiếm Vũ 1 ô một lần dù trúng nhiều quái)', () => {
    const { sim, join, mon, fresh } = setup();
    const p = join('a', 'lac_kiem_quyet');
    const m = mon();
    mon(X + 7, Z + 1);
    fresh(p);
    sim.onSkill(p, { id: 'skl_kiem_khi_tram', t: m.id });
    expect(p.mth.res).toBe(2);
    fresh(p);
    sim.onSkill(p, { id: 'skl_thien_kiem_vu', t: m.id });
    expect(p.mth.res).toBe(3);
    p.mth.res = 0;
    for (let i = 0; i < 3; i++) {
      fresh(p);
      sim.onSkill(p, { id: 'skl_phi_kiem', t: m.id });
    }
    expect(p.mth.res).toBe(3);
  });
  it('chiêu mở màn chỉ tích Kiếm ý cho Kiếm tu: Hộ pháp, Đan sư và người chưa chọn công pháp không được gì', () => {
    const { sim, join, mon, fresh } = setup();
    for (const method of ['bat_dong_kim_than', 'thanh_moc_dan_kinh', undefined]) {
      const p = join('o', method);
      const m = mon();
      for (const id of ['skl_kiem_khi_tram', 'skl_thien_kiem_vu']) {
        fresh(p);
        sim.onSkill(p, { id, t: m.id });
      }
      expect(p.mth.res, String(method)).toBe(0);
    }
  });
  it('Lôi Đình xả hết, sát thương tăng theo số ô đã xả', () => {
    const { sim, join, mon, fresh, finishCast } = setup();
    const p = join('a', 'lac_kiem_quyet');
    const cast = (res: number) => {
      const m = mon();
      p.mth.res = res;
      p.mth.resAt = sim.now;
      fresh(p);
      // Bỏ ngẫu nhiên của sát thương: lấy trung bình nhiều lần.
      let sum = 0;
      for (let i = 0; i < 300; i++) {
        p.mth.res = res;
        p.mth.resAt = sim.now;
        fresh(p);
        const hp = m.s.hp;
        sim.onSkill(p, { id: 'skl_loi_dinh_nhat_kiem', t: m.id });
        finishCast(p);
        sum += hp - m.s.hp;
        expect(p.mth.res).toBe(0);
      }
      return sum / 300;
    };
    const base = cast(0);
    const full = cast(5);
    // 5 ô × 15% = +75% (bạo kích lúc đầy ô làm lệch thêm một chút về phía trên).
    expect(full / base).toBeGreaterThan(1.6);
    expect(full / base).toBeLessThan(2.1);
  });
  it('rụng hết sau 10 giây không tích; tick dọn về 0 và báo client', () => {
    const { sim, join, mon, fresh, tickMethods, live } = setup();
    const p = join('a', 'lac_kiem_quyet');
    const m = mon();
    fresh(p);
    sim.onSkill(p, { id: 'skl_phi_kiem', t: m.id });
    expect(live(p)).toBe(1);
    sim.now += 9000;
    expect(live(p)).toBe(1);
    sim.now += 1500;
    expect(live(p)).toBe(0);
    p.mth.dirty = false;
    tickMethods();
    expect(p.mth.res).toBe(0);
    expect(p.mth.dirty).toBe(true);
  });
  it('chưa chọn công pháp thì không có tài nguyên', () => {
    const { sim, join, mon, fresh } = setup();
    const p = join('a');
    const m = mon();
    fresh(p);
    sim.onSkill(p, { id: 'skl_phi_kiem', t: m.id });
    expect(p.mth.res).toBe(0);
  });
});

describe('Huyết khí (Bất Động Kim Thân)', () => {
  it('đòn bị khiên đỡ hết không cho Huyết khí', () => {
    const { sim, join } = setup();
    const p = join('a', 'bat_dong_kim_than');
    p.shield = { amount: 1_000_000, until: sim.now + 60_000 };
    sim.damagePlayer(p, 500, 'mon_x');
    expect(p.mth.res).toBe(0);
  });
});


describe('đồng bộ', () => {
  it('tin `mth` mang `res` và `resAt`; đổi công pháp thì tài nguyên về 0', () => {
    const { sim, sent, join, mon, fresh } = setup();
    const p = join('a', 'lac_kiem_quyet');
    const m = mon();
    fresh(p);
    sim.onSkill(p, { id: 'skl_phi_kiem', t: m.id });
    const msg = p.mth.toMsg(p.char.meta, sim.now) satisfies MethodMsg;
    expect(msg.res).toBe(1);
    expect(msg.resAt).toBe(sim.now);
    p.mth.sentAt = 0;
    sim.tick(50);
    const last = sent.filter((s) => s.type === S.METHOD).at(-1)?.msg as MethodMsg;
    expect(last.res).toBe(1);
    p.mth.reset();
    expect(p.mth.res).toBe(0);
  });
});
