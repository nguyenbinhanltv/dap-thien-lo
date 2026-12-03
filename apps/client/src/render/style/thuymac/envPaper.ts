import * as THREE from 'three/webgpu';
import { color, max, mix, positionWorld, sin, smoothstep, texture, time, uniform, uv, vec2, vec4 } from 'three/tsl';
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

/**
 * Sắc độ sàn của SÂN KHẤU TRẬN (game idle): sàn phẳng một tông thì người đánh không có chỗ "neo". Hai lớp, vẽ sau loang nền và trước nét cọ:
 * (1) ngoài vùng giao chiến sàn sáng dần về trắng giấy (rìa sân hòa vào biển sương của phông); (2) quanh mỗi vùng giao chiến `spots` một vành loang mực
 * nhạt, lệch và không đều (đốm nhân màu), chừa tâm sáng: mực dồn về nơi có trận như một mảng loang dưới chân. `spots` theo toạ độ thế giới, `r` bán kính vùng.
 */
export function paintStageFocus(ctx: CanvasRenderingContext2D, ppm: number, half: number, spots: readonly { x: number; z: number; r: number; k?: number }[]): void {
  const W = half * 2 * ppm;
  const px = (x: number, z: number): [number, number] => [(x - DIEN_VO_CENTER.x + half) * ppm, (z - DIEN_VO_CENTER.z + half) * ppm];
  const main = spots[0];
  if (!main) return;
  ctx.save();
  // (1) rìa sáng dần: trong 1,3 r giữ nguyên, tới 2,7 r thì 60% trắng giấy.
  {
    const [cx, cy] = px(main.x, main.z);
    const g = ctx.createRadialGradient(cx, cy, main.r * 1.3 * ppm, cx, cy, main.r * 2.7 * ppm);
    g.addColorStop(0, 'rgba(240,234,223,0)');
    g.addColorStop(1, 'rgba(240,234,223,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
  }
  // (2) vành loang quanh từng vùng: đốm mềm nhân màu rải theo vành 0,7–1,25 r, dày hơn ở một phía (lệch tây bắc) cho có nhịp.
  ctx.globalCompositeOperation = 'multiply';
  spots.forEach((s, i) => {
    const r = rng(9100 + i * 17);
    const [cx, cy] = px(s.x, s.z);
    const k = s.k ?? 1;
    for (let n = 0; n < 64; n++) {
      const a = r() * Math.PI * 2;
      const lean = 0.55 + 0.45 * Math.max(0, Math.cos(a - Math.PI * 1.2));
      const d = s.r * (0.7 + r() * 0.55) * ppm;
      const rad = (1.4 + r() * 3.2) * (s.r / 10) * ppm;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(128,136,130,${((0.07 + r() * 0.1) * lean * k).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
  ctx.restore();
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

/**
 * Một lớp núi thủy mặc: thân loang đậm ở sống núi, tan dần xuống chân vào giấy; sống núi có nét mực đứt khúc; thông là mảng mực cọ.
 * `W`×`H` cỡ canvas, `k` tỉ lệ nét (chu kỳ đỉnh, cỡ thông, bề dày nét) so với bản 1024×256.
 */
function ridgeTexture(seed: number, o: Ridge, W = 1024, H = 256, k = 1): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const n1 = noise1(seed);
  const n2 = noise1(seed + 7);
  const ys: number[] = [];
  for (let x = 0; x <= W; x++) {
    const peaks = 1 - Math.abs(n1(x / (150 * k)) * 2 - 1);
    ys.push(H * (o.base - o.amp * (0.55 * peaks * peaks + 0.3 * n2(x / (48 * k)) + 0.15 * n1(x / (17 * k)))));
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
      const seg = (14 + r() * 40) * k;
      const gap = (6 + r() * 26) * k;
      c.globalAlpha = o.line * (0.5 + r() * 0.5);
      c.lineWidth = (1 + r() * 1.6) * Math.sqrt(k);
      c.beginPath();
      c.moveTo(x, ys[Math.min(W, Math.round(x))]! + 0.8);
      for (let xx = x; xx < x + seg && xx <= W; xx += 4) c.lineTo(xx, ys[Math.round(xx)]! + 0.8);
      c.stroke();
      x += seg + gap;
    }
    c.globalAlpha = 1;
  }
  c.fillStyle = THUYMAC.ink;
  for (let i = 0; i < o.pines; i++) {
    const x = 20 + r() * (W - 40);
    const y = ys[Math.round(x)]!;
    const s = (7 + r() * 8) * k;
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
  for (let i = 0; i < (o.gold ?? 0); i++) {
    const x = 20 + r() * (W - 40);
    const y = ys[Math.round(x)]! - (4 + r() * 14) * k;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.ellipse(x, y, 3.2 * k, 1.6 * k, r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  return cv;
}

/** Dải sương giấy: vệt trắng ngà mềm, che chân núi cho núi "tan" vào giấy. `wrap`: vẽ lặp liền theo chiều ngang (cho dải sương trôi). */
function mistTexture(seed: number, wrap = false): HTMLCanvasElement {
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
    for (const ox of wrap ? [-W, 0, W] : [0]) {
      c.save();
      c.translate(x + ox, y);
      c.scale(1, ry / rx);
      c.translate(-x, -y);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, rx, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
  return cv;
}

/** Vân sương lặp liền 256² (kênh đỏ 0..1): đốm mềm tần thấp, lấy mẫu hai lần lệch nhịp cho sương trôi trên biển giấy. */
function mistTileTexture(): THREE.CanvasTexture {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, N, N);
  const r = rng(515);
  for (let k = 0; k < 26; k++) {
    const x = r() * N;
    const y = r() * N;
    const rad = 26 + r() * 54;
    const a = 0.22 + r() * 0.2;
    for (const ox of [-N, 0, N])
      for (const oy of [-N, 0, N]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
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
 * Bố cục phông. `lab` (phòng tập): núi cao 40–70 m đứng xa, chỉ thấy khi camera nhìn ngang. `stage` (sân khấu trận của game idle, camera chéo nhìn xuống ~24°):
 * ba lớp núi THẤP và GẦN mép bắc (núi thu nhỏ theo phép phối cảnh cưỡng bức: thông chỉ cao ~0,7 m nên đọc là núi xa), sống núi nằm gọn trong dải trên của khung;
 * hai dải sương trôi chậm; biển giấy rộng hơn, nhạt dần về xa (viễn cận không khí) và có vân sương trôi.
 */
export type BackdropLayout = 'lab' | 'stage';

/**
 * Ba lớp núi của bố cục `stage` (xa → gần, cùng thứ tự `SBX_BACKDROP_IDS`). Mỗi tấm cao `h` mét, chân chìm `sink` mét dưới mặt đất (phần giấy trống ở đáy ảnh),
 * đứng cách mép bắc sàn `out` mét, lệch ngang `x` mét; ảnh (tỉ lệ `SBX_BACKDROP_ASPECT`) lặp GƯƠNG `rep` lần theo chiều ngang nên bề rộng tấm = h × tỉ lệ × rep.
 * Số đo chọn theo camera đạo diễn (`DIRECTOR_DEFAULT`: nghiêng 0,40 rad, FOV 40°, cách 20 m): tia mép trên khung cao ~6,6 m ở lớp gần, ~5,8 m ở lớp giữa,
 * ~4,6 m ở lớp xa (khi camera vào sát 13,6 m: 4,4 / 3,6 / 2,4 m), nên sống núi các lớp nằm trong dải trên của khung và lớp gần vươn ra ngoài mép trên.
 */
/** Sương sát sàn của bố cục `stage`: cao trên mặt đất `lift` m; trong `clear` × bán kính vùng giao chiến thì trong suốt, từ `full` × bán kính trở ra đạt độ đục `alpha`. */
export const FLOOR_MIST = { lift: 0.3, clear: 1.05, full: 1.9, alpha: 0.5 } as const;

export const STAGE_RIDGES = [
  { h: 6, sink: 1.2, rep: 6, out: 46, x: 0 },
  { h: 8.5, sink: 1.7, rep: 3, out: 22, x: 6 },
  { h: 11, sink: 2.2, rep: 3, out: 7, x: 0 },
] as const;

/**
 * Phông Thủy Mặc của Sandbox: các tấm đứng ngoài sàn về phía bắc (camera chéo nhìn từ nam), biển giấy và gờ quanh sàn. Không nhận sáng, không ghi độ sâu cho tấm
 * trong suốt, không va chạm. 9 draw call (cả hai bố cục).
 */
export class ThuyMacBackdrop {
  readonly group = new THREE.Group();
  private own: { dispose(): void }[] = [];

  /** `half`: nửa cạnh sàn (m): 24 cho Sandbox cũ, 28 cho Sandbox v2. `layout`: xem `BackdropLayout`. */
  constructor(
    heightAt: (x: number, z: number) => number,
    paper: THREE.Texture,
    half: number = DIEN_VO_HALF,
    layout: BackdropLayout = 'lab',
    /** Bố cục `stage`: các vùng giao chiến (toạ độ thế giới, bán kính m) được chừa trống khỏi sương sát sàn. */
    focus: readonly { x: number; z: number; r: number }[] = [],
  ) {
    const stage = layout === 'stage';
    const baseY = heightAt(DIEN_VO_CENTER.x, DIEN_VO_CENTER.z - half) - 2;
    this.group.name = 'thuymac-backdrop';
    this.group.visible = false;
    /** `drift`: tốc độ trôi ngang của texture (vòng/giây theo bề rộng tấm; 0 = đứng yên). */
    const card = (cv: HTMLCanvasElement, w: number, h: number, x: number, y: number, z: number, order: number, opacity = 1, opaque = false, drift = 0, mirror = 0, foot = 0) => {
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      if (drift) tex.wrapS = THREE.RepeatWrapping;
      if (mirror) tex.wrapS = THREE.MirroredRepeatWrapping;
      const geo = new THREE.PlaneGeometry(w, h);
      // Tấm đặc (trời giấy) GHI độ sâu: không thì địa hình xa của bản đồ nền (vẽ sau) đè lên trời thành một dải tối ở mép trên khung.
      const mat = new THREE.MeshBasicNodeMaterial({ transparent: !opaque, depthWrite: opaque, opacity });
      // `mirror`: lặp gương `mirror` lần theo chiều ngang (mép ảnh tự khớp, không cần ảnh lặp liền).
      // `flip`: lật trục v. Canvas (flipY) để 0; texture KTX2 (không flipY, hàng đầu là đỉnh ảnh) đặt 1, không thì núi vẽ tay chúc đỉnh xuống.
      const flip = uniform(0);
      const st = uv();
      // Lặp gương cho hai nửa đối xứng y hệt ở chỗ nối: bẻ nhẹ theo chiều ngang (bề rộng mỗi lần lặp khác nhau) và co giãn chiều cao theo sóng chậm dọc tấm
      // (liên tục, không bậc) để mỗi bản lặp có dáng riêng. `order` làm pha nên ba lớp không bẻ cùng nhịp.
      const u = mirror ? st.x.mul(mirror).add(sin(st.x.mul(7.3).add(order)).mul(0.17)) : drift ? st.x.add(time.mul(drift)) : st.x;
      const v = mirror ? st.y.div(sin(st.x.mul(11.1).add(order * 2.3)).mul(0.2).add(1)).min(1) : st.y;
      const t = texture(tex, vec2(u, mix(v, v.oneMinus(), flip)));
      // `foot` (0..1 theo chiều cao tấm): chân tấm trong suốt tới mức đó rồi hiện dần, để núi tan vào biển sương thay vì cắt một đường ngang ở mặt đất.
      mat.colorNode = vec4(t.rgb.mul(grain(paper, 'xy')), foot ? t.a.mul(smoothstep(foot, foot + 0.14, st.y)) : t.a);
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x + x, baseY + y, DIEN_VO_CENTER.z + z);
      m.renderOrder = -20 + order;
      m.frustumCulled = false;
      m.name = 'thuymac-backdrop-card';
      this.group.add(m);
      this.own.push(tex, geo, mat);
      return { m, t, w, h, flip };
    };
    card(skyTexture(), 520, 190, 0, 60, -110, 0, 1, true);
    // Ba lớp núi: xa nhạt như loang nước, gần đậm có nét mực đứt khúc và thông.
    /** Tấm núi thứ `i` của bố cục `stage` (`STAGE_RIDGES`): núi thủ tục một ô 1024×192 lặp gương, đổi sang ảnh vẽ tay khi KTX2 về. */
    const low = (i: number, seed: number, o: Ridge, order: number) => {
      const L = STAGE_RIDGES[i]!;
      return card(ridgeTexture(seed, o, 1024, 192, 0.75), L.h * SBX_BACKDROP_ASPECT * L.rep, L.h, L.x, 2 - L.sink + L.h / 2, -(half + L.out), order, 1, false, 0, L.rep, L.sink / L.h);
    };
    const ridges = stage
      ? [
          low(0, 11, { color: '#A5AAA1', alpha: 0.55, amp: 0.42, base: 0.8, pines: 0, line: 0 }, 1),
          low(1, 23, { color: '#7C8884', alpha: 0.7, amp: 0.5, base: 0.8, pines: 10, line: 0.35, gold: 2 }, 3),
          low(2, 37, { color: THUYMAC.verdigris, alpha: 0.86, amp: 0.4, base: 0.8, pines: 18, line: 0.6, gold: 4 }, 5),
        ]
      : [
          card(ridgeTexture(11, { color: '#A5AAA1', alpha: 0.5, amp: 0.62, base: 0.8, pines: 0, line: 0 }), 260, 70, 0, 28, -74, 1),
          card(ridgeTexture(23, { color: '#7C8884', alpha: 0.62, amp: 0.5, base: 0.82, pines: 10, line: 0.35, gold: 4 }), 210, 52, 8, 17, -52, 3),
          card(ridgeTexture(37, { color: THUYMAC.verdigris, alpha: 0.75, amp: 0.34, base: 0.88, pines: 26, line: 0.55, gold: 10 }), 170, 40, -6, 10, -37, 5),
        ];
    // Phông vẽ tay (e01–e03, `?room=v2`): ba lớp núi xa → gần đổi sang ảnh khi KTX2 về; chưa có ảnh thì giữ núi thủ tục. Chân ảnh nằm yên chỗ chân thẻ cũ.
    this.own.push({ dispose: onSbxBackdropTexture((id, tex) => {
      const r = ridges[SBX_BACKDROP_IDS.indexOf(id)];
      if (!r) return;
      r.t.value = tex;
      r.flip.value = tex.flipY ? 0 : 1;
      // `stage`: tấm đã dựng đúng tỉ lệ ảnh × số lần lặp gương, không co lại.
      if (stage) return;
      const bottom = r.m.position.y - r.h / 2;
      r.m.scale.y = r.w / SBX_BACKDROP_ASPECT / r.h;
      r.m.position.y = bottom + (r.h * r.m.scale.y) / 2;
    }) });
    if (stage) {
      // Hai dải sương thấp trôi ngược chiều nhau: một dải giữa núi giữa và núi gần, một dải trước chân núi gần (che chỗ giáp biển giấy).
      card(mistTexture(5, true), 190, 5, 0, 2 - 0.4 + 2.5, -(half + 16), 4, 0.85, false, 0.0016);
      card(mistTexture(9, true), 170, 2.4, 0, 2 - 0.5 + 1.2, -(half + 3.5), 6, 0.75, false, -0.0024);
    } else {
      card(mistTexture(5), 240, 40, 0, 12, -66, 2, 0.9);
      card(mistTexture(9), 200, 30, 0, 7, -44, 4, 0.85);
    }
    const SEA_LIFT = stage ? 0.3 : 0.16;
    {
      const tex = new THREE.CanvasTexture(seaTexture());
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      // `stage`: biển giấy phải phủ tới sau lớp núi xa (camera thấy mặt đất tới ~100 m).
      const R = stage ? 104 : 56;
      const STEP = stage ? 4 : 2;
      const n = (R * 2) / STEP;
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = -R + i * STEP;
          const z = -R + j * STEP;
          pos.push(x, heightAt(DIEN_VO_CENTER.x + x, DIEN_VO_CENTER.z + z) + SEA_LIFT, z);
          uvs.push((i / n) * (R / 56) * 3, (j / n) * (R / 56) * 3);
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
      const sea = texture(tex, uv()).rgb.mul(grain(paper, 'xz'));
      if (stage) {
        // Viễn cận không khí: càng xa sàn càng tan về trắng giấy; vân sương trôi chậm (hai lớp lệch nhịp nhân nhau) vén lên từng mảng.
        const mistTile = mistTileTexture();
        this.own.push(mistTile);
        const far = smoothstep(half + 0.5, half + 9, positionWorld.xz.sub(vec2(DIEN_VO_CENTER.x, DIEN_VO_CENTER.z)).length());
        const a = texture(mistTile, positionWorld.xz.div(41).add(vec2(time.mul(0.007), 0))).r;
        const b = texture(mistTile, positionWorld.xz.div(19).add(vec2(time.mul(-0.004), time.mul(0.0025)))).r;
        const wisp = smoothstep(0.1, 0.5, a.mul(b).mul(2.2));
        mat.colorNode = vec4(mix(sea, color(THUYMAC.paper).mul(grain(paper, 'xz')), max(far, wisp.mul(0.75))), 1);
      } else mat.colorNode = vec4(sea, 1);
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
    if (stage && focus.length) {
      // Sương sát sàn (một draw call): tấm mỏng nằm trên sàn 0,3 m, vân sương hai lớp trôi lệch nhịp; trong vùng giao chiến trong suốt hẳn, ra vòng ngoài dày dần,
      // nên chân vật cảnh và quái vừa bước vào được sương che mềm còn chỗ đánh vẫn rõ. Không ghi độ sâu, không nhận sáng.
      const STEP = 4;
      const n = (half * 2) / STEP;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const x = -half + i * STEP;
          const z = -half + j * STEP;
          pos.push(x, heightAt(DIEN_VO_CENTER.x + x, DIEN_VO_CENTER.z + z) + FLOOR_MIST.lift, z);
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a0 = j * (n + 1) + i;
          idx.push(a0, a0 + n + 1, a0 + 1, a0 + 1, a0 + n + 1, a0 + n + 2);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const tile = mistTileTexture();
      const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
      // Độ đục vòng ngoài = nhỏ nhất theo mọi vùng: chỗ nào gần một vùng giao chiến thì trong.
      const ring = focus
        .map((f) => smoothstep(f.r * FLOOR_MIST.clear, f.r * FLOOR_MIST.full, positionWorld.xz.sub(vec2(f.x, f.z)).length()))
        .reduce((p, q) => p.min(q));
      const a = texture(tile, positionWorld.xz.div(23).add(vec2(time.mul(0.011), time.mul(0.003)))).r;
      const b = texture(tile, positionWorld.xz.div(9.5).add(vec2(time.mul(-0.007), time.mul(0.005)))).r;
      mat.colorNode = vec4(color(THUYMAC.paper), smoothstep(0.08, 0.5, a.mul(b).mul(2.4)).mul(ring).mul(FLOOR_MIST.alpha));
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(DIEN_VO_CENTER.x, 0, DIEN_VO_CENTER.z);
      m.frustumCulled = false;
      // Trước mọi lớp trong suốt trên sàn (bóng tiếp xúc boss −4, vết mực −2/−3, decal −1, vạch báo 0): sương không phủ mờ chúng; vẫn sau trời/núi xa.
      m.renderOrder = -6;
      m.name = 'thuymac-floor-mist';
      this.group.add(m);
      this.own.push(geo, tile, mat);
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
