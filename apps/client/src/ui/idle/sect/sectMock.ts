/**
 * Tông Môn Ải Chủ giả cục bộ cho trang xem `?ui=idle&tab=arena&sect=1|claim|spent` và `?idle=mock` (ảnh duyệt UI, vòng #C40): KHÔNG phải kết quả
 * thật, server (`apps/server/src/idle/sect.ts`) mới quyết định ở game. Hình dữ liệu y như giao thức `@dtl/shared` (`SectView`, `SectBoardRow`,
 * `SectBattleMsg`) và các phép tính gọi đúng hàm shared server dùng (`sectBossOfWeek`, `sectWeekEnd`, `sectTargetMilli`, `sectMilli`, `pillsValid`);
 * lỗi `gate / no_pill / attempts / done / nothing` theo cùng điều kiện. Không mô phỏng trận (điểm lượt bốc bằng RNG có hạt), không trừ đan, không
 * cộng thưởng vào save (bộ nhớ, không sổ cái), không giãn `SECT_GAP_MS`.
 */
import {
  SECT_BOARD_SIZE,
  SECT_DAILY_ATTEMPTS,
  SECT_KILL_MIN_ATTEMPTS,
  SECT_MIN_LEVEL,
  SECT_WEEK_MIN_ATTEMPTS,
  hashSeed,
  makeRng,
  pillsValid,
  sectBossOfWeek,
  sectMilli,
  sectTargetMilli,
  sectWeekEnd,
  sectWeekOf,
  sectWeekReward,
  type SectBattleMsg,
  type SectBoardRow,
  type SectView,
} from '@dtl/shared';
import type { SyncIdleApi } from '../api';
import type { SectApi, SectResult } from './sectApi';

/** `run` = tuần đang đánh (còn 2 lượt); `claim` = boss đã hạ + thưởng tuần trước chờ nhận; `spent` = hết lượt hôm nay, Nhật Ải Chủ đã đánh. */
export type SectMockKind = 'run' | 'claim' | 'spent';
export const sectMockKind = (q: string | null): SectMockKind | null => (q === '1' || q === 'run' ? 'run' : q === 'claim' || q === 'spent' ? q : null);

interface Fellow {
  name: string;
  score: number;
  attempts: number;
}
/** Đạo hữu mẫu (đạo hiệu người chơi, dữ liệu mẫu như `arenaMock`). */
const FELLOWS: readonly Fellow[] = [
  { name: 'Lạc Thanh Vân', score: 212, attempts: 9 },
  { name: 'Mặc Tử Hàn', score: 168, attempts: 8 },
  { name: 'Tô Vãn Ca', score: 121, attempts: 6 },
  { name: 'Ngô Phong Hàn', score: 77, attempts: 5 },
  { name: 'Diệp Tri Thu', score: 52, attempts: 3 },
  { name: 'Cố Tịch Dao', score: 31, attempts: 2 },
  { name: 'Liễu Bạch Y', score: 12, attempts: 1 },
];
const MY_NAME = 'Bạch Vân Khách';
const N_ACTIVE = 8;

export function createMockSect(api: Pick<SyncIdleApi, 'view'>, now: () => number, kind: SectMockKind = 'run'): SectApi {
  const t0 = now();
  const week = sectWeekOf(t0);
  const target = sectTargetMilli(N_ACTIVE);
  const others = FELLOWS.map((f) => ({ ...f }));
  const me = { score: kind === 'run' ? 84 : 138, attempts: kind === 'run' ? 4 : 7, killClaimed: false };
  let total = kind === 'claim' ? target + 46 : Math.round(target * 0.62);
  let attemptsLeft = kind === 'spent' ? 0 : Math.min(SECT_DAILY_ATTEMPTS, kind === 'claim' ? 1 : 2);
  let dayDone = kind === 'spent';
  let weekClaim: SectView['weekClaim'] = kind === 'claim' ? { week: week - 1, rank: 2 } : null;
  let n = 0;
  let view: SectView | null = null;
  let last: SectBattleMsg | null = null;
  let board: SectBoardRow[] = [];
  const subs = new Set<() => void>();
  const notify = (): void => subs.forEach((f) => f());

  const ranked = (): (Fellow & { mine: boolean })[] =>
    [...others.map((o) => ({ ...o, mine: false })), ...(me.attempts > 0 ? [{ name: MY_NAME, score: me.score, attempts: me.attempts, mine: true }] : [])].sort((a, b) => b.score - a.score || Number(b.mine) - Number(a.mine));
  /** Như `rankOf` của server: số người điểm cao hơn + 1 (hòa xếp mình trước), 0 nếu chưa có điểm. */
  const myRank = (): number => (me.score <= 0 ? 0 : others.filter((o) => o.score > me.score).length + 1);
  const build = (): SectView => {
    const gateOk = api.view().level >= SECT_MIN_LEVEL;
    return {
      week,
      boss: sectBossOfWeek(week),
      weekEndsAt: sectWeekEnd(week),
      total,
      target,
      nActive: N_ACTIVE,
      attemptsLeft,
      myScore: me.score,
      myAttempts: me.attempts,
      myRank: myRank(),
      killReady: total >= target && me.attempts >= SECT_KILL_MIN_ATTEMPTS && !me.killClaimed,
      killClaimed: me.killClaimed,
      weekClaim,
      dayDone,
      gate: { ok: gateOk, minLevel: SECT_MIN_LEVEL },
      now: now(),
    };
  };
  const refresh = (): void => {
    view = build();
    notify();
  };
  const ok = (): SectResult => ({ ok: true });

  const fight = (day: boolean, pills?: string[]): SectResult<{ battle: SectBattleMsg }> => {
    const v = api.view();
    if (v.level < SECT_MIN_LEVEL) return { ok: false, err: 'gate' };
    if (pillsValid({ bag: v.bag ?? {} }, pills) !== 'ok') return { ok: false, err: 'no_pill' };
    if (!day && attemptsLeft <= 0) return { ok: false, err: 'attempts' };
    if (day && dayDone) return { ok: false, err: 'done' };
    n++;
    const rng = makeRng(hashSeed('sect-mock', day ? 'day' : 'sect', week, n));
    // Tông Môn: người đánh tham chiếu gây ≈ 4% máu boss (`SECT_F_REF`); Nhật Ải Chủ máu thấp nên thường hạ được.
    const f = day ? Math.min(1, 0.72 + rng() * 0.5) : 0.03 + rng() * 0.025;
    const score = sectMilli(f);
    let echo: string[] = [];
    if (!day) {
      echo = others.slice(0, 3).map((o) => o.name);
      attemptsLeft--;
      me.score += score;
      me.attempts++;
      total += score;
    } else dayDone = true;
    last = { kind: day ? 'day' : 'sect', boss: sectBossOfWeek(week), seed: n, winner: f >= 1 ? 'A' : 'timeout', seconds: 30, f, score, stats: null, entities: [], events: [], echo };
    refresh();
    return { ok: true, battle: last };
  };

  view = build();
  return {
    view: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    battle: () => last,
    board: () => board,
    refreshState: async () => (refresh(), ok()),
    loadBoard: async () => {
      board = ranked()
        .slice(0, SECT_BOARD_SIZE)
        .map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, attempts: r.attempts, mine: r.mine }));
      notify();
      return ok();
    },
    hit: async (pills) => fight(false, pills),
    dayHit: async (pills) => fight(true, pills),
    claim: async (what) => {
      if (what === 'kill') {
        if (total < target || me.attempts < SECT_KILL_MIN_ATTEMPTS || me.killClaimed) return { ok: false, err: 'nothing' };
        me.killClaimed = true;
      } else {
        if (!weekClaim || !sectWeekReward(weekClaim.rank, N_ACTIVE, SECT_WEEK_MIN_ATTEMPTS)) return { ok: false, err: 'nothing' };
        weekClaim = null;
      }
      refresh();
      return ok();
    },
  };
}
