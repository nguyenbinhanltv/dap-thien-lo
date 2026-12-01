import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { TRIPO_FACE_DEG, bakeFacing, yawQ } from './chr-tripo-facing.js';
import { type Q, type V, qmul, qrot } from './chr-v4-math.js';

/** Skin tối thiểu: Root (xoay lệch) → Hip (cách Root 1 theo X). */
function mini(): Document {
  const doc = new Document();
  const root = doc.createNode('Root').setRotation([0, 0, 0, 1]).setTranslation([0.1, 0.5, 0]);
  const hip = doc.createNode('Hip').setTranslation([1, 0, 0]);
  root.addChild(hip);
  doc.createScene().addChild(root);
  doc.createSkin().addJoint(root).addJoint(hip);
  return doc;
}

describe('bakeFacing', () => {
  it('xoay chỉ xương gốc của skin (xoay quanh Y, dịch quay theo), xương con giữ nguyên cục bộ', () => {
    const doc = mini();
    bakeFacing(doc, 90);
    const [root, hip] = doc.getRoot().listNodes();
    const rq = root!.getRotation() as Q;
    expect(rq[1]).toBeCloseTo(Math.SQRT1_2, 5);
    expect(rq[3]).toBeCloseTo(Math.SQRT1_2, 5);
    const t = root!.getTranslation();
    expect(t[0]).toBeCloseTo(0, 5);
    expect(t[1]).toBeCloseTo(0.5, 5);
    expect(t[2]).toBeCloseTo(-0.1, 5); // +90° quanh Y: x → -z
    expect(hip!.getTranslation()).toEqual([1, 0, 0]);
  });
  it('TRIPO_FACE_DEG đưa hướng nhìn +X về +Z; 0 độ không đổi gì', () => {
    const v = qrot(yawQ(TRIPO_FACE_DEG), [1, 0, 0] as V);
    expect(v[0]).toBeCloseTo(0, 5);
    expect(v[2]).toBeCloseTo(1, 5);
    const doc = mini();
    bakeFacing(doc, 0);
    expect(doc.getRoot().listNodes()[0]!.getRotation()).toEqual([0, 0, 0, 1]);
  });
  it('khung thế giới của xương con quay theo: Hip nằm trên trục +X của Root giờ nằm trên -Z', () => {
    const doc = mini();
    bakeFacing(doc, 90);
    const [root] = doc.getRoot().listNodes();
    const w = qrot(qmul(root!.getRotation() as Q, [0, 0, 0, 1]), [1, 0, 0]);
    expect(w[2]).toBeCloseTo(-1, 5);
  });
  it('thiếu skin thì báo lỗi', () => {
    expect(() => bakeFacing(new Document(), 90)).toThrow(/skin/);
  });
});
