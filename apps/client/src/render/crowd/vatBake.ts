// Biển Quái H0 (spike): nướng clip của một lưới có xương thành texture hoạt ảnh đỉnh (VAT) NGAY LÚC TẢI, bằng CPU.
// Không thêm file asset, không đụng R2: đầu vào là cảnh GLB + clip đã nạp của quái đang có. Skinning tự tính (ma trận xương của three
// sau `skeleton.update()`), kết quả ở không gian của gốc model (đã gồm ma trận giải lượng tử của node lưới).
// Vị trí: RGBA16F (nửa float, đọc được ở vertex shader trên cả WebGPU lẫn WebGL2); pháp tuyến: RGBA8.
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { VAT_MAX_WIDTH, vatBytes, vatFrameTime, vatLayout, type VatLayout } from './vatLayout';

export interface VatBakeClip {
  name: string;
  clip: THREE.AnimationClip;
  loop: boolean;
}

export interface VatBakeIn {
  /** Gốc model (cảnh GLB). Được SAO CHÉP để nướng; bản gốc (dùng chung qua AssetCache) không đổi tư thế. */
  root: THREE.Object3D;
  /** Chọn lưới cần nướng trong bản sao (vd. theo `userData.lod`). */
  pick: (m: THREE.SkinnedMesh) => boolean;
  clips: readonly VatBakeClip[];
  /** Số khung nướng mỗi giây (mặc định 30). */
  fps?: number;
  /** Nướng cả pháp tuyến (mặc định có). */
  normals?: boolean;
  maxWidth?: number;
}

export interface Vat {
  layout: VatLayout;
  pos: THREE.DataTexture;
  nrm: THREE.DataTexture | null;
  /** Hình học nguồn của lưới đã nướng (uv, index; KHÔNG thuộc về VAT, đừng dispose). */
  geometry: THREE.BufferGeometry;
  /** Số tam giác của lưới. */
  triangles: number;
  /** Bộ nhớ GPU của hai texture (byte). */
  bytes: number;
  /** Thời gian nướng (ms, CPU chính). */
  bakeMs: number;
  /** Chiều cao lớn nhất và bán kính ngang lớn nhất qua mọi khung (đơn vị model). */
  height: number;
  radius: number;
  dispose(): void;
}

const _m = new THREE.Matrix4();
const _pre = new THREE.Matrix4();

/** Nướng VAT. Ném lỗi khi không tìm thấy lưới có xương hoặc không có clip. */
export function bakeVat(o: VatBakeIn): Vat {
  const t0 = performance.now();
  const fps = o.fps ?? 30;
  const withN = o.normals ?? true;
  if (!o.clips.length) throw new Error('bakeVat: không có clip');
  const root = cloneSkinned(o.root);
  let mesh: THREE.SkinnedMesh | null = null;
  root.traverse((x) => {
    const s = x as THREE.SkinnedMesh;
    if (!mesh && s.isSkinnedMesh && o.pick(s)) mesh = s;
  });
  if (!mesh) throw new Error('bakeVat: không thấy lưới có xương');
  const sm = mesh as THREE.SkinnedMesh;
  const geo = sm.geometry;
  const aP = geo.getAttribute('position');
  const aN = geo.getAttribute('normal');
  const aI = geo.getAttribute('skinIndex');
  const aW = geo.getAttribute('skinWeight');
  const V = aP.count;
  const layout = vatLayout(
    V,
    o.clips.map((c) => ({ name: c.name, duration: c.clip.duration, loop: c.loop })),
    fps,
    o.maxWidth ?? VAT_MAX_WIDTH,
  );

  // dữ liệu đỉnh gốc ra mảng phẳng một lần (getX giải chuẩn hóa thuộc tính lượng tử của meshopt)
  const P = new Float32Array(V * 3);
  const N = new Float32Array(V * 3);
  const J = new Uint16Array(V * 4);
  const W = new Float32Array(V * 4);
  for (let i = 0; i < V; i++) {
    P[i * 3] = aP.getX(i);
    P[i * 3 + 1] = aP.getY(i);
    P[i * 3 + 2] = aP.getZ(i);
    if (aN) {
      N[i * 3] = aN.getX(i);
      N[i * 3 + 1] = aN.getY(i);
      N[i * 3 + 2] = aN.getZ(i);
    }
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      J[i * 4 + k] = aI.getComponent(i, k);
      const w = aW.getComponent(i, k);
      W[i * 4 + k] = w;
      sum += w;
    }
    if (sum > 0) for (let k = 0; k < 4; k++) W[i * 4 + k] = W[i * 4 + k]! / sum;
  }

  const texels = layout.width * layout.height;
  const pos = new Uint16Array(texels * 4);
  const nrm = withN ? new Uint8Array(texels * 4) : null;
  const bones = sm.skeleton.bones.length;
  const B = new Float32Array(bones * 16);
  const mixer = new THREE.AnimationMixer(root);
  const half = THREE.DataUtils.toHalfFloat;
  let height = 0;
  let radius2 = 0;

  for (let ci = 0; ci < o.clips.length; ci++) {
    const lc = layout.clips[ci]!;
    const action = mixer.clipAction(o.clips[ci]!.clip);
    action.play();
    for (let f = 0; f < lc.frames; f++) {
      mixer.setTime(vatFrameTime(lc, f, fps));
      root.updateMatrixWorld(true);
      sm.skeleton.update();
      // M_j = meshWorld × bindInv × boneMatrix_j × bind (bindMode 'attached': meshWorld × bindInv = đơn vị)
      _pre.multiplyMatrices(sm.matrixWorld, sm.bindMatrixInverse);
      const bm = sm.skeleton.boneMatrices!;
      for (let j = 0; j < bones; j++) {
        _m.fromArray(bm, j * 16).premultiply(_pre).multiply(sm.bindMatrix);
        _m.toArray(B, j * 16);
      }
      const base = (lc.first + f) * layout.rows * layout.width * 4;
      for (let i = 0; i < V; i++) {
        const px = P[i * 3]!;
        const py = P[i * 3 + 1]!;
        const pz = P[i * 3 + 2]!;
        const nx = N[i * 3]!;
        const ny = N[i * 3 + 1]!;
        const nz = N[i * 3 + 2]!;
        let x = 0;
        let y = 0;
        let z = 0;
        let ax = 0;
        let ay = 0;
        let az = 0;
        for (let k = 0; k < 4; k++) {
          const w = W[i * 4 + k]!;
          if (w === 0) continue;
          const b = J[i * 4 + k]! * 16;
          x += w * (B[b]! * px + B[b + 4]! * py + B[b + 8]! * pz + B[b + 12]!);
          y += w * (B[b + 1]! * px + B[b + 5]! * py + B[b + 9]! * pz + B[b + 13]!);
          z += w * (B[b + 2]! * px + B[b + 6]! * py + B[b + 10]! * pz + B[b + 14]!);
          if (nrm) {
            ax += w * (B[b]! * nx + B[b + 4]! * ny + B[b + 8]! * nz);
            ay += w * (B[b + 1]! * nx + B[b + 5]! * ny + B[b + 9]! * nz);
            az += w * (B[b + 2]! * nx + B[b + 6]! * ny + B[b + 10]! * nz);
          }
        }
        const t = base + i * 4;
        pos[t] = half(x);
        pos[t + 1] = half(y);
        pos[t + 2] = half(z);
        pos[t + 3] = 0x3c00; // 1.0
        if (y > height) height = y;
        const r2 = x * x + z * z;
        if (r2 > radius2) radius2 = r2;
        if (nrm) {
          const l = Math.hypot(ax, ay, az) || 1;
          nrm[t] = Math.round((ax / l) * 127.5 + 127.5);
          nrm[t + 1] = Math.round((ay / l) * 127.5 + 127.5);
          nrm[t + 2] = Math.round((az / l) * 127.5 + 127.5);
          nrm[t + 3] = 255;
        }
      }
    }
    action.stop();
    mixer.uncacheAction(o.clips[ci]!.clip);
  }
  mixer.uncacheRoot(root);
  sm.skeleton.dispose();

  const tex = (data: Uint16Array | Uint8Array, type: THREE.TextureDataType): THREE.DataTexture => {
    const t = new THREE.DataTexture(data, layout.width, layout.height, THREE.RGBAFormat, type);
    t.minFilter = THREE.NearestFilter;
    t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const posTex = tex(pos, THREE.HalfFloatType);
  const nrmTex = nrm ? tex(nrm, THREE.UnsignedByteType) : null;
  return {
    layout,
    pos: posTex,
    nrm: nrmTex,
    geometry: geo,
    triangles: (geo.index ? geo.index.count : V) / 3,
    bytes: vatBytes(layout, withN),
    bakeMs: performance.now() - t0,
    height,
    radius: Math.sqrt(radius2),
    dispose() {
      posTex.dispose();
      nrmTex?.dispose();
    },
  };
}
