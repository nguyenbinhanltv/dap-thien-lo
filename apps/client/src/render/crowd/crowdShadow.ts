// Bóng chạm đất của cả bầy quái (Biển Quái H2): MỘT draw call cho mọi loại quái lính. Mỗi bản thể là một đĩa mờ nằm sát đất (x, y, z, bán kính);
// không đổ bóng thật (bầy không vào shadow map). Cùng quy ước bộ đệm với `CrowdMesh`: cấp một lần, ghi mảng rồi `commit()`.
import * as THREE from 'three/webgpu';
import { attribute, color, float, positionLocal, smoothstep, uv, vec3, vec4 } from 'three/tsl';

export interface CrowdShadowOpts {
  capacity: number;
  /** Màu bóng (sRGB hex): mực ở Thủy Mặc. */
  tint: string;
  /** Độ đậm ở tâm (0..1). */
  opacity?: number;
}

export class CrowdShadow {
  readonly mesh: THREE.Mesh;
  readonly capacity: number;
  /** x, y, z, bán kính (m; 0 = ẩn). */
  readonly data: Float32Array;
  private readonly attr: THREE.InstancedBufferAttribute;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicNodeMaterial;
  private n = 0;

  constructor(o: CrowdShadowOpts) {
    this.capacity = Math.max(2, o.capacity);
    this.data = new Float32Array(this.capacity * 4);
    const geo = new THREE.BufferGeometry();
    // đĩa vuông đơn vị trên mặt XZ (hai tam giác), tâm ở gốc
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    geo.setIndex([0, 2, 1, 0, 3, 2]);
    this.attr = new THREE.InstancedBufferAttribute(this.data, 4);
    geo.setAttribute('iShadow', this.attr);
    this.geo = geo;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.name = 'crowd-shadow';
    const iS = attribute('iShadow', 'vec4');
    m.positionNode = vec3(positionLocal.x.mul(iS.w), 0, positionLocal.z.mul(iS.w)).add(iS.xyz);
    const d = uv().mul(2).sub(1).length();
    m.colorNode = vec4(color(o.tint), 1);
    m.opacityNode = float(1).sub(smoothstep(0.25, 1, d)).mul(o.opacity ?? 0.34);
    this.mat = m;
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.name = 'crowd-shadow';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.matrixAutoUpdate = false;
    // vẽ trước các lớp trong suốt khác (VFX nằm trên bóng)
    this.mesh.renderOrder = -5;
    this.count = 0;
  }

  get count(): number {
    return this.n;
  }
  /** Số bóng đang vẽ (0 = ẩn hẳn). Như `CrowdMesh`: r178 chỉ vẽ instanced khi count > 1, bản thể thừa có bán kính 0. */
  set count(v: number) {
    this.n = Math.max(0, Math.min(this.capacity, Math.floor(v)));
    if (this.n === 1) this.data[7] = 0;
    (this.mesh as THREE.Mesh & { count: number }).count = Math.max(2, this.n);
    this.mesh.visible = this.n > 0;
  }

  commit(): void {
    this.attr.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
