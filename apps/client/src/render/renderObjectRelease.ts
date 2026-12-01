import type * as THREE from 'three/webgpu';

/**
 * Vá rò bộ nhớ của three r178 (`WebGPURenderer`) với mô hình NHÂN BẢN dùng chung geometry/material.
 *
 * Mỗi mesh được vẽ có một `RenderObject`; nó chỉ được giải phóng khi material hoặc geometry của mesh bắn sự kiện `dispose`
 * (`RenderObject` gắn listener lên cả hai). Quái và nhân vật của game là bản sao (`SkeletonUtils.clone`) dùng chung
 * geometry/material với bản gốc trong `AssetCache`, nên hai sự kiện đó không bao giờ bắn khi một con quái bị hủy. Hệ quả:
 * mảng listener của material/geometry dùng chung giữ `RenderObject`, và `Nodes.nodeBuilderCache` giữ trạng thái shader có
 * `SkinningNode` trỏ tới mesh, skeleton và cả cây xương của MỌI bản sao đã hủy. Sân khấu idle sinh quái liên tục: đo được
 * heap sau GC tăng khoảng 4,3 MB/phút (treo máy 8 giờ ≈ 2 GB).
 *
 * Cách vá: nhớ `RenderObject` theo vật thể lúc renderer tạo nó, và cho mã hủy mô hình gọi `releaseRenderObjects(root)`.
 * `RenderObject.dispose()` của three tự gỡ listener và xóa mục trong pipelines/bindings/nodes/chainMap.
 *
 * GHIM shader và pipeline: three đếm số render object dùng mỗi `nodeBuilderState` / pipeline / program và hủy chúng khi về 0.
 * Con quái cuối cùng của một loại chết thì bộ đếm về 0, đợt sau phải dựng lại shader + pipeline (đo được: số khung trên 25 ms
 * trong 2 phút tăng từ 4 lên 69). Vì vậy trước khi giải phóng, mỗi trạng thái shader và pipeline được cộng thêm một lượt dùng
 * (một lần duy nhất): bộ đệm dùng chung giữ nguyên như trước khi vá (số lượng có trần theo số loại vật liệu), chỉ phần theo
 * từng bản sao được giải phóng.
 */

type Counted = { usedTimes: number };
type PipelineLike = Counted & { vertexProgram?: Counted; fragmentProgram?: Counted };
type DataMapLike<T> = { get(ro: RenderObjectLike): T };
type RenderObjectLike = { object: object; onDispose: (() => void) | null; dispose(): void };
type RenderObjectsLike = {
  createRenderObject(...args: unknown[]): RenderObjectLike;
  nodes?: DataMapLike<{ nodeBuilderState?: Counted }>;
  pipelines?: DataMapLike<{ pipeline?: PipelineLike }>;
  __dtlTrack?: boolean;
};
type RendererInternals = { _objects?: RenderObjectsLike | null };

/** Vật thể → các render object đang sống của nó (một cho mỗi tổ hợp material/pass/context). Khóa yếu: không tự giữ vật thể. */
const byObject = new WeakMap<object, Set<RenderObjectLike>>();
/** Render object → bộ quản lý đã tạo ra nó (để tới được `nodes`/`pipelines` lúc ghim). */
const ownerOf = new WeakMap<RenderObjectLike, RenderObjectsLike>();
/** Trạng thái shader / pipeline đã được cộng lượt dùng giữ chỗ. */
const pinned = new WeakSet<object>();

/**
 * Cộng một lượt dùng giữ chỗ cho shader và pipeline của `ro` (mỗi cái một lần). Trả false nếu `ro` chưa từng dựng shader:
 * khi đó `dispose()` của three sẽ lỗi (`Nodes.delete` đọc `nodeBuilderState.usedTimes`), nên không được dispose nó.
 */
function pinShared(ro: RenderObjectLike): boolean {
  const owner = ownerOf.get(ro);
  const state = owner?.nodes?.get(ro).nodeBuilderState;
  if (!state) return false;
  if (!pinned.has(state)) {
    state.usedTimes++;
    pinned.add(state);
  }
  const pipeline = owner?.pipelines?.get(ro).pipeline;
  if (pipeline && !pinned.has(pipeline)) {
    pipeline.usedTimes++;
    if (pipeline.vertexProgram) pipeline.vertexProgram.usedTimes++;
    if (pipeline.fragmentProgram) pipeline.fragmentProgram.usedTimes++;
    pinned.add(pipeline);
  }
  return true;
}

/** Gọi một lần sau `renderer.init()`. An toàn khi gọi lại (không bọc hai lần). */
export function patchRenderObjectTracking(renderer: THREE.WebGPURenderer): void {
  const objects = (renderer as unknown as RendererInternals)._objects;
  if (!objects || typeof objects.createRenderObject !== 'function' || objects.__dtlTrack) return;
  const base = objects.createRenderObject.bind(objects);
  objects.createRenderObject = (...args: unknown[]) => {
    const ro = base(...args);
    ownerOf.set(ro, objects);
    let set = byObject.get(ro.object);
    if (!set) byObject.set(ro.object, (set = new Set()));
    set.add(ro);
    // three tự dispose render object ở vài đường khác (đổi cache key, material dispose): gỡ khỏi sổ theo cùng lúc
    const onDispose = ro.onDispose;
    const owner = set;
    ro.onDispose = () => {
      owner.delete(ro);
      onDispose?.();
    };
    return ro;
  };
  objects.__dtlTrack = true;
}

/**
 * Giải phóng mọi render object của `root` và con cháu. Gọi khi HỦY một mô hình nhân bản (không gọi khi chỉ tạm ẩn hay đổi cha:
 * render object sẽ phải dựng lại ở lần vẽ kế). Trả số render object đã giải phóng. Renderer chưa được vá thì không làm gì.
 */
export function releaseRenderObjects(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const set = byObject.get(o);
    if (!set) return;
    for (const ro of [...set]) {
      if (!pinShared(ro)) continue; // chưa dựng shader: chưa giữ gì đáng kể, và dispose của three sẽ lỗi
      ro.dispose();
      n++;
    }
    if (set.size === 0) byObject.delete(o);
  });
  return n;
}
