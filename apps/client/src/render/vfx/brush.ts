import * as THREE from 'three/webgpu';
import { float, max, min, mix, select, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import { vnoise, type FxUniforms } from './common';

/**
 * Nét cọ Thủy Mặc (kế hoạch VFX Thủy Mặc, PR1): một dải phẳng (`brushGeometry`) tô bằng TSL, hòa trộn THƯỜNG (mực nhân lên giấy, không cộng sáng).
 * Một material `brush` dùng chung cho mọi nét; hình dải dựng một lần, gộp draw call theo lưới.
 *
 * UV: `u` dọc nét từ đầu (0) tới đuôi (1), `v` ngang nét 0..1 (tâm 0,5).
 * Tham số theo lưới: `fxA` = (đầu quét 0..1,06, ngưỡng tan giấy 0..1,1, seed, độ khô 0..1; 0 = mặc định 0,6),
 * `fxB` = (màu viền mực rgb, độ rách 0..1). Màu thân = `color`; viền mực đậm hơn (mực dồn ở mép như loang).
 *
 * Bốn phần: (1) hình dải: đầu nặng, đuôi thon, mép rách theo nhiễu; (2) vân cọ khô: sợi dọc nét, đứt nhiều dần về đuôi;
 * (3) tan THEO SỢI GIẤY (`paperErode`): ngưỡng theo nhiễu sợi, rìa đang tan có đường kim tuyến mảnh; (4) lõi ngà ngắn ở đầu nét lúc mới trúng.
 */

/** Màu kim tuyến (#B6A15A) và lõi ngà (#FFF7E0), tuyến tính (khớp `vfxPalette`). */
const GOLD = new THREE.Color(0xb6a15a);
const IVORY = new THREE.Color(0xfff7e0);
/** Độ khô mặc định khi `fxA.w` = 0. */
export const BRUSH_DRY = 0.6;
/** Bề rộng dải so với chiều dài (ở scale 1). */
export const BRUSH_WIDTH = 0.34;

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Mặt cắt độ rộng 0..1 dọc nét: đầu nặng (lên nhanh), đuôi thon. Khớp node trong `brushNodes`. */
export function brushProfile(u: number): number {
  return Math.pow(sstep(0, 0.1, u), 0.7) * Math.pow(1 - sstep(0.5, 1, u), 0.55);
}

/**
 * Tan theo sợi giấy: `e` là nhiễu sợi 0..1 tại điểm ảnh, `erode` là ngưỡng toàn cục.
 * `alive` 1 ở chỗ còn mực, về 0 khi `e` dưới ngưỡng; `gold` là dải mỏng ngay trên ngưỡng (đường kim tuyến ở rìa tan).
 * `erode` = 0 thì không tan, không có kim tuyến.
 */
export function paperErode(e: number, erode: number): { alive: number; gold: number } {
  if (erode <= 0.001) return { alive: 1, gold: 0 };
  const alive = sstep(erode - 0.06, erode, e);
  const gold = alive * (1 - sstep(erode, erode + 0.06, e));
  return { alive, gold };
}

/** Phần nét đã hiện (đầu quét) và ngưỡng tan theo tiến độ `k`. Cùng dạng `slashPhase` để dùng chung nhịp. */
export function brushPhase(k: number, sweep = 0.3, erodeFrom = 0.5): { head: number; erode: number } {
  return { head: Math.min(1.06, Math.max(0, k / Math.max(sweep, 1e-3)) * 1.06), erode: sstep(erodeFrom, 1, k) * 1.1 };
}

/** Dải thẳng dọc +Z (mặt XZ) dài 1 hoặc cung 120° (lồi +Z), bề rộng `BRUSH_WIDTH`. */
export function brushGeometry(arcDeg = 0, segs = 32, rows = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const arc = (arcDeg * Math.PI) / 180;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1);
      const off = (v - 0.5) * BRUSH_WIDTH;
      if (arc > 0) {
        // Cung bán kính 1/arc... chuẩn hóa để bao ngang ≈ 1: tâm cung ở (0,0,-R).
        const R = 1 / (2 * Math.sin(arc / 2));
        const th = -arc / 2 + arc * u;
        const r = R + off;
        pos.push(r * Math.sin(th), 0, r * Math.cos(th) - R);
      } else pos.push(off, 0, u);
      uvs.push(u, v);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j;
      const b = a + rows;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

export function brushNodes(U: FxUniforms): { color: unknown; opacity: unknown } {
  const st = uv();
  const u = st.x;
  const v = st.y;
  const head = U.a.x;
  const erode = U.a.y;
  const seed = U.a.z;
  const dryAmt = select(U.a.w.greaterThan(0.001), U.a.w, float(BRUSH_DRY));
  const rag = U.b.w;
  const one = float(1);
  const rim = U.b.xyz;

  // (1) Hình dải: bề rộng theo u, mép rách theo nhiễu (rách nhiều hơn khi `rag` cao).
  const prof = smoothstep(0, 0.1, u)
    .pow(0.7)
    .mul(one.sub(smoothstep(0.5, 1, u)).pow(0.55));
  const d = v.sub(0.5).abs().mul(2);
  const rough = vnoise(vec2(u.mul(14).add(seed.mul(7)), v.mul(5))).sub(0.5).mul(rag.mul(0.35).add(0.1));
  const edgeIn = one.sub(smoothstep(prof.mul(0.78), prof.mul(1.05).add(0.01), d.add(rough)));
  const reveal = one.sub(smoothstep(head.sub(0.05), head, u));

  // (2) Vân cọ khô: sợi dọc nét, đứt nhiều dần về đuôi.
  const bristle = vnoise(vec2(u.mul(3).add(seed.mul(11)), v.mul(34)));
  const streak = vnoise(vec2(u.mul(9).add(seed.mul(5)), v.mul(7)));
  const dryK = dryAmt.mul(smoothstep(0.1, 1, u).pow(1.4));
  const dry = one.sub(dryK.mul(smoothstep(0.35, 0.85, bristle.mul(0.7).add(streak.mul(0.3)))));

  // (3) Tan theo sợi giấy: nhiễu sợi cao tần theo cả u, v (hạt giấy) trộn nhiễu thấp tần.
  const fibre = vnoise(vec2(u.mul(46).add(seed.mul(3)), v.mul(18)))
    .mul(0.55)
    .add(vnoise(vec2(u.mul(7).sub(seed), v.mul(3))).mul(0.45));
  const e = fibre.mul(0.75).add(smoothstep(0.4, 1, u).mul(0.25));
  const hasErode = smoothstep(0.001, 0.02, erode);
  const alive = mix(one, smoothstep(erode.sub(0.06), erode, e), hasErode);
  const gold = mix(float(0), alive.mul(one.sub(smoothstep(erode, erode.add(0.06), e))), hasErode);

  // (4) Màu: mực dồn ở mép (viền đậm hơn thân), lõi ngà ngắn ở đầu nét lúc mới trúng, đường kim tuyến ở rìa tan.
  const edgeDark = smoothstep(0.45, 0.95, d.div(max(prof, 0.05))).mul(0.8);
  let color = mix(U.color, rim, edgeDark);
  const core = one
    .sub(U.k)
    .pow(3)
    .mul(one.sub(smoothstep(0, 0.45, d.div(max(prof, 0.05)))))
    .mul(smoothstep(0, 0.12, u))
    .mul(one.sub(smoothstep(0.35, 0.7, u)));
  color = mix(color, vec3(IVORY.r, IVORY.g, IVORY.b), min(core.mul(0.9), 0.9));
  color = mix(color, vec3(GOLD.r, GOLD.g, GOLD.b), min(gold.mul(1.4), 1));

  const trail = smoothstep(head.sub(0.9), head, u).mul(0.3).add(0.7);
  const opacity = U.opacity.mul(reveal).mul(edgeIn).mul(dry).mul(max(alive, gold.mul(0.9))).mul(trail);
  return { color: min(color, U.maxHdr), opacity: min(opacity, 1) };
}
