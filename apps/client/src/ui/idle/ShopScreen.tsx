import { useEffect, useState } from 'react';
import type { IdleErr } from '@dtl/shared';
import { BrushButton, PaperCard, TmIcon, type TmIconName } from '../u2/tm';
import { type IdleApi, useIdleView } from './api';
import { I, bpName, fmt, oreName, term } from './common';
import { balanceOf, canAfford, countdown, type ShopItemView } from './shop';
import { GiftPanel } from './gift/GiftPanel';
import './shop.css';
import { TmArt } from './TmArt';
import { EmptyArt } from './ScreenArt';

const KIND_ICON: Record<ShopItemView['kind'], TmIconName> = { ore: 'ore', shard: 'bp', stone: 'stone' };

function itemName(it: ShopItemView): string {
  if (it.kind === 'ore') return `${oreName(it.ref!)} ×${fmt(it.qty)}`;
  if (it.kind === 'shard') return `${term('blueprintShard')} ×${fmt(it.qty)}`;
  return `${I('hdr.stone')} ×${fmt(it.qty)}`;
}
const priceText = (it: ShopItemView): string => (it.price <= 0 ? I('shop.free') : `${fmt(it.price)} ${it.cur === 'daoBai' ? term('arenaCoin') : I('hdr.stone')}`);

/**
 * Bảo Các (U8, theo trang Shop của ảnh tham khảo và đề xuất §4.5): băng rôn Gói Đạo Hữu Mới (Nhận một lần), lưới Hằng Ngày 3 cột (thẻ giấy xé, nhãn
 * Nên Mua/Được Chuộng, nút giá, ĐÃ MUA, đếm ngược đổi mới 00:00 UTC), dải Đổi Khoáng. **Chỉ tiền trong game** (Linh Thạch, Đạo Bài): không tiền thật, không gacha trả phí.
 * Hàng và giá là mock có cờ (`api.shop`); thiếu `api.shop` thì hiện chỗ giữ. Số liệu thuần ở `shop.ts`; mọi giao dịch cuối cùng do server quyết và ghi sổ cái.
 */
export function ShopScreen({ api }: { api: IdleApi }) {
  const v = useIdleView(api);
  const [now, setNow] = useState(() => Date.now());
  const [err, setErr] = useState<IdleErr | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const shop = api.shop;
  if (!shop) return <EmptyArt kind="bag">{I('shop.soon')}</EmptyArt>;
  const sv = shop.view();
  const bal = balanceOf(v);
  if (sv.items.length === 0 && api.remote) return <EmptyArt kind="bag">{I('shop.soon')}</EmptyArt>;
  const run = (p: ReturnType<typeof shop.buy>) => void Promise.resolve(p).then((r) => setErr(r.ok ? null : r.err));
  const exOk = sv.exchange.left > 0 && bal.linhThach >= sv.exchange.price;
  return (
    <div className="idle-screen shp tm-weighty" data-testid="idle-shop">
      <section className="shp-banner" data-testid="idle-shop-banner">
        <b className="shp-ribbon">{I('shop.banner')}</b>
        <p>
          {fmt(sv.banner.reward.ore)} {term('ore')} · {fmt(sv.banner.reward.stone)} {I('hdr.stone')}
        </p>
        <BrushButton variant="gold" size="s" disabled={sv.banner.claimed} dot={!sv.banner.claimed} dotLabel={I('dot.label')} onClick={() => run(shop.claimBanner())} data-testid="idle-shop-claim">
          {sv.banner.claimed ? I('shop.claimed') : I('shop.claim')}
        </BrushButton>
      </section>

      <section className="shp-daily" aria-label={I('shop.daily')}>
        <header>
          <b>{I('shop.daily')}</b>
          <small className="idle-dim" data-testid="idle-shop-timer">
            {I('shop.reset', { t: countdown(sv.resetAt - now) })}
          </small>
        </header>
        <div className="shp-grid">
          {sv.items.map((it) => (
            <PaperCard key={it.id} locked={it.bought} stamp={it.bought ? I('shop.bought') : undefined} data-testid={'idle-shop-' + it.id}>
              {it.tag && <span className="shp-tag">{it.tag === 'best' ? term('bestBuy') : term('popular')}</span>}
              {it.kind === 'ore' ? <TmArt id={it.ref} size={40} fallback="ore" /> : <TmIcon name={KIND_ICON[it.kind]} size={26} />}
              <b>{itemName(it)}</b>
              {it.kind === 'shard' && <small className="idle-dim">{bpName(it.ref!)}</small>}
              <BrushButton variant={it.price === 0 ? 'gold' : 'ink'} size="s" disabled={it.bought} locked={!it.bought && !canAfford(bal, it)} title={!canAfford(bal, it) ? I('shop.short') : undefined} onClick={() => run(shop.buy(it.id))} data-testid={'idle-buy-' + it.id}>
                {priceText(it)}
              </BrushButton>
            </PaperCard>
          ))}
        </div>
      </section>

      {err && (
        <p className="idle-note idle-warn" role="alert">
          {I('err.' + err)}
        </p>
      )}

      <footer className="shp-ex">
        <span>
          <b>
            {I('hdr.stone')} ×{fmt(sv.exchange.price)} ➜ {term('ore')} ×{sv.exchange.ore}
          </b>
          <small className="idle-dim">{I('shop.ex.left', { n: sv.exchange.left })}</small>
        </span>
        <BrushButton variant="gold" size="s" disabled={sv.exchange.left <= 0} locked={sv.exchange.left > 0 && !exOk} title={exOk ? undefined : I('shop.short')} onClick={() => run(shop.exchange())} data-testid="idle-shop-exchange">
          {term('exchangeOre')}
        </BrushButton>
      </footer>
      {api.gift && <GiftPanel api={api.gift} />}
    </div>
  );
}
