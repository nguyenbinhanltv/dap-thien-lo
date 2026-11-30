import * as THREE from 'three/webgpu';
import { heightAt as levelHeight } from '../../base/levelCtx';

/** Mặt cổng phát sáng (lưới riêng để chạy hiệu ứng). Tách từ `sect.ts` khi gỡ cảnh Lạc Kiếm Tông (X5b). */
export function buildPortalDisc(x: number, z: number, color = 0x8fdcff, flat = false): THREE.Mesh {
  const py = levelHeight(x, z);
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }),
  );
  if (flat) {
    // Vòng sáng nằm trên nền (hang): không dựng đứng như cổng ngoài trời.
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, py + 0.12, z);
    m.scale.set(1.5, 1.5, 1);
    return m;
  }
  m.position.set(x, py + 3.6, z);
  m.scale.set(1, 1.25, 1);
  return m;
}
