// Luận Đạo Đài (P6) trên DB thật (bộ nhớ): phòng thủ khóa, ghép + Phân Ảnh, trận đúng một transaction, lượt/ngày, phát lại, thưởng mùa, sổ cái.
import { beforeAll, describe, expect, it } from 'vitest';
import { PVP_C, PVP_DAILY_ATTEMPTS, PVP_DEFENSE_LOCK_MS, PVP_EPOCH, PVP_REFRESH_MS, PVP_SEASON_MS, newCharState, type IdleCharState, type PvpClientMsg } from '@dtl/shared';

process.env.DB_FILE = ':memory:';

let openDb: typeof import('../db').openDb;
let PvpService: typeof import('./pvp').PvpService;
let auditLedger: typeof import('../idledb/audit').auditLedger;

beforeAll(async () => {
  ({ openDb } = await import('../db'));
  ({ PvpService } = await import('./pvp'));
  ({ auditLedger } = await import('../idledb/audit'));
});

const T0 = PVP_EPOCH + 2 * 86_400_000 + 5 * 3600_000;

function setup(minLevel = 16) {
  const { sqlite } = openDb(':memory:');
  const levels = new Map<number, number>();
  let t = T0;
  const changed: number[] = [];
  const mk = (name: string, level = 16): number => {
    const id = Number(sqlite.prepare('INSERT INTO characters (account_id, name, level) VALUES ((SELECT COALESCE(MAX(account_id),0)+1 FROM characters), ?, ?)').run(name, level).lastInsertRowid);
    levels.set(id, level);
    return id;
  };
  const svc = new PvpService({
    sqlite,
    secret: 'test-secret',
    now: () => t,
    minLevel,
    loadState: (id): IdleCharState | null => (levels.has(id) ? { ...newCharState('kiem_tu', t), level: levels.get(id) as number } : null),
    onChanged: (id) => changed.push(id),
  });
  let rid = 0;
  const call = (id: number, t0: PvpClientMsg['t'], extra: Record<string, unknown> = {}) => svc.handle(id, { t: t0, reqId: ++rid, ...extra } as PvpClientMsg);
  return { sqlite, svc, mk, levels, call, changed, advance: (ms: number) => (t += ms), at: () => t, setRid: (n: number) => (rid = n) };
}

const mat = (s: ReturnType<typeof setup>['sqlite'], id: number, m: string): number => (s.prepare('SELECT qty FROM materials WHERE char_id = ? AND mat_id = ?').get(id, m) as { qty: number } | undefined)?.qty ?? 0;

describe('luận đạo: cổng và phòng thủ', () => {
  it('chưa đủ cấp thì bị chặn; đủ cấp có phòng thủ ngay khi xem', () => {
    const { call, mk } = setup();
    const low = mk('Thap', 5);
    expect(call(low, PVP_C.STATE).view?.gate.ok).toBe(false);
    expect(call(low, PVP_C.ATTACK, { opp: -1 }).res).toMatchObject({ ok: false, err: 'gate' });
    expect(call(low, PVP_C.DEFENSE).res).toMatchObject({ ok: false, err: 'gate' });
    const a = mk('A');
    const v = call(a, PVP_C.STATE).view!;
    expect(v.gate.ok).toBe(true);
    expect(v.defense).not.toBeNull();
    expect(v.rating).toBe(1000);
    expect(v.attemptsLeft).toBe(PVP_DAILY_ATTEMPTS);
  });

  it('cập nhật phòng thủ bị khóa 10 phút', () => {
    const { call, mk, advance } = setup();
    const a = mk('A');
    call(a, PVP_C.STATE);
    expect(call(a, PVP_C.DEFENSE).res).toMatchObject({ ok: false, err: 'locked' });
    advance(PVP_DEFENSE_LOCK_MS + 1);
    expect(call(a, PVP_C.DEFENSE).res.ok).toBe(true);
    expect(call(a, PVP_C.DEFENSE).res).toMatchObject({ ok: false, err: 'locked' });
  });
});

describe('luận đạo: ghép', () => {
  it('một mình: 5 Phân Ảnh gắn nhãn; có người khác thì người thật đứng trước', () => {
    const { call, mk } = setup();
    const a = mk('A');
    const o1 = call(a, PVP_C.STATE).view!.opponents;
    expect(o1).toHaveLength(5);
    expect(o1.every((o) => o.ghost && o.id < 0)).toBe(true);
    const b = mk('B');
    call(b, PVP_C.STATE);
    const o2 = call(a, PVP_C.STATE).view!.opponents;
    expect(o2).toHaveLength(5);
    expect(o2[0]).toMatchObject({ id: b, ghost: false, name: 'B' });
    expect(o2.filter((o) => o.ghost)).toHaveLength(4);
  });

  it('làm mới miễn phí 1 lần/giờ', () => {
    const { call, mk, advance } = setup();
    const a = mk('A');
    call(a, PVP_C.STATE);
    expect(call(a, PVP_C.LIST, { refresh: true }).res.ok).toBe(true);
    expect(call(a, PVP_C.LIST, { refresh: true }).res).toMatchObject({ ok: false, err: 'rate' });
    advance(PVP_REFRESH_MS + 1);
    expect(call(a, PVP_C.LIST, { refresh: true }).res.ok).toBe(true);
  });
});

describe('luận đạo: trận', () => {
  it('đánh Phân Ảnh: hai lượt, một dòng pvp_match, Đạo Vị khớp, bot không cho Đạo Bài, sổ cái xanh', () => {
    const { call, mk, sqlite, advance } = setup();
    const a = mk('A');
    call(a, PVP_C.STATE);
    advance(5000);
    const out = call(a, PVP_C.ATTACK, { opp: -3 });
    expect(out.res.ok).toBe(true);
    const b = out.battle!;
    expect(b.rounds).toHaveLength(2);
    expect(b.rounds.map((r) => r.swapped)).toEqual([false, true]);
    expect(b.rounds[0]!.events.length).toBeGreaterThan(3);
    expect(b.opp).toMatchObject({ id: -3, ghost: true });
    expect(b.reward.daoBai).toBe(0);
    expect(b.attemptsLeft).toBe(PVP_DAILY_ATTEMPTS - 1);
    const row = sqlite.prepare('SELECT * FROM pvp_match').all() as { attacker: number; defender: number; rating_delta: number; seed: number; winner: string }[];
    expect(row).toHaveLength(1);
    expect(row[0]).toMatchObject({ attacker: a, defender: -3, rating_delta: b.ratingDelta, winner: b.won ? 'attacker' : 'defender' });
    expect(b.rating).toBe(1000 + b.ratingDelta);
    expect(b.won ? b.ratingDelta > 0 : b.ratingDelta < 0).toBe(true);
    expect(out.view?.rating).toBe(b.rating);
    expect(auditLedger(sqlite).problems).toEqual([]);
  });

  it('người thật: phòng thủ nhận nửa Δ ngược dấu, người thắng có Đạo Bài, ledger ghi idem trận', () => {
    const { call, mk, sqlite, advance } = setup();
    const a = mk('A');
    const d = mk('D');
    call(d, PVP_C.STATE);
    call(a, PVP_C.STATE);
    advance(5000);
    const out = call(a, PVP_C.ATTACK, { opp: d });
    expect(out.res.ok).toBe(true);
    const b = out.battle!;
    const dr = (sqlite.prepare('SELECT rating FROM pvp_rating WHERE char_id = ?').get(d) as { rating: number }).rating;
    expect(dr - 1000).toBe(-Math.trunc(b.ratingDelta / 2));
    expect(mat(sqlite, a, 'dao_bai')).toBe(b.reward.daoBai);
    expect(b.reward.daoBai).toBeGreaterThan(0);
    const led = sqlite.prepare("SELECT idem FROM ledger WHERE char_id = ? AND reason = 'pvp'").all(a) as { idem: string }[];
    expect(led.some((l) => l.idem === `pvp:${b.matchId}:${a}`)).toBe(true);
    expect(auditLedger(sqlite).problems).toEqual([]);
  });

  it('chống gian lận: tự đánh mình, id lạ, người chưa có phòng thủ, giãn cách, hết lượt', () => {
    const { call, mk, advance } = setup();
    const a = mk('A');
    const ghostless = mk('G');
    call(a, PVP_C.STATE);
    expect(call(a, PVP_C.ATTACK, { opp: a }).res).toMatchObject({ ok: false, err: 'opponent' });
    expect(call(a, PVP_C.ATTACK, { opp: -9 }).res).toMatchObject({ ok: false, err: 'opponent' });
    expect(call(a, PVP_C.ATTACK, { opp: 987654 }).res).toMatchObject({ ok: false, err: 'opponent' });
    expect(call(a, PVP_C.ATTACK, { opp: ghostless }).res).toMatchObject({ ok: false, err: 'opponent' });
    expect(call(a, PVP_C.ATTACK, { opp: -1 }).res.ok).toBe(true);
    expect(call(a, PVP_C.ATTACK, { opp: -1 }).res).toMatchObject({ ok: false, err: 'busy' });
    for (let i = 1; i < PVP_DAILY_ATTEMPTS; i++) {
      advance(4000);
      expect(call(a, PVP_C.ATTACK, { opp: -2 }).res.ok).toBe(true);
    }
    advance(4000);
    expect(call(a, PVP_C.ATTACK, { opp: -2 }).res).toMatchObject({ ok: false, err: 'attempts' });
    advance(86_400_000);
    expect(call(a, PVP_C.ATTACK, { opp: -2 }).res.ok).toBe(true);
  });

  it('phát lại cùng reqId không chạy lại trận, không trừ lượt', () => {
    const { svc, mk, sqlite } = setup();
    const a = mk('A');
    svc.handle(a, { t: PVP_C.STATE, reqId: 1 });
    const m: PvpClientMsg = { t: PVP_C.ATTACK, reqId: 2, opp: -1 };
    const first = svc.handle(a, m);
    const again = svc.handle(a, m);
    expect(again).toBe(first);
    expect((sqlite.prepare("SELECT COUNT(*) AS n FROM pvp_match").get() as { n: number }).n).toBe(1);
    expect((sqlite.prepare('SELECT COUNT(*) AS n FROM pvp_match').get() as { n: number }).n).toBe(1);
  });

  it('cùng đầu vào cho cùng kết quả (xác định)', () => {
    const run = (): string => {
      const { call, mk, advance } = setup();
      const a = mk('A');
      call(a, PVP_C.STATE);
      advance(5000);
      const b = call(a, PVP_C.ATTACK, { opp: -4 }).battle!;
      return JSON.stringify([b.won, b.ratingDelta, b.rounds.map((r) => [r.winner, r.seconds, r.events.length])]);
    };
    expect(run()).toBe(run());
  });
});

describe('luận đạo: mùa', () => {
  it('bảng xếp hạng chỉ có người đã đánh; reset mềm sang mùa mới; thưởng mùa nhận đúng một lần', () => {
    const { call, mk, sqlite, advance, changed } = setup();
    const a = mk('A');
    call(a, PVP_C.STATE);
    for (let i = 0; i < 3; i++) {
      advance(4000);
      expect(call(a, PVP_C.ATTACK, { opp: -3 }).res.ok).toBe(true);
    }
    const board = call(a, PVP_C.BOARD).board!;
    expect(board).toHaveLength(1);
    expect(board[0]).toMatchObject({ rank: 1, name: 'A', mine: true });
    const endRating = (sqlite.prepare('SELECT rating FROM pvp_rating WHERE char_id = ?').get(a) as { rating: number }).rating;

    expect(call(a, PVP_C.CLAIM).res).toMatchObject({ ok: false, err: 'nothing' });
    advance(PVP_SEASON_MS);
    const v = call(a, PVP_C.STATE).view!;
    expect(v.season).toBe(1);
    expect(v.rating).toBe(1000 + Math.trunc((endRating - 1000) / 2));
    expect(v.claim).toMatchObject({ season: 0, rank: 1 });
    const goldBefore = (sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(a) as { gold: number }).gold;
    const c = call(a, PVP_C.CLAIM);
    expect(c.res.ok).toBe(true);
    expect(mat(sqlite, a, 'dao_bai')).toBeGreaterThanOrEqual(20);
    expect((sqlite.prepare('SELECT gold FROM characters WHERE id = ?').get(a) as { gold: number }).gold).toBeGreaterThan(goldBefore);
    expect(changed).toEqual([a]);
    expect(c.view?.claim).toBeNull();
    expect(call(a, PVP_C.CLAIM).res).toMatchObject({ ok: false, err: 'nothing' });
    expect(auditLedger(sqlite).problems).toEqual([]);
  });

  it('ít hơn 3 trận thì không có thưởng mùa', () => {
    const { call, mk, advance } = setup();
    const a = mk('A');
    call(a, PVP_C.STATE);
    advance(4000);
    call(a, PVP_C.ATTACK, { opp: -3 });
    advance(PVP_SEASON_MS);
    expect(call(a, PVP_C.STATE).view?.claim).toBeNull();
  });
});

describe('Phân Ảnh mang hình Lâm Thồn (model, 08/12)', () => {
  it('Phân Ảnh cuối mang model lam_thon khi cấp ≥ 30; mọi Phân Ảnh đều là Kiếm tu, build Lâm Thồn giống hệt Kiếm tu trừ model', async () => {
    const { ghostSnapshot } = await import('./pvp');
    const lo = newCharState('kiem_tu', 0);
    lo.level = 20;
    const hi = newCharState('kiem_tu', 0);
    hi.level = 32;
    expect(ghostSnapshot(lo, 4).model).toBeUndefined();
    const g = ghostSnapshot(hi, 4);
    expect(g).toMatchObject({ path: 'kiem_tu', model: 'lam_thon', build: { model: 'lam_thon', path: 'kiem_tu' } });
    expect('passive' in g.build).toBe(false);
    for (const k of [0, 1, 2, 3]) expect(ghostSnapshot(hi, k)).toMatchObject({ path: 'kiem_tu' });
    for (const k of [0, 1, 2, 3]) expect(ghostSnapshot(hi, k).model).toBeUndefined();
  });
});
