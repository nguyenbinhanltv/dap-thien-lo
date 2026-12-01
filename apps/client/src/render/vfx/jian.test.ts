import { describe, expect, it } from 'vitest';
import { float } from 'three/tsl';
import fs from 'node:fs';
import { INK_JIAN, JIAN, JIAN_Y, createJianMesh, jianGeometry, jianGeometryY, jianMaterial, sharedJianGeometry } from './jian';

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
  it('quy ước +Y (kiếm cầm tay): mũi +Y, tâm chuôi Y = 0, số đo khớp hình học', () => {
    const g = jianGeometryY();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.max.y).toBeCloseTo(JIAN_Y.tip, 5);
    expect(b.min.y).toBeCloseTo(JIAN_Y.pommel, 5);
    expect(b.max.x).toBeCloseTo(JIAN_Y.guardHalfWidth, 5);
    expect((JIAN_Y.gripMin + JIAN_Y.gripMax) / 2).toBeCloseTo(0, 5);
    expect(JIAN_Y.gripMax - JIAN_Y.gripMin).toBeCloseTo(JIAN_Y.grip, 5);
    expect(JIAN_Y.tip - JIAN_Y.pommel).toBeCloseTo(JIAN_Y.len, 5);
  });
  it('review #1243: shader kiếm/instanced không dùng positionLocal (bị instanceMatrix gán đè → tọa độ thế giới)', () => {
    for (const f of ['jian.ts', 'kiemFx.ts']) {
      const src = fs.readFileSync(new URL(`./${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/positionLocal/);
    }
  });
});
