// Cổng bật/tắt từng LỚP XỬ LÝ SAU MIXER của nhân vật người (DV2-2b, Diễn Võ Trường mô-đun Nhân vật) + kiểu số đọc trọng số mỗi khung.
// Thứ tự áp thật trong một khung (SkinnedCharacter.update → TripoV4Player.update):
//   mixer → bám đất (độ cao địa hình dưới hai chân) → khóa chân trụ (#C66) → hạ hông (#C78) → vặn ngực (#C60)
//   → lò xo cổ/lưng (S2/#C62/#C65, `overlap.ts`) → lớp thân chiêu (xoay/lao/nâng, `ktBody.ts`) → độ đổ khi chạy (#C59/#C72) → chỉnh ngực (#C75).
// Tắt một lớp = bỏ PHẦN ÁP của nó lên xương (trạng thái bên trong vẫn chạy), nên bật lại ở cùng khung (kể cả lúc Dừng) về đúng hình cũ.
// Ngoài phòng tập và ở bản build `tunables()` trả object hằng (mọi lớp `true`): game đọc `ANIM_LAYERS.<lớp>` như một hằng, không có nhánh tốn kém.
import { tunables } from '../../base/tune';

/** Các lớp theo đúng thứ tự áp. */
export const ANIM_LAYER_IDS = ['ground', 'footPin', 'hipDrop', 'twist', 'spring', 'body', 'lean', 'chest'] as const;
export type AnimLayerId = (typeof ANIM_LAYER_IDS)[number];

/** Bật/tắt từng lớp (nhóm sổ núm `anim.layers`; Thanh tra mô-đun Nhân vật, mục "Lớp xử lý"). */
export const ANIM_LAYERS = tunables('anim.layers', {
  ground: { v: true, label: 'dienvo.knob.layers.ground' },
  footPin: { v: true, label: 'dienvo.knob.layers.footPin' },
  hipDrop: { v: true, label: 'dienvo.knob.layers.hipDrop' },
  twist: { v: true, label: 'dienvo.knob.layers.twist' },
  spring: { v: true, label: 'dienvo.knob.layers.spring' },
  body: { v: true, label: 'dienvo.knob.layers.body' },
  lean: { v: true, label: 'dienvo.knob.layers.lean' },
  chest: { v: true, label: 'dienvo.knob.layers.chest' },
});

/**
 * Trọng số ĐANG ÁP của một lớp ở khung gần nhất: `w` ∈ [0, 1] (0 = lớp tắt hoặc không có gì để áp) và `v` = độ lớn vật lý (đơn vị ở
 * `LAYER_UNIT`). Định nghĩa `w`: bám đất = trọng số bật dần (chỉ khi địa hình dưới chân lệch ≥ 1 mm), khóa chân = trọng số ghim lớn nhất hai chân,
 * hạ hông = độ hạ / trần `dropMax`, vặn ngực = |góc| / 90°, lò xo = góc trễ lớn nhất / trần `max` của xương đó, lớp thân = 1 khi clip có lớp thân
 * đang chạy, độ đổ = góc đổ / `runLean`, chỉnh ngực = |góc| / `aimMax`.
 */
export interface LayerW {
  w: number;
  v: number;
}
export type LayerRead = Record<AnimLayerId, LayerW>;

/** Đơn vị của `v` từng lớp (hiển thị). */
export const LAYER_UNIT: Readonly<Record<AnimLayerId, 'cm' | '°' | 's'>> = {
  ground: 'cm',
  footPin: 'cm',
  hipDrop: 'cm',
  twist: '°',
  spring: '°',
  body: 's',
  lean: '°',
  chest: '°',
};

export function emptyLayerRead(): LayerRead {
  const o = {} as LayerRead;
  for (const id of ANIM_LAYER_IDS) o[id] = { w: 0, v: 0 };
  return o;
}

/** Ghi một lớp (kẹp `w` vào [0, 1]); lớp đang tắt luôn ghi 0. */
export function putLayer(out: LayerRead, id: AnimLayerId, w: number, v: number): void {
  const on = ANIM_LAYERS[id];
  const o = out[id];
  o.w = on && Number.isFinite(w) ? Math.max(0, Math.min(1, w)) : 0;
  o.v = on && Number.isFinite(v) ? v : 0;
}

/** Một chân đang ghim (thế giới, XZ) cho lớp vẽ kiểm tra. */
export interface PinMark {
  locked: boolean;
  x: number;
  z: number;
  w: number;
}

/**
 * Tư thế đọc cho lớp vẽ kiểm tra (chỉ phòng tập): hướng (yaw thế giới, rad, quy ước `atan2(x, z)`) của hông / ngực / hướng ngắm và hai chỗ ghim.
 * `aim` = hướng hông + góc vặn đặt (mục tiêu của lớp vặn/chỉnh ngực); `hasAim` false khi không vặn và không giữ hướng ngắm.
 */
export interface LabPose {
  hip: number;
  chest: number;
  aim: number;
  hasAim: boolean;
  /** Có rig người (vặn/ngực đo được). */
  ok: boolean;
  pinR: PinMark;
  pinL: PinMark;
}

export function emptyLabPose(): LabPose {
  return { hip: 0, chest: 0, aim: 0, hasAim: false, ok: false, pinR: { locked: false, x: 0, z: 0, w: 0 }, pinL: { locked: false, x: 0, z: 0, w: 0 } };
}

/** Một chân theo clip cho phòng di chuyển (DV2-2c): ghim, trọng số ghim, độ nhấc cổ chân của CLIP so với lúc nghỉ (m), cổ chân clip đi tới (+) / lùi (≤ 0). */
export interface GaitFoot {
  locked: boolean;
  w: number;
  lift: number;
  fwd: number;
}

/** Điểm thế giới (m). */
export interface GaitPt {
  x: number;
  y: number;
  z: number;
}

/**
 * Số đọc dáng đi mỗi khung cho phòng di chuyển (DV2-2c, `game/dienvo/gait.ts`; chỉ phòng tập đọc, không cấp phát, không tính lại gì của lớp).
 * Mọi vị trí/yaw ở hệ thế giới (yaw quy ước `atan2(x, z)`), lấy SAU mọi lớp sau mixer của khung. Định nghĩa chép từ harness các vòng polish #C66–#C78.
 */
export interface GaitRead {
  /** Có rig người (chân IK + ghim). */
  ok: boolean;
  /** Gốc nhân vật + yaw gốc. */
  root: GaitPt;
  yaw: number;
  /** Trọng số hiệu dụng của clip chạy / clip đi đang phát (0 = không phát). */
  run: number;
  walk: number;
  /** Cổ chân phải / trái (xương `foot`), chậu (`hips`), đầu. */
  rf: GaitPt;
  lf: GaitPt;
  hips: GaitPt;
  head: GaitPt;
  /** Độ duỗi chân hiện = |đùi − cổ chân| / (đùi + cẳng); ≥ 0,999 = IK kẹp hết tầm (chân khóa thẳng). */
  reachR: number;
  reachL: number;
  pinR: GaitFoot;
  pinL: GaitFoot;
  /** Hạ hông đang áp (#C78), m thế giới (độ hạ của rig × tỉ lệ model, như harness #C78). */
  drop: number;
  /** Hướng trước của xương ngực trên cùng (Spine02, #C75). */
  chest: number;
  /** Hướng đường vai (`l_upperarm` → `r_upperarm` xoay −90°) và đường đùi (hông). */
  shoulder: number;
  hip: number;
  /** Hướng lưỡi kiếm (chiếu ngang) + độ dài phần ngang của vectơ lưỡi (≤ 0,3 = kiếm dựng đứng, không tính hướng). */
  blade: number;
  bladeH: number;
}

export function emptyGaitRead(): GaitRead {
  const p = (): GaitPt => ({ x: 0, y: 0, z: 0 });
  const f = (): GaitFoot => ({ locked: false, w: 0, lift: 0, fwd: 0 });
  return { ok: false, root: p(), yaw: 0, run: 0, walk: 0, rf: p(), lf: p(), hips: p(), head: p(), reachR: 0, reachL: 0, pinR: f(), pinL: f(), drop: 0, chest: 0, shoulder: 0, hip: 0, blade: 0, bladeH: 0 };
}
