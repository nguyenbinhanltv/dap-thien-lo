import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { IdleErr } from '@dtl/shared';
import { BrushButton, TmIcon, type TmIconName } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, bpName, fmt, oreName, term } from './common';
import { balanceOf, canAfford, countdown, type ShopCur, type ShopItemView } from './shop';
import { GiftPanel } from './gift/GiftPanel';
import './shop.css';
import { TmArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

const KIND_ICON: Record<ShopItemView['kind'], TmIconName> = { ore: 'ore', shard: 'bp', stone: 'stone' };
const CUR_ICON: Record<ShopCur, TmIconName> = { linhThach: 'stone', daoBai: 'dao' };

function itemName(it: ShopItemView): string {
  if (it.kind === 'ore') return `${oreName(it.ref!)} ×${fmt(it.qty)}`;
  if (it.kind === 'shard') return `${term('blueprintShard')} ×${fmt(it.qty)}`;
  return `${I('hdr.stone')} ×${fmt(it.qty)}`;
}
const curName = (cur: ShopCur): string => (cur === 'daoBai' ? term('arenaCoin') : I('hdr.stone'));
const priceText = (price: number, cur: ShopCur): string => (price <= 0 ? I('shop.free') : `${fmt(price)} ${curName(cur)}`);

/** Ấn giá (vòng #C22): icon tiền trong game + số trên ấn mực nhỏ; miễn phí = ấn viền kim. Trình đọc màn hình đọc cả câu giá. */
function PriceSeal({ price, cur }: { price: number; cur: ShopCur }) {
  const free = price <= 0;
  return (
    <span className="shp-price" data-free={free || undefined} role="img" aria-label={priceText(price, cur)} title={priceText(price, cur)}>
      {!free && <TmIcon name={CUR_ICON[cur]} size={16} />}
      <b>{free ? I('shop.free') : fmt(price)}</b>
    </span>
  );
}

/** Món hàng (vòng #C22): đĩa mực loang dưới tranh, tranh atlas nếu tải được, không thì icon mực của kit (luôn có). */
function Goods({ kind, ore, size }: { kind: ShopItemView['kind']; ore?: string; size: number }) {
  return <span className="shp-goods">{kind === 'ore' ? <TmArt id={ore} size={size} fallback="ore" kind="ore" /> : <TmIcon name={KIND_ICON[kind]} size={Math.round(size * 0.66)} />}</span>;
}

type ItemState = 'open' | 'short' | 'sold';

/**
 * Bảo Các (U8; vòng #C22 "sạp hàng giấy"): Gói Đạo Hữu Mới là cuộn treo (trục mực đầu kim, hàng quà trên đĩa mực, nút Nhận gờ kim), lưới Hằng Ngày
 * nằm dưới mái sạp mực (rèm vỏ sò, đếm ngược kim), mỗi món là tờ giấy xé ghim đinh kim: tranh trên đĩa mực, nhãn Nên Mua / Được Chuộng là thẻ
 * kim treo chỉ, giá trên ấn mực có icon tiền, nút Mua / Nhận nặng tay (gờ kim theo hình vệt cọ khi rê/tiêu điểm, nhấn lún). Ba trạng thái
 * `data-state`: `open`, `short` (chưa đủ tiền: ấn mực khô, nút khóa), `sold` (đã mua: ấn "Đã mua" đóng xuống thay nút). Mua/nhận ngay trên
 * trang = ấn đóng xuống + mực loang (`data-stamp`, chỉ hình). Mở trang: các thẻ nổi từ sương nối đuôi (`--shp-i`).
 * **Chỉ tiền trong game** (Linh Thạch, Đạo Bài): không tiền thật, không gacha trả phí. Hàng và giá là mock có cờ (`api.shop`); thiếu `api.shop`
 * thì hiện chỗ giữ. Số liệu thuần ở `shop.ts`; mọi giao dịch cuối cùng do server quyết và ghi sổ cái.
 */
export function ShopScreen({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [now, setNow] = useState(() => Date.now());
  const [err, setErr] = useState<IdleErr | null>(null);
  // món (và gói) đã thấy CHƯA mua trong lần mở trang này: chuyển sang đã mua = vừa mua tại đây → ấn đóng xuống (mở trang khi đã mua sẵn thì không)
  const seenOpen = useRef(new Set<string>());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const shop = api.shop;
  const sv = shop?.view();
  useEffect(() => {
    if (!sv) return;
    for (const it of sv.items) if (!it.bought) seenOpen.current.add(it.id);
    if (!sv.banner.claimed) seenOpen.current.add('banner');
  });
  if (!shop || !sv) return <EmptyArt kind="bag">{I('shop.soon')}</EmptyArt>;
  const bal = balanceOf(v);
  if (sv.items.length === 0 && api.remote) return <EmptyArt kind="bag">{I('shop.soon')}</EmptyArt>;
  const run = (p: ReturnType<typeof shop.buy>) => void Promise.resolve(p).then((r) => setErr(r.ok ? null : r.err));
  const exOk = sv.exchange.left > 0 && bal.linhThach >= sv.exchange.price;
  const claimed = sv.banner.claimed;
  return (
    <div className="idle-screen shp" data-testid="idle-shop">
      <section className="shp-banner" data-state={claimed ? 'sold' : 'open'} data-stamp={(claimed && seenOpen.current.has('banner')) || undefined} data-testid="idle-shop-banner">
        <b className="shp-ribbon">{I('shop.banner')}</b>
        <div className="shp-gifts">
          <span className="shp-gift">
            <Goods kind="ore" size={48} />
            <b>×{fmt(sv.banner.reward.ore)}</b>
            <small>{term('ore')}</small>
          </span>
          <span className="shp-gift">
            <Goods kind="stone" size={48} />
            <b>×{fmt(sv.banner.reward.stone)}</b>
            <small>{I('hdr.stone')}</small>
          </span>
        </div>
        <div className="shp-act">
          {claimed ? (
            <span className="shp-stamp" data-testid="idle-shop-claim">
              {I('shop.claimed')}
            </span>
          ) : (
            <BrushButton variant="gold" dot dotLabel={I('dot.label')} onClick={() => run(shop.claimBanner())} data-testid="idle-shop-claim">
              {I('shop.claim')}
            </BrushButton>
          )}
        </div>
      </section>

      <section className="shp-daily" aria-label={I('shop.daily')}>
        <header className="shp-awning">
          <b>{I('shop.daily')}</b>
          <small data-testid="idle-shop-timer">{I('shop.reset', { t: countdown(sv.resetAt - now) })}</small>
        </header>
        <div className="shp-grid">
          {sv.items.map((it, i) => {
            const ok = canAfford(bal, it);
            const state: ItemState = it.bought ? 'sold' : ok ? 'open' : 'short';
            const free = it.price <= 0;
            return (
              <article
                key={it.id}
                className="shp-item"
                data-state={state}
                data-stamp={(it.bought && seenOpen.current.has(it.id)) || undefined}
                style={{ '--shp-i': i + 2 } as CSSProperties}
                data-testid={'idle-shop-' + it.id}
              >
                {it.tag && <span className="shp-tag">{it.tag === 'best' ? term('bestBuy') : term('popular')}</span>}
                <Goods kind={it.kind} ore={it.ref} size={52} />
                <b className="shp-name">{itemName(it)}</b>
                {it.kind === 'shard' && <small className="shp-sub">{bpName(it.ref!)}</small>}
                <div className="shp-foot">
                  <PriceSeal price={it.price} cur={it.cur} />
                  {it.bought ? (
                    <span className="shp-stamp" data-testid={'idle-buy-' + it.id}>
                      {I('shop.bought')}
                    </span>
                  ) : (
                    <BrushButton
                      variant={free ? 'gold' : 'ink'}
                      locked={!ok}
                      title={ok ? undefined : I('shop.short')}
                      aria-label={`${free ? I('shop.claim') : I('shop.buy')} · ${itemName(it)} · ${priceText(it.price, it.cur)}`}
                      onClick={() => run(shop.buy(it.id))}
                      data-testid={'idle-buy-' + it.id}
                    >
                      {free ? I('shop.claim') : I('shop.buy')}
                    </BrushButton>
                  )}
                  {state === 'short' && <small className="shp-short">{I('shop.short')}</small>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}

      <footer className="shp-ex" data-state={sv.exchange.left <= 0 ? 'sold' : exOk ? 'open' : 'short'} style={{ '--shp-i': sv.items.length + 2 } as CSSProperties}>
        <span className="shp-ex-deal">
          <PriceSeal price={sv.exchange.price} cur="linhThach" />
          <i className="shp-ex-arrow" aria-hidden="true" />
          <b>
            {term('ore')} ×{sv.exchange.ore}
          </b>
          <small>{I('shop.ex.left', { n: sv.exchange.left })}</small>
        </span>
        <BrushButton variant="gold" disabled={sv.exchange.left <= 0} locked={sv.exchange.left > 0 && !exOk} title={exOk ? undefined : I('shop.short')} onClick={() => run(shop.exchange())} data-testid="idle-shop-exchange">
          {term('exchangeOre')}
        </BrushButton>
      </footer>
      {api.gift && <GiftPanel api={api.gift} />}
    </div>
  );
}
