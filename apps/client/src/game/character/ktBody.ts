// Lớp thân bằng code cho animation Tu Tiên của Kiếm tu (kế hoạch anim-tutien, N4/N5/N8): phần pose IK/clip Tripo không với tới được — xoay cả người, bật lùi, nổi,
// nghiêng khinh công. Thuần toán học (giây của clip, đơn vị mét, hệ nhân vật: +Z trước mặt); `TripoV4Player` cộng vào `inner` sau mixer.
// Hằng độ đổ / chỉnh ngực / lớp thân là núm sống ở phòng tập (`ANIM_BODY` = nhóm `anim.body`, `ANIM_CHEST` = `anim.chest`, `ULT_BODY` = `anim.ult`,
// `ANIM_LUNGE` = `anim.lunge`, `base/tune.ts`); ngoài phòng tập là hằng.
import { tunables } from '../../base/tune';

const DEG = Math.PI / 180;

export interface BodyOffset {
  /** Xoay cả người quanh trục đứng (rad), cộng lên hướng pose. */
  spin: number;
  /** Dời dọc hướng nhìn (m, âm = bật lùi). */
  fwd: number;
  /** Nâng thân (m). */
  lift: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/**
 * Mốc theo giây của clip `kt_ult` (khớp `packages/content/data/poses/kt_ult.json`) + độ bật lùi / nâng thân ở nhát giáng (m). Núm `anim.ult` (DV2-2b):
 * chỉ hình ở client, mốc trúng thật của chiêu vẫn do dữ liệu clip/`packages/shared` quyết.
 */
export const ULT_BODY = tunables('anim.ult', {
  spinFrom: { v: 0.62, min: 0, max: 3, step: 0.01, unit: 's', label: 'dienvo.knob.ult.spinFrom' },
  spinTo: { v: 1.24, min: 0, max: 3, step: 0.01, unit: 's', label: 'dienvo.knob.ult.spinTo' },
  hit: { v: 1.45, min: 0, max: 3, step: 0.01, unit: 's', label: 'dienvo.knob.ult.hit' },
  recoilOut: { v: 2.25, min: 0, max: 3, step: 0.01, unit: 's', label: 'dienvo.knob.ult.recoilOut' },
  end: { v: 3.0, min: 0.5, max: 5, step: 0.05, unit: 's', label: 'dienvo.knob.ult.end' },
  recoil: { v: 0.55, min: 0, max: 2, step: 0.01, unit: 'm', label: 'dienvo.knob.ult.recoil' },
  rise: { v: 0.12, min: 0, max: 1, step: 0.01, unit: 'm', label: 'dienvo.knob.ult.rise' },
});

/**
 * Vạn Kiếm Quy Tông: pha 2 xoay trọn một vòng khi đang nổi (tay dang rộng), kết thúc đúng lúc dừng ở khung khựng; pha 4 bật lùi nhanh tại nhát giáng rồi trôi về;
 * thân nâng thêm một nhịp nảy ở nhát giáng. Không đổi vị trí thật (server không biết): chỉ lệch hình trong `inner`.
 */
export function ultBody(u: number, o = ULT_BODY): BodyOffset {
  const spin = smooth((u - o.spinFrom) / (o.spinTo - o.spinFrom)) * Math.PI * 2;
  let fwd = 0;
  let lift = 0;
  if (u >= o.hit) {
    const kIn = smooth((u - o.hit) / 0.1); // vọt lùi trong 0,1 s
    const kOut = smooth((u - o.hit - 0.1) / (o.recoilOut - o.hit - 0.1)); // rồi trôi về
    const k = kIn * (1 - kOut);
    fwd = -o.recoil * k;
    lift = o.rise * k;
  }
  return { spin, fwd, lift };
}

/** Phi kiếm: thân ngả nhẹ về sau lúc kiếm rời tay (phản lực), hồi lại sau mốc trúng. */
export function castBody(u: number, hit = 0.46): BodyOffset {
  const k = smooth((u - (hit - 0.08)) / 0.08) * (1 - smooth((u - hit - 0.05) / 0.45));
  return { spin: 0, fwd: -0.12 * k, lift: 0 };
}

/**
 * Đòn thường: thân lao tới `L` mét từ lúc dồn lực tới khung trúng (`hit`, giây) rồi trôi về — cho cảm giác bước lướt vào đòn (hình trong `inner`, vị trí thật do server).
 */
export function lungeBody(u: number, hit: number, L: number): BodyOffset {
  const kIn = smooth((u - (hit - 0.1)) / 0.1);
  const kOut = smooth((u - hit - 0.08) / 0.4);
  return { spin: 0, fwd: L * kIn * (1 - kOut), lift: 0 };
}
/** Đòn thường kiếm tu (id pose game) → độ lao tới (m): đòn 1 nhẹ, đòn 2 bước lướt, đòn 3 đâm lao. Núm `anim.lunge` (DV2-2b). */
export const ANIM_LUNGE = tunables('anim.lunge', {
  phi_kiem: { v: 0.12, min: 0, max: 1, step: 0.01, unit: 'm', label: 'dienvo.knob.lunge.phi_kiem' },
  phi_kiem_2: { v: 0.28, min: 0, max: 1, step: 0.01, unit: 'm', label: 'dienvo.knob.lunge.phi_kiem_2' },
  phi_kiem_3: { v: 0.42, min: 0, max: 1, step: 0.01, unit: 'm', label: 'dienvo.knob.lunge.phi_kiem_3' },
});
/** Tra theo id pose (cùng object sống với `ANIM_LUNGE`). */
export const KT_LUNGE: Readonly<Record<string, number>> = ANIM_LUNGE;

/** Xoay trọn `turns` vòng quanh trục đứng từ `from` tới `to` (giây), êm hai đầu: Ngự Kiếm Trận, Nghịch Kiếm Chuyển Phong. */
export function spinBody(u: number, from: number, to: number, turns = 1): BodyOffset {
  return { spin: smooth((u - from) / (to - from)) * Math.PI * 2 * turns, fwd: 0, lift: 0 };
}

/** Sét đánh: thân nảy lên một nhịp ở khung trúng (`hit`) rồi hạ, như mặt đất rung dội lại. */
export function thumpBody(u: number, hit: number): BodyOffset {
  const k = smooth((u - hit) / 0.05) * (1 - smooth((u - hit - 0.05) / 0.3));
  return { spin: 0, fwd: 0, lift: 0.1 * k };
}

/**
 * Độ đổ thân trên (núm `anim.body`):
 * - `runLean` (rad): khinh công, góc đổ THÂN TRÊN tới theo tỉ lệ tốc độ chạy [0, 1]. Chia cho xương eo/sống (`RUN_LEAN_BONES`), hông và chân giữ đúng clip chạy:
 *   trước #C59 cả người nghiêng 0,3 rad quanh gốc dưới đất + nảy 2–8 cm, chân trụ phía sau bị nhấc 5–7 cm, chân trước lún (K5), clip chạy đã tự đổ người tới.
 * - `side` / `back` (độ, đổi radian khi đọc): độ đổ (đầu − chậu so với phương đứng) VỀ PHÍA hướng chạy khi chạy ngang so với ngực (chỉ nghiêng nhẹ sang bên)
 *   và khi chạy lùi (ngả nhẹ ra sau so với ngực, gần đứng thẳng).
 * - `gain`: xoay xương eo/sống (`RUN_LEAN_BONES`) một góc θ thì đường đầu − chậu đổ ≈ `gain`·θ (chậu nằm dưới khớp eo nên không đổ theo); đo #C72.
 * - `rate` (1/s): độ mượt của lớp đổ (`TripoV4Player.applyBody`: mỗi khung tiến `min(1, dt·rate)` phần còn lại tới đích).
 */
export const ANIM_BODY = tunables('anim.body', {
  runLean: { v: 0.2, min: 0, max: 0.6, step: 0.01, unit: 'rad', label: 'dienvo.knob.body.runLean' },
  side: { v: 8, min: 0, max: 30, step: 0.5, unit: '°', label: 'dienvo.knob.body.side' },
  back: { v: 6, min: 0, max: 30, step: 0.5, unit: '°', label: 'dienvo.knob.body.back' },
  gain: { v: 0.77, min: 0.3, max: 1.2, step: 0.01, label: 'dienvo.knob.body.gain' },
  rate: { v: 8, min: 1, max: 40, step: 0.5, unit: '1/s', label: 'dienvo.knob.body.rate' },
});
/** Xương nhận độ đổ khinh công (rig Tripo: Hip → Waist → Spine01) và phần chia mỗi xương (tổng 1). Xương đầu là tổ tiên các xương sau (dựng lại ma trận từ nó). */
export const RUN_LEAN_BONES: readonly (readonly [string, number])[] = [
  ['Waist', 0.6],
  ['Spine01', 0.4],
];
export function runBody(speed01: number): { lean: number } {
  return { lean: ANIM_BODY.runLean * clamp01(speed01) };
}

/**
 * Độ đổ thân trên lớp code theo HƯỚNG CHẠY so với ngực (vòng #C72). Trước đây clip `run` đổ sẵn ~27° theo thân (+ khinh công #C59 ở bộ kt), nên chạy
 * lùi (clip phát ngược, #C69) trông như lao tới, chạy ngang mà ngực vặn về mục tiêu thì người đổ ~18° về phía ngực.
 * - `moveAngle` = hướng chạy − hướng hông (rad, quy ước `locoAngleOf`: + = sang +X của nhân vật); `twist` = góc vặn ngực so với hông (#C60); góc chạy so
 *   với NGỰC φ = moveAngle − twist (cái người chơi đọc là "hướng mặt").
 * - `base` = độ đổ đo được của pose nền khung này (đầu − chậu, hệ `inner`: `x` về +X, `z` về trước; clip + vặn ngực + clip chồng, CHƯA có lớp code):
 *   tự đúng cho mọi model/clip, không cần hằng số độ đổ của clip.
 * - Mục tiêu luôn VỀ PHÍA hướng chạy: độ lớn tới = độ đổ đang có khi chạy thẳng (`|base|` + khinh công), ngang `ANIM_BODY.side`, lùi `ANIM_BODY.back`; trộn
 *   cos²/sin² của φ. Phần áp dụng `u` = (1 − f)·`w` với f = cos²φ·cos²(moveAngle) (chỉ nửa trước): chạy thẳng f = 1 nên trả đúng (0, `fwdCode`) như #C59/#C63;
 *   liên tục theo góc, không có ngưỡng nên không bật ở biên 80°/100° của clip ngược.
 * - `fwdCode` = độ đổ khinh công đang dùng (rad, về trước theo hông), `w` ∈ [0, 1] = tỉ lệ đang chạy.
 * Trả góc lớp code (rad, hệ hông) cho `leanSpine`.
 */
export function runLean(
  moveAngle: number,
  twist: number,
  base: { readonly x: number; readonly z: number },
  fwdCode: number,
  w: number,
  out: { x: number; z: number },
): { x: number; z: number } {
  const phi = moveAngle - twist;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  const ca = Math.cos(moveAngle);
  const f = c > 0 && ca > 0 ? c * c * ca * ca : 0;
  const u = (1 - f) * clamp01(w);
  const B = ANIM_BODY;
  const mf = Math.hypot(base.x, base.z) + B.gain * fwdCode;
  const m = c * c * (c > 0 ? mf : B.back * DEG) + s * s * B.side * DEG;
  out.x = (u * (m * Math.sin(moveAngle) - base.x)) / B.gain;
  out.z = (1 - u) * fwdCode + (u * (m * ca - base.z)) / B.gain;
  return out;
}

/** Clip có lớp thân: tên clip trong thư viện → hàm theo giây clip. */
export const BODY_CLIPS: Readonly<Record<string, { fn: (u: number) => BodyOffset; end: number }>> = {
  pose_kt_ult: { fn: (u) => ultBody(u), end: ULT_BODY.end },
  pose_kt_cast_phi_kiem: { fn: (u) => castBody(u), end: 1.0 },
  pose_kt_cast_loi: { fn: (u) => thumpBody(u, 1.3), end: 1.8 },
  pose_kt_ngu_tran: { fn: (u) => spinBody(u, 0.3, 1.3, 1), end: 1.5 },
  pose_kt_ult2: { fn: (u) => thumpBody(u, 1.5), end: 2.6 },
  pose_kt_nghich_phong: { fn: (u) => spinBody(u, 0.12, 0.62, 1), end: 0.9 },
};

/**
 * Chỉnh ngực (#C75, núm `anim.chest`):
 * - `aimMax` (độ, đổi radian khi đọc): trần phần chỉnh ngực bù tư thế vai của clip ở khung chém: clip vẫn giữ phần lớn nhịp vặn vai của nó, chỉ kéo ngực
 *   về hướng ngắm ≤ 15°.
 * - `leanFull` (rad): góc vặn ngực từ đó bù độ đổ đủ 100% (dưới mức này bù tỉ lệ, để lớp bù tắt mượt khi vặn về 0).
 */
export const ANIM_CHEST = tunables('anim.chest', {
  aimMax: { v: 15, min: 0, max: 45, step: 0.5, unit: '°', label: 'dienvo.knob.chest.aimMax' },
  leanFull: { v: 0.15, min: 0.01, max: 0.6, step: 0.01, unit: 'rad', label: 'dienvo.knob.chest.leanFull' },
});

const wrapPi = (a: number): number => {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  else if (a <= -Math.PI) a += Math.PI * 2;
  return a;
};

/**
 * Góc quay thêm cho đốt ngực quanh trục đứng (rad, vòng #C75), từ hướng trước của xương ngực (yaw so với gốc rig), ghi vào `out`:
 * - `lean`: `y0` = sau vặn ngực (#C60) + độ trễ lò xo, TRƯỚC lớp độ đổ thân trên; `y1` = sau độ đổ (chưa có lớp này). Độ đổ quay quanh trục ngang
 *   của HÔNG nên ngực đã vặn bị lệch yaw: bù đủ `y0 − y1` (tỉ lệ theo |`twist`| tới `ANIM_CHEST.leanFull`, hoặc theo `w`), ngực về đúng hướng lần vặn đặt.
 * - `clip`: `twist` = góc vặn đặt (= hướng ngắm − hướng hông khi chạy, 0 khi đứng ra chiêu); `y0 − twist` = phần lệch do tư thế vai của clip. Lúc giữ
 *   hướng ngắm (`w` = trọng số mờ vào/ra) kéo ngực về `twist` thêm tối đa `ANIM_CHEST.aimMax`. Bên gọi quay ngược tay cầm kiếm đúng góc chỉnh để hướng
 *   kiếm (clip đặt theo hướng gốc) không lệch theo ngực.
 */
export function chestAim(y0: number, y1: number, twist: number, w: number, out: { lean: number; clip: number }): { lean: number; clip: number } {
  const ww = clamp01(w);
  const k = Math.max(ww, clamp01(Math.abs(twist) / ANIM_CHEST.leanFull));
  const aim = ANIM_CHEST.aimMax * DEG;
  out.lean = k > 0 ? wrapPi(y0 - y1) * k : 0;
  out.clip = ww > 0 ? Math.max(-aim, Math.min(aim, wrapPi(twist - y0))) * ww : 0;
  return out;
}
