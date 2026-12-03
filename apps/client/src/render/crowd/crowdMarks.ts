// Dấu đọc trận của Biển Quái (H3): MỘT draw call cho mọi dấu nổi TRÊN bầy quái (không kiểm độ sâu, vẽ sau bầy). Mỗi bản thể là một tấm vuông:
//  - MARK_PLAYER: vòng mực + kim tuyến quanh chân người chơi (nằm trên mặt đất), luôn thấy dù 300 con vây kín;
//  - MARK_TELE:   vạch báo của tinh anh / Ải Chủ (nằm trên mặt đất): viền đỏ + mặt đỏ loang dần theo tiến độ, chớp ở nhịp cuối;
//  - MARK_WARN:   vòng đỏ đứt khúc quay dưới chân con đang ra đòn (biết AI sắp đánh, kể cả khi nó đứng giữa bầy).
// Cả ba đều nằm trên mặt đất. Đỏ/cam CHỈ ở hai loại dấu của địch (HPL2); dấu người chơi chỉ mực + kim tuyến. Bộ đệm cấp một lần, ghi mảng rồi `commit()` như `CrowdShadow`.
import * as THREE from 'three/webgpu';
import { abs, atan, attribute, color, float, max, min, mix, positionLocal, sin, smoothstep, step, uniform, uv, vec3, vec4 } from 'three/tsl';
import { markVfxMask } from '../post';

export const MARK_PLAYER = 0;
export const MARK_TELE = 1;
export const MARK_WARN = 2;

/** Mép loang của vạch báo ngả cam (HPL2: đỏ/cam chỉ dành cho vạch báo của địch). */
export const MARK_DANGER_HOT = 0xff7a2e;

export interface CrowdMarksOpts {
  capacity: number;
  /** Mực, kim tuyến, đỏ cảnh báo (sRGB). */
  ink: THREE.ColorRepresentation;
  gold: THREE.ColorRepresentation;
  danger: THREE.ColorRepresentation;
}

type F = ReturnType<typeof float>;
/** Mặt nạ mềm của một đường tròn bán kính `at` (phần của nửa cạnh tấm), nửa bề ngang `w`. */
const band = (d: F, at: F | number, w: number, soft = 0.012): F => {
  const c = typeof at === 'number' ? float(at) : at;
  return smoothstep(c.sub(w + soft), c.sub(w), d).mul(float(1).sub(smoothstep(c.add(w), c.add(w + soft), d)));
};

export class CrowdMarks {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  /** x, y, z (tâm, thế giới), bán kính (m; 0 = ẩn). */
  readonly mark: Float32Array;
  /** loại (`MARK_*`), tiến độ 0..1, độ đậm 0..1, hạt giống. */
  readonly style: Float32Array;
  private readonly aMark: THREE.InstancedBufferAttribute;
  private readonly aStyle: THREE.InstancedBufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicNodeMaterial;
  private readonly uTime = uniform(0);
  private n = 0;

  constructor(o: CrowdMarksOpts) {
    this.capacity = Math.max(2, o.capacity);
    this.mark = new Float32Array(this.capacity * 4);
    this.style = new Float32Array(this.capacity * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    this.aMark = new THREE.InstancedBufferAttribute(this.mark, 4);
    this.aStyle = new THREE.InstancedBufferAttribute(this.style, 4);
    geo.setAttribute('iMark', this.aMark);
    geo.setAttribute('iStyle', this.aStyle);
    this.geo = geo;

    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false });
    m.name = 'crowd-marks';
    m.fog = false;
    const iM = attribute('iMark', 'vec4');
    const iS = attribute('iStyle', 'vec4');
    const isWarn = step(1.5, iS.x);
    m.positionNode = vec3(positionLocal.x.mul(iM.w), 0, positionLocal.z.mul(iM.w)).add(iM.xyz);

    const p = uv().mul(2).sub(1);
    const d = p.length();
    // lệch một chút khỏi gốc: atan(0, 0) không xác định ở tâm tấm
    const ang = atan(p.y, p.x.add(1e-5));
    const k = iS.y;
    const t = this.uTime;
    const inkC = color(new THREE.Color(o.ink));
    const goldC = color(new THREE.Color(o.gold));
    const redC = color(new THREE.Color(o.danger));
    const hotC = color(MARK_DANGER_HOT);

    // --- người chơi: vòng mực cọ khô (đậm nhạt theo góc) + vòng kim tuyến mảnh bốn khúc quay chậm + bốn vạch kim ở bốn hướng
    const dry = sin(ang.mul(3).add(iS.w)).mul(0.5).add(0.5).mul(0.55).add(0.45);
    const inkRing = band(d, 0.76, 0.03, 0.025).mul(dry);
    const seg = smoothstep(0.1, 0.2, abs(sin(ang.mul(2).add(t.mul(0.5)))));
    const goldRing = band(d, 0.9, 0.022).mul(seg);
    const tick = band(d, 0.9, 0.07).mul(float(1).sub(smoothstep(0.03, 0.06, abs(sin(ang.mul(2).add(t.mul(0.5)))))));
    const pGold = max(goldRing, tick);
    const pA = max(inkRing.mul(0.9), pGold);
    const pC = mix(inkC, goldC, pGold.div(pA.max(0.001)).clamp(0, 1));

    // --- vạch báo: viền đỏ + mặt loang từ tâm theo tiến độ (mép loang ngả cam), chớp ở nhịp cuối
    // chớp ≈ 2,5 lần/giây, biên độ nhỏ (vùng báo có thể rộng: không nháy nhanh hơn 3 Hz)
    const flash = smoothstep(0.82, 0.9, k).mul(sin(t.mul(16)).mul(0.5).add(0.5)).mul(0.22);
    const rim = band(d, 0.965, 0.018);
    const inner = float(1).sub(smoothstep(k.sub(0.02), k, d));
    const lead = band(d, k.sub(0.02), 0.014, 0.025).mul(float(1).sub(step(0.985, k)));
    const fill = inner.mul(float(0.13).add(flash)).mul(float(1).sub(smoothstep(0.93, 0.96, d)));
    const tA = max(rim.mul(0.95), max(fill, lead.mul(0.45)));
    const tC = mix(redC, hotC, lead.mul(0.8));

    // --- vòng dưới chân con đang ra đòn: sáu khúc đỏ quay nhanh + quầng đỏ mờ phía trong, nhấp theo nhịp
    const dash = smoothstep(0.25, 0.45, abs(sin(ang.mul(3).sub(t.mul(4)))));
    const beat = sin(t.mul(9).add(iS.w)).mul(0.15).add(0.85);
    const wRing = band(d, 0.9, 0.05, 0.02).mul(dash);
    const wGlow = smoothstep(0.45, 0.85, d).mul(float(1).sub(smoothstep(0.85, 0.95, d))).mul(0.28);
    const wA = max(wRing, wGlow).mul(beat).mul(min(float(1), k.mul(8)));
    const wC = redC;

    const isTele = step(0.5, iS.x);
    const colr = mix(mix(pC, tC, isTele), wC, isWarn);
    const a = mix(mix(pA, tA, isTele), wA, isWarn);
    m.colorNode = vec4(colr, 1);
    m.opacityNode = a.mul(iS.z);
    markVfxMask(m);
    this.mat = m;
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.name = 'crowd-marks';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    // sau bầy quái (đục) và sau vệt/bóng trong suốt nằm đất; trước VFX chiêu của người chơi thì không cần: dấu mảnh, không che thân
    this.mesh.renderOrder = 4;
    this.count = 0;
  }

  get count(): number {
    return this.n;
  }
  /** Số dấu đang vẽ. Như `CrowdMesh`: r178 chỉ vẽ instanced khi count > 1, bản thể thừa có bán kính 0. */
  set count(v: number) {
    this.n = Math.max(0, Math.min(this.capacity, Math.floor(v)));
    if (this.n === 1) this.mark[7] = 0;
    (this.mesh as THREE.Mesh & { count: number }).count = Math.max(2, this.n);
    this.mesh.visible = this.n > 0;
  }

  /** Ghi dấu thứ `i`. */
  set(i: number, kind: number, x: number, y: number, z: number, r: number, k: number, alpha: number, seed = 0): void {
    const o = i * 4;
    this.mark[o] = x;
    this.mark[o + 1] = y;
    this.mark[o + 2] = z;
    this.mark[o + 3] = r;
    this.style[o] = kind;
    this.style[o + 1] = k;
    this.style[o + 2] = alpha;
    this.style[o + 3] = seed;
  }

  /** Đẩy mảng lên GPU + cập nhật giờ (nhịp quay / nhấp của dấu). */
  commit(time: number): void {
    this.uTime.value = time;
    this.aMark.needsUpdate = true;
    this.aStyle.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
