import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { patchRenderObjectTracking, releaseRenderObjects } from './renderObjectRelease';

type Shared = { usedTimes: number; vertexProgram: { usedTimes: number }; fragmentProgram: { usedTimes: number } };
type Ro = { object: object; onDispose: (() => void) | null; dispose(): void };

/**
 * Renderer giả theo hợp đồng của three r178: `_objects.createRenderObject(nodes, geometries, renderer, object, …)`, `_objects.nodes`
 * và `_objects.pipelines` là DataMap theo render object. Shader và pipeline dùng chung theo "loại" (ở three là cache key của
 * material), đếm lượt dùng; về 0 thì hủy và lần sau phải dựng lại (như `Nodes.delete` / `Pipelines.delete`).
 */
function fakeRenderer() {
  const log = { disposed: 0, cleaned: 0, shaderBuilds: 0, pipelineBuilds: 0 };
  const states = new Map<string, { usedTimes: number }>();
  const pipes = new Map<string, Shared>();
  const data = new Map<object, { kind: string; nodeBuilderState: { usedTimes: number }; pipeline: Shared }>();
  const objects = {
    nodes: { get: (ro: object) => data.get(ro) ?? {} },
    pipelines: { get: (ro: object) => data.get(ro) ?? {} },
    createRenderObject(_nodes: unknown, _geometries: unknown, _renderer: unknown, object: object): Ro {
      const ro: Ro = {
        object,
        onDispose: null,
        dispose() {
          log.disposed++;
          this.onDispose?.();
        },
      };
      ro.onDispose = () => {
        log.cleaned++;
        const d = data.get(ro);
        if (!d) return;
        if (--d.nodeBuilderState.usedTimes === 0) states.delete(d.kind);
        if (--d.pipeline.usedTimes === 0) pipes.delete(d.kind);
        d.pipeline.vertexProgram.usedTimes--;
        d.pipeline.fragmentProgram.usedTimes--;
        data.delete(ro);
      };
      return ro;
    },
  };
  const renderer = { _objects: objects } as unknown as THREE.WebGPURenderer;
  /** Vẽ `o` lần đầu: tạo render object rồi dựng (hoặc dùng lại) shader + pipeline của loại `kind`. `build = false`: chưa kịp dựng shader. */
  const draw = (o: THREE.Object3D, kind = 'soi', build = true): Ro => {
    const ro = (objects.createRenderObject as (...a: unknown[]) => Ro)(null, null, renderer, o);
    if (!build) return ro;
    let st = states.get(kind);
    if (!st) {
      st = { usedTimes: 0 };
      states.set(kind, st);
      log.shaderBuilds++;
    }
    let pl = pipes.get(kind);
    if (!pl) {
      pl = { usedTimes: 0, vertexProgram: { usedTimes: 0 }, fragmentProgram: { usedTimes: 0 } };
      pipes.set(kind, pl);
      log.pipelineBuilds++;
    }
    st.usedTimes++;
    pl.usedTimes++;
    pl.vertexProgram.usedTimes++;
    pl.fragmentProgram.usedTimes++;
    data.set(ro, { kind, nodeBuilderState: st, pipeline: pl });
    return ro;
  };
  return { renderer, log, draw, states, pipes };
}

function model(): { root: THREE.Group; meshes: THREE.Mesh[] } {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  const a = new THREE.Mesh();
  const b = new THREE.Mesh();
  rig.add(a);
  root.add(rig, b);
  return { root, meshes: [a, b] };
}

describe('renderObjectRelease', () => {
  it('giải phóng mọi render object của mô hình bị hủy, kể cả nhiều pass cho một mesh', () => {
    const { renderer, log, draw } = fakeRenderer();
    patchRenderObjectTracking(renderer);
    const m = model();
    draw(m.meshes[0]!);
    draw(m.meshes[0]!); // pass thứ hai (vd. bóng)
    draw(m.meshes[1]!);
    expect(releaseRenderObjects(m.root)).toBe(3);
    expect(log.disposed).toBe(3);
    expect(log.cleaned).toBe(3); // onDispose gốc của three vẫn chạy
    expect(releaseRenderObjects(m.root)).toBe(0); // gọi lại không dispose hai lần
  });

  it('không đụng render object của mô hình khác', () => {
    const { renderer, log, draw } = fakeRenderer();
    patchRenderObjectTracking(renderer);
    const dead = model();
    const alive = model();
    draw(dead.meshes[0]!);
    draw(alive.meshes[0]!);
    expect(releaseRenderObjects(dead.root)).toBe(1);
    expect(log.disposed).toBe(1);
    expect(releaseRenderObjects(alive.root)).toBe(1);
  });

  it('ghim shader và pipeline: con cuối cùng của một loại chết thì đợt sau KHÔNG phải dựng lại', () => {
    const { renderer, log, draw, states, pipes } = fakeRenderer();
    patchRenderObjectTracking(renderer);
    for (let wave = 0; wave < 5; wave++) {
      const m = model();
      draw(m.meshes[0]!, 'soi');
      draw(m.meshes[1]!, 'soi');
      expect(releaseRenderObjects(m.root)).toBe(2); // cả đợt chết hết
    }
    expect(log.shaderBuilds).toBe(1);
    expect(log.pipelineBuilds).toBe(1);
    // chỉ còn đúng một lượt dùng giữ chỗ, không cộng dồn theo số đợt
    expect(states.get('soi')!.usedTimes).toBe(1);
    expect(pipes.get('soi')!.usedTimes).toBe(1);
    expect(pipes.get('soi')!.vertexProgram.usedTimes).toBe(1);
    expect(pipes.get('soi')!.fragmentProgram.usedTimes).toBe(1);
  });

  it('không ghim thì bộ đệm bị hủy và dựng lại mỗi đợt (đối chứng cho test trên)', () => {
    const { log, draw } = fakeRenderer(); // KHÔNG vá: tự dispose như three làm khi material dispose
    for (let wave = 0; wave < 3; wave++) draw(model().meshes[0]!, 'soi').dispose();
    expect(log.shaderBuilds).toBe(3);
    expect(log.pipelineBuilds).toBe(3);
  });

  it('render object chưa dựng shader thì không dispose (three sẽ lỗi), vẫn nằm trong sổ cho lần sau', () => {
    const { renderer, log, draw } = fakeRenderer();
    patchRenderObjectTracking(renderer);
    const m = model();
    draw(m.meshes[0]!, 'soi', false);
    expect(releaseRenderObjects(m.root)).toBe(0);
    expect(log.disposed).toBe(0);
  });

  it('render object three tự dispose (đổi cache key, material dispose) được gỡ khỏi sổ', () => {
    const { renderer, log, draw } = fakeRenderer();
    patchRenderObjectTracking(renderer);
    const m = model();
    const keep = model();
    draw(keep.meshes[0]!); // giữ một lượt dùng để bộ đệm không về 0 khi tự dispose
    const ro = draw(m.meshes[0]!);
    ro.dispose();
    expect(log.disposed).toBe(1);
    expect(releaseRenderObjects(m.root)).toBe(0);
    expect(log.disposed).toBe(1);
  });

  it('vá hai lần không bọc hai lần; renderer chưa vá thì release không làm gì', () => {
    const { renderer, log, draw } = fakeRenderer();
    const m = model();
    draw(m.meshes[0]!);
    expect(releaseRenderObjects(m.root)).toBe(0);
    patchRenderObjectTracking(renderer);
    patchRenderObjectTracking(renderer);
    draw(m.meshes[1]!);
    expect(releaseRenderObjects(m.root)).toBe(1);
    expect(log.cleaned).toBe(1);
    patchRenderObjectTracking({} as unknown as THREE.WebGPURenderer); // không có _objects: bỏ qua, không lỗi
  });
});
