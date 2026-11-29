// Quy chuẩn asset VẼ TAY (texture môi trường Sandbox, sprite/atlas VFX, vật thể albedo) — dùng chung cho môi trường và VFX.
// Hàm thuần, không phụ thuộc Node: công cụ `pnpm sbx:check` (tools/asset-pipeline/src/sbx-check.ts) và test gọi lại.
// SSOT văn bản: docs/handbook/hand-painted-standard.md. Palette Thủy Mặc lấy từ đây; client có test đối chiếu với `THUYMAC`.

/** Năm màu Thủy Mặc Kim Tuyến (hex #RRGGBB). Kim tuyến chỉ làm điểm nhấn mảnh. */
export const HP_PALETTE = {
  paper: '#F0EADF',
  wash: '#A5AAA1',
  ink: '#262A29',
  greyGreen: '#647470',
  gold: '#B6A15A',
} as const;

/** Vạch báo quái (HPL2): màu duy nhất được phép đỏ. */
export const HP_TELEGRAPH_RED = '#FF1F3D';

/** Loại asset vẽ tay. */
export type HpKind =
  | 'ground_tile' // tấm sàn lặp
  | 'brush_atlas' // atlas nét cọ/vết mực/decal khu
  | 'backdrop' // phông núi
  | 'card_atlas' // thẻ cây/lá
  | 'strip' // dải sương/mây
  | 'albedo' // albedo 2 tông cho vật thể 3D
  | 'vfx_atlas' // atlas sprite VFX theo hướng tu (ô 512)
  | 'vfx_slash' // vệt chém dải
  | 'vfx_flipbook' // flipbook 16 khung
  | 'vfx_decal'; // decal 512

export const HP_KINDS: readonly HpKind[] = ['ground_tile', 'brush_atlas', 'backdrop', 'card_atlas', 'strip', 'albedo', 'vfx_atlas', 'vfx_slash', 'vfx_flipbook', 'vfx_decal'];

/** Nguồn gốc ảnh. `codex` bắt buộc có `promptHash`. */
export type HpSource = 'human' | 'codex' | 'claude' | 'proc' | 'tripo';
export const HP_SOURCES: readonly HpSource[] = ['human', 'codex', 'claude', 'proc', 'tripo'];

export interface HpSpec {
  /** Cạnh phải là lũy thừa 2 (mipmap, KTX2). */
  pow2: boolean;
  /** Danh sách (rộng, cao) hợp lệ; rỗng = theo ràng buộc dưới. */
  sizes: readonly (readonly [number, number])[];
  maxSide: number;
  /** Có kênh alpha thật (có điểm ảnh trong suốt). */
  alpha: boolean;
  /** Ảnh xám đơn sắc (tô bằng bảng màu lúc phát). */
  neutral: boolean;
  /** Kiểm khoảng cách tới dải palette Thủy Mặc. */
  palette: boolean;
  /** Ô (px) của atlas; 0 = không có ô. */
  cell: number;
  /** Lề trong suốt mỗi ô (px). */
  padding: number;
  /** Mật độ điểm ảnh tham chiếu (ghi chú, không kiểm tự động). */
  texelDensity: string;
  /** Định dạng nén khi vào game. */
  format: 'ktx2-etc1s' | 'ktx2-uastc';
}

const SQ = (n: number): [number, number] => [n, n];

export const HP_SPECS: Readonly<Record<HpKind, HpSpec>> = {
  ground_tile: { pow2: true, sizes: [SQ(1024)], maxSide: 1024, alpha: false, neutral: false, palette: true, cell: 0, padding: 0, texelDensity: '320 px/m, chu kỳ 3,2 m', format: 'ktx2-etc1s' },
  brush_atlas: { pow2: true, sizes: [SQ(2048)], maxSide: 2048, alpha: true, neutral: false, palette: true, cell: 512, padding: 8, texelDensity: 'ô 512 px', format: 'ktx2-etc1s' },
  backdrop: { pow2: false, sizes: [[4096, 768]], maxSide: 4096, alpha: true, neutral: false, palette: true, cell: 0, padding: 0, texelDensity: 'một lần vẽ', format: 'ktx2-etc1s' },
  card_atlas: { pow2: true, sizes: [SQ(2048)], maxSide: 2048, alpha: true, neutral: false, palette: true, cell: 1024, padding: 8, texelDensity: '1024 px/ô', format: 'ktx2-uastc' },
  strip: { pow2: false, sizes: [[1024, 256]], maxSide: 1024, alpha: true, neutral: false, palette: true, cell: 0, padding: 0, texelDensity: 'dải cuộn', format: 'ktx2-etc1s' },
  albedo: { pow2: true, sizes: [SQ(1024), SQ(2048)], maxSide: 2048, alpha: false, neutral: false, palette: true, cell: 0, padding: 0, texelDensity: '256–512 px/m (hero)', format: 'ktx2-uastc' },
  vfx_atlas: { pow2: false, sizes: [], maxSide: 8192, alpha: true, neutral: true, palette: false, cell: 512, padding: 8, texelDensity: 'ô 512 px, 4 cột × ≤ 8 hàng', format: 'ktx2-etc1s' },
  vfx_slash: { pow2: false, sizes: [[1024, 256]], maxSide: 1024, alpha: true, neutral: true, palette: false, cell: 0, padding: 0, texelDensity: 'dải 1024×256', format: 'ktx2-etc1s' },
  vfx_flipbook: { pow2: true, sizes: [SQ(1024)], maxSide: 1024, alpha: true, neutral: true, palette: false, cell: 256, padding: 4, texelDensity: '16 khung 256², lưới 4×4, 20 fps', format: 'ktx2-etc1s' },
  vfx_decal: { pow2: true, sizes: [SQ(512)], maxSide: 512, alpha: true, neutral: true, palette: false, cell: 0, padding: 0, texelDensity: '512²', format: 'ktx2-etc1s' },
};

/** Ngưỡng kiểm điểm ảnh. */
export const HP_LIMITS = {
  /** ΔE (CIE76) tối đa tới dải palette để một điểm ảnh tính là "đúng bảng màu". */
  paletteDeltaE: 8,
  /** Tỉ lệ điểm ảnh đục tối thiểu phải đúng bảng màu (kind có `palette`). */
  paletteShareMin: 0.9,
  /** Tỉ lệ điểm ảnh đục tối đa là đỏ/cam bão hòa (HPL2) ở asset không phải vạch báo. */
  redOrangeShareMax: 0.0005,
  /** Ảnh "xám đơn sắc": độ bão hòa HSV tối đa của điểm ảnh đục. */
  neutralSatMax: 0.08,
  /** Tỉ lệ điểm ảnh đục tối thiểu phải đơn sắc (còn lại cho phép nhiễu nén). */
  neutralShareMin: 0.98,
  /** Alpha ≤ ngưỡng này tính là trong suốt. */
  clearAlpha: 8,
  /** Tỉ lệ điểm ảnh lề ô phải trong suốt. */
  paddingClearMin: 0.995,
  /** Alpha ≥ ngưỡng này tính là đục. */
  opaqueAlpha: 128,
} as const;

// ---------- màu ----------

export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lin(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** sRGB (0–255) → CIE L*a*b* (D65). */
export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

type Lab = readonly [number, number, number];

/** ΔE CIE76. */
export function deltaE76(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function distToSegment(p: Lab, a: Lab, b: Lab): number {
  const ab: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap: [number, number, number] = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2));
  return Math.hypot(p[0] - (a[0] + ab[0] * t), p[1] - (a[1] + ab[1] * t), p[2] - (a[2] + ab[2] * t));
}

const PALETTE_LAB: readonly Lab[] = Object.values(HP_PALETTE).map((h) => {
  const [r, g, b] = hexToRgb(h);
  return rgbToLab(r, g, b);
});

/**
 * Khoảng cách ΔE tới "dải palette": cạnh nối mọi cặp trong năm màu (nội suy giữa các màu, tối đa 12 tông thực tế).
 * Điểm ảnh nằm trên giấy–mực–xám lục–kim tuyến hoặc pha giữa chúng cho khoảng cách gần 0.
 */
export function paletteDistance(r: number, g: number, b: number): number {
  const p = rgbToLab(r, g, b);
  let best = Infinity;
  for (let i = 0; i < PALETTE_LAB.length; i++) {
    for (let j = i; j < PALETTE_LAB.length; j++) {
      const d = distToSegment(p, PALETTE_LAB[i]!, PALETTE_LAB[j]!);
      if (d < best) best = d;
    }
  }
  return best;
}

/** Đỏ/cam bão hòa theo cùng ngưỡng `isRedOrange` (vfxcard.ts): sat HSL > 0,45 và hue ≤ 45° hoặc ≥ 345°. */
export function isRedOrangeRgb(r: number, g: number, b: number): boolean {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  if (d < 1e-6) return false;
  const l = (mx + mn) / 2;
  const sat = d / (1 - Math.abs(2 * l - 1));
  let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return sat > 0.45 && (h <= 45 || h >= 345);
}

/** Độ bão hòa HSV (0–1). */
export function saturationHsv(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

// ---------- tên + meta ----------

/** `sbx_<loại>_<tên>_v<nn>` (môi trường Sandbox) hoặc `vfx_<nhóm>_<tên>_v<nn>` (sprite/atlas VFX). */
export const HP_ID_RE = /^(sbx|vfx)(_[a-z0-9]+)+_v\d{2}$/;

export interface HpMeta {
  id: string;
  kind: HpKind;
  source: HpSource;
  /** Người/nhóm tạo (đạo hiệu, "codex", "claude"). */
  author?: string;
  /** Băm nội dung prompt Codex (bắt buộc khi `source = codex`). */
  promptHash?: string;
  /** Đường dẫn ảnh nguồn, tương đối so với thư mục meta hoặc `DTL_ASSET_SOURCE`. */
  file?: string;
  license: 'dự án sở hữu' | 'CC0';
  /** YYYY-MM-DD. */
  date: string;
  /** `neutral` = xám đơn sắc (VFX mặc định); `hero` = màu thật (chỉ 18 hình chủ đạo, Q4). */
  color?: 'neutral' | 'hero';
  /** `telegraph` = vạch báo quái, được phép đỏ/cam. */
  role?: 'env' | 'telegraph';
}

export function validateHpMeta(m: unknown): string[] {
  const errs: string[] = [];
  if (!m || typeof m !== 'object') return ['meta không phải object'];
  const o = m as Record<string, unknown>;
  const id = o.id;
  if (typeof id !== 'string' || !HP_ID_RE.test(id)) errs.push(`id "${String(id)}" sai dạng sbx_|vfx_<tên>_vNN`);
  if (!HP_KINDS.includes(o.kind as HpKind)) errs.push(`kind "${String(o.kind)}" không hợp lệ`);
  if (!HP_SOURCES.includes(o.source as HpSource)) errs.push(`source "${String(o.source)}" không hợp lệ`);
  if (o.source === 'codex' && !(typeof o.promptHash === 'string' && /^[0-9a-f]{8,64}$/.test(o.promptHash))) errs.push('source=codex cần promptHash (hex 8–64 ký tự)');
  if (o.license !== 'dự án sở hữu' && o.license !== 'CC0') errs.push('license phải là "dự án sở hữu" hoặc "CC0"');
  if (typeof o.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) errs.push('date phải dạng YYYY-MM-DD');
  if (o.color !== undefined && o.color !== 'neutral' && o.color !== 'hero') errs.push('color phải là neutral|hero');
  if (o.role !== undefined && o.role !== 'env' && o.role !== 'telegraph') errs.push('role phải là env|telegraph');
  if (typeof id === 'string' && id.startsWith('sbx_') && o.color === 'hero') errs.push('màu thật (hero) chỉ cho VFX (id vfx_*)');
  return errs;
}

/** Kind có neutral mặc định thì `color = hero` mới được màu thật. */
export function effectiveNeutral(kind: HpKind, color: HpMeta['color']): boolean {
  return HP_SPECS[kind].neutral && color !== 'hero';
}

// ---------- kích thước + điểm ảnh ----------

const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;

export function checkDims(kind: HpKind, w: number, h: number): string[] {
  const s = HP_SPECS[kind];
  const errs: string[] = [];
  if (w > s.maxSide || h > s.maxSide) errs.push(`${w}×${h} vượt cạnh tối đa ${s.maxSide}`);
  if (s.sizes.length > 0 && !s.sizes.some(([a, b]) => a === w && b === h)) errs.push(`${w}×${h} không thuộc kích thước cho phép của ${kind}: ${s.sizes.map(([a, b]) => `${a}×${b}`).join(', ')}`);
  if (s.pow2 && !(isPow2(w) && isPow2(h))) errs.push(`${w}×${h}: cạnh phải là lũy thừa 2`);
  if (s.cell > 0) {
    if (w % s.cell !== 0 || h % s.cell !== 0) errs.push(`${w}×${h} không chia hết cho ô ${s.cell}`);
    if (kind === 'vfx_atlas' && w / s.cell !== 4) errs.push(`atlas VFX phải 4 cột (${w / s.cell} cột)`);
    if (kind === 'vfx_atlas' && h / s.cell > 8) errs.push(`atlas VFX tối đa 8 hàng (${h / s.cell} hàng)`);
  }
  return errs;
}

export interface HpScan {
  w: number;
  h: number;
  opaque: number;
  clear: number;
  /** Tỉ lệ (trên điểm ảnh đục) đúng bảng màu. */
  paletteShare: number;
  redOrangeShare: number;
  neutralShare: number;
  /** Tỉ lệ điểm ảnh lề ô trong suốt (1 nếu không có ô/lề). */
  paddingClear: number;
  /** Số mức độ sáng khác nhau (lượng tử 8) trên điểm ảnh đục: thông tin tham khảo (ảnh hai–ba tông thì thấp). */
  tones: number;
}

/** Quét điểm ảnh RGBA 8 bit (hàng liền nhau, không đệm). */
export function scanPixels(rgba: ArrayLike<number>, w: number, h: number, kind: HpKind): HpScan {
  const spec = HP_SPECS[kind];
  let opaque = 0, clear = 0, inPal = 0, redOr = 0, neutral = 0;
  const tones = new Set<number>();
  const cache = new Map<number, number>();
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4]!, g = rgba[i * 4 + 1]!, b = rgba[i * 4 + 2]!, a = rgba[i * 4 + 3]!;
    if (a <= HP_LIMITS.clearAlpha) { clear++; continue; }
    if (a < HP_LIMITS.opaqueAlpha) continue;
    opaque++;
    if (isRedOrangeRgb(r, g, b)) redOr++;
    if (saturationHsv(r, g, b) <= HP_LIMITS.neutralSatMax) neutral++;
    tones.add(Math.round((0.299 * r + 0.587 * g + 0.114 * b) / 8));
    if (spec.palette) {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let d = cache.get(key);
      if (d === undefined) { d = paletteDistance(r, g, b); cache.set(key, d); }
      if (d <= HP_LIMITS.paletteDeltaE) inPal++;
    }
  }
  let padTotal = 0, padClear = 0;
  if (spec.cell > 0 && spec.padding > 0) {
    const c = spec.cell, p = spec.padding;
    for (let cy = 0; cy < h / c; cy++) {
      for (let cx = 0; cx < w / c; cx++) {
        for (let y = 0; y < c; y++) {
          for (let x = 0; x < c; x++) {
            if (x >= p && x < c - p && y >= p && y < c - p) { x = c - p - 1; continue; }
            padTotal++;
            const idx = ((cy * c + y) * w + cx * c + x) * 4 + 3;
            if (rgba[idx]! <= HP_LIMITS.clearAlpha) padClear++;
          }
        }
      }
    }
  }
  return {
    w, h, opaque, clear,
    paletteShare: opaque ? inPal / opaque : 1,
    redOrangeShare: opaque ? redOr / opaque : 0,
    neutralShare: opaque ? neutral / opaque : 1,
    paddingClear: padTotal ? padClear / padTotal : 1,
    tones: tones.size,
  };
}

/** Đối chiếu kết quả quét với quy chuẩn; trả danh sách lỗi (rỗng = đạt). */
export function judgeScan(kind: HpKind, meta: Pick<HpMeta, 'color' | 'role'>, s: HpScan): string[] {
  const spec = HP_SPECS[kind];
  const errs: string[] = [];
  if (spec.alpha && s.clear === 0) errs.push('thiếu kênh alpha: không có điểm ảnh trong suốt');
  if (!spec.alpha && s.clear > 0) errs.push('có điểm ảnh trong suốt nhưng loại này phải đục');
  if (meta.role !== 'telegraph' && s.redOrangeShare > HP_LIMITS.redOrangeShareMax) errs.push(`đỏ/cam bão hòa ${(s.redOrangeShare * 100).toFixed(2)}% > ${(HP_LIMITS.redOrangeShareMax * 100).toFixed(2)}% (HPL2: đỏ/cam chỉ cho vạch báo quái)`);
  if (spec.palette && s.paletteShare < HP_LIMITS.paletteShareMin) errs.push(`chỉ ${(s.paletteShare * 100).toFixed(1)}% điểm ảnh trong bảng màu Thủy Mặc (cần ≥ ${HP_LIMITS.paletteShareMin * 100}%, ΔE ≤ ${HP_LIMITS.paletteDeltaE})`);
  if (effectiveNeutral(kind, meta.color) && s.neutralShare < HP_LIMITS.neutralShareMin) errs.push(`sprite phải xám đơn sắc: chỉ ${(s.neutralShare * 100).toFixed(1)}% điểm ảnh bão hòa ≤ ${HP_LIMITS.neutralSatMax} (cần ≥ ${HP_LIMITS.neutralShareMin * 100}%; màu thật chỉ cho hình hero)`);
  if (spec.cell > 0 && spec.padding > 0 && s.paddingClear < HP_LIMITS.paddingClearMin) errs.push(`lề ô ${spec.padding} px chưa trong suốt (${(s.paddingClear * 100).toFixed(1)}% < ${HP_LIMITS.paddingClearMin * 100}%)`);
  return errs;
}
