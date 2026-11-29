// Nguồn trận từ server thật cho sân khấu idle: đổi `IdleBattleMsg` (nhật ký + danh sách thực thể do server gửi) thành `IdleRun`
// để `ReplayPlayer` phát lại, và chờ trận kế từ `IdleApi.subscribe`. Client KHÔNG tính kết quả: chỉ dựng cấu hình trình diễn từ dữ liệu server.
import type { IdleBattleMsg, IdleBattleResult } from '@dtl/shared';
import type { IdleRun } from './mock';
import type { ReplayConfig } from './replay';

/** Dựng `IdleRun` từ tin trận của server. */
export function runFromBattle(m: IdleBattleMsg, label?: string): IdleRun {
  const hpById: Record<string, number> = {};
  const bossIds = new Set<string>();
  const ultIds = new Set<string>();
  let hpA = 1;
  for (const e of m.entities) {
    if (e.team === 0) {
      if (e.idx === 0) hpA = e.hpMax;
    } else {
      hpById[e.id] = Math.max(hpById[e.id] ?? 0, e.hpMax);
      if (e.boss) bossIds.add(e.id);
    }
  }
  for (const ev of m.events) if (ev.e === 'cast' && ev.k === 'ult' && ev.s) ultIds.add(ev.s);
  const kind = m.kind === 'boss' ? 'boss' : 'arena';
  const cfg: ReplayConfig = { kind, hpA, hpById, hpFallback: 100, bossIds, ultIds };
  const ticks = m.events.length ? (m.events[m.events.length - 1] as { t: number }).t : 0;
  const result = { winner: m.winner, ticks, seconds: m.seconds, waveReached: m.wavesCleared, wavesCleared: m.wavesCleared, stats: m.stats, entities: m.entities, events: m.events } as IdleBattleResult;
  const build = { id: 'server', stats: { level: 1, hp: hpA, mp: 0, atk: 0, def: 0, critChance: 0, critMul: 1, cdr: 0, dmgPct: 0, resElem: {}, lifesteal: 0, regenHp: 0, regenMp: 0 }, basic: [], skills: [], tactics: [] };
  return { kind, build, result, cfg, battleId: m.id, label: label ?? `${m.stage} · ${m.kind === 'boss' ? 'Ải Chủ' : 'Tầng'} ${m.tier}` };
}

export interface BattleSource {
  battle(): IdleBattleMsg | null;
  subscribe(fn: () => void): () => void;
}

/**
 * Hàm `IdleStage.next`: trả trận mới hơn trận vừa phát (khác `battleId`); chưa có thì chờ tới khi server đẩy (không hết hạn: sân khấu đứng
 * ở khung cuối trận trước). `src` lấy lười vì API thật được dựng sau khi sân khấu khởi động.
 */
export function nextFromServer(src: () => BattleSource): (prev: IdleRun) => Promise<IdleRun> {
  return (prev) =>
    new Promise<IdleRun>((resolve) => {
      const api = src();
      const check = (): boolean => {
        const b = api.battle();
        if (b && b.id !== prev.battleId) {
          resolve(runFromBattle(b));
          return true;
        }
        return false;
      };
      if (check()) return;
      const off = api.subscribe(() => {
        if (check()) off();
      });
    });
}

/** Chờ tới khi nguồn có trận đầu tiên (hoặc hết `ms`). `getApi` lấy lười vì API thật được dựng sau khi sân khấu khởi động. */
export function waitFirstBattle(getApi: () => BattleSource, ms: number): Promise<IdleBattleMsg | null> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = (): void => {
      const b = getApi().battle();
      if (b) return resolve(b);
      if (Date.now() - t0 >= ms) return resolve(null);
      setTimeout(tick, 200);
    };
    tick();
  });
}

/**
 * Trận Ải Chủ do người chơi bấm phải lên sân khấu ngay (không đợi trận cày đang phát xong): khi `battle()` đổi sang một trận `boss` mới,
 * gọi `play`. `alive` trả false thì dừng theo dõi (sân khấu đã bị hủy).
 */
export function watchBossBattles(getApi: () => BattleSource, play: (m: IdleBattleMsg) => void, alive: () => boolean, intervalMs = 250): void {
  let seen = getApi().battle()?.id ?? 0;
  const tick = (): void => {
    if (!alive()) return;
    const b = getApi().battle();
    if (b && b.id !== seen) {
      seen = b.id;
      if (b.kind === 'boss') play(b);
    }
    setTimeout(tick, intervalMs);
  };
  setTimeout(tick, intervalMs);
}
