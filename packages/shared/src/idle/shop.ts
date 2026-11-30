// Bảo Các thật (U8 → server): CHỈ tiền trong game (Linh Thạch, Đạo Bài `dao_bai`), không tiền thật, không gacha trả phí. Hàng Hằng Ngày dựng xác định
// theo cảnh giới (không tin client), đổi mới 00:00 UTC; Đổi Khoáng giá tăng theo số lần trong ngày, có trần; Gói Đạo Hữu Mới nhận một lần.
// Giá neo vào `value` của Khoáng (giá phân giải) và `questGold` (phút cày) nên mua rồi phân giải không có lời. SSOT: docs/handbook/idle-design.md mục 6.8.
import { bestBlueprint, realmOfLevel, type IdleCharState } from './economy';
import { questDayEnd, questDayOf, questGold } from './quest';
import type { IdleData } from './validate';

export const SHOP_TOKEN_ID = 'dao_bai';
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
export interface BannerReward {
  ore: number;
  stone: number;
}
export interface IdleShopState {
  day: number;
  bought: string[];
  /** Số lần Đổi Khoáng trong ngày. */
  exch: number;
  banner: boolean;
}
export interface ShopView {
  items: ShopItemView[];
  /** Mốc đổi mới kế (ms, giờ máy chủ). */
  resetAt: number;
  /** Đổi Khoáng: giá Linh Thạch lần kế, số Khoáng nhận, số lần còn trong ngày. */
  exchange: { price: number; ore: number; left: number };
  banner: { reward: BannerReward; claimed: boolean };
}

export const SHOP_EXCHANGE = { ore: 20, growth: 1.2, cap: 5, /** Giá một Khoáng khi đổi = `value` phân giải × hệ số này (đắt hơn phân giải: không có lời). */ premium: 3 } as const;
/** Mua Khoáng ở hàng ngày bằng Linh Thạch: ×2,5 giá phân giải; bằng Đạo Bài: 20 Đạo Bài / 100 Khoáng. */
const ORE_BUY_PREMIUM = 2.5;

export const shopDayOf = questDayOf;
export const shopResetAt = questDayEnd;
export const newShopState = (now: number): IdleShopState => ({ day: shopDayOf(now), bought: [], exch: 0, banner: false });

/** Sang ngày mới: xóa danh sách đã mua và số lần đổi (Gói Đạo Hữu Mới giữ nguyên). Đồng hồ lùi không mở lại ngày cũ. */
export function shopRoll(s: IdleShopState, now: number): void {
  const d = shopDayOf(now);
  if (d > s.day) {
    s.day = d;
    s.bought = [];
    s.exch = 0;
  }
}
export const shopCurrent = (st: Pick<IdleCharState, 'shop'>, now: number): IdleShopState => {
  const s = st.shop ? structuredClone(st.shop) : newShopState(now);
  shopRoll(s, now);
  return s;
};

/** Khoáng của cảnh giới người chơi và giá phân giải của nó. */
function oreOf(data: Pick<IdleData, 'ores'>, level: number): { id: string; value: number } {
  const ores = [...data.ores].sort((a, b) => a.realm - b.realm);
  const o = ores[Math.min(realmOfLevel(level), ores.length - 1)] as (typeof ores)[number];
  return { id: o.id, value: o.value };
}

export function shopDailyItems(st: Pick<IdleCharState, 'level' | 'items' | 'shards' | 'ores' | 'km'>, data: Pick<IdleData, 'ores' | 'stages' | 'blueprints'>): ShopItem[] {
  const ore = oreOf(data, st.level);
  const weapon = bestBlueprint(st as IdleCharState, data as IdleData, 'weapon')?.bp.id ?? (data.blueprints[0] as { id: string }).id;
  return [
    { id: 'd_ore_free', kind: 'ore', ref: ore.id, qty: 20, cur: 'linhThach', price: 0 },
    { id: 'd_ore_50', kind: 'ore', ref: ore.id, qty: 50, cur: 'linhThach', price: Math.round(50 * ore.value * ORE_BUY_PREMIUM), tag: 'best' },
    { id: 'd_shard', kind: 'shard', ref: weapon, qty: 1, cur: 'linhThach', price: Math.max(1, questGold(data, st.level, 8)), tag: 'popular' },
    // Tỉ giá Đạo Bài thống nhất: 1 Đạo Bài ≈ 1 phút cày Linh Thạch. Linh Thạch = 12 phút cày → 12 Đạo Bài; Khoáng ×100 tính theo giá phân giải ×1,5 quy ra phút cày.
    { id: 'd_stone_1k', kind: 'stone', qty: Math.max(1, questGold(data, st.level, 12)), cur: 'daoBai', price: 12 },
    { id: 'd_ore_100', kind: 'ore', ref: ore.id, qty: 100, cur: 'daoBai', price: Math.max(5, Math.ceil((100 * ore.value * 1.5) / Math.max(1, questGold(data, st.level, 1)))) },
  ];
}

export const shopExchangePrice = (data: Pick<IdleData, 'ores'>, level: number, done: number): number =>
  Math.round(SHOP_EXCHANGE.ore * oreOf(data, level).value * SHOP_EXCHANGE.premium * SHOP_EXCHANGE.growth ** done);

export function shopBanner(st: Pick<IdleCharState, 'level'>, data: Pick<IdleData, 'ores' | 'stages'>): BannerReward & { oreId: string } {
  const o = oreOf(data, st.level);
  return { ore: 30, stone: questGold(data, st.level, 15), oreId: o.id };
}

export function shopView(st: IdleCharState, data: Pick<IdleData, 'ores' | 'stages' | 'blueprints'>, now: number): ShopView {
  const s = shopCurrent(st, now);
  const b = shopBanner(st, data);
  return {
    items: shopDailyItems(st, data).map((it) => ({ ...it, bought: s.bought.includes(it.id) })),
    resetAt: shopResetAt(s.day),
    exchange: { price: shopExchangePrice(data, st.level, s.exch), ore: SHOP_EXCHANGE.ore, left: Math.max(0, SHOP_EXCHANGE.cap - s.exch) },
    banner: { reward: { ore: b.ore, stone: b.stone }, claimed: s.banner },
  };
}

export type ShopErr = 'shop_bought' | 'shop_coin' | 'shop_cap' | 'shop_gone' | 'shop_have';

const balOf = (st: IdleCharState, cur: ShopCur): number => (cur === 'daoBai' ? (st.bag?.[SHOP_TOKEN_ID] ?? 0) : st.linhThach);
function pay(st: IdleCharState, cur: ShopCur, n: number): void {
  if (n <= 0) return;
  if (cur === 'daoBai') {
    const bag = (st.bag ??= {});
    bag[SHOP_TOKEN_ID] = (bag[SHOP_TOKEN_ID] ?? 0) - n;
    if (bag[SHOP_TOKEN_ID] === 0) delete bag[SHOP_TOKEN_ID];
  } else st.linhThach -= n;
}

/** Mua một ô Hằng Ngày. Thiếu Linh Thạch trả `'linh_thach'`, thiếu Đạo Bài `'shop_coin'`. Ghi thẳng vào `st`. */
export function shopBuy(st: IdleCharState, data: Pick<IdleData, 'ores' | 'stages' | 'blueprints'>, now: number, id: string): 'ok' | ShopErr | 'linh_thach' {
  const it = shopDailyItems(st, data).find((x) => x.id === id);
  if (!it) return 'shop_gone';
  const s = (st.shop ??= newShopState(now));
  shopRoll(s, now);
  if (s.bought.includes(id)) return 'shop_bought';
  if (balOf(st, it.cur) < it.price) return it.cur === 'daoBai' ? 'shop_coin' : 'linh_thach';
  pay(st, it.cur, it.price);
  s.bought.push(id);
  if (it.kind === 'ore') st.ores[it.ref as string] = (st.ores[it.ref as string] ?? 0) + it.qty;
  else if (it.kind === 'shard') st.shards[it.ref as string] = (st.shards[it.ref as string] ?? 0) + it.qty;
  else st.linhThach += it.qty;
  return 'ok';
}

export function shopExchange(st: IdleCharState, data: Pick<IdleData, 'ores' | 'stages' | 'blueprints'>, now: number): 'ok' | ShopErr | 'linh_thach' {
  const s = (st.shop ??= newShopState(now));
  shopRoll(s, now);
  if (s.exch >= SHOP_EXCHANGE.cap) return 'shop_cap';
  const price = shopExchangePrice(data, st.level, s.exch);
  if (st.linhThach < price) return 'linh_thach';
  st.linhThach -= price;
  const ore = oreOf(data, st.level).id;
  st.ores[ore] = (st.ores[ore] ?? 0) + SHOP_EXCHANGE.ore;
  s.exch++;
  return 'ok';
}

export function shopClaimBanner(st: IdleCharState, data: Pick<IdleData, 'ores' | 'stages'>, now: number): 'ok' | ShopErr {
  const s = (st.shop ??= newShopState(now));
  shopRoll(s, now);
  if (s.banner) return 'shop_have';
  const b = shopBanner(st, data);
  s.banner = true;
  st.ores[b.oreId] = (st.ores[b.oreId] ?? 0) + b.ore;
  st.linhThach += b.stone;
  return 'ok';
}
