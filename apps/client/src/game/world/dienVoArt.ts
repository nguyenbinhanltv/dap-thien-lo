import * as THREE from 'three/webgpu';
import { DIEN_VO_CENTER, DIEN_VO_HALF, DIEN_VO_LAYOUT, DIEN_VO_ZONES, type DienVoZone } from '@dtl/shared';

/**
 * Chế độ xem MỸ THUẬT "Dạ Họa" của Diễn Võ Trường (nền `dahoa`), tách khỏi bốn NỀN CHẤM của cổng VFX (`DIEN_VO_FLOORS`: dark|light|grass|snow).
 * Chỉ thêm hình: sàn đá lát so le có mạch đá dẫn tới từng khu, vành sàn, vũng sáng lạnh dưới đèn đá, vòng ranh khu có bốn mảng đá, và phông núi/sương
 * thủ tục ngoài sàn. Toàn bộ vẽ bằng canvas (sàn vẫn MỘT texture, MỘT draw call); phông là ≤ 9 tấm nhỏ + 2 tấm sương. Không dùng đỏ/cam (dành cho vạch báo của quái, HPL2).
 */

/** Phần của nền chấm mà chế độ xem mỹ thuật mượn: tự sáng của sàn (không đổi độ sáng đã đo của bốn nền chấm). */
export const DIEN_VO_ART = { id: 'dahoa', glow: 0.4 } as const;

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export interface ArtPaint {
  ctx: CanvasRenderingContext2D;
  ppm: number;
  zoneName(id: string): string;
  font: string;
}

const px = (a: ArtPaint, x: number, z: number): [number, number] => [(x - DIEN_VO_CENTER.x + DIEN_VO_HALF) * a.ppm, (z - DIEN_VO_CENTER.z + DIEN_VO_HALF) * a.ppm];

/** Cạnh gần nhất của khu theo hướng (dx, dz) tính từ tâm: bán kính (khu tròn) hoặc khoảng tới mép hộp. */
function reach(z: DienVoZone, dx: number, dz: number): number {
  if (z.r) return z.r;
  const hx = z.hx ?? 2;
  const hz = z.hz ?? 2;
  const l = Math.hypot(dx, dz) || 1;
  return Math.min(hx / (Math.abs(dx / l) || 1e-6), hz / (Math.abs(dz / l) || 1e-6));
}

/** Mạch đá: đường cong mảnh hai nét (nền mờ + lõi sáng) kèm chấm sáng đều đặn, dẫn mắt từ cửa vào tới các khu. */
function vein(a: ArtPaint, x0: number, z0: number, x1: number, z1: number, bend: number): void {
  const { ctx, ppm } = a;
  const [ax, ay] = px(a, x0, z0);
  const [bx, by] = px(a, x1, z1);
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const nx = -(by - ay);
  const ny = bx - ax;
  const nl = Math.hypot(nx, ny) || 1;
  const cx = mx + (nx / nl) * bend * ppm;
  const cy = my + (ny / nl) * bend * ppm;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cx, cy, bx, by);
  };
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = '#6f8790';
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 7;
  ctx.stroke();
  path();
  ctx.strokeStyle = '#a9d2d6';
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const len = Math.hypot(bx - ax, by - ay) / ppm;
  const n = Math.max(2, Math.round(len / 2.4));
  ctx.fillStyle = '#b5e3d8';
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const qx = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx;
    const qy = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(qx, qy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Mảng đá vuông xoay 45° ở bốn hướng của vòng ranh (như ảnh concept). */
function plaque(a: ArtPaint, x: number, y: number, size: number): void {
  const { ctx } = a;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#656e83';
  ctx.strokeStyle = '#e4e8f2';
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 2.5;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-size / 3.2, -size / 3.2, (size * 2) / 3.2, (size * 2) / 3.2);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function zoneArt(a: ArtPaint, z: DienVoZone): void {
  const { ctx, ppm } = a;
  const [cx, cy] = px(a, z.x, z.z);
  ctx.strokeStyle = '#a9b4cb';
  if (z.r) {
    const r = z.r * ppm;
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#c3cee6';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.arc(cx, cy, r - 0.7 * ppm, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.7 * ppm, 0, Math.PI * 2);
    ctx.stroke();
    if (z.r >= 5) for (let k = 0; k < 4; k++) plaque(a, cx + Math.cos((k * Math.PI) / 2) * (r - 0.35 * ppm), cy + Math.sin((k * Math.PI) / 2) * (r - 0.35 * ppm), 0.9 * ppm);
    if (z.id === 'arena') {
      // Thước 2 m để ước tầm đánh, rất mờ.
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 1.5;
      for (let m = 2; m < z.r - 1; m += 2) {
        ctx.beginPath();
        ctx.arc(cx, cy, m * ppm, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (z.id === 'stage') {
      // Bục nhân vật: hoa văn tám cánh nhẹ trong vòng.
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 8; k++) {
        const t = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(t) * 0.8 * ppm, cy + Math.sin(t) * 0.8 * ppm);
        ctx.lineTo(cx + Math.cos(t) * (r - 0.9 * ppm), cy + Math.sin(t) * (r - 0.9 * ppm));
        ctx.stroke();
      }
    }
  } else {
    const hx = (z.hx ?? 2) * ppm;
    const hz = (z.hz ?? 2) * ppm;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - hx, cy - hz, hx * 2, hz * 2);
    // Bốn góc dày hơn như khung ốp đá.
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 5;
    const L = Math.min(hx, hz) * 0.35;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * hx, cy + sy * (hz - L));
      ctx.lineTo(cx + sx * hx, cy + sy * hz);
      ctx.lineTo(cx + sx * (hx - L), cy + sy * hz);
      ctx.stroke();
    }
    if (z.id === 'fx') {
      // Vạch tâm V0 của dải đo: dấu cộng + vòng nhỏ, cùng một tọa độ cho mọi nền.
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 0.9 * ppm, cy);
      ctx.lineTo(cx + 0.9 * ppm, cy);
      ctx.moveTo(cx, cy - 0.9 * ppm);
      ctx.lineTo(cx, cy + 0.9 * ppm);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 0.6 * ppm, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function label(a: ArtPaint, z: DienVoZone): void {
  const { ctx, ppm } = a;
  const [cx, cy] = px(a, z.x, z.z);
  const y = z.r ? cy + (z.r - 1.1) * ppm : cy + (z.hz ?? 2) * ppm - 0.9 * ppm;
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = '#c9d4ea';
  ctx.font = `700 ${Math.round(ppm * 1.0)}px ${a.font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(a.zoneName(z.id), cx, y);
  ctx.globalAlpha = 1;
}

/** Vẽ toàn bộ sàn Dạ Họa lên canvas (vuông, `2 × DIEN_VO_HALF` mét, `ppm` điểm ảnh mỗi mét). */
export function paintArtFloor(a: ArtPaint): void {
  const { ctx, ppm } = a;
  const W = DIEN_VO_HALF * 2 * ppm;
  const r = rng(20261129);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#565e70';
  ctx.fillRect(0, 0, W, W);
  // Đá lát so le 2×1 m, sắc độ lệch nhẹ từng phiến; mạch vữa tối mảnh.
  const sw = 2 * ppm;
  const sh = 1 * ppm;
  for (let j = 0; j * sh < W; j++)
    for (let i = -1; i * sw < W; i++) {
      const x = i * sw + (j % 2 ? sw / 2 : 0);
      const y = j * sh;
      const d = r() - 0.5;
      ctx.fillStyle = d > 0 ? '#ffffff' : '#000000';
      ctx.globalAlpha = Math.abs(d) * 0.07;
      ctx.fillRect(x, y, sw, sh);
    }
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#262c3b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let j = 0; j * sh <= W; j++) {
    ctx.moveTo(0, j * sh);
    ctx.lineTo(W, j * sh);
    for (let i = -1; i * sw <= W; i++) {
      const x = i * sw + (j % 2 ? sw / 2 : 0);
      ctx.moveTo(x, j * sh);
      ctx.lineTo(x, (j + 1) * sh);
    }
  }
  ctx.stroke();
  // Vết sần của đá.
  ctx.fillStyle = '#9fb0cc';
  for (let k = 0; k < 1400; k++) {
    ctx.globalAlpha = 0.04 + r() * 0.06;
    ctx.fillRect(r() * W, r() * W, 1 + r() * 2, 1 + r() * 2);
  }
  ctx.globalAlpha = 1;

  // Đường vào từ cửa phía nam: lối lát sáng hơn một nhịp.
  const [gx, gy] = px(a, DIEN_VO_CENTER.x, DIEN_VO_CENTER.z + DIEN_VO_HALF);
  ctx.fillStyle = '#6a7388';
  ctx.globalAlpha = 0.6;
  ctx.fillRect(gx - 3 * ppm, gy - 8 * ppm, 6 * ppm, 8 * ppm);
  ctx.strokeStyle = '#8f9db8';
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.strokeRect(gx - 3 * ppm, gy - 8 * ppm, 6 * ppm, 8 * ppm);
  ctx.globalAlpha = 1;

  // Vũng sáng lạnh nông dưới mỗi đèn đá (theo bố cục, nên đèn dời thì vũng dời khi chọn lại nền).
  for (const p of DIEN_VO_LAYOUT.props) {
    if (p.id !== 'prop_den_da') continue;
    const [lx, ly] = px(a, p.x, p.z);
    const rad = 4.2 * ppm;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad);
    g.addColorStop(0, 'rgba(205,225,220,0.22)');
    g.addColorStop(0.45, 'rgba(170,195,200,0.09)');
    g.addColorStop(1, 'rgba(110,160,175,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
  }

  // Mạch đá từ cửa vào tới sàn đấu, rồi từ sàn đấu tới từng khu.
  const arena = DIEN_VO_ZONES.find((z) => z.id === 'arena')!;
  vein(a, DIEN_VO_CENTER.x, DIEN_VO_CENTER.z + DIEN_VO_HALF - 0.6, arena.x, arena.z + (arena.r ?? 8) + 0.3, 0);
  for (const z of DIEN_VO_ZONES) {
    if (z.id === 'arena') continue;
    const dx = z.x - arena.x;
    const dz = z.z - arena.z;
    const l = Math.hypot(dx, dz);
    const ux = dx / l;
    const uz = dz / l;
    const s = (arena.r ?? 8) + 0.3;
    const e = l - reach(z, dx, dz) - 0.3;
    if (e - s < 1.5) continue;
    vein(a, arena.x + ux * s, arena.z + uz * s, arena.x + ux * e, arena.z + uz * e, z.id === 'stage' || z.id === 'fx' ? 2.2 : z.id === 'light' ? -1.6 : 0.8);
  }

  for (const z of DIEN_VO_ZONES) zoneArt(a, z);
  for (const z of DIEN_VO_ZONES) label(a, z);

  // Vành sàn: dải đá sẫm 1,6 m ở mép, vạch sáng mảnh phía trong, mấu đá mỗi 3 m (chân lan can).
  const band = 1.6 * ppm;
  ctx.fillStyle = '#343a4a';
  ctx.globalAlpha = 0.8;
  ctx.fillRect(0, 0, W, band);
  ctx.fillRect(0, W - band, W, band);
  ctx.fillRect(0, 0, band, W);
  ctx.fillRect(W - band, 0, band, W);
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#8695b4';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(band, band, W - band * 2, W - band * 2);
  ctx.fillStyle = '#9aa8c4';
  ctx.globalAlpha = 0.6;
  for (let m = 1.5; m < DIEN_VO_HALF * 2; m += 3) {
    const o = m * ppm;
    for (const [x, y] of [[o, band / 2], [o, W - band / 2], [band / 2, o], [W - band / 2, o]] as const) ctx.fillRect(x - 3, y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
  // Tối nhẹ dần ra bốn góc để mắt dồn vào giữa sàn.
  const v = ctx.createRadialGradient(W / 2, W / 2, W * 0.34, W / 2, W / 2, W * 0.74);
  v.addColorStop(0, 'rgba(8,12,24,0)');
  v.addColorStop(1, 'rgba(8,12,24,0.5)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, W);
}

/* ---------------------------------------------------------------- phông núi / sương ---------------------------------------------------------------- */

function noise1(seed: number) {
  const r = rng(seed);
  const lat = Array.from({ length: 256 }, () => r());
  return (x: number): number => {
    const i = Math.floor(x);
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    return lat[i & 255]! * (1 - s) + lat[(i + 1) & 255]! * s;
  };
}

interface Tone {
  top: string;
  bottom: string;
  rim: string;
}

/** Một lớp núi thủy mặc: bóng núi (nhiều tần số), viền sáng mảnh phía trăng, vài cụm thông và một tháp xa (lớp `tower`). Đáy mờ dần vào sương. */
function ridgeTexture(seed: number, tone: Tone, o: { amp: number; base: number; pines: number; tower?: boolean }): HTMLCanvasElement {
  const W = 1024;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const n1 = noise1(seed);
  const n2 = noise1(seed + 7);
  const ys: number[] = [];
  for (let x = 0; x <= W; x++) {
    const peaks = 1 - Math.abs(n1(x / 150) * 2 - 1);
    const y = H * (o.base - o.amp * (0.55 * peaks * peaks + 0.3 * n2(x / 48) + 0.15 * n1(x / 17)));
    ys.push(y);
  }
  const g = c.createLinearGradient(0, H * (o.base - o.amp), 0, H);
  g.addColorStop(0, tone.top);
  g.addColorStop(0.55, tone.bottom);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x++) c.lineTo(x, ys[x]!);
  c.lineTo(W, H);
  c.closePath();
  c.fill();
  c.strokeStyle = tone.rim;
  c.globalAlpha = 0.5;
  c.lineWidth = 1.4;
  c.beginPath();
  for (let x = 0; x <= W; x++) (x ? c.lineTo(x, ys[x]! + 0.7) : c.moveTo(x, ys[x]! + 0.7));
  c.stroke();
  c.globalAlpha = 1;
  const r = rng(seed + 99);
  c.fillStyle = tone.bottom;
  for (let k = 0; k < o.pines; k++) {
    const x = 20 + r() * (W - 40);
    const y = ys[Math.round(x)]!;
    const s = 6 + r() * 7;
    for (let t = 0; t < 3; t++) {
      c.beginPath();
      c.moveTo(x, y - s * (1.4 + t * 0.7));
      c.lineTo(x - s * (0.55 + t * 0.15), y - s * t * 0.7);
      c.lineTo(x + s * (0.55 + t * 0.15), y - s * t * 0.7);
      c.closePath();
      c.fill();
    }
  }
  if (o.tower) {
    const x = W * 0.68;
    const y = ys[Math.round(x)]!;
    c.fillStyle = tone.top;
    for (let t = 0; t < 4; t++) {
      const w = 15 - t * 2.6;
      const yy = y - t * 9;
      c.beginPath();
      c.moveTo(x - w - 4, yy);
      c.lineTo(x + w + 4, yy);
      c.lineTo(x + w, yy - 3.5);
      c.lineTo(x - w, yy - 3.5);
      c.closePath();
      c.fill();
      c.fillRect(x - w * 0.62, yy - 9, w * 1.24, 5.5);
    }
    c.fillRect(x - 1, y - 48, 2, 10);
  }
  return cv;
}

function mistTexture(seed: number): HTMLCanvasElement {
  const W = 512;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const r = rng(seed);
  for (let k = 0; k < 46; k++) {
    const x = r() * W;
    const y = H * (0.35 + r() * 0.35);
    const rx = 40 + r() * 90;
    const ry = 8 + r() * 14;
    const g = c.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, 'rgba(160,178,210,0.18)');
    g.addColorStop(1, 'rgba(160,178,210,0)');
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    c.translate(-x, -y);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, rx, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  return cv;
}

/**
 * Phông núi/sương của chế độ Dạ Họa: các tấm đứng ngoài sàn ở phía bắc/đông/tây (camera chéo nhìn từ phía nam), không nhận sáng, không ghi độ sâu,
 * không va chạm. Ẩn khi về nền chấm.
 */
export class DienVoBackdrop {
  readonly group = new THREE.Group();
  private own: { dispose(): void }[] = [];

  /** `heightAt`: độ cao mặt đất; biển sương và gờ đá bám theo đúng độ cao đó (sàn cũng bám mặt đất, lệch tới ~1,7 m trong phòng). */
  constructor(heightAt: (x: number, z: number) => number) {
    const baseY = heightAt(DIEN_VO_CENTER.x, DIEN_VO_CENTER.z - DIEN_VO_HALF) - 2;
    this.group.name = 'dien-vo-backdrop';
    this.group.visible = false;
    const tones: Tone[] = [
      { top: '#46567e', bottom: '#33405f', rim: '#b5c8ee' },
      { top: '#3a4869', bottom: '#2a3553', rim: '#93a9d6' },
      { top: '#2c3856', bottom: '#212a44', rim: '#7088b8' },
    ];
    const add = (cv: HTMLCanvasElement, w: number, h: number, x: number, y: number, z: number, yaw: number, order: number, opacity = 1) => {
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(w, h);
      // Nhìn từ phía có camera; màu từ chính texture (tự sáng), alpha theo texture.
      const mat = new THREE.MeshStandardNodeMaterial({ color: 0x000000, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.7, transparent: true, depthWrite: false, opacity });
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x + x, baseY + y, DIEN_VO_CENTER.z + z);
      m.rotation.y = yaw;
      m.renderOrder = -10 + order;
      m.frustumCulled = false;
      m.name = 'dien-vo-backdrop-card';
      this.group.add(m);
      this.own.push(tex, geo, mat);
    };
    // Phía bắc: ba lớp xa dần, lớp xa nhạt và cao hơn (viễn cận khí quyển).
    add(ridgeTexture(11, tones[2]!, { amp: 0.62, base: 0.78, pines: 10 }), 260, 70, 0, 28, -74, 0, 0);
    add(ridgeTexture(23, tones[1]!, { amp: 0.5, base: 0.8, pines: 22, tower: true }), 210, 52, 8, 17, -52, 0, 2);
    add(ridgeTexture(37, tones[0]!, { amp: 0.34, base: 0.86, pines: 34 }), 170, 40, -6, 10, -37, 0, 4);
    const SEA_LIFT = 0.16;
    // Biển sương tối quanh sàn (đặc: che mặt đất rêu sáng của bản đồ nền). Lưới 2 m bám theo mặt đất ±56 m, bỏ các ô trong sàn (≈ 7 nghìn tam giác).
    {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 512;
      const c = cv.getContext('2d')!;
      c.fillStyle = '#1e263b';
      c.fillRect(0, 0, 512, 512);
      const r = rng(3);
      for (let k = 0; k < 140; k++) {
        const x = r() * 512;
        const y = r() * 512;
        const rr = 24 + r() * 56;
        const gg = c.createRadialGradient(x, y, 0, x, y, rr);
        gg.addColorStop(0, 'rgba(120,138,178,0.12)');
        gg.addColorStop(1, 'rgba(120,138,178,0)');
        c.fillStyle = gg;
        c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const R = 56;
      const STEP = 2;
      const n = (R * 2) / STEP;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = -R + i * STEP;
          const z = -R + j * STEP;
          pos.push(x, heightAt(DIEN_VO_CENTER.x + x, DIEN_VO_CENTER.z + z) + SEA_LIFT, z);
          uv.push((i / n) * 3, (j / n) * 3);
        }
      const hole = DIEN_VO_HALF + 0.6;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const cx = -R + (i + 0.5) * STEP;
          const cz = -R + (j + 0.5) * STEP;
          if (Math.abs(cx) < hole && Math.abs(cz) < hole) continue;
          const a0 = j * (n + 1) + i;
          idx.push(a0, a0 + n + 1, a0 + 1, a0 + 1, a0 + n + 1, a0 + n + 2);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const mat = new THREE.MeshStandardNodeMaterial({ color: 0x000000, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.6 });
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x, 0, DIEN_VO_CENTER.z);
      m.frustumCulled = false;
      m.name = 'dien-vo-backdrop-sea';
      this.group.add(m);
      this.own.push(tex, geo, mat);
    }
    // Gờ đá thấp chạy quanh sàn (chân lan can), bám theo độ cao mặt đất: che chỗ giáp giữa sàn và biển sương. Một lưới (≈ 400 tam giác).
    {
      const pos: number[] = [];
      const idx: number[] = [];
      const out = 0.7;
      const top = 0.5;
      const sides: [number, number, number, number][] = [
        [-1, -1, 1, 0],
        [1, -1, 0, 1],
        [1, 1, -1, 0],
        [-1, 1, 0, -1],
      ];
      for (const [sx, sz, dx, dz] of sides) {
        const nx = dx === 0 ? sx : 0; // pháp tuyến ra ngoài theo trục x hay z
        const nz = dz === 0 ? sz : 0;
        const len = DIEN_VO_HALF * 2;
        const steps = len;
        const base = pos.length / 3;
        for (let k = 0; k <= steps; k++) {
          const px = sx * DIEN_VO_HALF + dx * k;
          const pz = sz * DIEN_VO_HALF + dz * k;
          const ox = px + nx * out;
          const oz = pz + nz * out;
          const h = heightAt(DIEN_VO_CENTER.x + px, DIEN_VO_CENTER.z + pz);
          const ho = heightAt(DIEN_VO_CENTER.x + ox, DIEN_VO_CENTER.z + oz) + SEA_LIFT;
          // 4 đỉnh mỗi bước: đỉnh trong (mặt trên), đỉnh ngoài (mặt trên), chân ngoài.
          pos.push(px, h + top, pz, ox, h + top, oz, ox, ho, oz);
        }
        for (let k = 0; k < steps; k++) {
          const a0 = base + k * 3;
          const b0 = a0 + 3;
          idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1, a0 + 1, b0 + 1, a0 + 2, a0 + 2, b0 + 1, b0 + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardNodeMaterial({ color: 0x7b8499, roughness: 0.95, metalness: 0, emissive: 0x7b8499, emissiveIntensity: 0.12, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x, 0, DIEN_VO_CENTER.z);
      m.frustumCulled = false;
      m.name = 'dien-vo-curb';
      this.group.add(m);
      this.own.push(geo, mat);
    }
    // Sương giữa các lớp (hai dải trên cao thấp khác nhau).
    add(mistTexture(5), 240, 40, 0, 6, -45, 0, 3, 0.9);
    add(mistTexture(9), 200, 30, 0, 2, -31, 0, 5, 0.8);
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  dispose(): void {
    for (const d of this.own) d.dispose();
    this.own = [];
  }
}
