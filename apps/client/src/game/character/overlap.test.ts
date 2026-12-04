import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { KT_OVERLAP, LT_OVERLAP, type OverlapDef, OverlapSecondary, softLimit, springStep } from './overlap';

/**
 * Bộ lò xo tay áo/vạt áo của S2/#C56: đã bỏ khỏi KT_OVERLAP ở #C65 (xương Twist 0 trọng số da), giữ trong test để kiểm cơ chế lò xo
 * (giới hạn mềm, không cộng hưởng, bỏ khung dịch chuyển tức thời) với một xương có cha vung mạnh.
 */
const CLOTH: OverlapDef[] = [
  { bone: 'L_ForearmTwist01', k: 110, c: 13, gain: 0.95, accel: 0.012, max: 0.75, drag: 0.03 },
  { bone: 'R_ForearmTwist01', k: 110, c: 13, gain: 0.95, accel: 0.012, max: 0.75, drag: 0.03 },
  { bone: 'L_ThighTwist02', k: 64, c: 10, gain: 0.6, accel: 0.03, max: 0.6, drag: 0.04 },
];

/** Cây tối giản: root → parent → bone (tên xương có trong CLOTH). */
function rig(name = 'L_ForearmTwist01') {
  const root = new THREE.Group();
  const parent = new THREE.Object3D();
  const bone = new THREE.Object3D();
  bone.name = name;
  parent.add(bone);
  root.add(parent);
  return { root, parent, bone };
}

describe('overlap (S2)', () => {
  it('lò xo bậc hai: xung lực làm lệch rồi lắng về 0', () => {
    let x = 0;
    let v = 0;
    [x, v] = springStep(x, v, 0.4, 100, 5, 1 / 60);
    expect(Math.abs(x)).toBeGreaterThan(0.1);
    for (let i = 0; i < 240; i++) [x, v] = springStep(x, v, 0, 100, 5, 1 / 60);
    expect(Math.abs(x)).toBeLessThan(0.01);
  });

  it('giới hạn mềm: tuyến tính dưới knee, liên tục, đơn điệu và không bao giờ chạm trần', () => {
    expect(softLimit(0.2, 0.75)).toBe(0.2);
    let prev = 0;
    for (let x = 0; x < 3; x += 0.01) {
      const y = softLimit(x, 0.75);
      expect(y).toBeGreaterThanOrEqual(prev);
      expect(y - prev).toBeLessThanOrEqual(0.0100001);
      expect(y).toBeLessThan(0.75);
      prev = y;
    }
  });

  it('xương cha quay thì xương con quay ngược (trễ) rồi lắng; đứng yên thì không sửa gì', () => {
    const { root, parent, bone } = rig();
    const o = new OverlapSecondary(root, CLOTH);
    expect(o.count).toBe(1);
    const pos = new THREE.Vector3();
    root.updateMatrixWorld(true);
    expect(o.apply(1 / 60, pos)).toBe(false);
    expect(o.apply(1 / 60, pos)).toBe(false);
    expect(bone.quaternion.angleTo(new THREE.Quaternion())).toBe(0);
    // cha quay quanh Y 0,3 rad trong 6 khung (3 rad/s)
    for (let i = 1; i <= 6; i++) {
      parent.rotation.y = 0.05 * i;
      root.updateMatrixWorld(true);
      bone.quaternion.identity();
      expect(o.apply(1 / 60, pos)).toBe(true);
    }
    const e = new THREE.Euler().setFromQuaternion(bone.quaternion);
    expect(e.y).toBeLessThan(-0.03); // ngược chiều
    // dừng quay: lắng dần
    const peak = o.peak();
    for (let i = 0; i < 300; i++) {
      bone.quaternion.identity();
      o.apply(1 / 60, pos);
    }
    expect(o.peak()).toBeLessThan(peak * 0.05);
  });

  it('cha vung nhanh liên tục (nhịp chạy) + gốc chạy 6 m/s: tay áo vung rõ nhưng không dính trần, không rung', () => {
    const { root, parent, bone } = rig();
    const o = new OverlapSecondary(root, CLOTH);
    const def = CLOTH.find((d) => d.bone === bone.name)!;
    const pos = new THREE.Vector3();
    const dt = 1 / 60;
    const shown: number[] = [];
    const signed: number[] = [];
    const eu = new THREE.Euler();
    for (let i = 0; i < 600; i++) {
      const t = i * dt;
      // vung tay ±0,9 rad ở 2,6 Hz (clip chạy phát nhanh) — gần tần số riêng của lò xo cũ
      parent.rotation.x = 0.9 * Math.sin(2 * Math.PI * 2.6 * t);
      root.updateMatrixWorld(true);
      bone.quaternion.identity();
      pos.z = 6 * t;
      o.apply(dt, pos);
      if (i > 60) {
        shown.push(o.peak());
        signed.push(eu.setFromQuaternion(bone.quaternion).x);
      }
    }
    const pinned = shown.filter((s) => s >= 0.98 * def.max).length / shown.length;
    expect(pinned).toBe(0);
    expect(Math.max(...shown)).toBeGreaterThan(0.15); // vẫn vung thấy được
    let jit = 0;
    // rung = gia tốc góc từng khung của xương (có dấu), sóng vung 2,6 Hz mượt cho ≈ 0,02
    for (let i = 2; i < signed.length; i++) jit = Math.max(jit, Math.abs(signed[i]! - 2 * signed[i - 1]! + signed[i - 2]!));
    expect(jit).toBeLessThan(0.05);
  });

  it('gốc dịch chuyển tức thời (lướt/đặt lại) không đá vạt áo', () => {
    const { root, bone } = rig('L_ThighTwist02');
    const o = new OverlapSecondary(root, CLOTH);
    root.updateMatrixWorld(true);
    const pos = new THREE.Vector3();
    o.apply(1 / 60, pos);
    o.apply(1 / 60, pos);
    pos.x = 7;
    for (let i = 0; i < 10; i++) {
      bone.quaternion.identity();
      o.apply(1 / 60, pos);
    }
    expect(o.peak()).toBeLessThan(1e-3);
  });

  it('strength = 0 tắt hẳn', () => {
    const { root } = rig('R_ForearmTwist01');
    const o = new OverlapSecondary(root, CLOTH);
    o.strength = 0;
    expect(o.apply(1 / 60, new THREE.Vector3())).toBe(false);
  });

  it('Lâm Thồn (#C62): chỉ cổ + lưng trên, cản gần tới hạn; chạy + quay đầu 180° thì đầu trễ thấy được, không dính trần, lắng hết', () => {
    for (const d of LT_OVERLAP) {
      const zeta = d.c / (2 * Math.sqrt(d.k));
      expect(zeta).toBeGreaterThan(0.55);
      expect(zeta).toBeLessThan(0.8);
    }
    expect(LT_OVERLAP.map((d) => d.bone)).toEqual(['Spine02', 'NeckTwist02']);
    // Spine01 (gốc quay theo hướng chạy) → Spine02 → NeckTwist01 → NeckTwist02
    const root = new THREE.Group();
    const s1 = new THREE.Object3D();
    const s2 = new THREE.Object3D();
    const n1 = new THREE.Object3D();
    const n2 = new THREE.Object3D();
    s2.name = 'Spine02';
    n2.name = 'NeckTwist02';
    root.add(s1);
    s1.add(s2);
    s2.add(n1);
    n1.add(n2);
    const o = new OverlapSecondary(root, LT_OVERLAP);
    expect(o.count).toBe(2);
    const pos = new THREE.Vector3();
    const dt = 1 / 60;
    const max = Math.max(...LT_OVERLAP.map((d) => d.max));
    const shown: number[] = [];
    for (let i = 0; i < 300; i++) {
      const t = i * dt;
      // chạy 6 m/s, thân lắc nhẹ theo nhịp chạy; giữa chừng quay đầu 180° trong 0,25 s rồi chạy ngược lại
      const turn = Math.min(1, Math.max(0, (t - 2) / 0.25));
      root.rotation.y = Math.PI * turn;
      s1.rotation.z = 0.08 * Math.sin(2 * Math.PI * 2.6 * t);
      root.updateMatrixWorld(true);
      s2.quaternion.identity();
      n2.quaternion.identity();
      pos.z += (turn < 0.5 ? 6 : -6) * dt;
      o.apply(dt, pos);
      shown.push(o.peak());
    }
    expect(Math.max(...shown)).toBeGreaterThan(0.08); // đầu trễ thấy được khi quay
    expect(Math.max(...shown)).toBeLessThan(max); // giới hạn mềm: không chạm trần
    // dừng hẳn: lắng về 0
    for (let i = 0; i < 240; i++) {
      s2.quaternion.identity();
      n2.quaternion.identity();
      o.apply(dt, pos);
    }
    expect(o.peak()).toBeLessThan(0.005);
  });

  it('rebuild (#C62): độ trễ lên tới ma trận thế giới của xương con (Head dưới NeckTwist02) ngay trong khung, không đợi mixer', () => {
    const mk = (rebuild: boolean) => {
      const root = new THREE.Group();
      const n1 = new THREE.Object3D();
      const n2 = new THREE.Object3D();
      const head = new THREE.Object3D();
      n2.name = 'NeckTwist02';
      head.position.y = 0.2;
      root.add(n1);
      n1.add(n2);
      n2.add(head);
      const o = new OverlapSecondary(root, LT_OVERLAP, rebuild);
      const pos = new THREE.Vector3();
      for (let i = 0; i < 8; i++) {
        n1.rotation.y = 0.1 * i;
        n2.quaternion.identity();
        root.updateMatrixWorld(true); // "mixer" dựng ma trận trước lò xo
        o.apply(1 / 60, pos);
      }
      const got = new THREE.Quaternion().setFromRotationMatrix(head.matrixWorld);
      const want = new THREE.Quaternion();
      n2.updateMatrixWorld(true);
      head.getWorldQuaternion(want);
      return { lag: o.peak(), err: got.angleTo(want) };
    };
    const on = mk(true);
    expect(on.lag).toBeGreaterThan(0.02);
    expect(on.err).toBeLessThan(1e-5);
    // không bật: ma trận con lệch đúng bằng độ trễ (lỗi #C59/#C62 — Kiếm tu cũng bật từ #C65)
    const off = mk(false);
    expect(off.err).toBeGreaterThan(0.02);
  });

  it('Kiếm tu (#C65): chỉ cổ + lưng trên (lò xo xương Twist 0 trọng số đã bỏ), cản gần tới hạn, rebuild đưa độ trễ lên tay/đầu cả lúc đứng', () => {
    expect(KT_OVERLAP.map((d) => d.bone)).toEqual(['Spine02', 'NeckTwist02']);
    for (const d of KT_OVERLAP) {
      const zeta = d.c / (2 * Math.sqrt(d.k));
      expect(zeta).toBeGreaterThan(0.55);
      expect(zeta).toBeLessThan(0.8);
    }
    // Spine01 → Spine02 → (Clavicle, NeckTwist01 → NeckTwist02 → Head); đứng yên, thân trên vặn nhanh (ra chiêu) rồi dừng
    const root = new THREE.Group();
    const s1 = new THREE.Object3D();
    const s2 = new THREE.Object3D();
    const cl = new THREE.Object3D();
    const n1 = new THREE.Object3D();
    const n2 = new THREE.Object3D();
    const head = new THREE.Object3D();
    s2.name = 'Spine02';
    n2.name = 'NeckTwist02';
    cl.position.x = 0.15;
    head.position.y = 0.2;
    root.add(s1);
    s1.add(s2);
    s2.add(cl, n1);
    n1.add(n2);
    n2.add(head);
    const o = new OverlapSecondary(root, KT_OVERLAP, true);
    const pos = new THREE.Vector3();
    let worst = 0;
    let peak = 0;
    const want = new THREE.Quaternion();
    const got = new THREE.Quaternion();
    for (let i = 0; i < 40; i++) {
      s1.rotation.y = Math.min(1, i / 8) * 1.2;
      s2.quaternion.identity();
      n2.quaternion.identity();
      root.updateMatrixWorld(true); // "mixer" dựng ma trận trước lò xo
      o.apply(1 / 60, pos);
      peak = Math.max(peak, o.peak());
      for (const b of [cl, head]) {
        got.setFromRotationMatrix(b.matrixWorld);
        b.updateWorldMatrix(true, false);
        b.getWorldQuaternion(want);
        worst = Math.max(worst, got.angleTo(want));
      }
    }
    expect(peak).toBeGreaterThan(0.05); // thấy được khi đứng vặn người
    expect(worst).toBeLessThan(1e-5); // ma trận vẽ = quay đã ghi (đã lên lưới)
  });
});
