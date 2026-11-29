// Sandbox v2 (Thủy Mặc Thí Luyện Đài, level `dien_vo_v2`, vào bằng `/gm dvt v2` hoặc `/gm dvt v2-<khóa>`): layout 56 × 56 m theo sơ đồ chim bay a03.
// Nguồn duy nhất cho CLIENT (dựng hình, biển khu) và SERVER (điểm gọi quái, va chạm dốc/bậc/tường). Không đụng `props.dienvo.ts` (phòng cũ).
// Hình va chạm tính từ `groundAt` của địa hình (mượn `cuu_kieu`, không phẳng tuyệt đối): cao độ mọi khối = mặt đất tại tâm khối + độ nâng khai ở đây.
// Tripo chạy cuối: các vật cần model Tripo ở đây chỉ có KÍCH THƯỚC và id ổn định (`sbx_prop_*_v01`); client dựng khối tạm, GLB thay vào sau.
import type { Shape } from './collision';
import { DIEN_VO_CENTER } from './props.dienvo';

export const DIEN_VO_V2_LEVEL = 'dien_vo_v2';
/** Level là phòng tập GM (Sandbox cũ `dien_vo` hoặc Sandbox v2). */
export const isPracticeRoom = (id: string): boolean => id === 'dien_vo' || id === DIEN_VO_V2_LEVEL;
/** Nửa cạnh sàn v2 (m): 56 × 56. */
export const DV2_HALF = 28;
export const DV2_CENTER = DIEN_VO_CENTER;

export type Dv2ZoneId = 'arena' | 'boss' | 'stage' | 'props' | 'light' | 'fx' | 'chan' | 'thuoc' | 'dam' | 'cong';

export interface Dv2Zone {
  id: Dv2ZoneId;
  x: number;
  z: number;
  /** Bán kính (khu tròn) hoặc nửa cạnh theo x và z (khu chữ nhật). */
  r?: number;
  hx?: number;
  hz?: number;
}

/** Sáu id cũ giữ nguyên nghĩa (kịch bản `shots`, `scenes.json`); thêm bốn khu mới. +z là phía cổng (nam). */
export const DV2_ZONES: readonly Dv2Zone[] = [
  { id: 'arena', x: 1300, z: 979, r: 10 },
  { id: 'boss', x: 1286, z: 965, r: 7 },
  { id: 'stage', x: 1282, z: 1005, r: 4 },
  { id: 'props', x: 1275.5, z: 980, hx: 3, hz: 13 },
  { id: 'light', x: 1317, z: 964, hx: 6, hz: 4.5 },
  { id: 'fx', x: 1322.5, z: 982, hx: 3.5, hz: 8 },
  { id: 'chan', x: 1296.5, z: 996.5, hx: 12.5, hz: 3.5 },
  { id: 'thuoc', x: 1281, z: 987, hx: 0.8, hz: 13 },
  { id: 'dam', x: 1316, z: 1004, hx: 6.5, hz: 4.5 },
  { id: 'cong', x: 1300, z: 1008, hx: 5, hz: 4 },
];

export function dv2Zone(id: Dv2ZoneId): Dv2Zone {
  return DV2_ZONES.find((z) => z.id === id)!;
}

/** Điểm vào và lối ra (cổng nam). */
export const DV2_SPAWN = { x: 1300, z: 1004 };
export const DV2_EXIT = { x: 1300, z: 1010 };

/** Hố đám đông: 12 điểm gọi quái, lưới 4 × 3 cách 3 m. */
export const DV2_CROWD: readonly { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push({ x: 1310.5 + c * 3, z: 1001 + r * 3 });
  return out;
})();

/** Đường Thước: cọc đo ở các mốc (m) tính từ đầu nam, chạy lên bắc dọc x = 1281. */
export const DV2_RULER = { x: 1281, z0: 1000, marks: [5, 10, 15, 20, 26] as const };
/** Tọa độ thế giới của mốc `m` mét trên Đường Thước. */
export const dv2RulerAt = (m: number): { x: number; z: number } => ({ x: DV2_RULER.x, z: DV2_RULER.z0 - m });

/** Vòng thước của sàn đấu (m): 5, 10 (rìa sàn). */
export const DV2_ARENA_RINGS = [5, 10] as const;

/** Bốn tấm nền mẫu 3 × 3 m của Tường FX (id = nền chấm của cổng VFX), xếp dọc từ bắc xuống nam. */
export const DV2_FX_TILES: readonly { id: 'dark' | 'light' | 'grass' | 'snow'; x: number; z: number; size: number }[] = [
  { id: 'dark', x: 1322.5, z: 976, size: 3 },
  { id: 'light', x: 1322.5, z: 980, size: 3 },
  { id: 'grass', x: 1322.5, z: 984, size: 3 },
  { id: 'snow', x: 1322.5, z: 988, size: 3 },
];

/** Ba mốc sáng của buồng sáng (f01–f03): đèn theo thứ tự tây → đông. Màu trung tính, chiều chỉ ngả vàng kim xỉn (không đỏ/cam, Q9). */
export const DV2_LIGHT_PRESETS = [
  { id: 'som', x: 1313.5, z: 963, sun: { az: -35, el: 28 }, color: '#e8eef0', intensity: 0.9 },
  { id: 'trua', x: 1317, z: 963, sun: { az: 0, el: 62 }, color: '#f6f3ea', intensity: 1.15 },
  { id: 'chieu', x: 1320.5, z: 963, sun: { az: 40, el: 18 }, color: '#e6dcb4', intensity: 0.85 },
] as const;
export type Dv2LightId = (typeof DV2_LIGHT_PRESETS)[number]['id'];

// ---- Mặt sàn (tiếng bước chân) ----
export type Dv2Surface = 'stone' | 'grass' | 'dirt' | 'sand' | 'wood' | 'water';
/** Năm ô sàn 2,2 × 3 m (hàng B của Đường Chân) rồi ao nước nông (sáu mặt: stone/grass/dirt/sand/wood/water). */
export const DV2_SURFACE_TILES: readonly { s: Dv2Surface; x: number; z: number; hx: number; hz: number }[] = (
  ['stone', 'grass', 'dirt', 'sand', 'wood'] as const
).map((s, i) => ({ s, x: 1285.1 + i * 2.2, z: 998.5, hx: 1.1, hz: 1.5 }));
/** Ao nước nông: chỉ trang trí (đi qua được, không chậm) + tiếng `water`. Hình elip. */
export const DV2_POND = { x: 1301, z: 998.3, rx: 4.5, rz: 1.7 };

export function dv2SurfaceAt(x: number, z: number): Dv2Surface {
  if (((x - DV2_POND.x) / DV2_POND.rx) ** 2 + ((z - DV2_POND.z) / DV2_POND.rz) ** 2 <= 1) return 'water';
  for (const t of DV2_SURFACE_TILES) if (Math.abs(x - t.x) <= t.hx && Math.abs(z - t.z) <= t.hz) return t.s;
  return 'stone';
}

// ---- Khối dựng (dốc, bậc, tường) và va chạm ----
/**
 * Một khối hộp xoay quanh Y. Trục cục bộ z chạy theo hướng dốc: mép -z cao `rise0`, mép +z cao `rise1` (so với mặt đất tại tâm); bằng nhau = đỉnh phẳng.
 * `yaw` theo quy ước Three.js (`rotation.y`); yaw = π/2 thì +z cục bộ trùng +x thế giới.
 */
export interface Dv2Struct {
  id: string;
  x: number;
  z: number;
  hx: number;
  hz: number;
  yaw: number;
  rise0: number;
  rise1: number;
  /** Đỉnh đứng được (dốc, bậc, bục) hay chỉ chặn (tường, trụ). */
  walk: boolean;
  /** Ngự kiếm: tường/trụ chặn, vật thấp bay xuyên. */
  fly?: 'block' | 'pass';
}

const HALF_PI = Math.PI / 2;
const DEG = Math.PI / 180;

/** Dốc đi lên theo +x: tâm x, dài `len` (m), góc `deg`. */
function rampUp(id: string, x: number, z: number, len: number, hz: number, deg: number): Dv2Struct {
  return { id, x, z, hx: len / 2, hz, yaw: HALF_PI, rise0: 0, rise1: len * Math.tan(deg * DEG), walk: true };
}
function rampDown(id: string, x: number, z: number, len: number, hz: number, deg: number): Dv2Struct {
  return { id, x, z, hx: len / 2, hz, yaw: HALF_PI, rise0: len * Math.tan(deg * DEG), rise1: 0, walk: true };
}
/** Hộp phẳng cao `h`, nửa kích thước (hx theo x thế giới, hz theo z thế giới), không quay. */
function slab(id: string, x: number, z: number, hx: number, hz: number, h: number, walk = true): Dv2Struct {
  return { id, x, z, hx, hz, yaw: 0, rise0: h, rise1: h, walk };
}

/** Dốc 10° và 20° (lên, đỉnh phẳng 1 m, xuống), rộng 3 m, ở hàng A của Đường Chân (z 994,7). Dốc ≤ 20° theo Q3. */
const HILL_Z = 994.7;
const HILL_W = 1.5;
function hill(prefix: string, x0: number, len: number, deg: number): Dv2Struct[] {
  const rise = len * Math.tan(deg * DEG);
  return [
    rampUp(`${prefix}_up`, x0 + len / 2, HILL_Z, len, HILL_W, deg),
    slab(`${prefix}_top`, x0 + len + 0.5, HILL_Z, 0.5, HILL_W, rise),
    rampDown(`${prefix}_down`, x0 + len + 1 + len / 2, HILL_Z, len, HILL_W, deg),
  ];
}

/** Cầu thang đá: sáu bậc cao 0,15 m, mặt bậc 0,35 m, lên (+x), chiếu nghỉ 1,5 m, xuống sáu bậc. */
function stairs(): Dv2Struct[] {
  const out: Dv2Struct[] = [];
  const x0 = 1299;
  const tread = 0.35;
  for (let i = 0; i < 6; i++) out.push(slab(`bac_len_${i}`, x0 + tread * i + (tread * (6 - i)) / 2, HILL_Z, (tread * (6 - i)) / 2, HILL_W, 0.15 * (i + 1)));
  // Khối lên chồng nhau: bậc i phủ từ x0 + tread·i tới hết bậc cuối (đỉnh cao dần); chiếu nghỉ ở độ cao 0,9 m.
  out.push(slab('bac_chieu', x0 + tread * 6 + 0.75, HILL_Z, 0.75, HILL_W, 0.9));
  const x1 = x0 + tread * 6 + 1.5;
  for (let i = 0; i < 6; i++) out.push(slab(`bac_xuong_${i}`, x1 + (tread * (i + 1)) / 2, HILL_Z, (tread * (i + 1)) / 2, HILL_W, 0.15 * (6 - i)));
  return out;
}

/** Tường bao quanh sàn 56 × 56 (cao 4 m, dày 1 m, đặt ngoài mép). Cổng nam chỉ là hình (tường liền). */
function perimeter(): Dv2Struct[] {
  const t = 0.5;
  const e = DV2_HALF + t;
  const { x: cx, z: cz } = DV2_CENTER;
  const wall = (id: string, x: number, z: number, hx: number, hz: number): Dv2Struct => ({ id, x, z, hx, hz, yaw: 0, rise0: 4, rise1: 4, walk: false, fly: 'block' });
  return [
    wall('tuong_bac', cx, cz - e, e + t, t),
    wall('tuong_tay', cx - e, cz, t, e + t),
    wall('tuong_dong', cx + e, cz, t, e + t),
    // Cổng nam chỉ là trang trí (ra phòng bằng lệnh/cổng truyền tống): tường nam liền, không ai đi lọt ra ngoài sàn.
    wall('tuong_nam', cx, cz + e, e + t, t),
  ];
}

/** Tường thấp (0,9 m) quanh hố đám đông; chừa lối vào 3 m ở giữa cạnh bắc (phía Đường Chân). */
function crowdWalls(): Dv2Struct[] {
  const z = dv2Zone('dam');
  const hx = z.hx!;
  const hz = z.hz!;
  const t = 0.2;
  const wall = (id: string, x: number, zz: number, ax: number, az: number): Dv2Struct => ({ id, x, z: zz, hx: ax, hz: az, yaw: 0, rise0: 0.9, rise1: 0.9, walk: false, fly: 'pass' });
  const sideW = (hx * 2 - 3) / 2;
  return [
    wall('dam_nam', z.x, z.z + hz, hx + t, t),
    wall('dam_dong', z.x + hx, z.z, t, hz),
    wall('dam_tay', z.x - hx, z.z, t, hz),
    wall('dam_bac_tay', z.x - hx + sideW / 2, z.z - hz, sideW / 2, t),
    wall('dam_bac_dong', z.x + hx - sideW / 2, z.z - hz, sideW / 2, t),
  ];
}

// ---- Vật cần Tripo: chỉ kích thước (m), id ổn định để thay GLB về sau ----
export interface Dv2PropDef {
  /** Rộng (x), sâu (z), cao (y) khi yaw = 0. */
  w: number;
  d: number;
  h: number;
  /** Có chặn đường (hộp xoay quanh tâm) hay chỉ để nhìn. */
  block: boolean;
}

/** Kích thước theo `map-assets-list.md` (C01–C12). Cọc tập có ba cỡ: dùng `s` (tỉ lệ) khi đặt. */
export const SBX_PROP_DEFS: Readonly<Record<string, Dv2PropDef>> = {
  sbx_prop_cong_v01: { w: 4.8, d: 1.5, h: 3.6, block: false },
  sbx_prop_buc_boss_v01: { w: 14, d: 14, h: 0.4, block: false },
  sbx_prop_den_da_v01: { w: 0.6, d: 0.6, h: 1.15, block: true },
  sbx_prop_bia_v01: { w: 0.85, d: 0.45, h: 1.45, block: true },
  sbx_prop_tru_do_v01: { w: 0.26, d: 0.26, h: 0.55, block: true },
  sbx_prop_coc_tap_v01: { w: 0.5, d: 0.5, h: 1.15, block: true },
  sbx_prop_cau_thang_v01: { w: 2.4, d: 2.1, h: 0.9, block: false },
  sbx_prop_da_ngang_v01: { w: 1.4, d: 0.7, h: 0.45, block: true },
  sbx_prop_da_dung_v01: { w: 0.8, d: 0.6, h: 1.65, block: true },
  sbx_prop_da_cum_v01: { w: 1.65, d: 0.9, h: 0.65, block: true },
  sbx_prop_tung_v01: { w: 1.4, d: 1.4, h: 3.1, block: true },
  sbx_prop_bang_chien_tich_v01: { w: 1.6, d: 0.45, h: 1.85, block: true },
};

export interface Dv2Prop {
  id: keyof typeof SBX_PROP_DEFS & string;
  x: number;
  z: number;
  yaw: number;
  /** Tỉ lệ đều (cọc tập 0,65 / 1 / 1,35 → cao 0,75 / 1,15 / 1,55). */
  s: number;
}

const P = (id: Dv2Prop['id'], x: number, z: number, yaw = 0, s = 1): Dv2Prop => ({ id, x, z, yaw, s });

export const DV2_PROPS: readonly Dv2Prop[] = [
  // Cổng nam + hai đèn đá + bảng chiến tích.
  P('sbx_prop_cong_v01', 1300, 1010.4),
  P('sbx_prop_den_da_v01', 1296.2, 1007.2),
  P('sbx_prop_den_da_v01', 1303.8, 1007.2),
  P('sbx_prop_bang_chien_tich_v01', 1292.5, 1008.5, 0.35),
  // Buồng sáng: ba đèn theo mốc.
  ...DV2_LIGHT_PRESETS.map((l) => P('sbx_prop_den_da_v01', l.x, l.z)),
  // Hố boss: bục (chờ Tripo; collider để trống vì quái đứng theo mặt đất).
  P('sbx_prop_buc_boss_v01', 1286, 965),
  // Đường Thước: trụ đo tại mỗi mốc.
  ...DV2_RULER.marks.map((m) => P('sbx_prop_tru_do_v01', dv2RulerAt(m).x + 0.7, dv2RulerAt(m).z)),
  // Hành lang đạo cụ (tây): bia, cọc tập ba cỡ, đá dáng đứng.
  P('sbx_prop_bia_v01', 1274.2, 972, HALF_PI),
  P('sbx_prop_bia_v01', 1274.2, 986, HALF_PI),
  P('sbx_prop_coc_tap_v01', 1276, 975, 0, 0.65),
  P('sbx_prop_coc_tap_v01', 1276, 979, 0, 1),
  P('sbx_prop_coc_tap_v01', 1276, 983, 0, 1.35),
  P('sbx_prop_da_dung_v01', 1274.2, 991, 0.4),
  // Cầu thang đá (khối tạm của chính bậc thang dựng bằng code).
  P('sbx_prop_cau_thang_v01', 1301.7, 994.7),
  // Đá viền Đường Chân và ao.
  P('sbx_prop_da_ngang_v01', 1296.5, 1001.4, 0.1),
  P('sbx_prop_da_cum_v01', 1306.7, 1001.2, 0.3),
  P('sbx_prop_da_ngang_v01', 1305.5, 996.4, 1.2),
  // Tùng mực bốn góc.
  P('sbx_prop_tung_v01', 1274.4, 959.4),
  P('sbx_prop_tung_v01', 1325.6, 959.4),
  P('sbx_prop_tung_v01', 1274.4, 1009.5),
  P('sbx_prop_tung_v01', 1325.6, 1009.5),
];

/** Vật cần Tripo mà bản tạm đang đứng thay (danh sách "chờ Tripo", ghi vào sổ tay). */
export const DV2_WAIT_TRIPO: readonly string[] = Object.keys(SBX_PROP_DEFS);

function propStructs(): Dv2Struct[] {
  const out: Dv2Struct[] = [];
  DV2_PROPS.forEach((p, i) => {
    const def = SBX_PROP_DEFS[p.id]!;
    if (p.id === 'sbx_prop_cong_v01') {
      // Hai trụ cổng (khoảng thông thủy 3,2 m) + xà ngang cao 2,6–3,6 m (đi dưới được, ngự kiếm bị chặn).
      for (const sx of [-1, 1]) out.push({ id: `cong_tru_${sx}`, x: p.x + sx * 2, z: p.z, hx: 0.4, hz: 0.75, yaw: 0, rise0: 3.6, rise1: 3.6, walk: false, fly: 'block' });
      return;
    }
    if (!def.block) return;
    const h = def.h * p.s;
    out.push({
      id: `${p.id}#${i}`,
      x: p.x,
      z: p.z,
      hx: (def.w * p.s) / 2,
      hz: (def.d * p.s) / 2,
      yaw: p.yaw,
      rise0: h,
      rise1: h,
      walk: false,
      fly: h < 1 ? 'pass' : 'block',
    });
  });
  return out;
}

/** Mọi khối va chạm của phòng (dốc, bậc, bục thấp, tường, vật thể). */
export const DV2_STRUCTS: readonly Dv2Struct[] = [
  ...hill('doc10', 1284, 3, 10),
  ...hill('doc20', 1292, 2.5, 20),
  ...stairs(),
  slab('bac_thap', 1308, HILL_Z, 0.75, HILL_W, 0.15),
  ...crowdWalls(),
  ...perimeter(),
  ...propStructs(),
];

/** Số bậc / độ cao để test và biển chú thích. */
export const DV2_STAIR_RISE = 0.15;

/**
 * Hình va chạm của level v2 cho `registerCollision`. `groundAt` lấy từ địa hình của level (mượn `cuu_kieu`): cao độ khối = mặt đất tại tâm.
 */
export function dienVoV2Shapes(groundAt: (x: number, z: number) => number): Shape[] {
  return DV2_STRUCTS.map((s): Shape => {
    const g = groundAt(s.x, s.z);
    const slope = s.rise0 !== s.rise1;
    return {
      k: 'box',
      x: s.x,
      z: s.z,
      hx: s.hx,
      hz: s.hz,
      yaw: s.yaw,
      y0: g - 0.5,
      y1: g + s.rise0,
      ...(slope ? { y1b: g + s.rise1 } : {}),
      walk: s.walk,
      fly: s.fly ?? 'block',
      tag: s.id,
    };
  });
}

/** Cảnh có điểm gọi quái ở hố đám đông (khu mới, ngoài `LabScene.at` của phòng cũ). */
export function dienVoV2SpawnAt(i: number, n: number, boss: boolean): { x: number; z: number } {
  const z = dv2Zone(boss ? 'boss' : 'arena');
  if (n <= 1) return { x: z.x, z: z.z };
  const ring = Math.min((z.r ?? 6) - 1.5, boss ? 3 : 2.5 + n * 0.25);
  const a = ((i + 0.5) / n) * Math.PI * 2;
  return { x: z.x + Math.sin(a) * ring, z: z.z - Math.cos(a) * ring };
}

/** Chỗ người chơi đứng khi nạp cảnh mẫu ở khu `id` (mép nam của khu, nhìn vào giữa khu). */
export function dienVoV2StandAt(id: Dv2ZoneId): { x: number; z: number } {
  if (id === 'cong') return { ...DV2_SPAWN };
  const z = dv2Zone(id);
  const half = z.r ?? z.hz ?? 0;
  if (half > 5) return { x: z.x, z: z.z + half - 2 };
  return { x: z.x, z: z.hz ? z.z + z.hz + 1.5 : z.z };
}
