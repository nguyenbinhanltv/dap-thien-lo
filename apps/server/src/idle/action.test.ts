// Chế độ chơi tay (action mode): mở trận/kết thúc trận do client báo, giới hạn chống gian lận, thưởng trong một commit có khóa token + sổ cái.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ACTION_BONUS,
  ACTION_GRACE_MS,
  ACTION_MAX_CYCLES,
  ACTION_PUMP_PAUSE_MS,
  ACTION_RUNS_PER_HOUR,
  hordeMinDurMs,
  hordeSchedule,
  hordeTotals,
  IDLE_C,
  isHordePlan,
  SEA_ALIVE_MAX,
  SEA_MAX_CYCLES,
  type HordePlan,
  type IdleActionMsg,
  type IdleCharState,
} from '@dtl/shared';
import { IDLE_DATA } from '@dtl/content/idle';
import { IdleService } from './service';
import { MemoryIdleStore } from './store';

process.env.DB_FILE = ':memory:';

function mk() {
  const store = new MemoryIdleStore();
  let t = 1_000_000;
  const svc = new IdleService({ store, data: IDLE_DATA, now: () => t, secret: 'test' });
  let req = 1;
  const send = (m: Record<string, unknown> & { t: string }) => svc.handle(1, { reqId: req++, ...m } as never);
  const start = (extra: Record<string, unknown> = {}) => send({ t: IDLE_C.ACTION_START, mode: 'farm', stage: 'ai_nk_1', tier: 1, ...extra });
  const startMsg = (o: ReturnType<typeof send>) => o.action as Extract<IdleActionMsg, { phase: 'start' }>;
  const finish = (token: string, c: Partial<{ won: boolean; kills: number; elites: number; bossKilled: boolean; durMs: number }>) =>
    send({ t: IDLE_C.ACTION_FINISH, token, won: false, kills: 0, elites: 0, bossKilled: false, durMs: 0, ...c });
  return { store, svc, send, start, startMsg, finish, advance: (ms: number) => (t += ms), now: () => t };
}

const st = (store: MemoryIdleStore): IdleCharState => store.states.get(1) as IdleCharState;

describe('IdleService: chế độ chơi tay', () => {
  it('mở trận cày: token + kế hoạch, đặt mục tiêu cày (thưởng offline), bơm cày idle nghỉ khi trận sống', () => {
    const h = mk();
    h.svc.join(1);
    const o = h.start();
    expect(o.res).toMatchObject({ ok: true });
    const a = h.startMsg(o);
    expect(a.phase).toBe('start');
    expect(a.token).toMatch(/^[0-9a-f]{32}$/);
    expect(a.plan.stage).toBe('ai_nk_1');
    expect(a.plan.waves.length).toBeGreaterThan(0);
    expect(a.minDurMs).toBeGreaterThan(8000);
    expect(st(h.store).farm).toMatchObject({ stage: 'ai_nk_1', tier: 1 });
    expect(h.svc.tick()).toHaveLength(0);
    h.advance(30_000);
    expect(h.svc.tick()).toHaveLength(0);
    // trận mở lần hai khi còn sống: từ chối
    expect(h.start().res).toMatchObject({ ok: false, err: 'run_live' });
  });

  it('kết thúc hợp lệ: thưởng ×1,1 ghi sổ cái bằng khóa action:<char>:<token>; token chỉ dùng một lần', () => {
    const h = mk();
    h.svc.join(1);
    const a = h.startMsg(h.start());
    const total = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0);
    const elites = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + (g.enemy.elite ? g.count : 0), 0), 0);
    // quá nhanh so với mức tối thiểu: giữ token, thử lại được
    h.advance(a.minDurMs);
    expect(h.finish(a.token, { won: true, kills: total, elites, durMs: a.minDurMs - 1 }).res).toMatchObject({ ok: false, err: 'run_fast' });
    // đồng hồ server chưa trôi đủ 0,9 × durMs
    expect(h.finish(a.token, { won: true, kills: total, elites, durMs: a.minDurMs * 2 }).res).toMatchObject({ ok: false, err: 'run_fast' });
    // đủ một chu kỳ cày idle thì trận thắng mới đẩy Tầng tốt nhất
    h.advance(200_000 - a.minDurMs);
    const o = h.finish(a.token, { won: true, kills: total, elites, durMs: a.minDurMs });
    expect(o.res).toMatchObject({ ok: true });
    const f = o.action as Extract<IdleActionMsg, { phase: 'finish' }>;
    expect(f.phase).toBe('finish');
    expect(f.reward?.linhThach).toBeGreaterThan(0);
    expect(st(h.store).best.ai_nk_1).toBe(1);
    const led = h.store.ledger.filter((l) => l.kind === 'action');
    expect(led).toHaveLength(1);
    expect(led[0]!.key).toBe(`action:1:${a.token}`);
    expect(led[0]!.delta.linhThach).toBeGreaterThan(0);
    expect(h.finish(a.token, { won: true, kills: total, elites, durMs: a.minDurMs }).res).toMatchObject({ ok: false, err: 'run_token' });
    // bơm cày idle nghỉ ACTION_PUMP_PAUSE_MS rồi chạy lại nếu client không mở trận mới
    expect(h.svc.tick()).toHaveLength(0);
    h.advance(ACTION_PUMP_PAUSE_MS + 1);
    expect(h.svc.tick()).toHaveLength(1);
  });

  it('kết quả vô lý bị từ chối và tiêu token; thua giữa chừng nhận thưởng theo tỉ lệ giết', () => {
    const h = mk();
    h.svc.join(1);
    for (const bad of [
      { kills: 9999 },
      { won: true, kills: 1 },
      { bossKilled: true, kills: 1 },
      { kills: 2, elites: 3 },
      { kills: 1, durMs: 10_000_000 },
    ]) {
      const a = h.startMsg(h.start());
      h.advance(60_000);
      expect(h.finish(a.token, { durMs: 20_000, ...bad }).res, JSON.stringify(bad)).toMatchObject({ ok: false, err: 'bad_msg' });
      expect(h.finish(a.token, { kills: 1, durMs: 20_000 }).res).toMatchObject({ ok: false, err: 'run_token' });
    }
    const lt0 = st(h.store).linhThach;
    const a = h.startMsg(h.start());
    h.advance(60_000);
    const total = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0);
    const o = h.finish(a.token, { won: false, kills: Math.floor(total / 2), durMs: 30_000 });
    expect(o.res).toMatchObject({ ok: true });
    expect(st(h.store).linhThach).toBeGreaterThanOrEqual(lt0);
    expect(st(h.store).best.ai_nk_1 ?? 0).toBe(0);
    expect(h.store.ledger.filter((l) => l.kind === 'action')).toHaveLength(1);
  });

  it('token lạ, trận hết hạn và trần số trận mỗi giờ', () => {
    const h = mk();
    h.svc.join(1);
    expect(h.finish('0'.repeat(32), { kills: 1, durMs: 20_000 }).res).toMatchObject({ ok: false, err: 'run_token' });
    const a = h.startMsg(h.start());
    expect(h.finish('f'.repeat(32), { kills: 1, durMs: 20_000 }).res).toMatchObject({ ok: false, err: 'run_token' });
    h.advance(a.plan.maxSec * 1000 + ACTION_GRACE_MS + 1);
    expect(h.finish(a.token, { kills: 1, durMs: 20_000 }).res).toMatchObject({ ok: false, err: 'run_token' });
    // đã hết hạn: mở trận mới được; bơm idle không còn bị chặn bởi trận chết
    let opened = 1;
    for (;;) {
      const o = h.start();
      if (!o.res?.ok) {
        expect(o.res).toMatchObject({ ok: false, err: 'run_cap' });
        break;
      }
      opened++;
      h.finish(h.startMsg(o).token, { kills: 9999 }); // tiêu token
      h.advance(1000);
    }
    expect(opened).toBe(ACTION_RUNS_PER_HOUR);
    h.advance(3_600_000);
    expect(h.start().res).toMatchObject({ ok: true });
  });

  it('Ải Chủ: điều kiện vào như thử Ải Chủ, giãn cách, thắng ghi đã hạ + thưởng đầu; không hạ lại được', () => {
    const h = mk();
    h.svc.join(1);
    expect(h.start({ mode: 'boss', tier: 10 }).res).toMatchObject({ ok: false, err: 'tier' });
    expect(h.start({ mode: 'boss', tier: 3 }).res).toMatchObject({ ok: false, err: 'locked' });
    expect(h.start({ mode: 'farm', tier: 5 }).res).toMatchObject({ ok: false, err: 'tier' });
    const s = h.svc.sessions.get(1)!;
    s.st.best.ai_nk_1 = 10;
    s.st.level = 12;
    const o = h.start({ mode: 'boss', tier: 10 });
    expect(o.res).toMatchObject({ ok: true });
    const a = h.startMsg(o);
    expect(a.plan.mode).toBe('boss');
    expect(a.plan.boss).toBeDefined();
    expect(h.start({ mode: 'boss', tier: 10 }).res).toMatchObject({ ok: false, err: 'run_live' });
    h.finish(a.token, { kills: 9999 }); // tiêu token
    expect(h.start({ mode: 'boss', tier: 10 }).res).toMatchObject({ ok: false, err: 'busy' });
    h.advance(20_000);
    const b = h.startMsg(h.start({ mode: 'boss', tier: 10 }));
    h.advance(20_000);
    expect(h.finish(b.token, { won: true, kills: 1, bossKilled: false, durMs: 15_000 }).res).toMatchObject({ ok: false, err: 'bad_msg' });
    h.advance(20_000);
    const c = h.startMsg(h.start({ mode: 'boss', tier: 10 }));
    h.advance(20_000);
    const lt0 = st(h.store).linhThach;
    const f = h.finish(c.token, { won: true, kills: 1, bossKilled: true, durMs: 15_000 });
    expect(f.res).toMatchObject({ ok: true });
    expect((f.action as Extract<IdleActionMsg, { phase: 'finish' }>).reward).not.toBeNull();
    expect(st(h.store).bossDone).toContain('ac_nk_1');
    expect(st(h.store).linhThach).toBeGreaterThan(lt0);
    h.advance(20_000);
    expect(h.start({ mode: 'boss', tier: 10 }).res).toMatchObject({ ok: false, err: 'boss_done' });
  });

  it('Ải Chủ có đan: đan tiêu ngay khi mở trận (bỏ dở/hết hạn không dùng lại được)', () => {
    const h = mk();
    h.svc.join(1);
    const s = h.svc.sessions.get(1)!;
    s.st.best.ai_nk_1 = 10;
    s.st.level = 12;
    expect(h.start({ mode: 'boss', tier: 10, pills: ['dan_manh_luc_1'] }).res).toMatchObject({ ok: false, err: 'no_pill' });
    s.st.bag = { ...s.st.bag, dan_manh_luc_1: 1 };
    const a = h.startMsg(h.start({ mode: 'boss', tier: 10, pills: ['dan_manh_luc_1'] }));
    expect(st(h.store).bag?.dan_manh_luc_1 ?? 0).toBe(0);
    // bỏ dở tới hết hạn: đan không quay lại, lần sau không có đan để dùng
    h.advance(a.plan.maxSec * 1000 + ACTION_GRACE_MS + 1);
    expect(h.start({ mode: 'boss', tier: 10, pills: ['dan_manh_luc_1'] }).res).toMatchObject({ ok: false, err: 'no_pill' });
  });

  it('thưởng cày có trần theo thời gian thực: báo xong sớm hơn một chu kỳ cày idle thì nhận phần tương ứng', () => {
    const full = mk();
    full.svc.join(1);
    const a = full.startMsg(full.start());
    const total = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0);
    const elites = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + (g.enemy.elite ? g.count : 0), 0), 0);
    full.advance(200_000);
    const lt0 = st(full.store).linhThach;
    full.finish(a.token, { won: true, kills: total, elites, durMs: a.minDurMs });
    const gotFull = st(full.store).linhThach - lt0;
    const fast = mk();
    fast.svc.join(1);
    const b = fast.startMsg(fast.start());
    fast.advance(b.minDurMs);
    const lt1 = st(fast.store).linhThach;
    fast.finish(b.token, { won: true, kills: total, elites, durMs: b.minDurMs });
    const gotFast = st(fast.store).linhThach - lt1;
    expect(gotFull).toBeGreaterThan(0);
    expect(gotFast).toBeLessThanOrEqual(gotFull);
    // thắng nhanh hơn một chu kỳ idle: không đẩy tiến độ (Tầng tốt nhất/Tự Đẩy Tầng/nhiệm vụ/Dược Liệu)
    expect(JSON.stringify(st(fast.store).best)).not.toBe(JSON.stringify(st(full.store).best));
    expect(st(fast.store).quest).not.toEqual(st(full.store).quest);
  });
});

describe('IdleService: Biển Quái (H5) — cùng idle.action.start/finish, server dựng kế hoạch bầy', () => {
  const hordeStart = (h: ReturnType<typeof mk>, extra: Record<string, unknown> = {}) => {
    const o = h.start({ horde: true, ...extra });
    expect(o.res).toMatchObject({ ok: true });
    const a = h.startMsg(o);
    expect(isHordePlan(a.plan)).toBe(true);
    return { a, p: a.plan as HordePlan, tot: hordeTotals(a.plan as HordePlan) };
  };

  it('server dựng kế hoạch bầy + bộ chiêu bầy từ dữ liệu; minDurMs theo lịch sinh (không theo công thức 12 quái); bản thấp kẹp 150', () => {
    const h = mk();
    h.svc.join(1);
    const { a, p, tot } = hordeStart(h);
    expect(p.horde.total).toBeGreaterThan(200);
    expect(p.horde.kit?.length ?? 0).toBeGreaterThan(0);
    expect(p.horde.aliveMax).toBe(SEA_ALIVE_MAX.desktop);
    expect(a.minDurMs).toBe(hordeMinDurMs(hordeSchedule(p), tot.total, tot.elites));
    expect(a.minDurMs).toBeGreaterThan(60_000);
    const run = h.svc.sessions.get(1)!.action!;
    expect(run.total).toBe(tot.total);
    expect(run.maxCycles).toBe(SEA_MAX_CYCLES);
    expect(run.sched).toBeDefined();
    // trận thường không có lịch bầy, giữ trần ACTION_MAX_CYCLES
    h.finish(a.token, { kills: 999_999 });
    h.advance(1000);
    const low = hordeStart(h, { low: true });
    expect(low.p.horde.aliveMax).toBe(SEA_ALIVE_MAX.low);
    h.finish(low.a.token, { kills: 999_999 });
    h.advance(1000);
    h.startMsg(h.start());
    expect(h.svc.sessions.get(1)!.action!.sched).toBeUndefined();
    expect(h.svc.sessions.get(1)!.action!.maxCycles).toBe(ACTION_MAX_CYCLES);
  });

  it('kẹp số giết theo hordeTotals, quá nhanh theo số giết, token một lần, khóa sổ cái action:<char>:<token>', () => {
    const h = mk();
    h.svc.join(1);
    const { a, p, tot } = hordeStart(h);
    const sched = hordeSchedule(p);
    // quá nhanh so với lịch sinh: giữ token
    h.advance(a.minDurMs + 1000);
    expect(h.finish(a.token, { won: true, kills: tot.total, elites: tot.elites, durMs: a.minDurMs - 1 }).res).toMatchObject({ ok: false, err: 'run_fast' });
    // thua sớm: thời lượng tối thiểu theo số đã giết — 1/3 bầy cần ít hơn cả trận nhưng vẫn không thể báo ngay
    const third = Math.floor(tot.total / 3);
    const need = hordeMinDurMs(sched, third, 0);
    expect(need).toBeLessThan(a.minDurMs);
    expect(h.finish(a.token, { won: false, kills: third, durMs: need - 1 }).res).toMatchObject({ ok: false, err: 'run_fast' });
    const o = h.finish(a.token, { won: false, kills: third, durMs: need });
    expect(o.res).toMatchObject({ ok: true });
    const led = h.store.ledger.filter((l) => l.kind === 'action');
    expect(led).toHaveLength(1);
    expect(led[0]!.key).toBe(`action:1:${a.token}`);
    expect(h.finish(a.token, { won: false, kills: third, durMs: need }).res).toMatchObject({ ok: false, err: 'run_token' });
    expect(h.store.ledger.filter((l) => l.kind === 'action')).toHaveLength(1);
    // vượt tổng bầy (hoặc tinh anh) → bad_msg, tiêu token
    h.advance(ACTION_PUMP_PAUSE_MS + 1);
    for (const bad of [{ kills: tot.total + 1, elites: tot.elites }, { kills: tot.total, elites: tot.elites + 1 }]) {
      const b = hordeStart(h).a;
      h.advance(b.minDurMs + 5000);
      expect(h.finish(b.token, { won: true, durMs: b.minDurMs, ...bad }).res, JSON.stringify(bad)).toMatchObject({ ok: false, err: 'bad_msg' });
      expect(h.finish(b.token, { won: true, kills: tot.total, elites: tot.elites, durMs: b.minDurMs }).res).toMatchObject({ ok: false, err: 'run_token' });
    }
  });

  it('thưởng có trần: trả theo thời gian server, tối đa SEA_MAX_CYCLES chu kỳ cày idle; không hơn trận thường cùng thời gian', () => {
    const gain = (horde: boolean, wait: (cycleMs: number) => number, cycleMs?: number) => {
      const h = mk();
      h.svc.join(1);
      const a = h.startMsg(h.start(horde ? { horde: true } : {}));
      const p = a.plan;
      const tot = horde
        ? hordeTotals(p as HordePlan)
        : { total: p.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0), elites: p.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + (g.enemy.elite ? g.count : 0), 0), 0) };
      const run = h.svc.sessions.get(1)!.action!;
      // Ải đầu có chu kỳ cày ~45 s nên SEA_MAX_CYCLES (5) không chạm trong maxSec; thu ngắn chu kỳ (hộp trắng) để kiểm trần
      if (cycleMs) run.cycleMs = cycleMs;
      const ms = wait(run.cycleMs);
      expect(ms).toBeLessThanOrEqual(p.maxSec * 1000);
      h.advance(ms);
      const lt0 = st(h.store).linhThach;
      expect(h.finish(a.token, { won: true, kills: tot.total, elites: tot.elites, durMs: Math.max(a.minDurMs, Math.floor(ms * 0.95)) }).res).toMatchObject({ ok: true });
      return { got: st(h.store).linhThach - lt0, cycleMs: run.cycleMs };
    };
    // cùng 100 s đồng hồ server: bầy và trận thường nhận như nhau (cùng thời gian ⇒ cùng số chu kỳ, trần thường ACTION_MAX_CYCLES chưa chạm)
    const h100 = gain(true, () => 100_000);
    const n100 = gain(false, () => 100_000);
    expect(h100.got).toBeGreaterThan(0);
    expect(Math.abs(h100.got - n100.got)).toBeLessThanOrEqual(Math.max(2, n100.got * 0.15));
    // để lâu hơn SEA_MAX_CYCLES chu kỳ: kẹp — chờ thêm không tăng
    // thưởng có phần ngẫu nhiên theo token (rng 'eco-action') nên so trung bình nhiều trận
    const avg = (f: () => { got: number }) => {
      let s = 0;
      for (let i = 0; i < 12; i++) s += f().got;
      return s / 12;
    };
    const aLong = avg(() => gain(true, (c) => c * SEA_MAX_CYCLES + 1000, 25_000));
    const aLonger = avg(() => gain(true, (c) => c * SEA_MAX_CYCLES + 30_000, 25_000));
    const aUnder = avg(() => gain(true, (c) => c * (SEA_MAX_CYCLES - 1), 25_000));
    expect(Math.abs(aLonger - aLong)).toBeLessThanOrEqual(aLong * 0.12);
    expect(aUnder).toBeLessThan(aLong * 0.9);
    expect(aUnder).toBeGreaterThan(0);
  });
});

/**
 * Thưởng mỗi GIỜ ĐỒNG HỒ SERVER (Linh Thạch + Tu Vi từ sổ cái `farm` + `action`) của một kịch bản client: cày idle thuần, hoặc chơi tay / Biển Quái
 * nối tiếp start → finish → (chờ `gapMs`) → start. Chờ quá `ACTION_PUMP_PAUSE_MS` thì vòng bơm cày idle chạy một trận (trả thưởng TRƯỚC cho cả chu kỳ phía sau)
 * rồi trận chơi tay mở ngay sau đó — đường rò cũ: hai khoản cùng trả cho một khoảng thời gian.
 */
function rewardPerHour(kind: 'idle' | 'manual' | 'horde', gapMs = 1000, hours = 1): number {
  const h = mk();
  h.svc.join(1);
  expect(h.send({ t: IDLE_C.FARM_START, stage: 'ai_nk_1', tier: 1 }).res).toMatchObject({ ok: true });
  // so cùng Ải/Tầng: tắt Tự Đẩy Tầng (cày idle tự lên Tầng thì thưởng/trận khác hẳn)
  expect(h.send({ t: IDLE_C.AUTO, on: false }).res).toMatchObject({ ok: true });
  const end = h.now() + hours * 3_600_000;
  let run: { token: string; finishAt: number; kills: number; elites: number; durMs: number } | null = null;
  let readyAt = h.now();
  while (h.now() < end) {
    h.svc.tick();
    if (kind !== 'idle') {
      if (run && h.now() >= run.finishAt) {
        expect(h.finish(run.token, { won: true, kills: run.kills, elites: run.elites, durMs: run.durMs }).res).toMatchObject({ ok: true });
        run = null;
        readyAt = h.now() + gapMs;
      }
      if (!run && h.now() >= readyAt) {
        const a = h.startMsg(h.start(kind === 'horde' ? { horde: true } : {}));
        const p = a.plan;
        const tot = isHordePlan(p)
          ? hordeTotals(p)
          : { total: p.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0), elites: p.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + (g.enemy.elite ? g.count : 0), 0), 0) };
        const cycleMs = h.svc.sessions.get(1)!.action!.cycleMs;
        // trận tay ~1,6 chu kỳ idle (đo 65–95 s với chu kỳ 37–50 s); Biển Quái dài hơn (lịch sinh)
        const durMs = Math.max(a.minDurMs, Math.round(cycleMs * 1.6));
        run = { token: a.token, finishAt: h.now() + durMs, kills: tot.total, elites: tot.elites, durMs };
      }
    }
    h.advance(500);
  }
  let got = 0;
  for (const c of h.store.ledger) if (c.kind === 'farm' || c.kind === 'action') got += (c.delta.linhThach ?? 0) + (c.delta.tuVi ?? 0);
  return got / hours;
}

describe('IdleService: thưởng chơi tay/Biển Quái mỗi giờ server không chồng với vòng bơm cày idle', () => {
  const idle = rewardPerHour('idle', 0, 2);
  for (const kind of ['manual', 'horde'] as const) {
    for (const gapMs of [1000, ACTION_PUMP_PAUSE_MS + 1000, 40_000]) {
      // Trước bản vá: nghỉ 16 s ≈ 1,48× (tay) / 1,45× (Biển Quái). Sai số làm tròn ngẫu nhiên của thưởng nhỏ (vài đơn vị/trận) ~±3%.
      it(`${kind}, nghỉ ${gapMs / 1000} s giữa hai trận: ≤ ACTION_BONUS × cày idle`, () => {
        const r = rewardPerHour(kind, gapMs, 2) / idle;
        expect(r).toBeLessThanOrEqual(ACTION_BONUS + 0.06);
        expect(r).toBeGreaterThan(0.75);
      });
    }
  }
  it('chuyển qua lại cày idle ↔ chơi tay: trận mở ngay sau trận cày idle không được trả lại phần chu kỳ cày đã trả trước', () => {
    const h = mk();
    h.svc.join(1);
    h.send({ t: IDLE_C.FARM_START, stage: 'ai_nk_1', tier: 1 });
    expect(h.svc.tick()).toHaveLength(1); // trận cày idle chạy và trả thưởng ngay cho chu kỳ [now, now + chu kỳ]
    const paidCycle = h.svc.sessions.get(1)!.nextBattleAt - h.now();
    const a = h.startMsg(h.start());
    const p = a.plan;
    const total = p.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0);
    const elites = p.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + (g.enemy.elite ? g.count : 0), 0), 0);
    // kết thúc trước khi chu kỳ cày đã trả hết: không nhận Tu Vi/Linh Thạch nào thêm
    const dur = Math.max(a.minDurMs, 1000);
    expect(dur).toBeLessThan(paidCycle);
    h.advance(dur);
    const before = h.store.ledger.length;
    expect(h.finish(a.token, { won: true, kills: total, elites, durMs: dur }).res).toMatchObject({ ok: true });
    const led = h.store.ledger.slice(before).filter((c) => c.kind === 'action');
    expect((led[0]?.delta.linhThach ?? 0) + (led[0]?.delta.tuVi ?? 0)).toBe(0);
  });

  it('trận thắng đủ một chu kỳ nhưng phần lớn đã được trận cày idle trả: không Nhật Khóa/Dược Liệu thêm, Tự Đẩy Tầng không tính thắng lẫn thua', () => {
    const h = mk();
    h.svc.join(1);
    h.send({ t: IDLE_C.FARM_START, stage: 'ai_nk_1', tier: 1 });
    expect(h.svc.tick()).toHaveLength(1);
    const s = h.svc.sessions.get(1)!;
    const a = h.startMsg(h.start());
    const run = s.action!;
    const p = a.plan;
    const total = p.waves.reduce((x, w) => x + w.groups.reduce((y, g) => y + g.count, 0), 0);
    const elites = p.waves.reduce((x, w) => x + w.groups.reduce((y, g) => y + (g.enemy.elite ? g.count : 0), 0), 0);
    expect(run.paidFrom).toBeGreaterThan(run.startedAt);
    // đủ một chu kỳ tính từ lúc mở trận, nhưng chưa đủ tính từ mốc đã trả
    const dur = Math.max(a.minDurMs, Math.ceil(run.cycleMs) + 500);
    expect(run.startedAt + dur - run.paidFrom).toBeLessThan(run.cycleMs);
    h.advance(dur);
    const pre = st(h.store);
    const quest = JSON.stringify(pre.quest);
    const bag = JSON.stringify(pre.bag ?? {});
    const auto = JSON.stringify(pre.auto ?? null);
    expect(h.finish(a.token, { won: true, kills: total, elites, durMs: dur }).res).toMatchObject({ ok: true });
    const post = st(h.store);
    expect(JSON.stringify(post.quest)).toBe(quest);
    expect(JSON.stringify(post.bag ?? {})).toBe(bag);
    expect(JSON.stringify(post.auto ?? null)).toBe(auto);
    expect(post.farm).toMatchObject({ stage: 'ai_nk_1', tier: 1 });
    expect(post.best.ai_nk_1 ?? 0).toBeGreaterThanOrEqual(1);
  });
});

describe('IdleService + SQLite: chơi tay ghi sổ cái đối soát được', () => {
  let openDb: typeof import('../db').openDb;
  let SqliteIdleStore: typeof import('./sqliteStore').SqliteIdleStore;
  let auditLedger: typeof import('../idledb/audit').auditLedger;
  beforeAll(async () => {
    ({ openDb } = await import('../db'));
    ({ SqliteIdleStore } = await import('./sqliteStore'));
    ({ auditLedger } = await import('../idledb/audit'));
  });

  it('thưởng trận chơi tay vào DB một lần (khóa token), sổ cái khớp số dư', () => {
    const { sqlite } = openDb(':memory:');
    const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name) VALUES (1, ?)').run('tay').lastInsertRowid);
    let t = Date.now();
    const svc = new IdleService({ store: new SqliteIdleStore(sqlite), data: IDLE_DATA, now: () => t, secret: 'test' });
    svc.join(id, 'kiem_tu');
    let req = 1;
    for (let i = 0; i < 3; i++) {
      const o = svc.handle(id, { t: IDLE_C.ACTION_START, reqId: req++, mode: 'farm', stage: 'ai_nk_1', tier: 1 });
      const a = o.action as Extract<IdleActionMsg, { phase: 'start' }>;
      const total = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + g.count, 0), 0);
      const elites = a.plan.waves.reduce((s, w) => s + w.groups.reduce((x, g) => x + (g.enemy.elite ? g.count : 0), 0), 0);
      t += a.minDurMs + 1000;
      const f = svc.handle(id, { t: IDLE_C.ACTION_FINISH, reqId: req++, token: a.token, won: true, kills: total, elites, bossKilled: false, durMs: a.minDurMs });
      expect(f.res).toMatchObject({ ok: true });
    }
    const gold = (sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(id) as { gold: number }).gold;
    expect(gold).toBeGreaterThan(0);
    const keys = sqlite.prepare("SELECT idem FROM ledger WHERE idem LIKE 'action:%'").all() as { idem: string }[];
    expect(keys).toHaveLength(3);
    expect(auditLedger(sqlite).problems).toEqual([]);
  });
});
