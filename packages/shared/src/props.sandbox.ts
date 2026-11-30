// (Q12 idle auto-battler: bỏ dốc/bậc/nước nông, thay bằng sân khấu trận.)
// Sandbox v2 (Thủy Mặc Thí Luyện Đài, level `dien_vo_v2`, vào bằng `/gm dvt v2` hoặc `/gm dvt v2-<khóa>`): layout 56 × 56 m theo sơ đồ chim bay a03.
// Nguồn duy nhất cho CLIENT (dựng hình, biển khu) và SERVER (điểm gọi quái, va chạm dốc/bậc/tường). Không đụng `props.dienvo.ts` (phòng cũ).
// Hình va chạm tính từ `groundAt` của địa hình (mượn `cuu_kieu`, không phẳng tuyệt đối): cao độ mọi khối = mặt đất tại tâm khối + độ nâng khai ở đây.
// Tripo chạy cuối: các vật cần model Tripo ở đây chỉ có KÍCH THƯỚC và id ổn định (`sbx_prop_*_v01`); client dựng khối tạm, GLB thay vào sau.
import type { Shape } from './collision';
import { DIEN_VO_CENTER } from './props.dienvo';

export const SANDBOX_LEVEL = 'dien_vo_v2';
/** Level là phòng tập GM (Sandbox v2). */
export const isPracticeRoom = (id: string): boolean => id === SANDBOX_LEVEL;
/** Nửa cạnh sàn v2 (m): 56 × 56. */
export const STAGE_HALF = 28;
export const STAGE_CENTER = DIEN_VO_CENTER;

export type Dv2ZoneId = 'arena' | 'boss' | 'stage' | 'props' | 'light' | 'fx' | 'xuong' | 'thuoc' | 'dam' | 'cong';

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
export const STAGE_ZONES: readonly Dv2Zone[] = [
  { id: 'arena', x: 1300, z: 979, r: 10 },
  { id: 'boss', x: 1286, z: 965, r: 7 },
  { id: 'stage', x: 1282, z: 1005, r: 4 },
  { id: 'props', x: 1275.5, z: 980, hx: 3, hz: 13 },
  { id: 'light', x: 1317, z: 964, hx: 6, hz: 4.5 },
  { id: 'fx', x: 1322.5, z: 982, hx: 3.5, hz: 8 },
  // Xưởng Thử Build (idle auto-battler): dải phía nam sân đấu, nhân vật đứng bục xoay xem build.
  { id: 'xuong', x: 1296.5, z: 996.5, hx: 12.5, hz: 3.5 },
  { id: 'thuoc', x: 1281, z: 987, hx: 0.8, hz: 13 },
  { id: 'dam', x: 1316, z: 1004, hx: 6.5, hz: 4.5 },
  { id: 'cong', x: 1300, z: 1008, hx: 5, hz: 4 },
];

export function dv2Zone(id: Dv2ZoneId): Dv2Zone {
  return STAGE_ZONES.find((z) => z.id === id)!;
}

/** Điểm vào và lối ra (cổng nam). */
export const STAGE_SPAWN = { x: 1300, z: 1004 };
export const STAGE_EXIT = { x: 1300, z: 1010 };

/** Hố đám đông: 12 điểm gọi quái, lưới 4 × 3 cách 3 m. */
export const STAGE_CROWD: readonly { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push({ x: 1310.5 + c * 3, z: 1001 + r * 3 });
  return out;
})();

/** Đường Thước: cọc đo ở các mốc (m) tính từ đầu nam, chạy lên bắc dọc x = 1281. */
export const STAGE_RULER = { x: 1281, z0: 1000, marks: [5, 10, 15, 20, 26] as const };
/** Tọa độ thế giới của mốc `m` mét trên Đường Thước. */
export const dv2RulerAt = (m: number): { x: number; z: number } => ({ x: STAGE_RULER.x, z: STAGE_RULER.z0 - m });

/** Vòng thước của sàn đấu (m): 5, 10 (rìa sàn). */
export const STAGE_ARENA_RINGS = [5, 10] as const;

/** Bốn tấm nền mẫu 3 × 3 m của Tường FX (id = nền chấm của cổng VFX), xếp dọc từ bắc xuống nam. */
export const STAGE_FX_TILES: readonly { id: 'dark' | 'light' | 'grass' | 'snow'; x: number; z: number; size: number }[] = [
  { id: 'dark', x: 1322.5, z: 976, size: 3 },
  { id: 'light', x: 1322.5, z: 980, size: 3 },
  { id: 'grass', x: 1322.5, z: 984, size: 3 },
  { id: 'snow', x: 1322.5, z: 988, size: 3 },
];

/** Ba mốc sáng của buồng sáng (f01–f03): đèn theo thứ tự tây → đông. Màu trung tính, chiều chỉ ngả vàng kim xỉn (không đỏ/cam, Q9). */
export const STAGE_LIGHT_PRESETS = [
  { id: 'som', x: 1313.5, z: 963, sun: { az: -35, el: 28 }, color: '#e8eef0', intensity: 0.9 },
  { id: 'trua', x: 1317, z: 963, sun: { az: 0, el: 62 }, color: '#f6f3ea', intensity: 1.15 },
  { id: 'chieu', x: 1320.5, z: 963, sun: { az: 40, el: 18 }, color: '#e6dcb4', intensity: 0.85 },
] as const;
export type Dv2LightId = (typeof STAGE_LIGHT_PRESETS)[number]['id'];

// ---- Sân khấu trận tự động (Đài Thí Luyện) ----
/** Phe địch: 10 điểm xếp vòng cung phía bắc sân đấu (quay mặt về nam); đợt quái dùng các điểm cách đều. */
export const STAGE_WAVE_ARC: readonly { x: number; z: number }[] = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI * 0.86 + (i / 9) * Math.PI * 0.72;
  return { x: 1300 + Math.cos(a) * 7.5, z: 979 + Math.sin(a) * 7.5 };
});
/** Phe ta: 4 chỗ phía nam sân đấu (nhân vật + tối đa 3 đồng đội/triệu hoán). */
export const STAGE_ALLY_SLOTS: readonly { x: number; z: number }[] = [-4.5, -1.5, 1.5, 4.5].map((dx) => ({ x: 1300 + dx, z: 984.5 }));
/** Luận Đạo (PvP hai phe) trên bục `stage`: hai chỗ đối mặt. */
export const STAGE_PVP_SLOTS: readonly { x: number; z: number }[] = [
  { x: 1280, z: 1005 },
  { x: 1284, z: 1005 },
];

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

/** Tường bao quanh sàn 56 × 56 (cao 4 m, dày 1 m, đặt ngoài mép). Cổng nam chỉ là hình (tường liền). */
function perimeter(): Dv2Struct[] {
  const t = 0.5;
  const e = STAGE_HALF + t;
  const { x: cx, z: cz } = STAGE_CENTER;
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
  /** Chỉ trang trí (Q12 bỏ bậc): chặn đường như khối đặc, không đứng lên được. */
  sbx_prop_cau_thang_v01: { w: 2.4, d: 1.6, h: 0.9, block: true },
  sbx_prop_da_ngang_v01: { w: 1.4, d: 0.7, h: 0.45, block: true },
  sbx_prop_da_dung_v01: { w: 0.8, d: 0.6, h: 1.65, block: true },
  sbx_prop_da_cum_v01: { w: 1.65, d: 0.9, h: 0.65, block: true },
  sbx_prop_tung_v01: { w: 1.4, d: 1.4, h: 3.1, block: true },
  sbx_prop_bang_chien_tich_v01: { w: 1.6, d: 0.45, h: 1.85, block: true },
};

/**
 * Id pipeline (`assets/source/prop/<id>`, GLB Tripo đã chuẩn hóa đúng kích thước `SBX_PROP_DEFS`) của vật đã có model. Id phòng giữ nguyên (`sbx_prop_*_v01`);
 * id asset mang tiền tố `prop_` theo schema meta. Vật chưa có ở đây vẫn dựng khối tạm ở client. Đợt 1 (30/11): cổng, bục boss, đèn đá, bia, trụ đo, cọc tập; đợt 2: cầu thang, ba đá, tùng, bảng chiến tích (đủ 12).
 * `squash`: nhân chiều cao model (chỉ hình). Bục boss cao thật 0,4 m nhưng quái trên server đứng theo `groundAt` (không theo collider), nên bục được ép xuống `STAGE_BUC_RISE` và collider đi được khớp đúng mặt đó (người chơi đứng trên mặt bục, quái chìm ≤ 0,1 m).
 */
/** Mặt bục boss cao hơn đất (m): hình ép về chiều cao này, collider `walk` khớp. */
export const STAGE_BUC_RISE = 0.1;

export const SBX_PROP_ASSET: Readonly<Record<string, { asset: string; squash?: number }>> = {
  sbx_prop_cong_v01: { asset: 'prop_sbx_cong' },
  sbx_prop_buc_boss_v01: { asset: 'prop_sbx_buc_boss', squash: STAGE_BUC_RISE / 0.4 },
  sbx_prop_den_da_v01: { asset: 'prop_sbx_den_da' },
  sbx_prop_bia_v01: { asset: 'prop_sbx_bia' },
  sbx_prop_tru_do_v01: { asset: 'prop_sbx_tru_do' },
  sbx_prop_coc_tap_v01: { asset: 'prop_sbx_coc_tap' },
  // Đợt 2 (30/11).
  sbx_prop_cau_thang_v01: { asset: 'prop_sbx_cau_thang' },
  sbx_prop_da_ngang_v01: { asset: 'prop_sbx_da_ngang' },
  sbx_prop_da_dung_v01: { asset: 'prop_sbx_da_dung' },
  sbx_prop_da_cum_v01: { asset: 'prop_sbx_da_cum' },
  sbx_prop_tung_v01: { asset: 'prop_sbx_tung' },
  sbx_prop_bang_chien_tich_v01: { asset: 'prop_sbx_bang_chien_tich' },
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

export const STAGE_PROPS: readonly Dv2Prop[] = [
  // Cổng nam + hai đèn đá + bảng chiến tích.
  P('sbx_prop_cong_v01', 1300, 1010.4),
  P('sbx_prop_den_da_v01', 1296.2, 1007.2),
  P('sbx_prop_den_da_v01', 1303.8, 1007.2),
  P('sbx_prop_bang_chien_tich_v01', 1292.5, 1008.5, 0.35),
  // Buồng sáng: ba đèn theo mốc.
  ...STAGE_LIGHT_PRESETS.map((l) => P('sbx_prop_den_da_v01', l.x, l.z)),
  // Hố boss: bục (model ép dẹt + collider đi được `STAGE_BUC_RISE`).
  P('sbx_prop_buc_boss_v01', 1286, 965),
  // Đường Thước: trụ đo tại mỗi mốc.
  ...STAGE_RULER.marks.map((m) => P('sbx_prop_tru_do_v01', dv2RulerAt(m).x + 0.7, dv2RulerAt(m).z)),
  // Hành lang đạo cụ (tây): bia, cọc tập ba cỡ, đá dáng đứng.
  P('sbx_prop_bia_v01', 1274.2, 972, HALF_PI),
  P('sbx_prop_bia_v01', 1274.2, 986, HALF_PI),
  P('sbx_prop_coc_tap_v01', 1276, 975, 0, 0.65),
  P('sbx_prop_coc_tap_v01', 1276, 979, 0, 1),
  P('sbx_prop_coc_tap_v01', 1276, 983, 0, 1.35),
  P('sbx_prop_da_dung_v01', 1274.2, 991, 0.4),
  // Đá viền xưởng build.
  P('sbx_prop_da_ngang_v01', 1296.5, 1001.4, 0.1),
  P('sbx_prop_da_cum_v01', 1306.7, 1001.2, 0.3),
  P('sbx_prop_da_ngang_v01', 1305.5, 996.4, 1.2),
  // Cầu thang đá trang trí phía nam bục Luận Đạo (không bậc đi được).
  P('sbx_prop_cau_thang_v01', 1282, 1009.9),
  // Tùng mực bốn góc.
  P('sbx_prop_tung_v01', 1274.4, 959.4),
  P('sbx_prop_tung_v01', 1325.6, 959.4),
  P('sbx_prop_tung_v01', 1274.4, 1009.5),
  P('sbx_prop_tung_v01', 1325.6, 1009.5),
];

/** Vật cần Tripo mà bản tạm đang đứng thay (danh sách "chờ Tripo"); rỗng khi đủ model (đợt 2, 30/11). */
export const STAGE_WAIT_TRIPO: readonly string[] = Object.keys(SBX_PROP_DEFS).filter((id) => !(id in SBX_PROP_ASSET));

function propStructs(): Dv2Struct[] {
  const out: Dv2Struct[] = [];
  STAGE_PROPS.forEach((p, i) => {
    const def = SBX_PROP_DEFS[p.id]!;
    if (p.id === 'sbx_prop_cong_v01') {
      // Hai trụ cổng (khoảng thông thủy 3,2 m) + xà ngang cao 2,6–3,6 m (đi dưới được, ngự kiếm bị chặn).
      for (const sx of [-1, 1]) out.push({ id: `cong_tru_${sx}`, x: p.x + sx * 2, z: p.z, hx: 0.4, hz: 0.75, yaw: 0, rise0: 3.6, rise1: 3.6, walk: false, fly: 'block' });
      return;
    }
    if (p.id === 'sbx_prop_buc_boss_v01') {
      // Đĩa Ø14 xấp xỉ đa giác 12 cạnh = 3 hình vuông xoay 0°/30°/60° (nửa cạnh = bán kính × cos 15°); mặt đi được (STEP_UP 0,5 > 0,1), ngự kiếm bay qua.
      const half = (def.w / 2) * Math.cos(Math.PI / 12);
      for (let k = 0; k < 3; k++) out.push({ id: `${p.id}#${i}_${k}`, x: p.x, z: p.z, hx: half, hz: half, yaw: (k * Math.PI) / 6, rise0: STAGE_BUC_RISE, rise1: STAGE_BUC_RISE, walk: true, fly: 'pass' });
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
export const STAGE_STRUCTS: readonly Dv2Struct[] = [
  ...crowdWalls(),
  ...perimeter(),
  ...propStructs(),
];


/**
 * Hình va chạm của level v2 cho `registerCollision`. `groundAt` lấy từ địa hình của level (mượn `cuu_kieu`): cao độ khối = mặt đất tại tâm.
 */
export function dienVoV2Shapes(groundAt: (x: number, z: number) => number): Shape[] {
  return STAGE_STRUCTS.map((s): Shape => {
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
export function sandboxSpawnAt(i: number, n: number, boss: boolean): { x: number; z: number } {
  const z = dv2Zone(boss ? 'boss' : 'arena');
  if (!boss && n <= STAGE_WAVE_ARC.length) {
    // Đợt quái: các điểm vòng cung cách đều (một con thì đứng điểm giữa).
    const k = n === 1 ? 4 : Math.round((i * (STAGE_WAVE_ARC.length - 1)) / (n - 1));
    return { ...STAGE_WAVE_ARC[k]! };
  }
  if (n <= 1) return { x: z.x, z: z.z };
  const ring = Math.min((z.r ?? 6) - 1.5, boss ? 3 : 2.5 + n * 0.25);
  const a = ((i + 0.5) / n) * Math.PI * 2;
  return { x: z.x + Math.sin(a) * ring, z: z.z - Math.cos(a) * ring };
}

/** Chỗ người chơi đứng khi nạp cảnh mẫu ở khu `id` (mép nam của khu, nhìn vào giữa khu). */
export function sandboxStandAt(id: Dv2ZoneId): { x: number; z: number } {
  if (id === 'cong') return { ...STAGE_SPAWN };
  const z = dv2Zone(id);
  const half = z.r ?? z.hz ?? 0;
  if (half > 5) return { x: z.x, z: z.z + half - 2 };
  return { x: z.x, z: z.hz ? z.z + z.hz + 1.5 : z.z };
}
