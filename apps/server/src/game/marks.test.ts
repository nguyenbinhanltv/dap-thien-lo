import { beforeAll, describe, expect, it } from 'vitest';
import { allowSkillForTest } from './testkit';
import { MS_DEAD, unpackMarks } from '@dtl/shared';
import { groundAt } from '../testArena';

// VS-2c: ấn trên mục tiêu. Server đặt, tiêu, tính thưởng và đồng bộ gói bit `mk`; client chỉ vẽ.
process.env.DB_FILE = ':memory:';

type Sim = import('./sim').SandboxSim;
type Ent = import('./sim').PlayerEnt;
type Mon = import('./entities').MonEnt;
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
let nextAcc = 9000;

function setup(level = 28) {
  const sim: Sim = new SandboxSim(new WorldState(), { broadcast: () => undefined } as never, {
    levelId: 'test_arena',
    roomName: 'test',
    spawn: { x: X, z: Z },
    respawn: { x: X, z: Z },
    persistPosition: false,
  });
  const raw0 = sim.onSkill.bind(sim);
  // VS-2d: test cơ chế chiêu, không đi qua bước chọn nhánh công pháp.
  const raw = (pl: Ent, msg: { id: string; t?: string }) => {
    allowSkillForTest(pl.char, msg.id);
    raw0(pl, msg);
  };
  const priv = sim as unknown as {
    resolvePending(p: Ent): void;
    tickMethods(): void;
    combat: { delayed: { at: number; fn: () => void }[]; liveRes(p: Ent): number };
    monSys: { killMonster(m: Mon): void };
  };
  /** Bấm rồi "xả" đòn chờ ngay (hiệu quả áp liền). */
  const use = (pl: Ent, id: string, t?: string) => {
    raw(pl, { id, t });
    const st = pl.flow.pending;
    if (st) {
      st.at = sim.now;
      priv.resolvePending(pl);
    }
  };
  const join = (method: string, x = X, z = Z): Ent => {
    const char = Character.create(nextAcc++, 'mk' + nextAcc);
    char.level = level;
    char.recalc();
    char.hp = char.mhp;
    char.mp = char.mmp;
    const p = sim.addPlayer({ sessionId: 'c' + nextAcc, send: () => undefined } as never, char, true, 's' + nextAcc);
    p.move.x = x;
    p.move.z = z;
    p.move.y = groundAt(x, z);
    sim.onMethod(p, { method });
    return p;
  };
  const mon = (x = X + 5, z = Z, id = 'mon_soi_xam') => {
    const m = sim.spawnMonster(MONSTER.get(id)!, 10, x, z, null);
    m.s.hp = m.s.mhp = 50_000_000;
    return m;
  };
  const fresh = (p: Ent) => {
    p.gcdAt = 0;
    p.cds.clear();
    p.flow.lastDashAt = -1e9;
    p.flow.opened.clear();
    p.char.mp = p.char.mmp;
    p.lastCombatAt = 0;
    p.skillCount = 0;
  };
  /** Chạy mọi việc hẹn giờ của chiêu (nhát bắn thêm...) như thể đã tới giờ. */
  const flush = (sec = 2) => {
    sim.now += sec * 1000;
    priv.tickMethods();
  };
  const names = (m: { s: { mk: number } }) => unpackMarks(m.s.mk).map((x) => `${x.id}:${x.n}`);
  return { sim, priv, join, mon, fresh, use, flush, names };
}

describe('Kiếm ấn và Truy hồn (Kiếm tu)', () => {
  it('Kiếm Khí Trảm khắc Kiếm ấn tới 3 tầng; gói bit đồng bộ theo', () => {
    const { join, mon, fresh, use, names } = setup();
    const p = join('lac_kiem_quyet');
    const m = mon();
    for (let i = 1; i <= 4; i++) {
      fresh(p);
      use(p, 'skl_kiem_khi_tram', m.id);
      expect(names(m)).toEqual([`kiem_an:${Math.min(3, i)}`]);
    }
  });
  it('phái khác dùng Kiếm Khí Trảm (chiêu chung) không khắc được Kiếm ấn', () => {
    const { join, mon, fresh, use } = setup();
    const p = join('bat_dong_kim_than');
    const m = mon();
    fresh(p);
    use(p, 'skl_kiem_khi_tram', m.id);
    expect(m.marks).toHaveLength(0);
    expect(m.s.mk).toBe(0);
  });
  it('Phi Kiếm Truy Hồn tiêu Kiếm ấn: mỗi tầng một nhát bắn thêm; đặt Truy hồn', () => {
    const { priv, join, mon, fresh, use, flush, names } = setup();
    const p = join('lac_kiem_quyet');
    const m = mon();
    for (let i = 0; i < 3; i++) {
      fresh(p);
      use(p, 'skl_kiem_khi_tram', m.id);
    }
    fresh(p);
    const before = priv.combat.delayed.length;
    use(p, 'skl_phi_kiem_truy_hon', m.id);
    expect(priv.combat.delayed.length - before).toBe(3);
    expect(names(m)).toEqual(['truy_hon:1']);
    const hp = m.s.hp;
    flush();
    expect(m.s.hp).toBeLessThan(hp);
    // Không còn ấn để tiêu: lần sau không có nhát thêm.
    fresh(p);
    const b2 = priv.combat.delayed.length;
    use(p, 'skl_phi_kiem_truy_hon', m.id);
    expect(priv.combat.delayed.length).toBe(b2);
  });
  it('Vạn Kiếm Quy Tông: kẻ mang 3 Kiếm ấn chịu nhiều hơn 60%, ấn bị tiêu', () => {
    const { join, mon, fresh, use, names } = setup();
    const p = join('lac_kiem_quyet');
    const a = mon(X + 5, Z);
    const b = mon(X + 5, Z + 3);
    let da = 0;
    let db = 0;
    for (let i = 0; i < 400; i++) {
      a.marks.length = 0;
      a.marks.push({ id: 'kiem_an', sid: p.sid, n: 3, until: p.gcdAt + 1e12 });
      fresh(p);
      p.mth.res = 0;
      p.mth.charge = 100;
      const ha = a.s.hp;
      const hb = b.s.hp;
      use(p, 'skl_van_kiem_quy_tong', a.id);
      da += ha - a.s.hp;
      db += hb - b.s.hp;
    }
    expect(da / db).toBeGreaterThan(1.45);
    expect(da / db).toBeLessThan(1.75);
    expect(names(a)).toEqual([]);
  });
  it('ấn hết hạn: tick quái dọn và gói bit về 0', () => {
    const { sim, join, mon, fresh, use } = setup();
    const p = join('lac_kiem_quyet');
    const m = mon();
    fresh(p);
    use(p, 'skl_kiem_khi_tram', m.id);
    expect(m.s.mk).not.toBe(0);
    // `tick` đặt lại giờ sim theo đồng hồ thật nên cho ấn hết hạn bằng cách lùi hạn của nó.
    m.marks[0]!.until = sim.now - 1;
    sim.tick(50);
    expect(m.s.mk).toBe(0);
    expect(m.marks).toHaveLength(0);
  });
  it('không đặt lên quái đang miễn sát thương hay bóng của người khác; quái chết thì hết ấn', () => {
    const { sim, priv, join, mon, fresh, use } = setup();
    const p = join('lac_kiem_quyet');
    const m = mon();
    m.evadeUntil = sim.now + 60_000;
    fresh(p);
    use(p, 'skl_kiem_khi_tram', m.id);
    expect(m.marks).toHaveLength(0);
    m.evadeUntil = 0;
    m.owner = 'nguoi-khac';
    fresh(p);
    use(p, 'skl_kiem_khi_tram', m.id);
    expect(m.marks).toHaveLength(0);
    m.owner = '';
    fresh(p);
    use(p, 'skl_kiem_khi_tram', m.id);
    expect(m.marks).toHaveLength(1);
    priv.monSys.killMonster(m);
    expect(m.state).toBe(MS_DEAD);
    expect(m.marks).toHaveLength(0);
    expect(m.s.mk).toBe(0);
  });
});


