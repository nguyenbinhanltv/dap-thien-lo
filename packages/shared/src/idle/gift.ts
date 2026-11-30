// Tặng Lễ / Đạo Hữu (P7-7): chuyển 1 Tín Vật cho một đạo hữu (cả nhóm ≤ 50 người, chưa có đồ thị kết bạn). Chỉ Tín Vật (Q14): không trang bị, không Khoáng.
// Người gửi −1 Tín Vật ngay (một transaction + ledger); người nhận bấm "Nhận" mới được +1 Tín Vật và một ít Linh Thạch theo cảnh giới. Hộp thư giữ 14 ngày rồi hết hạn.
import { questDayOf, questGold, TIN_VAT_ID } from './quest';
import type { IdleData } from './validate';

export const GIFT_ITEM = TIN_VAT_ID;
export const GIFT_SEND_PER_DAY = 3;
export const GIFT_PER_RECIPIENT_PER_DAY = 1;
export const GIFT_CLAIM_PER_DAY = 10;
export const GIFT_EXPIRE_MS = 14 * 86_400_000;
export const GIFT_ACTIVE_MS = 86_400_000;
export const GIFT_FRIENDS_MAX = 50;
export const GIFT_GAP_MS = 1500;
export const giftDayOf = questDayOf;

/** Nội dung mở quà (nhỏ, cố định theo cảnh giới người nhận): Tín Vật chuyển sang + Linh Thạch ≈ 1 phút cày. */
export function giftOpenReward(data: Pick<IdleData, 'stages'>, level: number): { linhThach: number; tinVat: number } {
  return { linhThach: questGold(data, level, 1), tinVat: 1 };
}

export const GIFT_C = { STATE: 'idle.gift.list', SEND: 'idle.gift.send', CLAIM: 'idle.gift.claim' } as const;
export const GIFT_S = { RES: 'idle.s.gift.res', STATE: 'idle.s.gift.state' } as const;
export const isGiftType = (type: string): boolean => type.startsWith('idle.gift.');

export type GiftErr = 'rate' | 'bad_msg' | 'busy' | 'self' | 'no_user' | 'no_tin_vat' | 'send_cap' | 'pair_cap' | 'claim_cap' | 'expired' | 'nothing' | 'internal';

export type GiftClientMsg = { t: typeof GIFT_C.STATE; reqId: number } | { t: typeof GIFT_C.SEND; reqId: number; to: number } | { t: typeof GIFT_C.CLAIM; reqId: number; id: number };

export interface GiftFriend {
  id: number;
  name: string;
  level: number;
  path: string;
  /** Hoạt động trong 24 giờ. */
  active: boolean;
  /** Hôm nay đã tặng người này. */
  sentToday: boolean;
}
export interface GiftInboxRow {
  id: number;
  from: string;
  created: number;
  expiresAt: number;
}
export interface GiftView {
  friends: GiftFriend[];
  inbox: GiftInboxRow[];
  sendLeft: number;
  claimLeft: number;
  tinVat: number;
  now: number;
}
export interface GiftRes {
  reqId: number;
  ok: boolean;
  err?: GiftErr;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 && v <= 2 ** 31 - 1;

export function parseGiftMsg(type: string, payload: unknown): GiftClientMsg | null {
  if (!isObj(payload) || typeof payload.reqId !== 'number' || !Number.isInteger(payload.reqId) || payload.reqId < 0 || payload.reqId > 2 ** 31 - 1) return null;
  const reqId = payload.reqId;
  switch (type) {
    case GIFT_C.STATE:
      return { t: type, reqId };
    case GIFT_C.SEND:
      return isPosInt(payload.to) ? { t: type, reqId, to: payload.to } : null;
    case GIFT_C.CLAIM:
      return isPosInt(payload.id) ? { t: type, reqId, id: payload.id } : null;
    default:
      return null;
  }
}
