/** Đạp Thiên Tháp giả cục bộ cho trang xem `?ui=idle&tower=<tầng>` (ảnh duyệt UI): KHÔNG phải kết quả thật, server mới quyết định ở game. */
import { PVP_EPOCH, PVP_SEASON_MS, TOWER_MAX_FLOOR, type IdleBattleMsg, type IdleViewState } from '@dtl/shared';
import type { IdleApi } from '../api';

/**
 * Gắn Tháp giả vào API cục bộ: `view().tower` có kỷ lục `best`, mùa còn vài ngày, `tower()` leo từng tầng (thắng tới tầng `best + 3`, sau đó thua)
 * để thấy nút Đánh Tầng, dòng kết quả, Kỷ lục mới và tháp trượt lên. Ghi đè `view`/`subscribe`/`tower` ngay trên `api`.
 */
export function withMockTower(api: IdleApi, now: () => number, best: number): void {
  const t0 = now();
  const st = { best: Math.max(0, Math.min(TOWER_MAX_FLOOR, Math.floor(best))), all: 0, next: 0, hp: 1 };
  st.all = st.best + 14;
  const subs = new Set<() => void>();
  const base = api.view.bind(api);
  const baseSub = api.subscribe.bind(api);
  let seen: { from: IdleViewState; to: IdleViewState } | null = null;
  let rev = 0;
  let seenRev = -1;
  api.view = () => {
    const from = base();
    if (seen && seen.from === from && seenRev === rev) return seen.to;
    const to: IdleViewState = {
      ...from,
      tower: {
        ...from.tower,
        season: 0,
        seasonEndsAt: Math.max(t0 + 5 * 86_400_000 + 3 * 3_600_000, PVP_EPOCH + PVP_SEASON_MS),
        seasonBest: st.best,
        allTime: Math.max(st.all, st.best),
        runNext: st.next,
      },
    };
    seen = { from, to };
    seenRev = rev;
    return to;
  };
  api.subscribe = (fn) => {
    subs.add(fn);
    const off = baseSub(fn);
    return () => {
      subs.delete(fn);
      off();
    };
  };
  const stop = st.best + 3;
  api.tower = (start) => {
    // lượt mới bắt đầu sát kỷ lục (chỉ để ảnh duyệt thấy Kỷ lục mới sau hai lần bấm; server thật leo từ tầng 1)
    const floor = start || st.next === 0 ? Math.max(1, st.best - 1) : st.next;
    if (start) st.hp = 1;
    const won = floor <= stop;
    st.hp = Math.max(0.05, st.hp - 0.07);
    const newBest = won && floor > st.best;
    if (newBest) st.best = floor;
    st.next = won && floor < TOWER_MAX_FLOOR ? floor + 1 : 0;
    rev++;
    for (const fn of subs) fn();
    const battle = {
      id: rev,
      kind: 'tower',
      stage: '',
      tier: floor,
      seed: 0,
      winner: won ? 'A' : 'B',
      tower: { floor, over: !won, newBest, hpFrac: won ? st.hp : 0 },
    } as unknown as IdleBattleMsg;
    return { ok: true, battle };
  };
}
