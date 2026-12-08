import type { LocoDir } from '@dtl/shared';

/**
 * Giây hướng đi mới (lùi/ngang/tới) phải giữ liền mới được đổi. Vận tốc hiển thị `mvx/mvz` làm mượt hằng số ~0,1 s
 * nên khi quay gấp (đảo 180°, zíc zắc) hướng nhìn đổi ngay còn vận tốc còn trỏ hướng cũ ~70 ms: không giữ thì
 * `back`/`strafe` nhấp nháy 2–4 khung mỗi lần rẽ (vòng #C52, lỗi K1 của sổ locomotion).
 */
export const LOCO_DIR_HOLD_SEC = 0.15;

/** Hướng đi hiển thị có trễ chuyển (hysteresis theo thời gian): lọc nhấp nháy trước khi chọn clip lùi/ngang. */
export class LocoDirHold {
  private shown: LocoDir | undefined = undefined;
  private cand: LocoDir | undefined = undefined;
  private held = 0;

  /** `raw` = hướng tính khung này (undefined = đứng yên); trả hướng đã lọc. */
  update(raw: LocoDir | undefined, dt: number): LocoDir | undefined {
    if (raw === undefined) {
      this.shown = this.cand = undefined;
      this.held = 0;
      return undefined;
    }
    // Bắt đầu chạy: lấy ngay hướng tới (an toàn, khớp hướng nhìn); hướng lùi/ngang vẫn phải giữ đủ lâu.
    if (this.shown === undefined && raw === 'forward') this.shown = 'forward';
    if (raw === this.shown) {
      this.cand = undefined;
      this.held = 0;
      return this.shown;
    }
    if (raw !== this.cand) {
      this.cand = raw;
      this.held = 0;
    }
    this.held += dt;
    if (this.held >= LOCO_DIR_HOLD_SEC) {
      this.shown = raw;
      this.cand = undefined;
      this.held = 0;
    }
    return this.shown ?? 'forward';
  }

  /**
   * Ép hướng hiển thị ngay (không giữ): sân khấu đã tự chọn hướng chân cùng nhịp với hướng thân (T3, `EntityVis.locoDir`). Bộ lọc nhận luôn hướng
   * này làm hướng đang hiện, nên khi thôi ép thì đi tiếp từ đó (không còn hướng cũ treo thêm `LOCO_DIR_HOLD_SEC`).
   */
  force(dir: LocoDir): LocoDir {
    this.shown = dir;
    this.cand = undefined;
    this.held = 0;
    return dir;
  }
}
