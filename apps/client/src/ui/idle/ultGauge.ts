import { TICKS_PER_SEC, ULT_DEFAULT_CD_SEC, type IdleBattleMsg } from '@dtl/shared';

/**
 * "Bút tuyệt kỹ" ở HUD trận (lát cắt Thủy Mặc sống, concept ns01): ngòi bút đầy dần kim tuyến giữa hai lần tung tuyệt kỹ của mình.
 * CHỈ ĐỌC nhật ký server đã phát (sự kiện `cast` có `k = 'ult'`), không đoán thời điểm hồi chiêu thật: khi chưa thấy lần tung kế tiếp thì thanh dừng
 * ở `ULT_HOLD` (không bao giờ báo "sẵn sàng" sai). Nhịp kỳ vọng = khoảng cách hai lần tung gần nhất nếu đã thấy, không thì `cdSec`
 * (mặc định `ULT_DEFAULT_CD_SEC`). Lần tung vừa xảy ra trong `ULT_FLASH_SEC` giây thì `flash` (bút bừng vàng).
 */
export const ULT_HOLD = 0.94;
export const ULT_FLASH_SEC = 1.2;

export interface UltGauge {
  /** 0..1, phần ngòi bút đã thấm kim tuyến. */
  frac: number;
  /** Vừa tung tuyệt kỹ. */
  flash: boolean;
  /** Số lần đã tung trong trận (tới `tick`). */
  casts: number;
}

/** `cursor`: số sự kiện đầu của `msg.events` đã phát; `tick`: tick hiện tại của trình phát. Trả null nếu trận không có người chơi (đội 0). */
export function ultGauge(msg: IdleBattleMsg, cursor: number, tick: number, cdSec = ULT_DEFAULT_CD_SEC): UltGauge | null {
  const me = msg.entities.find((e) => e.team === 0);
  if (!me) return null;
  const at: number[] = [];
  const n = Math.min(cursor, msg.events.length);
  for (let i = 0; i < n; i++) {
    const e = msg.events[i]!;
    if (e.e === 'cast' && e.k === 'ult' && e.a === me.idx) at.push(e.t);
  }
  const last = at.length > 0 ? at[at.length - 1]! : 0;
  const period = at.length >= 2 ? Math.max(1, last - at[at.length - 2]!) : Math.max(1, cdSec * TICKS_PER_SEC);
  const since = Math.max(0, tick - last);
  const flash = at.length > 0 && since <= ULT_FLASH_SEC * TICKS_PER_SEC;
  return { frac: flash ? 1 : Math.min(ULT_HOLD, since / period), flash, casts: at.length };
}
