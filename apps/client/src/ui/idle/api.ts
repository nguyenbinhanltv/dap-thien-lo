/**
 * Lớp API client mỏng của UI idle. Màn chỉ biết `IdleApi`; hôm nay là `createLocalIdleApi` (mô phỏng cục bộ bằng model.ts),
 * sau P4 thay bằng bản gọi server cùng giao diện. Mọi lệnh trả `{ ok:false, error }` thay vì ném lỗi để UI hiện chữ.
 */
import { useSyncExternalStore } from 'react';
import { xpNeed, type MeridianLine } from '@dtl/shared';
import {
  LEVEL_GATE,
  MAX_LEVEL,
  buildOf,
  applyRewards,
  bossAt,
  bpDef,
  fight,
  forgeOnce,
  gearList,
  harvest,
  meridianCap,
  meridianCost,
  newSave,
  powerOf,
  stageOf,
  type FightSummary,
  type ForgeError,
  type HarvestReport,
  type IdleSave,
  type OwnedItem,
  type Power,
} from './model';

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface IdleApi {
  /** Ảnh chụp trạng thái hiện tại (bất biến; đổi tham chiếu mỗi khi có thay đổi). */
  get(): IdleSave;
  subscribe(fn: () => void): () => void;
  /** Lực chiến của build đang mặc (cache theo trạng thái). */
  power(): Power;
  buyMeridian(line: MeridianLine): Result;
  forge(blueprintId: string): Result<{ item: OwnedItem }>;
  equip(uid: string): Result;
  unequip(slot: string): Result;
  salvage(uid: string): Result;
  setFarm(stage: string, tier: number): Result;
  /** Chạy một trận (có nhật ký sự kiện nếu `events`) và áp kết quả: thắng thì ghi tiến độ + thưởng. */
  fight(stage: string, tier: number, boss: boolean): Result<{ summary: FightSummary; events: import('@dtl/shared').IdleEvent[] }>;
  /** Thu Hoạch offline; `null` nếu chưa tới 1 phút từ lần trước. */
  claimHarvest(): HarvestReport | null;
  /** Chỉ để thử: tua thời gian offline. */
  _advance(ms: number): void;
}

const FORGE_ERR: Record<ForgeError, string> = { locked: 'idle.err.locked', ore: 'idle.err.ore', linhThach: 'idle.err.linhthach', bag: 'idle.err.bag' };

export function createLocalIdleApi(now: () => number = Date.now, seed?: IdleSave): IdleApi {
  let save = seed ?? newSave(now());
  let powerCache: { s: IdleSave; p: Power } | null = null;
  const subs = new Set<() => void>();
  const set = (s: IdleSave) => {
    save = s;
    subs.forEach((f) => f());
  };
  return {
    get: () => save,
    subscribe: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    power() {
      if (!powerCache || powerCache.s !== save) powerCache = { s: save, p: powerOf(buildOf(save)) };
      return powerCache.p;
    },
    buyMeridian(line) {
      const k = save.meridian[line];
      if (k >= meridianCap(save.level)) return { ok: false, error: 'idle.err.cap' };
      const cost = meridianCost(k);
      if (save.linhThach < cost) return { ok: false, error: 'idle.err.linhthach' };
      set({ ...save, linhThach: save.linhThach - cost, meridian: { ...save.meridian, [line]: k + 1 } });
      return { ok: true };
    },
    forge(id) {
      const r = forgeOnce(save, id);
      if ('error' in r) return { ok: false, error: FORGE_ERR[r.error] };
      set(r.save);
      return { ok: true, item: r.item };
    },
    equip(uid) {
      const it = save.bag.find((x) => x.uid === uid);
      if (!it) return { ok: false, error: 'idle.err.noitem' };
      const old = save.gear[it.slot];
      set({ ...save, gear: { ...save.gear, [it.slot]: it }, bag: [...save.bag.filter((x) => x.uid !== uid), ...(old ? [old] : [])] });
      return { ok: true };
    },
    unequip(slot) {
      const it = save.gear[slot as keyof IdleSave['gear']];
      if (!it) return { ok: false, error: 'idle.err.noitem' };
      const gear = { ...save.gear };
      delete gear[it.slot];
      set({ ...save, gear, bag: [...save.bag, it] });
      return { ok: true };
    },
    salvage(uid) {
      const it = save.bag.find((x) => x.uid === uid);
      if (!it) return { ok: false, error: 'idle.err.noitem' };
      const def = bpDef(it.from);
      const back = Math.floor(0.25 * (def.oreCost.base + 8 * it.q));
      set({ ...save, bag: save.bag.filter((x) => x.uid !== uid), ores: { ...save.ores, [def.ore]: (save.ores[def.ore] ?? 0) + back } });
      return { ok: true };
    },
    setFarm(stage, tier) {
      stageOf(stage);
      set({ ...save, farm: { stage, tier } });
      return { ok: true };
    },
    fight(stage, tier, boss) {
      const f = fight(save, stage, tier, boss, true);
      if (!f) return { ok: false, error: 'idle.err.noboss' };
      let next: IdleSave = { ...save, counter: save.counter + 1 };
      if (f.result.winner === 'A') {
        next = { ...next, clears: { ...next.clears, [stage]: Math.max(next.clears[stage] ?? 0, tier) } };
        const bd = boss ? bossAt(stage, tier) : null;
        if (bd && !next.bossesDone.includes(bd.id)) next = { ...next, bossesDone: [...next.bossesDone, bd.id] };
        next = applyRewards(next, stage, tier, 1).save;
      }
      set(next);
      return { ok: true, summary: f.summary, events: f.result.events };
    },
    claimHarvest() {
      if (now() - save.lastSettleTs < 60_000) return null;
      const r = harvest(save, now());
      set(r.save);
      return r.report;
    },
    _advance(ms) {
      set({ ...save, lastSettleTs: save.lastSettleTs - ms });
    },
  };
}

let singleton: IdleApi | null = null;
/** API dùng chung cả ứng dụng. */
export function idleApi(): IdleApi {
  return (singleton ??= createLocalIdleApi());
}
export function setIdleApi(a: IdleApi): void {
  singleton = a;
}

export function useIdleSave(api: IdleApi = idleApi()): IdleSave {
  return useSyncExternalStore(api.subscribe, api.get);
}

export const levelInfo = (s: IdleSave) => ({
  need: s.level >= MAX_LEVEL ? 0 : xpNeed(s.level),
  gated: !!LEVEL_GATE[s.level] && !s.bossesDone.includes(LEVEL_GATE[s.level]!),
  gate: LEVEL_GATE[s.level] ?? null,
  gear: gearList(s),
});
