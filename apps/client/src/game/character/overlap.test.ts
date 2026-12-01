import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { OverlapSecondary, springStep } from './overlap';

describe('overlap (S2)', () => {
  it('lò xo bậc hai: xung lực làm lệch rồi lắng về 0', () => {
    let x = 0;
    let v = 0;
    [x, v] = springStep(x, v, 0.4, 100, 5, 1 / 60);
    expect(Math.abs(x)).toBeGreaterThan(0.1);
    for (let i = 0; i < 240; i++) [x, v] = springStep(x, v, 0, 100, 5, 1 / 60);
    expect(Math.abs(x)).toBeLessThan(0.01);
  });

  it('xương cha quay thì xương con quay ngược (trễ) rồi lắng; đứng yên thì không sửa gì', () => {
    const root = new THREE.Group();
    const parent = new THREE.Object3D();
    const bone = new THREE.Object3D();
    bone.name = 'L_ForearmTwist01';
    parent.add(bone);
    root.add(parent);
    const o = new OverlapSecondary(root);
    expect(o.count).toBe(1);
    const pos = new THREE.Vector3();
    root.updateMatrixWorld(true);
    expect(o.apply(1 / 60, pos)).toBe(false);
    expect(o.apply(1 / 60, pos)).toBe(false);
    expect(bone.quaternion.angleTo(new THREE.Quaternion())).toBe(0);
    // cha quay quanh Y 0,3 rad trong một khung
    parent.rotation.y = 0.3;
    root.updateMatrixWorld(true);
    expect(o.apply(1 / 60, pos)).toBe(true);
    const e = new THREE.Euler().setFromQuaternion(bone.quaternion);
    expect(e.y).toBeLessThan(-0.1); // ngược chiều
    // dừng quay: lắng dần
    let peak = o.peak();
    for (let i = 0; i < 300; i++) {
      bone.quaternion.identity();
      o.apply(1 / 60, pos);
    }
    expect(o.peak()).toBeLessThan(peak * 0.05);
    peak = 0;
  });

  it('strength = 0 tắt hẳn', () => {
    const root = new THREE.Group();
    const parent = new THREE.Object3D();
    const bone = new THREE.Object3D();
    bone.name = 'R_ForearmTwist01';
    parent.add(bone);
    root.add(parent);
    const o = new OverlapSecondary(root);
    o.strength = 0;
    expect(o.apply(1 / 60, new THREE.Vector3())).toBe(false);
  });
});
