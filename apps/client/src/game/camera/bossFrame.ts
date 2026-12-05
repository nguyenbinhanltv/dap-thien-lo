// Khung boss: camera trận lùi xa (và nâng tâm nhìn chút ít) khi Ải Chủ / tinh anh CAO đang giao chiến, để đỉnh đầu nó không tràn mép trên khung.
// Dùng chung cho camera chơi tay / Biển Quái (`FollowCam`, followCam.ts) và camera đạo diễn của Phát lại (`Director`, director.ts); phép đo
// tràn khung của Diễn Võ Trường (`gameCamPose`, dienvo/monLab.ts) gọi đúng các hàm này nên số cờ đo được khớp camera game.
//
// Công thức (giải đúng hình học, không đoán hệ số): camera nhìn xuống góc `pitch`, FOV dọc `fov`, tâm nhìn cao `ty` so với mặt đất, khoảng cách `d`.
// Tia mép trên khung chúc xuống `α = pitch − fov/2 · (1 − edge)` so với phương ngang (`edge` = lề chừa dưới mép, phần nửa khung). Điểm đỉnh quái
// (cao `H = top + pad`, nằm trước tâm nhìn `f = min(aheadMax, lệch của gốc quái) + reach·top` m theo phương nhìn) lọt khung khi tia từ camera tới nó
// chúc xuống ít nhất `α`:
//   ty + L + d·sin(pitch) − H ≥ tan(α) · (d·cos(pitch) + f),   với L = lift · (d − d0) (tâm nhìn nâng theo phần lùi thêm so với khoảng cách gốc d0)
//   ⇒ d ≥ (H − ty + tan(α)·f + lift·d0) / (sin(pitch) − tan(α)·cos(pitch) + lift).
// Tuyến tính theo d nên tính thẳng, không lặp. Hệ số lùi = clamp(d_cần / d0, 1, maxMul): quái thấp tự cho 1 (không đổi gì), không có bậc thang ở
// ngưỡng nên không dao động; chiều cao quái lấy từ hộp bao THẬT của model đã nạp (`MonsterView.height` × scale) + độ bay lơ lửng đang hiển thị.
// So với đề xuất `dist × clamp(top/4, 1, 1.8)`: cùng dạng "nhân khoảng cách có trần", nhưng tính theo góc nghiêng / FOV / chỗ đứng thật của quái
// (quái lệch về phía xa camera cần lùi nhiều hơn, quái phía gần ít hơn; góc nghiêng khác thì hệ số khác) và dùng được nguyên cho camera Phát lại (nghiêng 0,4 rad).
import { tunables } from '../../base/tune';

/**
 * Núm khung boss (Diễn Võ Trường, mô-đun Trận, nhóm `cam.bossFrame`). Mặc định chốt bằng phép đo "Mở tất cả" của mô-đun Quái: Chơi tay 37 → 1 cờ
 * tràn khung (còn Vân Hải Kình Vương ở hướng xấu nhất), khoảng cách xa nhất 12 m × 1,8 = 21,6 m (người chơi còn cao ~11% khung, 12 m là ~15%).
 */
export const BOSS_FRAME = tunables('cam.bossFrame', {
  on: { v: true, label: 'dienvo.knob.bossFrame.on' },
  /** Ngưỡng: Ải Chủ / tinh anh thấp hơn chừng này (m, đỉnh model so với mặt đất) không làm camera đổi. Quái lính thường không bao giờ tính. */
  minTop: { v: 4, min: 0, max: 15, step: 0.1, unit: 'm', label: 'dienvo.knob.bossFrame.minTop' },
  /** Khoảng chừa thêm trên đỉnh model (m): tư thế đòn vươn cao hơn tư thế gốc, thanh máu/bảng tên trên đầu. */
  pad: { v: 0.6, min: 0, max: 4, step: 0.1, unit: 'm', label: 'dienvo.knob.bossFrame.pad' },
  /** Lề dưới mép trên khung, phần của nửa FOV dọc (0,06 ≈ 3% chiều cao khung). */
  edge: { v: 0.06, min: 0, max: 0.4, step: 0.01, label: 'dienvo.knob.bossFrame.edge' },
  /** Nâng tâm nhìn (m) cho mỗi mét lùi thêm: khung trượt lên theo boss, đỡ phải lùi xa; người chơi tụt xuống chút ít trên màn. */
  lift: { v: 0.1, min: 0, max: 0.5, step: 0.01, label: 'dienvo.knob.bossFrame.lift' },
  /** Trần hệ số lùi (× khoảng cách gốc): 12 m chơi tay → tối đa 21,6 m; Biển Quái 26 m → 46,8 m (thực tế cần ≤ 1,2×). */
  maxMul: { v: 1.8, min: 1, max: 3, step: 0.05, label: 'dienvo.knob.bossFrame.maxMul' },
  /** Kẹp phần quái lệch về phía xa khỏi tâm nhìn (m): quái ở xa hơn chừng này đằng nào cũng ra ngoài khung, không kéo camera ra tận trần. */
  aheadMax: { v: 4, min: 0, max: 20, step: 0.5, unit: 'm', label: 'dienvo.knob.bossFrame.aheadMax' },
  /**
   * Điểm cao nhất của model không nằm trên trục gốc: lưng gù, cánh, đuôi vươn ra sau. Giả định nó lệch về phía XA camera `reach × đỉnh` m (không biết
   * hướng nên lấy phía xấu). Phép đo Mở tất cả (05/12): điểm cao nhất lệch về phía xa 1,6–1,9 m ở Ải Chủ 6,5–7,5 m; 0,2 (+ `pad`) đủ cho mọi Ải Chủ
   * trừ Vân Hải Kình Vương (đuôi cá voi lệch ~5 m: cần > 2× khoảng cách ở hướng xấu nhất, vượt trần; trong trận thật nó quay về người chơi và lọt khung).
   */
  reach: { v: 0.2, min: 0, max: 1, step: 0.05, label: 'dienvo.knob.bossFrame.reach' },
  /** Chơi tay / Biển Quái: quái cao bắt đầu tính khi cách người chơi ≤ `engageR` m, thôi tính khi > `releaseR` m (trễ, không bật tắt ở mép). */
  engageR: { v: 12, min: 2, max: 60, step: 0.5, unit: 'm', label: 'dienvo.knob.bossFrame.engageR' },
  releaseR: { v: 16, min: 2, max: 80, step: 0.5, unit: 'm', label: 'dienvo.knob.bossFrame.releaseR' },
  /** Tốc độ trượt hệ số lùi (1/s): lùi ra nhanh (boss xuất hiện / lao tới), vào lại chậm (boss chết / rời xa) để không "thở" theo bước chạy. */
  rise: { v: 2.5, min: 0.1, max: 20, step: 0.1, unit: '1/s', label: 'dienvo.knob.bossFrame.rise' },
  fall: { v: 0.8, min: 0.05, max: 20, step: 0.05, unit: '1/s', label: 'dienvo.knob.bossFrame.fall' },
});

/** Phần tư thế camera cần cho phép tính (khớp `DirectorPose` của director.ts; khai riêng để director.ts import file này không thành vòng). */
export interface FramePose {
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  pitch: number;
  fov: number;
}

/** Một quái cao để khung: vị trí (m, thế giới) và đỉnh model so với mặt đất (m). */
export interface TallFoe {
  x: number;
  z: number;
  top: number;
}

/** Lớp hình tối thiểu của quái cần để đo đỉnh (khớp `MonVis` của entityVis.ts, không import để khỏi vòng phụ thuộc). */
export interface TallVis {
  model: { height: number; def: { boss?: boolean; elite?: boolean } };
  hover?: number;
}

/**
 * Đỉnh model (m so với mặt đất) của quái nếu nó được tính cho khung boss, không thì 0: chỉ Ải Chủ / tinh anh (theo `def`), và cao từ `minTop`.
 * `model.height` = hộp bao của model đã nạp (LOD0, tư thế gốc) × scale; cộng độ bay lơ lửng đang hiển thị (`hover`, Vân Hải Kình Vương bay 5 m).
 */
export function tallTopOf(v: TallVis | undefined | null): number {
  if (!v || !BOSS_FRAME.on) return 0;
  const d = v.model.def;
  if (!d.boss && !d.elite) return 0;
  const top = v.model.height + Math.max(0, v.hover ?? 0);
  return top >= BOSS_FRAME.minTop ? top : 0;
}

/**
 * Khoảng cách camera nhỏ nhất (m) để đỉnh `foe.top` (+ `pad`) nằm dưới mép trên khung của tư thế `p` (tâm nhìn, yaw, nghiêng, FOV; `p.dist` bỏ qua),
 * khi tâm nhìn nâng `lift` m cho mỗi mét vượt `d0`. Xem công thức đầu file. Góc nghiêng quá nông để lùi giúp được thì trả `Infinity`.
 */
export function tallNeedDist(p: FramePose, foe: TallFoe, d0: number): number {
  const o = BOSS_FRAME;
  const ahead = (foe.x - p.tx) * Math.sin(p.yaw) + (foe.z - p.tz) * Math.cos(p.yaw);
  const f = Math.min(o.aheadMax, ahead) + o.reach * foe.top;
  const half = (p.fov * Math.PI) / 360;
  const t = Math.tan(p.pitch - half * (1 - o.edge));
  const den = Math.sin(p.pitch) - t * Math.cos(p.pitch) + o.lift;
  if (!(den > 1e-3)) return Infinity;
  return (foe.top + o.pad - p.ty + t * f + o.lift * d0) / den;
}

/** Hệ số lùi đích (≥ 1, ≤ `maxMul`) cho tư thế gốc `p` (khoảng cách gốc `d0`) và các quái cao `foes`; không có quái / tắt núm = 1. */
export function tallMul(p: FramePose, foes: readonly TallFoe[], d0: number, n = foes.length): number {
  const o = BOSS_FRAME;
  if (!o.on || !(d0 > 0) || n <= 0) return 1;
  let need = 0;
  for (let i = 0; i < n; i++) need = Math.max(need, tallNeedDist(p, foes[i]!, d0));
  return Math.min(o.maxMul, Math.max(1, need / d0));
}

/** Độ nâng tâm nhìn (m) ứng với hệ số lùi `mul` trên khoảng cách gốc `d0` (cùng `lift` mà `tallNeedDist` đã giả định). */
export function tallLift(mul: number, d0: number): number {
  return BOSS_FRAME.lift * d0 * Math.max(0, mul - 1);
}

/** Trượt hệ số lùi về đích: ra nhanh (`rise`), vào chậm (`fall`); ổn định với mọi dt. */
export function stepTallMul(cur: number, goal: number, dt: number): number {
  if (!(dt > 0)) return cur;
  const rate = goal > cur ? BOSS_FRAME.rise : BOSS_FRAME.fall;
  const next = cur + (goal - cur) * (1 - Math.exp(-dt * rate));
  return Math.abs(next - goal) < 1e-4 ? goal : next;
}

/** Trễ bám quái cao theo khoảng cách tới người chơi: đang bám thì giữ tới `releaseR`, chưa bám thì vào khi ≤ `engageR`. */
export function tallEngaged(was: boolean, dist: number): boolean {
  return dist <= (was ? Math.max(BOSS_FRAME.releaseR, BOSS_FRAME.engageR) : BOSS_FRAME.engageR);
}

/** Thực thể sân khấu tối thiểu để dò quái cao (khớp `StageEnt` của replay.ts). */
export interface TallEnt {
  idx: number;
  side: 'A' | 'B';
  alive: boolean;
  x: number;
  z: number;
}

/**
 * Dò quái cao đang giao chiến mỗi khung, không cấp phát: giữ mảng `foes` tái dùng (`n` phần tử đầu có nghĩa) và tập thực thể đang bám (trễ
 * `engageR` / `releaseR`). `cand(e)` lọc rẻ trước khi tra lớp hình (Ải Chủ / tinh anh); `visOf(idx)` trả lớp hình để đo đỉnh (`tallTopOf`).
 */
export class TallTracker {
  readonly foes: TallFoe[] = [];
  n = 0;
  private readonly on = new Set<number>();

  /** Quét `ents` quanh người chơi (px, pz); `px` không hữu hạn = không xét khoảng cách (Phát lại: khung đạo diễn đã bao mọi đối tượng). */
  scan(ents: readonly TallEnt[], px: number, pz: number, cand: (e: TallEnt) => boolean, visOf: (idx: number) => TallVis | undefined | null): number {
    let n = 0;
    if (BOSS_FRAME.on) {
      for (let i = 0; i < ents.length; i++) {
        const e = ents[i]!;
        const was = this.on.has(e.idx);
        const top = e.alive && e.side === 'B' && cand(e) ? tallTopOf(visOf(e.idx)) : 0;
        if (!(top > 0) || (Number.isFinite(px) && !tallEngaged(was, Math.hypot(e.x - px, e.z - pz)))) {
          if (was) this.on.delete(e.idx);
          continue;
        }
        if (!was) this.on.add(e.idx);
        const f = this.foes[n] ?? (this.foes[n] = { x: 0, z: 0, top: 0 });
        f.x = e.x;
        f.z = e.z;
        f.top = top;
        n++;
      }
    } else this.on.clear();
    this.n = n;
    return n;
  }

  reset(): void {
    this.on.clear();
    this.n = 0;
  }
}
