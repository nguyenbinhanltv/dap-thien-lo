import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { FLIGHTS, swordMatrix, swordPose, type SwordPose } from './swordFlight';

const mk = (): SwordPose => ({ pos: new THREE.Vector3(), tip: new THREE.Vector3(), edge: new THREE.Vector3() });
const hand = new THREE.Vector3(-0.2, 1.1, 0.4);
const sheath = new THREE.Vector3(0.1, 1.3, -0.2);

describe('swordFlight (S3)', () => {
  for (const [id, plan] of Object.entries(FLIGHTS)) {
    it(`${id}: null ngoài [detach, end), mũi/lưỡi đơn vị và vuông góc, về đúng vỏ`, () => {
      expect(swordPose(plan, plan.detach - 0.01, hand, sheath, 5, mk())).toBeNull();
      expect(swordPose(plan, plan.end, hand, sheath, 5, mk())).toBeNull();
      for (let u = plan.detach; u < plan.end; u += 0.03) {
        const p = swordPose(plan, u, hand, sheath, 5, mk())!;
        expect(p, `u=${u}`).toBeTruthy();
        expect(p.tip.length()).toBeCloseTo(1, 4);
        expect(p.edge.length()).toBeCloseTo(1, 4);
        expect(Math.abs(p.tip.dot(p.edge))).toBeLessThan(1e-4);
        expect(Number.isFinite(p.pos.x + p.pos.y + p.pos.z)).toBe(true);
      }
      const last = swordPose(plan, plan.end - 1e-4, hand, sheath, 5, mk())!;
      expect(last.pos.distanceTo(sheath)).toBeLessThan(0.05);
    });
    it.skipIf(plan.kind === 'win' || plan.kind === 'orbit')(`${id}: đúng mốc trúng kiếm ở gần đích phía trước`, () => {
      const p = swordPose(plan, plan.hit + 0.2, hand, sheath, 5, mk())!;
      expect(p.pos.z).toBeGreaterThan(2);
    });
  }
  it('ma trận khung kiếm: cột Z là hướng mũi, gốc nhân theo tỉ lệ', () => {
    const p = swordPose(FLIGHTS.kt_cast_phi_kiem!, 0.5, hand, sheath, 5, mk())!;
    const m = swordMatrix(p, 2);
    const z = new THREE.Vector3().setFromMatrixColumn(m, 2);
    expect(z.distanceTo(p.tip)).toBeLessThan(1e-5);
    expect(new THREE.Vector3().setFromMatrixPosition(m).z).toBeCloseTo(p.pos.z * 2, 5);
  });
});
