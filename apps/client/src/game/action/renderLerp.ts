// Nội suy hình của nhân vật mình giữa hai bước mô phỏng 30 Hz (vòng #C51): mô phỏng `ActionSim` bước cố định 33 ms, khung vẽ 60–144 Hz. Chép thẳng
// vị trí mô phỏng thì thân, camera và nhịp chạy giật theo 30 Hz (một nửa số khung đứng yên, khung sau nhảy gấp đôi). Ở đây chỉ là TRÌNH BÀY:
// vẽ lerp(trước, sau, alpha) với alpha = phần bước đã tích lũy, chậm hơn mô phỏng đúng một bước (33 ms, chuẩn của nội suy bước cố định).
// Bước dịch chuyển xa (lướt, dịch chuyển tức thời, bị hất) thì NHẢY, không trượt qua quãng đó. Không đụng thời gian / tất định của mô phỏng.

/** Quãng một bước (m) từ đó trở lên coi là dịch chuyển tức thời (lướt tới 7 m/bước): vẽ thẳng vị trí mới, không nội suy. Chạy 6 m/s = 0,2 m/bước. */
export const SNAP_DIST = 1.5;

/** Hằng số xoay mũ của hướng mặt vẽ (1/s): bám hướng mô phỏng nhanh, góc 45° của đường chéo khép trong ~5 khung 60 Hz. */
export const TURN_RATE = 30;
/** Trần tốc độ xoay (rad/s): quay đầu 180° qua 90% trong ~0,13 s, khép hẳn ~0,17 s; không lật trong một khung (≤ 0,43 rad/khung 60 Hz). */
export const TURN_CAP = 26;
/** Sàn tốc độ xoay (rad/s): phần đuôi của xoay mũ vẫn khép hẳn, không lơ lửng lệch vài độ. */
export const TURN_FLOOR = 6;

/** Tư thế vẽ của một thực thể (tái dùng, không cấp phát mỗi khung). */
export interface RenderPose {
  x: number;
  z: number;
  /** Hướng mặt của mô phỏng ở bước mới nhất (chưa làm mượt: lớp trình bày tự xoay về). */
  yaw: number;
  /** Tốc độ mô phỏng của bước cuối (m/s) = quãng bước / ACTION_DT; không tính theo khung vẽ nên không nhấp nháy 0 ↔ 2v. */
  speed: number;
  /** Bước cuối là dịch chuyển tức thời (≥ `SNAP_DIST`): vẽ nhảy, tốc độ của bước đó không dùng cho hoạt ảnh. */
  snap: boolean;
}

/** Tư thế vẽ tại `alpha` ∈ [0, 1] giữa vị trí trước bước (px, pz) và sau bước (cx, cz). Ghi vào `out`, trả `out`. */
export function lerpPose(out: RenderPose, px: number, pz: number, cx: number, cz: number, yaw: number, alpha: number, dt: number): RenderPose {
  const dx = cx - px;
  const dz = cz - pz;
  const d = Math.hypot(dx, dz);
  out.yaw = yaw;
  if (d >= SNAP_DIST) {
    out.x = cx;
    out.z = cz;
    out.speed = 0;
    out.snap = true;
    return out;
  }
  const a = alpha > 0 ? (alpha < 1 ? alpha : 1) : 0;
  out.x = px + dx * a;
  out.z = pz + dz * a;
  out.speed = dt > 0 ? d / dt : 0;
  out.snap = false;
  return out;
}

/** Góc gói về (−π, π]. */
export function wrapAngle(a: number): number {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  else if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Xoay hướng mặt vẽ `cur` về `goal` trong `dt` giây: xoay mũ (`TURN_RATE`), kẹp trong [`TURN_FLOOR`, `TURN_CAP`] rad/s, không vượt đích.
 * `cur` không phải số (lần đầu) thì nhận thẳng `goal`.
 */
export function slewYaw(cur: number, goal: number, dt: number, rate = TURN_RATE, cap = TURN_CAP, floor = TURN_FLOOR): number {
  if (!Number.isFinite(cur)) return goal;
  const d = wrapAngle(goal - cur);
  const ad = Math.abs(d);
  if (ad < 1e-5 || !(dt > 0)) return ad < 1e-5 ? goal : cur;
  const want = ad * (1 - Math.exp(-rate * dt));
  const step = Math.min(ad, Math.min(cap * dt, Math.max(floor * dt, want)));
  return wrapAngle(cur + Math.sign(d) * step);
}
