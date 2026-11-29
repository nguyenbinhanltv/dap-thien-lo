import * as THREE from 'three/webgpu';
import { DIEN_VO_CENTER, DIEN_VO_HALF, DIEN_VO_ZONES } from '@dtl/shared';
import { THUYMAC } from './env';

/**
 * Phong cách C (Thủy Mặc Kim Tuyến), C2: NÉT BÚT KHÔ và KIM TUYẾN cho nền Sandbox `thuymac`.
 * - "Atlas nét cọ" dựng thủ tục bằng canvas: một nét cọ khô là một bó sợi lông song song, mỗi sợi đứt khúc và đậm nhạt riêng, đầu và cuối nét thon lại.
 *   Nét được NƯỚNG thẳng vào texture sàn (ranh khu, mép sân, lối vào) và texture gờ: không có decal lẻ, không thêm draw call.
 * - Lá vàng kim tuyến lác đác ở mép sân và chân tùng: MỘT `InstancedMesh` (một draw call), hình lá vẽ canvas, tông vàng chanh (không cam, HPL2).
 * Không ảnh AI, không asset trả tiền.
 */

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

type Pt = [number, number];

export interface BrushOpts {
  /** Bề ngang bó lông (điểm ảnh). */
  w: number;
  color: string;
  /** Độ đục tối đa của một sợi. */
  alpha: number;
  seed: number;
  /** Số sợi lông (mặc định theo bề ngang). */
  hairs?: number;
  /** Mức "khô" 0..1: tỉ lệ khúc đứt giữa các đoạn. */
  dry?: number;
}

/** Một nét cọ khô dọc đường gấp khúc `pts` (đã lấy mẫu mịn). Đầu và cuối thon lại; sợi lông lệch ngang đều quanh đường tâm. */
export function dryStroke(ctx: CanvasRenderingContext2D, pts: Pt[], o: BrushOpts): void {
  if (pts.length < 2) return;
  const r = rng(o.seed);
  const n = o.hairs ?? Math.max(5, Math.round(o.w * 0.9));
  const dry = o.dry ?? 0.35;
  const len = pts.length;
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let h = 0; h < n; h++) {
    const off = (h / (n - 1) - 0.5) * o.w;
    const edge = Math.abs(off) / (o.w / 2);
    const baseA = o.alpha * (0.3 + 0.7 * r()) * (1 - 0.45 * edge * edge);
    ctx.lineWidth = Math.max(0.8, (o.w / n) * (1.1 + r() * 1.1));
    let i = 0;
    while (i < len - 1) {
      // Đoạn liền rồi tới khúc đứt (sợi khô bỏ giấy trắng).
      const seg = 6 + Math.floor(r() * 26);
      const gap = r() < dry ? 2 + Math.floor(r() * 12) : 0;
      ctx.globalAlpha = baseA * (0.6 + 0.4 * r());
      ctx.beginPath();
      for (let k = i; k <= Math.min(len - 1, i + seg); k++) {
        const t = k / (len - 1);
        const taper = Math.min(1, Math.sin(Math.PI * t) * 3.2 + 0.12);
        const a = pts[Math.max(0, k - 1)]!;
        const b = pts[Math.min(len - 1, k + 1)]!;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1;
        const ox = (-dy / l) * off * taper;
        const oy = (dx / l) * off * taper;
        if (k === i) ctx.moveTo(pts[k]![0] + ox, pts[k]![1] + oy);
        else ctx.lineTo(pts[k]![0] + ox, pts[k]![1] + oy);
      }
      ctx.stroke();
      i += seg + gap;
    }
  }
  ctx.restore();
}

/** Điểm mẫu mịn trên đoạn thẳng, bước ~4 px, lệch nhẹ (tay run). */
export function linePts(a: Pt, b: Pt, wobble: number, seed: number): Pt[] {
  const r = rng(seed);
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(2, Math.round(l / 4));
  const nx = -(b[1] - a[1]) / (l || 1);
  const ny = (b[0] - a[0]) / (l || 1);
  const ph = r() * 6;
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = Math.sin(t * 7 + ph) * wobble * Math.sin(Math.PI * t);
    out.push([a[0] + (b[0] - a[0]) * t + nx * w, a[1] + (b[1] - a[1]) * t + ny * w]);
  }
  return out;
}

/** Điểm mẫu trên cung tròn; nhấc bút ở cuối (không khép kín hẳn, chừa khe nhỏ như nét vẽ tay). */
export function arcPts(cx: number, cy: number, rad: number, start: number, sweep: number, wobble: number, seed: number): Pt[] {
  const r = rng(seed);
  const n = Math.max(8, Math.round((rad * Math.abs(sweep)) / 4));
  const ph = r() * 6;
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (sweep * i) / n;
    const rr = rad + Math.sin(a * 3 + ph) * wobble;
    out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return out;
}

/** Nướng nét cọ khô lên canvas sàn: ranh khu (vòng và khung), mép sân và lối vào phía nam. `ppm` điểm ảnh mỗi mét. */
export function paintThuyMacBrush(
  ctx: CanvasRenderingContext2D,
  ppm: number,
  zones: readonly { x: number; z: number; r?: number; hx?: number; hz?: number }[] = DIEN_VO_ZONES,
  half: number = DIEN_VO_HALF,
): void {
  const px = (x: number, z: number): Pt => [(x - DIEN_VO_CENTER.x + half) * ppm, (z - DIEN_VO_CENTER.z + half) * ppm];
  const W = half * 2 * ppm;
  let seed = 100;
  for (const z of zones) {
    const [cx, cy] = px(z.x, z.z);
    if (z.r) {
      // Vòng ranh: hai nét cung nối nhau, một nét dày một nét mảnh lệch pha.
      const rad = z.r * ppm;
      const a0 = -Math.PI * 0.62 + (seed % 7) * 0.2;
      dryStroke(ctx, arcPts(cx, cy, rad, a0, Math.PI * 1.45, 1.4, seed++), { w: Math.max(5, 0.26 * ppm), color: THUYMAC.ink, alpha: 0.78, seed: seed++ });
      dryStroke(ctx, arcPts(cx, cy, rad, a0 + Math.PI * 1.5, Math.PI * 0.5, 1.2, seed++), { w: Math.max(4, 0.2 * ppm), color: THUYMAC.ink, alpha: 0.6, seed: seed++ });
    } else {
      const hx = (z.hx ?? 2) * ppm;
      const hz = (z.hz ?? 2) * ppm;
      const c: Pt[] = [
        [cx - hx, cy - hz],
        [cx + hx, cy - hz],
        [cx + hx, cy + hz],
        [cx - hx, cy + hz],
      ];
      for (let i = 0; i < 4; i++) dryStroke(ctx, linePts(c[i]!, c[(i + 1) % 4]!, 1.2, seed++), { w: Math.max(4, 0.2 * ppm), color: THUYMAC.ink, alpha: 0.7, seed: seed++ });
    }
  }
  // Mép sân: bốn nét dài, mỗi cạnh một nét (rìa lối).
  const band = 1.6 * ppm;
  const e: Pt[] = [
    [band, band],
    [W - band, band],
    [W - band, W - band],
    [band, W - band],
  ];
  for (let i = 0; i < 4; i++) dryStroke(ctx, linePts(e[i]!, e[(i + 1) % 4]!, 2.5, seed++), { w: Math.max(6, 0.3 * ppm), color: THUYMAC.ink, alpha: 0.7, seed: seed++, dry: 0.5 });
  // Lối vào: hai nét dọc hai bên, ngắn hơn.
  const [gx, gy] = px(DIEN_VO_CENTER.x, DIEN_VO_CENTER.z + half);
  for (const s of [-1, 1] as const) dryStroke(ctx, linePts([gx + s * 3 * ppm, gy - band], [gx + s * 3 * ppm, gy - 8 * ppm], 1.5, seed++), { w: Math.max(5, 0.22 * ppm), color: THUYMAC.verdigris, alpha: 0.75, seed: seed++ });
}

/** Texture gờ quanh sàn (lặp theo chiều dài): xám lục, nét mực khô ở mép trên (v = 0..0,5 là mặt trên, 0,5..1 là mặt ngoài). */
export function curbTexture(): HTMLCanvasElement {
  const W = 512;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.fillStyle = THUYMAC.verdigris;
  c.fillRect(0, 0, W, H);
  c.fillStyle = THUYMAC.wash;
  c.globalAlpha = 0.45;
  c.fillRect(0, 0, W, H * 0.5);
  c.globalAlpha = 1;
  dryStroke(c, linePts([0, H * 0.46], [W, H * 0.46], 1.5, 5), { w: 14, color: THUYMAC.ink, alpha: 0.85, seed: 5, dry: 0.5 });
  dryStroke(c, linePts([0, H * 0.14], [W, H * 0.14], 1.2, 6), { w: 7, color: THUYMAC.ink, alpha: 0.5, seed: 6, dry: 0.6 });
  return cv;
}

/** Lá vàng: bầu dục nhọn hai đầu, gân giữa mảnh. Vẽ trắng-vàng để nhân với màu kim tuyến. */
function leafTexture(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(6, 32);
  c.quadraticCurveTo(32, 6, 58, 32);
  c.quadraticCurveTo(32, 58, 6, 32);
  c.fill();
  c.strokeStyle = 'rgba(120,100,40,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(8, 32);
  c.lineTo(56, 32);
  c.stroke();
  return cv;
}

/**
 * Lá vàng kim tuyến lác đác: một `InstancedMesh`. Rải dọc mép sân (cả trong lẫn ngoài), quanh các góc và dọc lối vào; mỗi chiếc nằm gần như phẳng,
 * xoay ngẫu nhiên. `heightAt` cho độ cao mặt đất (sàn cao hơn mặt đất `lift`).
 */
export function buildGoldLeaves(heightAt: (x: number, z: number) => number, count = 90, half: number = DIEN_VO_HALF): { mesh: THREE.InstancedMesh; dispose(): void } {
  const tex = new THREE.CanvasTexture(leafTexture());
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicNodeMaterial({ map: tex, color: new THREE.Color(THUYMAC.gold), transparent: true, alphaTest: 0.4, depthWrite: false, side: THREE.DoubleSide });
  mat.fog = false;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'thuymac-gold-leaves';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const r = rng(4242);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const H = half;
  for (let i = 0; i < count; i++) {
    // Chọn cạnh, vị trí dọc cạnh, độ lệch vào trong (0..4 m) hoặc ra ngoài (0..1,2 m); cụm 3–4 chiếc quanh một điểm cho tự nhiên.
    const side = Math.floor(r() * 4);
    const along = (r() * 2 - 1) * H;
    const inward = r() < 0.75 ? 1.8 + r() * 3.4 : -(0.3 + r() * 1);
    const jitter = (r() - 0.5) * 1.2;
    let x = 0;
    let z = 0;
    if (side === 0) [x, z] = [along + jitter, -H + inward];
    else if (side === 1) [x, z] = [along + jitter, H - inward];
    else if (side === 2) [x, z] = [-H + inward, along + jitter];
    else [x, z] = [H - inward, along + jitter];
    const wx = DIEN_VO_CENTER.x + x;
    const wz = DIEN_VO_CENTER.z + z;
    p.set(wx, heightAt(wx, wz) + 0.09 + r() * 0.03, wz);
    e.set((r() - 0.5) * 0.35, r() * Math.PI * 2, (r() - 0.5) * 0.35);
    q.setFromEuler(e);
    const k = 0.22 + r() * 0.2;
    s.set(k * 1.5, 1, k);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return {
    mesh,
    dispose() {
      tex.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
