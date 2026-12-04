// VFX chiêu vùng của Biển Quái (H4): hai lưới instanced cho MỌI chiêu của bộ chiêu bầy, mỗi lưới MỘT draw call.
//  - `AoeDecals`: vết mực + chỉ vàng nằm sát đất, vẽ ĐÚNG hình hỏi vùng của mô phỏng (tròn, quạt, vành, dải thẳng) theo mét thế giới:
//    thấy gì trúng nấy. Ba pha theo thuộc tính từng bản thể: báo trước (`k`: nét vàng chạy quanh mép + mực loang từ gốc ra), trúng (`w`: sóng vàng quét
//    từ gốc ra mép, mực tóe sau sóng) và tan bằng nhiễu (`e`: mực rã từng mảng, mép rã ánh vàng).
//  - `AoeBlades`: lưỡi kiếm phẳng luôn quay mặt về camera quanh trục của nó (mưa kiếm, kiếm xoay quỹ đạo, cự kiếm): thân mực, sống và mép vàng, tan bằng nhiễu.
//    Cùng lưới vẽ luôn lưỡi trăng kiếm khí (`glow` ≥ 2): cung mực có mép trước vàng, bề ngang = bề rộng dải trúng.
//  - `AoeRibbons` (#C4): dải lụa cong dựng đứng quanh người (vách trăng của Hoành Kiếm Phá Mạch), HAI draw: lớp mực trộn thường làm khối + lớp lõi CỘNG
//    (vàng cổ, đầu giấy trắng) dùng chung hình học và thuộc tính. Đầu sắc, đuôi mực tưa rã theo nhiễu. Bản thể có `stand` = 1 (#C17) dựng cung trong
//    mặt phẳng đứng vuông góc hướng θ0: lưỡi trăng đứng của Kiếm Khí Trảm (cùng hai draw, không lưới mới).
//  - `AoeSparks` (#C4): lõi cộng dùng chung cho mọi chiêu vùng: tia lửa kéo vệt theo vận tốc, đốm tụ khí tròn; vàng cổ → giấy trắng theo độ nóng.
//  - `AoeSeals` (#C6): phiến ấn triện vuông 3D (Ngưng Thần Ấn của Lâm Thồn), HAI draw: khối mực trộn thường + lõi cộng (nét triện ngọc, khung vàng cổ).
//  - `AoeFingers` (#C9): cột ngón tay cổ 3D chỉ xuống từ mây (Cổ Chỉ Trấn Thế của Lâm Thồn), HAI draw: thân mực trộn thường (viền mực đậm, đốt, móng,
//    đầu trên tan thành mây) + lõi cộng (chỉ vàng nếp đốt, viền móng ngọc, chớp giấy trắng ở đầu ngón lúc dập).
//  - `AoePetals` (#C14): cánh hoa mai 3D khum lòng (Mai Hoa Phong Ấn của Lâm Thồn), HAI draw: mực-ngọc trộn thường (viền mực đậm kiểu nét câu mai, ruột
//    loang ngọc, ba gân) + lõi cộng (chỉ ngọc sát viền, gân vàng cổ, chớp giấy trắng ở đầu cánh lúc nở).
//  - Vết nứt vàng tỏa tia (#C33, `AOE_CRACK` của `AoeDecals`, 0 draw thêm) cho vòm mực của Vạn Kiếm Quy Tông; vòm là `AoeRibbons` nằm ngang xếp tầng.
// Rã nhiễu của dải lụa / phiến ấn / ngón tay / cánh mai dùng chung `erosion` (cùng một công thức ngưỡng + mép rã cho lớp mực và lớp lõi).
// Cùng quy ước bộ đệm với `CrowdShadow` / `CrowdMesh`: cấp một lần theo `capacity`, mỗi khung ghi mảng rồi `commit()`; không cấp phát, không đỏ/cam.
import * as THREE from 'three/webgpu';
import { abs, atan, attribute, cameraPosition, clamp, color, cos, cross, dot, exp, float, floor, Fn, fract, If, length, max, min, mix, normalize, positionLocal, pow, sin, smoothstep, sqrt, step, uv, vec2, vec3, vec4 } from 'three/tsl';
import { markBloom, markVfxMask } from '../post';
import { hash21, vnoise, type N } from '../vfx/common';

/**
 * Rã nhiễu dùng chung (#C9; trước nằm lặp trong dải lụa và phiến ấn): ngưỡng tăng theo `e` (0..1) trên nhiễu `n`; `keep` = phần còn lại (mép mềm `soft`),
 * `front` = vệt mép rã (bề `rim`) để lớp mực ngả vàng và lớp cộng ánh lên. `e` = 0 thì không có mép rã.
 */
function erosion(n: N, e: N, soft: number, rim: number): { keep: N; front: N } {
  const th = e.mul(1.25).sub(0.2);
  const keep = smoothstep(th, th.add(soft), n).toVar();
  const front = float(1).sub(smoothstep(0, rim, abs(n.sub(th.add(soft))))).mul(step(0.001, e)).toVar();
  return { keep, front };
}

/** Mã hình của `AoeDecals` (thuộc tính `iDir.z`). */
export const AOE_CIRCLE = 0;
export const AOE_FAN = 1;
export const AOE_RING = 2;
export const AOE_RECT = 3;
/** Ô vuông theo hướng (#C6, ấn vuông của Ngưng Thần Ấn): `p` = cạnh trong / cạnh ngoài (vành vuông), `p` = −1 = ô đặc. */
export const AOE_SQUARE = 4;
/**
 * Vân tay xoắn (#C9, Cổ Chỉ Trấn Thế): vòng tròn có vân chỉ vàng xoắn ốc kiểu vân tay (nét đứt theo nhiễu, viền mực). `p` = số vân (phần nguyên) +
 * độ "rỗng" (phần lẻ, 0..0,9: vân nhạt dần về tâm, dùng cho sóng vân lan ra mép vùng).
 */
export const AOE_WHORL = 5;
/**
 * Ấn hoa mai (#C14, Mai Hoa Phong Ấn): năm thùy cánh tròn quanh tâm (cánh số 0 theo hướng (dx, dz)), mỗi thùy từ `p`·R tới R, viền mực + chỉ vàng, cùng
 * mười nhị vàng mảnh có bao phấn chấm tròn ở giữa hoa. Dấu cánh rơi xuống đất ở Hậu quả.
 */
export const AOE_PLUM = 6;
/**
 * Vết nứt vàng tỏa tia (#C33, Vạn Kiếm Quy Tông): `p` tia gấp khúc (lệch góc theo nhiễu dọc bán kính) từ tâm ra, mỗi tia dài riêng 0,5..1 R, nét vàng thon
 * dần về đầu tia trên lót mực rộng hơn; tia mọc từ tâm ra theo `k` (như nét mép của báo trước). Không mực nền, không nét mép tròn.
 */
export const AOE_CRACK = 7;

/** Số ô mỗi cạnh của tấm vết sát đất (uốn theo sân): 8 × 8 ô = 128 tam giác mỗi vết. */
const DECAL_SEGS = 8;

export interface AoeFxOpts {
  capacity: number;
  /** Màu mực và màu chỉ vàng (sRGB hex). */
  ink: string;
  gold: string;
  /** Đánh dấu vào mặt nạ VFX của Họa Cảnh (Kuwahara không nhòe nét mảnh). */
  vfxMask?: boolean;
}

abstract class InstQuad {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  protected readonly geo = new THREE.BufferGeometry();
  protected mat!: THREE.MeshBasicNodeMaterial;
  /** Lưới phụ dùng CHUNG hình học + thuộc tính (vd. lớp lõi cộng của dải lụa): cùng `count`, cùng vòng đời. */
  protected readonly extra: THREE.Mesh[] = [];
  private readonly attrs: THREE.InstancedBufferAttribute[] = [];
  private n = 0;

  /** `segs` / `segsV`: số ô theo u / v của tấm (1 = một quad; vết sát đất chia lưới để uốn theo mặt sân, dải lụa chia dọc cung). */
  constructor(capacity: number, name: string, order: number, segs = 1, segsV = segs) {
    this.capacity = Math.max(2, capacity);
    const geo = this.geo;
    const n = segs + 1;
    const m = segsV + 1;
    const pos = new Float32Array(n * m * 3);
    const uvs = new Float32Array(n * m * 2);
    const idx: number[] = [];
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        pos[k * 3] = (i / segs) * 2 - 1;
        pos[k * 3 + 2] = (j / segsV) * 2 - 1;
        uvs[k * 2] = i / segs;
        uvs[k * 2 + 1] = j / segsV;
        if (i < segs && j < segsV) idx.push(k, k + n + 1, k + 1, k, k + n, k + n + 1);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = order;
  }

  protected attr(name: string): Float32Array {
    const data = new Float32Array(this.capacity * 4);
    const a = new THREE.InstancedBufferAttribute(data, 4);
    this.geo.setAttribute(name, a);
    this.attrs.push(a);
    return data;
  }

  protected finish(m: THREE.MeshBasicNodeMaterial, vfxMask: boolean | undefined): void {
    this.mat = m;
    if (vfxMask) markVfxMask(m);
    this.mesh.material = m;
    this.count = 0;
  }

  /** Thêm một lưới phụ dùng chung hình học (vẽ sau lưới chính một bậc `renderOrder`). */
  protected addLayer(m: THREE.MeshBasicNodeMaterial, name: string, order: number): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geo, m);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    this.extra.push(mesh);
    return mesh;
  }

  /** Mọi lưới của lớp (chính + phụ): gắn vào cảnh / biên dịch trước. */
  get meshes(): THREE.Mesh[] {
    return [this.mesh, ...this.extra];
  }

  get count(): number {
    return this.n;
  }
  /** Số bản thể đang vẽ (0 = ẩn hẳn). Như `CrowdShadow`: r178 chỉ vẽ instanced khi count > 1, nên bản thể thừa phải tự vô hình (`hide`). */
  set count(v: number) {
    this.n = Math.max(0, Math.min(this.capacity, Math.floor(v)));
    if (this.n === 1) this.hide(1);
    (this.mesh as THREE.Mesh & { count: number }).count = Math.max(2, this.n);
    this.mesh.visible = this.n > 0;
    for (const e of this.extra) {
      (e as THREE.Mesh & { count: number }).count = Math.max(2, this.n);
      e.visible = this.n > 0;
    }
  }

  /** Làm bản thể `i` vô hình (cỡ 0). */
  protected abstract hide(i: number): void;

  commit(): void {
    for (const a of this.attrs) a.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    for (const e of this.extra) {
      e.removeFromParent();
      (e.material as THREE.Material).dispose();
    }
    this.geo.dispose();
    this.mat.dispose();
  }
}

export class AoeDecals extends InstQuad {
  /** x, y, z, nửa cạnh R (m): vết phủ ô vuông ±R quanh tâm. */
  readonly pos: Float32Array;
  /** dx, dz (hướng đơn vị), mã hình `AOE_*`, tham số hình `p` (quạt: cos nửa góc; vành: bán kính trong / R; dải: nửa bề rộng / R). */
  readonly dir: Float32Array;
  /** k (báo trước 0..1), w (vị trí sóng trúng 0..1; < 0 = không có sóng), e (tan 0..1), hạt giống. */
  readonly anim: Float32Array;
  /** độ đậm mực nền (0..1), độ đậm chung (0..1), độ sáng nét vàng mép (0..1), hệ số xy của mặt uốn. */
  readonly look: Float32Array;
  /** Mặt uốn theo sân (m, tọa độ tấm lx, lz ∈ [−1, 1]): y += sx·lx + sz·lz + cx·lx² + cz·lz² + exy·lx·lz. */
  readonly bend: Float32Array;

  constructor(o: AoeFxOpts) {
    super(o.capacity, 'horde-aoe-decal', -4, DECAL_SEGS);
    this.pos = this.attr('iPos');
    this.dir = this.attr('iDir');
    this.anim = this.attr('iAnim');
    this.look = this.attr('iLook');
    this.bend = this.attr('iBend');
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.name = 'horde-aoe-decal';
    const iPos = attribute('iPos', 'vec4');
    const iDir = attribute('iDir', 'vec4');
    const iAnim = attribute('iAnim', 'vec4');
    const iLook = attribute('iLook', 'vec4');
    const iBend = attribute('iBend', 'vec4');
    // sân không phẳng (dốc ~3 cm/m): tấm phẳng cỡ lớn sẽ chìm dưới đất một nửa. Uốn tấm theo mặt bậc hai khớp 9 điểm độ cao do `HordeFx` lấy mẫu.
    const lx = positionLocal.x;
    const lz = positionLocal.z;
    const lift = iBend.x.mul(lx).add(iBend.y.mul(lz)).add(iBend.z.mul(lx).mul(lx)).add(iBend.w.mul(lz).mul(lz)).add(iLook.w.mul(lx).mul(lz));
    m.positionNode = vec3(lx.mul(iPos.w), lift, lz.mul(iPos.w)).add(iPos.xyz);
    const ink = color(o.ink);
    const gold = color(o.gold);
    m.outputNode = Fn(() => {
      const R = iPos.w.toVar();
      // q: tọa độ trong vết theo đơn vị R (x → thế giới x, y → thế giới z)
      const q = uv().mul(2).sub(1).toVar();
      const d2 = iDir.xy.toVar();
      const along = dot(q, d2).toVar();
      const perp = q.x.mul(d2.y).sub(q.y.mul(d2.x)).toVar();
      const r = length(q).toVar();
      const kind = iDir.z.toVar();
      const p = iDir.w.toVar();
      // mặt nạ loại hình (không dùng select: mọi nhánh đều tính, tránh bẫy toVar trong if của TSL)
      const mFan = step(0.5, kind).mul(step(kind, 1.5)).toVar();
      const mRing = step(1.5, kind).mul(step(kind, 2.5)).toVar();
      const mRect = step(2.5, kind).mul(step(kind, 3.5)).toVar();
      const mSq = step(3.5, kind).mul(step(kind, 4.5)).toVar();
      const mWh = step(4.5, kind).mul(step(kind, 5.5)).toVar();
      const mPl = step(5.5, kind).mul(step(kind, 6.5)).toVar();
      // vết nứt tỏa tia (#C33): mép tròn (dùng mCircle) nhưng không nét mép / mực nền
      const mCr = step(6.5, kind).toVar();
      // vân tay dùng mép tròn (mCircle gồm cả mWh)
      const mCircle = float(1).sub(mFan).sub(mRing).sub(mRect).sub(mSq).toVar();
      // khoảng cách có dấu tới mép hình (đơn vị R, âm = bên trong)
      const dCircle = r.sub(1);
      const cosT = along.div(max(r, 1e-4));
      const sinH = sqrt(max(float(1).sub(p.mul(p)), 0.04));
      const dFan = max(r.sub(1), p.sub(cosT).mul(r).div(sinH));
      const dRing = abs(r.sub(p.add(1).mul(0.5))).sub(float(1).sub(p).mul(0.5));
      const dRect = max(abs(along).sub(1), abs(perp).sub(p));
      // ô vuông theo hướng: khoảng cách Chebyshev (vành vuông như vành tròn; p = −1 thành ô đặc)
      const cheb = max(abs(along), abs(perp)).toVar();
      const dSq = abs(cheb.sub(p.add(1).mul(0.5))).sub(float(1).sub(p).mul(0.5));
      const dm = dCircle.mul(mCircle).add(dFan.mul(mFan)).add(dRing.mul(mRing)).add(dRect.mul(mRect)).add(dSq.mul(mSq)).mul(R).toVar();
      // ấn hoa mai (AOE_PLUM, #C14): góc gập về thùy gần nhất (2π/5), thùy = elip tâm (p + 1)/2 theo bán kính; nhị vàng ở giữa (2π/10). Nhánh `If`
      // như vân tay: vết khác không tính atan.
      const stamen = float(0).toVar();
      If(mPl.greaterThan(0.5), () => {
        const ang = atan(perp, along.add(1e-5)).toVar();
        const seg = Math.PI * 0.4;
        const phi = ang.sub(floor(ang.div(seg).add(0.5)).mul(seg)).toVar();
        const pa = r.mul(cos(phi));
        const pc = r.mul(sin(phi));
        const ra = float(1).sub(p).mul(0.5).toVar();
        const rc = ra.mul(1.15).toVar();
        const c0 = p.add(1).mul(0.5);
        // cánh thon dần về tâm như cánh hoa thật (không phải năm vòng tròn): bề ngang co còn 0,4 ở gốc
        const taper = mix(float(0.4), float(1), smoothstep(p, c0, pa));
        dm.assign(length(vec2(pa.sub(c0).div(ra), pc.div(rc.mul(taper)))).sub(1).mul(min(ra, rc.mul(taper))).mul(R));
        // nhị: mười sợi mảnh từ 0,07 tới 0,42 R, bao phấn chấm tròn ở đầu sợi (bề ngang tính theo mét: đọc được ở camera xa)
        const seg2 = Math.PI * 0.2;
        const phi2 = ang.add(seg2 * 0.5).sub(floor(ang.add(seg2 * 0.5).div(seg2).add(0.5)).mul(seg2));
        const lineD = abs(r.mul(sin(phi2))).mul(R);
        const fil = float(1).sub(smoothstep(0.03, 0.06, lineD)).mul(step(0.07, r)).mul(smoothstep(0.42, 0.39, r));
        const dot2 = float(1).sub(smoothstep(0.1, 0.16, length(vec2(r.mul(cos(phi2)).sub(0.42), r.mul(sin(phi2)))).mul(R)));
        stamen.assign(max(fil.mul(0.8), dot2));
      });
      // tọa độ "từ gốc ra mép" 0..1: bán kính (tròn, quạt, vành), dọc dải, hoặc Chebyshev (ô vuông)
      const f = mix(mix(r, along.mul(0.5).add(0.5), mRect), cheb, mSq).toVar();
      // tọa độ nhiễu tính từ TÂM vết (mét), không phải tọa độ thế giới: sân ở quanh (1300, 985), hash sin() trên số lớn mất độ chính xác float32 thành ô bàn cờ
      const world = q.mul(R).toVar();
      const seed = iAnim.w;
      // nhiễu nét bút: nhiễu giá trị cắt ngưỡng lộ ô vuông theo trục lưới, nên xoay từng tầng và bẻ miền bằng tầng thấp cho mảng mực loang tự nhiên
      const wp = world.add(vec2(seed.mul(13.1), seed.mul(7.7))).toVar();
      const r1 = vec2(wp.x.mul(0.8).sub(wp.y.mul(0.6)), wp.x.mul(0.6).add(wp.y.mul(0.8))).mul(0.55).toVar();
      const n0 = vnoise(r1).toVar();
      const warped = wp.add(vec2(n0.sub(0.5), vnoise(r1.add(vec2(17.3, 5.1))).sub(0.5)).mul(1.8)).toVar();
      const n1 = vnoise(vec2(warped.x.mul(0.6).add(warped.y.mul(0.8)), warped.y.mul(0.6).sub(warped.x.mul(0.8))).mul(1.15)).toVar();
      const n2 = vnoise(warped.mul(3.7).add(vec2(seed.mul(3.3), seed.mul(19.9)))).toVar();
      const brush = n0.mul(0.3).add(n1.mul(0.4)).add(n2.mul(0.3)).toVar();
      const inside = smoothstep(0.04, -0.04, dm).toVar();
      const k = iAnim.x;
      const w = iAnim.y;
      const e = iAnim.z;
      // báo trước: nét mực mép (nét bút, có chỉ vàng chạy giữa) hiện dần từ gốc ra; mực loang nhạt bên trong theo k
      const reveal = smoothstep(k.mul(1.08).add(0.02), k.mul(1.08).sub(0.1), f).toVar();
      // nửa bề rộng nét mép (m): vùng lớn nét dày hơn chút để còn đọc được ở camera xa
      const lw = R.mul(0.007).add(0.07).toVar();
      const edgeD = abs(dm.add(lw.mul(1.25))).toVar();
      const noRim = float(1).sub(mCr);
      const stroke = float(1).sub(smoothstep(lw.mul(0.5), lw.mul(1.2), edgeD)).mul(reveal).mul(n2.mul(0.45).add(0.55)).mul(iLook.z).mul(noRim).toVar();
      const thread = float(1).sub(smoothstep(lw.mul(0.1), lw.mul(0.34), edgeD)).mul(reveal).mul(iLook.z).mul(noRim).toVar();
      const wash = inside.mul(reveal).mul(brush.mul(0.7).add(0.3)).mul(iLook.x).toVar();
      // trúng: dải sóng vàng rộng ~0,7 m quét theo f; mực tóe phía sau sóng (vùng lớn hơn 8 m tóe nhạt dần: tuyệt chiêu r 18–20 m phủ gần hết khung hình)
      const has = step(0, w).toVar();
      const bw = mix(float(0.7), float(0.35), mRect).div(R).add(0.02);
      // bình phương bằng phép nhân: pow(x, 2) với x âm là không xác định ở WGSL/GLSL (ra NaN, cả vùng sau sóng thành mảng trắng/đen)
      const bd = f.sub(w).div(bw).toVar();
      const band = exp(bd.mul(bd).negate())
        .mul(inside)
        .mul(has)
        .mul(float(1.15).sub(w.mul(0.6)).clamp(0, 1))
        .mul(0.8)
        .toVar();
      const splash = inside.mul(has).mul(smoothstep(w.add(0.02), w.sub(0.12), f)).mul(smoothstep(0.25, 0.75, brush)).mul(iLook.x.mul(mix(float(1.7), float(0.75), smoothstep(8, 16, R)))).toVar();
      // vân tay (AOE_WHORL): vòng bầu dục + một vòng xoắn theo góc (xoáy vân tay), lệch theo nhiễu, đứt quãng (điểm vân); nét vàng mảnh trên quầng mực rộng hơn.
      // Nhánh `If` theo mã hình của bản thể (#C11): vết khác KHÔNG tính atan + vân (trước đây mọi mảnh vết đều trả ~+15% công cho riêng vân tay).
      const ridgeGold = float(0).toVar();
      const ridgeInk = float(0).toVar();
      If(mWh.greaterThan(0.5), () => {
        const nR = floor(max(p, 1));
        const hollow = fract(max(p, 0));
        const rr = length(vec2(q.x, q.y.mul(1.12))).toVar();
        const ph = rr.mul(nR).add(atan(q.y, q.x.add(1e-5)).div(Math.PI * 2)).add(n1.sub(0.5).mul(0.6));
        const rd = abs(fract(ph).sub(0.5)).toVar();
        const ridgeOn = inside.mul(reveal).mul(smoothstep(0.03, 0.12, rr)).mul(step(0.2, n2)).mul(mix(float(1), smoothstep(0.25, 0.95, r), hollow)).toVar();
        ridgeGold.assign(float(1).sub(smoothstep(0.05, 0.13, rd)).mul(ridgeOn).mul(iLook.z));
        ridgeInk.assign(float(1).sub(smoothstep(0.1, 0.28, rd)).mul(ridgeOn).mul(0.55));
      });
      // vết nứt tỏa tia (#C33): nhánh `If` như vân tay (vết khác không tính atan). Mỗi tia là đường gấp khúc: góc lệch theo nhiễu dọc bán kính (mét);
      // khoảng cách tới tia tính theo mét (cung) nên nét giữ bề ngang ở mọi cỡ vùng; mã tia lấy theo modulo số tia (không đứt ở đường nối của atan)
      const crackGold = float(0).toVar();
      const crackInk = float(0).toVar();
      If(mCr.greaterThan(0.5), () => {
        const nR = max(floor(p), 3).toVar();
        const ang = atan(perp, along.add(1e-5)).div(Math.PI * 2);
        // nhiễu gấp khúc lấy theo mã tia thô: mỗi tia cong một kiểu (không xoáy chung thành chong chóng)
        const idc = floor(ang.mul(nR).add(0.5));
        const jit = vnoise(vec2(r.mul(R).mul(0.7), seed.mul(9.1).add(fract(idc.div(nR)).mul(17.3)))).sub(0.5).mul(0.55).add(n2.sub(0.5).mul(0.1));
        const a2 = ang.mul(nR).add(jit).add(seed.mul(3.7)).toVar();
        const id = floor(a2.add(0.5));
        const dl = abs(a2.sub(id)).mul(r).mul(R).mul(Math.PI * 2).div(nR).toVar();
        const ln = mix(float(0.5), float(1), hash21(vec2(fract(id.div(nR)), seed.mul(17.3)))).toVar();
        const t = r.div(ln).toVar();
        // nửa bề ngang (m): dày ở chân kiếm, thon về đầu tia
        const hw = mix(float(0.16), float(0.035), clamp(t, 0, 1)).toVar();
        const on = smoothstep(1, 0.88, t).mul(smoothstep(0.02, 0.07, r)).mul(reveal).toVar();
        crackGold.assign(float(1).sub(smoothstep(hw.mul(0.45), hw, dl)).mul(on).mul(iLook.z));
        crackInk.assign(float(1).sub(smoothstep(hw.mul(1.3), hw.mul(3.2), dl)).mul(on).mul(0.7));
      });
      // nhị hoa mai (#C14): chỉ vàng trên lót mực mảnh (đọc được trên giấy sáng), hiện theo `reveal`
      const stamenOn = stamen.mul(reveal).toVar();
      const inkBase = clamp(wash.add(splash).add(stroke.mul(0.85)).add(ridgeInk).add(stamenOn.mul(0.6)).add(crackInk), 0, 0.85).toVar();
      // tan: rã theo nhiễu, mép rã ánh vàng (chỉ đậm bằng chỗ mực đang có: vùng lớn mực nhạt không thành lưới nứt phủ sân)
      const th = e.mul(1.2).sub(0.2);
      const keep = smoothstep(th, th.add(0.14), brush).toVar();
      const front = float(1).sub(smoothstep(0, 0.07, abs(brush.sub(th.add(0.14))))).mul(step(0.001, e)).mul(clamp(inkBase.mul(2.5), 0, 1)).mul(0.6);
      const goldA = clamp(max(max(max(max(max(thread, band), front), ridgeGold), stamenOn.mul(iLook.z)), crackGold), 0, 1).mul(keep).toVar();
      const inkA = inkBase.mul(keep).toVar();
      const a = max(inkA, goldA).mul(iLook.y);
      // vàng không vượt 1 (không kích bloom): sóng trúng sáng hơn chỉ mép một bậc
      const col = mix(ink, gold.mul(band.mul(0.3).add(1.0)), goldA);
      return vec4(col, a);
    })();
    this.finish(m, o.vfxMask);
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.look[i * 4 + 1] = 0;
  }

  /** Ghi một vết vào ô `i`. */
  set(i: number, x: number, y: number, z: number, R: number, dx: number, dz: number, kind: number, p: number, k: number, w: number, e: number, seed: number, wash: number, alpha: number, line: number): void {
    const o = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = R;
    this.dir[o] = dx;
    this.dir[o + 1] = dz;
    this.dir[o + 2] = kind;
    this.dir[o + 3] = p;
    this.anim[o] = k;
    this.anim[o + 1] = w;
    this.anim[o + 2] = e;
    this.anim[o + 3] = seed;
    this.look[o] = wash;
    this.look[o + 1] = alpha;
    this.look[o + 2] = line;
    this.look[o + 3] = 0;
    this.bend[o] = 0;
    this.bend[o + 1] = 0;
    this.bend[o + 2] = 0;
    this.bend[o + 3] = 0;
  }

  /** Uốn vết `i` theo mặt sân (gọi SAU `set`, vốn đặt tấm phẳng): xem `bend`. */
  fit(i: number, sx: number, sz: number, cx: number, cz: number, exy: number): void {
    const o = i * 4;
    this.bend[o] = sx;
    this.bend[o + 1] = sz;
    this.bend[o + 2] = cx;
    this.bend[o + 3] = cz;
    this.look[o + 3] = exy;
  }
}

/** Cộng vào `glow` của `AoeBlades.set` để bản thể vẽ thành LƯỠI TRĂNG (cung bay theo trục, sừng kéo về sau) thay vì thanh kiếm. */
export const BLADE_CRESCENT = 2;
/** `glow` của `AoeBlades.set` để bản thể vẽ thành VỆT MƯA MỰC (#C11, lốc mưa xiên): nét thon dọc trục, đầu ở mũi. */
export const BLADE_STREAK = 4;

export class AoeBlades extends InstQuad {
  /** x, y, z của CHUÔI kiếm, chiều dài (m). */
  readonly pos: Float32Array;
  /** Trục kiếm (đơn vị, chuôi → mũi), bề rộng (m). */
  readonly axis: Float32Array;
  /** độ đậm (0..1), tan (0..1), hạt giống, độ dày nét vàng (0..1; cộng `BLADE_CRESCENT` = vẽ lưỡi trăng thay kiếm; bằng `BLADE_STREAK` = vệt mưa mực, không chỉ vàng). */
  readonly fx: Float32Array;

  constructor(o: AoeFxOpts) {
    super(o.capacity, 'horde-aoe-blade', 3);
    this.pos = this.attr('iBPos');
    this.axis = this.attr('iBAxis');
    this.fx = this.attr('iBFx');
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.forceSinglePass = true;
    m.name = 'horde-aoe-blade';
    const iP = attribute('iBPos', 'vec4');
    const iA = attribute('iBAxis', 'vec4');
    const iF = attribute('iBFx', 'vec4');
    m.positionNode = Fn(() => {
      const u = uv();
      const ax = iA.xyz;
      const mid = iP.xyz.add(ax.mul(iP.w.mul(0.5)));
      // lưỡi phẳng xoay quanh trục của nó để luôn quay mặt về camera (một quad là đủ ở mọi góc nhìn)
      const side = normalize(cross(ax, cameraPosition.sub(mid)).add(vec3(1e-5, 0, 1e-5)));
      return iP.xyz.add(ax.mul(u.y.mul(iP.w))).add(side.mul(u.x.sub(0.5).mul(iA.w)));
    })();
    const ink = color(o.ink);
    const gold = color(o.gold);
    m.outputNode = Fn(() => {
      const u = uv().toVar();
      const x = abs(u.x.sub(0.5)).mul(2).toVar();
      const y = u.y.toVar();
      // dáng kiếm theo uv: chuôi (0,03–0,16), chắn tay (0,16–0,2), lưỡi (0,2–1) thuôn về mũi
      const bladeW = float(0.5).mul(float(1).sub(smoothstep(0.72, 1, y))).toVar();
      const blade = step(0.2, y).mul(smoothstep(bladeW, bladeW.sub(0.08), x)).toVar();
      const guard = step(0.16, y).mul(step(y, 0.2)).mul(step(x, 0.95));
      const grip = step(0.03, y).mul(step(y, 0.16)).mul(step(x, 0.2));
      const shape = max(blade, max(guard, grip)).toVar();
      // `glow` ≥ 2 = lưỡi trăng, ≥ 4 = vệt mưa mực (#C11); phần lẻ là độ dày nét vàng (kiếm nhỏ 1 = mép vàng dày đọc được từ xa; cự kiếm ~0,3 = thân mực
      // viền chỉ vàng)
      const mS = step(3.5, iF.w).toVar();
      const mC = step(1.5, iF.w).sub(mS).toVar();
      const glow = iF.w.sub(mC.mul(2)).sub(mS.mul(4)).toVar();
      const ew = mix(float(0.1), float(0.3), glow).toVar();
      const edge = blade.mul(smoothstep(bladeW.sub(ew), bladeW.sub(ew.mul(0.33)), x));
      const spine = blade.mul(step(x, mix(float(0.035), float(0.09), glow)));
      const gSword = clamp(max(max(edge, spine.mul(0.8)), guard), 0, 1).mul(mix(float(0.85), float(1), glow));
      // lưỡi trăng: đĩa bán kính 1 tâm ở gốc (uv: ngang −1..1, dọc 0..1 theo hướng bay) trừ đĩa lùi sau; mép trước vàng
      const X = u.x.sub(0.5).mul(2).toVar();
      const ro = length(vec2(X, y)).toVar();
      const ri = length(vec2(X, y.add(0.42))).div(1.22);
      const cres = smoothstep(1.0, 0.95, ro).mul(smoothstep(0.98, 1.03, ri)).toVar();
      const gCres = cres.mul(smoothstep(0.86, 0.93, ro));
      // vệt mưa mực (lốc mưa xiên, #C11): nét bút mảnh dọc trục, đầu rơi (v = 1) đậm và tròn, đuôi thon nhạt dần; không chỉ vàng (lõi ngọc ở lớp cộng)
      const sw = mix(float(0.45), float(0.95), y).toVar();
      const streak = smoothstep(sw, sw.sub(0.3), x).mul(smoothstep(0, 0.45, y)).mul(smoothstep(1, 0.93, y)).mul(mix(float(0.45), float(1), y));
      const body = mix(mix(shape, cres, mC), streak, mS);
      const g = mix(gSword, gCres, mC).mul(float(1).sub(mS)).toVar();
      const n = vnoise(vec2(u.x.mul(3), y.mul(16)).add(vec2(iF.z.mul(31.7), iF.z.mul(11.3)))).toVar();
      const th = iF.y.mul(1.2).sub(0.2);
      const keep = smoothstep(th, th.add(0.16), n);
      const col = mix(ink, gold.mul(1.25), g);
      return vec4(col, body.mul(keep).mul(iF.x));
    })();
    this.finish(m, o.vfxMask);
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.fx[i * 4] = 0;
  }

  /** Ghi một lưỡi vào ô `i`: (x, y, z) chuôi, (ax, ay, az) trục đơn vị. */
  set(i: number, x: number, y: number, z: number, len: number, ax: number, ay: number, az: number, width: number, alpha: number, dissolve: number, seed: number, glow: number): void {
    const o = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = len;
    this.axis[o] = ax;
    this.axis[o + 1] = ay;
    this.axis[o + 2] = az;
    this.axis[o + 3] = width;
    this.fx[o] = alpha;
    this.fx[o + 1] = dissolve;
    this.fx[o + 2] = seed;
    this.fx[o + 3] = glow;
  }
}

/** Màu lõi cộng (sRGB hex): vàng cổ sáng + giấy trắng (đầu nóng nhất). Không đỏ / cam. */
export interface AoeCoreOpts {
  capacity: number;
  gold: string;
  paper: string;
  /** Ngọc (sRGB hex) của tia / đốm có `jade` > 0 (#C6, bộ chiêu Lâm Thồn); thiếu thì dùng ngọc mặc định. */
  jade?: string;
  /** Hệ số bloom chọn lọc của lớp cộng (chỉ lõi nóng nhất vượt ngưỡng). */
  bloom?: number;
  vfxMask?: boolean;
}

/** Số ô dọc cung / ngang dải của dải lụa: 40 × 3 ô = 240 tam giác mỗi dải. */
const RIBBON_SEGS = 40;
const RIBBON_SEGS_V = 3;
/** Đỉnh HDR của lõi cộng (dưới `FX_MAX_HDR` 2,4): chỉ đầu dải / tia nóng nhất chạm tới. */
const CORE_HDR = 2.1;
/** Ngọc lõi cộng khi không có bảng màu Thủy Mặc (lục ngọc nhạt, không đỏ / cam). */
const JADE_FALLBACK = '#9fd4bc';

/**
 * Dải lụa mực cong dựng quanh một gốc (#C4, "vách trăng ngang" của Hoành Kiếm Phá Mạch; dùng lại được cho chiêu vùng khác): cung `2·half` rad quanh
 * hướng θ0, mặt cắt nghiêng từ (rIn·R, yIn) tới (rOut·R, yOut). Quét theo u: đầu ở `head`, thân kéo dài `tail` (theo u) phía sau. Hai lưới cùng hình học:
 * `mesh` = mực trộn thường (khối, đầu nhọn, đuôi tưa rã nhiễu), `core` = lõi cộng (chỉ vàng cổ chạy mép ngoài, đầu giấy trắng HDR, ánh vàng ở mép rã).
 * Hình đặt hoàn toàn theo `uv()` + thuộc tính bản thể (không đọc `positionLocal`).
 */
export class AoeRibbons extends InstQuad {
  /** x, y (mặt đất), z của gốc, bán kính R (m). */
  readonly pos: Float32Array;
  /** θ0 (rad, atan2(dx, dz) của hướng giữa cung), nửa cung (rad), hạt giống, chiều quét (±1). */
  readonly dir: Float32Array;
  /** đầu (0..1 theo u), chiều dài thân (theo u), rã (0..1), độ đậm mực (0..1). */
  readonly anim: Float32Array;
  /** rIn, rOut (phần của R), yIn, yOut (m trên gốc). */
  readonly shape: Float32Array;
  /** độ sáng lõi cộng (0..1), độ lún (m, cộng vào y), độ loang mép mực (0..1), độ lụa vàng của thân trộn thường (0..1, #C28). */
  readonly look: Float32Array;
  /**
   * Nghiêng (#C11, "lốc mưa xiên"): độ lệch ngang theo độ cao (x, z: m ngang mỗi m cao), ngọc (0 vàng cổ → 1 ngọc) của chỉ mép / lõi, dựng đứng (#C17:
   * 1 = cung trong mặt phẳng đứng vuông góc hướng θ0, x thành độ ngả sừng về sau theo R, z bỏ qua).
   */
  readonly lean: Float32Array;
  readonly core: THREE.Mesh;

  constructor(o: AoeFxOpts & { paper: string; coreGold: string; jade?: string; bloom?: number }) {
    super(o.capacity, 'horde-aoe-ribbon', 2, RIBBON_SEGS, RIBBON_SEGS_V);
    this.pos = this.attr('iRPos');
    this.dir = this.attr('iRDir');
    this.anim = this.attr('iRAnim');
    this.shape = this.attr('iRShape');
    this.look = this.attr('iRLook');
    this.lean = this.attr('iRLean');
    const iP = attribute('iRPos', 'vec4');
    const iD = attribute('iRDir', 'vec4');
    const iA = attribute('iRAnim', 'vec4');
    const iS = attribute('iRShape', 'vec4');
    const iL = attribute('iRLook', 'vec4');
    const iX = attribute('iRLean', 'vec4');
    // lưới chỉ phủ cửa sổ đang sống [đầu − thân, đầu] của cung (không tô cả cung 140° rồi bỏ phần ngoài: đỡ fill ở máy yếu)
    const winU = () => clamp(iA.x.sub(iA.y).add(uv().x.mul(iA.y.add(0.03))), 0, 1);
    const place = Fn(() => {
      const u = winU();
      const v = uv().y;
      const rel = u.mul(2).sub(1).mul(iD.y).mul(iD.w).toVar();
      const th = iD.x.add(rel);
      const r = mix(iS.x, iS.y, v).mul(iP.w).toVar();
      // lụa gợn nhẹ theo cung (vồng giữa) + lún dần khi tan
      const y = mix(iS.z, iS.w, v).add(sin(u.mul(Math.PI)).mul(0.18)).add(iL.y).toVar();
      // trục nghiêng (phễu gió xiên, #C11): lệch ngang tỉ lệ độ cao; dải cũ có nghiêng 0 nên không đổi
      const flat = vec3(sin(th).mul(r).add(iX.x.mul(y)), y, cos(th).mul(r).add(iX.y.mul(y)));
      // dựng đứng (#C17, "ba trăng đứng"): cung nằm trong mặt phẳng đứng VUÔNG GÓC hướng bay f = (sin θ0, 0, cos θ0), đỉnh cung ở trên (∩); hai sừng
      // ngả về sau `iX.x`·R·(1 − cos a) (bóng 3D đọc được cả khi bay ngang khung); yIn / yOut thành độ lệch dọc f của mép trong / ngoài (vát lưỡi)
      const fx = sin(iD.x);
      const fz = cos(iD.x);
      const fwd = mix(iS.z, iS.w, v).sub(iX.x.mul(iP.w).mul(float(1).sub(cos(rel))));
      const side = sin(rel).mul(r);
      const stand = vec3(fz.mul(side).add(fx.mul(fwd)), cos(rel).mul(r).add(iL.y), fx.negate().mul(side).add(fz.mul(fwd)));
      return mix(flat, stand, step(0.5, iX.w)).add(iP.xyz);
    });
    // trường chung của hai lớp: s (0 ở đầu → 1 cuối đuôi), thân (mặt nạ mực), nhiễu
    const field = () => {
      const u = winU().toVar();
      const v = uv().y.toVar();
      const R = iP.w;
      const seed = iD.z;
      const s = iA.x.sub(u).div(max(iA.y, 1e-3)).toVar();
      // tọa độ nhiễu theo mét trên mặt dải (cung dài × bề ngang); hạt giống nhỏ (0..1) nên không mất chính xác float32
      const arcLen = iD.y.mul(2).mul(R).mul(iS.x.add(iS.y).mul(0.5));
      const bandW = iS.y.sub(iS.x).mul(R);
      const q = vec2(u.mul(arcLen), v.mul(bandW)).add(vec2(seed.mul(37.1), seed.mul(11.7))).toVar();
      const n0 = vnoise(q.mul(0.55)).toVar();
      const n1 = vnoise(q.mul(vec2(0.35, 2.4)).add(vec2(5.3, 1.7))).toVar();
      const n2 = vnoise(q.mul(2.3).add(vec2(13.1, 3.9))).toVar();
      const brush = n0.mul(0.5).add(n2.mul(0.5)).toVar();
      // nửa bề ngang thân theo s: đầu nhọn (0 → đầy trong 14% đầu), thon dần về đuôi
      const halfW = smoothstep(0.0, 0.14, s).mul(mix(float(1), float(0.5), clamp(s, 0, 1))).mul(0.5).toVar();
      const vv = abs(v.sub(0.5)).toVar();
      // mép thân tưa theo nhiễu, tưa mạnh dần về đuôi; loang thêm khi tan (`look.z`)
      const fray = n2.sub(0.5).mul(mix(float(0.06), float(0.32), clamp(s, 0, 1))).add(iL.z.mul(0.08)).toVar();
      const body = smoothstep(halfW.add(fray), halfW.add(fray).sub(0.05), vv).toVar();
      // đầu cắt sắc, đuôi bị nhiễu ăn dần
      const head = smoothstep(-0.004, 0.006, s);
      const tail = smoothstep(1.0, 0.55, s.add(n1.sub(0.5).mul(0.55)));
      const live = body.mul(head).mul(tail).toVar();
      // rã: ngưỡng nhiễu tăng theo `e`, mép rã có ánh vàng (lớp cộng)
      const { keep, front } = erosion(brush, iA.z, 0.12, 0.05);
      return { u, v, s, vv, live, keep, front, halfW };
    };
    // lớp mực (khối)
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.forceSinglePass = true;
    m.name = 'horde-aoe-ribbon';
    m.positionNode = place();
    const ink = color(o.ink);
    // chỉ mép trộn thường ngả ngọc theo bản thể (bộ chiêu Lâm Thồn, #C11)
    const gold = mix(color(o.gold), color(o.jade ?? JADE_FALLBACK), clamp(iX.z, 0, 1));
    m.outputNode = Fn(() => {
      const f = field();
      // nét bút khô: sợi dọc cung làm thân mực có vân (không phải mảng phẳng)
      const streak = vnoise(vec2(f.u.mul(70), f.v.mul(9)).add(vec2(iD.z.mul(17), 0))).toVar();
      const dense = mix(float(1), float(0.7), smoothstep(0.5, 1, f.s)).mul(streak.mul(0.2).add(0.8));
      const a = f.live.mul(f.keep).mul(dense).mul(iA.w).toVar();
      // mép ngoài vàng cổ TRỘN THƯỜNG (lớp cộng không đọc được trên giấy sáng): chỉ vàng liền ở 3/4 thân trước, tắt dần về đuôi
      const dr = f.v.sub(0.5).sub(f.halfW.mul(0.8)).div(max(f.halfW.mul(0.1), 0.008));
      const rim = exp(dr.mul(dr).negate()).mul(smoothstep(0.85, 0.15, f.s)).mul(f.keep).mul(iA.w).toVar();
      // thân đậm ở đầu, nhạt về đuôi thành loang xám; mép rã ngả vàng nhạt
      // lụa vàng (#C28, `look.w`): thân ngả vàng cổ ở nửa trước, về đuôi tan lại thành mực (vòng lụa của vương miện kiếm); dải cũ có 0 nên không đổi
      const silk = clamp(iL.w, 0, 1).mul(mix(float(1), float(0.45), smoothstep(0.35, 1, f.s)));
      const inkCol = mix(mix(mix(ink, ink.mul(1.6), smoothstep(0.7, 1, f.s)), gold, silk), gold, f.front.mul(0.5));
      return vec4(mix(inkCol, gold, clamp(rim.mul(0.9), 0, 1)), max(a, rim.mul(f.live.add(0.35).clamp(0, 1)).mul(0.9)));
    })();
    this.finish(m, o.vfxMask);
    // lớp lõi cộng: chỉ vàng chạy sát mép ngoài thân + đầu giấy trắng HDR + ánh mép rã
    const c = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    c.forceSinglePass = true;
    c.name = 'horde-aoe-ribbon-core';
    // bản thể không lõi (`look.x` = 0: vầng mây của ấn mây #C25, dải đã tắt lõi lúc rã) co về MỘT điểm ở lượt cộng: tam giác suy biến, không tô điểm ảnh
    // nào (trước đây vẫn chạy cả shader lõi trên diện tích dải rồi nhân alpha 0 — tốn tô ở phone). Lớp mực trộn thường không đổi.
    c.positionNode = place().mul(step(1e-4, iL.x));
    const cg = mix(color(o.coreGold), color(o.jade ?? JADE_FALLBACK), clamp(iX.z, 0, 1));
    const paper = color(o.paper);
    c.outputNode = Fn(() => {
      const f = field();
      // chỉ vàng: dải mảnh nằm TRÊN thân mực đậm, phía trong mép ngoài (lớp cộng chỉ đọc được trên nền tối), sáng dần về đầu
      const edgeV = f.halfW.mul(0.55);
      const dv = f.v.sub(0.5).sub(edgeV).div(max(f.halfW.mul(0.12), 0.008));
      const thread = exp(dv.mul(dv).negate()).mul(smoothstep(0.7, 0.03, f.s)).toVar();
      // đầu nóng: lưỡi sáng mảnh ở 0..6% đầu dải, lõi giấy trắng, đậm về mép ngoài
      const hs = f.s.div(0.06);
      const hot = exp(hs.mul(hs).negate()).mul(smoothstep(f.halfW.add(0.02), f.halfW.mul(0.3), f.vv)).mul(smoothstep(-0.25, 0.2, f.v.sub(0.5))).toVar();
      // độ đậm kẹp ≤ 1: màu đã kẹp `CORE_HDR` nên đỉnh cộng ≤ 2,1 (< FX_MAX_HDR 2,4) kể cả lúc mép rã trùng đầu nóng
      const g = clamp(clamp(thread.add(hot), 0, 1).mul(f.live).mul(f.keep).add(f.front.mul(f.live).mul(0.45)), 0, 1).toVar();
      const col = mix(cg, paper, hot).mul(min(float(CORE_HDR), float(1).add(hot.mul(1.2)).add(thread.mul(0.25))));
      return vec4(col, g.mul(iL.x));
    })();
    // bloom > 0 cũng ghi mặt nạ VFX của Họa Cảnh: không cần `markVfxMask` (nó sẽ đặt bloom về 0)
    markBloom(c, o.bloom ?? 0.55);
    this.core = this.addLayer(c, 'horde-aoe-ribbon-core', 4);
    this.count = 0;
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.anim[i * 4 + 3] = 0;
    this.look[i * 4] = 0;
  }

  /** Ghi một dải vào ô `i` (xem các mảng thuộc tính). */
  set(i: number, x: number, y: number, z: number, R: number, theta: number, half: number, seed: number, sweep: number, head: number, tail: number, erode: number, ink: number, rIn: number, rOut: number, yIn: number, yOut: number, core: number, sink: number, bleed: number, leanX = 0, leanZ = 0, jade = 0, stand = 0, silk = 0): void {
    const o = i * 4;
    this.lean[o] = leanX;
    this.lean[o + 1] = leanZ;
    this.lean[o + 2] = jade;
    this.lean[o + 3] = stand;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = R;
    this.dir[o] = theta;
    this.dir[o + 1] = half;
    this.dir[o + 2] = seed;
    this.dir[o + 3] = sweep;
    this.anim[o] = head;
    this.anim[o + 1] = tail;
    this.anim[o + 2] = erode;
    this.anim[o + 3] = ink;
    this.shape[o] = rIn;
    this.shape[o + 1] = rOut;
    this.shape[o + 2] = yIn;
    this.shape[o + 3] = yOut;
    this.look[o] = core;
    this.look[o + 1] = sink;
    this.look[o + 2] = bleed;
    this.look[o + 3] = silk;
  }
}

/**
 * Lõi cộng dùng chung của chiêu vùng (#C4): mỗi bản thể là một tia lửa kéo vệt theo vận tốc (quad quay quanh trục vận tốc về phía camera) hoặc một
 * đốm tròn (tụ khí). Màu vàng cổ → giấy trắng theo độ nóng, đỉnh HDR `CORE_HDR`; chỉ lớp này (và lõi dải lụa) vào bloom. Một draw call.
 */
export class AoeSparks extends InstQuad {
  /** x, y, z của ĐẦU tia (đốm: tâm), cỡ (nửa bề ngang, m). */
  readonly pos: Float32Array;
  /** vận tốc (m/s) và độ dài vệt (giây vận tốc; 0 = chỉ dài 2 lần cỡ). */
  readonly vel: Float32Array;
  /** độ đậm (0..1), độ nóng (0 vàng → 1 giấy trắng), độ tròn (0 tia, 1 đốm), ngọc (0 vàng cổ → 1 ngọc, #C6). */
  readonly look: Float32Array;

  constructor(o: AoeCoreOpts) {
    super(o.capacity, 'horde-aoe-spark', 5);
    this.pos = this.attr('iSPos');
    this.vel = this.attr('iSVel');
    this.look = this.attr('iSLook');
    const iP = attribute('iSPos', 'vec4');
    const iV = attribute('iSVel', 'vec4');
    const iL = attribute('iSLook', 'vec4');
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    m.forceSinglePass = true;
    m.name = 'horde-aoe-spark';
    m.positionNode = Fn(() => {
      const u = uv();
      // trục = hướng vận tốc (đốm đứng yên: trục đứng); vệt dài = |v|·thời gian vệt, không ngắn hơn 2 lần cỡ
      const ax = normalize(iV.xyz.add(vec3(0, 1e-3, 0)));
      const L = max(length(iV.xyz).mul(iV.w), iP.w.mul(2));
      const side = normalize(cross(ax, cameraPosition.sub(iP.xyz)).add(vec3(1e-5, 0, 1e-5)));
      // tia: đầu ở `pos`, vệt lùi sau; đốm: tâm ở `pos`
      const back = mix(float(1), float(0.5), iL.z);
      return iP.xyz.add(ax.mul(u.y.sub(back).mul(L))).add(side.mul(u.x.sub(0.5).mul(2).mul(iP.w)));
    })();
    const g = color(o.gold);
    const jade = color(o.jade ?? JADE_FALLBACK);
    const paper = color(o.paper);
    m.outputNode = Fn(() => {
      const u = uv();
      const x = u.x.sub(0.5).mul(2);
      const y = u.y;
      // tia: lõi mảnh theo ngang, sáng nhất ở đầu, nhạt dần về đuôi
      const streak = exp(x.mul(x).mul(-5)).mul(smoothstep(0, 0.6, y)).mul(mix(float(0.35), float(1), y));
      const r = length(vec2(x, y.sub(0.5).mul(2)));
      const blob = exp(r.mul(r).mul(-4)).mul(smoothstep(1, 0.7, r));
      const shape = mix(streak, blob, iL.z);
      const heat = clamp(iL.y, 0, 1);
      const col = mix(mix(g, jade, clamp(iL.w, 0, 1)), paper, heat).mul(min(float(CORE_HDR), float(0.95).add(heat.mul(1.15))));
      return vec4(col, shape.mul(iL.x));
    })();
    // bloom > 0 đã ghi vào mặt nạ VFX (Họa Cảnh); KHÔNG gọi `markVfxMask` sau (nó đặt lại cường độ bloom về 0 khi bật nền vẽ tay)
    markBloom(m, o.bloom ?? 0.5);
    this.finish(m, false);
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.look[i * 4] = 0;
  }

  /** Ghi một tia / đốm vào ô `i`. */
  set(i: number, x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, trail: number, alpha: number, heat: number, round: number, jade = 0): void {
    const o = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = size;
    this.vel[o] = vx;
    this.vel[o + 1] = vy;
    this.vel[o + 2] = vz;
    this.vel[o + 3] = trail;
    this.look[o] = alpha;
    this.look[o + 1] = heat;
    this.look[o + 2] = round;
    this.look[o + 3] = jade;
  }
}

/** Ô ngang / dọc của nét triện trên nửa mặt ấn (đối xứng trái phải), phần cạnh dành cho vùng nét (trong khung đôi), nửa bề dày nét (phần ô). */
const GLYPH = { cols: 2.5, rows: 5, span: 0.6, stroke: 0.17 } as const;

/** Hộp đơn vị 6 mặt × 4 đỉnh: `aBox` = (góc x, y, z ∈ ±1, mặt 0 trên / 1 dưới / 2 bên); uv riêng từng mặt (mặt bên: v = 0 đáy → 1 đỉnh). Mặt trước ngược chiều kim đồng hồ nhìn từ ngoài. */
function boxCorners(): { box: Float32Array; uv: Float32Array; idx: number[] } {
  // [gốc, cạnh 1, cạnh 2, mặt]; cross(cạnh 1, cạnh 2) = pháp tuyến ra ngoài
  const faces: [number[], number[], number[], number][] = [
    [[-1, 1, -1], [0, 0, 2], [2, 0, 0], 0],
    [[-1, -1, -1], [2, 0, 0], [0, 0, 2], 1],
    [[1, -1, -1], [0, 2, 0], [0, 0, 2], 2],
    [[-1, -1, -1], [0, 0, 2], [0, 2, 0], 2],
    [[-1, -1, 1], [2, 0, 0], [0, 2, 0], 2],
    [[-1, -1, -1], [0, 2, 0], [2, 0, 0], 2],
  ];
  const box = new Float32Array(24 * 4);
  const uvs = new Float32Array(24 * 2);
  const idx: number[] = [];
  faces.forEach(([o, a, b, face], f) => {
    // mặt bên ±x trải uv theo z, các mặt khác theo x
    const alongZ = face === 2 && a[0] === 0 && b[0] === 0;
    for (let k = 0; k < 4; k++) {
      const ia = k === 1 || k === 2 ? 1 : 0;
      const ib = k >= 2 ? 1 : 0;
      const x = o[0]! + a[0]! * ia + b[0]! * ib;
      const y = o[1]! + a[1]! * ia + b[1]! * ib;
      const z = o[2]! + a[2]! * ia + b[2]! * ib;
      const v = f * 4 + k;
      box[v * 4] = x;
      box[v * 4 + 1] = y;
      box[v * 4 + 2] = z;
      box[v * 4 + 3] = face;
      uvs[v * 2] = ((alongZ ? z : x) + 1) / 2;
      uvs[v * 2 + 1] = ((face < 2 ? z : y) + 1) / 2;
    }
    const v0 = f * 4;
    idx.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
  });
  return { box, uv: uvs, idx };
}

/**
 * Phiến ấn triện vuông (#C6, "ấn vuông dập" của Ngưng Thần Ấn): khối hộp dẹt xoay theo hướng chiêu; mặt trên mực có khung đôi vàng + nét triện sinh từ
 * hash (đối xứng trái phải, cố định nên lần nào cũng cùng một ấn; không phải chữ đọc được), mặt bên mực có chỉ vàng mép trên. Hai draw cùng hình học:
 * `mesh` = mực trộn thường (khối), `core` = lõi cộng (nét triện ngọc + khung vàng cổ, chớp giấy trắng lúc dập; bloom chọn lọc). Khối lún xuống đất thì mặt
 * trên còn lại thành dấu ấn sát đất rồi rã theo nhiễu, mép rã ánh vàng. Hình đặt theo thuộc tính `aBox` + thuộc tính bản thể (không đọc `positionLocal`).
 * Chỉ vẽ mặt trước (khối lồi kín): không cần hai mặt, không lộ mặt sau qua mực trong.
 */
export class AoeSeals extends InstQuad {
  /** x, y (ĐÁY khối), z, nửa cạnh (m). */
  readonly pos: Float32Array;
  /** θ (rad, atan2(dx, dz) của hướng chiêu), bề dày (m), nén dọc (1 = nguyên), phình ngang (1 = nguyên). */
  readonly rot: Float32Array;
  /** độ đậm mực (0..1), rã (0..1), hạt giống (0..1), 0. */
  readonly anim: Float32Array;
  /** độ sáng lõi cộng (0..1), độ nóng (0 → giấy trắng), ngọc của nét triện (0..1), 0. */
  readonly look: Float32Array;
  readonly core: THREE.Mesh;

  constructor(o: AoeFxOpts & { paper: string; coreGold: string; jade?: string; bloom?: number }) {
    super(o.capacity, 'horde-aoe-seal', 3);
    const b = boxCorners();
    // thay tấm phẳng của `InstQuad` bằng hộp (position chỉ để three biết số đỉnh; hình đặt hoàn toàn bằng `aBox`)
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
    this.geo.setAttribute('aBox', new THREE.BufferAttribute(b.box, 4));
    this.geo.setIndex(b.idx);
    this.pos = this.attr('iKPos');
    this.rot = this.attr('iKRot');
    this.anim = this.attr('iKAnim');
    this.look = this.attr('iKLook');
    const aB = attribute('aBox', 'vec4');
    const iP = attribute('iKPos', 'vec4');
    const iR = attribute('iKRot', 'vec4');
    const iA = attribute('iKAnim', 'vec4');
    const iL = attribute('iKLook', 'vec4');
    const place = Fn(() => {
      const h = iP.w.mul(iR.w);
      const lx = aB.x.mul(h);
      const lz = aB.z.mul(h);
      const ly = aB.y.mul(0.5).add(0.5).mul(iR.y).mul(iR.z);
      const c = cos(iR.x);
      const s = sin(iR.x);
      // trục z cục bộ → (sin θ, cos θ) = hướng chiêu
      return vec3(lx.mul(c).add(lz.mul(s)), ly, lz.mul(c).sub(lx.mul(s))).add(iP.xyz);
    });
    // trường chung của hai lớp: mặt nạ mặt, khung đôi, nét triện, rã
    const field = () => {
      const u = uv().toVar();
      const face = aB.w.toVar();
      const mTop = float(1).sub(step(0.5, face)).toVar();
      const mSide = step(1.5, face).toVar();
      const q = u.mul(2).sub(1).toVar();
      const seed = iA.z;
      // nhiễu nét bút cố định theo mặt ấn (không theo hạt giống: ấn lần nào cũng một dáng); hạt giống chỉ đổi đường rã
      const nb = vnoise(q.mul(5.5).add(vec2(3.7, 9.1))).toVar();
      const cheb = max(abs(q.x), abs(q.y)).add(nb.sub(0.5).mul(0.03)).toVar();
      const band = (a: number, b2: number) => smoothstep(a - 0.012, a + 0.012, cheb).mul(float(1).sub(smoothstep(b2 - 0.012, b2 + 0.012, cheb)));
      const frame = max(band(0.8, 0.9), band(0.7, 0.735)).toVar();
      // nét triện: lưới 2,5 × 5 ô trên nửa mặt (đối xứng qua trục giữa), mỗi ô có / không nét ngang, nét dọc theo hash; nét ngang phủ hết ô nên nối liền ô bên
      const g = q.div(GLYPH.span).toVar();
      const gx = abs(g.x).mul(GLYPH.cols).toVar();
      const gy = g.y.mul(0.5).add(0.5).mul(GLYPH.rows).toVar();
      const cell = vec2(floor(gx), floor(gy)).toVar();
      const fx = abs(fract(gx).sub(0.5)).toVar();
      const fy = abs(fract(gy).sub(0.5)).toVar();
      const w = nb.sub(0.5).mul(0.06).add(GLYPH.stroke).toVar();
      const hs = step(0.42, hash21(cell.add(vec2(3.1, 7.3)))).mul(float(1).sub(smoothstep(w.sub(0.03), w.add(0.03), fy)));
      const vs = step(0.5, hash21(cell.add(vec2(11.7, 1.9)))).mul(float(1).sub(smoothstep(w.sub(0.03), w.add(0.03), fx)));
      const inG = float(1).sub(smoothstep(0.97, 1.03, max(abs(g.x), abs(g.y))));
      const glyph = max(hs, vs).mul(inG).mul(mTop).toVar();
      const marks = max(frame.mul(mTop), glyph).toVar();
      // rã: nhiễu theo mặt (mặt trên theo q, mặt bên theo chu vi + chiều cao), ngưỡng tăng theo `e`; mép rã có ánh vàng
      const ep = mix(vec2(u.x.mul(4).add(face.mul(7.3)), u.y.mul(1.3)), q.mul(2.2), mTop).add(vec2(seed.mul(17.3), seed.mul(5.9))).toVar();
      const en = vnoise(ep).mul(0.6).add(vnoise(ep.mul(3.1).add(vec2(4.2, 8.8))).mul(0.4)).toVar();
      const { keep, front } = erosion(en, iA.y, 0.1, 0.05);
      return { u, mTop, mSide, frame, glyph, marks, keep, front };
    };
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.forceSinglePass = true;
    m.name = 'horde-aoe-seal';
    m.positionNode = place();
    const ink = color(o.ink);
    const gold = color(o.gold);
    m.outputNode = Fn(() => {
      const f = field();
      // mặt bên: mực sáng hơn một bậc (đọc khối), vân bút dọc, chỉ vàng ở mép trên; đáy mực
      const streak = vnoise(vec2(f.u.x.mul(22), f.u.y.mul(2.5)).add(vec2(5.1, 2.3)));
      const rim = smoothstep(0.84, 0.93, f.u.y).mul(f.mSide);
      const side = mix(ink.mul(float(1.25).add(streak.mul(0.25))), gold, rim.mul(0.85));
      const top = mix(ink, gold, f.marks.mul(0.9));
      const col = mix(mix(ink, side, f.mSide), top, f.mTop);
      // mép rã ngả vàng nhạt; khối giữ đặc tới lúc rã
      const a = mix(float(0.92), float(0.96), f.mTop).mul(f.keep).mul(iA.x);
      return vec4(mix(col, gold, f.front.mul(0.6)), max(a, f.front.mul(iA.x).mul(0.8)));
    })();
    this.finish(m, o.vfxMask);
    // lõi cộng: nét triện ngọc + khung vàng cổ trên mặt trên, chớp giấy trắng lúc dập; độ đậm kẹp ≤ 1, màu ≤ `CORE_HDR`
    const c = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    c.forceSinglePass = true;
    c.name = 'horde-aoe-seal-core';
    c.positionNode = place();
    const cg = color(o.coreGold);
    const jade = color(o.jade ?? JADE_FALLBACK);
    const paper = color(o.paper);
    c.outputNode = Fn(() => {
      const f = field();
      const hot = clamp(iL.y, 0, 1);
      const tint = mix(cg, jade, f.glyph.mul(clamp(iL.z, 0, 1)));
      const col = mix(tint, paper, hot).mul(min(float(CORE_HDR), float(1).add(hot.mul(1.1))));
      const g = clamp(f.glyph.add(f.frame.mul(f.mTop).mul(0.7)).mul(f.keep).add(f.front.mul(0.4)), 0, 1);
      return vec4(col, g.mul(clamp(iL.x, 0, 1)));
    })();
    // bloom > 0 đã ghi mặt nạ VFX (Họa Cảnh): không gọi `markVfxMask` sau
    markBloom(c, o.bloom ?? 0.55);
    this.core = this.addLayer(c, 'horde-aoe-seal-core', 4);
    this.count = 0;
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.anim[i * 4] = 0;
    this.look[i * 4] = 0;
  }

  /** Ghi một phiến ấn vào ô `i` (xem các mảng thuộc tính). */
  set(i: number, x: number, y: number, z: number, half: number, theta: number, thick: number, squash: number, bulge: number, ink: number, erode: number, seed: number, core: number, hot: number, jade: number): void {
    const o = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = half;
    this.rot[o] = theta;
    this.rot[o + 1] = thick;
    this.rot[o + 2] = squash;
    this.rot[o + 3] = bulge;
    this.anim[o] = ink;
    this.anim[o + 1] = erode;
    this.anim[o + 2] = seed;
    this.anim[o + 3] = 0;
    this.look[o] = core;
    this.look[o + 1] = hot;
    this.look[o + 2] = jade;
    this.look[o + 3] = 0;
  }
}

/** Số ô quanh thân / dọc thân của cột ngón tay: 16 × 22 ô = 704 tam giác mỗi ngón. */
const FINGER_SEGS_U = 16;
const FINGER_SEGS_V = 22;
/** Dọc thân dồn vòng về đầu ngón (v → s = v^1,6): đầu tròn và đốt cuối đủ vòng, phần trên chìm vào mây thưa vòng. */
const FINGER_V_POW = 1.6;
/** Độ nghiêng trục ngón ra xa camera (m ngang mỗi m dọc, ~31°): gần vuông góc tia nhìn của camera Biển Quái. */
const FINGER_LEAN = 0.6;
const FINGER_SKEW = 1.0;
/** Đốt ngón (phần bán kính tính từ đầu ngón): khớp đầu và khớp giữa; móng từ `nail0` tới `nail1`, nửa góc `nailHalf` rad quanh mặt hướng camera. */
const FINGER_KNUCKLE = { j1: 2.3, j2: 5.0, nail0: 0.3, nail1: 1.95, nailHalf: 0.78 } as const;

/**
 * Cột ngón tay cổ (#C9, Cổ Chỉ Trấn Thế của Lâm Thồn): ống tiện (16 × 22 ô) dựng theo uv, đầu ngón tròn ở DƯỚI chỉ xuống đất, hai khớp phình nhẹ, thân
 * nở dần lên trên rồi loe ra tan thành mây mực ở đầu trên. Mặt cắt hơi dẹt, luôn quay mặt lưng ngón (có móng) về phía camera; trục nghiêng ra xa camera
 * (`FINGER_LEAN`) để đọc như ngón ấn từ trời phía trước xuống, đầu ngón đi dọc trục. Hai draw cùng hình học: `mesh` = mực trộn thường (viền mực đậm theo góc nhìn, ruột loang nhạt, nét bút khô dọc thân, nếp
 * đốt, móng loang giấy viền vàng, mây đầu trên rã theo nhiễu), `core` = lõi cộng (chỉ vàng nếp đốt, viền móng ngọc, chớp giấy trắng ở đầu ngón; bloom
 * chọn lọc). `form` hiện thân từ mây xuống (rã ngược theo dọc thân). Hình đặt theo `uv()` + thuộc tính bản thể (không đọc `positionLocal`).
 */
export class AoeFingers extends InstQuad {
  /** x, y (MẶT ĐẤT dưới đầu ngón), z, bán kính thân (m). */
  readonly pos: Float32Array;
  /** chiều dài (m), phình đốt (1 = nguyên), phần mây ở đầu trên (0..1), hiện thân (0 chưa có → 1 đủ). */
  readonly shape: Float32Array;
  /** độ đậm mực (0..1), rã (0..1), hạt giống (0..1), độ cao đầu ngón trên mặt đất (m, đi dọc trục nghiêng; âm = ấn lún). */
  readonly anim: Float32Array;
  /** độ sáng lõi cộng (0..1), độ nóng đầu ngón (0 → giấy trắng), ngọc của viền móng (0..1), 0. */
  readonly look: Float32Array;
  readonly core: THREE.Mesh;

  constructor(o: AoeFxOpts & { paper: string; coreGold: string; jade?: string; bloom?: number }) {
    super(o.capacity, 'horde-aoe-finger', 3, FINGER_SEGS_U, FINGER_SEGS_V);
    this.pos = this.attr('iFPos');
    this.shape = this.attr('iFShape');
    this.anim = this.attr('iFAnim');
    this.look = this.attr('iFLook');
    const iP = attribute('iFPos', 'vec4');
    const iS = attribute('iFShape', 'vec4');
    const iA = attribute('iFAnim', 'vec4');
    const iL = attribute('iFLook', 'vec4');
    const K = FINGER_KNUCKLE;
    // khung của ngón: f = hướng ngang tới camera (lệch một chút khỏi 0 khi camera đứng thẳng trên); trục A nghiêng ra xa camera `FINGER_LEAN` (thân gần
    // vuông góc tia nhìn của camera Biển Quái chúc ~57°: bóng dài, rõ dáng); X = ngang; B = mặt lưng ngón (vuông góc A, hướng về camera)
    const frame = () => {
      const d = cameraPosition.sub(iP.xyz);
      const f = normalize(vec2(d.x, d.z).add(vec2(1e-4, 1e-4))).toVar();
      // hướng nghiêng = ra xa camera xoay lệch `FINGER_SKEW` rad: ngón chéo khung hình (dáng động hơn cột đứng giữa màn)
      const cs = Math.cos(FINGER_SKEW);
      const sn = Math.sin(FINGER_SKEW);
      const lx = f.x.mul(-cs).sub(f.y.mul(sn));
      const lz = f.y.mul(-cs).add(f.x.mul(sn));
      const A = normalize(vec3(lx.mul(FINGER_LEAN), 1, lz.mul(FINGER_LEAN))).toVar();
      const fh = vec3(f.x, 0, f.y);
      const B = normalize(fh.sub(A.mul(dot(fh, A)))).toVar();
      const X = cross(A, B).toVar();
      return { A, X, B };
    };
    // bán kính thân tại t (m từ đầu ngón): đầu tròn (một phần tư elip dài 1,05 bán kính), hai khớp phình, nở dần lên trên, đầu trên loe thành mây
    const radiusAt = (t: N, s: N) => {
      const rad = iP.w;
      const cap = max(rad.mul(1.05), 1e-3);
      const c = max(float(1).sub(t.div(cap)), 0);
      const tip = sqrt(max(float(1).sub(c.mul(c)), 0));
      const k1 = t.sub(rad.mul(K.j1)).div(rad.mul(0.45));
      const k2 = t.sub(rad.mul(K.j2)).div(rad.mul(0.5));
      const knuckle = exp(k1.mul(k1).negate()).mul(0.09).add(exp(k2.mul(k2).negate()).mul(0.12)).mul(iS.y);
      const taper = clamp(t.div(rad.mul(8)), 0, 1).mul(0.18);
      const flare = smoothstep(float(1).sub(iS.z), 1, s).mul(0.7);
      return rad.mul(tip).mul(float(1).add(knuckle).add(taper).add(flare));
    };
    // điểm trên thân theo uv (dùng ở đỉnh để đặt hình VÀ ở mảnh để lấy tia nhìn / pháp tuyến): đầu ngón ở mặt đất (iP.y) + A·(h / A.y), h = độ cao đầu
    // ngón (âm = ấn lún); mặt cắt: X ngang, B về camera (dẹt 0,86); −sin để mặt trước (ngược kim đồng hồ) hướng ra ngoài
    const geom = () => {
      const s = pow(uv().y, FINGER_V_POW);
      const t = s.mul(iS.x);
      const r = radiusAt(t, s);
      const phi = uv().x.mul(Math.PI * 2);
      const { A, X, B } = frame();
      const sx = sin(phi).negate();
      const cz = cos(phi);
      const tip = iP.xyz.add(A.mul(iA.w.div(A.y)));
      const P = tip.add(A.mul(t)).add(X.mul(sx.mul(r))).add(B.mul(cz.mul(r).mul(0.86)));
      const Nn = normalize(X.mul(sx).add(B.mul(cz.div(0.86))));
      return { P, Nn };
    };
    const place = Fn(() => geom().P);
    // trường chung của hai lớp: góc nhìn, nếp đốt, móng, mây, hiện thân, rã
    const field = () => {
      const u = uv().x.toVar();
      const s = pow(uv().y, FINGER_V_POW).toVar();
      const rad = iP.w;
      const t = s.mul(iS.x).toVar();
      // góc quanh thân tính từ mặt hướng camera (−π..π), liền mạch ở mặt trước
      const phs = fract(u.add(0.5)).sub(0.5).mul(Math.PI * 2).toVar();
      const facing = cos(phs).toVar();
      // góc nhìn THẬT (pháp tuyến · tia tới camera): viền mực đậm ở mép bóng, kể cả khi camera chúc gần thẳng xuống
      const g = geom();
      const ndv = clamp(dot(g.Nn, normalize(cameraPosition.sub(g.P))), 0, 1).toVar();
      const seed = iA.z;
      // nhiễu theo mét trên mặt thân (chu vi × dọc), hạt giống nhỏ nên giữ chính xác float32
      const q = vec2(u.mul(Math.PI * 2).mul(rad), t).add(vec2(seed.mul(23.7), seed.mul(9.1))).toVar();
      const n0 = vnoise(q.mul(vec2(0.9, 0.35))).toVar();
      const n1 = vnoise(q.mul(2.6).add(vec2(7.3, 2.9))).toVar();
      const brush = n0.mul(0.55).add(n1.mul(0.45)).toVar();
      // nếp đốt: một nếp chính + một nếp mảnh ngay trên, chỉ ở nửa lưng ngón
      const crease = (j: number) => {
        const a = t.sub(rad.mul(j)).div(rad.mul(0.06));
        const b = t.sub(rad.mul(j + 0.22)).div(rad.mul(0.04));
        return exp(a.mul(a).negate()).add(exp(b.mul(b).negate()).mul(0.55));
      };
      const back = smoothstep(-0.1, 0.45, facing);
      const folds = clamp(crease(K.j1).add(crease(K.j2)), 0, 1).mul(back).mul(n1.mul(0.5).add(0.6)).toVar();
      // móng: ô bo tròn phía đầu ngón trên mặt lưng (đơn vị: nửa góc × đoạn dọc)
      const nx = phs.div(K.nailHalf);
      const ny = t.div(rad).sub(K.nail0).div(K.nail1 - K.nail0);
      const dn = max(length(vec2(nx, max(float(0.35).sub(ny), 0).div(0.35))), ny).toVar();
      const nail = smoothstep(1.02, 0.94, dn).toVar();
      const nailRim = float(1).sub(smoothstep(0.03, 0.09, abs(dn.sub(0.97)))).toVar();
      // mây đầu trên (rã theo nhiễu, mép xơ; đỉnh ống luôn trong suốt) và hiện thân từ trên xuống theo `form`
      const cloud = float(1).sub(smoothstep(float(1).sub(iS.z), 1, s.add(n0.sub(0.5).mul(0.3)))).toVar();
      const top = smoothstep(1, 0.9, s).toVar();
      // form 1 → ngưỡng −0,2 (hiện đủ, kể cả đầu ngón); form 0 → 1 (ẩn hết)
      const rev = float(1).sub(iS.w).mul(1.2).sub(0.2);
      const shown = smoothstep(rev.sub(0.1), rev, s.add(n1.sub(0.5).mul(0.12))).mul(top).toVar();
      const { keep, front } = erosion(brush, iA.y, 0.1, 0.05);
      return { u, s, t, ndv, dn, folds, nail, nailRim, cloud, shown, keep, front };
    };
    // sương độ cao của bầu không khí làm cột cao 5–12 m bạc trắng như giấy: VFX không nhận sương (như `render/materials/vfx.ts`)
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    m.forceSinglePass = true;
    m.name = 'horde-aoe-finger';
    m.positionNode = place();
    const ink = color(o.ink);
    const gold = color(o.gold);
    const paperInk = color(o.paper);
    m.outputNode = Fn(() => {
      const f = field();
      // viền mực đậm ở hai mép theo góc nhìn, ruột loang nhạt (giấy thấm mực); nét bút khô dọc thân
      const rim = smoothstep(0.7, 0.2, f.ndv).toVar();
      const streak = vnoise(vec2(f.u.mul(46), f.t.mul(0.22)).add(vec2(iA.z.mul(13), 0)));
      const wash = mix(ink, paperInk, float(0.12).mul(float(1).sub(rim)).mul(streak.mul(0.5).add(0.5)));
      // móng loang giấy nhạt hơn, viền vàng cổ trộn thường; nếp đốt mực đậm
      // móng loang giấy (tương phản với thân mực), viền móng: vòng mực đậm ngoài + chỉ vàng trong
      const nailInk = float(1).sub(smoothstep(0.06, 0.14, abs(f.dn.sub(1.05))));
      const body = mix(mix(mix(wash, paperInk, f.nail.mul(0.5)), ink, nailInk), ink, f.folds.mul(0.85));
      const col = mix(mix(body, gold, f.nailRim.mul(0.85)), gold, f.front.mul(0.6));
      // mây đầu trên nhạt dần thành loang xám (độ đậm theo `cloud`)
      const dens = mix(float(0.15), float(0.94), f.cloud).mul(mix(float(0.86), float(1), rim));
      const a = dens.mul(f.keep).mul(f.shown).mul(iA.x);
      return vec4(col, max(a, f.front.mul(f.shown).mul(iA.x).mul(0.7)));
    })();
    this.finish(m, o.vfxMask);
    // lõi cộng: chỉ vàng nếp đốt + viền móng ngọc (sáng theo lõi) + chớp giấy trắng ở đầu ngón (độ nóng); độ đậm kẹp ≤ 1, màu ≤ `CORE_HDR`
    const c = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    c.forceSinglePass = true;
    c.name = 'horde-aoe-finger-core';
    c.positionNode = place();
    const cg = color(o.coreGold);
    const jade = color(o.jade ?? JADE_FALLBACK);
    const paper = color(o.paper);
    c.outputNode = Fn(() => {
      const f = field();
      const hot = clamp(iL.y, 0, 1);
      // đầu ngón nóng: tắt dần trong ~0,8 bán kính tính từ mũi (chớp gọn ở chỗ ấn, không trắng cả thân)
      const tipW = exp(f.t.div(iP.w.mul(0.8)).negate()).toVar();
      const lines = clamp(f.folds.mul(0.55).add(f.nailRim.mul(0.9)), 0, 1).mul(clamp(iL.x, 0, 1));
      const g = clamp(lines.add(tipW.mul(hot)).mul(f.keep).mul(f.cloud).mul(f.shown).add(f.front.mul(f.shown).mul(0.35)), 0, 1);
      const tint = mix(cg, jade, f.nailRim.mul(clamp(iL.z, 0, 1)));
      const col = mix(tint, paper, hot.mul(tipW)).mul(min(float(CORE_HDR), float(1).add(hot.mul(tipW).mul(1.1))));
      return vec4(col, g);
    })();
    // bloom > 0 đã ghi mặt nạ VFX (Họa Cảnh): không gọi `markVfxMask` sau
    markBloom(c, o.bloom ?? 0.55);
    this.core = this.addLayer(c, 'horde-aoe-finger-core', 4);
    this.count = 0;
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.anim[i * 4] = 0;
    this.look[i * 4] = 0;
    this.look[i * 4 + 1] = 0;
  }

  /** Ghi một ngón vào ô `i` (xem các mảng thuộc tính). */
  set(i: number, x: number, y: number, z: number, rad: number, len: number, h: number, bulge: number, cloud: number, form: number, ink: number, erode: number, seed: number, core: number, hot: number, jade: number): void {
    const o = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = rad;
    this.shape[o] = len;
    this.shape[o + 1] = bulge;
    this.shape[o + 2] = cloud;
    this.shape[o + 3] = form;
    this.anim[o] = ink;
    this.anim[o + 1] = erode;
    this.anim[o + 2] = seed;
    this.anim[o + 3] = h;
    this.look[o] = core;
    this.look[o + 1] = hot;
    this.look[o + 2] = jade;
    this.look[o + 3] = 0;
  }
}

/** Số ô ngang / dọc của cánh mai: 6 × 8 ô = 96 tam giác mỗi cánh. */
const PETAL_SEGS_U = 6;
const PETAL_SEGS_V = 8;
/** Nửa bề ngang tấm cánh (phần chiều dài): cánh mai tròn, ngang gần bằng dài. */
const PETAL_HALF = 0.5;

/**
 * Cánh hoa mai (#C14, "hoa mai năm cánh" của Mai Hoa Phong Ấn): tấm 6 × 8 ô dựng theo uv + khung riêng từng cánh (gốc, trục A gốc → đầu cánh, pháp tuyến
 * N ⟂ A), khum lòng theo bề ngang (`cup`) và cong ngược ở đầu cánh (`curl`). Dáng cánh cắt bằng SDF trong mảnh: bầu tròn, cuống thót, đầu cánh lõm nhẹ, mép
 * run theo nhiễu nét bút. Hai draw cùng hình học: `mesh` = mực-ngọc trộn thường (viền mực đậm như nét câu hoa mai, ruột loang ngọc nhạt, ba gân mực, chỉ
 * vàng sát viền), `core` = lõi cộng (chỉ ngọc trong viền, gân vàng cổ, chớp giấy trắng ở đầu cánh; bloom chọn lọc). Hình đặt theo `uv()` + thuộc tính bản
 * thể (không đọc `positionLocal`).
 */
export class AoePetals extends InstQuad {
  /** x, y, z của GỐC cánh, chiều dài cánh (m). */
  readonly pos: Float32Array;
  /** Trục cánh A (đơn vị, gốc → đầu), độ khum lòng (phần chiều dài ở mép ngang). */
  readonly axis: Float32Array;
  /** Pháp tuyến mặt cánh N (đơn vị, ⟂ A, phía lòng cánh), độ cong ngược ở đầu cánh (phần chiều dài). */
  readonly norm: Float32Array;
  /** độ đậm mực (0..1), rã (0..1), hạt giống (0..1), 0. */
  readonly anim: Float32Array;
  /** độ sáng lõi cộng (0..1), độ nóng đầu cánh (0 → giấy trắng), ngọc của chỉ viền (0..1), 0. */
  readonly look: Float32Array;
  readonly core: THREE.Mesh;

  constructor(o: AoeFxOpts & { paper: string; coreGold: string; jade?: string; bloom?: number }) {
    super(o.capacity, 'horde-aoe-petal', 3, PETAL_SEGS_U, PETAL_SEGS_V);
    this.pos = this.attr('iPPos');
    this.axis = this.attr('iPAxis');
    this.norm = this.attr('iPNorm');
    this.anim = this.attr('iPAnim');
    this.look = this.attr('iPLook');
    const iP = attribute('iPPos', 'vec4');
    const iA = attribute('iPAxis', 'vec4');
    const iN = attribute('iPNorm', 'vec4');
    const iM = attribute('iPAnim', 'vec4');
    const iL = attribute('iPLook', 'vec4');
    const place = Fn(() => {
      const u = uv();
      const x = u.x.mul(2).sub(1).mul(PETAL_HALF);
      const s = u.y;
      const L = iP.w;
      const A = iA.xyz;
      const N = iN.xyz;
      const X = cross(N, A);
      // khum lòng theo bề ngang (mép cánh vểnh về phía N), đầu cánh cong ngược ra ngoài
      const bend = x.mul(x).mul(4).mul(iA.w).sub(s.mul(s).mul(iN.w));
      return iP.xyz.add(A.mul(s.mul(L))).add(X.mul(x.mul(L))).add(N.mul(bend.mul(L)));
    });
    // trường chung của hai lớp: khoảng cách tới mép cánh (phần chiều dài, âm = trong), viền, gân, rã
    const field = () => {
      const u = uv().toVar();
      const x = u.x.mul(2).sub(1).mul(PETAL_HALF).toVar();
      const s = u.y.toVar();
      const seed = iM.z;
      // nhiễu theo mét trên mặt cánh; hạt giống nhỏ nên giữ chính xác float32
      const q = vec2(x, s).mul(iP.w).add(vec2(seed.mul(29.3), seed.mul(7.1))).toVar();
      const n0 = vnoise(q.mul(1.7)).toVar();
      const n1 = vnoise(q.mul(4.6).add(vec2(6.1, 2.7))).toVar();
      // bầu tròn tâm s 0,56 (bán trục 0,44 dọc × 0,47 ngang), thon dần thành nêm về gốc (không cuống que); đầu cánh lõm nhẹ; mép run theo nhiễu
      const wS = mix(float(0.12), float(0.47), smoothstep(0.0, 0.62, s));
      const dBowl = length(vec2(x.div(wS), s.sub(0.56).div(0.44))).sub(1).mul(0.42);
      const notch = float(0.055).sub(length(vec2(x, s.sub(1.025))));
      const d = max(dBowl, notch).add(n1.sub(0.5).mul(0.03)).toVar();
      const inside = smoothstep(0.012, -0.012, d).toVar();
      const rim = float(1).sub(smoothstep(0.02, 0.075, d.negate())).toVar();
      // ba gân mực từ cuống tỏa ra, nhạt dần về đầu cánh
      const vein = (k: number) => float(1).sub(smoothstep(0.006, 0.017, abs(x.sub(s.mul(0.22 * k)))));
      const veins = max(max(vein(-1), vein(0)), vein(1)).mul(smoothstep(0.06, 0.18, s)).mul(smoothstep(0.82, 0.45, s)).mul(n0.mul(0.4).add(0.6)).toVar();
      const { keep, front } = erosion(n0.mul(0.6).add(n1.mul(0.4)), iM.y, 0.12, 0.05);
      return { s, d, inside, rim, veins, n0, keep, front };
    };
    // VFX không nhận sương độ cao (như ngón tay #C9): cánh ở 1–2,5 m không bạc màu giấy
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    m.forceSinglePass = true;
    m.name = 'horde-aoe-petal';
    m.positionNode = place();
    const ink = color(o.ink);
    const gold = color(o.gold);
    const jade = color(o.jade ?? JADE_FALLBACK);
    const paperInk = color(o.paper);
    m.outputNode = Fn(() => {
      const f = field();
      // nét câu hoa mai: viền mực đậm, mực loang nhạt dần vào lòng cánh (ngả ngọc, giấy thấm) để bầy bên dưới vẫn đọc được; gân mực; chỉ vàng mảnh ngay
      // trong viền (trộn thường, đọc trên giấy sáng)
      const deep = smoothstep(0.0, 0.22, f.d.negate()).toVar();
      const wash = mix(mix(ink, jade, 0.18), mix(mix(ink, jade, 0.45), paperInk, f.n0.mul(0.12)), deep);
      const dg = f.d.negate().sub(0.085).div(0.012);
      const goldLine = exp(dg.mul(dg).negate()).mul(f.inside).toVar();
      const col = mix(mix(wash, ink, max(f.rim, f.veins.mul(0.75))), gold, goldLine.mul(0.8));
      const dens = mix(mix(float(0.8), f.n0.mul(0.14).add(0.34), deep), float(0.96), max(f.rim, f.veins.mul(0.55)));
      const a = f.inside.mul(dens).mul(f.keep).mul(iM.x);
      return vec4(mix(col, gold, f.front.mul(0.6)), max(a, f.front.mul(f.inside).mul(iM.x).mul(0.7)));
    })();
    this.finish(m, o.vfxMask);
    // lõi cộng: chỉ ngọc ngay trong viền, gân vàng cổ mảnh, chớp giấy trắng ở đầu cánh (độ nóng); độ đậm kẹp ≤ 1, màu ≤ `CORE_HDR`
    const c = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    c.forceSinglePass = true;
    c.name = 'horde-aoe-petal-core';
    c.positionNode = place();
    const cg = color(o.coreGold);
    const paper = color(o.paper);
    c.outputNode = Fn(() => {
      const f = field();
      const dt = f.d.negate().sub(0.05).div(0.016);
      const thread = exp(dt.mul(dt).negate()).mul(f.inside).toVar();
      const hot = clamp(iL.y, 0, 1);
      const tipW = smoothstep(0.5, 0.95, f.s).mul(f.inside).toVar();
      const lines = clamp(thread.mul(0.85).add(f.veins.mul(0.35)), 0, 1).mul(clamp(iL.x, 0, 1));
      const g = clamp(clamp(lines.add(tipW.mul(hot).mul(0.9)), 0, 1).mul(f.keep).add(f.front.mul(f.inside).mul(0.4)), 0, 1);
      const tint = mix(cg, jade, clamp(iL.z, 0, 1).mul(float(1).sub(f.veins)));
      const col = mix(tint, paper, hot.mul(tipW)).mul(min(float(CORE_HDR), float(1).add(hot.mul(tipW).mul(1.1))));
      return vec4(col, g);
    })();
    // bloom > 0 đã ghi mặt nạ VFX (Họa Cảnh): không gọi `markVfxMask` sau
    markBloom(c, o.bloom ?? 0.55);
    this.core = this.addLayer(c, 'horde-aoe-petal-core', 4);
    this.count = 0;
  }

  protected hide(i: number): void {
    this.pos[i * 4 + 3] = 0;
    this.anim[i * 4] = 0;
    this.look[i * 4] = 0;
    this.look[i * 4 + 1] = 0;
  }

  /** Ghi một cánh vào ô `i`: gốc (x, y, z), dài, trục A, khum, pháp tuyến N, cong ngược, mực, rã, hạt giống, lõi cộng, độ nóng, ngọc. */
  set(i: number, x: number, y: number, z: number, len: number, ax: number, ay: number, az: number, cup: number, nx: number, ny: number, nz: number, curl: number, ink: number, erode: number, seed: number, core: number, hot: number, jade: number): void {
    const o = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.pos[o + 3] = len;
    this.axis[o] = ax;
    this.axis[o + 1] = ay;
    this.axis[o + 2] = az;
    this.axis[o + 3] = cup;
    this.norm[o] = nx;
    this.norm[o + 1] = ny;
    this.norm[o + 2] = nz;
    this.norm[o + 3] = curl;
    this.anim[o] = ink;
    this.anim[o + 1] = erode;
    this.anim[o + 2] = seed;
    this.anim[o + 3] = 0;
    this.look[o] = core;
    this.look[o + 1] = hot;
    this.look[o + 2] = jade;
    this.look[o + 3] = 0;
  }
}
