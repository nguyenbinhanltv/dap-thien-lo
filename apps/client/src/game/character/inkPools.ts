// Đốm loang mực dưới chân quái (Thủy Mặc): thay bóng đổ xám. MỘT InstancedMesh cho mọi quái = đúng 1 draw call cả bầy.
// Hình đốm do shader (vòng méo theo nhiễu + vài giọt), mỗi thể một ma trận (vị trí, bán kính, độ đậm qua tỉ lệ alpha trong `scale.y`).
import * as THREE from 'three/webgpu';
import { float, instanceIndex, smoothstep, step, uv, vec2, vec3 } from 'three/tsl';
import { vnoise } from '../../render/vfx/common';
import { TM_INK_COLOR } from '../../render/style/thuymac/actor';

export const INK_POOL_MAX = 48;

export class InkPools {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    const mat = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    mat.lights = false;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    const u = uv();
    const c = u.sub(0.5).mul(2);
    // Mỗi đốm một hạt giống khác nhau theo chỉ số thể.
    const seed = float(instanceIndex).mul(7.31);
    const r = c.length().add(vnoise(u.mul(5).add(vec2(seed, seed.mul(0.7)))).sub(0.5).mul(0.75));
    // Nhiễu có thể đẩy mép đốm ra ngoài tấm vuông (r < 0,82 ngay tại cạnh) → đốm bị cắt thành cạnh thẳng. Ép tắt dần trong vòng tròn nội tiếp.
    const inside = float(1).sub(smoothstep(0.74, 0.98, c.length()));
    const body = float(1).sub(smoothstep(0.5, 0.82, r)).mul(inside);
    const drops = step(0.8, vnoise(u.mul(11).add(seed))).mul(float(1).sub(smoothstep(0.7, 1, c.length()))).mul(0.5);
    mat.colorNode = vec3(...new THREE.Color(TM_INK_COLOR).toArray());
    mat.opacityNode = body.add(drops).clamp(0, 1).mul(0.5);
    mat.emissiveNode = vec3(0, 0, 0);
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, INK_POOL_MAX);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.count = 0;
  }

  begin(): void {
    this.n = 0;
  }

  /** Thêm một đốm tại (x, y mặt đất, z) bán kính `r` (m). Vượt trần thì bỏ. */
  add(x: number, y: number, z: number, r: number, yaw: number): void {
    if (this.n >= INK_POOL_MAX) return;
    // Sàn Đài Thí Luyện nằm trên mặt đất 0,05 m (`LIFT` ở sandboxRoom.ts): đốm phải cao hơn thế, không thì bị tam giác sàn cắt thành mảng cạnh thẳng.
    this.p.set(x, y + 0.09, z);
    // Tấm rộng hơn 2r một chút: phần tắt dần ở mép (xem `inside`) không ăn vào cỡ đốm nhìn thấy.
    this.s.set(r * 2.3, r * 2.3, 1);
    this.m.compose(this.p, this.q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, yaw)), this.s);
    this.mesh.setMatrixAt(this.n++, this.m);
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.n > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
