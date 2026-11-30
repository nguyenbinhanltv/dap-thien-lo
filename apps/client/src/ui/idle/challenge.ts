import { stageUnlocked, type IdleBossDef, type IdleCharState, type IdleRewardDef, type IdleStageDef, type IdleViewState } from '@dtl/shared';
import { IDLE_DATA, IDLE_STAGES, stageOf } from './model';

/**
 * Dữ liệu thuần cho trang Thiên Thử (U6, đề xuất UI/UX 30/11 §4.4): thẻ Ải Chủ và "Cách Lấy" (nguồn của Khoáng/mảnh Đồ Phổ).
 * Chỉ hiển thị; server vẫn quyết định (`api.boss`). Lực chiến đề xuất của Ải Chủ đọc `view.bossLc` nếu server có (u3-proto.md mục 3), không có thì ẩn.
 */
const asState = (v: IdleViewState): IdleCharState => v as unknown as IdleCharState;

export interface BossCard {
  boss: IdleBossDef;
  stage: IdleStageDef;
  /** Ải của Ải Chủ đã mở. */
  open: boolean;
  /** Đủ điều kiện thách (Ải mở và đã thắng Tầng cổng) và chưa hạ. */
  ready: boolean;
  done: boolean;
  /** Tầng phải thắng trước khi thách (= tầng của Ải Chủ). */
  need: number;
  /** Lực chiến đề xuất (server cấp, tùy chọn). */
  lc?: number;
  /** Các cơ chế khác nhau (khiên, hồi máu, triệu hồi…). */
  mechanics: string[];
}

/** Lực chiến Ải Chủ do server cấp (`view.bossLc`), undefined nếu chưa hỗ trợ. */
export function bossLcOf(v: IdleViewState, id: string): number | undefined {
  const m = (v as unknown as { bossLc?: Record<string, number> }).bossLc;
  const n = m?.[id];
  return typeof n === 'number' && n > 0 ? n : undefined;
}

/** Thẻ Ải Chủ theo thứ tự Ải rồi Tầng. `onlyOpen` bỏ các Ải chưa mở (số bị ẩn do `hiddenBosses`). */
export function bossCards(v: IdleViewState, onlyOpen = true): BossCard[] {
  const st = asState(v);
  const order = (s: IdleStageDef): number => s.realm * 1000 + s.order;
  return IDLE_DATA.bosses
    .map((boss): BossCard => {
      const stage = stageOf(boss.stage);
      const open = stageUnlocked(st, IDLE_DATA, stage);
      const done = v.bossDone.includes(boss.id);
      return {
        boss,
        stage,
        open,
        done,
        need: boss.tier,
        ready: !done && open && (v.best[stage.id] ?? 0) >= boss.tier,
        lc: bossLcOf(v, boss.id),
        mechanics: [...new Set(boss.mechanics.map((m) => m.kind))],
      };
    })
    .filter((c) => !onlyOpen || c.open)
    .sort((a, b) => order(a.stage) - order(b.stage) || a.boss.tier - b.boss.tier);
}

/** Số Ải Chủ đang bị ẩn vì Ải chưa mở. */
export const hiddenBosses = (v: IdleViewState): number => bossCards(v, false).length - bossCards(v, true).length;

/** Ải Chủ đủ điều kiện thách ngay (chấm báo). */
export const readyBosses = (v: IdleViewState): number => bossCards(v).filter((c) => c.ready).length;

/** Tóm tắt thưởng lần đầu: các phần có giá trị. */
export function rewardParts(r: IdleRewardDef): { tuVi: number; linhThach: number; ores: string[]; shards: number } {
  return { tuVi: r.tuVi ?? 0, linhThach: r.linhThach ?? 0, ores: Object.keys(r.ores ?? {}), shards: Object.keys(r.shards ?? {}).length };
}

export interface Source {
  stage: IdleStageDef;
  /** Xác suất rơi (mảnh Đồ Phổ); undefined với Khoáng (rơi mỗi trận thắng). */
  chance?: number;
  /** Ải đã mở để đi cày ngay. */
  open: boolean;
}

/** Các Ải cho một loại Khoáng, Ải mở trước và Ải cao hơn sau. */
export function sourcesOfOre(v: IdleViewState, oreId: string): Source[] {
  const st = asState(v);
  return IDLE_STAGES.filter((s) => s.reward.ores && oreId in s.reward.ores)
    .map((stage) => ({ stage, open: stageUnlocked(st, IDLE_DATA, stage) }))
    .sort((a, b) => Number(b.open) - Number(a.open) || a.stage.realm * 1000 + a.stage.order - (b.stage.realm * 1000 + b.stage.order));
}

/** Các Ải rơi mảnh một Đồ Phổ, xác suất cao trước. */
export function sourcesOfShard(v: IdleViewState, bpId: string): Source[] {
  const st = asState(v);
  return IDLE_STAGES.filter((s) => (s.reward.shards?.[bpId] ?? 0) > 0)
    .map((stage) => ({ stage, chance: stage.reward.shards![bpId]!, open: stageUnlocked(st, IDLE_DATA, stage) }))
    .sort((a, b) => Number(b.open) - Number(a.open) || (b.chance ?? 0) - (a.chance ?? 0));
}
