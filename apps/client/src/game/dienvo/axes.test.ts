import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { axisTicks } from './axes';
import { DUMMY_H, WoodDummies, dummyGeometry } from './woodDummy';

describe('trục số mét của Soi', () => {
  const canvas = { left: 0, top: 0, width: 1280, height: 720 };
  const cell = { left: 280, top: 50, width: 900, height: 560 };
  const cam = new THREE.PerspectiveCamera(40, 1280 / 720, 0.1, 200);
  cam.position.set(0, 4, 9);
  cam.lookAt(0, 0.8, 0);
  cam.updateMatrixWorld();

  it('vạch nằm trong ô sân, số chẵn, có 0 ở đối tượng, không chen sát nhau', () => {
    const t = axisTicks(cam, canvas, cell, 0, { x: 0, z: 0 });
    const xs = t.filter((k) => k.ax === 'x');
    const zs = t.filter((k) => k.ax === 'z');
    expect(xs.length).toBeGreaterThan(2);
    expect(zs.length).toBeGreaterThan(1);
    expect(xs.some((k) => k.v === 0)).toBe(true);
    for (const k of t) {
      expect(Math.abs(k.v % 2)).toBe(0);
      expect(k.x).toBeGreaterThanOrEqual(0);
      expect(k.x).toBeLessThanOrEqual(cell.width);
      expect(k.y).toBeGreaterThanOrEqual(0);
      expect(k.y).toBeLessThanOrEqual(cell.height);
    }
    const sx = xs.map((k) => k.x).sort((a, b) => a - b);
    for (let i = 1; i < sx.length; i++) expect(sx[i]! - sx[i - 1]!).toBeGreaterThanOrEqual(24);
  });

  it('ô sân quá nhỏ hoặc camera nhìn thẳng xuống = không vạch', () => {
    expect(axisTicks(cam, canvas, { left: 0, top: 0, width: 80, height: 400 }, 0, { x: 0, z: 0 })).toEqual([]);
    const top = new THREE.PerspectiveCamera(40, 1280 / 720, 0.1, 200);
    top.position.set(0, 10, 0);
    top.up.set(0, 0, -1);
    top.lookAt(0, 0, 0);
    top.updateMatrixWorld();
    expect(axisTicks(top, canvas, cell, 0, { x: 0, z: 0 })).toEqual([]);
  });
});

describe('hình nộm gỗ', () => {
  it('một lưới gộp có màu đỉnh, cao đúng DUMMY_H', () => {
    const g = dummyGeometry();
    expect(g.getAttribute('color')).toBeTruthy();
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(g.boundingBox!.max.y).toBeCloseTo(DUMMY_H + 0.145 * 0.28, 2);
    g.dispose();
  });

  it('đặt theo khung: hiện đúng số đã đặt, thừa thì bỏ qua, mặt hướng về điểm nhìn', () => {
    const w = new WoodDummies(2);
    w.begin();
    w.place(0, 0, 0, 0, 5);
    w.place(3, 0, 0, 3, -5);
    w.place(9, 0, 0, 0, 0);
    w.end();
    expect(w.count).toBe(2);
    const [a, b] = w.group.children;
    expect(a!.rotation.y).toBeCloseTo(0, 5);
    expect(Math.abs(b!.rotation.y)).toBeCloseTo(Math.PI, 5);
    w.begin();
    w.end();
    expect(w.count).toBe(0);
    w.dispose();
    expect(w.group.parent).toBeNull();
  });
});
