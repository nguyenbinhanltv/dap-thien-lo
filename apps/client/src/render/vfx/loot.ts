import * as THREE from 'three/webgpu';
import { abs, float, min, mix, normalView, smoothstep, time, uv, vec2, vec3 } from 'three/tsl';
import { FLAGS } from '../../base/flags';
import { invSmooth, safePow, vnoise, type FxUniforms } from './common';

/**
 * Đồ rơi trực quan (M4-6). Chỉ là lớp hình: server đã cho đồ vào túi rồi mới gửi `S.SYS` loại `loot`
 * kèm id vật phẩm và id quái. Client vẽ vật nảy ra từ xác, chạm đất, cột sáng theo bậc phẩm chất,
 * chuông ngân, rồi bay vào nút túi đồ. Không có gì ở đây phụ thuộc tỉ lệ rơi.
 *
 * Ba bậc theo `rarity` của vật phẩm (art bible mục 4 và 7: đồ quý dùng `spirit_gold`, không tím):
 * - bậc 0 (`rarity` 0): sương sớm `air_mist`, cột thấp mảnh.
 * - bậc 1 (`rarity` 1): linh khí ngọc `spirit_jade`, cột vừa, có vòng sáng dưới đất.
 * - bậc 2 (`rarity` ≥ 2): kim quang `spirit_gold`, cột cao hai lớp, hạt sáng bay lên, giữ lâu hơn.
 *
 * Trang bị đã roll (3-2) có phẩm 0..4 riêng (server gửi `SysMsg.q`): Phàm/Linh/Huyền dùng bậc 0/1/2 (Huyền đổi sang
 * màu lam bằng `LOOT_HUYEN_COLOR`), Địa phẩm bậc 3 (tử kim nhạt, cột nhỏ để không quá 5% khung hình), Thiên phẩm bậc 4
 * (vàng kim, cột xuyên trời, xung nhịp, hạt sáng dày). Vẫn chỉ là lớp hình; bậc 4 hiếm nên giữ được ngân sách.
 */

export type LootTier = 0 | 1 | 2 | 3 | 4 | 5;

interface LootTierSpec {
  /** Màu sRGB hex của viên đồ và cột sáng. */
  color: number;
  /** Cao (m) và bán kính (m) của cột sáng. */
  height: number;
  radius: number;
  /** Độ trong lớn nhất của cột. */
  alpha: number;
  /** Thời gian (giây) đồ nằm trên đất trước khi bay vào túi. */
  hold: number;
  /** Hạt sáng bay lên trong cột (mỗi lần). */
  sparks: number;
  /** Có lõi sáng thứ hai bên trong. */
  core: boolean;
}

export const LOOT_TIERS: readonly LootTierSpec[] = [
  { color: 0xdce6df, height: 2.6, radius: 0.22, alpha: 0.45, hold: 0.55, sparks: 0, core: false },
  { color: 0x7fe3d0, height: 5.5, radius: 0.32, alpha: 0.6, hold: 0.8, sparks: 6, core: false },
  { color: 0xffde96, height: 10, radius: 0.45, alpha: 0.85, hold: 1.3, sparks: 16, core: true },
  { color: 0xc9a8f0, height: 13, radius: 0.32, alpha: 0.75, hold: 1.6, sparks: 18, core: true },
  { color: 0xffd45a, height: 30, radius: 0.5, alpha: 0.95, hold: 2.6, sparks: 30, core: true },
  // Thần phẩm (bậc 6): hồng ngọc, cột cao nhất, nằm lâu hơn một nhịp để cả phòng kịp thấy.
  { color: 0xff5f9e, height: 38, radius: 0.55, alpha: 1, hold: 3.2, sparks: 40, core: true },
];

/** Huyền phẩm dùng bậc 2 nhưng đổi sang lam (màu phẩm trong qualities.json). */
const LOOT_HUYEN_COLOR = 0x6fb4f0;

/** Bậc cột sáng của trang bị theo phẩm 0..5. */
export function gearLootTier(q: number): LootTier {
  return Math.max(0, Math.min(5, Math.round(q))) as LootTier;
}

/** Màu cột sáng/viên đồ: Huyền phẩm lam, còn lại theo bậc. */
export function lootColor(tier: LootTier, q?: number): number {
  return q === 2 ? LOOT_HUYEN_COLOR : LOOT_TIERS[tier]!.color;
}

/** Thiên/Thần phẩm xung nhịp: hệ số độ trong (1 ± 0,18) theo giây `t` kể từ lúc cột dâng; các bậc khác = 1. */
export function lootPulse(tier: LootTier, t: number): number {
  return tier >= 4 ? 1 + 0.18 * Math.sin(t * 3.1) : 1;
}

/** Màu vàng của đồng tiền nảy ra (không cột sáng, không bay vào túi). */
export const LOOT_GOLD = 0xffde96;

export function lootTier(rarity: number | undefined): LootTier {
  const r = rarity ?? 0;
  return r >= 2 ? 2 : r >= 1 ? 1 : 0;
}

/** Thời gian bay vồng từ xác xuống đất, và nảy lại một lần (giây). */
export const LOOT_ARC = 0.55;
export const LOOT_BOUNCE = 0.22;

/**
 * Độ cao (m, so với đường thẳng nối điểm đầu và điểm chạm) của viên đồ ở thời điểm `t` giây sau khi
 * nảy ra: vồng lên `peak` rồi rơi, chạm đất ở `LOOT_ARC`, nảy lại thấp (`peak` × 0,22), rồi nằm yên.
 */
export function lootHop(t: number, peak = 1.6): number {
  if (t <= 0) return 0;
  if (t < LOOT_ARC) {
    const k = t / LOOT_ARC;
    return 4 * peak * k * (1 - k);
  }
  const b = t - LOOT_ARC;
  if (b < LOOT_BOUNCE) {
    const k = b / LOOT_BOUNCE;
    return 4 * peak * 0.22 * k * (1 - k);
  }
  return 0;
}

/** Tổng thời lượng phần 3D của một món (nảy + nằm + tan cột), giây. */
export function lootDuration(tier: LootTier): number {
  return LOOT_ARC + LOOT_BOUNCE + LOOT_TIERS[tier]!.hold + 0.7;
}

/** Ống hở hai đầu cho cột sáng; uv.y = 0 ở chân, 1 ở đỉnh. Gốc ở chân ống. */
export const BEAM_GEO = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0);

/**
 * Shader cột sáng (`beam`, nâng cấp vòng #35 cho Thủy Mặc):
 *   - Style gốc: cộng sáng, đậm ở chân, vệt sáng chảy lên, mép mềm theo pháp tuyến nhìn.
 *   - Thủy Mặc (`FLAGS.thuymac`, NormalBlending trên nền giấy xuyến sáng): 2 tầng tương phản — lớp viền bóng mực đậm tôn sắc phẩm chất để không bị nền giấy
 *     nuốt, lõi giữa sáng thanh mảnh kèm 2 dải linh khí xoắn bốc lên + chấm hoa sáng li ti trôi ngược lên trời, chân cột neo chặt vào vật phẩm.
 * `fxA` = (độ dâng 0..1 từ chân lên đỉnh, 0, 0, seed).
 */
export function beamNodes(u: FxUniforms): { color: unknown; opacity: unknown } {
  const p = uv();
  const h = p.y;
  const rise = invSmooth(u.a.x, u.a.x.sub(0.1), h);
  const fade = safePow(float(1).sub(h), 1.65).mul(smoothstep(0, 0.04, h));
  const streak = vnoise(vec2(p.x.mul(9).add(u.a.w), h.mul(2.4).sub(time.mul(1.3))));
  const facing = abs(normalView.z);
  const rim = safePow(facing, 1.3);
  const hot = safePow(float(1).sub(u.k), 2).mul(0.3).add(1);
  if (!FLAGS.thuymac) {
    const color = min(u.color.mul(streak.mul(0.8).add(0.7)).mul(hot), u.maxHdr);
    const opacity = u.opacity.mul(fade).mul(rise).mul(rim).mul(streak.mul(0.5).add(0.5));
    return { color, opacity };
  }
  // Thủy Mặc: xoắn linh khí phụ + đốm sáng bốc lên + viền đậm neo tương phản trên giấy sáng
  const wisp = vnoise(vec2(p.x.mul(16).add(h.mul(3.2)).add(u.a.w.mul(1.7)), h.mul(4.5).sub(time.mul(2.1))));
  const motes = smoothstep(0.7, 0.92, vnoise(vec2(p.x.mul(24).add(u.a.w.mul(2.3)), h.mul(9.5).sub(time.mul(3.4)))));
  const core = safePow(facing, 2.8);
  const edgeInk = smoothstep(0.12, 0.62, facing).mul(float(1).sub(core.mul(0.85)));
  const baseGlow = invSmooth(0.24, 0.0, h).mul(0.45);
  const inkShade = mix(vec3(0.1, 0.12, 0.13), u.color.mul(0.58), 0.55);
  const bodyCol = mix(inkShade, u.color.mul(streak.mul(0.55).add(0.78)), core.mul(0.82).add(wisp.mul(0.18)));
  const coreLight = mix(bodyCol, vec3(1, 0.98, 0.92), core.mul(wisp.mul(0.45).add(0.28)).add(motes.mul(0.55)).add(baseGlow.mul(0.45)).clamp(0, 0.85));
  const color = min(coreLight.mul(hot), u.maxHdr);
  const shape = rim.mul(streak.mul(0.45).add(0.55)).add(edgeInk.mul(0.26)).add(motes.mul(facing).mul(0.35));
  const opacity = min(u.opacity.mul(fade).mul(rise).mul(shape.add(baseGlow.mul(rim))), 1);
  return { color, opacity };
}

/**
 * Hệ số mờ của cột sáng/vòng khi có `n` món rơi cùng lúc: 1 món giữ nguyên, càng đông càng mờ (∝ 1/√n) nhưng không dưới 0,3,
 * để hạ nhiều quái một lượt không thành mảng trắng cháy sáng (art bible mục 5, 8).
 */
export function lootCrowd(n: number): number {
  return n <= 1 ? 1 : Math.max(0.3, 1 / Math.sqrt(n));
}
