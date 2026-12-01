
/** Bán kính (m) quanh điểm ngắm để tự khóa quái gần nhất. */
const AIM_PICK_R = 5;
export const DODGE_IFRAME_MS = 450;
/** Chân Cảnh S5: né có `DODGE_CHARGES` lượt nạp; mỗi lượt nạp lại sau `DODGE_RECHARGE_MS` (nạp tuần tự). Dài hạn vẫn 1 né / 2,5 s. */
export const DODGE_CHARGES = 2;
export const DODGE_RECHARGE_MS = 2500;

/** Kho lượt né: số lượt còn và lúc nạp xong lượt kế (giờ server, ms; chỉ có nghĩa khi chưa đầy). */
interface DodgeBank {
  charges: number;
  nextAt: number;
}
export const newDodgeBank = (): DodgeBank => ({ charges: DODGE_CHARGES, nextAt: 0 });

/** Nạp lại các lượt đã tới hạn (mutate). */
export function dodgeRefill(b: DodgeBank, now: number): void {
  while (b.charges < DODGE_CHARGES && now >= b.nextAt) {
    b.charges++;
    if (b.charges < DODGE_CHARGES) b.nextAt += DODGE_RECHARGE_MS;
  }
}

/** Dùng một lượt né: false nếu hết lượt. Bắt đầu đếm nạp khi kho đang đầy (mutate). */
export function dodgeSpend(b: DodgeBank, now: number): boolean {
  dodgeRefill(b, now);
  if (b.charges <= 0) return false;
  if (b.charges === DODGE_CHARGES) b.nextAt = now + DODGE_RECHARGE_MS;
  b.charges--;
  return true;
}

/** Phần tử gần điểm (px, pz) nhất trong bán kính `r`; id rỗng nếu không có. */
export function nearestTo(px: number, pz: number, cands: Iterable<{ id: string; x: number; z: number }>, r = AIM_PICK_R): string {
  let best = '';
  let bd = r;
  for (const c of cands) {
    const d = Math.hypot(c.x - px, c.z - pz);
    if (d <= bd) {
      bd = d;
      best = c.id;
    }
  }
  return best;
}
