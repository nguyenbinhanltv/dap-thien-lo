// Đo giãn/nén cạnh tam giác của nhân vật người chơi (lưới LOD0, đã skin trên CPU) so với tư thế bind, theo từng khung của từng clip trong thư viện clip cùng giới.
//   pnpm --filter @dtl/asset-pipeline exec tsx src/chr-stretch.ts [--g kiem_tu_nam,kiem_tu_nu,lam_thon] [--frames 24]
// Đọc `assets/build/raw/chr_<g>.glb` + `anim_<g>.glb` (sau `pnpm chr:build`). Mỗi clip in tỉ lệ cạnh min/max, phân vị 99,5% và cặp xương tệ nhất.
// Số đo tham khảo (không có tiêu chí đạt/trượt): A-pose bind vs thế đứng dang chân/giơ tay của clip Tripo luôn kéo giãn vùng nách, háng, khuỷu, nên p0,5%/p99,5%
// chỉ để so các lần dựng lại với nhau và với lỗi nhìn thấy (xé, lõm). `REST=1` đo ở tư thế bind (phải ra 1,00: kiểm công thức skin).
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { ROOT } from './config.js';
import { type Q, type V, forward, qslerp, vlerp } from './chr-math.js';

interface Pose {
  q: Q[];
  hip: V;
}

function sample(anim: import('@gltf-transform/core').Animation, names: string[], restQ: Q[], restHip: V, t: number): Pose {
  const q = restQ.map((x) => x) as Q[];
  let hip = restHip;
  for (const ch of anim.listChannels()) {
    const j = names.indexOf(ch.getTargetNode()!.getName());
    if (j < 0) continue;
    const s = ch.getSampler()!;
    const inp = s.getInput()!.getArray()!;
    const out = s.getOutput()!.getArray()!;
    let i = 0;
    while (i < inp.length - 2 && inp[i + 1]! <= t) i++;
    const k = Math.min(i + 1, inp.length - 1);
    const f = inp[k]! > inp[i]! ? Math.min(1, Math.max(0, (t - inp[i]!) / (inp[k]! - inp[i]!))) : 0;
    if (ch.getTargetPath() === 'rotation')
      q[j] = qslerp(Array.from(out.slice(i * 4, i * 4 + 4)) as Q, Array.from(out.slice(k * 4, k * 4 + 4)) as Q, f);
    else if (ch.getTargetPath() === 'translation') hip = vlerp(Array.from(out.slice(i * 3, i * 3 + 3)) as V, Array.from(out.slice(k * 3, k * 3 + 3)) as V, f);
  }
  return { q, hip };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const opt = (n: string, d: string) => (args.includes(n) ? args[args.indexOf(n) + 1]! : d);
  const frames = Number(opt('--frames', '24'));
  const raw = path.join(ROOT, 'assets/build/raw');
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  for (const g of opt('--g', 'kiem_tu_nam,kiem_tu_nu').split(',')) {
    const model = await io.read(path.join(raw, `chr_${g}.glb`));
    const lib = await io.read(path.join(raw, `anim_${g}.glb`));
    const skin = model.getRoot().listSkins()[0]!;
    const joints = skin.listJoints();
    const idx = new Map(joints.map((j, i) => [j, i]));
    const names = joints.map((j) => j.getName());
    const rig = {
      names,
      parent: joints.map((j) => idx.get(j.getParentNode() as never) ?? -1),
      q: joints.map((j) => j.getRotation() as Q),
      t: joints.map((j) => j.getTranslation() as V),
    };
    const hipI = names.indexOf('Hip');
    const ibm = skin.getInverseBindMatrices()!.getArray()!;
    const prim = model.getRoot().listMeshes()[0]!.listPrimitives()[0]!;
    const pos = prim.getAttribute('POSITION')!.getArray()!;
    const jt = prim.getAttribute('JOINTS_0')!.getArray()!;
    const wt = prim.getAttribute('WEIGHTS_0')!.getArray()!;
    const idxArr = prim.getIndices()!.getArray()!;
    const nv = pos.length / 3;
    // cạnh: lấy mẫu ≤ 60k cạnh duy nhất theo tam giác
    const edges: Array<[number, number]> = [];
    const seen = new Set<number>();
    const stride = Math.max(1, Math.floor(idxArr.length / 3 / 20000));
    for (let t = 0; t < idxArr.length / 3; t += stride)
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const u = idxArr[t * 3 + a]!;
        const v = idxArr[t * 3 + b]!;
        const key = Math.min(u, v) * nv + Math.max(u, v);
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([u, v]);
        }
      }
    const rest = edges.map(([u, v]) => Math.hypot(pos[u * 3]! - pos[v * 3]!, pos[u * 3 + 1]! - pos[v * 3 + 1]!, pos[u * 3 + 2]! - pos[v * 3 + 2]!));
    const vtx = new Float32Array(nv * 3);
    console.log(`== ${g}: ${nv} đỉnh, ${edges.length} cạnh`);
    for (const anim of lib.getRoot().listAnimations()) {
      let D = 0;
      for (const s of anim.listSamplers()) D = Math.max(D, s.getInput()!.getMax([])[0]!);
      let mn = 9;
      let mx = 0;
      const ratios: number[] = [];
      for (let f = 0; f < frames; f++) {
        const p = process.env.REST ? { q: rig.q, hip: rig.t[hipI]! } : sample(anim, names, rig.q, rig.t[hipI]!, (D * f) / frames);
        const t = rig.t.map((x) => x) as V[];
        t[hipI] = p.hip;
        const { Wq, Wp } = forward(rig, p.q, t);
        // ma trận xương = [R | p] · IBM (cột-chính)
        const m = new Float32Array(joints.length * 12);
        for (let b = 0; b < joints.length; b++) {
          const [x, y, z, w] = Wq[b]!;
          const R = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
          const P = Wp[b]!;
          const I = ibm.subarray(b * 16, b * 16 + 16);
          // out = R · I3x3 (cột c), + R · I.t + P
          for (let c = 0; c < 3; c++) {
            m[b * 12 + c * 3] = R[0]! * I[c * 4]! + R[3]! * I[c * 4 + 1]! + R[6]! * I[c * 4 + 2]!;
            m[b * 12 + c * 3 + 1] = R[1]! * I[c * 4]! + R[4]! * I[c * 4 + 1]! + R[7]! * I[c * 4 + 2]!;
            m[b * 12 + c * 3 + 2] = R[2]! * I[c * 4]! + R[5]! * I[c * 4 + 1]! + R[8]! * I[c * 4 + 2]!;
          }
          m[b * 12 + 9] = R[0]! * I[12]! + R[3]! * I[13]! + R[6]! * I[14]! + P[0];
          m[b * 12 + 10] = R[1]! * I[12]! + R[4]! * I[13]! + R[7]! * I[14]! + P[1];
          m[b * 12 + 11] = R[2]! * I[12]! + R[5]! * I[13]! + R[8]! * I[14]! + P[2];
        }
        for (let v = 0; v < nv; v++) {
          let ox = 0;
          let oy = 0;
          let oz = 0;
          const px = pos[v * 3]!;
          const py = pos[v * 3 + 1]!;
          const pz = pos[v * 3 + 2]!;
          for (let k = 0; k < 4; k++) {
            const w = wt[v * 4 + k]!;
            if (w <= 0) continue;
            const b = jt[v * 4 + k]! * 12;
            ox += w * (m[b]! * px + m[b + 3]! * py + m[b + 6]! * pz + m[b + 9]!);
            oy += w * (m[b + 1]! * px + m[b + 4]! * py + m[b + 7]! * pz + m[b + 10]!);
            oz += w * (m[b + 2]! * px + m[b + 5]! * py + m[b + 8]! * pz + m[b + 11]!);
          }
          vtx[v * 3] = ox;
          vtx[v * 3 + 1] = oy;
          vtx[v * 3 + 2] = oz;
        }
        edges.forEach(([u, v], e) => {
          const r = Math.hypot(vtx[u * 3]! - vtx[v * 3]!, vtx[u * 3 + 1]! - vtx[v * 3 + 1]!, vtx[u * 3 + 2]! - vtx[v * 3 + 2]!) / Math.max(1e-6, rest[e]!);
          ratios.push(r);
          mn = Math.min(mn, r);
          mx = Math.max(mx, r);
        });
      }
      ratios.sort((a, b) => a - b);
      const lo = ratios[Math.floor(ratios.length * 0.005)]!;
      const hi = ratios[Math.floor(ratios.length * 0.995)]!;
      console.log(`${anim.getName().padEnd(12)} min ${mn.toFixed(2)} max ${mx.toFixed(2)}  p0,5% ${lo.toFixed(2)}  p99,5% ${hi.toFixed(2)}`);
    }
  }
}

await main();
