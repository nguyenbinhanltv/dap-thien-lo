import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { SWORD_STYLE_FLAGS } from '../../../base/flags';
import { LONG_UYEN_INFO, LONG_UYEN_LEN, auraGeometry, bladeGeometry, bodyGeometry, emblemGeometry, motesGeometry } from './geometry';
import { longUyenTexture } from './materials';
import { LONG_UYEN_STYLES, LONG_UYEN_STYLE_KEYS, createLongUyen, getLongUyenStyle, longUyenOf, setLongUyenStyle } from './sword';

const box = (g: THREE.BufferGeometry): THREE.Box3 => {
  g.computeBoundingBox();
  return g.boundingBox!;
};
const minOf = (a: ArrayLike<number>): number => Array.from(a).reduce((m, v) => Math.min(m, v), Infinity);
const maxOf = (a: ArrayLike<number>): number => Array.from(a).reduce((m, v) => Math.max(m, v), -Infinity);

describe('Âm Dương Long Uyên Kiếm (PR4)', () => {
  it('quy ước gắn kiếm: đốc Y≈0, mũi +Y ở LONG_UYEN_LEN, chuôi < hộ thủ < gốc lưỡi', () => {
    const b = box(bladeGeometry());
    expect(b.max.y).toBeCloseTo(LONG_UYEN_LEN, 3);
    expect(b.min.y).toBeCloseTo(LONG_UYEN_INFO.bladeStart, 3);
    const body = box(bodyGeometry());
    // hộ thủ là đĩa đứng (mặt phẳng lưỡi) quanh tâm `guard`: móng rồng vươn ≤ 0,09 m; tua rủ dưới đốc (âm) không quá 0,15 m
    expect(body.max.y).toBeLessThan(LONG_UYEN_INFO.guard + 0.09);
    expect(body.min.y).toBeGreaterThan(-0.15);
    expect(body.min.y).toBeLessThan(0);
    expect(LONG_UYEN_INFO.grip).toBeGreaterThan(0.1);
    expect(LONG_UYEN_INFO.grip).toBeLessThan(LONG_UYEN_INFO.guard);
    expect(LONG_UYEN_INFO.guard).toBeLessThan(LONG_UYEN_INFO.bladeStart);
    // lưỡi dẹt: bề ngang dọc X, bề dày dọc Z
    expect(b.max.x - b.min.x).toBeGreaterThan((b.max.z - b.min.z) * 2.5);
    // hộ thủ (vành + móng) đường kính < 0,2 m để không đâm qua lưng/tay
    expect(body.max.x - body.min.x).toBeLessThan(0.2);
  });

  it('thuộc tính shader đủ và đúng miền', () => {
    const side = bladeGeometry().getAttribute('aSide').array;
    expect(minOf(side)).toBe(-1);
    expect(maxOf(side)).toBe(1);
    const body = bodyGeometry();
    expect(body.getAttribute('aMat')).toBeTruthy();
    const sway = body.getAttribute('aSway').array as Float32Array;
    expect(maxOf(sway)).toBeGreaterThan(0.9);
    expect(sway.filter((v) => v > 0).length).toBeLessThan(sway.length / 4);
    const disc = emblemGeometry().getAttribute('aDisc').array;
    expect(maxOf(Array.from(disc, Math.abs))).toBeLessThanOrEqual(1.0001);
    const aura = auraGeometry();
    expect(aura.getAttribute('tangent').itemSize).toBe(4);
    const yin = aura.getAttribute('aYin').array as Float32Array;
    expect(yin.filter((v) => v === 1).length).toBe(yin.length / 2);
    expect(motesGeometry().getAttribute('aSeed').itemSize).toBe(4);
  });

  it('một thanh = 5 lưới (≈5 draw call), dùng chung hình học + vật liệu, charge kẹp 0..1', () => {
    const a = createLongUyen();
    const b = createLongUyen(1.04);
    const meshes = (s: typeof a): THREE.Mesh[] => s.root.children as THREE.Mesh[];
    expect(meshes(a)).toHaveLength(5);
    meshes(a).forEach((m, i) => {
      expect(m.geometry).toBe(meshes(b)[i]!.geometry);
      expect(m.material).toBe(meshes(b)[i]!.material);
    });
    expect(b.info.len).toBeCloseTo(LONG_UYEN_LEN * 1.04, 5);
    a.setCharge(3);
    expect(a.charge).toBe(1);
    expect(meshes(a)[0]!.userData.luCharge).toBe(1);
    a.setCharge(Number.NaN);
    expect(a.charge).toBe(0);
    expect(longUyenOf(meshes(a)[2]!)).toBe(a);
    // clone được (userData không có tham chiếu vòng), bản clone không phải thanh có điều khiển
    const c = a.root.clone();
    expect(c.children).toHaveLength(5);
    expect(longUyenOf(c)).toBeNull();
    // tra vỏ: hào quang + hạt mờ dần rồi ẩn hẳn (không tốn draw call); rút ra thì hiện lại
    a.setDrawn(false);
    for (let i = 0; i < 20; i++) a.update(0.05);
    expect(meshes(a)[3]!.visible).toBe(false);
    expect(meshes(a)[4]!.visible).toBe(false);
    a.setDrawn(true);
    a.update(0.05);
    expect(meshes(a)[3]!.visible).toBe(true);
  });

  it('phong cách: 4 khóa khớp cờ URL, Thủy Mặc mặc định, đổi được', () => {
    expect([...LONG_UYEN_STYLE_KEYS]).toEqual([...SWORD_STYLE_FLAGS]);
    expect(getLongUyenStyle()).toBe('thuymac');
    expect(LONG_UYEN_STYLES.thuymac.light).toBe(true);
    setLongUyenStyle('uminh');
    expect(getLongUyenStyle()).toBe('uminh');
    setLongUyenStyle('thuymac');
  });

  it('phong cách chỉ áp cho kiếm của mình: kiếm người khác (đối thủ Luận Đạo) luôn thuymac', () => {
    const mine = createLongUyen(1);
    const other = createLongUyen(1);
    mine.setOwn(true);
    setLongUyenStyle('uminh');
    expect(mine.style).toBe('uminh');
    expect(other.style).toBe('thuymac');
    expect(mine.root.children.every((c) => c.userData.luOwn === 1)).toBe(true);
    expect(other.root.children.every((c) => c.userData.luOwn === 0)).toBe(true);
    setLongUyenStyle('thuymac');
    mine.dispose();
    other.dispose();
  });

  it('atlas thủ tục: phù văn (R), thái cực âm (G) chiếm ~nửa đĩa, viền kim (B)', () => {
    const d = longUyenTexture().image.data as Uint8Array;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i]! > 128 ? 1 : 0;
      g += d[i + 1]! > 128 ? 1 : 0;
      b += d[i + 2]! > 128 ? 1 : 0;
    }
    const n = d.length / 4;
    expect(r / n).toBeGreaterThan(0.03);
    expect(r / n).toBeLessThan(0.4);
    const disc = Math.PI * 0.86 * 0.86 * 0.25; // diện tích đĩa thái cực / diện tích ô
    expect(g / n).toBeGreaterThan(disc * 0.4);
    expect(g / n).toBeLessThan(disc * 0.6);
    expect(b / n).toBeGreaterThan(0.05);
  });
});
