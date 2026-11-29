/** Luận Đạo Đài giả cục bộ cho trang xem `?ui=idle&tab=arena` và test: không server, trận là dữ liệu mẫu cố định (KHÔNG phải kết quả thật). */
import { PVP_DAILY_ATTEMPTS, PVP_EPOCH, PVP_SEASON_MS, pvpTier, type PvpBattleMsg, type PvpOpponent, type PvpView } from '@dtl/shared';
import type { ArenaApi } from './arenaApi';

export function mockOpponents(rating = 1000): PvpOpponent[] {
  const mk = (id: number, name: string, ghost: boolean, d: number, path = 'kiem_tu'): PvpOpponent => ({ id, name, level: 16 + (d > 0 ? 1 : 0), path, lc: 1200 + d, rating: rating + d, tier: pvpTier(rating + d), ghost });
  return [mk(7, 'Lạc Thanh Vân', false, 30), mk(9, 'Mặc Tử Hàn', false, -40, 'the_tu'), mk(-1, '', true, -100), mk(-2, '', true, -50, 'the_tu'), mk(-3, '', true, 0)];
}

export function createMockArena(now: () => number = Date.now, overrides: Partial<PvpView> = {}): ArenaApi {
  const t = now();
  let view: PvpView = {
    season: 0,
    seasonEndsAt: Math.max(t + 5 * 86_400_000, PVP_EPOCH + PVP_SEASON_MS),
    gate: { ok: true, minLevel: 16 },
    rating: 1000,
    tier: 'so',
    wins: 0,
    losses: 0,
    attemptsLeft: PVP_DAILY_ATTEMPTS,
    defense: { lockedUntil: t + 6 * 60_000, lc: 1234, ts: t - 60_000 },
    opponents: mockOpponents(),
    canRefreshAt: 0,
    claim: null,
    now: t,
    ...overrides,
  };
  let last: PvpBattleMsg | null = null;
  const subs = new Set<() => void>();
  const set = (v: PvpView): void => {
    view = v;
    subs.forEach((f) => f());
  };
  const ok = async () => ({ ok: true as const });
  return {
    view: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    battle: () => last,
    board: () => [
      { rank: 1, name: 'Lạc Thanh Vân', rating: 1112, tier: 'trung', wins: 6, losses: 1, mine: false },
      { rank: 2, name: 'Mặc Tử Hàn', rating: 1004, tier: 'so', wins: 3, losses: 3, mine: false },
    ],
    refreshState: ok,
    loadBoard: ok,
    setDefense: ok,
    list: ok,
    claim: async () => {
      set({ ...view, claim: null });
      return { ok: true };
    },
    async attack(opp) {
      const o = view.opponents.find((x) => x.id === opp);
      if (!o) return { ok: false, err: 'opponent' };
      if (view.attemptsLeft <= 0) return { ok: false, err: 'attempts' };
      const empty = { dmgDealtA: 0, dmgDealtB: 0, hpFracA: 0.5, hpFracB: 0, hpEndA: 0, mpEndA: 0, crits: 0, hits: 0, maxHit: 0, casts: {} };
      const round = (swapped: boolean) => ({ swapped, winner: 'A' as const, seconds: 3, stats: empty, entities: [{ idx: 0, id: 'a', team: 0 as const, row: 0 as const, hpMax: 100 }, { idx: 1, id: 'b', team: 1 as const, row: 0 as const, hpMax: 100 }], events: [{ t: 10, e: 'hit' as const, a: swapped ? 1 : 0, b: swapped ? 0 : 1, v: 100 }, { t: 30, e: 'death' as const, b: swapped ? 0 : 1 }, { t: 30, e: 'end' as const }] });
      const battle: PvpBattleMsg = {
        matchId: 'mock',
        rounds: [round(false), round(true)],
        won: true,
        ratingDelta: 12,
        rating: view.rating + 12,
        reward: { daoBai: o.ghost ? 0 : 3, linhThach: 0, ores: 0 },
        opp: { id: o.id, name: o.name, level: o.level, path: o.path, ghost: o.ghost, tier: o.tier },
        attemptsLeft: view.attemptsLeft - 1,
      };
      last = battle;
      set({ ...view, rating: battle.rating, tier: pvpTier(battle.rating), wins: view.wins + 1, attemptsLeft: battle.attemptsLeft });
      return { ok: true, battle };
    },
  };
}
