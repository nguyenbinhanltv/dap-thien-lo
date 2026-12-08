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

/**
 * Giữ hướng mặt VẼ trên hướng ngắm của chiêu / đòn thường (vòng #C55). Mô phỏng chỉ quay `yaw` về mục tiêu đúng MỘT bước khi ra chiêu (bước sau đi
 * tiếp thì `yaw` = hướng chạy), còn đòn thường lúc đang chạy không quay; nên thân chạy một hướng mà VFX bắn hướng khác. Ở đây lớp trình bày giữ
 * mặt về hướng ngắm từ lúc cue `cast` tới mốc trúng cuối (`holdSec`, lấy từ dữ liệu chiêu / khung chém của clip), rồi xoay về hướng chạy qua
 * `slewYaw` (có trần). Chân vẫn theo hướng đi: entities chọn clip chạy ngang/lùi theo hướng mặt so với vận tốc. Không đụng mô phỏng.
 * Thời gian đo bằng giây trận của nguồn (`CueSource.time`: đã tính tốc độ phát lại và hit-stop), không cấp phát.
 */
export class AimHold {
  /** Hướng ngắm đang giữ (rad). */
  yaw = 0;
  /** Giây trận mà hết giữ; −∞ = không giữ. */
  until = Number.NEGATIVE_INFINITY;
  /** Số thứ tự lần ra chiêu đã đặt hướng đang giữ (vòng #C69). */
  private owner = 0;
  /** Số thứ tự lần ra chiêu MỚI NHẤT (kể cả lần không giữ được vì thiếu dữ liệu chiêu). */
  private latest = 0;

  /**
   * Một lần ra chiêu mới bắt đầu (gọi cho MỌI cue `cast` của mình, trước `start`). Lần ra chiêu không đặt hướng giữ (thiếu dữ liệu, `sec` ≤ 0)
   * vẫn làm `aimFor` thôi trả hướng của chiêu cũ, còn thân vẫn quay theo giữ cũ tới hết (cảm giác #C55 không đổi). Trả số thứ tự của lần này.
   */
  beginCast(): number {
    return ++this.latest;
  }

  /** Bắt đầu giữ `yaw` tới giây trận `now + sec`. Không giữ khi `sec` ≤ 0 hoặc góc không phải số; chiêu mới đè chiêu cũ. */
  start(yaw: number, now: number, sec: number): void {
    if (!(sec > 0) || !Number.isFinite(yaw) || !Number.isFinite(now)) return;
    this.yaw = yaw;
    this.until = now + sec;
    this.owner = this.latest;
  }

  /**
   * Hướng ngắm cho VFX của lần ra chiêu MỚI NHẤT (`FxRunnerEnv.aimYawOf`, #C67): chỉ khi còn giữ VÀ hướng đang giữ do chính lần đó đặt;
   * lần ra chiêu mới không đặt được hướng giữ thì null (timeline lùi về hướng thân), không mượn hướng ngắm của chiêu trước (vòng #C69).
   */
  aimFor(now: number): number | null {
    return now <= this.until && this.owner === this.latest ? this.yaw : null;
  }

  /** Hướng mặt mà tư thế vẽ cần xoay về ở giây trận `now`: hướng ngắm khi còn giữ, không thì hướng của mô phỏng. */
  goal(simYaw: number, now: number): number {
    return now <= this.until ? this.yaw : simYaw;
  }

  /** Còn giữ hướng ngắm ở giây trận `now`. */
  holding(now: number): boolean {
    return now <= this.until;
  }

  clear(): void {
    this.until = Number.NEGATIVE_INFINITY;
  }
}

/**
 * Góc vặn thân trên tối đa (rad) khi ra chiêu lúc đang chạy (vòng #C60): hông và chân giữ hướng chạy, chỉ cột sống / ngực vặn về hướng ngắm.
 * 90° chia cho ba đốt sống (30°/đốt) còn trong tầm vặn của thân trên: ngắm ngang (chạy lướt qua địch, ca hay gặp nhất) chân vẫn chạy thẳng;
 * hướng ngắm xa hơn (chéo sau, sau lưng) thì phần dư mới quay cả thân. Đo #C60: 75° để ngắm ngang 93° còn lệch hông 18°.
 */
export const TWIST_MAX = Math.PI / 2;
/**
 * Tốc độ mờ vào / ra (1/s) của trọng số chỉnh ngực đúng hướng ngắm (vòng #C75): vào trong ~0,08 s từ cue ra chiêu (đòn thường giữ ~0,29 s nên khung chém
 * đã đủ trọng số), ra trong ~0,15 s sau khi hết giữ để vai không bật về tư thế clip.
 */
export const CHEST_AIM_IN = 12;
export const CHEST_AIM_OUT = 7;
/** Tốc độ vẽ (m/s) từ đó coi là đang chạy để tách thân trên / thân dưới khi giữ hướng ngắm (dưới = đứng ra chiêu: quay cả thân như #C55). */
export const TWIST_MOVE_MIN = 0.5;

/**
 * Hướng THÂN (hông, chân, gốc model) khi đang chạy mà giữ hướng ngắm `aim` (vòng #C60). Trước đây cả thân quay về `aim` còn chân vẫn phát clip
 * chạy tới, nên chạy một hướng mà ngắm hướng khác thì bàn chân trượt ngang gần bằng tốc độ chạy. Ở đây thân giữ hướng chạy `move`, phần lệch
 * do ngực vặn (`twistToward`); lệch quá `max` thì thân quay vừa đủ phần dư (liên tục ở biên, không bật). Phía quay theo phía thân đang đứng
 * (`cur`, hướng thân vẽ hiện tại): ngắm thẳng sau lưng (±180°) thì dấu lệch nhiễu qua lại từng khung, chọn theo `move` thân sẽ giật trái/phải.
 * Trả hướng thân đích (rad).
 */
export function bodyYawWhileAiming(aim: number, move: number, max = TWIST_MAX, cur = move): number {
  const d = wrapAngle(aim - move);
  if (Math.abs(d) <= max) return move;
  const side = Number.isFinite(cur) ? wrapAngle(aim - cur) : d;
  return wrapAngle(aim - (side < 0 ? -1 : 1) * max);
}

/**
 * Ngưỡng CHẠY LÙI khi giữ hướng ngắm lúc chạy (rad, vòng #C69): hướng ngắm lệch hướng chạy quá `on` thì hông/chân quay LƯNG về hướng chạy (model
 * phát clip chạy ngược) và ngực vặn phần còn lại (π − lệch ≤ 90°); về dưới `off` mới chạy tới lại. Trễ ±15° quanh 90° (ở 90° cả hai cách đều vừa
 * khít `TWIST_MAX`), trong dải trễ thân chỉ quay phần dư ≤ 15° qua `bodyYawWhileAiming`.
 */
export const AIM_BACK = { on: (105 * Math.PI) / 180, off: (75 * Math.PI) / 180 } as const;

/**
 * Giây trận giữ thêm thế chạy lùi sau khi hết giữ hướng ngắm (vòng #C69): đòn thường giữ ~0,3 s mỗi ~0,5 s, không giữ thêm thì thân quay 180° ra
 * rồi vào mỗi nhát (đo: 600°/s khi chạy chéo sau); 0,35 s vẫn quay 360° giữa hai chiêu cách 0,9 s. Hết giữ thêm thì thân quay về hướng chạy.
 */
export const AIM_BACK_LINGER = 0.6;

/** Có chạy lùi (hông quay lưng về hướng chạy `move`) khi ngắm `aim` không; `was` = khung trước (trễ `AIM_BACK`). */
export function aimRunBack(aim: number, move: number, was: boolean): boolean {
  const d = Math.abs(wrapAngle(aim - move));
  return was ? d > AIM_BACK.off : d > AIM_BACK.on;
}

/**
 * Trễ (rad) quanh biên 45° giữa hai "hướng chân" của `aimLocoSector`: đổi hướng chân khi hướng chạy lệch tâm hướng đang dùng quá 45° + trễ (= 60°).
 */
export const AIM_SECTOR_HYST = (15 * Math.PI) / 180;

/**
 * Hướng chân khi chạy mà giữ hướng ngắm, cho model có clip chạy lùi + chạy ngang riêng (T3 08/12, `CharacterView.hasDirLoco`): một trong bốn góc
 * k ∈ {0, π/2, −π/2, π} (tới, ngang trái, ngang phải, lùi; quy ước `moveAngle`: + = trái) gần nhất với hướng chạy `move` so với hướng ngắm `aim`,
 * trễ `AIM_SECTOR_HYST`; `prev` = hướng chân khung trước (0 khi chưa giữ). Thân (hông/chân) đặt ở `move − k` nên góc chạy so với thân đúng bằng k:
 * clip lùi/ngang chạy dọc trục của nó (không trượt chéo), ngực vặn phần lệch còn lại ≤ 60° (trong `TWIST_MAX`). Model thiếu clip giữ cách cũ
 * (`bodyYawWhileAiming` + `aimRunBack`: chỉ tới / lùi bằng clip chạy phát ngược).
 */
export function aimLocoSector(aim: number, move: number, prev: number, hyst = AIM_SECTOR_HYST): number {
  const rel = wrapAngle(move - aim);
  const Q = Math.PI / 2;
  if (Math.abs(wrapAngle(rel - prev)) <= Q / 2 + hyst) return prev;
  // làm tròn theo trị tuyệt đối: ±135° đều ra lùi (`Math.round` làm tròn −1,5 lên −1: chéo sau trái ra lùi mà chéo sau phải ra ngang phải)
  const k = Math.sign(rel) * Math.round(Math.abs(rel) / Q);
  return k === 0 ? 0 : Math.abs(k) === 2 ? Math.PI : k * Q;
}

/**
 * Trễ (rad) khi chọn CLIP chân theo góc chạy so với THÂN ĐANG VẼ (`locoDirOfSector`, T3): thân quay giữa hai ô trong vài khung thì clip đổi ở giữa
 * đường (45° + trễ) thay vì chờ bộ lọc 0,15 s; nhỏ vì lúc chạy đều góc nằm đúng tâm ô.
 */
export const LOCO_SNAP_HYST = (5 * Math.PI) / 180;

/** Ô hướng (0, ±π/2, π; + = trái) → hướng chân của bảng clip (`states.ts`: tới / ngang trái / ngang phải / lùi). */
export function locoDirOfSector(k: number): 'forward' | 'left' | 'right' | 'back' {
  return k === 0 ? 'forward' : Math.abs(k) > 2 ? 'back' : k > 0 ? 'left' : 'right';
}

/** Góc vặn ngực (rad, + = cùng chiều tăng yaw) để ngực của thân đang hướng `body` nhìn về `aim`, kẹp trong ±`max`. */
export function twistToward(aim: number, body: number, max = TWIST_MAX): number {
  const d = wrapAngle(aim - body);
  return d > max ? max : d < -max ? -max : d;
}

/** Hướng (rad, quy ước `atan2(dx, dz)` của mô phỏng) từ (x, z) tới (tx, tz); NaN khi hai điểm trùng nhau (không có hướng ngắm). */
export function aimYaw(x: number, z: number, tx: number, tz: number): number {
  const dx = tx - x;
  const dz = tz - z;
  return dx * dx + dz * dz > 1e-6 ? Math.atan2(dx, dz) : Number.NaN;
}

/**
 * Giây giữ hướng ngắm sau cue `cast` của mình: chiêu = mốc trúng CUỐI của chiêu (`hitAt`, giây từ lúc ra chiêu: chuẩn bị + các nhát chém),
 * chiêu vận công (`cast` > 0: mô phỏng đánh ở cuối lúc vận) thì tới hết `cast`; đòn thường (`basic`) = khung chém của clip đòn thường
 * (`basicLead`). Không có dữ liệu chiêu (Linh Bạn ra đòn hộ, cue lạ) = 0: không giữ, thân người chơi không quay theo đòn của Linh Bạn.
 */
export function aimHoldSec(
  skill: string,
  defOf: (skill: string) => { readonly hitAt?: readonly number[]; readonly cast?: number } | undefined,
  basicLead: number,
): number {
  if (skill === 'basic') return basicLead;
  const d = defOf(skill);
  if (!d) return 0;
  let m = d.cast !== undefined && d.cast > 0 ? d.cast : 0;
  for (const v of d.hitAt ?? []) if (v > m) m = v;
  return m;
}
