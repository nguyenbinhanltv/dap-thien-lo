// VFX Thủy Mặc (kế hoạch 30/11, PR1): thư viện mẫu sự kiện timeline dùng chung cho 9 hướng tu, thay cho việc viết tay từng chiêu.
// Mỗi mẫu trả MỘT sự kiện (hoặc mảng) theo schema `packages/shared/src/fxtimeline.ts`; ghép lại thành `events` của chiêu.
// Ngôn ngữ: nét cọ (brush) + loang mực (smoke) + vẩy mực (hạt mực rơi) + giấy xé (nét cọ rách, tan sớm) + kim tuyến (hạt nhấn) + lõi ngà (chớp ngắn duy nhất cộng sáng).
// Đỏ/cam KHÔNG dùng: tông chỉ là body/rim/core/accent/shadow của bảng hướng tu (Thủy Mặc tô lại ở `render/style/thuymac/vfxPalette.ts`).
// Seed >= 1000 để bộ sinh chạy lại an toàn (bỏ mesh seed >= 1000 rồi dựng lại, như kiem-tu.mjs).
const r2 = (x) => Math.round(x * 100) / 100;
let seq = 1000;
/** Đặt lại bộ đếm seed (mỗi chiêu bắt đầu từ cùng giá trị để kết quả tất định). */
export const resetSeed = (n = 1000) => {
  seq = n;
};
const nextSeed = () => seq++;

/**
 * Nét cọ: dải mực đầu nặng đuôi khô. `arc` = true dùng cung 120°. `scale` là chiều dài (m) ở scale 1 (bề rộng ≈ 0,34 × dài).
 * `dry` 0..1 (độ khô, mặc định 0,6 trong shader), `ragged` 0..1 độ rách mép.
 */
export function brushStroke(o = {}) {
  const { arc = false, ...rest } = o;
  return {
    type: 'mesh',
    shape: arc ? 'brush_arc' : 'brush',
    t: 0,
    dur: 0.5,
    at: 'target',
    sweep: 0.3,
    erodeFrom: 0.5,
    ragged: 0.5,
    tone: 'body',
    alpha: 0.9,
    tier: 0,
    seed: nextSeed(),
    ...rest,
  };
}

/** Nét mực nền nằm dưới nét màu (tối, hẹp hơn, khô nhiều hơn): cho cạnh sắc đọc được trên giấy sáng. */
export function inkUnder(o = {}) {
  const { scale = 3, scaleTo, ...rest } = o;
  return brushStroke({ tone: 'shadow', alpha: 0.75, ragged: 0.8, sweep: 0.34, erodeFrom: 0.4, ...rest, scale: r2(scale * 0.96), ...(scaleTo ? { scaleTo: r2(scaleTo * 0.96) } : {}) });
}

/** Loang mực dưới đất (khói toon phẳng, nở rồi tan theo nhiễu). `r` = bán kính (m). */
export function inkBloom({ t = 0, dur = 0.9, at = 'target', offset = [0, 0.05, 0], r = 2, tone = 'body', alpha = 0.55, fit } = {}) {
  // `fit: 'area'`: `r` là tỉ lệ theo bán kính vùng của chiêu (không phải mét).
  return { type: 'mesh', shape: 'smoke', t, dur, at, offset, scale: r2(r), scaleTo: r2(r * 1.25), sweep: 0.35, erodeFrom: 0.45, ragged: 0.7, tone, alpha, tier: 0, seed: nextSeed(), ...(fit ? { fit } : {}) };
}

/** Vẩy mực: giọt mực rơi cung ngắn quanh điểm đánh (hạt `dust` tông bóng, có trọng lực). */
export function splatter({ t = 0, at = 'target', offset = [0, 1, 0], n = 22, speed = 5, spread = 1, life = 0.45, size = 0.09, tone = 'shadow' } = {}) {
  return { type: 'particles', kind: 'dust', t, n, speed, spread, life, size, at, offset, tone, grav: 9, tier: 1 };
}

/** Kim tuyến: mảnh nhỏ nhọn lấp lánh (hạt `spark` tông nhấn), ít và nhỏ (< 5% diện tích). */
export function goldFleck({ t = 0, at = 'target', offset = [0, 1.2, 0], n = 10, speed = 3, life = 0.6, size = 0.045 } = {}) {
  return { type: 'particles', kind: 'spark', t, n, speed, spread: 1, life, size, at, offset, tone: 'accent', grav: 1.5, tier: 1 };
}

/** Lõi ngà: chớp ngắn báo điểm trúng (+30 ms), CHIÊU DUY NHẤT cộng sáng của Thủy Mặc. */
export function coreFlash({ t = 0.03, at = 'target', offset = [0, 1.6, 0], scale = 1.4 } = {}) {
  return { type: 'mesh', shape: 'burst', t, dur: 0.1, at, offset, scale: r2(scale), billboard: true, sweep: 0, tone: 'core', alpha: 0.9, tier: 0, camFade: true, seed: nextSeed() };
}

/** Giấy xé: nét cọ rất rách, tan sớm theo sợi giấy (viền kim tuyến ở rìa tan): mép đổi pha cho chiêu nặng/ult. */
export function paperTear({ scale = 4, ...o } = {}) {
  return brushStroke({ tone: 'shadow', alpha: 0.85, ragged: 1, erodeFrom: 0.12, dur: 0.7, sweep: 0.2, scale, ...o });
}

/**
 * Bộ ba nhịp chuẩn cho một nhát cọ (HPL2 chuẩn 2): báo trước (nét mảnh vạch đường, t < 0), trúng (nét đầy + mực nền + lõi ngà + vẩy + kim tuyến), dư ba (loang tan).
 * `strokeAt` neo nét; `hit` = điểm trúng. Trả mảng sự kiện.
 */
export function brushTriplet({ arc = true, at = 'ahead', offset = [0, 0.35, 0.5], rot = [0, 0, 0], scale = 4, scaleTo, move, hit = { at: 'target', offset: [0, 1.2, 0] }, anticipation = 0.15 } = {}) {
  return [
    brushStroke({ arc, t: -anticipation, dur: anticipation + 0.05, at, offset, rot, scale: r2(scale * 0.8), alpha: 0.35, ragged: 0.4, sweep: 0.9, erodeFrom: 0.8, tier: 1, ...(move ? { move } : {}) }),
    inkUnder({ arc, t: 0, dur: 0.4, at, offset, rot, scale, ...(scaleTo ? { scaleTo } : {}), ...(move ? { move } : {}) }),
    brushStroke({ arc, t: 0, dur: 0.4, at, offset, rot, scale, ...(scaleTo ? { scaleTo } : {}), ...(move ? { move } : {}) }),
    coreFlash({ at: hit.at, offset: hit.offset }),
    splatter({ at: hit.at, offset: hit.offset }),
    goldFleck({ at: hit.at, offset: hit.offset }),
    inkBloom({ t: 0.16, at: hit.at, offset: [hit.offset[0], 0.05, hit.offset[2]], r: scale * 0.35 }),
  ];
}
