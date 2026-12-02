import * as THREE from 'three/webgpu';
import { abs, atan, attribute, cos, exp, float, max, mix, normalView, positionGeometry, positionViewDirection, pow, sin, smoothstep, step, time, uniform, uv, vec2, vec3 } from 'three/tsl';
import { vnoise, type N } from './common';

/**
 * Vạn Kiếm Quy Tông (tối thượng Kiếm tu), port demo "Vạn Kiếm Quy Tông — Thủy Mặc Tiên Kiếm" (`v_n_ki_m_quy_t_ng_th_y_m_c_ti_n_ki_m_3d_vfx.html`, 02/12) sang TSL.
 * Năm giai đoạn của demo (13 s) NÉN về nhịp chiêu của game (`VK_T.end` = 3,2 s, cự kiếm chạm đất ở `VK_T.impact` = 1,67 s, khớp mốc va chạm của timeline `skl_van_kiem_quy_tong__kiem.json`: rung, hitstop, âm impact):
 *   1. Tụ Mặc Thành Kiếm: kiếm mọc từ sương mực lên thành trận sen xoáy trên không.
 *   2. Vạn Kiếm Quy Tâm: mọi mũi kiếm quay về vùng chiêu, trận đồ dưới đất nở ra.
 *   3. Mặc Vũ Oanh Tạc: kiếm rơi lệch nhịp, cắm xuống sân (1/5 cắm sát tâm).
 *   4. Cự Kiếm Thiên Giáng: ấn trời xoay, cự kiếm mực + vòng hào quang giáng xuống, hai vòm xung kích, rạn đất.
 *   5. Dư Chấn: kiếm bật tỏa ra rồi tan bay lên thành mực.
 * Khác demo: bỏ bù nhìn/sàn/núi/trời/HUD/bloom/Dạ Mặc của demo; CHU SA ĐỎ thay bằng kim tuyến (đỏ chỉ dành cho vạch cảnh báo của địch); kích thước co theo
 * bán kính chiêu 10 m (`VK_S`); 640 kiếm (demo 1.850). Chỉ là hình: sát thương/thời điểm do mô phỏng quyết định.
 *
 * Tám draw call khi đang chạy (đàn kiếm instanced, trận đồ đất, ấn trời, hai lớp cự kiếm, hào quang, hai vòm), 0 khi rảnh (ẩn hết). Một lượt chạy một lúc:
 * gọi `play` khi đang chạy thì bắt đầu lại ở tâm mới.
 */

/** Mốc thời gian (giây kể từ lúc gọi `play`). */
export const VK_T = {
  aim: 0.48,
  rain: 0.75,
  giantIn: 1.15,
  plunge: 1.5,
  impact: 1.67,
  end: 3.2,
} as const;
/** Tỉ lệ không gian so với demo (vùng mưa kiếm demo ~17,5 m → 10 m). */
export const VK_S = 0.57;
export const VK_SWORDS = 640;
/** Cỡ một thanh kiếm đàn (demo cao ~4,1 đơn vị). */
const SWORD_K = 0.62;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Ngũ Sắc Chi Mặc của demo (tuyến tính xấp xỉ) + kim tuyến thay chu sa.
const DEEP = vec3(0.035, 0.043, 0.059);
const HEAVY = vec3(0.086, 0.102, 0.125);
const SMOKY = vec3(0.227, 0.259, 0.298);
const MIST = vec3(0.553, 0.58, 0.6);
const PAPER = vec3(0.935, 0.91, 0.855);
const GOLD = vec3(0.714, 0.631, 0.353);

/**
 * Thanh cổ kiếm của demo (`createXianxiaSwordGeo`): mũi +Y (y = 3,18), chuôi xuống tới -0,92, tua lụa tới -1,55. Thuộc tính `aPart`:
 * 0 lưỡi, 1 hộ thủ cánh phượng, 2 chuôi + đốc sen, 3 ấn tâm (kim tuyến), 4 tua lụa.
 */
export function vanKiemSwordGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const uvs: number[] = [];
  const part: number[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: number[], ub: number[], uc: number[], p: number) => {
    const n = ab.subVectors(b, a).cross(ac.subVectors(c, a)).normalize();
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    norm.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    uvs.push(ua[0]!, ua[1]!, ub[0]!, ub[1]!, uc[0]!, uc[1]!);
    part.push(p, p, p);
  };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, p: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => {
    tri(a, b, c, [u0, v0], [u1, v0], [u1, v1], p);
    tri(a, c, d, [u0, v0], [u1, v1], [u0, v1], p);
  };
  // 1. lưỡi: tiết diện thoi, phình nhẹ gần mũi
  const segs = [
    { y: 0, w: 0.088, t: 0.036 },
    { y: 0.7, w: 0.074, t: 0.032 },
    { y: 1.65, w: 0.066, t: 0.028 },
    { y: 2.35, w: 0.08, t: 0.026 },
    { y: 2.75, w: 0.048, t: 0.018 },
  ];
  for (let i = 0; i < segs.length - 1; i++) {
    const s0 = segs[i]!;
    const s1 = segs[i + 1]!;
    const v0 = s0.y / 3.15;
    const v1 = s1.y / 3.15;
    const aL = V(-s0.w, s0.y, 0), aR = V(s0.w, s0.y, 0), aF = V(0, s0.y, s0.t), aB = V(0, s0.y, -s0.t);
    const bL = V(-s1.w, s1.y, 0), bR = V(s1.w, s1.y, 0), bF = V(0, s1.y, s1.t), bB = V(0, s1.y, -s1.t);
    quad(aL, aF, bF, bL, 0, 0, 0.5, v0, v1);
    quad(aF, aR, bR, bF, 0, 0.5, 1, v0, v1);
    quad(aR, aB, bB, bR, 0, 0, 0.5, v0, v1);
    quad(aB, aL, bL, bB, 0, 0.5, 1, v0, v1);
  }
  const ls = segs[segs.length - 1]!;
  const tL = V(-ls.w, ls.y, 0), tR = V(ls.w, ls.y, 0), tF = V(0, ls.y, ls.t), tB = V(0, ls.y, -ls.t), tip = V(0, 3.18, 0);
  tri(tL, tF, tip, [0, 0.87], [0.5, 0.87], [0.5, 1], 0);
  tri(tF, tR, tip, [0.5, 0.87], [1, 0.87], [0.5, 1], 0);
  tri(tR, tB, tip, [0, 0.87], [0.5, 0.87], [0.5, 1], 0);
  tri(tB, tL, tip, [0.5, 0.87], [1, 0.87], [0.5, 1], 0);
  // 2. hộ thủ cánh phượng
  for (const side of [-1, 1]) {
    const g = [
      { x: 0, y0: -0.1, y1: 0.09, z: 0.068 },
      { x: side * 0.14, y0: -0.08, y1: 0.07, z: 0.052 },
      { x: side * 0.28, y0: -0.02, y1: 0.14, z: 0.036 },
      { x: side * 0.39, y0: 0.1, y1: 0.23, z: 0.014 },
    ];
    for (let i = 0; i < g.length - 1; i++) {
      const p0 = g[i]!;
      const p1 = g[i + 1]!;
      const f00 = V(p0.x, p0.y0, p0.z), f01 = V(p0.x, p0.y1, p0.z), f10 = V(p1.x, p1.y0, p1.z), f11 = V(p1.x, p1.y1, p1.z);
      const b00 = V(p0.x, p0.y0, -p0.z), b01 = V(p0.x, p0.y1, -p0.z), b10 = V(p1.x, p1.y0, -p1.z), b11 = V(p1.x, p1.y1, -p1.z);
      if (side > 0) {
        quad(f00, f10, f11, f01, 1);
        quad(b10, b00, b01, b11, 1);
        quad(f01, f11, b11, b01, 1);
        quad(b00, b10, f10, f00, 1);
      } else {
        quad(f10, f00, f01, f11, 1);
        quad(b00, b10, b11, b01, 1);
        quad(f11, f01, b01, b11, 1);
        quad(b10, b00, f00, f10, 1);
      }
    }
  }
  // 3. ấn tâm hộ thủ (kim tuyến)
  for (const s of [1, -1]) {
    const c = V(0, 0, 0.088 * s), t = V(0, 0.065, 0.065 * s), b = V(0, -0.065, 0.065 * s), l = V(-0.055, 0, 0.065 * s), r = V(0.055, 0, 0.065 * s);
    const pairs: [THREE.Vector3, THREE.Vector3][] = s > 0 ? [[l, b], [b, r], [r, t], [t, l]] : [[b, l], [r, b], [t, r], [l, t]];
    for (const [a, d] of pairs) tri(a, d, c, [0, 0], [1, 0], [0.5, 1], 3);
  }
  // 4. chuôi đốt vòng + đốc sen
  const rings = [
    { y: -0.1, r: 0.044 },
    { y: -0.26, r: 0.036 },
    { y: -0.44, r: 0.042 },
    { y: -0.62, r: 0.036 },
    { y: -0.74, r: 0.072 },
    { y: -0.84, r: 0.048 },
    { y: -0.92, r: 0.015 },
  ];
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i]!;
    const r1 = rings[i + 1]!;
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * Math.PI * 2;
      const a1 = ((s + 1) / 6) * Math.PI * 2;
      quad(
        V(Math.cos(a0) * r0.r, r0.y, Math.sin(a0) * r0.r),
        V(Math.cos(a0) * r1.r, r1.y, Math.sin(a0) * r1.r),
        V(Math.cos(a1) * r1.r, r1.y, Math.sin(a1) * r1.r),
        V(Math.cos(a1) * r0.r, r0.y, Math.sin(a1) * r0.r),
        2,
      );
    }
  }
  // 5. tua lụa (lắc trong shader)
  for (let i = 0; i < 4; i++) {
    const v0 = i / 4;
    const v1 = (i + 1) / 4;
    const y0 = -0.9 - v0 * 0.65;
    const y1 = -0.9 - v1 * 0.65;
    const w0 = 0.032 * (1 - v0 * 0.55);
    const w1 = 0.032 * (1 - v1 * 0.55);
    const a = V(-w0, y0, 0), b = V(w0, y0, 0), c = V(w1, y1, 0), d = V(-w1, y1, 0);
    quad(a, b, c, d, 4, 0, 1, v0, v1);
    quad(b, a, d, c, 4, 0, 1, v0, v1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Thanh cổ kiếm của Vạn Kiếm DÙNG CHUNG cho mọi phi kiếm/cự kiếm của bộ Kiếm tu (`kiemFx.ts`), đặt theo hệ của `jian.ts`: mũi +Z (z = `JIAN.tipZ` 1,42),
 * đốc ở -0,82 (`JIAN.pommelZ`), tua lụa thõng tới ~-1,16. Co đều `VK_JIAN_K` (dài đốc→mũi 4,10 → 2,24) nên kịch bản cũ giữ nguyên cỡ/ngưỡng materialize.
 */
export const VK_JIAN_K = 2.24 / 4.1;
const VK_JIAN_DZ = -0.82 + 0.92 * VK_JIAN_K;
export function vanKiemJianGeometry(): THREE.BufferGeometry {
  const g = vanKiemSwordGeometry();
  g.scale(VK_JIAN_K, VK_JIAN_K, VK_JIAN_K);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, VK_JIAN_DZ);
  g.computeBoundingSphere();
  return g;
}
/** Tọa độ dọc/ngang thân theo đơn vị demo (+Y) từ hình hệ +Z của `vanKiemJianGeometry`. */
export const vkJianAxes = (lp: N): { along: N; across: N } => ({ along: lp.z.sub(VK_JIAN_DZ).div(VK_JIAN_K), across: lp.x.div(VK_JIAN_K) });

/**
 * Màu kiếm mực (shader "Ngũ Sắc Chi Mặc" của demo): lưỡi sống mực đậm → viền xám → nét giấy theo fresnel, chữ chạy dọc sống; ấn/tua kim tuyến.
 * `along`/`across`: tọa độ dọc/ngang thân theo đơn vị demo (mũi ở along 3,18).
 */
export function inkSwordColor(along: N, across: N): N {
  const part = attribute('aPart', 'float') as N;
  const u = uv() as N;
  const fres = pow(float(1).sub(abs(normalView.dot(positionViewDirection))), 2.2) as N;
  const ridge = float(1).sub(smoothstep(0, 0.45, abs(u.x.sub(0.5)).mul(2)));
  const flow = vnoise(vec2(along.mul(2.4).sub(time.mul(0.95)), across.mul(10))) as N;
  const runes = smoothstep(0.66, 0.82, sin(along.mul(18).sub(time.mul(2.2))).mul(flow)).mul(ridge);
  let blade = mix(SMOKY, DEEP, ridge.mul(0.85).add(0.15)) as N;
  blade = mix(blade, MIST, smoothstep(0.35, 0.85, flow).mul(float(1).sub(ridge)).mul(0.72));
  blade = mix(blade, PAPER, fres.mul(0.78)).add(vec3(0.82, 0.8, 0.74).mul(runes).mul(0.35));
  const guard = mix(mix(DEEP, SMOKY, fres.mul(0.6)), PAPER, pow(fres, 1.8).mul(0.55));
  const bands = sin(along.mul(42)).mul(0.5).add(0.5);
  const hilt = mix(DEEP, SMOKY, bands.mul(0.4).add(fres.mul(0.45)));
  const seal = GOLD.mul(fres.mul(0.35).add(1));
  const tassel = mix(HEAVY, GOLD, smoothstep(0.25, 0.95, u.y));
  let col = blade;
  col = mix(col, guard, step(0.5, part));
  col = mix(col, hilt, step(1.5, part));
  col = mix(col, seal, step(2.5, part));
  col = mix(col, tassel, step(3.5, part));
  return col;
}

/** Lắc tua lụa (aPart = 4) quanh vị trí gốc `lp`; `along` theo đơn vị demo, `k` cỡ hình so với demo; `zUp` = hình hệ +Z (lắc theo x, y) thay vì hệ +Y (x, z). */
export function tasselSway(lp: N, along: N, k: number, zUp: boolean): N {
  const part = attribute('aPart', 'float') as N;
  const sway = smoothstep(0, 1, (uv() as N).y).mul(step(3.5, part));
  const ph = time.mul(7.5).add(along.mul(4));
  const a = sin(ph).mul(0.095 * k);
  const b = cos(ph.mul(0.85)).mul(0.075 * k);
  return lp.add((zUp ? vec3(a, b, 0) : vec3(a, 0, b)).mul(sway));
}

/** Vật liệu kiếm mực của đàn kiếm Vạn Kiếm (hệ +Y của demo). */
function inkSwordMaterial(opacity: N): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide });
  const part = attribute('aPart', 'float') as N;
  const lp = positionGeometry as N;
  const u = uv() as N;
  m.positionNode = tasselSway(lp, lp.y, 1, false);
  m.colorNode = inkSwordColor(lp.y, lp.x);
  m.opacityNode = (opacity as N).mul(float(1).sub(smoothstep(0.7, 1, u.y).mul(0.65).mul(step(3.5, part))));
  return m;
}

/** Trận đồ dưới đất (bát quái kiếm trận) + rạn đất lúc cự kiếm chạm: đĩa phẳng bán kính `VK_GROUND_R`, mực + kim tuyến ở vòng trong. */
const VK_GROUND_R = 11.5;
function groundMaterial(u: { arr: N; scale: N; crack: N }): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const p = (positionGeometry as N).xy;
  const r = p.length();
  const ang = atan(p.y, p.x);
  const sr = r.div(max(u.scale, 0.05)).div(VK_S);
  const c1 = smoothstep(0.14, 0, abs(sr.sub(4.2)));
  const c2 = smoothstep(0.16, 0, abs(sr.sub(10.5)));
  const c3 = smoothstep(0.2, 0, abs(sr.sub(17.5)));
  const oct = smoothstep(0.06, 0, abs(cos(ang.mul(4).add(time.mul(0.55))).mul(10.5).sub(sr))).mul(step(sr, 17.5));
  const ticks = smoothstep(0.85, 0.98, sin(ang.mul(24).sub(time.mul(1.4)))).mul(smoothstep(0.45, 0, abs(sr.sub(14))));
  const sigil = c1.add(c2).add(c3).add(oct.mul(0.7)).add(ticks.mul(0.85)).clamp(0, 1).mul(u.arr);
  const sigCol = mix(vec3(0.1, 0.12, 0.12), GOLD, c1.mul(0.8));
  const n = vnoise(p.div(VK_S).mul(0.85)) as N;
  const jag = sin(ang.mul(9).add(n.mul(4.2)));
  const rr = r.div(VK_S);
  const crack = smoothstep(0.12, 0, abs(jag)).mul(float(1).sub(smoothstep(1, 21, rr)));
  const crater = float(1).sub(smoothstep(0, 5.5, rr)).mul(0.85);
  const crCol = mix(vec3(0.04, 0.05, 0.06), GOLD.mul(0.7), crater.mul(0.6));
  const ck = crack.add(crater).clamp(0, 1).mul(u.crack);
  const edge = float(1).sub(smoothstep(VK_GROUND_R - 1.2, VK_GROUND_R, r));
  m.colorNode = mix(sigCol, crCol, ck.div(max(ck.add(sigil), 0.001)));
  m.opacityNode = max(sigil, ck).mul(edge).mul(0.92);
  return m;
}

/** Ấn trời 32 tia trên đỉnh xoáy: tia mực + hai vòng kim tuyến. */
function skySealMaterial(op: N): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const p = (uv() as N).mul(2).sub(1);
  const r = p.length();
  const ang = atan(p.y, p.x);
  const rays = smoothstep(0.86, 0.99, abs(cos(ang.mul(16)))).mul(float(1).sub(smoothstep(0.7, 0.96, r)));
  const ring = smoothstep(0.03, 0, abs(r.sub(0.88))).add(smoothstep(0.025, 0, abs(r.sub(0.48))));
  const core = exp(r.mul(-3.8));
  const mask = rays.mul(0.9).add(ring).add(core).clamp(0, 1).mul(float(1).sub(smoothstep(0.92, 1, r)));
  m.colorNode = mix(vec3(0.08, 0.1, 0.12), GOLD, ring.mul(0.85).add(core.mul(0.5)).clamp(0, 1));
  m.opacityNode = mask.mul(op);
  return m;
}

/** Vòng hào quang mực quanh chuôi cự kiếm. */
function haloMaterial(op: N): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const p = (uv() as N).mul(2).sub(1);
  const r = p.length();
  const ang = atan(p.y, p.x);
  const brush = smoothstep(0.14, 0, abs(r.sub(0.72).add(sin(ang.mul(3).add(time.mul(3))).mul(0.04))));
  const inner = smoothstep(0.05, 0, abs(r.sub(0.45))).mul(0.75);
  const arc = smoothstep(0.06, 0, abs(r.sub(0.86))).mul(smoothstep(0.3, 0.9, sin(ang.mul(6).sub(time.mul(2.5)))));
  const mask = brush.add(inner).add(arc).clamp(0, 1).mul(step(r, 1));
  m.colorNode = mix(vec3(0.06, 0.08, 0.1), GOLD, arc.mul(0.9));
  m.opacityNode = mask.mul(op);
  return m;
}

/** Vòm xung kích (nửa cầu, fresnel). */
function domeMaterial(colorLin: [number, number, number], op: N): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const fres = pow(float(1).sub(abs(normalView.dot(positionViewDirection))), 2.2) as N;
  m.colorNode = vec3(...colorLin);
  m.opacityNode = fres.mul(0.85).add(0.15).mul(op);
  return m;
}

const rnd = (i: number, k: number) => Math.abs((Math.sin(i * k) * 43758.5453) % 1);

export class VanKiemFx {
  readonly group = new THREE.Group();
  private swarm: THREE.InstancedMesh;
  private ground: THREE.Mesh;
  private skySeal: THREE.Mesh;
  private giant = new THREE.Group();
  private halo: THREE.Mesh;
  private domes: THREE.Mesh[];
  private u = {
    sword: uniform(1),
    giant: uniform(0),
    halo: uniform(0),
    arr: uniform(0),
    scale: uniform(1),
    crack: uniform(0),
    seal: uniform(0),
    dome0: uniform(0),
    dome1: uniform(0),
  };
  /** [u, góc, trễ rơi, bán kính đích, góc đích, cỡ] mỗi kiếm. */
  private data = new Float32Array(VK_SWORDS * 6);
  private age = -1;
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private onImpact: (() => void) | null = null;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const geo = vanKiemSwordGeometry();
    this.swarm = new THREE.InstancedMesh(geo, inkSwordMaterial(this.u.sword), VK_SWORDS);
    this.swarm.frustumCulled = false;
    this.swarm.name = 'vankiem-swarm';
    this.swarm.renderOrder = 2;

    const gGeo = new THREE.CircleGeometry(VK_GROUND_R, 96);
    // Đĩa giữ trong mặt xy (shader đọc positionGeometry.xy), lật nằm bằng mesh.
    this.ground = new THREE.Mesh(gGeo, groundMaterial({ arr: this.u.arr, scale: this.u.scale, crack: this.u.crack }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.renderOrder = -1;
    this.ground.name = 'vankiem-ground';

    this.skySeal = new THREE.Mesh(new THREE.PlaneGeometry(38 * VK_S, 38 * VK_S), skySealMaterial(this.u.seal));
    this.skySeal.rotation.x = Math.PI / 2;
    this.skySeal.name = 'vankiem-seal';

    const gMat = inkSwordMaterial(this.u.giant);
    const core = new THREE.Mesh(geo, gMat);
    core.rotation.x = Math.PI;
    core.scale.set(6.8 * VK_S, 7.2 * VK_S, 6.8 * VK_S);
    core.position.y = 22.8 * VK_S;
    const layer = new THREE.Mesh(geo, gMat);
    layer.rotation.set(Math.PI, Math.PI * 0.5, 0);
    layer.scale.setScalar(5.2 * VK_S);
    layer.position.y = 22.8 * VK_S;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(16 * VK_S, 16 * VK_S), haloMaterial(this.u.halo));
    this.halo.position.y = 24 * VK_S;
    this.giant.add(core, layer, this.halo);
    this.giant.name = 'vankiem-giant';

    const half = new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    this.domes = [
      new THREE.Mesh(half, domeMaterial([0.714, 0.631, 0.353], this.u.dome0)),
      new THREE.Mesh(half, domeMaterial([0.12, 0.14, 0.14], this.u.dome1)),
    ];
    this.group.add(this.ground, this.swarm, this.skySeal, this.giant, ...this.domes);
    this.group.name = 'vankiem';

    for (let i = 0; i < VK_SWORDS; i++) {
      const r1 = rnd(i, 12.9898);
      const r2 = rnd(i, 78.233);
      const r3 = rnd(i, 39.425);
      const direct = i % 5 === 0;
      const o = i * 6;
      this.data[o] = i / VK_SWORDS;
      this.data[o + 1] = r1 * Math.PI * 2;
      this.data[o + 2] = r3 * 0.6;
      this.data[o + 3] = (direct ? 0.35 + r2 * 2.1 : 2.6 + Math.sqrt(r2) * 16.5) * VK_S;
      this.data[o + 4] = r2 * Math.PI * 2;
      this.data[o + 5] = (0.82 + r3 * 0.58) * SWORD_K;
    }
    this.group.visible = false;
  }

  /** Bắt đầu một lượt ở tâm vùng chiêu (chân mục tiêu). `onImpact` gọi đúng lúc cự kiếm chạm đất. */
  play(x: number, y: number, z: number, onImpact?: () => void): void {
    this.cx = x;
    this.cy = y;
    this.cz = z;
    this.age = 0;
    this.onImpact = onImpact ?? null;
    this.group.visible = true;
    this.ground.position.set(x, y + 0.04, z);
    this.skySeal.position.set(x, y + 33 * VK_S, z);
    for (const d of this.domes) d.position.set(x, y, z);
    this.update(0);
  }

  get active(): boolean {
    return this.age >= 0;
  }

  /** Bước thời gian (giây trình diễn). */
  update(dt: number): void {
    if (this.age < 0) return;
    this.age += dt;
    const t = this.age;
    if (t >= VK_T.end) {
      this.stop();
      return;
    }
    const U = this.u;
    const { cx, cy, cz } = this;
    // trận đồ đất + rạn
    U.arr.value = sstep(0.4, 0.68, t) * (1 - sstep(2.4, 3.0, t));
    U.scale.value = lerp(0.2, 1, sstep(0.4, 0.75, t));
    U.crack.value = sstep(VK_T.impact, VK_T.impact + 0.08, t) * (1 - sstep(2.3, VK_T.end, t));
    // ấn trời
    U.seal.value = 0.75 * sstep(0.95, 1.15, t) * (1 - sstep(1.67, 2.1, t));
    this.skySeal.rotation.z = t * 2.4;
    // cự kiếm
    if (t >= VK_T.giantIn && t <= VK_T.end) {
      this.giant.visible = true;
      this.halo.rotation.z = t * 6.5;
      if (t < VK_T.plunge) {
        const k = (t - VK_T.giantIn) / (VK_T.plunge - VK_T.giantIn);
        this.giant.position.set(cx, cy + lerp(36, 26, sstep(0, 1, k)) * VK_S, cz);
        U.giant.value = sstep(0, 0.4, k);
        U.halo.value = sstep(0, 0.5, k) * 0.9;
      } else {
        const k = clamp01((t - VK_T.plunge) / (VK_T.impact - VK_T.plunge));
        this.giant.position.set(cx, cy + lerp(26, -1.2, k * k) * VK_S, cz);
        const fade = 1 - sstep(2.3, 2.95, t);
        U.giant.value = fade;
        U.halo.value = fade * 0.85;
      }
    } else this.giant.visible = false;
    if (t >= VK_T.impact && this.onImpact) {
      const f = this.onImpact;
      this.onImpact = null;
      f();
    }
    // vòm xung kích
    const dk = clamp01((t - VK_T.impact) / 0.85);
    const domeOn = t >= VK_T.impact && dk < 1;
    this.domes[0]!.visible = this.domes[1]!.visible = domeOn;
    if (domeOn) {
      this.domes[0]!.scale.setScalar((1 + dk * 29) * VK_S);
      this.domes[1]!.scale.setScalar((0.8 + dk * 22) * VK_S);
      U.dome0.value = (1 - dk) * 0.55;
      U.dome1.value = (1 - dk) * 0.5;
    }
    // đàn kiếm
    const dissolve = sstep(2.4, 3.15, t);
    U.sword.value = 1 - dissolve * 0.92;
    const spin = 2.5;
    for (let i = 0; i < VK_SWORDS; i++) {
      const o = i * 6;
      const u = this.data[o]!;
      const ang = this.data[o + 1]!;
      const delay = this.data[o + 2]!;
      const tR = this.data[o + 3]!;
      const tA = this.data[o + 4]!;
      const sc = this.data[o + 5]! * (1 - dissolve * 0.55);
      const ring = Math.floor(u * 5);
      const skyR = (8 + ring * 4.4 + Math.sin(ang * 8) * 2.2) * VK_S;
      const skyA = ang + t * (0.42 - ring * 0.04) * spin;
      const skyX = Math.cos(skyA) * skyR;
      const skyY = (18 + ring * 3) * VK_S + Math.sin(t * 6 + i) * 0.2;
      const skyZ = Math.sin(skyA) * skyR;
      const gX = Math.cos(tA) * tR;
      const gZ = Math.sin(tA) * tR;
      const gY = tR < 1.3 ? 1.0 : 0.2;
      if (t < VK_T.aim) {
        const rise = sstep(0, 0.34, t - u * 0.12);
        this.p.set(skyX * lerp(1.35, 1, rise), lerp(1.2, skyY, rise), skyZ * lerp(1.35, 1, rise));
        this.d.set(-Math.sin(skyA) * 0.25, 1, Math.cos(skyA) * 0.25).normalize();
      } else if (t < VK_T.rain) {
        const k = sstep(VK_T.aim, VK_T.rain - 0.05, t);
        this.p.set(skyX, skyY, skyZ);
        this.s.set(-Math.sin(skyA) * 0.25, 1, Math.cos(skyA) * 0.25).normalize();
        this.d.set(gX - skyX, gY - skyY, gZ - skyZ).normalize();
        this.d.lerpVectors(this.s, this.d, k).normalize();
      } else if (t < VK_T.impact) {
        const dropT = t - (VK_T.rain + delay);
        this.d.set(gX - skyX, gY - skyY, gZ - skyZ).normalize();
        if (dropT < 0) this.p.set(skyX, skyY, skyZ);
        else {
          const k = clamp01(dropT / 0.12);
          const e = k * k;
          this.p.set(lerp(skyX, gX, e), lerp(skyY, gY, e), lerp(skyZ, gZ, e));
          if (k >= 1 && dropT < 0.3) {
            this.d.x += Math.sin(dropT * 130 + i) * 0.055 * (1 - dropT / 0.3);
            this.d.normalize();
          }
        }
      } else {
        const blast = sstep(VK_T.impact, VK_T.impact + 0.12, t);
        const outR = Math.max(5.8 * VK_S, tR * 1.28);
        const rise = sstep(2.2, VK_T.end, t) * (10 + u * 18) * VK_S;
        this.p.set(lerp(gX, Math.cos(tA) * outR, blast), lerp(gY, 0.2, blast) + rise, lerp(gZ, Math.sin(tA) * outR, blast));
        this.d.set(Math.cos(tA) * 0.32, -1, Math.sin(tA) * 0.32).normalize();
      }
      this.p.x += cx;
      this.p.y += cy;
      this.p.z += cz;
      this.q.setFromUnitVectors(this.up, this.d);
      this.s.setScalar(sc);
      this.m.compose(this.p, this.q, this.s);
      this.swarm.setMatrixAt(i, this.m);
    }
    this.swarm.instanceMatrix.needsUpdate = true;
  }

  /** Dừng và ẩn (đổi room, hết lượt). */
  stop(): void {
    this.age = -1;
    this.onImpact = null;
    this.group.visible = false;
  }

  /** Số draw call đang vẽ (đo/kiểm thử). */
  draws(): number {
    if (!this.group.visible) return 0;
    let n = 0;
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible) {
        let v: THREE.Object3D | null = o;
        while (v && v !== this.group) {
          if (!v.visible) return;
          v = v.parent;
        }
        n++;
      }
    });
    return n;
  }
}
