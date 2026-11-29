import * as THREE from 'three/webgpu';
import { positionWorld, texture, uniform, uv, vec4 } from 'three/tsl';
import { DIEN_VO_CENTER, DIEN_VO_HALF } from '@dtl/shared';
import { THUYMAC } from './env';
import { buildGoldLeaves, curbTexture } from './envBrush';
import { onSbxBackdropTexture, SBX_BACKDROP_ASPECT, SBX_BACKDROP_IDS } from './backdropTex';

/**
 * Phong cách C (Thủy Mặc Kim Tuyến), C1: GIẤY VÀ LOANG cho nền Sandbox `thuymac`.
 * - Vân giấy xuyến là MỘT texture lặp (mipmap) lấy mẫu theo TỌA ĐỘ THẾ GIỚI, không theo màn hình: camera chéo khóa góc nên vân chỉ trượt cùng mặt đất khi pan,
 *   không rung (không dùng nhiễu screen-space; chu kỳ ~3 m, nét nhỏ nhất ≥ 3 px ở 720p, mip lo phần xa).
 * - Sàn phẳng xám giấy (một texture canvas, một draw call), loang nhạt chừa trắng giấy.
 * - Phông: trời là tấm giấy, ba lớp núi mực tan dần vào giấy, hai dải sương giấy, "biển giấy" quanh sàn, gờ xám lục. Ít hơn 10 draw call.
 * Không đỏ/cam (HPL2). Mọi hình dựng bằng code (canvas), không ảnh AI.
 */

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Chu kỳ lặp của vân giấy (m) trên mặt đất. */
const PAPER_PERIOD = 3.2;

/** Vân giấy xuyến 256², lặp liền mạch: xơ ngắn sáng/tối và đốm loang rất nhẹ; trung bình ≈ 0,93 (nhân với màu nền, nhân lại 1/0,93 ở shader). */
export function paperTexture(): THREE.CanvasTexture {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ededed';
  c.fillRect(0, 0, N, N);
  const r = rng(20261129);
  // Đốm loang tần thấp (vẽ cuộn vòng để lặp liền).
  for (let k = 0; k < 40; k++) {
    const x = r() * N;
    const y = r() * N;
    const rad = 18 + r() * 40;
    const lighter = r() > 0.5;
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, lighter ? 'rgba(255,255,255,0.10)' : 'rgba(170,170,170,0.09)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }
  // Xơ giấy: nét ngắn mảnh, ≥ 3 px khi lên màn hình.
  c.lineCap = 'round';
  for (let k = 0; k < 520; k++) {
    const x = r() * N;
    const y = r() * N;
    const a = r() * Math.PI;
    const l = 5 + r() * 12;
    c.strokeStyle = r() > 0.55 ? 'rgba(255,255,255,0.35)' : 'rgba(150,150,145,0.18)';
    c.lineWidth = 0.9 + r() * 0.8;
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        c.beginPath();
        c.moveTo(x + ox, y + oy);
        c.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        c.stroke();
      }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Hệ số vân giấy (≈ 1) theo toạ độ thế giới; `plane` 'xz' cho mặt nằm, 'xy' cho tấm đứng quay mặt về phía nam. */
function grain(paper: THREE.Texture, plane: 'xz' | 'xy') {
  const p = plane === 'xz' ? positionWorld.xz : positionWorld.xy;
  return texture(paper, p.div(PAPER_PERIOD)).r.mul(1 / 0.93);
}

/** Vật liệu sàn Thủy Mặc: màu từ texture canvas × vân giấy theo thế giới, tự sáng theo `glow` (vẫn là vật liệu có sáng nên bóng nhân vật đổ lên được). */
export function thuyMacFloorMaterial(map: THREE.Texture, paper: THREE.Texture, glow: number): THREE.MeshStandardNodeMaterial {
  const albedo = texture(map, uv()).rgb.mul(grain(paper, 'xz'));
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  mat.colorNode = vec4(albedo, 1);
  mat.emissiveNode = albedo.mul(uniform(glow));
  return mat;
}

/** Phủ loang nhạt và mép sân lên canvas sàn đã vẽ ô/ranh khu (nhân màu: mực vẫn là mực, giấy ngả xám nhẹ; chừa trắng giấy ở mép). */
export function paintThuyMacWash(ctx: CanvasRenderingContext2D, ppm: number, half: number = DIEN_VO_HALF): void {
  const W = half * 2 * ppm;
  const r = rng(77);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (let k = 0; k < 90; k++) {
    const x = r() * W;
    const y = r() * W;
    const rad = (2 + r() * 5) * ppm;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.05 + r() * 0.08;
    g.addColorStop(0, `rgba(165,170,161,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.restore();
  // Mép sân: dải giấy sáng ở rìa, đường mực mảnh phía trong.
  const band = 1.6 * ppm;
  ctx.fillStyle = THUYMAC.paper;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(0, 0, W, band);
  ctx.fillRect(0, W - band, W, band);
  ctx.fillRect(0, 0, band, W);
  ctx.fillRect(W - band, 0, band, W);
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = THUYMAC.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(band, band, W - band * 2, W - band * 2);
  ctx.globalAlpha = 1;
}

/* ---------------------------------------------------------------- phông: trời giấy, núi mực tan, sương giấy ---------------------------------------------------------------- */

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

interface Ridge {
  /** Màu thân núi (đậm dần về gần) và độ đục tối đa. */
  color: string;
  alpha: number;
  amp: number;
  base: number;
  /** Số cụm thông mực (chỉ lớp gần). */
  pines: number;
  /** Nét mực dọc sống núi (0 = không). */
  line: number;
  /** Số lá vàng kim tuyến điểm trên tùng (0 = không). */
  gold?: number;
}

/** Một lớp núi thủy mặc: thân loang đậm ở sống núi, tan dần xuống chân vào giấy; sống núi có nét mực đứt khúc; thông là mảng mực cọ. */
function ridgeTexture(seed: number, o: Ridge): HTMLCanvasElement {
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
    ys.push(H * (o.base - o.amp * (0.55 * peaks * peaks + 0.3 * n2(x / 48) + 0.15 * n1(x / 17))));
  }
  const g = c.createLinearGradient(0, H * (o.base - o.amp), 0, H);
  g.addColorStop(0, o.color);
  g.addColorStop(0.5, o.color);
  g.addColorStop(1, 'rgba(240,234,223,0)');
  c.globalAlpha = o.alpha;
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x++) c.lineTo(x, ys[x]!);
  c.lineTo(W, H);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;
  const r = rng(seed + 99);
  if (o.line > 0) {
    c.strokeStyle = THUYMAC.ink;
    c.lineCap = 'round';
    for (let x = 0; x < W; ) {
      const seg = 14 + r() * 40;
      const gap = 6 + r() * 26;
      c.globalAlpha = o.line * (0.5 + r() * 0.5);
      c.lineWidth = 1 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, ys[Math.min(W, Math.round(x))]! + 0.8);
      for (let xx = x; xx < x + seg && xx <= W; xx += 4) c.lineTo(xx, ys[Math.round(xx)]! + 0.8);
      c.stroke();
      x += seg + gap;
    }
    c.globalAlpha = 1;
  }
  c.fillStyle = THUYMAC.ink;
  for (let k = 0; k < o.pines; k++) {
    const x = 20 + r() * (W - 40);
    const y = ys[Math.round(x)]!;
    const s = 7 + r() * 8;
    c.globalAlpha = 0.55 + r() * 0.3;
    for (let t = 0; t < 3; t++) {
      c.beginPath();
      c.moveTo(x, y - s * (1.4 + t * 0.7));
      c.lineTo(x - s * (0.55 + t * 0.15), y - s * t * 0.7);
      c.lineTo(x + s * (0.55 + t * 0.15), y - s * t * 0.7);
      c.closePath();
      c.fill();
    }
  }
  c.fillStyle = THUYMAC.gold;
  for (let k = 0; k < (o.gold ?? 0); k++) {
    const x = 20 + r() * (W - 40);
    const y = ys[Math.round(x)]! - 4 - r() * 14;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.ellipse(x, y, 3.2, 1.6, r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  return cv;
}

/** Dải sương giấy: vệt trắng ngà mềm, che chân núi cho núi "tan" vào giấy. */
function mistTexture(seed: number): HTMLCanvasElement {
  const W = 512;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const r = rng(seed);
  for (let k = 0; k < 40; k++) {
    const x = r() * W;
    const y = H * (0.35 + r() * 0.35);
    const rx = 50 + r() * 100;
    const ry = 9 + r() * 15;
    const g = c.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, 'rgba(240,234,223,0.5)');
    g.addColorStop(1, 'rgba(240,234,223,0)');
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

/** Trời giấy: gần như trắng ngà, sáng dần lên cao. */
function skyTexture(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#F6F2EA');
  g.addColorStop(1, THUYMAC.paper);
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 256);
  return cv;
}

/** Biển giấy quanh sàn: giấy ngả xám loang nhạt (đặc, che mặt đất của bản đồ nền). */
function seaTexture(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#DDD8CB';
  c.fillRect(0, 0, 512, 512);
  const r = rng(3);
  for (let k = 0; k < 120; k++) {
    const x = r() * 512;
    const y = r() * 512;
    const rr = 24 + r() * 60;
    const gg = c.createRadialGradient(x, y, 0, x, y, rr);
    gg.addColorStop(0, `rgba(165,170,161,${0.1 + r() * 0.1})`);
    gg.addColorStop(1, 'rgba(165,170,161,0)');
    c.fillStyle = gg;
    c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  return cv;
}

/**
 * Phông Thủy Mặc của Sandbox: các tấm đứng ngoài sàn về phía bắc (camera chéo nhìn từ nam), biển giấy và gờ quanh sàn. Không nhận sáng, không ghi độ sâu cho tấm
 * trong suốt, không va chạm. 9 draw call.
 */
export class ThuyMacBackdrop {
  readonly group = new THREE.Group();
  private own: { dispose(): void }[] = [];

  /** `half`: nửa cạnh sàn (m): 24 cho Sandbox cũ, 28 cho Sandbox v2. */
  constructor(heightAt: (x: number, z: number) => number, paper: THREE.Texture, half: number = DIEN_VO_HALF) {
    const baseY = heightAt(DIEN_VO_CENTER.x, DIEN_VO_CENTER.z - half) - 2;
    this.group.name = 'thuymac-backdrop';
    this.group.visible = false;
    const card = (cv: HTMLCanvasElement, w: number, h: number, x: number, y: number, z: number, order: number, opacity = 1, opaque = false) => {
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(w, h);
      const mat = new THREE.MeshBasicNodeMaterial({ transparent: !opaque, depthWrite: false, opacity });
      const t = texture(tex);
      mat.colorNode = vec4(t.rgb.mul(grain(paper, 'xy')), t.a);
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x + x, baseY + y, DIEN_VO_CENTER.z + z);
      m.renderOrder = -20 + order;
      m.frustumCulled = false;
      m.name = 'thuymac-backdrop-card';
      this.group.add(m);
      this.own.push(tex, geo, mat);
      return { m, t, w, h };
    };
    card(skyTexture(), 520, 190, 0, 60, -110, 0, 1, true);
    // Ba lớp núi: xa nhạt như loang nước, gần đậm có nét mực đứt khúc và thông.
    const ridges = [
      card(ridgeTexture(11, { color: '#A5AAA1', alpha: 0.5, amp: 0.62, base: 0.8, pines: 0, line: 0 }), 260, 70, 0, 28, -74, 1),
      card(ridgeTexture(23, { color: '#7C8884', alpha: 0.62, amp: 0.5, base: 0.82, pines: 10, line: 0.35, gold: 4 }), 210, 52, 8, 17, -52, 3),
      card(ridgeTexture(37, { color: THUYMAC.verdigris, alpha: 0.75, amp: 0.34, base: 0.88, pines: 26, line: 0.55, gold: 10 }), 170, 40, -6, 10, -37, 5),
    ];
    // Phông vẽ tay (e01–e03, `?room=v2`): ba lớp núi xa → gần đổi sang ảnh khi KTX2 về; chưa có ảnh thì giữ núi thủ tục. Chân ảnh nằm yên chỗ chân thẻ cũ.
    this.own.push({ dispose: onSbxBackdropTexture((id, tex) => {
      const r = ridges[SBX_BACKDROP_IDS.indexOf(id)];
      if (!r) return;
      r.t.value = tex;
      const bottom = r.m.position.y - r.h / 2;
      r.m.scale.y = r.w / SBX_BACKDROP_ASPECT / r.h;
      r.m.position.y = bottom + (r.h * r.m.scale.y) / 2;
    }) });
    card(mistTexture(5), 240, 40, 0, 12, -66, 2, 0.9);
    card(mistTexture(9), 200, 30, 0, 7, -44, 4, 0.85);
    const SEA_LIFT = 0.16;
    {
      const tex = new THREE.CanvasTexture(seaTexture());
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const R = 56;
      const STEP = 2;
      const n = (R * 2) / STEP;
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = -R + i * STEP;
          const z = -R + j * STEP;
          pos.push(x, heightAt(DIEN_VO_CENTER.x + x, DIEN_VO_CENTER.z + z) + SEA_LIFT, z);
          uvs.push((i / n) * 3, (j / n) * 3);
        }
      const hole = half + 0.6;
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
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicNodeMaterial();
      mat.colorNode = vec4(texture(tex, uv()).rgb.mul(grain(paper, 'xz')), 1);
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x, 0, DIEN_VO_CENTER.z);
      m.frustumCulled = false;
      m.name = 'thuymac-backdrop-sea';
      this.group.add(m);
      this.own.push(tex, geo, mat);
    }
    // Gờ thấp quanh sàn (xám lục), che chỗ giáp giữa sàn và biển giấy.
    {
      const pos: number[] = [];
      const uvs: number[] = [];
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
        const nx = dx === 0 ? sx : 0;
        const nz = dz === 0 ? sz : 0;
        const steps = half * 2;
        const base = pos.length / 3;
        for (let k = 0; k <= steps; k++) {
          const px = sx * half + dx * k;
          const pz = sz * half + dz * k;
          const ox = px + nx * out;
          const oz = pz + nz * out;
          const h = heightAt(DIEN_VO_CENTER.x + px, DIEN_VO_CENTER.z + pz);
          const ho = heightAt(DIEN_VO_CENTER.x + ox, DIEN_VO_CENTER.z + oz) + SEA_LIFT;
          pos.push(px, h + top, pz, ox, h + top, oz, ox, ho, oz);
          // u theo chiều dài (lặp mỗi 6 m), v: 0 mép trong mặt trên, 0,5 mép ngoài mặt trên, 1 chân ngoài.
          uvs.push(k / 6, 0, k / 6, 0.5, k / 6, 1);
        }
        for (let k = 0; k < steps; k++) {
          const a0 = base + k * 3;
          const b0 = a0 + 3;
          idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1, a0 + 1, b0 + 1, a0 + 2, a0 + 2, b0 + 1, b0 + 2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const ctex = new THREE.CanvasTexture(curbTexture());
      ctex.colorSpace = THREE.SRGBColorSpace;
      ctex.wrapS = ctex.wrapT = THREE.RepeatWrapping;
      const mat = new THREE.MeshBasicNodeMaterial({ map: ctex, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x, 0, DIEN_VO_CENTER.z);
      m.frustumCulled = false;
      m.name = 'thuymac-curb';
      this.group.add(m);
      this.own.push(ctex, geo, mat);
    }
    // Lá vàng kim tuyến lác đác ở mép sân (một draw call).
    const leaves = buildGoldLeaves(heightAt, 90, half);
    this.group.add(leaves.mesh);
    this.own.push(leaves);
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  dispose(): void {
    for (const d of this.own) d.dispose();
    this.own = [];
  }
}
