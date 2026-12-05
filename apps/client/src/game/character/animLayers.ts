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
