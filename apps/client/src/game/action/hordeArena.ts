// Đấu trường Biển Quái (H3, `?play=horde`, docs/handbook/horde.md): một BÃI TRỐNG Thủy Mặc ban ngày cho 300 quái lính tràn vào.
// Sân khấu trận thường (`dien_vo_v2`) có bục Ải Chủ, bục Luận Đạo, vật cảnh và vòng sàn đấu r 10 m nằm ngay trong vùng chạy 44 × 44 m của trận:
// camera xa nhìn thấy hết và bầy quái phải lách qua. Ở Biển Quái lớp này ẨN cả nhóm phòng đó (trả lại khi rời) và dựng:
//  - MỘT mặt giấy 120 × 120 m bám địa hình (một draw call): bãi sáng ở giữa, vành loang mực quanh mép vùng chạy (hình vuông bo góc đúng theo giới hạn
//    `plan.arena.half` của mô phỏng), ngoài nữa tan về trắng giấy (sương); nét cọ khô viền mép, cụm cỏ mực lấm tấm làm mốc cho mắt khi chạy;
//  - (mặt giấy phủ kín khung nên địa hình nền của level cũng ẩn theo: không vẽ hai lớp nền chồng nhau)
//  - rặng trúc / tùng / đá quanh mép (model Polyfork sẵn có, mỗi loại MỘT lưới gộp = một draw call), phía nam (phía camera) chỉ đá thấp
//    để không che vùng chạy.
// Chỉ là hình. Va chạm: trận Biển Quái không dùng vật cản của `dien_vo_v2` (xem `ActionStage.makeSource`), chỉ kẹp trong `arena`.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLAGS } from '../../base/flags';
import { heightAt } from '../../base/levelCtx';
import { logger } from '../../base/log';
import { adoptGltfMaterials } from '../../render/materials/world';
import { toonBandsThuymac } from '../../render/style/thuymac/actor';
import { THUYMAC, THUYMAC_FLOOR } from '../../render/style/thuymac/env';
import { dryStroke } from '../../render/style/thuymac/envBrush';
import { paperTexture, thuyMacFloorMaterial } from '../../render/style/thuymac/envPaper';
import { assets, type AssetHandle } from '../core/assets';
import type { Game } from '../engine';
import { bakeGeometry } from '../world/props';
import { inkTint } from '../world/stagePolyfork';

const log = logger('horde');

/** Tên nhóm phòng của sân khấu trận thường (`SandboxRoom.group`), ẩn khi vào Biển Quái. */
const ROOM_GROUP = 'dien-vo-room-v2';

export const HORDE_ARENA = {
  /** Cạnh mặt giấy (m): mép vùng chạy 22 m + tầm nhìn xa nhất của camera Biển Quái (≈ 32 m về bắc khi zoom xa, màn dọc) vẫn còn giấy. */
  size: 120,
  /** Bước lưới bám địa hình (m). */
  cell: 2,
  /** Bo góc của mép bãi (m) và phần nới ra ngoài giới hạn của mô phỏng (m): bốn góc vuông thật nằm trên vành loang. */
  corner: 5,
  pad: 1.2,
  /** Vành loang mực: bắt đầu trước mép, hết sau mép chừng này mét; ngoài `mist` mét thì chỉ còn trắng giấy. */
  washIn: 2.5,
  washOut: 13,
  mist: 20,
  /** Nhấc mặt giấy khỏi địa hình (m). */
  lift: 0.06,
} as const;

/** Cạnh lưới thô của lớp loang nền (điểm ảnh; 120 m / 320 = 0,375 m mỗi điểm). */
const WASH_PX = 320;
/** Chờ biên dịch trước tối đa bấy nhiêu ms rồi cứ đưa bãi vào cảnh. */
const WARM_TIMEOUT_MS = 8000;

/** Khoảng cách có dấu (m) từ điểm (x, z) tính theo tâm bãi tới mép bãi: âm = trong bãi. Hình vuông bo góc nửa cạnh `half + pad`. */
export function arenaEdgeDist(x: number, z: number, half: number): number {
  const c = HORDE_ARENA.corner;
  const b = half + HORDE_ARENA.pad - c;
  const qx = Math.abs(x) - b;
  const qz = Math.abs(z) - b;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - c;
}

export interface ArenaPlace {
  asset: string;
  /** Lệch so với tâm bãi (m). */
  x: number;
  z: number;
  yaw: number;
  scale: number;
}

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const A_TRUC = 'prop_pf_truc';
const A_TUNG = 'prop_pf_tung_da';
const A_DA = 'prop_pf_da_thai_ho';
/** Mức nhuộm mực của vật cảnh quanh bãi (0 = màu nguồn, 1 = chỉ còn mực → giấy): đậm hơn sân khấu thường để rặng cây là mảng mực, không tranh màu với trận. */
const ARENA_INK: Readonly<Record<string, number>> = { [A_TRUC]: 0.74, [A_TUNG]: 0.72, [A_DA]: 0.88 };

/**
 * Chỗ đặt vật cảnh quanh mép bãi (xác định theo `seed`). Mọi vật nằm NGOÀI giới hạn chạy ít nhất `clear` mét. Phía nam (z dương, phía camera): chỉ đá thấp,
 * thưa, vì vật cao ở đó che vùng chạy (camera nghiêng 57°: vật cao h che h × 0,65 m đất phía bắc nó).
 */
export function hordeArenaPlaces(half: number, seed = 20261203, clear = 2.4): ArenaPlace[] {
  const r = rng(seed);
  const out: ArenaPlace[] = [];
  // đi quanh chu vi theo góc; bán kính tia tới mép vuông bo góc tìm bằng chia đôi
  const edgeAt = (a: number): number => {
    let lo = 0;
    let hi = half * 2;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      if (arenaEdgeDist(Math.sin(a) * m, Math.cos(a) * m, half) < 0) lo = m;
      else hi = m;
    }
    return hi;
  };
  const N = 58;
  for (let i = 0; i < N; i++) {
    const a = ((i + (r() - 0.5) * 0.7) / N) * Math.PI * 2;
    // góc 0 = +z (nam, phía camera), π = bắc
    const south = Math.cos(a) > 0.45;
    const pick = r();
    let asset: string;
    let outBy: number;
    let scale: number;
    if (south) {
      if (pick < 0.55) continue;
      asset = A_DA;
      outBy = clear + 2 + r() * 5;
      scale = 0.8 + r() * 0.5;
    } else if (pick < 0.62) {
      asset = A_TRUC;
      outBy = clear + 0.6 + r() * 5.5;
      scale = 0.85 + r() * 0.45;
    } else if (pick < 0.82) {
      asset = A_TUNG;
      outBy = clear + 1 + r() * 4;
      scale = 0.9 + r() * 0.5;
    } else {
      asset = A_DA;
      outBy = clear + r() * 3;
      scale = 0.9 + r() * 0.8;
    }
    const d = edgeAt(a) + outBy;
    out.push({ asset, x: Math.sin(a) * d, z: Math.cos(a) * d, yaw: r() * Math.PI * 2, scale });
  }
  return out;
}

/** Nhiễu giá trị 2D mượt (0..1), hai quãng tám: cho vành loang không đều. */
function washNoise(seed: number): (x: number, y: number) => number {
  const h = (ix: number, iy: number): number => {
    let t = Math.imul(ix * 374761393 + iy * 668265263 + seed, 1274126177);
    t ^= t >>> 13;
    t = Math.imul(t, 1103515245);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  const v = (x: number, y: number): number => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = h(ix, iy);
    const b = h(ix + 1, iy);
    const c = h(ix, iy + 1);
    const d = h(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  return (x, y) => v(x, y) * 0.65 + v(x * 2.7 + 9.1, y * 2.7 - 4.3) * 0.35;
}

const hex = (s: string): [number, number, number] => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const sstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Vẽ mặt giấy của bãi lên canvas `px` × `px` (tâm bãi ở giữa canvas). */
export function paintHordeArena(cv: HTMLCanvasElement, px: number, half: number): void {
  const A = HORDE_ARENA;
  cv.width = cv.height = px;
  const ctx = cv.getContext('2d')!;
  const ppm = px / A.size;
  // loang nền vẽ ở lưới thô rồi phóng lên (đốm loang rộng ≥ 9 m nên không mất gì): 0,1 triệu điểm thay vì 4 triệu, không khựng lúc vào trận
  const wpx = WASH_PX;
  const wcv = document.createElement('canvas');
  wcv.width = wcv.height = wpx;
  const wctx = wcv.getContext('2d')!;
  const wppm = wpx / A.size;
  const img = wctx.createImageData(wpx, wpx);
  const d = img.data;
  const base = hex(THUYMAC_FLOOR.base);
  const wash = hex(THUYMAC.verdigris);
  const paper = hex(THUYMAC.paper);
  const n1 = washNoise(311);
  const n2 = washNoise(977);
  for (let y = 0; y < wpx; y++) {
    const z = (y + 0.5) / wppm - A.size / 2;
    for (let x = 0; x < wpx; x++) {
      const wx = (x + 0.5) / wppm - A.size / 2;
      const na = n1(wx * 0.11, z * 0.11);
      const nb = n2(wx * 0.045, z * 0.045);
      const sd = arenaEdgeDist(wx, z, half) + (na - 0.5) * 3.2;
      // bãi: giấy nền, đốm loang rất nhẹ; giữa bãi sáng hơn một chút
      const lite = 1 + (nb - 0.5) * 0.07 + (1 - sstep(4, half, Math.hypot(wx, z))) * 0.035;
      // vành loang mực quanh mép, đậm nhất ngay ngoài mép rồi nhạt dần
      const band = sstep(-A.washIn, 1.2, sd) * (1 - sstep(3, A.washOut + nb * 5, sd));
      const k = band * (0.5 + na * 0.25);
      // ngoài xa: trắng giấy (sương)
      const m = sstep(A.washOut * 0.55, A.mist, sd) * 0.95;
      const o = (y * wpx + x) * 4;
      for (let c = 0; c < 3; c++) {
        let v = base[c]! * lite;
        v += (wash[c]! - v) * k;
        v += (paper[c]! - v) * m;
        d[o + c] = v;
      }
      d[o + 3] = 255;
    }
  }
  wctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(wcv, 0, 0, px, px);

  const r = rng(4411);
  const C = px / 2;
  // nét cọ khô viền mép bãi: nhiều nét ngắn nối nhau, chừa khe, hai lớp lệch nhau
  const edgeR = (a: number, off: number): number => {
    let lo = 0;
    let hi = half * 2.2;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (arenaEdgeDist(Math.sin(a) * mid, Math.cos(a) * mid, half) < off) lo = mid;
      else hi = mid;
    }
    return hi;
  };
  for (let layer = 0; layer < 2; layer++) {
    let a = r() * 0.5;
    while (a < Math.PI * 2) {
      const len = 0.25 + r() * 0.5;
      const off = layer === 0 ? 0.2 + r() * 0.5 : 1.3 + r() * 1.4;
      const pts: [number, number][] = [];
      const steps = Math.max(6, Math.round(len * half * ppm * 0.3));
      for (let i = 0; i <= steps; i++) {
        const aa = a + (len * i) / steps;
        const rr = edgeR(aa, off + Math.sin(aa * 9 + layer) * 0.25);
        pts.push([C + Math.sin(aa) * rr * ppm, C + Math.cos(aa) * rr * ppm]);
      }
      dryStroke(ctx, pts, { w: (layer === 0 ? 0.55 : 0.3) * ppm * (0.7 + r() * 0.6), color: THUYMAC.ink, alpha: layer === 0 ? 0.5 : 0.28, seed: 100 + Math.floor(r() * 1e6), dry: 0.5 });
      a += len + 0.04 + r() * 0.22;
    }
  }
  // cụm cỏ mực lấm tấm trong bãi (mốc cho mắt khi chạy trên giấy trống) và dày hơn ở vành mép
  ctx.lineCap = 'round';
  ctx.strokeStyle = THUYMAC.ink;
  const tufts = Math.round(half * half * 0.42);
  for (let i = 0; i < tufts; i++) {
    const wx = (r() * 2 - 1) * (half + 9);
    const wz = (r() * 2 - 1) * (half + 9);
    const sd = arenaEdgeDist(wx, wz, half);
    if (sd > 8) continue;
    if (sd < -3 && r() < 0.55) continue;
    const cx = C + wx * ppm;
    const cy = C + wz * ppm;
    const blades = 2 + Math.floor(r() * 3);
    const h = (0.16 + r() * 0.22) * ppm * (sd > -3 ? 1.5 : 1);
    ctx.globalAlpha = sd > -3 ? 0.3 + r() * 0.25 : 0.14 + r() * 0.16;
    ctx.lineWidth = Math.max(1, ppm * 0.035);
    for (let b = 0; b < blades; b++) {
      const lean = (b - (blades - 1) / 2) * 0.5 + (r() - 0.5) * 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + b * 1.5, cy);
      ctx.quadraticCurveTo(cx + b * 1.5 + lean * h * 0.3, cy - h * 0.6, cx + b * 1.5 + lean * h, cy - h);
      ctx.stroke();
    }
  }
  // vài đốm mực loang nhỏ trong bãi
  ctx.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 46; i++) {
    const wx = (r() * 2 - 1) * half;
    const wz = (r() * 2 - 1) * half;
    const rad = (0.8 + r() * 2.6) * ppm;
    const g = ctx.createRadialGradient(C + wx * ppm, C + wz * ppm, 0, C + wx * ppm, C + wz * ppm, rad);
    g.addColorStop(0, `rgba(150,158,150,${0.1 + r() * 0.12})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(C + wx * ppm - rad, C + wz * ppm - rad, rad * 2, rad * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

export class HordeArena {
  readonly group = new THREE.Group();
  /** Mặt giấy đã biên dịch trước (hoặc hết giờ chờ): trận được phép chạy. */
  ready = false;
  private readonly own: { dispose(): void }[] = [];
  private handles: AssetHandle[] = [];
  private hidden: THREE.Object3D[] = [];
  private gone = false;
  /** Mặt giấy đã thật sự nằm trong cảnh. */
  private shown = false;
  /** Số draw call của bãi (mặt giấy + mỗi loại vật cảnh một lưới). */
  draws = 0;
  triangles = 0;

  /** `extra`: lưới đi kèm (dấu đọc trận) được biên dịch trước và vào cảnh cùng lúc với mặt giấy; chủ của nó tự dispose. */
  constructor(
    private readonly eng: Game,
    private readonly arena: { cx: number; cz: number; half: number },
    private readonly low: boolean,
    private readonly extra: THREE.Object3D | null = null,
  ) {
    this.group.name = 'horde-arena';
    const A = HORDE_ARENA;
    const cv = document.createElement('canvas');
    paintHordeArena(cv, low ? 1024 : 2048, arena.half);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const seg = A.size / A.cell;
    const geo = new THREE.PlaneGeometry(A.size, A.size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + arena.cx;
      const z = pos.getZ(i) + arena.cz;
      pos.setXYZ(i, x, heightAt(x, z) + A.lift, z);
    }
    geo.computeVertexNormals();
    const paper = paperTexture();
    const mat = thuyMacFloorMaterial(tex, paper, THUYMAC.glow);
    const ground = new THREE.Mesh(geo, mat);
    ground.name = 'horde-arena-ground';
    ground.receiveShadow = true;
    ground.matrixAutoUpdate = false;
    this.group.add(ground);
    this.own.push(tex, geo, paper, mat);
    this.draws = 1;
    this.triangles = seg * seg * 2;
    void this.enter();
  }

  /** Biên dịch trước pipeline của mặt giấy (+ lưới đi kèm) trên đường nạp rồi mới đưa vào cảnh và ẩn sân cũ: không khựng khung, không đổi nền giữa trận. */
  private async enter(): Promise<void> {
    const { eng } = this;
    const pre = new THREE.Group();
    pre.add(this.group);
    if (this.extra) pre.add(this.extra);
    // có trần chờ: hàng đợi biên dịch kẹt (tab nền) thì thôi chờ; lượt biên dịch tới muộn gắn `pre` vào cảnh rồi gỡ ra (kéo theo cả nhóm) nên vẫn đợi nó xong mới gắn thật
    const warm = eng.warmObject(pre).catch(() => undefined);
    await Promise.race([warm, new Promise<void>((r) => setTimeout(r, WARM_TIMEOUT_MS))]);
    if (this.gone || eng.disposed) return;
    this.ready = true;
    await warm;
    if (this.gone || eng.disposed) return;
    eng.scene.add(this.group);
    if (this.extra) eng.scene.add(this.extra);
    this.shown = true;
    this.hideRoom();
    void this.dress();
  }

  /**
   * Ẩn nhóm phòng của sân khấu trận thường và địa hình nền (mặt giấy 120 m phủ kín mọi thứ camera Biển Quái nhìn thấy; camera không bao giờ thấy chân trời).
   * Gọi mỗi khung: phòng có thể dựng sau bãi; chỉ vài phép so sánh.
   */
  hideRoom(): void {
    if (!this.shown || this.gone) return;
    const room = this.eng.vdWonders?.group;
    if (room && room.name === ROOM_GROUP) this.hide(room);
    const terrain = this.eng.terrain?.group;
    if (terrain) this.hide(terrain);
  }

  private hide(o: THREE.Object3D): void {
    if (!o.visible) return;
    o.visible = false;
    if (!this.hidden.includes(o)) this.hidden.push(o);
  }

  /** Rặng vật cảnh quanh mép: nạp model sẵn có, gộp mọi chỗ đặt của một loại thành một lưới. Thiếu asset thì bãi vẫn dùng được (chỉ thiếu rặng). */
  private async dress(): Promise<void> {
    const by = new Map<string, ArenaPlace[]>();
    for (const p of hordeArenaPlaces(this.arena.half)) by.set(p.asset, [...(by.get(p.asset) ?? []), p]);
    try {
      await assets.attach(this.eng.renderer);
    } catch (e) {
      log.warn('bãi Biển Quái: không nạp được vật cảnh:', e);
      return;
    }
    for (const [asset, places] of by) {
      let h: AssetHandle;
      try {
        h = await assets.acquire(asset, { priority: 0 });
      } catch {
        continue;
      }
      if (this.gone || this.eng.disposed) {
        h.release();
        return;
      }
      this.handles.push(h);
      const root = h.scene;
      const mats = adoptGltfMaterials(root, (m) => {
        m.color.setScalar(0.5);
        return FLAGS.thuymac ? toonBandsThuymac(m) : m;
      });
      this.own.push(...mats);
      root.updateMatrixWorld(true);
      const parts: THREE.BufferGeometry[] = [];
      let material: THREE.Material | null = null;
      for (const p of places) {
        const x = this.arena.cx + p.x;
        const z = this.arena.cz + p.z;
        const m4 = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(_up, p.yaw), new THREE.Vector3(p.scale, p.scale, p.scale));
        root.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || Array.isArray(mesh.material) || (typeof o.userData.lod === 'number' && o.userData.lod !== 0)) return;
          material ??= mesh.material;
          parts.push(bakeGeometry(mesh.geometry, new THREE.Matrix4().multiplyMatrices(m4, mesh.matrixWorld)));
        });
      }
      if (!parts.length || !material) continue;
      const geo = parts.length === 1 ? parts[0]! : mergeGeometries(parts, false);
      if (parts.length > 1) for (const g of parts) g.dispose();
      if (!geo) continue;
      const ink = ARENA_INK[asset] ?? 0.8;
      const col = geo.getAttribute('color');
      if (ink > 0 && col) {
        const f = new Float32Array(col.count * col.itemSize);
        for (let i = 0; i < col.count; i++) for (let c = 0; c < col.itemSize; c++) f[i * col.itemSize + c] = col.getComponent(i, c);
        inkTint(f, col.itemSize, ink);
        geo.setAttribute('color', new THREE.BufferAttribute(f, col.itemSize));
      }
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = 'horde-arena-' + asset;
      // rặng cây ở ngoài vùng chạy: bóng đổ chỉ để đẹp, bỏ ở chất lượng thấp (đỡ một lượt vẽ vào shadow map)
      mesh.castShadow = !this.low;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      this.own.push(geo);
      await this.eng.warmObject(mesh).catch(() => undefined);
      if (this.gone || this.eng.disposed) return;
      this.group.add(mesh);
      this.draws++;
      this.triangles += (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
    }
  }

  dispose(): void {
    this.gone = true;
    this.group.removeFromParent();
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
    for (const o of this.own) o.dispose();
    this.own.length = 0;
    for (const h of this.handles) h.release();
    this.handles = [];
  }
}

const _up = new THREE.Vector3(0, 1, 0);
