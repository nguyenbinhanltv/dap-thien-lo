// Dựng tin sát thương tổng hợp của phòng tập (thuần hàm, không đụng engine/DOM nên test được).
import type { DmgMsg } from '@dtl/shared';

export type DmgTarget = 'foe' | 'me';
export interface DmgShot {
  target: DmgTarget;
  n: number;
  crit: boolean;
  heal: boolean;
  /** Khắc chế ngũ hành: 1 khắc, −1 bị khắc, 0 không. */
  ke: -1 | 0 | 1;
  /** Cấp đòn 0 nhẹ … 3 chiêu cuối (chỉ cỡ số, rung, hit-stop). */
  tr: 0 | 1 | 2 | 3;
}

export const DEFAULT_SHOT: DmgShot = { target: 'foe', n: 4321, crit: false, heal: false, ke: 0, tr: 1 };

/** Dựng tin sát thương tổng hợp từ lựa chọn của bảng. Thuần hàm để test. */
export function dmgMsg(shot: DmgShot, ids: { me: string; foe: string | undefined }): DmgMsg | null {
  const foe = shot.target === 'foe';
  const dst = foe ? ids.foe : ids.me;
  if (!dst) return null;
  const src = shot.heal ? dst : foe ? ids.me : (ids.foe ?? ids.me);
  return { dst, src, n: Math.max(1, Math.round(shot.n)), ...(shot.crit ? { crit: true } : {}), ...(shot.heal ? { heal: true } : {}), ...(shot.ke ? { ke: shot.ke } : {}), tr: shot.tr };
}
