import * as THREE from 'three/webgpu';
import { afterEach, describe, expect, it } from 'vitest';
import type { TuneRegistry } from '../../base/tune';
import { KIEM_TUNE, KiemFx } from './kiemFx';
import { knobNode, knobUniforms, resetKnobNodes } from './tuneNode';

/** Sổ giả tối thiểu: get/on (đủ cho knobNode). */
const fakeReg = (vals: Record<string, number>) => {
  const subs = new Set<(g: string, k: string) => void>();
  const reg = {
    groups: () => [],
    get: (_g: string, k: string) => vals[k]!,
    set: (g: string, k: string, v: number) => {
      vals[k] = v;
      for (const f of subs) f(g, k);
    },
    reset: () => {},
    isDirty: () => false,
    on: (f: (g: string, k: string) => void) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
  };
  return reg as unknown as TuneRegistry & { set(g: string, k: string, v: number): void };
};

type AnyNode = { isUniformNode?: boolean; name?: string; getChildren?: () => Iterable<AnyNode> };

/** Mọi uniform trong đồ thị vật liệu của KiemFx. */
function uniformNames(fx: KiemFx): string[] {
  const seen = new Set<object>();
  const names: string[] = [];
  const visit = (n: AnyNode): void => {
    if (seen.has(n)) return;
    seen.add(n);
    if (n.isUniformNode) names.push(n.name ?? '');
    for (const c of n.getChildren?.() ?? []) visit(c);
  };
  fx.group.traverse((o) => {
    const m = (o as THREE.Mesh).material as unknown as Record<string, AnyNode | null> | undefined;
    if (!m) return;
    for (const s of ['colorNode', 'opacityNode', 'positionNode']) if (m[s]) visit(m[s]!);
  });
  return names;
}

afterEach(() => resetKnobNodes());

describe('núm shader (tuneNode.ts, DV2-3b)', () => {
  it('không có sổ núm (bản build / ngoài phòng tập): trả đúng con số, không cấp uniform', () => {
    expect(knobNode('vfx.kiem', KIEM_TUNE, 'litBody', null)).toBe(0.55);
    expect(knobUniforms().size).toBe(0);
  });

  it('có sổ: một uniform dùng chung mỗi núm, theo sổ khi đổi', () => {
    const reg = fakeReg({ litBody: 0.55, capKnee: 1.18 });
    const a = knobNode('vfx.kiem', KIEM_TUNE, 'litBody', reg);
    const b = knobNode('vfx.kiem', KIEM_TUNE, 'litBody', reg);
    expect(typeof a).toBe('object');
    expect(a).toBe(b);
    expect((a as { value: number }).value).toBe(0.55);
    reg.set('vfx.kiem', 'litBody', 0.9);
    expect((a as { value: number }).value).toBe(0.9);
    // khóa khác của sổ không đụng uniform này
    reg.set('vfx.kiem', 'capKnee', 1.5);
    expect((a as { value: number }).value).toBe(0.9);
    expect((a as { name?: string }).name).toBe('dvKnob_vfx_kiem_litBody');
  });

  it('KiemFx dựng ngoài phòng tập: đồ thị không có uniform núm nào (hằng #C80 giữ nguyên là hằng)', () => {
    const names = uniformNames(new KiemFx());
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => n.startsWith('dvKnob_'))).toEqual([]);
    expect(KIEM_TUNE).toEqual({ litBody: 0.55, ringCore: 1.6, slashCore: 1.55, planeCore: 1.45, capKnee: 1.18, capSlope: 0.85 });
  });
});
