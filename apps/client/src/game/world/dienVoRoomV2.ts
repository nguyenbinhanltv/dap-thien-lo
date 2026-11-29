import * as THREE from 'three/webgpu';
import { vertexColor, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DV2_ARENA_RINGS,
  DV2_CENTER,
  DV2_CROWD,
  DV2_FX_TILES,
  DV2_HALF,
  DV2_POND,
  DV2_PROPS,
  DV2_RULER,
  DV2_STRUCTS,
  DV2_SURFACE_TILES,
  DV2_ZONES,
  SBX_PROP_DEFS,
  dv2RulerAt,
  type Dv2Prop,
  type Dv2Struct,
  type Dv2Zone,
} from '@dtl/shared';
import { DIEN_VO_FLOORS, type DienVoFloor } from './dienVoRoom';
import { FLAGS } from '../../base/flags';
import { THUYMAC, THUYMAC_FLOOR } from '../../render/style/thuymac/env';
import { paintThuyMacBrush } from '../../render/style/thuymac/envBrush';
import { paintThuyMacWash, paperTexture, thuyMacFloorMaterial, ThuyMacBackdrop } from '../../render/style/thuymac/envPaper';

/**
 * Sandbox v2 (Thủy Mặc Thí Luyện Đài, `?room=v2`, level `dien_vo_v2`): sàn 56 × 56 m theo sơ đồ a03. Layout/va chạm ở `@dtl/shared` (`props.dienvo.v2.ts`), file này chỉ dựng HÌNH.
 * - Sàn: MỘT texture canvas (ranh khu, vòng thước, đường thước + số, bốn tấm nền mẫu, năm ô mặt sàn, ao nước nông) → một draw call, vật liệu giấy của Thủy Mặc.
 * - Dốc, bậc, tường: MỘT mesh hợp nhất (màu theo đỉnh). Vật cần Tripo: khối TẠM dựng bằng code (đúng kích thước `SBX_PROP_DEFS`), MỘT mesh hợp nhất; id ổn định
 *   `sbx_prop_*_v01` nằm trong `placeholders` để về sau thay bằng GLB (xem `docs/handbook/sandbox-v2.md`, danh sách chờ Tripo).
 * - Không đỏ/cam (Q9, HPL2). Chỉ là hình: va chạm và điểm gọi quái do server quyết từ cùng dữ liệu.
 */
export interface DienVoRoomV2Input {
  heightAt(x: number, z: number): number;
  zoneName(id: string): string;
  /** Nhãn mốc thước, ví dụ `t('dienvo.ruler.m', { n: 5 })` → "5 m". */
  rulerLabel(m: number): string;
  font: string;
}

const PPM = 32;
const SIZE = DV2_HALF * 2;
const SEG = 28;
const LIFT = 0.05;

/** Màu mặt sàn (xám giấy, không bão hòa; không đỏ/cam). */
const SURFACE_COLOR = { stone: '#a6a499', grass: '#8a9a78', dirt: '#9b9080', sand: '#cdc4a8', wood: '#8f8068', water: '#93a9ab' } as const;

/** Tọa độ thế giới → điểm ảnh trên canvas sàn. */
export const dv2Px = (x: number, z: number): [number, number] => [(x - DV2_CENTER.x + DV2_HALF) * PPM, (z - DV2_CENTER.z + DV2_HALF) * PPM];

interface FloorPal {
  base: string;
  tile: string;
  line: string;
  text: string;
  glow: number;
}

const STONE = '#98978b';
const INK_WALL = '#66736f';

function drawZoneLine(ctx: CanvasRenderingContext2D, z: Dv2Zone, pal: FloorPal): void {
  const [cx, cy] = dv2Px(z.x, z.z);
  ctx.strokeStyle = pal.line;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (z.r) ctx.arc(cx, cy, z.r * PPM, 0, Math.PI * 2);
  else ctx.rect(cx - (z.hx ?? 2) * PPM, cy - (z.hz ?? 2) * PPM, (z.hx ?? 2) * PPM * 2, (z.hz ?? 2) * PPM * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawZoneName(ctx: CanvasRenderingContext2D, z: Dv2Zone, name: string, font: string, pal: FloorPal): void {
  const [cx, cy] = dv2Px(z.x, z.z);
  // Nhãn đặt trong khu, sát mép nam; khu hẹp dọc (hành lang/thước) đặt giữa.
  let ly = cy + (z.r ? z.r - 1.1 : (z.hz ?? 2) - 0.9) * PPM;
  if (z.id === 'props') ly = cy + (z.hz ?? 2) * PPM - 1.4 * PPM;
  if (z.id === 'thuoc') return; // nhãn thước là số mốc
  if (z.id === 'cong') ly = cy + 0.8 * PPM;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = pal.text;
  ctx.font = `700 ${Math.round(PPM * (z.id === 'props' ? 0.85 : 1))}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, cx, ly);
  ctx.globalAlpha = 1;
}

/** Kích thước dùng trong nhóm vật tạm. */
interface Piece {
  geo: THREE.BufferGeometry;
}

function colored(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = geo.attributes.position!.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

/** Hộp (w × h × d) đặt đáy ở y = 0, tâm tại (x, z) cục bộ. */
function boxAt(w: number, h: number, d: number, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y + h / 2, z);
  return colored(g.toNonIndexed(), color);
}

/**
 * Khối tạm của từng id Tripo: hình đơn giản ĐÚNG kích thước ngoài (rộng × sâu × cao, `s` đã nhân). Thay bằng GLB: thêm nhánh nạp theo id ở `DienVoRoomV2.buildProps`
 * và bỏ id đó khỏi bảng này; collider không đổi (nằm ở `@dtl/shared`).
 */
const PLACEHOLDER: Record<string, (s: number) => Piece[]> = {
  sbx_prop_cong_v01: () => {
    const { w, d, h } = SBX_PROP_DEFS.sbx_prop_cong_v01!;
    return [
      { geo: boxAt(0.8, h, d, INK_WALL, -2, 0) },
      { geo: boxAt(0.8, h, d, INK_WALL, 2, 0) },
      { geo: boxAt(w, 0.5, d, STONE, 0, h - 0.5) },
      { geo: boxAt(w + 0.8, 0.22, d + 0.6, '#6f7b77', 0, h) },
      { geo: boxAt(3.2, 0.3, 0.2, THUYMAC.gold, 0, h - 0.85) },
    ];
  },
  sbx_prop_buc_boss_v01: () => {
    const g = (r: number, h: number, c: string) => {
      const cyl = new THREE.CylinderGeometry(r, r, h, 40);
      cyl.translate(0, h / 2, 0);
      return { geo: colored(cyl.toNonIndexed(), c) };
    };
    // Bục thật cao 0,4 m ba bậc (chờ Tripo + quyết định va chạm); bản tạm chỉ phẳng sát đất để quái đứng đúng mặt đất.
    return [g(7, 0.03, '#b9b5a8'), g(6.3, 0.05, '#c7c3b6'), g(5.6, 0.07, '#d3cfc2')];
  },
  sbx_prop_den_da_v01: () => [
    { geo: boxAt(0.5, 0.18, 0.5, STONE, 0, 0) },
    { geo: boxAt(0.28, 0.55, 0.28, INK_WALL, 0, 0.18) },
    { geo: boxAt(0.6, 0.3, 0.6, '#ece6d2', 0, 0.73) },
    { geo: boxAt(0.62, 0.12, 0.62, INK_WALL, 0, 1.03) },
  ],
  sbx_prop_bia_v01: () => [
    { geo: boxAt(0.85, 0.22, 0.45, INK_WALL, 0, 0) },
    { geo: boxAt(0.7, 1.23, 0.26, STONE, 0, 0.22) },
  ],
  sbx_prop_tru_do_v01: () => [{ geo: boxAt(0.26, 0.55, 0.26, STONE, 0, 0) }, { geo: boxAt(0.27, 0.05, 0.27, THUYMAC.gold, 0, 0.55) }],
  sbx_prop_coc_tap_v01: () => {
    const c = new THREE.CylinderGeometry(0.2, 0.24, 1.15, 12);
    c.translate(0, 0.575, 0);
    const base = new THREE.CylinderGeometry(0.34, 0.34, 0.08, 14);
    base.translate(0, 0.04, 0);
    return [{ geo: colored(c.toNonIndexed(), '#8f8068') }, { geo: colored(base.toNonIndexed(), INK_WALL) }];
  },
  sbx_prop_cau_thang_v01: () => [],
  sbx_prop_da_ngang_v01: () => [
    { geo: boxAt(1.4, 0.3, 0.7, '#9aa09a', 0, 0) },
    { geo: boxAt(1.0, 0.18, 0.55, '#aab0aa', 0.1, 0.27) },
  ],
  sbx_prop_da_dung_v01: () => {
    const c = new THREE.DodecahedronGeometry(0.5, 0);
    c.scale(0.8, 1.65 / 1.0, 0.6);
    c.translate(0, 0.82, 0);
    return [{ geo: colored(c.toNonIndexed(), '#8f9a95') }];
  },
  sbx_prop_da_cum_v01: () => {
    const a = new THREE.DodecahedronGeometry(0.45, 0);
    a.scale(1.1, 0.9, 1);
    a.translate(-0.5, 0.35, 0);
    const b = new THREE.DodecahedronGeometry(0.4, 0);
    b.scale(1, 1.3, 0.9);
    b.translate(0.3, 0.4, 0.1);
    const c = new THREE.DodecahedronGeometry(0.3, 0);
    c.translate(0.1, 0.25, -0.25);
    return [a, b, c].map((g, i) => ({ geo: colored(g.toNonIndexed(), ['#9aa09a', '#8a9591', '#a8aea8'][i]!) }));
  },
  sbx_prop_tung_v01: () => {
    const trunk = new THREE.CylinderGeometry(0.12, 0.2, 2.2, 8);
    trunk.rotateZ(0.1);
    trunk.translate(0, 1.1, 0);
    const out: Piece[] = [{ geo: colored(trunk.toNonIndexed(), '#4d5552') }];
    // Hai tán dẹt xám lục (thông mực) lệch nhau.
    for (const [x, y, z, r] of [
      [-0.3, 2.55, 0, 0.9],
      [0.4, 2.1, 0.1, 0.7],
    ] as const) {
      const c = new THREE.SphereGeometry(r, 10, 6);
      c.scale(1.2, 0.45, 1);
      c.translate(x, y, z);
      out.push({ geo: colored(c.toNonIndexed(), '#5e6e69') });
    }
    return out;
  },
  sbx_prop_bang_chien_tich_v01: () => [
    { geo: boxAt(1.6, 0.15, 0.45, INK_WALL, 0, 0) },
    { geo: boxAt(1.45, 1.55, 0.18, '#e9e3d1', 0, 0.15) },
    { geo: boxAt(1.6, 0.15, 0.3, INK_WALL, 0, 1.7) },
  ],
};

/** Đỉnh hợp nhất của khối dốc/bậc/tường: hộp có đỉnh nghiêng (`rise0` mép -z, `rise1` mép +z), đáy chìm 0,3 m dưới mặt đất để không hở khi nền hơi dốc. */
function structGeometry(s: Dv2Struct, g: number, color: THREE.ColorRepresentation, visualScale = 1): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(s.hx * 2, 1, s.hz * 2).toNonIndexed();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const lz = pos.getZ(i);
    const t = (lz + s.hz) / (2 * s.hz);
    const top = (s.rise0 + (s.rise1 - s.rise0) * t) * visualScale;
    pos.setY(i, pos.getY(i) > 0 ? top : -0.3);
  }
  geo.computeVertexNormals();
  geo.rotateY(s.yaw);
  geo.translate(s.x, g, s.z);
  return colored(geo, color);
}

function structColor(id: string): string {
  if (id.startsWith('tuong')) return INK_WALL;
  if (id.startsWith('dam_')) return '#8e9a96';
  if (id.startsWith('doc') || id.startsWith('bac')) return '#a9a597';
  return STONE;
}

export class DienVoRoomV2 {
  readonly group = new THREE.Group();
  /** Nền đang dùng: Thủy Mặc khi chạy `?style=thuymac` (mặc định của game), không thì nền chấm tối. Công cụ đo/cổng VFX đặt nền tường minh. */
  floor: DienVoFloor | typeof THUYMAC.id = FLAGS.thuymac ? THUYMAC.id : 'dark';
  /** Id Tripo đang có khối tạm trong phòng (danh sách chờ Tripo). */
  readonly placeholders: string[] = [];
  private tmBackdrop: ThuyMacBackdrop | null = null;
  private tmMat: THREE.MeshStandardNodeMaterial | null = null;
  private mesh!: THREE.Mesh;
  private disposables: { dispose(): void }[] = [];
  private cv: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshStandardNodeMaterial;

  constructor(private inp: DienVoRoomV2Input) {
    this.group.name = 'dien-vo-room-v2';
    this.cv = document.createElement('canvas');
    this.cv.width = this.cv.height = SIZE * PPM;
    this.paint(DIEN_VO_FLOORS.dark, false);
    const tex = new THREE.CanvasTexture(this.cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.tex = tex;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + DV2_CENTER.x;
      const z = pos.getZ(i) + DV2_CENTER.z;
      pos.setXYZ(i, x, this.inp.heightAt(x, z) + LIFT, z);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.95, metalness: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: DIEN_VO_FLOORS.dark.glow });
    this.mat = mat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'dien-vo-v2-floor';
    this.mesh = mesh;
    this.group.add(mesh);
    this.disposables.push(tex, geo, mat);
    this.buildStructs();
    this.buildProps();
    this.setFloor(this.floor);
  }

  /** Vẽ sàn theo một bảng màu. `thuymac`: nét mực do `paintThuyMacBrush` vẽ (không vẽ khung thẳng). */
  private paint(pal: FloorPal, thuymac: boolean): void {
    const ctx = this.cv.getContext('2d')!;
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    if (!thuymac) {
      for (let i = 0; i < SIZE / 4; i++)
        for (let j = 0; j < SIZE / 4; j++) {
          if ((i + j) % 2) continue;
          ctx.fillStyle = pal.tile;
          ctx.fillRect(i * 4 * PPM + 2, j * 4 * PPM + 2, 4 * PPM - 4, 4 * PPM - 4);
        }
      ctx.strokeStyle = pal.line;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, this.cv.width - 20, this.cv.height - 20);
      ctx.globalAlpha = 1;
    }
    this.paintFeatures(ctx);
    if (thuymac) {
      paintThuyMacWash(ctx, PPM, DV2_HALF);
      paintThuyMacBrush(ctx, PPM, DV2_ZONES, DV2_HALF);
    } else for (const z of DV2_ZONES) drawZoneLine(ctx, z, pal);
    this.paintLabels(ctx, pal);
  }

  /** Mảng màu có nghĩa (không đổi theo nền): bốn tấm nền mẫu, năm ô mặt sàn, ao nước nông. */
  private paintFeatures(ctx: CanvasRenderingContext2D): void {
    for (const t of DV2_FX_TILES) {
      const f = DIEN_VO_FLOORS[t.id];
      const [cx, cy] = dv2Px(t.x, t.z);
      const h = (t.size / 2) * PPM;
      ctx.fillStyle = f.base;
      ctx.fillRect(cx - h, cy - h, h * 2, h * 2);
      ctx.fillStyle = f.tile;
      ctx.fillRect(cx - h + 6, cy - h + 6, h - 6, h - 6);
      ctx.fillRect(cx + 0, cy + 0, h - 6, h - 6);
      ctx.strokeStyle = THUYMAC.ink;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - h, cy - h, h * 2, h * 2);
      ctx.globalAlpha = 1;
    }
    for (const t of DV2_SURFACE_TILES) {
      const [cx, cy] = dv2Px(t.x, t.z);
      ctx.fillStyle = SURFACE_COLOR[t.s];
      ctx.fillRect(cx - t.hx * PPM, cy - t.hz * PPM, t.hx * 2 * PPM, t.hz * 2 * PPM);
      ctx.strokeStyle = THUYMAC.ink;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - t.hx * PPM, cy - t.hz * PPM, t.hx * 2 * PPM, t.hz * 2 * PPM);
      ctx.globalAlpha = 1;
    }
    const [px, py] = dv2Px(DV2_POND.x, DV2_POND.z);
    ctx.fillStyle = SURFACE_COLOR.water;
    ctx.beginPath();
    ctx.ellipse(px, py, DV2_POND.rx * PPM, DV2_POND.rz * PPM, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dfe9ea';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    for (let k = 1; k <= 3; k++) {
      ctx.beginPath();
      ctx.ellipse(px, py, DV2_POND.rx * PPM * (0.28 * k), DV2_POND.rz * PPM * (0.28 * k), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Vòng thước sàn đấu (5 m, 10 m), vạch đường thước 26 m và số (theo i18n, không bake chữ vào ảnh), tên khu. */
  private paintLabels(ctx: CanvasRenderingContext2D, pal: FloorPal): void {
    const arena = DV2_ZONES.find((z) => z.id === 'arena')!;
    const [ax, ay] = dv2Px(arena.x, arena.z);
    ctx.strokeStyle = pal.line;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 2;
    for (const r of DV2_ARENA_RINGS) {
      ctx.beginPath();
      ctx.arc(ax, ay, r * PPM, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.6;
    for (let a = 0; a < 4; a++) {
      const dx = Math.round(Math.cos((a * Math.PI) / 2));
      const dz = Math.round(Math.sin((a * Math.PI) / 2));
      ctx.beginPath();
      ctx.moveTo(ax + dx * (arena.r! - 0.6) * PPM, ay + dz * (arena.r! - 0.6) * PPM);
      ctx.lineTo(ax + dx * (arena.r! + 0.4) * PPM, ay + dz * (arena.r! + 0.4) * PPM);
      ctx.stroke();
    }
    // Đường thước: vạch dọc + vạch ngang mỗi mét, dài ở mốc.
    const [r0x, r0y] = dv2Px(DV2_RULER.x, DV2_RULER.z0);
    const [, r1y] = dv2Px(DV2_RULER.x, DV2_RULER.z0 - 26);
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r0x, r0y);
    ctx.lineTo(r0x, r1y);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let m = 0; m <= 26; m++) {
      const [, y] = dv2Px(DV2_RULER.x, DV2_RULER.z0 - m);
      const long = (DV2_RULER.marks as readonly number[]).includes(m);
      ctx.beginPath();
      ctx.moveTo(r0x - (long ? 0.5 : 0.22) * PPM, y);
      ctx.lineTo(r0x + (long ? 0.5 : 0.22) * PPM, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = pal.text;
    ctx.font = `700 ${Math.round(PPM * 0.55)}px ${this.inp.font}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const m of DV2_RULER.marks) {
      const p = dv2RulerAt(m);
      const [, y] = dv2Px(p.x, p.z);
      ctx.fillText(this.inp.rulerLabel(m), r0x - 0.7 * PPM, y);
    }
    ctx.globalAlpha = 1;
    for (const z of DV2_ZONES) drawZoneName(ctx, z, this.inp.zoneName(z.id), this.inp.font, pal);
  }

  /** Dốc, bậc, tường: MỘT mesh hợp nhất, màu theo đỉnh. Tường bao chỉ vẽ thấp (camera chéo nhìn từ nam): nam 1,2 m, còn lại 2,4 m. */
  private buildStructs(): void {
    const geos = DV2_STRUCTS.filter((s) => !s.id.includes('#') && !s.id.startsWith('cong_')).map((s) => {
      const vis = s.id === 'tuong_nam' ? 1.2 / 4 : s.id.startsWith('tuong') ? 2.4 / 4 : 1;
      return structGeometry(s, this.inp.heightAt(s.x, s.z), structColor(s.id), vis);
    });
    const merged = mergeGeometries(geos, false)!;
    for (const g of geos) g.dispose();
    this.addColored(merged, 'dien-vo-v2-structs');
  }

  /** Khối tạm cho vật cần Tripo: gom thành MỘT mesh. Mỗi vật đặt theo `Dv2Prop` (vị trí, yaw, tỉ lệ), đáy chạm mặt đất tại chỗ. */
  private buildProps(): void {
    const geos: THREE.BufferGeometry[] = [];
    const seen = new Set<string>();
    for (const p of DV2_PROPS) {
      const make = PLACEHOLDER[p.id];
      if (!make) continue;
      if (!seen.has(p.id)) {
        seen.add(p.id);
        this.placeholders.push(p.id);
      }
      geos.push(...this.placeFor(p, make(p.s)));
    }
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false)!;
    for (const g of geos) g.dispose();
    this.addColored(merged, 'dien-vo-v2-props');
  }

  private placeFor(p: Dv2Prop, pieces: Piece[]): THREE.BufferGeometry[] {
    const m = new THREE.Matrix4()
      .makeTranslation(p.x, this.inp.heightAt(p.x, p.z), p.z)
      .multiply(new THREE.Matrix4().makeRotationY(p.yaw))
      .multiply(new THREE.Matrix4().makeScale(p.s, p.s, p.s));
    return pieces.map((pc) => pc.geo.applyMatrix4(m));
  }

  private addColored(geo: THREE.BufferGeometry, name: string): void {
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
    const c = vertexColor();
    mat.colorNode = vec4(c.rgb, 1);
    // Tự sáng nhẹ theo màu để mặt khuất nắng vẫn đọc được dưới mood ban ngày phẳng của Thủy Mặc.
    mat.emissiveNode = c.rgb.mul(0.3);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.disposables.push(geo, mat);
  }

  /** Đổi nền thử (xưởng VFX): bốn nền chấm hoặc Thủy Mặc. `dahoa` không có ở v2. */
  setFloor(id: string): boolean {
    if (id !== THUYMAC.id) this.leaveThuyMac();
    const pal: FloorPal | undefined = id === THUYMAC.id ? THUYMAC_FLOOR : (DIEN_VO_FLOORS as Record<string, FloorPal | undefined>)[id];
    if (!pal) return false;
    this.floor = id as DienVoFloor;
    this.paint(pal, id === THUYMAC.id);
    if (id === THUYMAC.id) this.enterThuyMac();
    this.tex.needsUpdate = true;
    this.mat.emissiveIntensity = pal.glow;
    return true;
  }

  private enterThuyMac(): void {
    if (!this.tmMat) {
      const paper = paperTexture();
      this.tmMat = thuyMacFloorMaterial(this.tex, paper, THUYMAC.glow);
      this.tmBackdrop = new ThuyMacBackdrop(this.inp.heightAt, paper, DV2_HALF);
      this.group.add(this.tmBackdrop.group);
      this.disposables.push(paper, this.tmMat, this.tmBackdrop);
    }
    this.mesh.material = this.tmMat;
    this.tmBackdrop!.setVisible(true);
  }

  private leaveThuyMac(): void {
    if (this.mesh.material !== this.mat) this.mesh.material = this.mat;
    this.tmBackdrop?.setVisible(false);
  }

  /** Điểm gọi quái của hố đám đông (hiển thị chấm khi gỡ lỗi); cùng dữ liệu với server. */
  get crowdPoints(): readonly { x: number; z: number }[] {
    return DV2_CROWD;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}
