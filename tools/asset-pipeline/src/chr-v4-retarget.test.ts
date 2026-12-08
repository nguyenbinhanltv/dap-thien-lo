import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { TRIPO_FACE_DEG, yawQ } from './chr-tripo-facing.js';
import { type Source, hipWorldRatio, loadSource, retargetFrame, pickMap, samplePose } from './chr-build.js';
import { type Q, type Rig, type V, forward, qangle, qnorm, qrot } from './chr-v4-math.js';

const s = Math.SQRT1_2;
const rig = (hipQ: Q, hipT: [number, number, number]): Rig => ({
  names: ['Root', 'Hip', 'Arm'],
  parent: [-1, 0, 1],
  q: [hipQ, [0, 0, 0, 1], [0, 0, 0, 1]],
  t: [[0, 0, 0], hipT, [0.2, 0, 0]],
});

describe('retargetFrame', () => {
  it('cùng rig thì giữ nguyên quay và dịch Hip', () => {
    const r = rig([0, 0, 0, 1], [0, 1, 0]);
    const f = { q: [r.q[0]!, [0.1, 0.2, 0.3, 0.9273618495495704] as Q, [0, s, 0, s] as Q], hip: [0.1, 0.8, 0.2] as [number, number, number] };
    const o = retargetFrame(r, r, f, 1);
    o.q.forEach((q, i) => expect(qangle(q, f.q[i]!)).toBeLessThan(0.01));
    o.hip.forEach((v, i) => expect(v).toBeCloseTo(f.hip[i]!, 5));
  });
  it('khung cha khác nhau: dịch Hip đi qua thế giới và nhân tỉ lệ độ cao', () => {
    const a = rig([0, 0, 0, 1], [0, 1, 0]);
    const b = rig([0, s, 0, s], [0, 2, 0]); // Root của b xoay 90° quanh Y
    const f = { q: a.q.map((x) => x) as Q[], hip: [0.5, 1, 0] as [number, number, number] }; // dịch +0,5 theo X của a
    const o = retargetFrame(a, b, f, 1);
    // thế giới: +0,5 theo X, gấp đôi (độ cao 2×) = 1 theo X; trong khung b (Root xoay 90° Y) là +1 theo Z (nghịch đảo của quay +90° quanh Y)
    expect(o.hip[0]).toBeCloseTo(0, 5);
    expect(o.hip[1]).toBeCloseTo(2, 5);
    expect(o.hip[2]).toBeCloseTo(1, 5);
  });
});

describe('retargetFrame kHip (T3 08/12)', () => {
  // rig kiểu Tripo: độ cao nằm ở xương gốc (BoneRoot), Hip cục bộ gần 0 → tỉ lệ dịch cục bộ là nhiễu
  const tripo = (rootY: number, hipY: number): Rig => ({
    names: ['Root', 'Hip', 'Arm'],
    parent: [-1, 0, 1],
    q: [[0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]],
    t: [[0, rootY, 0], [0, hipY, 0], [0.2, 0, 0]],
  });
  it('tỉ lệ độ cao Hip thế giới giữ động tác nằm trên sàn; tỉ lệ cục bộ cũ đẩy Hip xuống dưới sàn', () => {
    const a = tripo(0.54, 0.001);
    const b = tripo(0.589, 0.0014); // cục bộ 1,4×, thế giới ~1,09×
    expect(hipWorldRatio(a, b, 1)).toBeCloseTo(0.5904 / 0.541, 6);
    // nằm: Hip hạ 0,45 (còn 0,09 trên sàn ở rig a)
    const f = { q: a.q.map((x) => x) as Q[], hip: [0, 0.001 - 0.45, 0] as [number, number, number] };
    const worldY = (r: Rig, h: [number, number, number]) => forward(r, r.q, r.t.map((t, i) => (i === 1 ? h : t))).Wp[1]![1]!;
    const fixedY = worldY(b, retargetFrame(a, b, f, 1, hipWorldRatio(a, b, 1)).hip);
    const oldY = worldY(b, retargetFrame(a, b, f, 1).hip);
    expect(fixedY).toBeCloseTo(0.5904 - 0.45 * hipWorldRatio(a, b, 1), 6);
    expect(fixedY).toBeGreaterThan(0.05);
    expect(oldY).toBeLessThan(fixedY - 0.1);
  });
});

describe('pickMap retargetFrom', () => {
  it('clip thiếu ở giới này nhưng có retargetFrom → chỉ số -1; không có thì báo lỗi', () => {
    expect(pickMap({ clips: { a: { name: 'x', retargetFrom: 'nu' } } }, ['y'])).toEqual([['a', -1]]);
    expect(() => pickMap({ clips: { a: { name: 'x' } } }, ['y'])).toThrow();
  });
});

/** Rig Tripo tối thiểu nhìn +X lúc nghỉ (như rig mới chưa nướng): BoneRoot xoay lệch → Hip → Arm → Hand; `bend` = kênh quay của Arm (null = đứng nghỉ). */
const R0: Q = qnorm([-0.3, 0.2, 0.1, 0.9]);
const ARM0: Q = qnorm([0.1, 0, 0.2, 0.97]);
function tripoDoc(bend: Q | null): Document {
  const doc = new Document();
  const buf = doc.createBuffer();
  const root = doc.createNode('BoneRoot').setRotation(R0).setTranslation([0.05, 0, 0.02]);
  const hip = doc.createNode('Hip').setTranslation([0, 0.9, 0]);
  const arm = doc.createNode('Arm').setTranslation([0.2, 0.4, 0]).setRotation(ARM0);
  const hand = doc.createNode('Hand').setTranslation([0.3, 0, 0]);
  root.addChild(hip);
  hip.addChild(arm);
  arm.addChild(hand);
  doc.createScene().addChild(doc.createNode('Armature').addChild(root));
  doc.createSkin().addJoint(root).addJoint(hip).addJoint(arm).addJoint(hand);
  const anim = doc.createAnimation('clip');
  const tin = doc.createAccessor().setArray(new Float32Array([0, 1])).setType('SCALAR').setBuffer(buf);
  const ch = (node: typeof root, q: Q): void => {
    const out = doc.createAccessor().setArray(new Float32Array([...q, ...q])).setType('VEC4').setBuffer(buf);
    const s = doc.createAnimationSampler().setInput(tin).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(s));
  };
  ch(root, R0); // Tripo luôn ghi kênh quay của xương gốc (khung CHƯA nướng)
  ch(arm, bend ?? ARM0);
  return doc;
}
/** Nguồn clip như `loadKtExtra`: nút của file clip theo tên xương, rig (và `yaw`) của rig nền. */
const clipSource = (base: Source, clip: Document): Source => {
  const byName = new Map(clip.getRoot().listNodes().map((n) => [n.getName(), n]));
  return { doc: clip, joints: base.rig.names.map((n) => byName.get(n)!), rig: base.rig, ...(base.yaw ? { yaw: base.yaw } : {}) };
};
const worldPos = (r: Rig, f: { q: Q[]; hip: V }): V[] => forward(r, f.q, r.t.map((t, i) => (i === 1 ? f.hip : t))).Wp;

describe('clip riêng Tripo trên rig đã nướng hướng nhìn (08/12)', () => {
  it('clip đứng nghỉ (kênh = thế nghỉ chưa nướng) tái tạo ĐÚNG thế nghỉ đã nướng của rig đích', () => {
    const base = loadSource(tripoDoc(null), TRIPO_FACE_DEG);
    const target = loadSource(tripoDoc(null), TRIPO_FACE_DEG).rig;
    const clip = tripoDoc(null);
    const f = samplePose(clipSource(base, clip), clip.getRoot().listAnimations()[0]!, 0.5, 1);
    f.q.forEach((q, i) => expect(qangle(q, base.rig.q[i]!)).toBeLessThan(1e-3));
    const o = retargetFrame(base.rig, target, f, 1);
    o.q.forEach((q, i) => expect(qangle(q, target.q[i]!)).toBeLessThan(1e-3));
    o.hip.forEach((v, i) => expect(v).toBeCloseTo(target.t[1]![i]!, 5));
  });
  it('động tác gập tay: vị trí thế giới = clip gốc xoay đúng TRIPO_FACE_DEG quanh Y; nạp rig nền không nướng (lỗi cũ) thì sai trục', () => {
    const bend = qnorm([0.5, 0.3, -0.2, 0.8]);
    const clip = tripoDoc(bend);
    const anim = clip.getRoot().listAnimations()[0]!;
    // chuẩn: FK của clip trên rig CHƯA nướng, rồi xoay cả cảnh quanh Y
    const raw = loadSource(tripoDoc(null));
    const ref = worldPos(raw.rig, samplePose(clipSource(raw, clip), anim, 0.5, 1)).map((p) => qrot(yawQ(TRIPO_FACE_DEG), p));
    const target = loadSource(tripoDoc(null), TRIPO_FACE_DEG).rig;
    const fixed = loadSource(tripoDoc(null), TRIPO_FACE_DEG);
    const got = worldPos(target, retargetFrame(fixed.rig, target, samplePose(clipSource(fixed, clip), anim, 0.5, 1), 1));
    got.forEach((p, i) => p.forEach((v, k) => expect(v).toBeCloseTo(ref[i]![k]!, 4)));
    // trước 08/12: rig nền nạp không nướng → lệch quay tính trong khung lệch 90°, bàn tay ra chỗ khác
    const bug = worldPos(target, retargetFrame(raw.rig, target, samplePose(clipSource(raw, clip), anim, 0.5, 1), 1));
    expect(Math.hypot(...[0, 1, 2].map((k) => bug[3]![k]! - ref[3]![k]!))).toBeGreaterThan(0.05);
  });
});
