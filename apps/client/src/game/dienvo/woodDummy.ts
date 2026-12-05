// Hình nộm gỗ của chế độ Soi (DV2-V, khớp concept dv2-1): cọc luyện công THỦ TỤC (thân tròn, hai tay trên xòe chữ V, tay giữa, chân gập, đai dây
// quấn, chân chữ X có bốn thanh chống). Mọi khối gộp MỘT lưới có màu đỉnh (gỗ / gỗ sẫm / dây gai) + một vật liệu node TSL dùng chung (vân gỗ theo
// độ cao, tông giấy ngà Thủy Mặc) → mỗi hình nộm 1 draw (+1 bóng đổ). Chỉ thay phần HÌNH của mục tiêu trong Soi; mô phỏng giữ nguyên (viewer.ts
// ẩn model + bảng tên + thanh máu của quái thử qua `Entities.monSwap`). Không vòng đỏ dưới hình nộm (đỏ chỉ dành cho vạch báo của địch).
import * as THREE from 'three/webgpu';
import { atan, attribute, float, fract, mix, positionLocal, sin, smoothstep, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Cao hình nộm (m), đỉnh thân. */
export const DUMMY_H = 1.72;

// màu tuyến tính: gỗ tếch đã ngả, gỗ sẫm (chân), dây gai
const WOOD = new THREE.Color(0.34, 0.21, 0.11);
const WOOD_DARK = new THREE.Color(0.2, 0.12, 0.06);
const ROPE = new THREE.Color(0.52, 0.43, 0.29);

/** Gắn màu đỉnh rồi đưa về không chỉ mục (để gộp các hình khác loại). */
function tint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  const count = n.getAttribute('position').count;
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) col.set([c.r, c.g, c.b], i * 3);
  n.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return n;
}

/** Thanh tròn từ điểm `a` tới `b` (m). */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, c: THREE.Color, seg = 8): THREE.BufferGeometry {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r * 0.85, r, d.length(), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return tint(g, c);
}

/** Lưới gộp của một hình nộm; mặt trước (tay hướng tới) là +z cục bộ. */
export function dummyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  // thân: trụ tròn hơi thuôn, đỉnh bo nhẹ
  const trunk = new THREE.CylinderGeometry(0.145, 0.16, DUMMY_H - 0.14, 18, 1);
  trunk.translate(0, 0.14 + (DUMMY_H - 0.14) / 2, 0);
  parts.push(tint(trunk, WOOD));
  const cap = new THREE.SphereGeometry(0.145, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.scale(1, 0.28, 1);
  cap.translate(0, DUMMY_H, 0);
  parts.push(tint(cap, WOOD));
  // hai tay trên xòe chữ V về phía trước, hơi chếch lên; tay giữa thẳng trước; chân gập xuống
  for (const s of [-1, 1]) parts.push(rod(v(s * 0.05, 1.4, 0.08), v(s * 0.24, 1.47, 0.5), 0.034, WOOD));
  parts.push(rod(v(0, 1.16, 0.1), v(0, 1.13, 0.52), 0.036, WOOD));
  parts.push(rod(v(0, 0.62, 0.1), v(0, 0.5, 0.42), 0.04, WOOD));
  parts.push(rod(v(0, 0.5, 0.42), v(0, 0.24, 0.5), 0.04, WOOD));
  // đai dây quấn ở thắt lưng (4 vòng sát nhau) và một đai dưới tay
  for (let i = 0; i < 4; i++) {
    const t = new THREE.TorusGeometry(0.162, 0.019, 6, 22);
    t.rotateX(Math.PI / 2);
    t.translate(0, 0.8 + i * 0.036, 0);
    parts.push(tint(t, ROPE));
  }
  const band = new THREE.TorusGeometry(0.152, 0.015, 6, 22);
  band.rotateX(Math.PI / 2);
  band.translate(0, 1.27, 0);
  parts.push(tint(band, ROPE));
  // chân chữ X: hai thanh vuông bắt chéo sát đất + bốn thanh chống từ thân xuống đầu thanh
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const b = new THREE.BoxGeometry(0.92, 0.07, 0.1);
    b.rotateY(a);
    b.translate(0, 0.035, 0);
    parts.push(tint(b, WOOD_DARK));
  }
  for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    const x = Math.cos(a);
    const z = Math.sin(a);
    parts.push(rod(v(x * 0.13, 0.46, z * 0.13), v(x * 0.4, 0.06, z * 0.4), 0.03, WOOD_DARK, 6));
  }
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}

/** Vật liệu gỗ: màu đỉnh × vân (sọc dọc thân lượn theo góc + gợn ngang), sáng chút ở mép trên để đọc khối trên nền giấy. */
export function dummyMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0 });
  const p = positionLocal;
  const ang = atan(p.x, p.z.add(1e-5));
  const grain = fract(ang.mul(5).add(sin(p.y.mul(7)).mul(0.6)).add(sin(p.y.mul(41)).mul(0.08)));
  const streak = smoothstep(float(0.0), float(0.18), grain).mul(smoothstep(float(0.62), float(0.4), grain));
  const base = attribute('color', 'vec3');
  m.colorNode = mix(base.mul(0.78), base.mul(1.08), streak).add(vec3(0.02, 0.015, 0.01));
  m.name = 'dv-wood-dummy';
  return m;
}

/** Bộ hình nộm gỗ (tối đa `max` cái) dùng chung một lưới + một vật liệu. */
export class WoodDummies {
  readonly group = new THREE.Group();
  private readonly geo = dummyGeometry();
  private readonly mat = dummyMaterial();
  private readonly meshes: THREE.Mesh[] = [];
  private used = 0;

  constructor(max = 3) {
    this.group.name = 'dv-wood-dummies';
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(this.geo, this.mat);
      m.castShadow = true;
      m.visible = false;
      m.name = `dv-wood-dummy-${i}`;
      this.meshes.push(m);
      this.group.add(m);
    }
  }

  /** Bắt đầu một khung: ẩn hết, rồi `place` lần lượt các hình nộm đang có. */
  begin(): void {
    this.used = 0;
  }

  /** Đặt hình nộm kế tiếp ở `(x, y, z)`, mặt trước nhìn về `(fx, fz)`. Hết chỗ thì bỏ qua. */
  place(x: number, y: number, z: number, fx: number, fz: number): void {
    const m = this.meshes[this.used++];
    if (!m) return;
    m.position.set(x, y, z);
    m.rotation.y = Math.atan2(fx - x, fz - z);
    m.visible = true;
  }

  /** Kết thúc khung: ẩn các hình nộm không dùng. */
  end(): void {
    for (let i = this.used; i < this.meshes.length; i++) this.meshes[i]!.visible = false;
  }

  get count(): number {
    return this.meshes.filter((m) => m.visible).length;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
