import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import {
  Breakables,
  BREAK_KINDS,
  breakableTriangles,
  SHARD_LIFE,
  brokenBy,
  spawnShard,
  stepShard,
  type BreakableSpec,
} from './breakables';

const specs: BreakableSpec[] = [
  { id: 'a', kind: 'jar', x: 0, z: 0, yaw: 0 },
  { id: 'b', kind: 'dummy', x: 10, z: 0, yaw: 0 },
  { id: 'c', kind: 'stake', x: 0, z: 10, yaw: 0 },
];

/** Bố cục thử (bố cục Lạc Kiếm Tông của Vân Lam đã gỡ ở X5b). */
const LIST: BreakableSpec[] = [
  { id: 'j1', kind: 'jar', x: 2052, z: 2092, yaw: 0.4 },
  { id: 'j2', kind: 'jar', x: 2053, z: 2093, yaw: 1.9 },
  { id: 'd1', kind: 'dummy', x: 2044, z: 2092, yaw: 0.6 },
  { id: 's1', kind: 'stake', x: 2046, z: 2094, yaw: 0 },
  { id: 'r1', kind: 'rock', x: 2060, z: 2100, yaw: 0.5 },
  { id: 'r2', kind: 'rock', x: 2070, z: 2110, yaw: 2.2 },
];

describe('vật thể vỡ: chọn vật bị đòn', () => {
  it('đòn nhẹ không làm vỡ, từ vừa trở lên thì vỡ vật trong tầm (bán kính đòn + thân)', () => {
    expect(brokenBy(specs, [true, true, true], 0, 0, 1.5, 'light')).toEqual([]);
    expect(brokenBy(specs, [true, true, true], 0, 0, 1.5, 'medium')).toEqual([0]);
    expect(brokenBy(specs, [true, true, true], 9, 0, 1.5, 'heavy')).toEqual([1]);
  });
  it('xa quá tầm thì không vỡ; vật đã vỡ không vỡ lại; một đòn rộng vỡ nhiều vật', () => {
    expect(brokenBy(specs, [true, true, true], 4, 4, 1.5, 'finisher')).toEqual([]);
    expect(brokenBy(specs, [false, true, true], 0, 0, 1.5, 'finisher')).toEqual([]);
    expect(brokenBy(specs, [true, true, true], 5, 5, 8, 'finisher')).toEqual([0, 1, 2]);
  });
  it('mọi loại cần tối thiểu cấp vừa (đề: vỡ khi trúng chiêu cấp vừa trở lên)', () => {
    for (const k of Object.values(BREAK_KINDS)) expect(k.minTier).toBe('medium');
  });
});

describe('mảnh vỡ', () => {
  const rnd = (() => {
    let t = 7;
    return () => ((t = (t * 9301 + 49297) % 233280) / 233280) as number;
  })();
  it('bay lên rồi rơi, nảy trên đất, không chìm xuống đất và hết đời sau ~1,3 s', () => {
    const s = spawnShard(0, 0.5, 0, 1, 0, '#fff', rnd);
    let maxY = s.y;
    for (let i = 0; i < 120; i++) {
      stepShard(s, 1 / 60, 0);
      maxY = Math.max(maxY, s.y);
      expect(s.y).toBeGreaterThanOrEqual(0 + s.size * 0.5 - 1e-9);
    }
    expect(maxY).toBeGreaterThan(0.8);
    expect(s.life).toBeLessThan(0);
    expect(SHARD_LIFE).toBeLessThan(2);
  });
  it('tản theo hướng đòn', () => {
    let sx = 0;
    for (let i = 0; i < 50; i++) sx += spawnShard(0, 0, 0, 1, 0, '#fff', rnd).vx;
    expect(sx / 50).toBeGreaterThan(1);
  });
});

describe('vật vỡ: chi phí vẽ (đếm offline, tất định)', () => {
  it('vò/bia/cọc chỉ tốn ≤ 3 draw call (mỗi loại một InstancedMesh; đá dùng mesh kit) và ≤ 12k tam giác', () => {
    const list = LIST;
    const b = new Breakables(list);
    const kinds = new Set(list.filter((s) => s.kind !== 'rock').map((s) => s.kind)); // đá dùng mesh đá của kit (không thêm draw call)
    expect(b.meshCount).toBe(kinds.size);
    expect(b.meshCount).toBeLessThanOrEqual(3);
    let tris = 0;
    for (const k of list) if (k.kind !== 'rock') tris += breakableTriangles(k.kind);
    console.log(`breakables: ${b.meshCount} draw, ${tris} tam giác, ${list.length} vật`);
    expect(tris).toBeLessThanOrEqual(12000);
    b.dispose();
  });
  it('vỡ rồi mọc lại vẫn đúng số lượng, không thêm mesh', () => {
    const list = LIST;
    const b = new Breakables(list);
    const n = b.meshCount;
    const first = list.find((s) => s.kind === 'jar')!;
    expect(b.hit(first.x, first.z, 1, 'heavy')).toBeGreaterThan(0);
    b.update(BREAK_KINDS.jar.respawn + 1);
    expect(b.aliveCount).toBe(list.length);
    expect(b.meshCount).toBe(n);
    b.dispose();
  });
  it('đá vỡ dùng mesh kit: chưa gắn thì không vỡ; gắn rồi vỡ → ẩn ô, mọc lại → khôi phục', () => {
    const list = LIST;
    const rock = list.find((s) => s.kind === 'rock')!;
    const b = new Breakables(list);
    expect(b.hit(rock.x, rock.z, 1, 'heavy')).toBe(0);
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 3);
    const base = new THREE.Matrix4().compose(new THREE.Vector3(5, 2, 7), new THREE.Quaternion(), new THREE.Vector3(2, 2, 2));
    mesh.setMatrixAt(1, base);
    b.attachExternal(rock.id, [mesh], 1);
    expect(b.rocksAttached).toBe(1);
    expect(b.hit(rock.x, rock.z, 1, 'heavy')).toBe(1);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(1, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).x).toBeLessThan(0.01);
    b.update(BREAK_KINDS.rock.respawn + 1);
    b.update(1);
    mesh.getMatrixAt(1, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).x).toBeCloseTo(2, 3);
    expect(new THREE.Vector3().setFromMatrixPosition(m).toArray()).toEqual([5, 2, 7]);
    b.dispose();
  });
  it('loại chỉ có 1 vật vẫn dùng InstancedMesh ≥ 2 ô (WebGPU không vẽ 1 instance), ô thừa co về 0', () => {
    const b = new Breakables([{ id: 'one', kind: 'dummy', x: 2048, z: 2048, yaw: 0 }]);
    const mesh = b.group.children.find((c) => c.name === 'breakables-dummy') as THREE.InstancedMesh;
    expect(mesh.count).toBeGreaterThanOrEqual(2);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(1, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).x).toBeLessThan(0.01);
    mesh.getMatrixAt(0, m);
    expect(new THREE.Vector3().setFromMatrixScale(m).x).toBeCloseTo(1, 5);
    b.dispose();
  });
});
