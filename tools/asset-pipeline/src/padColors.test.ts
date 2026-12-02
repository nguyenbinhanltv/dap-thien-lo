import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { padVertexColors } from './optimize';

describe('padVertexColors', () => {
  it('màu đỉnh VEC3 thành VEC4 alpha 1 (WebGPU không có unorm8x3 sau quantize)', () => {
    const doc = new Document();
    const buf = doc.createBuffer();
    const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buf);
    const col = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9])).setBuffer(buf);
    const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('COLOR_0', col);
    doc.createMesh().addPrimitive(prim);
    expect(padVertexColors(doc)).toBe(1);
    const out = prim.getAttribute('COLOR_0')!;
    expect(out.getType()).toBe('VEC4');
    expect(Array.from(out.getElement(1, []))).toEqual([0.4, 0.5, 0.6, 1].map((v) => Math.fround(v)));
    expect(padVertexColors(doc)).toBe(0);
  });
});
