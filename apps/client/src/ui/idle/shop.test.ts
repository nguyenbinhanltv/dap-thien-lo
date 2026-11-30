import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { IDLE_DATA } from './model';
import { BANNER_REWARD, EXCHANGE, balanceOf, canAfford, countdown, dailyItems, exchangePrice, resetAt } from './shop';

const NOW = 1_700_000_000_000;
const view = (kind: 'new' | 'mid') => createLocalIdleApi(() => NOW, demoState(NOW, kind)).view();

describe('Bảo Các: hàng Hằng Ngày', () => {
  it('chỉ dùng tiền trong game; mọi món có số lượng > 0, id duy nhất; Khoáng đúng cảnh giới; Đồ Phổ tồn tại', () => {
    const items = dailyItems(view('mid'));
    expect(items.length).toBeGreaterThanOrEqual(4);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    for (const i of items) {
      expect(['linhThach', 'daoBai']).toContain(i.cur);
      expect(i.qty).toBeGreaterThan(0);
      expect(i.price).toBeGreaterThanOrEqual(0);
      if (i.kind === 'ore') expect(IDLE_DATA.ores.some((o) => o.id === i.ref)).toBe(true);
      if (i.kind === 'shard') expect(IDLE_DATA.blueprints.some((b) => b.id === i.ref)).toBe(true);
    }
    expect(items.some((i) => i.price === 0)).toBe(true);
  });
  it('đủ tiền: miễn phí luôn đủ; thiếu Đạo Bài thì không mua được món Đạo Bài', () => {
    const items = dailyItems(view('mid'));
    const free = items.find((i) => i.price === 0)!;
    expect(canAfford({ linhThach: 0, daoBai: 0 }, free)).toBe(true);
    const dao = items.find((i) => i.cur === 'daoBai')!;
    expect(canAfford({ linhThach: 1e9, daoBai: dao.price - 1 }, dao)).toBe(false);
    expect(canAfford({ linhThach: 0, daoBai: dao.price }, dao)).toBe(true);
  });
  it('số dư lấy Đạo Bài từ ores.dao_bai', () => {
    expect(balanceOf({ linhThach: 5, ores: { dao_bai: 7, kt_thanh_mach: 3 } })).toEqual({ linhThach: 5, daoBai: 7 });
    expect(balanceOf({ linhThach: 5, ores: {} }).daoBai).toBe(0);
  });
});

describe('Bảo Các: đổi Khoáng và thời gian', () => {
  it('giá đổi tăng theo lần, lần đầu bằng giá gốc; trần/ngày hợp lý', () => {
    expect(exchangePrice(0)).toBe(EXCHANGE.base);
    expect(exchangePrice(1)).toBeGreaterThan(exchangePrice(0));
    expect(exchangePrice(EXCHANGE.cap - 1)).toBeGreaterThan(exchangePrice(0));
    expect(EXCHANGE.cap).toBeGreaterThan(0);
  });
  it('mốc đổi mới là 00:00 UTC kế tiếp; đếm ngược định dạng hh:mm:ss', () => {
    const t = Date.UTC(2026, 10, 30, 17, 30, 0);
    expect(resetAt(t)).toBe(Date.UTC(2026, 11, 1));
    expect(countdown(resetAt(t) - t)).toBe('06:30:00');
    expect(countdown(-5)).toBe('00:00:00');
    expect(countdown(3661_000)).toBe('01:01:01');
  });
  it('gói Đạo Hữu Mới có thưởng dương', () => {
    expect(BANNER_REWARD.ore).toBeGreaterThan(0);
    expect(BANNER_REWARD.stone).toBeGreaterThan(0);
  });
});

describe('Bảo Các: giao dịch trên API cục bộ (mock)', () => {
  const mk = () => createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));
  it('mua món miễn phí: nhận Khoáng, món đánh dấu đã mua, mua lại bị từ chối', () => {
    const api = mk();
    const free = api.shop.view().items.find((i) => i.price === 0)!;
    const before = api.view().ores[free.ref!] ?? 0;
    expect(api.shop.buy(free.id)).toEqual({ ok: true });
    expect(api.view().ores[free.ref!]).toBe(before + free.qty);
    expect(api.shop.view().items.find((i) => i.id === free.id)!.bought).toBe(true);
    expect(api.shop.buy(free.id)).toEqual({ ok: false, err: 'locked' });
  });
  it('mua bằng Linh Thạch trừ đúng giá; thiếu tiền bị từ chối và không đổi số dư', () => {
    const api = mk();
    const it = api.shop.view().items.find((i) => i.cur === 'linhThach' && i.price > 0)!;
    const before = api.view().linhThach;
    expect(api.shop.buy(it.id)).toEqual({ ok: true });
    expect(api.view().linhThach).toBe(before - it.price);
    const poor = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), linhThach: 1 });
    const it2 = poor.shop.view().items.find((i) => i.cur === 'linhThach' && i.price > 1)!;
    expect(poor.shop.buy(it2.id)).toEqual({ ok: false, err: 'linh_thach' });
    expect(poor.view().linhThach).toBe(1);
  });
  it('mua bằng Đạo Bài trừ ores.dao_bai', () => {
    const api = mk();
    const it = api.shop.view().items.find((i) => i.cur === 'daoBai')!;
    const before = api.view().ores['dao_bai'] ?? 0;
    expect(before).toBeGreaterThanOrEqual(it.price);
    expect(api.shop.buy(it.id)).toEqual({ ok: true });
    expect(api.view().ores['dao_bai']).toBe(before - it.price);
  });
  it('Đổi Khoáng: giá tăng sau mỗi lần, hết trần thì từ chối', () => {
    const api = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), linhThach: 1e6 });
    const p0 = api.shop.view().exchange.price;
    expect(api.shop.exchange()).toEqual({ ok: true });
    expect(api.shop.view().exchange.price).toBeGreaterThan(p0);
    for (let i = 1; i < EXCHANGE.cap; i++) expect(api.shop.exchange()).toEqual({ ok: true });
    expect(api.shop.view().exchange.left).toBe(0);
    expect(api.shop.exchange()).toEqual({ ok: false, err: 'locked' });
  });
  it('gói Đạo Hữu Mới nhận một lần', () => {
    const api = mk();
    const b = api.view().linhThach;
    expect(api.shop.claimBanner()).toEqual({ ok: true });
    expect(api.view().linhThach).toBe(b + BANNER_REWARD.stone);
    expect(api.shop.view().banner.claimed).toBe(true);
    expect(api.shop.claimBanner()).toEqual({ ok: false, err: 'locked' });
  });
});
