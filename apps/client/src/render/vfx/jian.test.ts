import { describe, expect, it } from 'vitest';
import { float } from 'three/tsl';
import { INK_JIAN, JIAN, createJianMesh, jianGeometry, jianMaterial, sharedJianGeometry } from './jian';

describe('jian (thanh kiếm Thủy Mặc dùng chung)', () => {
  it('hình học: mũi +Z, đốc -Z, đúng kích thước demo, pháp tuyến phẳng', () => {
    const g = jianGeometry();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.z).toBeCloseTo(JIAN.tipZ, 5);
    expect(b.min.z).toBeCloseTo(JIAN.pommelZ, 5);
    expect(b.max.x).toBeCloseTo(0.19, 5); // hộ thủ loe
    expect(g.getAttribute('position').count % 3).toBe(0);
    expect(g.getAttribute('normal').count).toBe(g.getAttribute('position').count);
    expect(JIAN.length).toBeCloseTo(2.24, 5);
  });
  it('sharedJianGeometry là singleton', () => {
    expect(sharedJianGeometry()).toBe(sharedJianGeometry());
  });
  it('bảng màu Thủy Mặc khớp demo (mực / bạc xám / kim tuyến)', () => {
    expect(INK_JIAN.body).toBe(0x262a29);
    expect(INK_JIAN.silver).toBe(0x647470);
    expect(INK_JIAN.gold).toBe(0xb6a15a);
  });
  it('vật liệu: đặc khi không reveal; có reveal thì cắt theo ngưỡng (alphaTest)', () => {
    const solid = jianMaterial();
    expect(solid.transparent).toBe(false);
    expect(solid.opacityNode).toBeNull();
    const rev = jianMaterial({ reveal: float(0.5) });
    expect(rev.alphaTest).toBe(0.5);
    expect(rev.opacityNode).not.toBeNull();
  });
  it('createJianMesh: mesh dùng hình chung, setReveal đổi uniform, dispose không ném', () => {
    const j = createJianMesh();
    expect(j.mesh.geometry).toBe(sharedJianGeometry());
    j.setReveal(0.3);
    j.setReveal(2);
    expect(() => j.dispose()).not.toThrow();
  });
});
