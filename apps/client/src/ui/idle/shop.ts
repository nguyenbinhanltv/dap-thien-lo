import { bestBlueprint, realmOfLevel, type IdleCharState, type IdleViewState } from '@dtl/shared';
import { IDLE_DATA, ORE_BY_REALM } from './model';

/**
 * Dữ liệu thuần cho Bảo Các (U8, đề xuất UI/UX 30/11 §4.5): **chỉ tiền trong game** (Linh Thạch, Đạo Bài), không tiền thật, không gacha trả phí.
 * Các số (giá, tỉ lệ đổi, trần/ngày) là **mock có cờ** tới khi có thiết kế kinh tế (u8-shop-proto.md); server mới là nơi quyết định và ghi `ledger`.
 */
export type ShopCur = 'linhThach' | 'daoBai';
export type ShopKind = 'ore' | 'shard' | 'stone';
export interface ShopItem {
  id: string;
  kind: ShopKind;
  /** id Khoáng (`ore`) hoặc Đồ Phổ (`shard`). */
  ref?: string;
  qty: number;
  cur: ShopCur;
  /** 0 = miễn phí. */
  price: number;
  tag?: 'best' | 'popular';
}
export interface ShopItemView extends ShopItem {
  bought: boolean;
}

/** Đổi Khoáng: Linh Thạch → Khoáng, giá tăng theo số lần đổi trong ngày, có trần. */
export const EXCHANGE = { ore: 20, base: 200, growth: 1.2, cap: 5 } as const;
export const exchangePrice = (done: number): number => Math.round(EXCHANGE.base * EXCHANGE.growth ** done);

/** Mốc đổi mới kế tiếp: 00:00 UTC (theo ngày UTC như lượt Luận Đạo). */
export function resetAt(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}
/** `hh:mm:ss` còn lại tới `until` (≥ 0). */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

const asState = (v: IdleViewState): IdleCharState => v as unknown as IdleCharState;

/** Hàng Hằng Ngày (mock, xác định theo cảnh giới hiện tại): Khoáng miễn phí, Khoáng giá rẻ, mảnh Đồ Phổ, gói Linh Thạch bằng Đạo Bài, Khoáng bằng Đạo Bài. */
export function dailyItems(v: IdleViewState): ShopItem[] {
  const ore = ORE_BY_REALM[Math.min(realmOfLevel(v.level), ORE_BY_REALM.length - 1)]!;
  const weapon = bestBlueprint(asState(v), IDLE_DATA, 'weapon')?.bp.id ?? IDLE_DATA.blueprints[0]!.id;
  return [
    { id: 'd_ore_free', kind: 'ore', ref: ore, qty: 20, cur: 'linhThach', price: 0 },
    { id: 'd_ore_50', kind: 'ore', ref: ore, qty: 50, cur: 'linhThach', price: 450, tag: 'best' },
    { id: 'd_shard', kind: 'shard', ref: weapon, qty: 1, cur: 'linhThach', price: 340, tag: 'popular' },
    { id: 'd_stone_1k', kind: 'stone', qty: 1000, cur: 'daoBai', price: 12 },
    { id: 'd_ore_100', kind: 'ore', ref: ore, qty: 100, cur: 'daoBai', price: 20 },
  ];
}

export interface Balance {
  linhThach: number;
  daoBai: number;
}
/** Đạo Bài: server thật để trong `bag.dao_bai`; bản mock cục bộ để ở `ores.dao_bai`. */
export const balanceOf = (v: Pick<IdleViewState, 'linhThach' | 'ores'> & { bag?: Record<string, number> }): Balance => ({ linhThach: v.linhThach, daoBai: v.bag?.['dao_bai'] ?? v.ores['dao_bai'] ?? 0 });

/** Đủ tiền mua món (miễn phí luôn đủ). */
export const canAfford = (b: Balance, it: Pick<ShopItem, 'cur' | 'price'>): boolean => it.price <= 0 || b[it.cur] >= it.price;

export interface BannerReward {
  ore: number;
  stone: number;
}
/** Gói Đạo Hữu Mới: nhận một lần (mock). */
export const BANNER_REWARD: BannerReward = { ore: 30, stone: 500 };
