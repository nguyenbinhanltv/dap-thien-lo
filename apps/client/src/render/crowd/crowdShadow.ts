// Bóng chạm đất của cả bầy quái (Biển Quái H2): MỘT draw call cho mọi loại quái lính. Mỗi bản thể là một đĩa mờ nằm sát đất (x, y, z, bán kính);
// không đổ bóng thật (bầy không vào shadow map). Cùng quy ước bộ đệm với `CrowdMesh`: cấp một lần, ghi mảng rồi `commit()`.
// Nhìn xuyên bầy (#C68 → #C73): bóng của con qua cổng `CROWD_SEE` (sát người chơi, phía camera: thân nó đang bị đục) nhạt đi trong cùng elip quanh
// thân người chơi, không còn "bóng ma" nằm dưới chân người chơi (khớp `crowdSeeShadowFade`). Cổng theo bản thể tính ở đỉnh (varying), elip ở điểm ảnh; không thêm draw call.
import * as THREE from 'three/webgpu';
import { attribute, color, float, Fn, If, positionLocal, smoothstep, uv, varying, vec3, vec4 } from 'three/tsl';
import { CROWD_SEE_CORE, CROWD_SEE_SHADOW, crowdSeeEllipse, crowdSeeGateNode, crowdSeeTargetView } from './crowdMesh';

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
    // bóng con bị đục: nhạt trong elip quanh thân người chơi (cùng elip / lõi với thân bầy), theo cổng của chính bản thể đó
    // (bóng không biết con nào đang trúng đòn nên không có phần nhường `CROWD_SEE_HURT_YIELD` của thân: bóng con đang cắn vẫn nhạt, chủ ý)
    // phép chiếu + elip chỉ chạy ở bóng của con qua cổng (vài con sát người chơi), mọi bóng khác chỉ một nhánh
    const see = varying(crowdSeeGateNode(iS.xz), 'vShadowSee');
    m.opacityNode = Fn(() => {
      const a = float(1).sub(smoothstep(0.25, 1, d)).mul(o.opacity ?? 0.34).toVar();
      If(see.greaterThan(0.001), () => {
        a.mulAssign(float(1).sub(float(1).sub(smoothstep(CROWD_SEE_CORE, 1, crowdSeeEllipse(crowdSeeTargetView()))).mul(see).mul(CROWD_SEE_SHADOW)));
      });
      return a;
    })();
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
