import { describe, expect, it } from 'vitest';
import { Document } from '@gltf-transform/core';
import { type Q, type Rig, forward, inverseRigid, qangle, qmul, qnorm, qrot, qslerp } from '../src/chr-v4-math.js';
import { closeLoop, rebindToRig } from '../src/chr-v4.js';

const mul4 = (a: number[], b: number[]) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r]! * b[c * 4 + k]!;
  return o;
};
const compose = (q: Q, p: [number, number, number]) => {
  const x = qrot(q, [1, 0, 0]), y = qrot(q, [0, 1, 0]), z = qrot(q, [0, 0, 1]);
  return [...x, 0, ...y, 0, ...z, 0, ...p, 1];
};
const axisQ = (ax: [number, number, number], deg: number): Q => {
  const h = (deg * Math.PI) / 360, s = Math.sin(h);
  return qnorm([ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(h)]);
};

describe('chr-v4-math', () => {
  it('inverseRigid nhân với ma trận gốc ra đơn vị', () => {
    const q = axisQ([0.3, 0.8, 0.5], 57);
    const m = mul4(inverseRigid(q, [0.2, -1, 0.7]), compose(q, [0.2, -1, 0.7]));
    m.forEach((v, i) => expect(v).toBeCloseTo(i % 5 === 0 ? 1 : 0, 6));
  });
  it('qslerp đi đường ngắn và giữ độ dài', () => {
    const a = axisQ([0, 1, 0], 10), b = axisQ([0, 1, 0], 350);
    const m = qslerp(a, b, 0.5);
    expect(Math.hypot(...m)).toBeCloseTo(1, 6);
    expect(qangle(m, axisQ([0, 1, 0], 0))).toBeLessThan(0.01);
  });
});

function tiny(names: string[], parent: number[], q: Q[], t: Array<[number, number, number]>) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const joints = names.map((n, i) => doc.createNode(n).setRotation(q[i]!).setTranslation(t[i]!));
  parent.forEach((p, i) => p >= 0 && joints[p]!.addChild(joints[i]!));
  const skin = doc.createSkin().setInverseBindMatrices(doc.createAccessor().setType('MAT4').setBuffer(buf).setArray(new Float32Array(16 * names.length)));
  joints.forEach((j) => skin.addJoint(j));
  const rig: Rig = { names, parent, q, t };
  return { doc, joints, rig };
}

describe('rebindToRig', () => {
  it('nữ mang quay cục bộ của nam nhưng khớp giữ nguyên vị trí và bind khớp nhau', () => {
    const names = ['root', 'mid', 'tip'], parent = [-1, 0, 1];
    const male = tiny(names, parent, [axisQ([0, 0, 1], 5), axisQ([1, 0, 0], 20), axisQ([0, 1, 0], -10)], [[0, 0, 0], [0, 1, 0], [0, 1, 0]]);
    const fem = tiny(names, parent, [axisQ([0, 0, 1], 12), axisQ([1, 0, 0], 3), axisQ([0, 1, 0], 40)], [[0.1, 0, 0], [0, 1.1, 0], [0.05, 0.9, 0]]);
    const before = forward(fem.rig, fem.rig.q, fem.rig.t).Wp;
    rebindToRig(fem, male.rig);
    expect(fem.rig.q).toEqual(male.rig.q);
    const after = forward(fem.rig, fem.rig.q, fem.rig.t);
    after.Wp.forEach((p, i) => p.forEach((v, k) => expect(v).toBeCloseTo(before[i]![k]!, 6)));
    const ibm = Array.from(fem.doc.getRoot().listSkins()[0]!.getInverseBindMatrices()!.getArray()!);
    after.Wq.forEach((wq, i) => {
      const m = mul4(compose(wq, after.Wp[i]!), ibm.slice(i * 16, i * 16 + 16));
      m.forEach((v, j) => expect(v).toBeCloseTo(j % 5 === 0 ? 1 : 0, 5));
    });
    // quay thế giới của nữ khi áp pose nam = quay thế giới của nam
    const mw = forward(male.rig, male.rig.q, male.rig.t).Wq;
    after.Wq.forEach((q, i) => expect(qangle(q, mw[i]!)).toBeLessThan(0.001));
    void qmul;
  });
});

describe('closeLoop', () => {
  it('khung cuối tiến sát khung đầu, khung đầu giữ nguyên', () => {
    const mk = (deg: number) => ({ q: [axisQ([0, 1, 0], deg)] as Q[], hip: [0, deg / 100, 0] as [number, number, number] });
    const fr = Array.from({ length: 20 }, (_, i) => mk(i * 3));
    const out = closeLoop(fr, 5);
    expect(out[0]).toEqual(fr[0]);
    expect(out[10]).toEqual(fr[10]);
    const last = qangle(out[19]!.q[0]!, fr[0]!.q[0]!);
    const orig = qangle(fr[19]!.q[0]!, fr[0]!.q[0]!);
    expect(last).toBeLessThan(orig / 3);
    // bước cuối → khung 0 không lớn hơn bước thường quá nhiều
    expect(qangle(out[19]!.q[0]!, fr[0]!.q[0]!)).toBeLessThan(15);
  });
});
