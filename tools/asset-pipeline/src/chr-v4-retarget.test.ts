import { describe, expect, it } from 'vitest';
import { retargetFrame, pickMap } from './chr-v4.js';
import { type Q, type Rig, qangle } from './chr-v4-math.js';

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

describe('pickMap retargetFrom', () => {
  it('clip thiếu ở giới này nhưng có retargetFrom → chỉ số -1; không có thì báo lỗi', () => {
    expect(pickMap({ clips: { a: { name: 'x', retargetFrom: 'nu' } } }, ['y'])).toEqual([['a', -1]]);
    expect(() => pickMap({ clips: { a: { name: 'x' } } }, ['y'])).toThrow();
  });
});
