import { describe, expect, it } from 'vitest';
import { GIFT_CLAIM_PER_DAY, GIFT_EXPIRE_MS, GIFT_SEND_PER_DAY, giftOpenReward } from '@dtl/shared';
import { createMockGift, giftMockKind } from './giftMock';

const NOW = 1_700_000_000_000;

/** Tặng Lễ / Đạo Hữu giả (vòng #C42): cùng hình `GiftView` như server (`apps/server/src/idle/gift.ts`), cùng hằng số shared, cùng mã lỗi. */
describe('API cục bộ: Tặng Lễ giả', () => {
  it('đọc cờ gift=1|full|empty|spent, cờ lạ thì không gắn', () => {
    expect(giftMockKind('1')).toBe('full');
    expect(giftMockKind('full')).toBe('full');
    expect(giftMockKind('empty')).toBe('empty');
    expect(giftMockKind('spent')).toBe('spent');
    expect(giftMockKind(null)).toBeNull();
    expect(giftMockKind('x')).toBeNull();
  });

  it('view: thư quá hạn bị lọc như server, hạn thư = gửi + GIFT_EXPIRE_MS, thư mới nhất trước, hạn mức từ shared', () => {
    const v = createMockGift(() => NOW).view()!;
    expect(v.inbox.map((r) => r.id)).toEqual([303, 302, 301]);
    for (const r of v.inbox) expect(r.expiresAt).toBe(r.created + GIFT_EXPIRE_MS);
    expect(v.sendLeft).toBe(GIFT_SEND_PER_DAY - 1);
    expect(v.claimLeft).toBe(GIFT_CLAIM_PER_DAY);
    expect(v.friends.find((f) => f.id === 12)?.sentToday).toBe(true);
    expect(v.friends.filter((f) => f.active).length).toBe(3);
    expect(createMockGift(() => NOW, 'empty').view()).toMatchObject({ inbox: [], friends: [] });
  });

  it('nhận: +Tín Vật theo giftOpenReward, nhận lại = nothing, thư quá hạn = expired', async () => {
    const g = createMockGift(() => NOW);
    const tin = g.view()!.tinVat;
    expect(await g.claim(301)).toEqual({ ok: true });
    expect(g.view()!.tinVat).toBe(tin + giftOpenReward().tinVat);
    expect(g.view()!.inbox.some((r) => r.id === 301)).toBe(false);
    expect(await g.claim(301)).toEqual({ ok: false, err: 'nothing' });
    expect(await g.claim(299)).toEqual({ ok: false, err: 'expired' });
    expect(await g.claim(9999)).toEqual({ ok: false, err: 'nothing' });
  });

  it('tặng: −1 Tín Vật, một lần mỗi người mỗi ngày, hết Tín Vật / hết lượt / tự tặng / người lạ bị chặn', async () => {
    const g = createMockGift(() => NOW);
    expect(await g.send(1)).toEqual({ ok: false, err: 'self' });
    expect(await g.send(77)).toEqual({ ok: false, err: 'no_user' });
    expect(await g.send(12)).toEqual({ ok: false, err: 'pair_cap' });
    expect(await g.send(11)).toEqual({ ok: true });
    expect(g.view()!.tinVat).toBe(1);
    expect(g.view()!.friends.find((f) => f.id === 11)?.sentToday).toBe(true);
    expect(await g.send(13)).toEqual({ ok: true });
    expect(await g.send(14)).toEqual({ ok: false, err: 'no_tin_vat' });
    await g.claim(301);
    expect(await g.send(14)).toEqual({ ok: false, err: 'send_cap' });
  });

  it('spent: hết lượt nhận hôm nay = claim_cap, hết Tín Vật = no_tin_vat', async () => {
    const g = createMockGift(() => NOW, 'spent');
    expect(g.view()).toMatchObject({ sendLeft: 0, claimLeft: 0, tinVat: 0 });
    expect(await g.claim(301)).toEqual({ ok: false, err: 'claim_cap' });
    expect(await g.send(14)).toEqual({ ok: false, err: 'no_tin_vat' });
  });
});
