import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { IkRig, maskClip, type PoseSample, type PoseVec, probeClip } from './ikpose';
import { buildMixamoFixture, holdClip } from './mixamoFixture';
import { SkinnedCharacter } from './skinned';
import type { AnimState } from './view';

const dist = (a: PoseVec, b: PoseVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a: PoseVec, b: PoseVec) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
/** Vai → khuỷu → cổ tay của người tham chiếu (m, như rig mẫu): 0,28 + 0,26. */
const ARM = 0.28 + 0.26;
/** Thế thủ: tay phải trước vai, mũi kiếm chỉ trước; chém: kiếm về trước, lưỡi ngang. Cùng thế chân (chạm đất) để chuyển clip không nhấc chân. */
const GUARD: Partial<PoseSample> = { handR: [-0.15, 0.4, 0.42], sword: [0, 0.25, 1], footR: [-0.12, 0, 0.12], footL: [0.12, 0, -0.12] };
const STRIKE: Partial<PoseSample> = { handR: [-0.05, 0.35, 0.5], sword: [0, 0, 1], edge: [1, 0, 0], footR: [-0.12, 0, 0.12], footL: [0.12, 0, -0.12] };

const base = (o: Partial<PoseSample> = {}): PoseSample => ({
  hipsPos: [0, 0, 0],
  hipsRot: [0, 0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  elbowR: [-0.5, -0.7, -0.4],
  elbowL: [0.5, -0.7, -0.4],
  kneeR: [0, 0, 1],
  kneeL: [0, 0, 1],
  ...o,
});

/** Rig ở cả hai dạng: xương mét, và Armature scale 0,01 (xương cm) đặt lệch/xoay trong cảnh như GLB thật. */
function rigs(): [string, IkRig][] {
  const cm = buildMixamoFixture({ centimeters: true });
  cm.position.set(3, 1, -2);
  cm.rotation.y = 0.7;
  cm.updateMatrixWorld(true);
  return [
    ['mét', IkRig.from(buildMixamoFixture())!],
    ['cm + xoay', IkRig.from(cm)!],
  ];
}

describe('IK hai đốt', () => {
  it('nhận rig Mixamo (tên mixamorigXxx) và đo đúng tỉ lệ', () => {
    for (const [, rig] of rigs()) {
      expect(rig.scale).toBeCloseTo(1, 5);
      expect(rig.tracked.length).toBe(18);
    }
    expect(IkRig.from(new THREE.Group())).toBeNull();
  });

  it('cổ tay tới điểm đích trong 1mm (mọi điểm trong tầm với, hai dạng rig)', () => {
    const rnd = mulberry(7);
    for (const [name, rig] of rigs()) {
      for (let i = 0; i < 60; i++) {
        for (const side of [-1, 1] as const) {
          const sh: PoseVec = [0.18 * side, 0.45, 0]; // khớp vai người tham chiếu
          // Điểm ngẫu nhiên phía trước, cách vai 0,15–0,95 tầm với.
          const dir = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 1.2 - 0.2).normalize();
          const r = ARM * (0.15 + rnd() * 0.8);
          const t: PoseVec = [sh[0] + dir.x * r, sh[1] + dir.y * r, sh[2] + dir.z * r];
          rig.apply(base(side < 0 ? { handR: t } : { handL: t }));
          const p = rig.probe();
          const got = side < 0 ? p.handR : p.handL;
          expect(dist(got, t), `${name} ${side} ${t}`).toBeLessThan(1e-3);
        }
      }
    }
  });

  it('ngoài tầm với thì duỗi thẳng về phía đích', () => {
    const [, rig] = rigs()[0]!;
    rig.apply(base({ handR: [-0.18, 0.45, 1.5] }));
    const p = rig.probe();
    expect(Math.hypot(...p.handRFromShoulder)).toBeCloseTo(ARM, 3);
    expect(dot(p.handRFromShoulder, [0, 0, 1])).toBeGreaterThan(0.9999);
  });

  it('khuỷu gập về phía pole', () => {
    const [, rig] = rigs()[0]!;
    const elbowY = (pole: PoseVec) => {
      rig.apply(base({ handR: [-0.18, 0.45, 0.35], elbowR: pole }));
      rig.root.updateMatrixWorld(true);
      return rig.bones.foreArmR!.getWorldPosition(new THREE.Vector3()).y;
    };
    expect(elbowY([0, -1, 0])).toBeLessThan(1.4 - 0.1);
    expect(elbowY([0, 1, 0])).toBeGreaterThan(1.4 + 0.1);
  });

  it('chân chạm đất khi hông hạ và xoay', () => {
    for (const [name, rig] of rigs()) {
      rig.apply(base({ hipsPos: [0.03, -0.12, 0.05], hipsRot: [5, 20, 0], footR: [-0.12, 0, 0.16], footL: [0.15, 0, -0.14] }));
      const p = rig.probe();
      expect(Math.abs(p.footR[1]), name).toBeLessThan(1e-3);
      expect(Math.abs(p.footL[1]), name).toBeLessThan(1e-3);
      expect(dist(p.footR, [-0.12, 0, 0.16])).toBeLessThan(1e-3);
      // Bàn chân phẳng như lúc nghỉ: mũi chân cùng độ cao với lúc T-pose.
      const toe = rig.root.worldToLocal(rig.root.getObjectByName('mixamorigRightToeBase')!.getWorldPosition(new THREE.Vector3()));
      expect(toe.y).toBeCloseTo(0.02, 3);
    }
  });

  it('kiếm chỉ đúng hướng mũi và lưỡi', () => {
    for (const [, rig] of rigs()) {
      rig.apply(base({ handR: [-0.1, 0.3, 0.4], sword: [0.3, 0.6, 0.7], edge: [0, -1, 0.5] }));
      const p = rig.probe();
      expect(dot(p.sword, [0.3, 0.6, 0.7])).toBeGreaterThan(0.9999);
      // Lưỡi vuông góc với mũi, cùng phía với hướng đã cho.
      expect(Math.abs(dot(p.sword, p.edge))).toBeLessThan(1e-4);
      expect(dot(p.edge, [0, -1, 0.5])).toBeGreaterThan(0.5);
    }
  });
});

describe('vặn cột sống khi ra chiêu lúc chạy (#C60)', () => {
  const charPos = (rig: IkRig, b: THREE.Object3D) => rig.root.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
  const yawOf = (v: THREE.Vector3) => Math.atan2(v.x, v.z);

  it('ngực (đường vai) vặn đúng góc quanh trục đứng, hông/chân đứng yên; gỡ về đúng tư thế cũ, không cộng dồn', () => {
    for (const [name, rig] of rigs()) {
      rig.reset();
      const b = rig.bones;
      const shoulder0 = charPos(rig, b.armL!).sub(charPos(rig, b.armR!));
      const footR0 = charPos(rig, b.footR!);
      const hips0 = charPos(rig, b.hips!);
      const q0 = b.spine!.quaternion.clone();
      for (const rad of [0.6, -1.2]) {
        rig.twistSpine(rad);
        rig.root.updateMatrixWorld(true);
        const sh = charPos(rig, b.armL!).sub(charPos(rig, b.armR!));
        // đường vai nằm ngang: vặn quanh +Y quay nó đúng `rad`
        expect(wrapA(yawOf(sh) - yawOf(shoulder0)), `${name} ${rad}`).toBeCloseTo(rad, 4);
        expect(sh.y, name).toBeCloseTo(shoulder0.y, 4);
        expect(charPos(rig, b.footR!).distanceTo(footR0), name).toBeLessThan(1e-5);
        expect(charPos(rig, b.hips!).distanceTo(hips0), name).toBeLessThan(1e-5);
      }
      // mixer không ghi lại xương (giữ nguyên giá trị đã vặn): lượt sau trả về trước khi vặn, góc không cộng dồn
      rig.twistSpine(0);
      expect(b.spine!.quaternion.angleTo(q0), name).toBeLessThan(1e-6);
      rig.reset();
    }
  });
});

describe('ngực đúng hướng ngắm (#C75)', () => {
  it('chestYaw đo hướng trước của xương ngực: 0 lúc nghỉ, bằng góc vặn; aimChest bù độ đổ quanh trục ngang về đúng góc vặn và gỡ không cộng dồn', () => {
    for (const [name, rig] of rigs()) {
      rig.reset();
      const b = rig.bones;
      expect(rig.chestYaw(), name).toBeCloseTo(0, 4);
      rig.twistSpine(0.6);
      rig.root.updateMatrixWorld(true);
      const y0 = rig.chestYaw();
      expect(y0, name).toBeCloseTo(0.6, 3);
      // độ đổ: quay đốt eo quanh trục ngang của rig (như `leanSpine`) làm lệch yaw ngực đã vặn
      const spine = b.spine!;
      const qLean = spine.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
      const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.root.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(qLean);
      spine.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(ax, 0.5));
      rig.root.updateMatrixWorld(true);
      const y1 = rig.chestYaw();
      expect(Math.abs(wrapA(y1 - y0)), name).toBeGreaterThan(0.02);
      const top = b.spine2 ?? b.spine1 ?? spine;
      const q1 = top.quaternion.clone();
      expect(rig.aimChest(wrapA(y0 - y1)), name).toBe(true);
      expect(rig.chestYaw(), name).toBeCloseTo(y0, 4);
      // lần gọi sau gỡ lần trước (mixer không ghi lại), không cộng dồn
      rig.aimChest(wrapA(y0 - y1));
      expect(rig.chestYaw(), name).toBeCloseTo(y0, 4);
      expect(rig.aimChest(0), name).toBe(true);
      expect(top.quaternion.angleTo(q1), name).toBeLessThan(1e-6);
      expect(rig.aimChest(0), name).toBe(false);
      // `armKeep`: tay cầm kiếm quay ngược phần đó, hướng kiếm (yaw) giữ nguyên dù ngực quay
      const blade = () => {
        const q = b.handR!.getWorldQuaternion(new THREE.Quaternion()).premultiply(rig.root.getWorldQuaternion(new THREE.Quaternion()).invert());
        const v = rig.bladeLocal.clone().applyQuaternion(q);
        return Math.atan2(v.x, v.z);
      };
      const bl0 = blade();
      const c0 = rig.chestYaw();
      rig.aimChest(0.25, 0.25);
      rig.root.updateMatrixWorld(true);
      expect(wrapA(rig.chestYaw() - c0), name).toBeCloseTo(0.25, 4);
      expect(wrapA(blade() - bl0), name).toBeCloseTo(0, 4);
      rig.aimChest(0);
      rig.root.updateMatrixWorld(true);
      expect(wrapA(blade() - bl0), name).toBeCloseTo(0, 6);
      rig.reset();
    }
  });
});

const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

describe('trộn với clip khác', () => {
  it('mask chia track thành thân trên/dưới không chồng nhau', () => {
    const rig = IkRig.from(buildMixamoFixture())!;
    const clip = holdClip(rig, 'chem', 0.8, STRIKE);
    const up = maskClip(clip, rig, 'upper');
    const lo = maskClip(clip, rig, 'lower');
    const names = (c: THREE.AnimationClip) => c.tracks.map((t) => t.name);
    expect(up.tracks.length + lo.tracks.length).toBe(clip.tracks.length);
    expect(names(up)).toContain('mixamorigRightHand.quaternion');
    expect(names(up)).toContain('mixamorigSpine.quaternion');
    expect(names(lo)).toContain('mixamorigHips.position');
    expect(names(lo)).toContain('mixamorigLeftFoot.quaternion');
    expect(names(up)).not.toContain('mixamorigHips.quaternion');
  });

  it('đè thân trên: chân theo clip nền, tay theo clip chiêu', () => {
    const rig = IkRig.from(buildMixamoFixture())!;
    const pose = holdClip(rig, 'thu', 1, GUARD);
    // Clip nền: chân bước dài (giả lập clip chạy của Tripo).
    const stride = holdClip(rig, 'stride', 1, { footR: [-0.1, 0.05, 0.22], footL: [0.1, 0, -0.25], handR: [-0.3, -0.2, -0.1] });
    const mixer = new THREE.AnimationMixer(rig.root);
    mixer.clipAction(maskClip(stride, rig, 'lower')).play();
    mixer.clipAction(maskClip(pose, rig, 'upper')).play();
    mixer.update(0);
    const p = rig.probe();
    mixer.stopAllAction();
    rig.reset();
    expect(dist(p.footR, [-0.1, 0.05, 0.22])).toBeLessThan(2e-3);
    // Tay vẫn ở thế thủ tương đối với vai (so bằng khoảng cách tới vai).
    const guard = probeClip(rig, pose, 0);
    expect(Math.abs(Math.hypot(...p.handRFromShoulder) - Math.hypot(...guard.handRFromShoulder))).toBeLessThan(2e-3);
    expect(p.handRFromShoulder[2]).toBeGreaterThan(0.2);
  });

  it('áp lên SkinnedCharacter: thế thủ khi giao chiến, chém khi ra đòn', () => {
    const scene = buildMixamoFixture({ mesh: true });
    const rig = IkRig.from(scene)!;
    const clips = [holdClip(rig, 'thu', 1, GUARD), holdClip(rig, 'chem', 0.8, STRIKE)];
    const ch = new SkinnedCharacter({
      scene,
      clips,
      clipMap: { combatIdle: 'thu', attack: 'chem' },
      height: 1.75,
      refSpeed: 4,
    });
    const a: AnimState = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false, combat: true };
    for (let i = 0; i < 90; i++) ch.update(1 / 60, a);
    expect(ch.state).toBe('combatIdle');
    const guard = rig.probe();
    expect(guard.handRFromShoulder[2]).toBeGreaterThan(0.25);
    // lớp sau mixer của SkinnedCharacter (thở, lò xo) dời hông vài mm: chân vẫn sát đất
    expect(Math.abs(guard.footR[1])).toBeLessThan(0.015);

    ch.attack();
    for (let t = 0; t < 0.42; t += 1 / 60) ch.update(1 / 60, a);
    expect(ch.state).toBe('attack');
    const strike = rig.probe();
    expect(strike.sword[2]).toBeGreaterThan(0.9);
    expect(Math.abs(strike.footR[1])).toBeLessThan(0.015);
    ch.dispose();
  });
});

/** PRNG có hạt giống để test lặp lại được. */
function mulberry(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
