import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { allowSkillForTest } from './testkit';
import { DASH_IFRAME_MS, MS_DEAD, S } from '@dtl/shared';
import { groundAt } from '../testArena';

// E2-G: chiêu bậc 2–3 (Lạc Kiếm Quyết / Bất Động Kim Thân / Thanh Mộc Đan Kinh). Server áp sát thương tại hitAt như K-2.
process.env.DB_FILE = ':memory:';

type Sim = import('./sim').SandboxSim;
type Ent = import('./sim').PlayerEnt;
let SandboxSim: typeof import('./sim').SandboxSim;
let WorldState: typeof import('../state').WorldState;
let Character: typeof import('./character').Character;
let MONSTER: typeof import('@dtl/content').MONSTER;
let METHOD_SKILLS: typeof import('@dtl/content').METHOD_SKILLS;

beforeAll(async () => {
  ({ SandboxSim } = await import('./sim'));
  ({ WorldState } = await import('../state'));
  ({ Character } = await import('./character'));
  ({ MONSTER, METHOD_SKILLS } = await import('@dtl/content'));
});

const X = 2040;
const Z = 2040;
let nextAcc = 5000;

// Đồng hồ giả: `sim.tick` đọc Date.now(), các chiêu có độ trễ (hitAt nhiều mốc, kiếm đan, hồi dần) chạy theo đó.
afterEach(() => vi.useRealTimers());

function setup(method: string, level = 22) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_800_000_000_000);
  const sent: { type: string; msg: Record<string, unknown> }[] = [];
  const host = { broadcast: (type: string, msg: unknown) => sent.push({ type, msg: msg as Record<string, unknown> }) };
  const sim: Sim = new SandboxSim(new WorldState(), host as never, {
    levelId: 'test_arena',
    roomName: 'test',
    spawn: { x: X, z: Z },
    respawn: { x: X, z: Z },
    persistPosition: false,
  });
  sim.now = Date.now();
  const raw = sim.onSkill.bind(sim);
  // Xả đòn chờ `hitAt` ngay lúc bấm (như method.test.ts); các mốc sau của chiêu nhiều nhát chạy qua `sim.tick`.
  sim.onSkill = (pl: Ent, msg: unknown) => {
    // VS-2d: test cơ chế chiêu, không đi qua bước chọn nhánh công pháp.
    allowSkillForTest(pl.char, (msg as { id?: unknown } | null)?.id);
    raw(pl, msg);
    const st = pl.flow.pending;
    if (st) {
      st.at = sim.now;
      (sim as unknown as { resolvePending(p: Ent): void }).resolvePending(pl);
    }
  };
  const join = (name: string): Ent => {
    // Linh căn cố định: mặc định `Character.create` roll ngẫu nhiên, làm chỉ số lệch giữa hai nhân vật đem so trong cùng một phép thử.
    const char = Character.create(nextAcc++, name + nextAcc, null, 'kim');
    char.level = level;
    char.meta.method = method;
    char.recalc();
    char.hp = char.mhp;
    char.mp = char.mmp;
    const client = { sessionId: name + nextAcc, send: () => {} };
    const p = sim.addPlayer(client as never, char, true, 's' + nextAcc);
    p.move.x = X;
    p.move.z = Z;
    p.move.y = groundAt(X, Z);
    return p;
  };
  const p = join('a');
  const mon = (x = X + 6, z = Z, hp = 1_000_000) => {
    const m = sim.spawnMonster(MONSTER.get('mon_soi_xam')!, 10, x, z, null);
    m.s.hp = m.s.mhp = hp;
    return m;
  };
  const fresh = (e: Ent) => {
    e.gcdAt = 0;
    e.cds.clear();
    e.flow.lastDashAt = -1e9;
    e.char.mp = e.char.mmp;
    e.lastCombatAt = 0;
  };
  /** Đẩy đồng hồ sim qua `ms` rồi chạy các đòn trễ/tick. */
  const wait = (ms: number) => {
    for (let t = 0; t < ms; t += 50) {
      vi.setSystemTime(Date.now() + 50);
      sim.tick(50);
    }
  };
  const setVar = (skill: string, v: 'a' | 'b') => {
    p.char.meta.skillLv = { ...(p.char.meta.skillLv ?? {}), [skill]: 3 };
    p.char.meta.skillVar = { ...(p.char.meta.skillVar ?? {}), [skill]: v };
  };
  /** Đếm số lần `hitMonster` được gọi. */
  const countHits = () => {
    const box = { n: 0 };
    const o = sim as unknown as { hitMonster: (...a: unknown[]) => void };
    const orig = o.hitMonster.bind(sim);
    o.hitMonster = (...args: unknown[]) => {
      box.n++;
      orig(...args);
    };
    return box;
  };
  return { sim, sent, p, join, mon, fresh, wait, setVar, countHits };
}

const lost = (m: { s: { hp: number; mhp: number } }) => m.s.mhp - m.s.hp;

describe('E2-G: dữ liệu chiêu', () => {
  it('chiêu khóa bị server từ chối', () => {
    const { sim, p, mon, fresh } = setup('lac_kiem_quyet', 28);
    const m = mon();
    fresh(p);
    const sk = METHOD_SKILLS.find((x) => x.id === 'skl_phan_anh_kiem_anh') as { locked?: boolean };
    const was = sk.locked;
    sk.locked = true;
    sim.onSkill(p, { id: 'skl_phan_anh_kiem_anh', t: m.id });
    sk.locked = was;
    expect(lost(m)).toBe(0);
  });
  it('chưa đủ cấp thì không dùng được', () => {
    const { sim, p, mon, fresh } = setup('lac_kiem_quyet', 15);
    const m = mon();
    fresh(p);
    sim.onSkill(p, { id: 'skl_hoanh_kiem_pha_mach', t: m.id });
    expect(lost(m)).toBe(0);
  });
});

describe('E2-G: Lạc Kiếm Quyết', () => {
  it('Hoành Kiếm Phá Mạch trúng mọi quái trong vệt 12×3 m, không trúng quái ngoài vệt', () => {
    const { sim, p, mon, fresh } = setup('lac_kiem_quyet', 16);
    const a = mon(X + 5, Z);
    const b = mon(X + 10, Z + 1);
    const off = mon(X + 6, Z + 6);
    const far = mon(X + 14, Z);
    fresh(p);
    sim.onSkill(p, { id: 'skl_hoanh_kiem_pha_mach', t: a.id });
    expect(lost(a)).toBeGreaterThan(0);
    expect(lost(b)).toBeGreaterThan(0);
    expect(lost(off)).toBe(0);
    expect(lost(far)).toBe(0);
  });
  it('Cuồng Mạch (B) đánh hai đợt', () => {
    const { sim, p, mon, fresh, wait, setVar, countHits } = setup('lac_kiem_quyet', 16);
    setVar('skl_hoanh_kiem_pha_mach', 'b');
    const a = mon(X + 5, Z);
    fresh(p);
    const hits = countHits();
    sim.onSkill(p, { id: 'skl_hoanh_kiem_pha_mach', t: a.id });
    wait(500);
    expect(hits.n).toBe(2);
  });
  it('Kiếm Vũ Tam Điệp đánh ba nhát liền trong một lần bấm; B bốn nhát', () => {
    const { sim, p, mon, fresh, wait, setVar, countHits } = setup('lac_kiem_quyet', 18);
    const a = mon(X + 4, Z);
    fresh(p);
    const hits = countHits();
    sim.onSkill(p, { id: 'skl_kiem_vu_tam_diep', t: a.id });
    wait(700);
    expect(hits.n).toBe(3);
    setVar('skl_kiem_vu_tam_diep', 'b');
    fresh(p);
    hits.n = 0;
    sim.onSkill(p, { id: 'skl_kiem_vu_tam_diep', t: a.id });
    wait(700);
    expect(hits.n).toBe(4);
  });
  it('Kiếm Đan Bản Mệnh đâm quái gần nhất mỗi giây trong 10 giây, rồi tan', () => {
    const { sim, sent, p, mon, fresh, wait } = setup('lac_kiem_quyet', 20);
    const a = mon(X + 5, Z);
    fresh(p);
    sim.onSkill(p, { id: 'skl_kiem_dan_ban_menh' });
    wait(3100);
    const l3 = lost(a);
    expect(l3).toBeGreaterThan(0);
    wait(8000);
    const l11 = lost(a);
    wait(3000);
    expect(lost(a)).toBe(l11);
    expect(l11).toBeGreaterThan(l3);
    expect(sent.some((x) => x.type === S.FX && x.msg.t === 'kiemdan')).toBe(true);
  });
  it('Kiếm Đan B ưu tiên quái đã mang dấu ấn', () => {
    const { sim, p, mon, fresh, wait, setVar } = setup('lac_kiem_quyet', 20);
    setVar('skl_kiem_dan_ban_menh', 'b');
    const near = mon(X + 3, Z);
    const marked = mon(X + 9, Z);
    marked.marks.push({ id: 'truy_hon', sid: p.sid, n: 1, until: Date.now() + 60000 });
    fresh(p);
    sim.onSkill(p, { id: 'skl_kiem_dan_ban_menh' });
    wait(1100);
    expect(lost(marked)).toBeGreaterThan(0);
    expect(lost(near)).toBe(0);
  });
  it('Nghịch Kiếm Chuyển Phong lao xuyên 10 m, chém mọi quái sát đường; biến thức A về chỗ cũ', () => {
    const { sim, p, mon, fresh, setVar, wait } = setup('lac_kiem_quyet', 22);
    p.s.yaw = Math.PI / 2; // hướng +x
    const a = mon(X + 3, Z + 1);
    const b = mon(X + 8, Z - 1);
    const off = mon(X + 5, Z + 8);
    fresh(p);
    const x0 = p.move.x;
    sim.onSkill(p, { id: 'skl_nghich_kiem_chuyen_phong' });
    expect(p.move.x).toBeGreaterThan(x0 + 6);
    // S5: lướt cho khung bất tử ngắn (xuyên vòng cảnh báo).
    expect(p.dodgeUntil - sim.now).toBe(DASH_IFRAME_MS);
    expect(lost(a)).toBeGreaterThan(0);
    expect(lost(b)).toBeGreaterThan(0);
    expect(lost(off)).toBe(0);
    setVar('skl_nghich_kiem_chuyen_phong', 'a');
    p.move.x = x0;
    p.move.z = Z;
    wait(2000);
    fresh(p);
    sim.onSkill(p, { id: 'skl_nghich_kiem_chuyen_phong' });
    expect(Math.abs(p.move.x - x0)).toBeLessThan(0.01);
  });
});


describe('E2-G: Thanh Mộc Đan Kinh', () => {
  it('quái chết bởi vệt chém thì chuyển sang trạng thái chết', () => {
    const { sim, p, mon, fresh } = setup('lac_kiem_quyet', 16);
    const a = mon(X + 5, Z, 1);
    fresh(p);
    sim.onSkill(p, { id: 'skl_hoanh_kiem_pha_mach', t: a.id });
    expect(a.state).toBe(MS_DEAD);
  });
});

describe('E2-G: Tâm Ma (quái có chủ) — chiêu vùng chỉ chạm bóng của chính mình', () => {
  /** Bóng tâm ma của `owner` đặt tại (x, z). */
  const shadow = (m: { s: { hp: number; mhp: number }; owner: string }, owner: string) => {
    m.owner = owner;
    m.s.hp = m.s.mhp = 1_000_000;
  };
  it('vệt chém (Hoành Kiếm) trúng bóng của mình khi nhắm vào nó, bỏ qua bóng của người khác trong vệt', () => {
    const { sim, p, join, mon, fresh } = setup('lac_kiem_quyet', 16);
    const other = join('b');
    const mine = mon(X + 5, Z);
    const theirs = mon(X + 9, Z);
    shadow(mine, p.sid);
    shadow(theirs, other.sid);
    fresh(p);
    sim.onSkill(p, { id: 'skl_hoanh_kiem_pha_mach', t: mine.id });
    expect(lost(mine)).toBeGreaterThan(0);
    expect(lost(theirs)).toBe(0);
  });
  it('lướt xuyên (Nghịch Kiếm) chém bóng của mình, bỏ qua bóng của người khác', () => {
    const { sim, p, join, mon, fresh } = setup('lac_kiem_quyet', 22);
    p.s.yaw = Math.PI / 2;
    const other = join('b');
    const mine = mon(X + 3, Z);
    const theirs = mon(X + 6, Z);
    shadow(mine, p.sid);
    shadow(theirs, other.sid);
    fresh(p);
    sim.onSkill(p, { id: 'skl_nghich_kiem_chuyen_phong' });
    expect(lost(mine)).toBeGreaterThan(0);
    expect(lost(theirs)).toBe(0);
  });
});

describe('E2-G: hiệu ứng 4 món của bộ bậc 2 (E2-F) nối vào chiêu', () => {
  it('Hoành Kiếm: tầm và sát thương thêm theo hoanhKiemReach/Power', () => {
    const base = setup('lac_kiem_quyet', 16);
    const b = base.mon(X + 5, Z);
    const b2 = base.mon(X + 14.6, Z);
    base.fresh(base.p);
    base.sim.onSkill(base.p, { id: 'skl_hoanh_kiem_pha_mach', t: b.id });
    expect(lost(b2)).toBe(0);
    const set = setup('lac_kiem_quyet', 16);
    set.p.char.stats.setFx.hoanhKiemReach = 3;
    set.p.char.stats.setFx.hoanhKiemPower = 0.2;
    const a = set.mon(X + 5, Z);
    const a2 = set.mon(X + 14.6, Z);
    set.fresh(set.p);
    set.sim.onSkill(set.p, { id: 'skl_hoanh_kiem_pha_mach', t: a.id });
    expect(lost(a2)).toBeGreaterThan(0);
    expect(lost(a)).toBeGreaterThan(0);
  });
  it('bộ 4 món chỉ làm Kim Chung Trấn phản thêm: Kim Cương Bất Hoại không phản', () => {
    const { sim, p, mon, fresh } = setup('bat_dong_kim_than', 20);
    p.char.stats.setFx.kimChungReflect = 0.1;
    const m = mon(X + 2, Z);
    p.mth.charge = 100;
    fresh(p);
    sim.onSkill(p, { id: 'skl_kim_cuong_bat_hoai' });
    expect(p.mth.reflectUntil).toBe(0);
    const before = m.s.hp;
    sim.damagePlayer(p, 100, m.id);
    expect(m.s.hp).toBe(before);
  });
});

describe('E3-F: hiệu ứng 4 món của bộ bậc 3 nối vào chiêu', () => {
  it('Nghịch Kiếm Chuyển Phong hoàn nghichKiemRefund hồi chiêu khi hạ được mục tiêu, không hạ thì không hoàn', () => {
    const remain = (refund: number, hp: number) => {
      const { sim, p, mon, fresh } = setup('lac_kiem_quyet', 22);
      p.s.yaw = Math.PI / 2;
      p.char.stats.setFx.nghichKiemRefund = refund;
      mon(X + 3, Z, hp);
      fresh(p);
      sim.onSkill(p, { id: 'skl_nghich_kiem_chuyen_phong' });
      return (p.cds.get('skl_nghich_kiem_chuyen_phong') ?? 0) - sim.now;
    };
    const full = remain(0, 1);
    expect(full).toBeGreaterThan(1000);
    expect(remain(0.4, 1)).toBeCloseTo(full * 0.6, -1);
    expect(remain(0.4, 1_000_000)).toBeCloseTo(full, -1);
  });
});
