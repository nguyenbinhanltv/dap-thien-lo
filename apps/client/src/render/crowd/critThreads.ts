// Sợi kim tuyến chí mạng của Biển Quái (H6): một nét kim mảnh lướt qua chỗ quái lính trúng chí mạng, dọc theo hướng đòn. MỘT draw call cho mọi sợi
// (một lượt vẽ: `forceSinglePass`, vật liệu trong suốt hai mặt của three mặc định vẽ hai lượt; bể instanced cấp một lần, tối đa `capacity` sợi cùng lúc; đầy thì đè sợi cũ nhất). Mỗi sợi là một dải phẳng nằm ngang trên đầu bầy:
// đầu nét quét từ gốc tới ngọn rồi tan, lõi ngà giữa nét, hai đầu nhọn. Chỉ vàng kim + ngà (không đỏ/cam: đỏ dành cho vạch báo của địch).
// Cùng quy ước bộ đệm với `CrowdShadow`: ghi mảng rồi `needsUpdate`, không cấp phát mỗi khung.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionLocal, smoothstep, uv, vec3, vec4 } from 'three/tsl';
import { markVfxMask } from '../post';

/** Kim tuyến (#B6A15A) và lõi ngà (#FFF7E0), khớp `render/vfx/brush.ts`. */
const GOLD = new THREE.Color(0xb6a15a);
const IVORY = new THREE.Color(0xfff7e0);

export const CRIT_THREAD = {
  /** Đời một sợi (giây). */
  life: 0.26,
  /** Dài (m) và nửa bề rộng (m). */
  len: 2.1,
  half: 0.085,
  /** Cao trên mặt đất (m): ngang lưng quái lính. */
  lift: 0.75,
} as const;

export class CritThreads {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  /** x, y, z, dài. */
  private readonly a: Float32Array;
  /** dx, dz, tiến độ 0..1 (≥ 1 = ẩn), nửa bề rộng. */
  private readonly b: Float32Array;
  private readonly age: Float32Array;
  private readonly aA: THREE.InstancedBufferAttribute;
  private readonly aB: THREE.InstancedBufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicNodeMaterial;
  private next = 0;
  /** Đang chờ biên dịch trước: lưới giữ hiện (mọi sợi trong suốt) tới khi `warmed()`. */
  private warming = false;
  /** Số sợi đang sống. */
  live = 0;

  constructor(capacity = 32) {
    this.capacity = Math.max(2, capacity);
    const n = this.capacity;
    this.a = new Float32Array(n * 4);
    this.b = new Float32Array(n * 4);
    this.age = new Float32Array(n).fill(-1);
    for (let i = 0; i < n; i++) this.b[i * 4 + 2] = 1;
    const geo = new THREE.BufferGeometry();
    // dải đơn vị trên mặt XZ: x = dọc nét (0..1), z = ngang nét (−1..1)
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    this.aA = new THREE.InstancedBufferAttribute(this.a, 4);
    this.aB = new THREE.InstancedBufferAttribute(this.b, 4);
    geo.setAttribute('iThreadA', this.aA);
    geo.setAttribute('iThreadB', this.aB);
    this.geo = geo;

    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    m.name = 'crit-threads';
    const A = attribute('iThreadA', 'vec4');
    const B = attribute('iThreadB', 'vec4');
    const dir = vec3(B.x, 0, B.y);
    const perp = vec3(B.y, 0, B.x.negate());
    // nét bắt đầu lùi sau chỗ trúng một phần ba chiều dài để lướt XUYÊN qua con quái
    const along = positionLocal.x.sub(0.33).mul(A.w);
    m.positionNode = A.xyz.add(dir.mul(along)).add(perp.mul(positionLocal.z.mul(B.w)));
    const u = uv().x;
    const v = uv().y.mul(2).sub(1).abs();
    const p = B.z;
    // đầu nét quét tới (0 → 1 trong 45% đời đầu), đuôi tan theo sau; hai đầu nhọn, mép ngang mềm
    const head = smoothstep(0, 0.45, p).mul(1.15);
    const tail = smoothstep(0.3, 1, p).mul(1.15).sub(0.15);
    const body = smoothstep(tail, tail.add(0.12), u).mul(float(1).sub(smoothstep(head.sub(0.1), head, u)));
    const taper = smoothstep(0, 0.22, u).mul(float(1).sub(smoothstep(0.7, 1, u)));
    const edge = float(1).sub(smoothstep(taper.mul(0.9).add(0.05), taper.add(0.1), v));
    const core = float(1).sub(smoothstep(0, 0.34, v));
    m.colorNode = vec4(mix(vec3(GOLD.r, GOLD.g, GOLD.b), vec3(IVORY.r, IVORY.g, IVORY.b), core.mul(0.85)), 1);
    m.opacityNode = body.mul(edge).mul(float(1).sub(smoothstep(0.75, 1, p)));
    markVfxMask(m);
    this.mat = m;
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.name = 'crit-threads';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 4;
    // r178 chỉ vẽ instanced khi count > 1: luôn vẽ cả bể (sợi chết có tiến độ 1 = trong suốt, lưới ẩn hẳn khi không còn sợi nào)
    (this.mesh as THREE.Mesh & { count: number }).count = n;
    this.mesh.visible = false;
  }

  /** Thêm một sợi tại (x, z) trên mặt đất cao `y`, dọc hướng đơn vị (dx, dz). */
  spawn(x: number, y: number, z: number, dx: number, dz: number, scale = 1): void {
    const i = this.next;
    this.next = (i + 1) % this.capacity;
    const l = Math.hypot(dx, dz);
    const o = i * 4;
    this.a[o] = x;
    this.a[o + 1] = y + CRIT_THREAD.lift;
    this.a[o + 2] = z;
    this.a[o + 3] = CRIT_THREAD.len * scale;
    this.b[o] = l > 1e-6 ? dx / l : 0;
    this.b[o + 1] = l > 1e-6 ? dz / l : 1;
    this.b[o + 2] = 0;
    this.b[o + 3] = CRIT_THREAD.half * scale;
    if (this.age[i]! < 0) this.live++;
    this.age[i] = 0;
    this.aA.needsUpdate = true;
    this.aB.needsUpdate = true;
    this.mesh.visible = true;
  }

  /** Giữ lưới hiện cho lượt biên dịch trước (`compileAsync` chỉ duyệt vật thể đang hiện). */
  warm(): void {
    this.warming = true;
    this.mesh.visible = true;
  }
  warmed(): void {
    this.warming = false;
    this.mesh.visible = this.live > 0;
  }

  /** Mỗi khung: sợi già đi; không còn sợi nào thì ẩn lưới (không tốn draw call, không tải bộ đệm). */
  update(dt: number): void {
    if (this.live === 0) return;
    const { age, b } = this;
    for (let i = 0; i < this.capacity; i++) {
      const t = age[i]!;
      if (t < 0) continue;
      const nt = t + dt;
      if (nt >= CRIT_THREAD.life) {
        age[i] = -1;
        b[i * 4 + 2] = 1;
        this.live--;
      } else {
        age[i] = nt;
        b[i * 4 + 2] = nt / CRIT_THREAD.life;
      }
    }
    this.aB.needsUpdate = true;
    if (this.live === 0 && !this.warming) this.mesh.visible = false;
  }

  clear(): void {
    this.age.fill(-1);
    for (let i = 0; i < this.capacity; i++) this.b[i * 4 + 2] = 1;
    this.live = 0;
    this.aB.needsUpdate = true;
    this.mesh.visible = this.warming;
  }

  dispose(): void {
    // ẩn trước khi nhả: lượt biên dịch trước còn xếp hàng sẽ bỏ qua lưới này (không dựng lại bộ đệm cho geometry đã nhả)
    this.warming = false;
    this.mesh.visible = false;
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
