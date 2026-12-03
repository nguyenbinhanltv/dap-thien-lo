// Thủy Mặc: BOSS đọc rõ hình trên giấy xuyến. Boss áo tối nhiều lớp (Tử Quang Dực Chủ, Thủ Khích Dực Chủ, Kim Dạ Ma Hậu…) trước đây thành
// một khối mực đặc: nếp áo, tay, cánh chồng lên nhau mất ranh, chân không chạm đất. Ba lớp, đều bằng shader (không viền lưới lật ngược — InkHulls
// đã gỡ ở #1261):
// 1. Nâng trung/tối độ: chỉ vùng tối (độ sáng dưới ~0,45) được nâng theo đường cong mũ < 1 (giữ hue, giữ thứ tự sáng tối), nên nếp vải trong bóng
//    còn chênh lệch thay vì cùng chìm về đen; vùng sáng không đổi.
// 2. Viền theo fresnel: dải sáng màu giấy ngay trong mép (mạnh ở mặt hướng lên trời, như ánh giấy hắt), rồi một nét mực mảnh ở chính mép ngoài.
//    Mặt khối chồng lên nhau (tay trước thân, cánh trước áo) có fresnel riêng nên tách lớp; boss sáng màu thì nét mực tách khỏi nền giấy.
// 3. Bóng tiếp xúc dưới chân (`tmBossGroundMark`): đóa mực loãng mép thấm nhiễu + vành giấy sáng mảnh bên ngoài, một mesh phẳng dùng chung
//    hình học/material cho mọi boss (+1 draw call mỗi boss), độ mờ theo từng vật thể (`onObjectUpdate`) nên boss gục thì bóng tan riêng.
// Không đỏ/cam, không cộng sáng, không cấp phát mỗi khung. Chỉ gọi ở Thủy Mặc (`?style=goc` không đổi).
import * as THREE from 'three/webgpu';
import { color, float, Fn, luminance, max, mix, normalView, normalWorld, output, positionViewDirection, pow, smoothstep, uniform, uv, vec2, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { vnoise } from '../../vfx/common';
import { THUYMAC } from './env';

/** Mũ của đường cong nâng vùng tối (< 1 = nâng): L → L^γ, chỉ trộn vào ở vùng dưới `TM_BOSS_LIFT_TO`. */
export const TM_BOSS_LIFT_GAMMA = 0.8;
/** Độ sáng (tuyến tính) mà từ đó trở lên không nâng nữa; nâng đầy đủ dưới `TM_BOSS_LIFT_FROM`. */
export const TM_BOSS_LIFT_FROM = 0.12;
export const TM_BOSS_LIFT_TO = 0.45;
/** Hệ số nâng tối đa (chặn vùng gần đen để không thành xám bệt, và chặn chia cho số rất nhỏ). */
export const TM_BOSS_LIFT_MAX = 1.6;
/** Dải giấy sáng trong mép: khoảng fresnel và độ trộn tối đa về màu giấy (đã nhân ánh sáng giả lập từ trên). */
export const TM_BOSS_PAPER_RIM: readonly [number, number] = [0.6, 0.86];
export const TM_BOSS_PAPER_AMT = 0.24;
/** Nét mực ở mép ngoài cùng: khoảng fresnel và độ phủ mực. */
export const TM_BOSS_INK_RIM: readonly [number, number] = [0.82, 0.96];
export const TM_BOSS_INK_AMT = 0.68;

/** Khóa trên `material.userData`: material đã gắn lớp đọc rõ của boss. */
export const TM_BOSS_PATCHED = 'tmBossRead';

/** Hệ số nhân màu của đường cong nâng vùng tối (bản JS khớp shader, để kiểm): 1 ở vùng sáng, > 1 ở vùng tối, không giảm theo L. */
export function tmBossLiftGain(l: number): number {
  const L = Math.max(l, 1e-4);
  const full = Math.min(TM_BOSS_LIFT_MAX, Math.pow(L, TM_BOSS_LIFT_GAMMA - 1));
  const t = Math.min(1, Math.max(0, (L - TM_BOSS_LIFT_FROM) / (TM_BOSS_LIFT_TO - TM_BOSS_LIFT_FROM)));
  const w = 1 - t * t * (3 - 2 * t);
  return 1 + (full - 1) * w;
}

/**
 * Gắn lớp đọc rõ (nâng vùng tối + viền giấy + nét mực mép) vào `outputNode` của material boss (gọi một lần lúc dựng, trước `tmHurtInk`:
 * lớp trúng đòn bọc tiếp `outputNode` này). Giữ nguyên ánh sáng/`emissiveNode`/`colorNode` sẵn có.
 * `opts` (model khối, `blockInk.ts`): `fresJitter` (nút float ±) cộng vào fresnel trước khi cắt dải giấy/nét mực — mặt phẳng có fresnel đều cả
 * mặt, nhiễu sợi chổi làm nét mực mép ăn vào mặt theo thớ chứ không tô đặc cả mặt; `inkAmt` thay độ phủ nét mực mép (mặt phẳng gần song song tia
 * nhìn dính mực cả mặt nên dùng mức nhẹ hơn, khỏi nhảy sáng/tối khi boss xoay).
 */
export function tmBossReadable<M extends THREE.NodeMaterial>(m: M, opts: { fresJitter?: Node; inkAmt?: number } = {}): M {
  if (m.userData[TM_BOSS_PATCHED]) return m;
  const { fresJitter, inkAmt = TM_BOSS_INK_AMT } = opts;
  const src = (m.outputNode as Node | null) ?? null;
  const paper = color(THUYMAC.paper);
  const ink = color(THUYMAC.ink);
  const read = Fn(([base]: [Node]) => {
    const b = base as ReturnType<typeof vec4>;
    const col = b.rgb.toVar();
    // 1) Nâng vùng tối theo độ sáng, giữ tỉ lệ kênh (hue).
    const l = max(luminance(col), float(1e-4)).toVar();
    const full = pow(l, float(TM_BOSS_LIFT_GAMMA - 1)).min(TM_BOSS_LIFT_MAX);
    const w = float(1).sub(smoothstep(TM_BOSS_LIFT_FROM, TM_BOSS_LIFT_TO, l));
    col.mulAssign(float(1).add(full.sub(1).mul(w)));
    // 2) Viền fresnel: giấy sáng trong mép (mặt hướng lên mạnh hơn), nét mực ở mép ngoài.
    const fres0 = float(1).sub(normalView.dot(positionViewDirection).abs().clamp(0, 1));
    const fres = (fresJitter ? fres0.add(fresJitter).clamp(0, 1) : fres0).toVar();
    const up = normalWorld.y.mul(0.5).add(0.5).clamp(0, 1);
    const inkLine = smoothstep(TM_BOSS_INK_RIM[0], TM_BOSS_INK_RIM[1], fres).toVar();
    const band = smoothstep(TM_BOSS_PAPER_RIM[0], TM_BOSS_PAPER_RIM[1], fres).mul(float(1).sub(inkLine));
    // Màu giấy nhân 0,8 (giấy trong bóng, không chói hơn sàn) và theo độ sáng hiện có để vùng sáng không thành mảng trắng.
    const paperAmt = band.mul(up.mul(0.7).add(0.3)).mul(TM_BOSS_PAPER_AMT);
    col.assign(mix(col, paper.mul(0.8), paperAmt));
    col.assign(mix(col, ink, inkLine.mul(inkAmt)));
    return vec4(col, b.a);
  });
  m.outputNode = read(src ?? output);
  m.userData[TM_BOSS_PATCHED] = true;
  m.needsUpdate = true;
  return m;
}

// ---- Bóng tiếp xúc dưới chân ----

/** Khóa trên `mesh.userData`: độ hiện 0..1 của bóng tiếp xúc (1 = đủ, boss gục thì giảm về 0). */
export const TM_BOSS_MARK_KEY = 'tmBossMark';
/** Độ phủ mực ở lõi bóng tiếp xúc và độ trộn của vành giấy sáng. */
export const TM_BOSS_MARK_INK = 0.55;
export const TM_BOSS_MARK_PAPER = 0.38;
/** Thời gian bóng tan khi boss gục (giây). */
export const TM_BOSS_MARK_FADE = 1.2;

let markGeo: THREE.PlaneGeometry | null = null;
let markMat: THREE.MeshBasicNodeMaterial | null = null;

function markMaterial(): THREE.MeshBasicNodeMaterial {
  if (markMat) return markMat;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  type ObjFrame = { object?: THREE.Object3D | null };
  const vis = uniform(1).onObjectUpdate(({ object }: ObjFrame) => (object?.userData[TM_BOSS_MARK_KEY] as number | undefined) ?? 1);
  const shade = Fn(() => {
    const p = uv().sub(0.5).mul(2).toVar();
    const r = p.length().toVar();
    // Mép loang: bán kính nhiễu theo góc (hai octave), không tròn đều như đĩa cắt.
    const ang = vec2(p.x.div(r.max(1e-3)), p.y.div(r.max(1e-3)));
    const n = vnoise(ang.mul(2.3).add(4.1)).mul(0.65).add(vnoise(ang.mul(5.7).add(9.3)).mul(0.35)).toVar();
    const edge = float(0.62).add(n.sub(0.5).mul(0.16));
    // Lõi mực loãng đậm dần vào tâm (chân), mép thấm mềm.
    const core = float(1).sub(smoothstep(edge.mul(0.45), edge.add(0.03), r)).toVar();
    const inkA = core.mul(core.mul(0.3).add(0.7)).mul(TM_BOSS_MARK_INK);
    // Vành giấy sáng mảnh bên ngoài mép mực, tắt hẳn trước mép tấm.
    const ring = smoothstep(edge.sub(0.02), edge.add(0.06), r).mul(float(1).sub(smoothstep(edge.add(0.08), edge.add(0.3), r)));
    const paperA = ring.mul(TM_BOSS_MARK_PAPER);
    const a = inkA.add(paperA).toVar();
    // Màu: trộn mực ↔ giấy theo phần nào trội (alpha trước nhân), một lớp trộn thường.
    const c = mix(color(THUYMAC.paper), color(THUYMAC.ink), inkA.div(a.max(1e-4)));
    return vec4(c, a.mul(vis).clamp(0, 1));
  });
  const out = shade();
  m.colorNode = out.rgb;
  m.opacityNode = out.a;
  m.fog = true;
  m.toneMapped = true;
  markMat = m;
  return m;
}

/**
 * Mesh bóng tiếp xúc (phẳng, nằm trên mặt XZ, tâm ở gốc) bán kính `radius` theo đơn vị của cha. Dùng chung hình học + material, không đổ/nhận
 * bóng. Đặt `mesh.userData[TM_BOSS_MARK_KEY]` (0..1) để tan.
 */
export function tmBossGroundMark(radius: number): THREE.Mesh {
  markGeo ??= new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(markGeo, markMaterial());
  mesh.name = 'tmBossMark';
  mesh.scale.setScalar(radius);
  // Dưới MỌI lớp VFX trong suốt (vết mực −2/−3, decal −1, vạch báo 0…): bóng không được phủ lên vạch báo đỏ của boss; trên sương sàn (−6).
  mesh.renderOrder = -4;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData[TM_BOSS_MARK_KEY] = 1;
  mesh.userData.noShadow = true;
  return mesh;
}

/** Bóng tiếp xúc nổi trên mặt đất (m): bục boss của sân (`prop_sbx_buc_boss`) cao hơn mặt đất đo ~0,07 m, thấp hơn thì bị bục che. */
export const TM_BOSS_MARK_LIFT = 0.12;

/**
 * Đặt bóng tiếp xúc (con của `root`) mỗi khung: y bám mặt đất `ground` (m, thế giới) dù boss bay lơ lửng/giật lùi, nhạt theo độ cao, tan theo
 * thời gian đã gục `deadFor` (giây; < 0 = còn sống), ẩn cùng thân (`bodyVisible`). Không cấp phát.
 */
export function tmBossMarkPlace(mk: THREE.Object3D, root: THREE.Object3D, ground: number, deadFor: number, bodyVisible: boolean): void {
  const s = root.scale.x || 1;
  mk.position.y = (ground + TM_BOSS_MARK_LIFT - root.position.y) / s;
  const lv = tmBossMarkLevel(deadFor, root.position.y - ground);
  mk.userData[TM_BOSS_MARK_KEY] = lv;
  mk.visible = lv > 0 && bodyVisible;
}

/** Boss bay càng cao bóng càng nhạt (tới còn `1 − TM_BOSS_MARK_HOVER_FADE` ở độ cao ≥ 5 m): bóng đậm dưới boss bay xa đọc như cái hố. */
export const TM_BOSS_MARK_HOVER_FADE = 0.55;

/** Độ hiện của bóng tiếp xúc theo thời gian đã gục (giây; < 0 = còn sống) và độ cao thân trên mặt đất (m). */
export function tmBossMarkLevel(deadFor: number, height = 0): number {
  const t = Math.min(1, Math.max(0, (height - 0.5) / 4.5));
  const hover = 1 - TM_BOSS_MARK_HOVER_FADE * t * t * (3 - 2 * t);
  if (deadFor < 0) return hover;
  return Math.max(0, 1 - deadFor / TM_BOSS_MARK_FADE) * hover;
}
