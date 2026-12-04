// Thủy Mặc: BOSS MODEL KHỐI (8 Ải Chủ chưa có model thật: Hư Ảnh Chủ, Đạo Linh, Đỉnh Linh, Phù Chủ, Kiều Thú, Vệ Kiều, Lộ Linh, Thạch Tượng)
// thôi là khối hộp nhựa một màu. Một material dùng chung cho mọi boss khối, chỉ bằng shader (không texture, không lưới mới):
// 1. Mặt phẳng thành mặt giấy quét mực (`tmBlockWash`, nhân vào màu đỉnh TRƯỚC ánh sáng): mực đọng/loang theo nhiễu tần số thấp, sợi chổi khô
//    kéo dọc thân (mặt ngửa thì kéo theo chiều sâu), "phi bạch" (chổi khô bỏ sót, lộ giấy) ở vùng mực loãng, mực lắng đậm dần về chân.
//    Nhiễu lấy theo vị trí/pháp tuyến GỐC của lưới (tư thế dựng) nên bám theo từng khối khi tay chân vung, không trôi.
// 2. Cùng lớp đọc hình của boss có skin (`tmBossReadable`: nâng vùng tối, dải giấy + nét mực mép theo fresnel). Mặt khối phẳng có fresnel đều cả
//    mặt, nên fresnel được cộng nhiễu sợi chổi: nét mực mép ăn vào mặt nghiêng theo thớ chổi khô thay vì tô đặc cả mặt.
// 3. Lớp trúng đòn `tmHurtInk` (mực thấm từ viền) thay chớp đổi material màu be.
// Không đỏ/cam, không cộng sáng, không thêm draw call (bóng tiếp xúc là `tmBossGroundMark`, +1 mỗi boss). Chỉ dùng ở Thủy Mặc.
import type * as THREE from 'three/webgpu';
import { attribute, color, float, Fn, max, mix, mx_noise_float, normalGeometry, positionGeometry, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { createWorldMaterial } from '../../materials/world';
import { tmBossReadable } from './bossRead';
import { THUYMAC } from './env';
import { tmHurtInk } from './hurt';
import { tmSeeThrough } from './seeThrough';

/** Hệ số nhân màu theo mực đọng: vùng đọng (nhiễu thấp) tối tới `[0]`, vùng loãng sáng tới `[1]` (không vượt nhiều quá 1: không tự sáng). */
export const TM_BLOCK_WASH: readonly [number, number] = [0.72, 1.18];
/** Tần số nhiễu mực đọng (đơn vị model: thân boss khối cao ~2,3) và tỉ lệ octave thứ hai. */
export const TM_BLOCK_POOL_FREQ = 1.5;
export const TM_BLOCK_POOL_OCT = 2.7;
/** Vùng đọng trộn thêm về màu mực (giữ hue thân, chỉ ngả mực). */
export const TM_BLOCK_POOL_INK = 0.12;
/** Sợi chổi khô: tần số ngang thớ, tỉ lệ nén dọc thớ, độ phủ tối đa của sợi đậm và của chỗ chổi bỏ sót lộ giấy (phi bạch). */
export const TM_BLOCK_STROKE_FREQ = 5;
export const TM_BLOCK_STROKE_STRETCH = 0.12;
export const TM_BLOCK_STROKE_INK = 0.8;
export const TM_BLOCK_STROKE_GAP = 0.62;
/** Hệ số nhân màu thân ở sợi đậm và ở chỗ phi bạch (trước khi cộng chút mực/giấy). */
export const TM_BLOCK_STROKE_DARK = 0.5;
export const TM_BLOCK_STROKE_LIGHT = 1.55;
/** Mực lắng về chân: hệ số nhân ở sát đất và độ cao (đơn vị model) hết lắng. */
export const TM_BLOCK_SETTLE = 0.86;
export const TM_BLOCK_SETTLE_H = 1.3;
/** Nhiễu sợi chổi cộng vào fresnel của nét mực mép (±) và độ phủ nét mực mép của model khối (boss có skin: `TM_BOSS_INK_AMT` 0,68). */
export const TM_BLOCK_EDGE_JITTER = 0.14;
export const TM_BLOCK_EDGE_INK = 0.42;
/** Trần màu thân sau lớp quét mực (tuyến tính, kênh lớn nhất): không sáng hơn giấy xuyến (#F0EADF, kênh thấp nhất ≈ 0,74) nên thân sáng không tự phát sáng trên nền. */
export const TM_BLOCK_ALBEDO_MAX = 0.72;
/** Chiều cao thân model khối 'ape' theo đơn vị model (cỡ hạt mực trúng đòn). */
const BLOCK_HEIGHT = 2.25;

/**
 * Hệ số nhân màu thấp nhất/cao nhất mà lớp quét mực có thể cho ra (mực đọng × sợi chổi × lắng, chưa kể phần cộng mực/giấy và trần
 * `TM_BLOCK_ALBEDO_MAX`), để kiểm: không đen đặc, không tự sáng.
 */
export function tmBlockWashBounds(): [number, number] {
  const dark = 1 - TM_BLOCK_STROKE_INK * (1 - TM_BLOCK_STROKE_DARK);
  const light = 1 + TM_BLOCK_STROKE_GAP * (TM_BLOCK_STROKE_LIGHT - 1);
  return [TM_BLOCK_WASH[0] * dark * TM_BLOCK_SETTLE, TM_BLOCK_WASH[1] * light];
}

const n01 = (p: Node) => mx_noise_float(p).mul(0.5).add(0.5).clamp(0, 1);

/** Nhiễu sợi chổi 0..1 theo vị trí/pháp tuyến gốc: thớ dọc thân ở mặt đứng, thớ theo trục z ở mặt ngửa/úp. */
const strokeNoise = Fn(() => {
  const f = TM_BLOCK_STROKE_FREQ;
  const s = f * TM_BLOCK_STROKE_STRETCH;
  const top = smoothstep(0.55, 0.8, normalGeometry.y.abs());
  const side = positionGeometry.mul(vec3(f, s, f));
  const flatTop = positionGeometry.mul(vec3(f, f, s));
  return n01(mix(side, flatTop, top));
});

/**
 * Nút TSL: màu đỉnh (tuyến tính) của model khối → mặt giấy quét mực. Chỉ dùng vị trí/pháp tuyến gốc của lưới, không đọc thời gian (đứng yên trên
 * thân, không nhấp nháy).
 */
export const tmBlockWash = Fn(([base]: [Node]) => {
  const c = (base as ReturnType<typeof vec3>).toVar();
  const p = positionGeometry;
  const ink = color(THUYMAC.ink);
  const paper = color(THUYMAC.paper);
  // Mực đọng/loang: hai octave tần số thấp.
  const pool = n01(p.mul(TM_BLOCK_POOL_FREQ))
    .mul(0.65)
    .add(n01(p.mul(TM_BLOCK_POOL_FREQ * TM_BLOCK_POOL_OCT).add(7.1)).mul(0.35))
    .toVar();
  const wet = smoothstep(0.36, 0.62, pool).toVar();
  c.mulAssign(mix(float(TM_BLOCK_WASH[0]), float(TM_BLOCK_WASH[1]), wet));
  c.assign(mix(c, ink, float(1).sub(wet).mul(TM_BLOCK_POOL_INK)));
  // Sợi chổi khô, TƯƠNG ĐỐI theo màu thân (thân tối hay sáng đều đọc ra thớ): sợi đậm = thân tối đi + chút mực; chỗ chổi bỏ sót (phi bạch) = thân
  // sáng lên + chút giấy (không trộn thẳng về màu giấy: trên thân tối sẽ thành đốm vàng).
  const st = strokeNoise().toVar();
  const dark = smoothstep(0.54, 0.7, st).mul(TM_BLOCK_STROKE_INK);
  c.assign(mix(c, c.mul(TM_BLOCK_STROKE_DARK).add(ink.mul(0.06)), dark));
  const gap = smoothstep(0.56, 0.72, float(1).sub(st)).mul(wet.mul(0.6).add(0.4)).mul(TM_BLOCK_STROKE_GAP);
  c.assign(mix(c, c.mul(TM_BLOCK_STROKE_LIGHT).add(paper.mul(0.07)), gap));
  // Mực lắng về chân.
  c.mulAssign(mix(float(TM_BLOCK_SETTLE), float(1), smoothstep(0, TM_BLOCK_SETTLE_H, p.y)));
  // Trần theo kênh lớn nhất (giữ hue): thân sáng ở chỗ phi bạch không bị cắt từng kênh thành mảng xám phẳng.
  return c.mul(float(TM_BLOCK_ALBEDO_MAX).div(max(max(c.r, c.g), max(c.b, float(TM_BLOCK_ALBEDO_MAX)))));
});

let blockMat: THREE.MeshStandardNodeMaterial | null = null;

/**
 * Material dùng chung của boss model khối ở Thủy Mặc (một instance cho mọi boss; lưới phải có thuộc tính `color` của `GeoBuilder`). Không dispose:
 * sống suốt phiên như `MODEL_MAT`.
 */
export function tmBlockBossMaterial(): THREE.MeshStandardNodeMaterial {
  if (blockMat) return blockMat;
  // Màu đỉnh đọc tay (không bật `vertexColors`) để lớp quét mực trộn về mực/giấy chứ không chỉ nhân.
  const m = createWorldMaterial({ name: 'tmBlockBoss', roughness: 0.95 });
  m.colorNode = tmBlockWash(attribute('color', 'vec3'));
  tmBossReadable(m, {
    fresJitter: strokeNoise()
      .sub(0.5)
      .mul(2 * TM_BLOCK_EDGE_JITTER),
    inkAmt: TM_BLOCK_EDGE_INK,
  });
  tmHurtInk(m, BLOCK_HEIGHT);
  tmSeeThrough(m, BLOCK_HEIGHT);
  blockMat = m;
  return m;
}
