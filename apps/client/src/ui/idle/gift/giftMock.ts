/**
 * Tặng Lễ / Đạo Hữu giả cục bộ cho trang xem `?ui=idle&tab=forge&gift=1|empty|spent` và `?idle=mock&gift=…` (ảnh duyệt UI, vòng #C42): KHÔNG phải
 * kết quả thật, server (`apps/server/src/idle/gift.ts`) mới quyết định ở game. Hình dữ liệu y như giao thức `@dtl/shared` (`GiftView`, `GiftFriend`,
 * `GiftInboxRow`), hạn mức và hạn thư lấy đúng hằng số shared (`GIFT_SEND_PER_DAY`, `GIFT_PER_RECIPIENT_PER_DAY`, `GIFT_CLAIM_PER_DAY`,
 * `GIFT_EXPIRE_MS`, `GIFT_ACTIVE_MS`), nội dung thư = `giftOpenReward()`; lỗi `self / no_user / no_tin_vat / send_cap / pair_cap / nothing /
 * expired / claim_cap` theo cùng thứ tự kiểm như `GiftService`. Không giãn `GIFT_GAP_MS` (trang xem có đồng hồ đứng yên), không ghi sổ cái,
 * không đổi save (Tín Vật đếm trong bộ nhớ của mock).
 */
import { GIFT_ACTIVE_MS, GIFT_CLAIM_PER_DAY, GIFT_EXPIRE_MS, GIFT_PER_RECIPIENT_PER_DAY, GIFT_SEND_PER_DAY, giftOpenReward, type GiftFriend, type GiftInboxRow, type GiftView } from '@dtl/shared';
import type { GiftApi, GiftResult } from './giftApi';

/** `full` = 3 thư chờ mở, 5 đạo hữu, còn Tín Vật; `empty` = hộp thư trống, chưa có đạo hữu; `spent` = hết lượt tặng / nhận hôm nay, hết Tín Vật. */
export type GiftMockKind = 'full' | 'empty' | 'spent';
export const giftMockKind = (q: string | null): GiftMockKind | null => (q === '1' || q === 'full' ? 'full' : q === 'empty' || q === 'spent' ? q : null);

const H = 3_600_000;
const MY_ID = 1;
/** Đạo hữu mẫu (đạo hiệu người chơi, như `sectMock`): id, tên, cấp, hướng tu, lần hoạt động cuối (giờ trước). */
const FRIENDS: readonly { id: number; name: string; level: number; path: string; agoH: number }[] = [
  { id: 11, name: 'Lạc Thanh Vân', level: 34, path: 'kiem_tu', agoH: 0.4 },
  { id: 12, name: 'Mặc Tử Hàn', level: 31, path: 'tuyet_thuc', agoH: 3 },
  { id: 13, name: 'Tô Vãn Ca', level: 27, path: 'kiem_tu', agoH: 9 },
  { id: 14, name: 'Diệp Tri Thu', level: 22, path: 'kiem_tu', agoH: 40 },
  { id: 15, name: 'Liễu Bạch Y', level: 18, path: 'tuyet_thuc', agoH: 120 },
];
/** Thư quà chờ mở: id, người gửi, gửi cách đây (giờ). Thư cuối đã quá hạn để thử lỗi `expired` (server lọc khỏi view, mock cũng vậy). */
const LETTERS: readonly { id: number; from: number; agoH: number }[] = [
  { id: 301, from: 11, agoH: 2 },
  { id: 302, from: 12, agoH: 26 },
  { id: 303, from: 13, agoH: 300 },
  { id: 299, from: 14, agoH: 400 },
];

export function createMockGift(now: () => number, kind: GiftMockKind = 'full'): GiftApi {
  const t0 = now();
  const friends = kind === 'empty' ? [] : FRIENDS.map((f) => ({ ...f, lastSeen: t0 - f.agoH * H }));
  const nameOf = (id: number): string => FRIENDS.find((f) => f.id === id)?.name ?? '';
  const letters = new Map<number, { from: number; created: number; claimed: boolean }>(
    (kind === 'full' ? LETTERS : kind === 'spent' ? LETTERS.slice(0, 1) : []).map((l) => [l.id, { from: l.from, created: t0 - l.agoH * H, claimed: false }]),
  );
  const sentTo: number[] = kind === 'spent' ? [11, 12, 13] : [12];
  let claimed = kind === 'spent' ? GIFT_CLAIM_PER_DAY : 0;
  let tinVat = kind === 'spent' ? 0 : 2;
  let view: GiftView | null = null;
  const subs = new Set<() => void>();

  const build = (): GiftView => {
    const t = now();
    const fl: GiftFriend[] = friends.map((f) => ({ id: f.id, name: f.name, level: f.level, path: f.path, active: t - f.lastSeen < GIFT_ACTIVE_MS, sentToday: sentTo.includes(f.id) }));
    const inbox: GiftInboxRow[] = [...letters]
      .filter(([, l]) => !l.claimed && l.created > t - GIFT_EXPIRE_MS)
      .sort((a, b) => b[0] - a[0])
      .map(([id, l]) => ({ id, from: nameOf(l.from), created: l.created, expiresAt: l.created + GIFT_EXPIRE_MS }));
    return { friends: fl, inbox, sendLeft: Math.max(0, GIFT_SEND_PER_DAY - sentTo.length), claimLeft: Math.max(0, GIFT_CLAIM_PER_DAY - claimed), tinVat, now: t };
  };
  const refresh = (): GiftResult => {
    view = build();
    subs.forEach((f) => f());
    return { ok: true };
  };

  view = build();
  return {
    view: () => view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    refresh: async () => refresh(),
    send: async (to) => {
      if (to === MY_ID) return { ok: false, err: 'self' };
      if (!friends.some((f) => f.id === to)) return { ok: false, err: 'no_user' };
      if (tinVat < 1) return { ok: false, err: 'no_tin_vat' };
      if (sentTo.length >= GIFT_SEND_PER_DAY) return { ok: false, err: 'send_cap' };
      if (sentTo.filter((id) => id === to).length >= GIFT_PER_RECIPIENT_PER_DAY) return { ok: false, err: 'pair_cap' };
      sentTo.push(to);
      tinVat--;
      return refresh();
    },
    claim: async (id) => {
      const l = letters.get(id);
      if (!l || l.claimed) return { ok: false, err: 'nothing' };
      if (now() - l.created > GIFT_EXPIRE_MS) return { ok: false, err: 'expired' };
      if (claimed >= GIFT_CLAIM_PER_DAY) return { ok: false, err: 'claim_cap' };
      l.claimed = true;
      claimed++;
      tinVat += giftOpenReward().tinVat;
      return refresh();
    },
  };
}
