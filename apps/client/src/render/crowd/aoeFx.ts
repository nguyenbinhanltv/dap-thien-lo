// VFX chiêu vùng của Biển Quái (H4): hai lưới instanced cho MỌI chiêu của bộ chiêu bầy, mỗi lưới MỘT draw call.
//  - `AoeDecals`: vết mực + chỉ vàng nằm sát đất, vẽ ĐÚNG hình hỏi vùng của mô phỏng (tròn, quạt, vành, dải thẳng) theo mét thế giới:
//    thấy gì trúng nấy. Ba pha theo thuộc tính từng bản thể: báo trước (`k`: nét vàng chạy quanh mép + mực loang từ gốc ra), trúng (`w`: sóng vàng quét
//    từ gốc ra mép, mực tóe sau sóng) và tan bằng nhiễu (`e`: mực rã từng mảng, mép rã ánh vàng).
//  - `AoeBlades`: lưỡi kiếm phẳng luôn quay mặt về camera quanh trục của nó (mưa kiếm, kiếm xoay quỹ đạo, cự kiếm): thân mực, sống và mép vàng, tan bằng nhiễu.
//    Cùng lưới vẽ luôn lưỡi trăng kiếm khí (`glow` ≥ 2): cung mực có mép trước vàng, bề ngang = bề rộng dải trúng.
// Cùng quy ước bộ đệm với `CrowdShadow` / `CrowdMesh`: cấp một lần theo `capacity`, mỗi khung ghi mảng rồi `commit()`; không cấp phát, không đỏ/cam.
import * as THREE from 'three/webgpu';
import { abs, attribute, cameraPosition, clamp, color, cross, dot, exp, float, Fn, length, max, mix, normalize, positionLocal, smoothstep, sqrt, step, uv, vec2, vec3, vec4 } from 'three/tsl';
import { markVfxMask } from '../post';
import { vnoise } from '../vfx/common';

/** Mã hình của `AoeDecals` (thuộc tính `iDir.z`). */
export const AOE_CIRCLE = 0;
export const AOE_FAN = 1;
export const AOE_RING = 2;
export const AOE_RECT = 3;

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
  private readonly attrs: THREE.InstancedBufferAttribute[] = [];
  private n = 0;

  /** `segs`: số ô mỗi cạnh của tấm (1 = một quad; vết sát đất chia lưới để uốn theo mặt sân). */
  constructor(capacity: number, name: string, order: number, segs = 1) {
    this.capacity = Math.max(2, capacity);
    const geo = this.geo;
    const n = segs + 1;
    const pos = new Float32Array(n * n * 3);
    const uvs = new Float32Array(n * n * 2);
    const idx: number[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        pos[k * 3] = (i / segs) * 2 - 1;
        pos[k * 3 + 2] = (j / segs) * 2 - 1;
        uvs[k * 2] = i / segs;
        uvs[k * 2 + 1] = j / segs;
        if (i < segs && j < segs) idx.push(k, k + n + 1, k + 1, k, k + n, k + n + 1);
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

  get count(): number {
    return this.n;
  }
  /** Số bản thể đang vẽ (0 = ẩn hẳn). Như `CrowdShadow`: r178 chỉ vẽ instanced khi count > 1, nên bản thể thừa phải tự vô hình (`hide`). */
  set count(v: number) {
    this.n = Math.max(0, Math.min(this.capacity, Math.floor(v)));
    if (this.n === 1) this.hide(1);
    (this.mesh as THREE.Mesh & { count: number }).count = Math.max(2, this.n);
    this.mesh.visible = this.n > 0;
  }

  /** Làm bản thể `i` vô hình (cỡ 0). */
  protected abstract hide(i: number): void;

  commit(): void {
    for (const a of this.attrs) a.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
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
      const mRect = step(2.5, kind).toVar();
      const mCircle = float(1).sub(mFan).sub(mRing).sub(mRect).toVar();
      // khoảng cách có dấu tới mép hình (đơn vị R, âm = bên trong)
      const dCircle = r.sub(1);
      const cosT = along.div(max(r, 1e-4));
      const sinH = sqrt(max(float(1).sub(p.mul(p)), 0.04));
      const dFan = max(r.sub(1), p.sub(cosT).mul(r).div(sinH));
      const dRing = abs(r.sub(p.add(1).mul(0.5))).sub(float(1).sub(p).mul(0.5));
      const dRect = max(abs(along).sub(1), abs(perp).sub(p));
      const dm = dCircle.mul(mCircle).add(dFan.mul(mFan)).add(dRing.mul(mRing)).add(dRect.mul(mRect)).mul(R).toVar();
      // tọa độ "từ gốc ra mép" 0..1: bán kính (tròn, quạt, vành) hoặc dọc dải
      const f = mix(r, along.mul(0.5).add(0.5), mRect).toVar();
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
      const stroke = float(1).sub(smoothstep(lw.mul(0.5), lw.mul(1.2), edgeD)).mul(reveal).mul(n2.mul(0.45).add(0.55)).mul(iLook.z).toVar();
      const thread = float(1).sub(smoothstep(lw.mul(0.1), lw.mul(0.34), edgeD)).mul(reveal).mul(iLook.z).toVar();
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
      const inkBase = clamp(wash.add(splash).add(stroke.mul(0.85)), 0, 0.85).toVar();
      // tan: rã theo nhiễu, mép rã ánh vàng (chỉ đậm bằng chỗ mực đang có: vùng lớn mực nhạt không thành lưới nứt phủ sân)
      const th = e.mul(1.2).sub(0.2);
      const keep = smoothstep(th, th.add(0.14), brush).toVar();
      const front = float(1).sub(smoothstep(0, 0.07, abs(brush.sub(th.add(0.14))))).mul(step(0.001, e)).mul(clamp(inkBase.mul(2.5), 0, 1)).mul(0.6);
      const goldA = clamp(max(max(thread, band), front), 0, 1).mul(keep).toVar();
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

export class AoeBlades extends InstQuad {
  /** x, y, z của CHUÔI kiếm, chiều dài (m). */
  readonly pos: Float32Array;
  /** Trục kiếm (đơn vị, chuôi → mũi), bề rộng (m). */
  readonly axis: Float32Array;
  /** độ đậm (0..1), tan (0..1), hạt giống, độ dày nét vàng (0..1; cộng `BLADE_CRESCENT` = vẽ lưỡi trăng thay kiếm). */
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
      // `glow` ≥ 2 = lưỡi trăng; phần lẻ là độ dày nét vàng (kiếm nhỏ 1 = mép vàng dày đọc được từ xa; cự kiếm ~0,3 = thân mực viền chỉ vàng)
      const mC = step(1.5, iF.w).toVar();
      const glow = iF.w.sub(mC.mul(2)).toVar();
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
      const body = mix(shape, cres, mC);
      const g = mix(gSword, gCres, mC).toVar();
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
