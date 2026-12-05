import * as THREE from 'three/webgpu';
import { HIT_FEEL_HUMAN, type HitFeel } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { tunables } from '../../base/tune';
import { hasTmHurt, TM_HURT_CRIT_KEY, TM_HURT_DUR, TM_HURT_KEY, tmHurtLevel } from '../../render/style/thuymac/hurt';
import { HIT_STOP_CAP, hitStopOf } from './hitjuice';

/**
 * Phản ứng trúng đòn phía client (chỉ trình bày, không đổi kết quả hay vị trí logic):
 * - hit-stop riêng từng thực thể: animation khựng lại, các thực thể khác vẫn chạy;
 * - chớp sáng: tạm thay material của các mesh bằng material dùng chung; ở Thủy Mặc thay bằng mực thấm từ viền thân (`render/style/thuymac/hurt.ts`),
 *   không đổi material nên giữ nguyên chất liệu và dáng nhân vật;
 * - giật lùi: độ lệch hiển thị theo hướng nguồn → đích, tắt dần về 0;
 * - rung thân: dao động nhỏ trong khung cục bộ của model.
 */

/** Trần khựng (K-7): 90 ms. Bảng theo cấp đòn nằm ở `hitjuice.ts` (`hitStopOf`). */
const HIT_STOP_MAX = HIT_STOP_CAP;

// Chớp trúng đòn là màu phẳng không đổ bóng: trắng tinh thì che mất hình nhân vật (art bible mục 5, 8), nên dùng màu kem/vàng dịu
// (≈ 60% độ sáng, hậu kỳ nâng lên cream) và chớp ngắn (`HIT_REACT.flashMax`); vẫn đủ rõ để đọc đòn mà còn thấy dáng người.
const FLASH_MAT = new THREE.MeshBasicMaterial({ color: 0x9c8f76 });
const FLASH_MAT_CRIT = new THREE.MeshBasicMaterial({ color: 0xd2a850 });
/**
 * Hằng số hình của phản ứng trúng đòn (chỉ trình bày ở client; chỉnh sống ở Diễn Võ Trường, mô-đun Quái, nhóm `mon.hitReact`):
 * chớp tối đa (giây, kể cả khi khựng lâu hơn), giật lùi (lên đỉnh `knockRise` giây rồi tắt dần mũ `knockDecay`, hết hẳn sau `knockLife`; biên độ
 * m của đòn thường / chí mạng trước hệ số hạng thân), rung thân (biên độ m, tần số rad/s, kéo thêm `shakeTail` giây sau khựng).
 * Khựng (hit-stop) theo bảng cấp đòn dùng chung `HIT_TIER` (packages/shared) nên KHÔNG có núm ở đây.
 */
export const HIT_REACT = tunables('mon.hitReact', {
  flashMax: { v: 0.05, min: 0, max: 0.3, step: 0.005, unit: 's', label: 'dienvo.knob.hitReact.flashMax' },
  knockRise: { v: 0.05, min: 0.005, max: 0.3, step: 0.005, unit: 's', label: 'dienvo.knob.hitReact.knockRise' },
  knockDecay: { v: 9, min: 0.5, max: 40, step: 0.5, unit: '1/s', label: 'dienvo.knob.hitReact.knockDecay' },
  knockLife: { v: 0.6, min: 0.05, max: 2, step: 0.05, unit: 's', label: 'dienvo.knob.hitReact.knockLife' },
  knockAmp: { v: 0.22, min: 0, max: 1.5, step: 0.01, unit: 'm', label: 'dienvo.knob.hitReact.knockAmp' },
  knockCrit: { v: 0.42, min: 0, max: 2, step: 0.01, unit: 'm', label: 'dienvo.knob.hitReact.knockCrit' },
  shakeAmp: { v: 0.05, min: 0, max: 0.3, step: 0.005, unit: 'm', label: 'dienvo.knob.hitReact.shakeAmp' },
  shakeCrit: { v: 0.09, min: 0, max: 0.4, step: 0.005, unit: 'm', label: 'dienvo.knob.hitReact.shakeCrit' },
  shakeHz: { v: 95, min: 10, max: 200, step: 1, unit: 'rad/s', label: 'dienvo.knob.hitReact.shakeHz' },
  shakeTail: { v: 0.1, min: 0, max: 0.5, step: 0.01, unit: 's', label: 'dienvo.knob.hitReact.shakeTail' },
});

export interface HitOpts {
  crit?: boolean;
  /** Đòn nặng (cờ `hv` từ server): khựng lâu hơn, giật lùi và rung mạnh hơn. */
  heavy?: boolean;
  /** Cấp đòn S1 (`DmgMsg.tr`: 0 nhẹ … 3 chiêu cuối): biên độ giật thân theo cấp; vắng = theo cờ `crit`/`heavy`. */
  tier?: number;
  /** Hướng giật lùi trong hệ thế giới (không cần chuẩn hóa). Bỏ trống = không giật lùi. */
  dirX?: number;
  dirZ?: number;
  /** Hệ số giật lùi thêm (ngoài `feel` theo hạng thân). */
  mass?: number;
  /** Trễ trước khi phản ứng (giây), để khớp lúc đạn bay tới. */
  delay?: number;
  /** Khựng (giây, trước hệ số hạng thân) theo bảng K-7; bỏ trống = suy từ `crit`/`heavy`. */
  stop?: number;
  /** Bỏ khựng (vẫn chớp/giật lùi/rung), dùng cho đòn không liên quan tới mình. */
  noStop?: boolean;
  /** Bỏ chớp trắng (cảnh boss: camera sát thân nên chớp che hết hình); vẫn giật lùi/rung. */
  noFlash?: boolean;
}

export class HitReact {
  /** Độ lệch giật lùi hiện tại (hệ thế giới, mét). */
  kx = 0;
  kz = 0;
  /** Độ rung hiện tại (hệ cục bộ của model). */
  shake = 0;
  /** Tham số theo hạng thân (P2-E1): quái nhỏ giật nhiều, boss gần như đứng vững. Chủ model gán khi dựng. */
  feel: HitFeel = HIT_FEEL_HUMAN;
  private stopT = 0;
  private flashT = 0;
  private knockT = Infinity;
  private knockAmp = 0;
  private dirX = 0;
  private dirZ = 0;
  private shakeT = 0;
  private shakeAmp = 0;
  private crit = false;
  // Hai chỗ chờ riêng: đòn nhận vào (react) và khựng của người ra đòn (hitStop), để cái này
  // không đè cái kia. Mỗi chỗ giữ hạn sớm nhất; đòn mới trong lúc chờ chỉ nâng cấp nội dung,
  // không lùi hạn, nên đòn dồn dập vẫn nổ đúng lúc đạn đầu tiên chạm.
  private pendHitT = -1;
  private pendHit: HitOpts = {};
  private pendHitStop = 0;
  private pendStopT = -1;
  private pendStopDur = 0;
  private flashing = false;
  private orig: THREE.Material[] = [];
  /** Thủy Mặc: thời gian mực trúng đòn còn lại (giây) và mức đã ghi lên mesh lần trước (để khỏi ghi lại khi đứng yên ở 0). */
  private inkT = 0;
  private inkLast = 0;
  private inkCritLast = 0;
  /** Chớp bằng mực ở viền (Thủy Mặc + mọi mesh mang material đã gắn `tmHurtInk`) thay cho đổi material màu phẳng. */
  private readonly ink: boolean;

  /**
   * `meshes`: các mesh sẽ chớp sáng. `ink`: ép chế độ chớp (kiểm thử); mặc định = Thủy Mặc và mọi material đã gắn `tmHurtInk`
   * (model khối của quái thường chưa gắn thì vẫn đổi material như style gốc; boss khối đã gắn qua `tmBlockBossMaterial`).
   */
  constructor(
    private meshes: THREE.Mesh[] = [],
    ink?: boolean,
  ) {
    this.ink = ink ?? (FLAGS.thuymac && meshes.length > 0 && meshes.every((m) => hasTmHurt(m.material)));
  }

  get stopped(): boolean {
    return this.stopT > 0;
  }

  /** Bị trúng đòn: khựng + chớp + giật lùi + rung. */
  react(o: HitOpts): void {
    const base =
      o.stop ?? hitStopOf({ crit: !!o.crit, heavy: !!o.heavy, combo3: false, power: 0, ult: false, victimIsMe: false, byMe: false }).target;
    const stop = base * this.feel.stop;
    if (o.delay && o.delay > 0) {
      if (this.pendHitT < 0) {
        this.pendHitT = o.delay;
        this.pendHit = o;
        this.pendHitStop = stop;
      } else {
        this.pendHitT = Math.min(this.pendHitT, o.delay);
        if (stop >= this.pendHitStop) {
          // Giữ khựng nếu một trong các đòn đang chờ có liên quan tới mình.
          this.pendHit = { ...o, noStop: !!o.noStop && !!this.pendHit.noStop };
          this.pendHitStop = stop;
        }
      }
      return;
    }
    this.start(o, stop);
  }

  /** Chỉ khựng (người ra đòn). */
  hitStop(dur: number, delay = 0): void {
    if (delay > 0) {
      if (this.pendStopT < 0) {
        this.pendStopT = delay;
        this.pendStopDur = dur;
      } else {
        this.pendStopT = Math.min(this.pendStopT, delay);
        this.pendStopDur = Math.max(this.pendStopDur, dur);
      }
      return;
    }
    this.stopT = Math.min(HIT_STOP_MAX, Math.max(this.stopT, dur));
  }

  private start(o: HitOpts, stop: number): void {
    // Đang chớp đòn thường mà dính chí mạng thì đổi sang màu chí mạng ngay.
    if (this.ink) {
      this.crit = !!o.crit || (this.crit && this.inkT > 0);
      if (!o.noFlash) this.inkT = TM_HURT_DUR;
    } else {
      if (o.crit && !this.crit && this.flashing) for (const m of this.meshes) m.material = FLASH_MAT_CRIT;
      this.crit = !!o.crit || (this.crit && this.flashing);
      if (!o.noFlash) this.flashT = Math.max(this.flashT, HIT_REACT.flashMax);
    }
    if (!o.noStop) this.stopT = Math.min(HIT_STOP_MAX, Math.max(this.stopT, stop));
    this.shakeT = stop + HIT_REACT.shakeTail;
    const f = this.feel;
    this.shakeAmp = ((o.crit ? HIT_REACT.shakeCrit : HIT_REACT.shakeAmp) + (o.heavy ? f.heavyShake : 0)) * f.shake;
    const len = Math.hypot(o.dirX ?? 0, o.dirZ ?? 0);
    if (len > 1e-4) {
      this.dirX = (o.dirX ?? 0) / len;
      this.dirZ = (o.dirZ ?? 0) / len;
      this.knockAmp = (o.crit ? HIT_REACT.knockCrit : HIT_REACT.knockAmp) * (o.heavy ? f.heavyKnock : 1) * f.knock * Math.max(0.15, Math.min(1, o.mass ?? 1));
      this.knockT = 0;
    }
  }

  /**
   * Gọi mỗi khung với dt thật. Trả về dt dùng cho animation (0 khi đang khựng).
   */
  update(dt: number): number {
    if (this.pendHitT >= 0) {
      this.pendHitT -= dt;
      if (this.pendHitT < 0) {
        this.start(this.pendHit, this.pendHitStop);
        this.pendHit = {};
      }
    }
    if (this.pendStopT >= 0) {
      this.pendStopT -= dt;
      if (this.pendStopT < 0) this.hitStop(this.pendStopDur);
    }

    let animDt = dt;
    if (this.stopT > 0) {
      const used = Math.min(this.stopT, dt);
      this.stopT -= used;
      animDt = dt - used;
    }

    if (this.ink) this.updateInk(dt);
    else {
      if (this.flashT > 0) this.flashT -= dt;
      this.setFlash(this.flashT > 0);
    }

    const life = HIT_REACT.knockLife;
    if (this.knockT < life) {
      this.knockT += dt;
      const t = this.knockT;
      const rise = HIT_REACT.knockRise;
      const f = t < rise ? t / rise : Math.exp(-(t - rise) * HIT_REACT.knockDecay);
      const a = t >= life ? 0 : this.knockAmp * f;
      this.kx = this.dirX * a;
      this.kz = this.dirZ * a;
    }

    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      // Dao động tần số cao, biên độ giảm dần; dùng thời gian còn lại nên không cần đồng hồ riêng.
      this.shake = Math.sin(this.shakeT * HIT_REACT.shakeHz) * this.shakeAmp * Math.min(1, this.shakeT * 8);
    } else this.shake = 0;

    return animDt;
  }

  private setFlash(on: boolean): void {
    if (on === this.flashing) return;
    this.flashing = on;
    if (on) {
      const fm = this.crit ? FLASH_MAT_CRIT : FLASH_MAT;
      for (let i = 0; i < this.meshes.length; i++) {
        this.orig[i] = this.meshes[i]!.material as THREE.Material;
        this.meshes[i]!.material = fm;
      }
    } else {
      for (let i = 0; i < this.meshes.length; i++) this.meshes[i]!.material = this.orig[i]!;
    }
  }

  private updateInk(dt: number): void {
    if (this.inkT > 0) this.inkT = Math.max(0, this.inkT - dt);
    const h = tmHurtLevel(this.inkT);
    const c = h > 0 && this.crit ? 1 : 0;
    if (h === this.inkLast && c === this.inkCritLast) return;
    this.inkLast = h;
    this.inkCritLast = c;
    for (let i = 0; i < this.meshes.length; i++) {
      const u = this.meshes[i]!.userData;
      u[TM_HURT_KEY] = h;
      u[TM_HURT_CRIT_KEY] = c;
    }
  }

  /** Trả material gốc (gọi trước khi bỏ model). */
  reset(): void {
    this.setFlash(false);
    this.inkT = 0;
    this.updateInk(0);
    this.stopT = this.flashT = this.shakeT = 0;
    this.pendHitT = this.pendStopT = -1;
    this.knockT = Infinity;
    this.kx = this.kz = this.shake = 0;
  }
}
