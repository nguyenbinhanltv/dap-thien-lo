// Nhuộm MỘT kênh áo cho nhân vật v4 `de_tu` (Đồ Đệ Tử). Texture Tripo gộp da/áo/tóc/viền trong một ảnh, không có mặt nạ vùng, nên mặt nạ tính theo MÀU texel
// (đo trên texture gốc): áo là ngà/xám sáng ít bão hòa; da hồng bão hòa cao; tóc, đai, ủng, viền tối; khóa vàng bão hòa cao. Mặt nạ = đủ sáng VÀ ít bão hòa.
// Viền mực (`InkHulls`) là vật liệu riêng nên không bị ảnh hưởng. Chỉ de_tu dùng (mọi bộ khác không nhuộm, plan-outfit-v4 §4).
import * as THREE from 'three/webgpu';
import { clamp, dot, float, materialColor, max, min, mix, pow, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { LUMA } from '@dtl/shared';

/** Ngưỡng mặt nạ (tuyến tính): độ sáng từ LUM_LO (0) đến LUM_HI (1); độ bão hòa (max-min)/max từ SAT_LO (1) xuống SAT_HI (0). */
export const V4_DYE_MASK = { lumLo: 0.07, lumHi: 0.16, satLo: 0.36, satHi: 0.5 } as const;
/** Độ sáng tham chiếu (tuyến tính) của áo ngà gốc: màu nhuộm nhân với độ sáng texel / giá trị này để giữ nếp gấp. */
export const V4_DYE_REF_LUM = 0.62;

const ss = (lo: number, hi: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** Mặt nạ nhuộm (0..1) của một texel tuyến tính. Cùng công thức với shader. */
export function v4DyeMask(r: number, g: number, b: number): number {
  const lum = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
  const mx = Math.max(r, g, b);
  const sat = mx > 1e-5 ? (mx - Math.min(r, g, b)) / mx : 0;
  const M = V4_DYE_MASK;
  return ss(M.lumLo, M.lumHi, lum) * (1 - ss(M.satLo, M.satHi, sat));
}

export interface V4DyeUniforms {
  target: ReturnType<typeof uniform<THREE.Color>>;
}

/** Gắn nhuộm một kênh vào vật liệu (bản sao riêng theo màu); chồng lên `colorNode` có sẵn. `hex` sRGB. */
export function applyV4Dye(m: THREE.MeshStandardNodeMaterial, hex: string): THREE.MeshStandardNodeMaterial {
  const target = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
  const u: V4DyeUniforms = { target: uniform(target) };
  const base = m.colorNode ? vec4(m.colorNode) : materialColor;
  const c = base.rgb;
  const lum = dot(c, vec3(LUMA[0], LUMA[1], LUMA[2]));
  const mx = max(c.r, max(c.g, c.b));
  const sat = mx.sub(min(c.r, min(c.g, c.b))).div(max(mx, float(1e-5)));
  const M = V4_DYE_MASK;
  const w = smoothstep(M.lumLo, M.lumHi, lum).mul(float(1).sub(smoothstep(M.satLo, M.satHi, sat)));
  const dyed = min(u.target.mul(pow(clamp(lum.div(V4_DYE_REF_LUM), 0.3, 1.6), float(0.9))), vec3(1, 1, 1));
  m.colorNode = vec4(mix(c, dyed, w), base.a);
  m.userData.v4Dye = u;
  m.needsUpdate = true;
  return m;
}

/**
 * Màu áo chính nhân vật v4 (hex) hoặc null = giữ màu gốc của model.
 * - Tủ ngoại trang (`tint`): thắng mọi thứ, chỉ lấy kênh chính.
 * - Màu đạo bào lúc tạo nhân vật: chỉ khi không mặc bộ nào và khác màu mặc định.
 * - Mặc bộ: model giữ màu riêng. Đang mặc skin toàn thân: không nhuộm.
 */
export function v4MainDye(
  look: { dye: string; set?: string; skin?: string; tint?: { hex: string } },
  dyes: { get(id: string): { hex: string } | undefined },
  defaultDye: string,
): string | null {
  if (look.skin) return null;
  if (look.tint) return look.tint.hex;
  if (look.set || look.dye === defaultDye) return null;
  return dyes.get(look.dye)?.hex ?? null;
}
