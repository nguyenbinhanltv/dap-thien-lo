import * as THREE from 'three/webgpu';
import { abs, attribute, dot, float, min, mix, normalize, normalView, positionView, pow, sin, smoothstep, step, uniform, uv, vec3 } from 'three/tsl';
import { markBloom, markVfxMask } from '../post';
import type { FxUniforms } from '../vfx/common';
import { inkNodes } from '../vfx/ink';
import { brushNodes } from '../vfx/brush';
import { shArcNodes, shArrayNodes, shBladeNodes, shBoltNodes, shCoreNodes, shRingNodes, shMaiNodes, shShieldNodes, shStreakNodes } from '../vfx/shaderFx';
import { boltInkNodes, boltNodes, vortexNodes, windNodes } from '../vfx/lightning';
import { flipNodes } from '../vfx/flipbook';
import { mapDecalNodes, mapFlipNodes } from '../vfx/forgeTex';
import { beamNodes } from '../vfx/loot';
import { sigilNodes } from '../vfx/sigil';
import { slashNodes } from '../vfx/slash';
import { PROC_TILES, procKind, type ProcTileName } from '../vfx/procSprites';
import { spriteGroupOf } from '../vfx/art';
import { artNodes, burstNodes, cardNodes, crystalNodes, decalNodes, spriteNodesFor, toonNodes } from '../vfx/stylized';
import { trailInkNodes, trailNodes } from '../vfx/trail';
import { FLAGS } from '../../base/flags';

/**
 * Material hiệu ứng (VFX) dùng chung, viết bằng TSL.
 *
 * Mỗi kiểu hòa trộn chỉ có MỘT material cho cả game; màu, độ trong và tiến độ là uniform theo
 * từng lưới (nhóm `object`, cập nhật bằng `onObjectUpdate` giống `modelWorldMatrix`), đọc từ các
 * trường của `FxMesh`. Lưới cũng được giữ trong pool, nên phát hiệu ứng không cấp phát material
 * hay mesh mới, không biên dịch lại shader.
 *
 * Giới hạn HDR (art bible mục 5.2, bài học R2): màu ra = màu × `boost` × (1 + lõi nóng lúc đầu),
 * chặn ở `FX_MAX_HDR` trước khi nhân độ trong. Một lớp cộng sáng không vượt 2,4; bloom nhận thêm
 * hệ số `markBloom` (≤ BLOOM.maxHdr) nên vệt sáng mềm, không lóa trắng.
 */

/** Đỉnh màu tuyến tính của một lớp hiệu ứng (trước khi nhân opacity). */
export const FX_MAX_HDR = 2.4;

/**
 * Kiểu material:
 * - `glow`: cộng sáng, có bloom (phi kiếm, kiếm khí, nổ, sét, cột sáng, viền vùng báo trước).
 * - `flat`: cộng sáng, không bloom (nền/tô tiến độ của vùng báo trước: phải đọc rõ, không nhòe).
 * - `solid`: hòa trộn thường, bloom nhẹ (gai băng).
 * - `shade`: hòa trộn thường, có sương, không bloom (mây kiếp tối).
 * - `slash`: lớp sáng của kiếm khí, cộng sáng có bloom (render/vfx/slash.ts).
 * - `ink`: lớp mực nền của kiếm khí, hòa trộn thường, có sương (render/vfx/slash.ts).
 * - `sigil`: pháp trận/vùng báo trước vẽ trong fragment, hòa trộn thường để có nền mực tối, bloom
 *   rất nhẹ (render/vfx/sigil.ts).
 * - `bolt`: tia sét thiên lôi, dải quay về camera, cộng sáng có bloom (render/vfx/lightning.ts).
 * - `vortex`: mây kiếp xoáy, hòa trộn thường, có sương, không bloom (render/vfx/lightning.ts).
 * - `trail`: dải vệt sáng phi kiếm khi ngự kiếm, cộng sáng có bloom (render/vfx/trail.ts).
 * - `beam`: cột sáng đồ rơi theo bậc phẩm chất, cộng sáng có bloom (render/vfx/loot.ts).
 * - `dome`: khiên trong suốt kiểu fresnel: rìa sáng, giữa gần như trong suốt (thấy rõ người bên trong), vân phù văn rất mờ; cộng sáng, bloom nhẹ.
 * - `inkpool`: vết mực loang trên đất khi quái chết/đòn nặng, hòa trộn thường, có sương (render/vfx/ink.ts).
 * - `toon`: hình vẽ tay ba tầng màu (lõi/thân/viền) mép rách, hòa trộn thường nên đọc được trên nền sáng; cũng dùng cho lớp bóng sẫm (render/vfx/stylized.ts, VFX-V0).
 * - `crystal`: gai/mũi tinh thể phẳng mặt, ba tông theo hướng sáng, viền fresnel, gân vàng (stylized.ts).
 * - `burst`: chớp va chạm + vạch tốc độ tỏa tròn, quay mặt về camera, cộng sáng có bloom (stylized.ts).
 * - `wind`: chùm đường gió cuộn quanh một trục, vệt mảnh chạy dọc đường rồi tan, cộng sáng, bloom nhẹ, không gộp (render/vfx/lightning.ts).
 * - `decal`: tấm trên mặt đất: vết nứt phát sáng, vòng triện văn, vết cháy, khói toon (stylized.ts).
 */
export type FxKind =
  | 'glow'
  | 'flat'
  | 'solid'
  | 'shade'
  | 'slash'
  | 'ink'
  | 'sigil'
  /** Như `sigil` nhưng không thử độ sâu (vạch báo của boss luôn thấy; V-P9). */
  | 'sigilTop'
  | 'bolt'
  | 'boltInk'
  | 'vortex'
  | 'trail'
  | 'trailInk'
  | 'beam'
  | 'dome'
  | 'inkpool'
  /** Nét cọ Thủy Mặc (`render/vfx/brush.ts`): hòa trộn thường, tan theo sợi giấy. */
  | 'brush'
  /** Pilot shader-first (`render/vfx/shaderFx.ts`, `?fxsh=1`): hình sinh bằng SDF + fbm trong fragment, hòa trộn thường. */
  | 'shArc'
  | 'shRing'
  | 'shBolt'
  | 'shArray'
  | 'shShield'
  | 'shMai'
  | 'shStreak'
  | 'shBlade'
  | 'shCore'
  | 'toon'
  | 'crystal'
  | 'burst'
  | 'decal'
  /** Như `decal` nhưng KHÔNG thử độ sâu: luôn vẽ đè lên mọi vật (vạch báo của boss không bị thân boss/vật che; V-P9). */
  | 'decalTop'
  | 'card'
  | 'art'
  /** Sprite vẽ tay, MỘT kind cho mỗi nhóm atlas hướng tu (`render/vfx/art.ts` `SPRITE_GROUPS`): `sprite` = hồn, `sprite_loi`, `sprite_kiem`, `sprite_hp`. */
  | 'sprite'
  | 'sprite_loi'
  | 'sprite_kiem'
  | 'sprite_hp'
  | 'sprite_dao'
  | 'sprite_cth'
  | 'sprite_hai'
  | 'sprite_tinh'
  | 'sprite_lam'
  | 'sprite_dan'
  | 'sprite_kieu'
  | 'sprite_dp'
  | 'sprite_hq'
  | 'sprite_chung'
  | 'sprite_ngu'
  | 'sprite_canh'
  | 'sprite_kiep'
  | 'sprite_dong'
  | 'sprite_guong'
  | 'sprite_tm'
  /** Ô sprite thay bằng shader thủ tục (`render/vfx/procSprites.ts`, `?procfx=0` trả về sprite): một kind cho mỗi ô trong `PROC_TILES`. */
  | `proc_${ProcTileName}`
  | 'wind'
  | 'flip'
  /** Decal từ trên bằng texture Codex (`forgeTex.ts`; vân nứt vạch báo, băng nứt). */
  | 'mapDecal'
  /** Như `mapDecal` nhưng không thử độ sâu (vạch báo của boss). */
  | 'mapDecalTop'
  /** Flipbook texture Codex (`ice_flip`), quay mặt về camera. */
  | 'mapFlip';

/** Mọi ô thủ tục dùng chung một cấu hình pha trộn với `sprite_*`. */
const PROC_SPEC = Object.fromEntries(
  (Object.keys(PROC_TILES) as ProcTileName[]).map((n) => [procKind(n), { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false }]),
) as Record<`proc_${ProcTileName}`, { blending: THREE.Blending; boost: number; bloom: number; fog: boolean }>;
const PROC_BUILDERS = Object.fromEntries(
  (Object.keys(PROC_TILES) as ProcTileName[]).map((n) => [procKind(n), spriteNodesFor(spriteGroupOf(n), PROC_TILES[n])]),
) as Record<`proc_${ProcTileName}`, (u: FxUniforms) => { color: unknown; opacity: unknown }>;
const SPEC: Record<FxKind, { blending: THREE.Blending; boost: number; bloom: number; fog: boolean }> = {
  glow: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.5, fog: false },
  flat: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0, fog: false },
  solid: { blending: THREE.NormalBlending, boost: 1.15, bloom: 0.5, fog: false },
  shade: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: true },
  slash: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.5, fog: false },
  ink: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: true },
  sigil: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.15, fog: false },
  sigilTop: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.15, fog: false },
  bolt: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.6, fog: false },
  boltInk: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  vortex: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: true },
  trail: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.45, fog: false },
  trailInk: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  beam: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.5, fog: false },
  dome: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.25, fog: false },
  inkpool: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: true },
  brush: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shArc: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shRing: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shBolt: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shArray: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shMai: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shShield: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shStreak: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shBlade: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  shCore: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0, fog: false },
  toon: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.3, fog: false },
  crystal: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.35, fog: false },
  burst: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.5, fog: false },
  decal: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: true },
  decalTop: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: true },
  card: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.25, fog: false },
  art: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.3, fog: false },
  sprite: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_loi: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_kiem: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_hp: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_dao: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_cth: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_hai: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_tinh: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_lam: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_dan: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_kieu: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_dp: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_hq: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_chung: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  ...PROC_SPEC,
  sprite_ngu: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_canh: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_kiep: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_dong: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_guong: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  sprite_tm: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.2, fog: false },
  wind: { blending: THREE.AdditiveBlending, boost: 1.0, bloom: 0.2, fog: false },
  flip: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.25, fog: false },
  mapDecal: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.1, fog: false },
  mapDecalTop: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.1, fog: false },
  mapFlip: { blending: THREE.NormalBlending, boost: 1.0, bloom: 0.15, fog: false },
};

// Thủy Mặc Kim Tuyến: nền giấy sáng nuốt hiệu ứng cộng sáng, nên mọi kiểu cộng đổi sang pha trộn thường (màu đậm + lõi ngà đã do bảng màu lo).
if (FLAGS.thuymac) for (const k of Object.keys(SPEC)) if (SPEC[k as FxKind].blending === THREE.AdditiveBlending) SPEC[k as FxKind].blending = THREE.NormalBlending;

const BUILDERS: Partial<Record<FxKind, (u: FxUniforms) => { color: unknown; opacity: unknown }>> = {
  slash: (u) => slashNodes(u, false),
  ink: (u) => slashNodes(u, true),
  sigil: sigilNodes,
  sigilTop: sigilNodes,
  bolt: boltNodes,
  boltInk: boltInkNodes,
  vortex: vortexNodes,
  trail: trailNodes,
  trailInk: trailInkNodes,
  beam: beamNodes,
  inkpool: inkNodes,
  brush: brushNodes,
  shArc: shArcNodes,
  shRing: shRingNodes,
  shBolt: shBoltNodes,
  shArray: shArrayNodes,
  shShield: shShieldNodes,
  shMai: shMaiNodes,
  shStreak: shStreakNodes,
  shBlade: shBladeNodes,
  shCore: shCoreNodes,
  toon: toonNodes,
  crystal: crystalNodes,
  burst: burstNodes,
  decal: decalNodes,
  decalTop: decalNodes,
  card: cardNodes,
  art: artNodes,
  sprite: spriteNodesFor('hon'),
  sprite_loi: spriteNodesFor('loi'),
  sprite_kiem: spriteNodesFor('kiem'),
  sprite_hp: spriteNodesFor('hp'),
  sprite_dao: spriteNodesFor('dao'),
  sprite_cth: spriteNodesFor('cth'),
  sprite_hai: spriteNodesFor('hai'),
  sprite_tinh: spriteNodesFor('tinh'),
  sprite_lam: spriteNodesFor('lam'),
  sprite_dan: spriteNodesFor('dan'),
  sprite_kieu: spriteNodesFor('kieu'),
  sprite_dp: spriteNodesFor('dp'),
  sprite_hq: spriteNodesFor('hq'),
  sprite_chung: spriteNodesFor('chung'),
  ...PROC_BUILDERS,
  sprite_ngu: spriteNodesFor('ngu'),
  sprite_canh: spriteNodesFor('canh'),
  sprite_kiep: spriteNodesFor('kiep'),
  sprite_dong: spriteNodesFor('dong'),
  sprite_guong: spriteNodesFor('guong'),
  sprite_tm: spriteNodesFor('tm'),
  wind: windNodes,
  flip: flipNodes,
  mapDecal: mapDecalNodes,
  mapDecalTop: mapDecalNodes,
  mapFlip: mapFlipNodes,
  dome: (u) => {
    // Fresnel: 1 ở rìa (nhìn lướt), ~0 ở giữa (nhìn thẳng). Vân phù văn: dải ngang mờ chạy theo độ cao.
    const fres = pow(float(1).sub(abs(dot(normalize(normalView), normalize(positionView.negate())))), 2.6);
    const runes = sin(uv().y.mul(28)).mul(0.5).add(0.5).mul(0.06);
    const a = min(fres.mul(2.2).add(runes).add(0.012), 1);
    return { color: min(u.color.mul(1.0), u.maxHdr), opacity: u.opacity.mul(a) };
  },
};

/** Lưới hiệu ứng: dữ liệu theo lưới thay cho material riêng. */
export class FxMesh extends THREE.Mesh {
  /** Màu (sRGB hex như cũ; lưu dạng tuyến tính). */
  readonly fxColor = new THREE.Color();
  fxOpacity = 1;
  /** Tiến độ 0..1 của hiệu ứng; đầu hiệu ứng lõi sáng hơn một chút rồi nguội dần. */
  fxK = 1;
  fxKind: FxKind = 'glow';
  /** Tham số riêng theo kiểu (kiếm khí, pháp trận): xem render/vfx/*.ts. */
  readonly fxA = new THREE.Vector4();
  readonly fxB = new THREE.Vector4();
}

const asFx = (o: THREE.Object3D | null) => (o instanceof FxMesh ? o : null);
const uColor = uniform(new THREE.Color()).onObjectUpdate(({ object }) => asFx(object)?.fxColor);
const uOpacity = uniform(1).onObjectUpdate(({ object }) => asFx(object)?.fxOpacity);
const uK = uniform(1).onObjectUpdate(({ object }) => asFx(object)?.fxK);
const uA = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => asFx(object)?.fxA);
const uB = uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => asFx(object)?.fxB);
const U: FxUniforms = { color: vec3(uColor), opacity: uOpacity, k: uK, a: uA, b: uB, maxHdr: FX_MAX_HDR };

/**
 * Thủy Mặc: decal quái (nền vết nứt/vùng chuẩn bị) vốn alpha 0,1–0,3 để hợp nền tối; trên giấy sáng chìm hẳn nên nâng ×2,4 (trần 1).
 * Decal ĐỎ (vạch báo HPL2: màu có đỏ trội) nâng vừa ×2,0 (đỏ phủ trên thân mục tiêu: ×4,2 che 80%+) để đỏ #FF1F3D còn rõ chứ không nhạt thành hồng. Kiểu khác giữ nguyên.
 */
/** Vạch báo đỏ trên giấy (C6): cắt lớp loang alpha thấp (nền nứt thứ hai 0,1) để còn nét đỏ mảnh, bớt che thân. */
/** Nâng độ đục decal không đỏ trên giấy (C4: 2,4; C6 hạ xuống 2,0: qua cổng phủ màn hình ở sinh_tu_cam, vẫn nổi ≥ 24%). */
const TM_DECAL_K = 2.0;
const TM_RED_CUT = {
  /** Vùng tròn (slam/chant): giữ nét mảnh alpha thấp; ruột rỗng rộng. */
  big: { lo: 0.03, hi: 0.1, hole0: 0.45, hole1: 0.7 },
  /** Dải/quạt (vạch đường, quét): nằm trọn trên thân nên chỉ giữ nét đậm nhất. */
  small: { lo: 0.18, hi: 0.3, hole0: 0.35, hole1: 0.6 },
};

function tmOpacity(kind: FxKind, o: THREE.Node, u: FxUniforms): THREE.Node {
  const col = u.color;
  if (!(FLAGS.thuymac && (kind === 'decal' || kind === 'decalTop' || kind === 'mapDecal' || kind === 'mapDecalTop'))) return o;
  const c = vec3(col as never);
  const redness = step(0.6, c.x.sub(c.y).sub(c.z));
  // Đỏ: đường cong CẮT (vết nứt/viền đậm, phần loang mờ bỏ) thay vì nhân đều: nhân đều chỉ phủ thêm lớp hồng nhạt lên thân (che tăng, nổi không tăng).
  const flat = min(o, float(1));
  // Ruột rỗng: thân mục tiêu đứng giữa vạch, nên chỉ vẽ vành ngoài (viền đỏ mảnh), không phủ đỏ lên thân.
  // Decal mapped có `fxB.w` ≠ 0 khi là dải chữ nhật (tỉ lệ rộng/dài, âm) hoặc quạt (góc): vạch đường/quét nằm trọn trên thân nên dùng bộ ngưỡng NHỎ; vùng tròn (w = 0) dùng bộ LỚN.
  const rad = uv().sub(0.5).mul(2).length();
  const big = float(1).sub(step(0.0001, abs(u.b.w)));
  const pick = (k: 'lo' | 'hi' | 'hole0' | 'hole1') => mix(float(TM_RED_CUT.small[k]), float(TM_RED_CUT.big[k]), big);
  const hole = smoothstep(pick('hole0'), pick('hole1'), rad);
  return mix(flat.mul(TM_DECAL_K).min(1), smoothstep(pick('lo'), pick('hi'), flat).mul(0.62).mul(hole), redness) as unknown as THREE.Node;
}

const EMPTY_GEO = new THREE.BufferGeometry();
const materials = new Map<FxKind, THREE.MeshBasicNodeMaterial>();

/** Material dùng chung của một kiểu (tạo một lần, không bao giờ dispose khi phát). */
export function fxMaterial(kind: FxKind): THREE.MeshBasicNodeMaterial {
  let m = materials.get(kind);
  if (m) return m;
  const s = SPEC[kind];
  m = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    blending: s.blending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: s.fog,
  });
  // Trong suốt + DoubleSide mặc định vẽ 2 lượt (mặt sau rồi mặt trước). Cộng sáng không phụ thuộc
  // thứ tự, còn `solid`/`shade` là một màu phẳng không ghi depth, nên một lượt là đủ: nửa số draw call.
  m.forceSinglePass = true;
  if (kind === 'sigilTop') m.depthTest = false;
  const custom = BUILDERS[kind]?.(U);
  if (custom) {
    m.colorNode = custom.color as THREE.Node;
    m.opacityNode = tmOpacity(kind, custom.opacity as THREE.Node, U);
  } else {
    const hot = float(1).sub(uK).pow(2).mul(0.25).add(1);
    m.colorNode = min(vec3(uColor).mul(s.boost).mul(hot), FX_MAX_HDR);
    m.opacityNode = uOpacity;
  }
  m.name = `fx-${kind}`;
  if (s.bloom > 0) markBloom(m, s.bloom * VFX_BLOOM_K);
  else markVfxMask(m);
  materials.set(kind, m);
  return m;
}

/**
 * Các kiểu gộp thành `InstancedMesh` (K-6, T4): mọi lưới cùng (kiểu, hình, renderOrder) vẽ trong một draw call.
 * `FxMesh` của các kiểu này chỉ là "tay cầm" (vị trí, màu, độ trong...), không nằm trong cảnh; `FxBatcher`
 * (fxBatch.ts) ghi tay cầm vào thuộc tính theo instance mỗi khung.
 */
/** `?batch=0` tắt gộp draw call để so ảnh/số đo trước-sau (mỗi lưới một draw call như cũ). */
export const BATCHING = FLAGS.batching;

/**
 * Hệ số nhân độ phát quang (bloom) của MỌI vật liệu VFX ở phong cách MẶC ĐỊNH (Dạ Cảnh/Dạ Họa/Họa Cảnh giữ 1: Họa Cảnh không có bloom, Dạ Cảnh đã chỉnh riêng).
 * Đo 29/11 (cổng Diễn Võ Trường): bloom của VFX ở nền mặc định là nguyên nhân chính của "che thân": tắt hẳn bloom thì Kiếm Khí Trảm 66% → 40%,
 * Trận Kiếm Trảm 70% → 39%, Thu Cổ 64% → 34%. Quầng sáng rộng phủ trắng thân quái ở nhịp trúng; hình chính của chiêu không đổi, chỉ bớt quầng.
 */
export const VFX_BLOOM_K = FLAGS.thuymac ? 0 : FLAGS.da || FLAGS.painted ? 1 : 0.3;

/**
 * `sigil`/`sigilTop` (pháp trận, vạch báo) gộp từ B4. Ở S2-C chúng bị tắt gộp vì nhiều pháp trận cùng lúc (lôi võng 21 vòng, nhiều vùng báo của boss) chỉ vẽ ra
 * MỘT cái: đó là lỗi UBO ma trận instance dựng theo `mesh.count` của khung đầu, đã vá ở `FxBatcher.flush` (khung đầu khai đủ `BATCH_CHUNK`) một ngày sau.
 * Mỗi quái niệm chú/mỗi vùng báo từng tốn một draw call; nay cả đám một draw call.
 */
export const BATCH_KINDS: ReadonlySet<FxKind> = new Set<FxKind>([
  'glow',
  'flat',
  'solid',
  'slash',
  'ink',
  'sigil',
  'sigilTop',
  'dome',
  'inkpool',
  'toon',
  'crystal',
  'burst',
  'decal',
  'decalTop',
  'card',
  'art',
  'flip',
  'mapDecal',
  'mapDecalTop',
  'mapFlip',
]);

/** Tên thuộc tính instance: màu + độ trong, `fxA`, `fxB`, (`fxK`, 0, 0, 0). */
export const BATCH_ATTR = { c: 'aFxC', a: 'aFxA', b: 'aFxB', k: 'aFxK' } as const;

const batchNodes = (() => {
  const c = attribute(BATCH_ATTR.c, 'vec4');
  const a = attribute(BATCH_ATTR.a, 'vec4');
  const b = attribute(BATCH_ATTR.b, 'vec4');
  const k = attribute(BATCH_ATTR.k, 'vec4');
  const U: FxUniforms = { color: c.xyz, opacity: c.w, k: k.x, a, b, maxHdr: FX_MAX_HDR };
  return U;
})();

const batchMaterials = new Map<FxKind, THREE.MeshBasicNodeMaterial>();

/** Bản instanced của material một kiểu gộp được: cùng shader, đọc uniform từ thuộc tính theo instance. */
export function fxBatchMaterial(kind: FxKind): THREE.MeshBasicNodeMaterial {
  let m = batchMaterials.get(kind);
  if (m) return m;
  const s = SPEC[kind];
  m = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: s.blending, depthWrite: false, side: THREE.DoubleSide, fog: s.fog });
  m.forceSinglePass = true;
  if (kind === 'decalTop' || kind === 'mapDecalTop' || kind === 'sigilTop') m.depthTest = false;
  const custom = BUILDERS[kind]?.(batchNodes);
  if (custom) {
    m.colorNode = custom.color as THREE.Node;
    m.opacityNode = tmOpacity(kind, custom.opacity as THREE.Node, batchNodes);
  } else {
    const hot = float(1).sub(batchNodes.k).pow(2).mul(0.25).add(1);
    m.colorNode = min(batchNodes.color.mul(s.boost).mul(hot), FX_MAX_HDR);
    m.opacityNode = batchNodes.opacity;
  }
  m.name = `fx-${kind}-i`;
  if (s.bloom > 0) markBloom(m, s.bloom * VFX_BLOOM_K);
  else markVfxMask(m);
  batchMaterials.set(kind, m);
  return m;
}

/** Pool lưới hiệu ứng. Lưới trả về pool giữ material dùng chung; chỉ geometry được gán lại. */
export class FxPool {
  private free: FxMesh[] = [];
  /** Tay cầm đang sống của các kiểu gộp (`BATCH_KINDS`): `FxBatcher` đọc tập này mỗi khung. */
  readonly batched = new Set<FxMesh>();
  /** Số lưới đã tạo (để kiểm: đứng yên sau khi pool đã ấm). */
  created = 0;

  constructor(prewarm = 0) {
    for (let i = 0; i < prewarm; i++) this.free.push(this.make());
  }

  private make(): FxMesh {
    this.created++;
    // Truyền sẵn geometry/material: `new Mesh()` trống sẽ tự tạo MeshBasicMaterial + BufferGeometry.
    const m = new FxMesh(EMPTY_GEO, fxMaterial('glow'));
    m.frustumCulled = false;
    return m;
  }

  acquire(geo: THREE.BufferGeometry, kind: FxKind, color: number, opacity: number): FxMesh {
    const m = this.free.pop() ?? this.make();
    m.geometry = geo;
    if (m.fxKind !== kind) {
      // Kiểu gộp: tay cầm không vẽ riêng nên không cần material (tránh dựng shader thừa).
      if (!BATCHING || !BATCH_KINDS.has(kind)) m.material = fxMaterial(kind);
      m.fxKind = kind;
    }
    if (BATCHING && BATCH_KINDS.has(kind)) this.batched.add(m);
    m.fxColor.setHex(color);
    m.fxOpacity = opacity;
    m.fxK = 1;
    m.fxA.set(0, 0, 0, 0);
    m.fxB.set(0, 0, 0, 0);
    m.renderOrder = 0;
    m.visible = true;
    m.position.set(0, 0, 0);
    m.quaternion.identity();
    m.scale.set(1, 1, 1);
    return m;
  }

  release(m: FxMesh): void {
    m.removeFromParent();
    this.batched.delete(m);
    this.free.push(m);
  }

  get freeCount(): number {
    return this.free.length;
  }

  /** Số lưới đang dùng (mỗi lưới một draw call; ngân sách hiệu ứng người khác đọc số này, xem fxBudget.ts). */
  get live(): number {
    return this.created - this.free.length;
  }
}
