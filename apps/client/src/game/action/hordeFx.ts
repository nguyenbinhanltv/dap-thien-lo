// VFX của bộ chiêu vùng Biển Quái (H4, docs/handbook/horde.md): đọc sự kiện `HEV_FX` của `HordeSim` (ra chiêu / từng nhịp trúng / kết thúc) và điều khiển
// hai lưới instanced của `render/crowd/aoeFx.ts` (vết mực + chỉ vàng sát đất, lưỡi kiếm). Hình vẽ lấy THẲNG từ hình hỏi vùng của mô phỏng (`HordeShape`) và
// tâm / hướng của chính sự kiện: thấy gì trúng nấy. Mỗi chiêu ba pha: báo trước (từ lúc ra chiêu tới nhịp đầu) → trúng (sóng vàng, kiếm cắm) → tan bằng nhiễu.
// Lớp này thuần logic (không đụng three): ghi vào các "bồn" `DecalSink` / `BladeSink` (+ `RibbonSink` / `SparkSink` của lõi cộng, #C4) nên test được
// bằng bồn giả. Không cấp phát mỗi khung.
// Hoành Kiếm Phá Mạch (`fan`, polish #C4) đủ 5 nhịp: Chuẩn bị (đốm vàng xoáy tụ về ngực + lõi khí lớn dần) → Báo hiệu (quạt mực + chỉ vàng chạy mép) →
// Giữ (khựng thuần hình của `hordeFeel`: `dt` = 0 nên hình đứng ở khung đầu của vách) → Tấn công (vách trăng ngang `AoeRibbons` quét, gợn mực vòng tròn,
// tia lửa bật theo đầu vách, chớp ngực; rung do `SKILL_FEEL`) → Hậu quả (vách lún xuống thành tàn mực, rã nhiễu với mép vàng; vết quạt rã sau sóng).
// Ngưng Thần Ấn của Lâm Thồn (`drop` r 5, "ấn vuông dập", polish #C6) có bóng riêng thay cự kiếm (`SKIN_SEAL`): Chuẩn bị (phiến ấn triện ngưng tụ trên
// cao, xoay vào thế, đốm ngọc từ mép vùng xoáy về tâm) → Báo hiệu (vòng tròn vùng trúng + bóng ấn vuông sắc dần, chỉ vàng mép) → Giữ (khựng thuần hình,
// khung đầu là phiến vừa dập, nét triện chớp giấy trắng) → Tấn công (phiến nén dẹt, vành mực vuông nở, bụi ngọc + tia vàng bắn từ bốn cạnh / bốn góc;
// rung do `SKILL_FEEL.drop`) → Hậu quả (phiến lún xuống đất để lại dấu ấn mặt trên, vết lún vuông đậm, rã nhiễu mép vàng).
// Cổ Chỉ Trấn Thế của Lâm Thồn (`drop` r 18, tuyệt chiêu, "cột ngón tay cổ", polish #C9) có bóng riêng (`SKIN_FINGER`) thay cự kiếm của Vạn Kiếm Quy Tông:
// Chuẩn bị (ngón tay khổng lồ hiện dần từ mây trên cao xuống, đốm vàng / ngọc từ khắp vùng xoáy về tâm) → Báo hiệu (vòng vùng trúng r18 + vân tay vàng nhỏ
// hiện ở tâm, ngón hạ nhanh dần, chỉ vàng nếp đốt sáng dần) → Giữ (khựng thuần hình 100 ms của tuyệt chiêu: khung đầu là đầu ngón vừa ấn, chớp giấy trắng) →
// Tấn công (đầu ngón ấn lún, đốt phình; vân tay vàng lan thành sóng tròn tới mép r18, tia vàng / ngọc bắn quanh đầu ngón; MỘT nguồn rung `SKILL_FEEL.ult`)
// → Hậu quả (ngón nhấc lên và rã từ mây xuống, dấu vân tay vàng in lại ở tâm rồi rã nhiễu).
// Hô Phong Hoán Vũ của Lâm Thồn (`rain` r 6, 8 nhịp, "lốc mưa xiên", polish #C11) có bóng riêng (`SKIN_STORM`) thay mưa kiếm của Thiên Kiếm Vũ: Chuẩn bị
// (đốm ngọc từ mép vùng xoáy vào chân phễu, ba dải gió hiện dần từ dưới lên) → Báo hiệu (vòng vùng trúng + phễu gió mực xoáy nghiêng nở dần, chỉ ngọc sáng
// dần) → Giữ (khựng thuần hình `SKILL_FEEL.rain`: phễu và vệt mưa đứng) → Tấn công (phễu bật phình, giọt ngọc bắn tròn, mưa ngọc xiên theo xoáy + gió,
// mỗi nhịp một gợn mực tròn từ chân phễu, giọt bắn ở chỗ chạm; rung do `SKILL_FEEL.rain`) → Hậu quả (mưa tạnh dần, phễu nhấc lên, nở và rã nhiễu, vết rã chậm).
import { HFX_CAST, HFX_END, HFX_HIT, type HordeShape } from '@dtl/shared';
import { AOE_CIRCLE, AOE_FAN, AOE_RECT, AOE_RING, AOE_SQUARE, AOE_WHORL, BLADE_CRESCENT, BLADE_STREAK } from '../../render/crowd/aoeFx';

export interface DecalSink {
  readonly capacity: number;
  count: number;
  set(
    i: number,
    x: number,
    y: number,
    z: number,
    R: number,
    dx: number,
    dz: number,
    kind: number,
    p: number,
    k: number,
    w: number,
    e: number,
    seed: number,
    wash: number,
    alpha: number,
    line: number,
  ): void;
  /** Uốn vết `i` theo mặt sân (sau `set`): y += sx·lx + sz·lz + cx·lx² + cz·lz² + exy·lx·lz với lx, lz ∈ [−1, 1] là tọa độ trong tấm. */
  fit(i: number, sx: number, sz: number, cx: number, cz: number, exy: number): void;
  commit(): void;
}
export interface BladeSink {
  readonly capacity: number;
  count: number;
  set(
    i: number,
    x: number,
    y: number,
    z: number,
    len: number,
    ax: number,
    ay: number,
    az: number,
    width: number,
    alpha: number,
    dissolve: number,
    seed: number,
    glow: number,
  ): void;
  commit(): void;
}

export interface RibbonSink {
  readonly capacity: number;
  count: number;
  set(
    i: number,
    x: number,
    y: number,
    z: number,
    R: number,
    theta: number,
    half: number,
    seed: number,
    sweep: number,
    head: number,
    tail: number,
    erode: number,
    ink: number,
    rIn: number,
    rOut: number,
    yIn: number,
    yOut: number,
    core: number,
    sink: number,
    bleed: number,
    /** Nghiêng (#C11): lệch ngang (m mỗi m cao) theo x / z, và độ ngả ngọc của chỉ mép / lõi; bỏ trống = 0. */
    leanX?: number,
    leanZ?: number,
    jade?: number,
  ): void;
  commit(): void;
}
export interface SparkSink {
  readonly capacity: number;
  count: number;
  /** `jade` (0..1, #C6): ngả ngọc thay vàng cổ (bộ chiêu Lâm Thồn). */
  set(
    i: number,
    x: number,
    y: number,
    z: number,
    size: number,
    vx: number,
    vy: number,
    vz: number,
    trail: number,
    alpha: number,
    heat: number,
    round: number,
    jade?: number,
  ): void;
  commit(): void;
}
/** Phiến ấn triện vuông (#C6, `AoeSeals`): (x, y đáy, z), nửa cạnh, góc, bề dày, nén dọc, phình ngang, mực, rã, hạt giống, lõi cộng, độ nóng, ngọc. */
export interface SealSink {
  readonly capacity: number;
  count: number;
  set(
    i: number,
    x: number,
    y: number,
    z: number,
    half: number,
    theta: number,
    thick: number,
    squash: number,
    bulge: number,
    ink: number,
    erode: number,
    seed: number,
    core: number,
    hot: number,
    jade: number,
  ): void;
  commit(): void;
}
/**
 * Cột ngón tay cổ (#C9, `AoeFingers`): (x, y MẶT ĐẤT, z), bán kính thân, chiều dài, độ cao đầu ngón (m, dọc trục nghiêng; âm = ấn lún), phình đốt, phần
 * mây đầu trên, hiện thân, mực, rã, hạt giống, lõi cộng, độ nóng đầu ngón, ngọc của viền móng.
 */
export interface FingerSink {
  readonly capacity: number;
  count: number;
  set(
    i: number,
    x: number,
    y: number,
    z: number,
    rad: number,
    len: number,
    h: number,
    bulge: number,
    cloud: number,
    form: number,
    ink: number,
    erode: number,
    seed: number,
    core: number,
    hot: number,
    jade: number,
  ): void;
  commit(): void;
}
/** Bồn của lõi cộng (#C4), phiến ấn (#C6) và ngón tay (#C9); thiếu thì chiêu chỉ còn vết + lưỡi như trước. */
export interface CoreSinks {
  ribbons?: RibbonSink;
  sparks?: SparkSink;
  seals?: SealSink;
  fingers?: FingerSink;
}

export interface HordeFxHooks {
  /** Độ cao mặt sân tại (x, z). Có thì vết uốn theo sân và kiếm cắm đúng mặt đất tại chỗ rơi; không có thì mọi thứ nằm ở `gy` của `update`. */
  ground?(x: number, z: number): number;
  /** Bóng riêng của mục `ki` trong bộ chiêu (`SKIN_*`, xem `fxSkin`); không có = bóng mặc định theo loại hình. */
  skin?(ki: number): number;
}

/** Bóng mặc định theo loại hình (cự kiếm của `drop`…). */
export const SKIN_DEFAULT = 0;
/** "Ấn vuông dập" (#C6): `drop` vẽ phiến ấn triện thay cự kiếm. */
export const SKIN_SEAL = 1;
/** "Cột ngón tay cổ" (#C9): `drop` vẽ ngón tay khổng lồ ấn từ mây xuống thay cự kiếm. */
export const SKIN_FINGER = 2;
/** "Lốc mưa xiên" (#C11): `rain` vẽ phễu gió mực xoáy nghiêng + mưa ngọc xiên thay mưa kiếm. */
export const SKIN_STORM = 3;
/** Bóng riêng theo mã chiêu (chiêu cùng loại hình nhưng khác bản sắc, backlog VFX Biển Quái). */
export function fxSkin(skill: string | undefined): number {
  switch (skill) {
    case 'skl_ngung_than_an':
      return SKIN_SEAL;
    case 'skl_co_chi_tran_the':
      return SKIN_FINGER;
    case 'skl_ho_phong_hoan_vu':
      return SKIN_STORM;
    default:
      return SKIN_DEFAULT;
  }
}
/** Bóng có khối lớn (phiến ấn, ngón tay, phễu gió): bị hủy giữa lúc báo trước thì rã trong `abortSec` giây thay vì tắt cứng. */
const heavy = (skin: number): boolean => skin === SKIN_SEAL || skin === SKIN_FINGER || skin === SKIN_STORM;

/** Số chiêu vùng cùng lúc và số kiếm mưa cùng lúc tối đa. */
export const FX_ACTS = 16;
export const FX_DROPS = 96;
/** Số kiếm rơi mỗi nhịp mưa kiếm (desktop / máy yếu). */
export const RAIN_SWORDS = { desktop: 12, low: 7 } as const;
/** Độ cao vết so với mặt đất: trên bóng bầy quái (0,04 m) và trên mặt giấy của bãi Biển Quái H3 (0,06 m). */
const DECAL_Y = 0.12;
/** Vết nhô thêm theo cỡ (m mỗi m bán kính). */
const DECAL_LIFT = 0.004;
/** Mưa kiếm: thời gian rơi, cắm, tan (giây), độ cao bắt đầu rơi, cỡ kiếm (m). */
const RAIN = { fall: 0.22, stick: 0.28, fade: 0.3, height: 11, len: 1.9, width: 0.34 } as const;
/** Kiếm xoay quỹ đạo: cỡ và độ cao (m). */
const ORBIT = { len: 1.7, width: 0.3, y: 1.0, fade: 0.35 } as const;
/** Cự kiếm: thời gian rơi, cắm, tan (giây), độ cao bắt đầu rơi (m), độ dày nét vàng. */
const GIANT = { fall: 0.3, stick: 0.45, fade: 0.5, height: 30, glow: 0.3 } as const;
/** Lưỡi trăng của chiêu `line`: độ cao bay (m), thời gian tan sau khi hết tầm (giây), số lưỡi tối đa mỗi lần ra chiêu. */
const CRESCENT = { y: 0.9, fade: 0.12, max: 8 } as const;
/** Thời gian sóng trúng và tan của vết theo loại hình (giây). */
/**
 * Vách trăng ngang của Hoành Kiếm Phá Mạch (giây tính từ nhịp trúng; m): đầu quét từ `head0` tới hết cung trong `sweep`, thân dài `tail` (phần cung);
 * rã từ `erodeAt` trong `erode`; lõi cộng tắt trong `coreOut` sau khi quét xong; mặt cắt nghiêng từ (rIn·R, yIn) tới (rOut·R, yOut): mép ngoài cao ngang
 * ngực, mặt dải ngửa về camera.
 */
export const FAN_FX = {
  sweep: 0.2,
  head0: 0.14,
  tail: 0.6,
  erodeAt: 0.2,
  erode: 0.5,
  coreOut: 0.16,
  sink: 0.55,
  rIn: 0.66,
  rOut: 1.0,
  yIn: 0.5,
  yOut: 1.6,
  ripple: 0.42,
  life: 0.72,
} as const;
/** Dải cuộn sau lưng lúc Chuẩn bị của `fan` (phần của tầm; m): mảnh, ngang hông → ngực. */
const WIND = { r: 0.4, rIn: 0.5, rOut: 0.78, yIn: 0.8, yOut: 1.35, tail: 0.75 } as const;
/** Lõi cộng của `fan`: số đốm tụ khí / tia lửa (desktop / máy yếu). */
export const FAN_SPARKS = { gather: { desktop: 12, low: 6 }, burst: { desktop: 18, low: 9 } } as const;
/** Số tia / đốm cộng tối đa cùng lúc (sức chứa pool; #C11 nâng 64 → 112 cho mưa ngọc kéo dài 4 s của "lốc mưa xiên"). */
export const FX_SPARKS = 112;
const SPARK_BALLISTIC = 0;
const SPARK_GATHER = 1;
/** Đốm tụ về một điểm cố định (spX, spY, spZ) thay vì ngực người chơi (#C6). */
const SPARK_POINT = 2;
/** Vệt mưa thẳng (#C11): vị trí = gốc + vận tốc · tuổi, không cản, không trọng lực (giọt mưa xiên đều theo gió). */
const SPARK_LINEAR = 3;
/**
 * Lốc mưa xiên của Hô Phong Hoán Vũ (#C11; giây, m, phần). Phễu gió = năm dải lụa (`AoeRibbons`) trên mặt nón quanh tâm vùng, mỗi dải là một nét xoáy nửa
 * vòng (`tail`) quay quanh trục nghiêng (`lean` m ngang mỗi m cao, theo trục x thế giới: camera Biển Quái cố định hướng nên phễu luôn xiên NGANG khung hình)
 * với tốc độ riêng (`spin` × hệ số dải). Báo trước: dải hiện dần từ dưới lên (rã ngược), phễu hẹp `narrow` → đủ, chỉ ngọc sáng dần. Trúng: phễu bật phình
 * `bulge` hồi trong `snap`, lõi sáng nhịp theo từng nhịp mưa (`pulse`), gợn mực vòng tròn từ tâm mỗi nhịp (`ripple`). Mưa: vệt ngọc rơi `fall` giây với tốc
 * độ `fallV`, ngang theo xoáy (`swirl`) + gió (`wind`), dài `trail` giây vận tốc; chạm đất bắn giọt ngọc. Hậu quả: phễu nhấc `lift` m, nở, rã trong `out`.
 */
export const STORM = {
  bands: [
    // phễu cao ~4 m (không 5,5 m): camera Biển Quái nhìn chéo xuống, vùng mưa thường nằm nửa trên khung — phễu cao hơn bị mép trên / băng sóng che
    { rIn: 0.077, rOut: 0.147, yIn: 0.09, yOut: 0.7, spin: 1.6, tail: 0.8, ink: 0.95 },
    { rIn: 0.157, rOut: 0.24, yIn: 0.81, yOut: 1.55, spin: 1.35, tail: 0.75, ink: 0.88 },
    { rIn: 0.25, rOut: 0.333, yIn: 1.63, yOut: 2.37, spin: 1.15, tail: 0.7, ink: 0.8 },
    { rIn: 0.343, rOut: 0.427, yIn: 2.44, yOut: 3.18, spin: 0.95, tail: 0.65, ink: 0.7 },
    { rIn: 0.437, rOut: 0.52, yIn: 3.29, yOut: 4.03, spin: 0.8, tail: 0.6, ink: 0.58 },
  ],
  spin: 3.4,
  lean: 0.3,
  narrow: 0.55,
  snap: 0.22,
  bulge: 1.16,
  pulse: 0.16,
  ripple: 0.4,
  out: 0.8,
  lift: 1,
  fall: 0.34,
  fallV: 18,
  swirl: 4.5,
  wind: 3.2,
  trail: 0.075,
  /** Vệt mưa mực (lớp trộn thường, `BLADE_STREAK` trên lưới lưỡi kiếm): dài theo phần quãng rơi mỗi giây, bề ngang (m), độ đậm. */
  inkLen: 0.13,
  inkW: 0.2,
  inkA: 0.8,
  /** Nền mây mưa: vết tròn nhạt hơn mưa kiếm một chút (vệt mực + phễu là khối chính, nền không thành đĩa mực loang). */
  wash: 0.8,
  jade: 1,
  abort: 0.25,
} as const;
/** Vệt mưa mỗi nhịp, giọt bắn mỗi vệt, đốm tụ lúc Chuẩn bị, giọt ngọc bắn tròn ở nhịp trúng đầu (desktop / máy yếu). */
export const STORM_SPARKS = {
  rain: { desktop: 16, low: 8 },
  splash: { desktop: 1, low: 1 },
  gather: { desktop: 12, low: 6 },
  burst: { desktop: 16, low: 8 },
} as const;
/**
 * Phiến ấn của Ngưng Thần Ấn (#C6; giây, m, phần): ngưng tụ ở độ cao `hover` trong `formAt` phần đầu pha báo trước (to dần từ 0,45, xoay `spin` rad vào
 * thế, rã ngược = hiện dần), rồi dập xuống (nhanh dần) chạm đất đúng nhịp trúng. Cạnh = `side`·R kẹp [`sideMin`, `sideMax`], dày `thick`·nửa cạnh. Lúc
 * dập: nén dọc `squash`, phình `bulge`, hồi trong `settle`; chớp giấy trắng `flash`; lún từ `sinkAt` trong `sink` (mặt trên dừng `rest` m trên đất =
 * dấu ấn); rã từ `erodeAt` trong `erode`; lõi cộng giữ tới `coreHold` rồi tắt trong `coreOut`; vành vuông nở trong `ripple`; hết sau `life`.
 */
export const SEAL = {
  hover: 5,
  formAt: 0.45,
  spin: Math.PI / 4,
  side: 0.36,
  sideMin: 1.2,
  sideMax: 2.4,
  thick: 0.36,
  squash: 0.55,
  bulge: 1.1,
  settle: 0.1,
  flash: 0.14,
  sinkAt: 0.18,
  sink: 0.4,
  rest: 0.08,
  erodeAt: 0.5,
  erode: 0.75,
  coreHold: 0.4,
  coreOut: 0.5,
  ripple: 0.4,
  life: 1.3,
  jade: 0.85,
  abort: 0.2,
} as const;
/** Đốm ngọc tụ về tâm ấn / bụi ngọc bắn từ bốn cạnh (desktop / máy yếu); bốn tia vàng ở bốn góc luôn có. */
export const SEAL_SPARKS = { gather: { desktop: 12, low: 6 }, burst: { desktop: 20, low: 10 }, corners: 4 } as const;
/** Nửa cạnh phiến ấn theo bán kính vùng (m). */
export const sealHalf = (R: number): number => Math.max(SEAL.sideMin, Math.min(SEAL.sideMax, R * SEAL.side));
/**
 * Cột ngón tay của Cổ Chỉ Trấn Thế (#C9; giây, m, phần). Báo trước: trong `formAt` phần đầu ngón hiện từ mây (đầu ngón hạ từ `from` xuống `hover` m), rồi
 * hạ nhanh dần chạm đất đúng nhịp trúng. Bán kính thân = `rad`·R kẹp [`radMin`, `radMax`], dài `len`, phần mây đầu trên `cloud`. Lúc trúng: đầu ngón ấn lún
 * `press` m trong `pressT`, đốt phình `bulge` hồi trong `settle`; chớp giấy trắng `flash`; lõi giữ tới `coreHold` rồi tắt trong `coreOut`; nhấc lên `lift` m
 * từ `liftAt`; rã từ `erodeAt` trong `erode`; hết sau `life`. Vân tay: dấu ở tâm bán kính `print`·bán kính thân với `printRidges` vân; sóng vân `ridges` vân
 * lan từ dấu tới mép vùng trong `wave` giây.
 */
export const FINGER = {
  from: 8,
  hover: 4.5,
  formAt: 0.5,
  rad: 0.075,
  radMin: 1.0,
  radMax: 1.5,
  len: 9,
  cloud: 0.42,
  press: 0.35,
  pressT: 0.06,
  bulge: 1.3,
  settle: 0.16,
  flash: 0.16,
  coreHold: 0.3,
  coreOut: 0.45,
  liftAt: 0.4,
  lift: 2.5,
  erodeAt: 0.32,
  erode: 0.85,
  life: 1.4,
  print: 1.7,
  printRidges: 6,
  ridges: 9,
  wave: 0.6,
  jade: 0.8,
  abort: 0.25,
} as const;
/** Đốm vàng / ngọc tụ về tâm ngón ấn, tia bắn quanh đầu ngón + mảnh vàng vọt lên dọc thân (desktop / máy yếu). */
export const FINGER_SPARKS = { gather: { desktop: 14, low: 7 }, burst: { desktop: 24, low: 12 }, up: { desktop: 6, low: 3 } } as const;
/** Bán kính thân ngón theo bán kính vùng (m). */
export const fingerRad = (R: number): number => Math.max(FINGER.radMin, Math.min(FINGER.radMax, R * FINGER.rad));
/** Giây rã khi bị hủy giữa lúc báo trước, theo bóng. */
const abortSec = (skin: number): number => (skin === SKIN_FINGER ? FINGER.abort : skin === SKIN_STORM ? STORM.abort : SEAL.abort);
/** Ngực nhân vật (m trên mặt đất, m ra trước): chỗ tụ khí. */
const CHEST = { y: 1.2, fwd: 0.45 } as const;
const WAVE = { fan: 0.16, rain: 0.22, drop: 0.3, orbit: 0, line: 0 } as const;
const FADE = { fan: 0.45, rain: 0.5, drop: 0.75, orbit: 0.35, line: 0.4 } as const;

const CAST = 0;
const LIVE = 1;
const END = 2;

interface Act {
  on: boolean;
  shape: HordeShape;
  ki: number;
  /** Bóng riêng (`SKIN_*`). */
  skin: number;
  /** Phiến ấn bị hủy lúc báo trước: giây đã rã (< 0 = không hủy). */
  abort: number;
  slot: number;
  state: number;
  /** Giây đã qua trong trạng thái hiện tại và từ lúc vào LIVE. */
  t: number;
  age: number;
  wait: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Tuổi sóng trúng gần nhất (giây; < 0 = không có) và thời gian sóng đi hết hình. */
  w: number;
  wDur: number;
  /** `line`: số lưỡi đã rời gốc / đã tắt. */
  waves: number;
  ends: number;
  seed: number;
  /** `orbit`: góc thanh kiếm số 0 (rad). */
  ang: number;
  /** `line`: tuổi (giây; < 0 = chưa rời gốc) và gốc của từng lưỡi trăng. */
  wt: Float32Array;
  wx: Float32Array;
  wz: Float32Array;
  /** Mặt uốn đã lấy mẫu cho vết của chiêu: [x, z, R, h0, sx, sz, cx, cz, exy]; `fitOk` = còn dùng được. */
  fit: Float64Array;
  fitOk: boolean;
}

/** Độ đậm mực nền theo cỡ vùng: vùng càng lớn càng nhạt (cự kiếm r20 không được che sân). */
export const washFor = (R: number): number => Math.max(0.14, Math.min(0.42, 0.5 / (1 + R * 0.1)));
/** Thời gian sống tối đa của một chiêu ở trạng thái LIVE (giây): quá mốc này tự tan dù không nhận được `HFX_END` (hết ô vùng, lỡ sự kiện). */
export function liveTtl(sh: HordeShape): number {
  switch (sh.kind) {
    case 'fan':
      return WAVE.fan;
    case 'drop':
      return Math.max(WAVE.drop, GIANT.stick);
    case 'rain':
      return (sh.ticks - 1) * sh.every + 0.45;
    case 'orbit':
      return sh.dur + 0.5;
    case 'line':
      return (sh.waves - 1) * sh.gap + sh.len / sh.speed + 0.5;
  }
}

/** Tuổi (giây từ nhịp trúng) mà chiêu `drop` mới được tắt: cự kiếm cắm + tan, hay phiến ấn lún + rã hết (#C6). */
const dropLife = (skin: number): number => (skin === SKIN_SEAL ? SEAL.life : skin === SKIN_FINGER ? FINGER.life : GIANT.stick + GIANT.fade);

export class HordeFx {
  private readonly acts: Act[] = [];
  private readonly dropX = new Float32Array(FX_DROPS);
  private readonly dropZ = new Float32Array(FX_DROPS);
  /** Mốc đồng hồ lúc kiếm chạm đất (−1 = ô trống). */
  private readonly dropAt = new Float64Array(FX_DROPS).fill(-1);
  private readonly dropTx = new Float32Array(FX_DROPS);
  private readonly dropTz = new Float32Array(FX_DROPS);
  private readonly dropSeed = new Float32Array(FX_DROPS);
  /** Độ cao mặt sân tại chỗ kiếm rơi (NaN = dùng `gy` của khung). */
  private readonly dropY = new Float32Array(FX_DROPS).fill(NaN);
  private gy = 0;
  private dropNext = 0;
  private clock = 0;
  private seed = 20261203;
  private readonly rainN: number;
  // tia / đốm cộng: vị trí, vận tốc (đốm tụ: độ lệch so với ngực lúc sinh), tuổi (< 0 = còn chờ), đời (< 0 = ô trống), cỡ, độ nóng, kiểu
  private readonly spX = new Float32Array(FX_SPARKS);
  private readonly spY = new Float32Array(FX_SPARKS);
  private readonly spZ = new Float32Array(FX_SPARKS);
  private readonly spVx = new Float32Array(FX_SPARKS);
  private readonly spVy = new Float32Array(FX_SPARKS);
  private readonly spVz = new Float32Array(FX_SPARKS);
  private readonly spT = new Float32Array(FX_SPARKS);
  private readonly spLife = new Float32Array(FX_SPARKS).fill(-1);
  private readonly spSize = new Float32Array(FX_SPARKS);
  private readonly spHeat = new Float32Array(FX_SPARKS);
  private readonly spMode = new Uint8Array(FX_SPARKS);
  /** Hướng (dx, dz) của chỗ tụ khí cho đốm tụ. */
  private readonly spDx = new Float32Array(FX_SPARKS);
  private readonly spDz = new Float32Array(FX_SPARKS);
  /** Độ ngả ngọc (0 vàng cổ → 1 ngọc). */
  private readonly spJade = new Float32Array(FX_SPARKS);
  private spNext = 0;
  private readonly gatherN: number;
  private readonly burstN: number;
  private readonly sealGatherN: number;
  private readonly sealBurstN: number;
  private readonly fingerGatherN: number;
  private readonly fingerBurstN: number;
  private readonly fingerUpN: number;
  private readonly stormRainN: number;
  private readonly stormSplashN: number;
  private readonly stormGatherN: number;
  private readonly stormBurstN: number;
  private readonly ribbons: RibbonSink | null;
  private readonly sparks: SparkSink | null;
  private readonly seals: SealSink | null;
  private readonly fingers: FingerSink | null;
  /** Số dải / tia / phiến ấn / ngón tay đã ghi ở khung đang dựng. */
  private nr = 0;
  private ns = 0;
  private nk = 0;
  private nf = 0;
  /** Số vết và số lưỡi kiếm ở khung vừa ghi. */
  decalsLive = 0;
  bladesLive = 0;
  ribbonsLive = 0;
  sparksLive = 0;
  sealsLive = 0;
  fingersLive = 0;

  constructor(
    private readonly decals: DecalSink,
    private readonly blades: BladeSink,
    private readonly hooks: HordeFxHooks = {},
    private readonly low = false,
    core: CoreSinks = {},
  ) {
    this.rainN = low ? RAIN_SWORDS.low : RAIN_SWORDS.desktop;
    this.gatherN = low ? FAN_SPARKS.gather.low : FAN_SPARKS.gather.desktop;
    this.burstN = low ? FAN_SPARKS.burst.low : FAN_SPARKS.burst.desktop;
    this.sealGatherN = low ? SEAL_SPARKS.gather.low : SEAL_SPARKS.gather.desktop;
    this.sealBurstN = low ? SEAL_SPARKS.burst.low : SEAL_SPARKS.burst.desktop;
    this.fingerGatherN = low ? FINGER_SPARKS.gather.low : FINGER_SPARKS.gather.desktop;
    this.fingerBurstN = low ? FINGER_SPARKS.burst.low : FINGER_SPARKS.burst.desktop;
    this.fingerUpN = low ? FINGER_SPARKS.up.low : FINGER_SPARKS.up.desktop;
    this.stormRainN = low ? STORM_SPARKS.rain.low : STORM_SPARKS.rain.desktop;
    this.stormSplashN = low ? STORM_SPARKS.splash.low : STORM_SPARKS.splash.desktop;
    this.stormGatherN = low ? STORM_SPARKS.gather.low : STORM_SPARKS.gather.desktop;
    this.stormBurstN = low ? STORM_SPARKS.burst.low : STORM_SPARKS.burst.desktop;
    this.ribbons = core.ribbons ?? null;
    this.sparks = core.sparks ?? null;
    this.seals = core.seals ?? null;
    this.fingers = core.fingers ?? null;
    for (let i = 0; i < FX_ACTS; i++) {
      this.acts.push({
        on: false,
        shape: { kind: 'fan', range: 1, arc: 1, knock: 0, cap: 1 },
        ki: -1,
        skin: SKIN_DEFAULT,
        abort: -1,
        slot: -1,
        state: CAST,
        t: 0,
        age: 0,
        wait: 0,
        x: 0,
        z: 0,
        dx: 0,
        dz: 1,
        w: -1,
        wDur: 0,
        waves: 0,
        ends: 0,
        seed: 0,
        ang: 0,
        wt: new Float32Array(CRESCENT.max).fill(-1),
        wx: new Float32Array(CRESCENT.max),
        wz: new Float32Array(CRESCENT.max),
        fit: new Float64Array(9),
        fitOk: false,
      });
    }
  }

  /** LCG chỉ cho hình (vị trí kiếm rơi, hạt giống nhiễu); mô phỏng có PRNG riêng. */
  private rng(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  }

  /** Danh sách chiêu đang vẽ dạng `loại:pha:giây` (công cụ chụp ghi kèm ảnh; không dùng trong vòng khung). */
  list(): string[] {
    return this.acts
      .filter((a) => a.on)
      .map((a) => `${a.shape.kind}:${a.state === CAST ? 'cast' : a.state === LIVE ? 'live' : 'end'}:${a.t.toFixed(2)}`);
  }

  /** Số chiêu vùng đang vẽ. */
  get live(): number {
    let n = 0;
    for (const a of this.acts) if (a.on) n++;
    return n;
  }

  /** Mặt nạ bit theo chỉ số mục trong bộ chiêu của các chiêu đang vẽ (công cụ đo gắn nhãn khung). */
  get mask(): number {
    let m = 0;
    for (const a of this.acts) if (a.on && a.ki >= 0 && a.ki < 30) m |= 1 << a.ki;
    return m;
  }

  /** Như `mask` nhưng chỉ các mục đang ở pha BÁO TRƯỚC (vừa ra chiêu, chưa trúng): công cụ chụp bắt đúng đầu chiêu. */
  get castMask(): number {
    let m = 0;
    for (const a of this.acts) if (a.on && a.state === CAST && a.ki >= 0 && a.ki < 30) m |= 1 << a.ki;
    return m;
  }

  /** Bỏ mọi hiệu ứng (trận mới, trận kết thúc, hủy). */
  clear(): void {
    for (const a of this.acts) a.on = false;
    this.dropAt.fill(-1);
    this.spLife.fill(-1);
    this.decals.count = 0;
    this.blades.count = 0;
    if (this.ribbons) this.ribbons.count = 0;
    if (this.sparks) this.sparks.count = 0;
    if (this.seals) this.seals.count = 0;
    if (this.fingers) this.fingers.count = 0;
    this.decalsLive = 0;
    this.bladesLive = 0;
    this.ribbonsLive = 0;
    this.sparksLive = 0;
    this.sealsLive = 0;
    this.fingersLive = 0;
  }

  /** Ô tia / đốm kế tiếp (vòng tròn: đầy thì đè tia cũ nhất). */
  private spark(): number {
    const s = this.spNext;
    this.spNext = (s + 1) % FX_SPARKS;
    return s;
  }

  /** Chuẩn bị của `fan`: đốm vàng sinh trên cung phía trước (r 2,2–3,8 m) rồi xoáy về ngực, tới nơi đúng lúc trúng (`wait` giây). */
  private gather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'fan') return;
    const th0 = Math.atan2(a.dx, a.dz);
    const half = a.shape.arc / 2;
    for (let i = 0; i < this.gatherN; i++) {
      const s = this.spark();
      const th = th0 + (this.rng() * 2 - 1) * half * 1.1;
      const r = 2.2 + this.rng() * 1.6;
      // "vận tốc" của đốm tụ giữ độ lệch lúc sinh (so với ngực): vị trí = ngực + lệch xoay · (1 − tiến độ)²
      this.spVx[s] = Math.sin(th) * r;
      this.spVy[s] = (this.rng() - 0.35) * 1.4;
      this.spVz[s] = Math.cos(th) * r;
      const delay = this.rng() * a.wait * 0.35;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, a.wait - delay);
      this.spSize[s] = 0.1 + this.rng() * 0.07;
      this.spHeat[s] = 0.4 + this.rng() * 0.3;
      this.spMode[s] = SPARK_GATHER;
      this.spJade[s] = 0;
      this.spDx[s] = a.dx;
      this.spDz[s] = a.dz;
    }
  }

  /** Chuẩn bị của ấn vuông (#C6): đốm ngọc sinh quanh mép vùng trúng, xoáy vào tâm ấn sát đất, tới nơi đúng lúc phiến dập (`wait` giây). */
  private sealGather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'drop') return;
    const R = a.shape.radius;
    const y0 = (this.hooks.ground ? this.hooks.ground(a.x, a.z) : this.gy) + sealHalf(R) * SEAL.thick * 0.5;
    for (let i = 0; i < this.sealGatherN; i++) {
      const s = this.spark();
      const th = (i / this.sealGatherN + this.rng() * 0.2) * Math.PI * 2;
      const r = R * (0.75 + this.rng() * 0.25);
      // "vận tốc" giữ độ lệch lúc sinh so với tâm (như đốm tụ ngực); tâm lưu ở spX/spY/spZ
      this.spVx[s] = Math.sin(th) * r;
      this.spVy[s] = 0.2 + this.rng() * 0.9;
      this.spVz[s] = Math.cos(th) * r;
      this.spX[s] = a.x;
      this.spY[s] = y0;
      this.spZ[s] = a.z;
      const delay = this.rng() * a.wait * 0.3;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, a.wait - delay);
      this.spSize[s] = 0.09 + this.rng() * 0.06;
      this.spHeat[s] = 0.3 + this.rng() * 0.3;
      this.spMode[s] = SPARK_POINT;
      this.spJade[s] = SEAL.jade;
    }
  }

  /** Tấn công của ấn vuông (#C6): bụi ngọc bắn thấp ra ngoài từ bốn cạnh phiến (vuông góc cạnh) + bốn tia vàng nóng ở bốn góc. */
  private sealBurst(a: Act): void {
    if (!this.sparks || a.shape.kind !== 'drop') return;
    const h = sealHalf(a.shape.radius) * 1.02;
    const th0 = Math.atan2(a.dx, a.dz);
    const c = Math.cos(th0);
    const sn = Math.sin(th0);
    const y0 = (this.hooks.ground ? this.hooks.ground(a.x, a.z) : this.gy) + 0.12;
    const n = this.sealBurstN + SEAL_SPARKS.corners;
    for (let i = 0; i < n; i++) {
      const s = this.spark();
      const corner = i >= this.sealBurstN;
      let lx: number;
      let lz: number;
      let nx: number;
      let nz: number;
      if (corner) {
        // bốn góc: chéo ra ngoài
        const j = i - this.sealBurstN;
        nx = j & 1 ? 1 : -1;
        nz = j & 2 ? 1 : -1;
        lx = nx * h;
        lz = nz * h;
        nx *= Math.SQRT1_2;
        nz *= Math.SQRT1_2;
      } else {
        // cạnh (i mod 4), vị trí ngẫu nhiên dọc cạnh, pháp tuyến ra ngoài
        const e = i & 3;
        const t = (this.rng() * 2 - 1) * h;
        nx = e === 0 ? 1 : e === 1 ? -1 : 0;
        nz = e === 2 ? 1 : e === 3 ? -1 : 0;
        lx = nx !== 0 ? nx * h : t;
        lz = nz !== 0 ? nz * h : t;
      }
      // cục bộ → thế giới: trục z cục bộ = hướng chiêu (sin θ, cos θ)
      this.spX[s] = a.x + lx * c + lz * sn;
      this.spY[s] = y0;
      this.spZ[s] = a.z + lz * c - lx * sn;
      const wx = nx * c + nz * sn;
      const wz = nz * c - nx * sn;
      const out = corner ? 9 + this.rng() * 3 : 4 + this.rng() * 5;
      const tan = corner ? 0 : (this.rng() - 0.5) * 2.5;
      this.spVx[s] = wx * out - wz * tan;
      this.spVy[s] = corner ? 3 + this.rng() * 1.5 : 0.6 + this.rng() * 2.2;
      this.spVz[s] = wz * out + wx * tan;
      this.spT[s] = -this.rng() * 0.03;
      this.spLife[s] = corner ? 0.32 + this.rng() * 0.1 : 0.3 + this.rng() * 0.25;
      this.spSize[s] = corner ? 0.07 : 0.06 + this.rng() * 0.05;
      // bụi ngọc nguội, tia góc nóng (cộng chồng vẫn dưới trần HDR)
      this.spHeat[s] = corner ? 0.7 : 0.3 + this.rng() * 0.25;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = corner ? 0 : SEAL.jade * 0.85;
    }
  }

  /** Chuẩn bị của ngón tay (#C9): đốm vàng / ngọc (xen kẽ) sinh rải khắp vùng trúng, cao 0,5–3 m, xoáy về tâm sát đất, tới nơi đúng lúc ngón ấn. */
  private fingerGather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'drop') return;
    const R = a.shape.radius;
    const y0 = (this.hooks.ground ? this.hooks.ground(a.x, a.z) : this.gy) + 0.3;
    for (let i = 0; i < this.fingerGatherN; i++) {
      const s = this.spark();
      const th = (i / this.fingerGatherN + this.rng() * 0.15) * Math.PI * 2;
      const r = R * (0.35 + this.rng() * 0.55);
      this.spVx[s] = Math.sin(th) * r;
      this.spVy[s] = 0.5 + this.rng() * 2.5;
      this.spVz[s] = Math.cos(th) * r;
      this.spX[s] = a.x;
      this.spY[s] = y0;
      this.spZ[s] = a.z;
      const delay = this.rng() * a.wait * 0.4;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, a.wait - delay);
      this.spSize[s] = 0.12 + this.rng() * 0.08;
      this.spHeat[s] = 0.3 + this.rng() * 0.3;
      this.spMode[s] = SPARK_POINT;
      this.spJade[s] = i & 1 ? FINGER.jade : 0;
    }
  }

  /** Tấn công của ngón tay (#C9): tia vàng / ngọc bắn thấp tỏa tròn từ quanh đầu ngón + vài mảnh vàng nóng vọt lên dọc thân. */
  private fingerBurst(a: Act): void {
    if (!this.sparks || a.shape.kind !== 'drop') return;
    const rad = fingerRad(a.shape.radius) * 1.1;
    const y0 = (this.hooks.ground ? this.hooks.ground(a.x, a.z) : this.gy) + 0.15;
    const n = this.fingerBurstN + this.fingerUpN;
    for (let i = 0; i < n; i++) {
      const s = this.spark();
      const up = i >= this.fingerBurstN;
      const th = (i / n) * Math.PI * 2 + this.rng() * 0.4;
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      this.spX[s] = a.x + ox * rad;
      this.spY[s] = y0 + (up ? 0.6 + this.rng() * 1.2 : 0);
      this.spZ[s] = a.z + oz * rad;
      const out = up ? 1 + this.rng() * 1.5 : 7 + this.rng() * 6;
      this.spVx[s] = ox * out;
      this.spVy[s] = up ? 7 + this.rng() * 3 : 0.5 + this.rng() * 2;
      this.spVz[s] = oz * out;
      this.spT[s] = -this.rng() * 0.04;
      this.spLife[s] = up ? 0.4 + this.rng() * 0.1 : 0.35 + this.rng() * 0.25;
      this.spSize[s] = up ? 0.09 : 0.07 + this.rng() * 0.05;
      // tia thấp nguội (cộng chồng vẫn dưới trần HDR), mảnh vọt lên nóng hơn
      this.spHeat[s] = up ? 0.75 : 0.3 + this.rng() * 0.3;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = up ? 0 : i & 1 ? FINGER.jade : 0;
    }
  }

  /** Chiều gió của lốc mưa xiên (#C11): ±1 theo trục x thế giới, nghiêng về phía người chơi đang ngắm (hướng chiêu thẳng dọc màn thì nghiêng phải). */
  private stormSide(a: Act): number {
    return a.dx < -0.05 ? -1 : 1;
  }

  /** Chuẩn bị của lốc mưa xiên (#C11): đốm ngọc / vàng sinh quanh mép vùng, sát đất, xoáy vào chân phễu, tới nơi đúng lúc nhịp mưa đầu. */
  private stormGather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'rain') return;
    const R = a.shape.radius;
    const y0 = (this.hooks.ground ? this.hooks.ground(a.x, a.z) : this.gy) + 0.9;
    for (let i = 0; i < this.stormGatherN; i++) {
      const s = this.spark();
      const th = (i / this.stormGatherN + this.rng() * 0.2) * Math.PI * 2;
      const r = R * (0.7 + this.rng() * 0.3);
      this.spVx[s] = Math.sin(th) * r;
      this.spVy[s] = -0.6 + this.rng() * 0.5;
      this.spVz[s] = Math.cos(th) * r;
      this.spX[s] = a.x;
      this.spY[s] = y0;
      this.spZ[s] = a.z;
      const delay = this.rng() * a.wait * 0.3;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, a.wait - delay);
      this.spSize[s] = 0.09 + this.rng() * 0.06;
      this.spHeat[s] = 0.25 + this.rng() * 0.3;
      this.spMode[s] = SPARK_POINT;
      this.spJade[s] = i % 3 === 2 ? 0 : STORM.jade;
    }
  }

  /** Tấn công của lốc mưa xiên (#C11, nhịp đầu): giọt ngọc bắn thấp tỏa tròn từ chân phễu, xoáy theo chiều gió; vài tia vàng nóng. */
  private stormBurst(a: Act): void {
    if (!this.sparks || a.shape.kind !== 'rain') return;
    const R = a.shape.radius;
    const y0 = (this.hooks.ground ? this.hooks.ground(a.x, a.z) : this.gy) + 0.15;
    const r0 = R * STORM.bands[0].rOut;
    for (let i = 0; i < this.stormBurstN; i++) {
      const s = this.spark();
      const th = (i / this.stormBurstN) * Math.PI * 2 + this.rng() * 0.3;
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      const hot = (i & 3) === 0;
      this.spX[s] = a.x + ox * r0;
      this.spY[s] = y0;
      this.spZ[s] = a.z + oz * r0;
      const out = 6 + this.rng() * 4;
      // tiếp tuyến cùng chiều xoáy của phễu (góc tăng): (cos θ, −sin θ)
      const tan = 2 + this.rng() * 2;
      this.spVx[s] = ox * out + oz * tan;
      this.spVy[s] = hot ? 3 + this.rng() * 1.5 : 0.8 + this.rng() * 1.8;
      this.spVz[s] = oz * out - ox * tan;
      this.spT[s] = -this.rng() * 0.03;
      this.spLife[s] = 0.32 + this.rng() * 0.2;
      this.spSize[s] = hot ? 0.07 : 0.06 + this.rng() * 0.04;
      this.spHeat[s] = hot ? 0.7 : 0.3 + this.rng() * 0.25;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = hot ? 0 : STORM.jade * 0.9;
    }
  }

  /**
   * Mưa ngọc xiên của lốc (#C11): `n` vệt chạm đất rải trong vùng trong khoảng [`from`, `from + span`) giây kể từ bây giờ. Vệt rơi thẳng `STORM.fall` giây,
   * ngang theo xoáy quanh tâm (tiếp tuyến) + gió nghiêng của phễu, nên xiên cùng chiều phễu; vệt chạm đất sớm hơn `fall` thì bắt đầu giữa không trung. Mỗi
   * vệt kèm giọt ngọc bắn lên ở chỗ chạm (chờ đúng lúc chạm).
   */
  private stormRain(a: Act, from: number, span: number, n: number): void {
    if (!this.sparks || a.shape.kind !== 'rain' || n <= 0) return;
    const R = a.shape.radius;
    const g = this.hooks.ground;
    const wind = this.stormSide(a) * STORM.wind;
    for (let i = 0; i < n; i++) {
      const tl = from + ((i + this.rng()) / n) * span;
      const th = this.rng() * Math.PI * 2;
      const rr = Math.sqrt(this.rng()) * R * 0.92;
      const x = a.x + Math.sin(th) * rr;
      const z = a.z + Math.cos(th) * rr;
      const gy = g ? g(x, z) : this.gy;
      const tf = STORM.fall * (0.85 + 0.3 * this.rng());
      const sw = STORM.swirl * (0.55 + 0.45 * (rr / R));
      const vx = Math.cos(th) * sw + wind;
      const vz = -Math.sin(th) * sw;
      const vy = -STORM.fallV;
      const s = this.spark();
      // gốc lúc bắt đầu rơi (vị trí = gốc + v·tuổi); chạm đất sau `tl` giây → tuổi lúc này = tf − tl (âm = còn chờ)
      this.spX[s] = x - vx * tf;
      this.spY[s] = gy + 0.05 - vy * tf;
      this.spZ[s] = z - vz * tf;
      this.spVx[s] = vx;
      this.spVy[s] = vy;
      this.spVz[s] = vz;
      this.spT[s] = tf - tl;
      this.spLife[s] = tf;
      this.spSize[s] = 0.06 + this.rng() * 0.03;
      this.spHeat[s] = 0.18 + this.rng() * 0.2;
      this.spMode[s] = SPARK_LINEAR;
      this.spJade[s] = STORM.jade;
      for (let j = 0; j < this.stormSplashN; j++) {
        const q = this.spark();
        const ang = this.rng() * Math.PI * 2;
        const out = 1.2 + this.rng() * 1.6;
        this.spX[q] = x;
        this.spY[q] = gy + 0.06;
        this.spZ[q] = z;
        this.spVx[q] = Math.sin(ang) * out + vx * 0.15;
        this.spVy[q] = 2.2 + this.rng() * 1.6;
        this.spVz[q] = Math.cos(ang) * out + vz * 0.15;
        this.spT[q] = -tl;
        this.spLife[q] = 0.22 + this.rng() * 0.1;
        this.spSize[q] = 0.04 + this.rng() * 0.02;
        this.spHeat[q] = 0.4 + this.rng() * 0.2;
        this.spMode[q] = SPARK_BALLISTIC;
        this.spJade[q] = STORM.jade;
      }
    }
  }

  /**
   * Phễu gió của lốc mưa xiên (#C11): năm dải lụa xoáy nghiêng (`STORM.bands`). Báo trước: dải hiện dần từ dưới lên (rã ngược), phễu nở từ `narrow`, xoáy
   * nhanh dần, chỉ ngọc sáng dần. Đang mưa: phễu bật phình ở nhịp đầu rồi hồi, lõi sáng nhịp theo từng nhịp mưa. Hậu quả: phễu nhấc lên, nở, rã nhiễu.
   * Góc xoáy tích theo giây hình (`d` = 0 lúc khựng: phễu đứng).
   */
  private stormCore(a: Act, cast: boolean, k: number, d: number, gy: number): void {
    const rb = this.ribbons;
    if (!rb || a.shape.kind !== 'rain') return;
    const R = a.shape.radius;
    const y0 = this.hooks.ground ? this.hooks.ground(a.x, a.z) : gy;
    const lean = this.stormSide(a) * STORM.lean;
    let scale: number;
    let ink: number;
    let core: number;
    let erode: number;
    let lift = 0;
    let spinK: number;
    let ab = 0;
    if (cast) {
      // bị hủy giữa lúc báo trước (gục / hết trận): rã nhiễu + tắt lõi trong `STORM.abort` giây
      ab = a.abort < 0 ? 0 : Math.min(1, a.abort / STORM.abort);
      scale = STORM.narrow + (1 - STORM.narrow) * (1 - (1 - k) * (1 - k));
      ink = 0.4 + 0.6 * k;
      core = (0.25 + 0.65 * k * k) * (1 - ab);
      erode = ab;
      spinK = 0.4 + 0.6 * k;
    } else if (a.state === LIVE) {
      const sn = a.age < STORM.snap ? 1 - a.age / STORM.snap : 0;
      scale = 1 + (STORM.bulge - 1) * sn * sn;
      ink = 1;
      const pulse = a.w >= 0 ? Math.exp(-a.w / STORM.pulse) : 0;
      core = Math.min(1, 0.65 + 0.35 * pulse);
      erode = 0;
      spinK = 1 + 0.5 * pulse;
    } else {
      const e = Math.min(1, a.t / STORM.out);
      scale = 1 + 0.25 * e;
      ink = 1 - 0.35 * e;
      core = 0.65 * (1 - e) * (1 - e);
      erode = e;
      lift = STORM.lift * e * e;
      spinK = 1 - 0.5 * e;
    }
    a.ang += d * STORM.spin * spinK;
    const bands = STORM.bands;
    for (let b = 0; b < bands.length && this.nr < rb.capacity; b++) {
      const B = bands[b]!;
      // báo trước: dải b hiện khi k qua b·0,15 (dưới lên); hiện bằng rã ngược nên mép hiện là nét nhiễu, không cắt cứng
      const show = cast ? Math.min(1, Math.max(0, (k - b * 0.15) / 0.3)) : 1;
      const er = Math.max(erode, 1 - show);
      rb.set(
        this.nr++,
        a.x,
        y0,
        a.z,
        R * scale,
        a.ang * B.spin + b * 2.1,
        Math.PI,
        a.seed + b * 0.31,
        1,
        1,
        B.tail,
        er,
        ink * B.ink,
        B.rIn,
        B.rOut,
        B.yIn,
        B.yOut,
        core * show,
        lift * (1 + b * 0.3),
        er,
        lean,
        0,
        STORM.jade,
      );
    }
  }

  /** Tấn công của `fan`: tia lửa bật ra ở thân vách lúc đầu vách đi qua (trễ theo vị trí trên cung), bay ra ngoài + lên, rơi theo trọng lực. */
  private burst(a: Act, gy: number): void {
    if (!this.sparks || a.shape.kind !== 'fan') return;
    const th0 = Math.atan2(a.dx, a.dz);
    const half = a.shape.arc / 2;
    const R = a.shape.range;
    for (let i = 0; i < this.burstN; i++) {
      const s = this.spark();
      const f = this.rng();
      // cùng quy ước với dải lụa: θ = θ0 + (2u − 1)·half, u tăng theo chiều quét
      const th = th0 + (f * 2 - 1) * half;
      const r = R * (FAN_FX.rIn + (FAN_FX.rOut - FAN_FX.rIn) * (0.55 + this.rng() * 0.45));
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      // tiếp tuyến theo chiều θ tăng
      const tx = oz;
      const tz = -ox;
      this.spX[s] = a.x + ox * r;
      this.spY[s] = gy + FAN_FX.yIn + (FAN_FX.yOut - FAN_FX.yIn) * (0.4 + this.rng() * 0.6);
      this.spZ[s] = a.z + oz * r;
      const out = 4 + this.rng() * 5;
      const tan = 2 + this.rng() * 3;
      this.spVx[s] = ox * out + tx * tan;
      this.spVy[s] = 1 + this.rng() * 3;
      this.spVz[s] = oz * out + tz * tan;
      // đầu vách quét chậm dần (ease-out bậc ba): tới góc f sau khoảng (f − head0)/(1 − head0) của ~60% pha quét
      const reach = Math.max(0, (f - FAN_FX.head0) / (1 - FAN_FX.head0));
      this.spT[s] = -reach * FAN_FX.sweep * 0.6;
      this.spLife[s] = 0.28 + this.rng() * 0.22;
      this.spSize[s] = 0.05 + this.rng() * 0.04;
      // nguội hơn đầu vách (tia bật đúng lúc đầu nóng đi qua, cộng chồng không vượt trần HDR)
      this.spHeat[s] = 0.35 + this.rng() * 0.35;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = 0;
    }
  }

  private open(shape: HordeShape, ki: number, x: number, z: number, dx: number, dz: number): Act {
    let a = this.acts.find((q) => !q.on);
    if (!a) {
      // hết ô: lấy lại chiêu đang tan lâu nhất, không có thì chiêu già nhất
      a = this.acts[0]!;
      for (const q of this.acts) {
        const better = q.state === END ? a.state !== END || q.t > a.t : a.state !== END && q.age > a.age;
        if (better) a = q;
      }
    }
    a.on = true;
    a.shape = shape;
    a.ki = ki;
    // thiếu bồn phiến ấn / ngón tay thì lùi về cự kiếm (bóng mặc định), không để chiêu chỉ còn vết
    const skin = this.hooks.skin?.(ki) ?? SKIN_DEFAULT;
    a.skin = (skin === SKIN_SEAL && !this.seals) || (skin === SKIN_FINGER && !this.fingers) || (skin === SKIN_STORM && !this.ribbons) ? SKIN_DEFAULT : skin;
    a.abort = -1;
    a.slot = -1;
    a.state = CAST;
    a.t = 0;
    a.age = 0;
    a.wait = 0;
    a.x = x;
    a.z = z;
    a.dx = dx;
    a.dz = dz;
    a.w = -1;
    a.wDur = 0;
    a.waves = 0;
    a.ends = 0;
    a.seed = this.rng();
    a.ang = Math.atan2(dx, dz);
    a.wt.fill(-1);
    a.fitOk = false;
    return a;
  }

  /** Một loạt kiếm mưa chạm đất sau `inSec` giây, rải đều trong vòng tròn (đúng vùng trúng của nhịp). */
  private rainBatch(x: number, z: number, radius: number, inSec: number): void {
    for (let i = 0; i < this.rainN; i++) {
      const s = this.dropNext;
      this.dropNext = (s + 1) % FX_DROPS;
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * radius * 0.96;
      this.dropX[s] = x + Math.cos(a) * r;
      this.dropZ[s] = z + Math.sin(a) * r;
      this.dropY[s] = this.hooks.ground ? this.hooks.ground(this.dropX[s]!, this.dropZ[s]!) : NaN;
      // lệch nhịp nhẹ trong loạt để không rơi thành một tấm
      this.dropAt[s] = this.clock + Math.max(0, inSec) + (this.rng() - 0.5) * 0.08;
      this.dropTx[s] = (this.rng() - 0.5) * 0.24;
      this.dropTz[s] = (this.rng() - 0.5) * 0.24;
      this.dropSeed[s] = this.rng();
    }
  }

  /**
   * Một sự kiện `HEV_FX` của bước mô phỏng vừa chạy. `shape` = hình ĐÃ KẸP của mục `ki` trong bộ chiêu (`HordeSim.kitShape`); `v` = giây tới lúc trúng
   * (`HFX_CAST`) hoặc thứ tự nhịp (`HFX_HIT`).
   */
  event(phase: number, slot: number, ki: number, v: number, x: number, z: number, dx: number, dz: number, shape: HordeShape): void {
    if (phase === HFX_CAST) {
      const a = this.open(shape, ki, x, z, dx, dz);
      a.wait = Math.max(0.02, v);
      if (shape.kind === 'rain' && a.skin === SKIN_STORM) this.stormGather(a);
      else if (shape.kind === 'rain') this.rainBatch(x, z, shape.radius, a.wait);
      else if (shape.kind === 'fan') this.gather(a);
      else if (shape.kind === 'drop' && a.skin === SKIN_SEAL) this.sealGather(a);
      else if (shape.kind === 'drop' && a.skin === SKIN_FINGER) this.fingerGather(a);
      return;
    }
    if (phase === HFX_HIT) {
      let a: Act | undefined;
      // nhịp sau của vùng đang chạy: khớp theo ô vùng (lưỡi trăng: mọi lưỡi của cùng một lần ra chiêu)
      for (const q of this.acts) {
        if (!q.on || q.ki !== ki || q.state !== LIVE) continue;
        if (shape.kind === 'line' ? q.waves < shape.waves : slot >= 0 && q.slot === slot) a = q;
      }
      if (!a) {
        // nhịp đầu: chiêu đang báo trước lâu nhất của mục này; lỡ sự kiện ra chiêu thì dựng thẳng
        for (const q of this.acts) if (q.on && q.ki === ki && q.state === CAST && (!a || q.t > a.t)) a = q;
        a ??= this.open(shape, ki, x, z, dx, dz);
        a.state = LIVE;
        a.t = 0;
        a.age = 0;
        a.slot = slot;
      }
      a.shape = shape;
      a.x = x;
      a.z = z;
      switch (shape.kind) {
        case 'fan':
        case 'drop':
          a.dx = dx;
          a.dz = dz;
          a.w = 0;
          a.wDur = shape.kind === 'fan' ? WAVE.fan : WAVE.drop;
          if (shape.kind === 'fan') this.burst(a, this.hooks.ground ? this.hooks.ground(x, z) : this.gy);
          else if (a.skin === SKIN_SEAL) this.sealBurst(a);
          else if (a.skin === SKIN_FINGER) this.fingerBurst(a);
          break;
        case 'rain':
          a.w = 0;
          a.wDur = WAVE.rain;
          if (a.skin === SKIN_STORM) {
            // nhịp đầu: giọt ngọc bắn tròn + mưa cho khoảng tới nhịp kế (vệt đã ở giữa không trung: khung Giữ thấy mưa đứng); mỗi nhịp còn nhịp sau thì
            // rơi trước cho khoảng [every, 2·every) (vệt xuất phát đúng đỉnh phễu); khoảng sau nhịp cuối mưa thưa một nửa (tạnh dần lúc phễu rã)
            if (v === 0) {
              this.stormBurst(a);
              this.stormRain(a, 0, shape.every, this.stormRainN);
            }
            if (v + 1 < shape.ticks && slot >= 0) this.stormRain(a, shape.every, shape.every, v + 2 < shape.ticks ? this.stormRainN : Math.ceil(this.stormRainN / 2));
          } else if (v + 1 < shape.ticks && slot >= 0) this.rainBatch(x, z, shape.radius, shape.every);
          break;
        case 'orbit':
          a.ang = Math.atan2(dx, dz);
          break;
        case 'line':
          a.dx = dx;
          a.dz = dz;
          if (a.waves < CRESCENT.max) {
            a.wt[a.waves] = 0;
            a.wx[a.waves] = x;
            a.wz[a.waves] = z;
          }
          a.waves++;
          a.w = 0;
          a.wDur = shape.len / shape.speed;
          break;
      }
      return;
    }
    if (phase === HFX_END) {
      for (const q of this.acts) {
        if (!q.on || q.ki !== ki || q.state !== LIVE) continue;
        if (shape.kind === 'line') {
          if (++q.ends >= shape.waves) this.fade(q);
          return;
        }
        if (q.slot === slot) {
          this.fade(q);
          return;
        }
      }
    }
  }

  /** Trận kết thúc (mô phỏng không phát `HFX_END` khi người chơi gục / hết quái): mọi chiêu đang chạy tan dần, kiếm mưa chưa rơi thì bỏ. */
  finish(): void {
    for (const a of this.acts) {
      if (!a.on) continue;
      // phiến ấn / ngón tay đang ngưng tụ là khối lớn: rã nhanh thay vì tắt cứng
      if (a.state === CAST && heavy(a.skin)) a.abort = Math.max(a.abort, 0);
      else if (a.state === CAST) a.on = false;
      else this.fade(a);
    }
    for (let s = 0; s < FX_DROPS; s++) if (this.dropAt[s]! > this.clock) this.dropAt[s] = -1;
    // mưa lốc (#C11) đã hẹn trước tới 1 s: vệt chưa bắt đầu rơi thì bỏ, giọt bắn của vệt chưa rơi cũng bỏ (vệt đang rơi giữ giọt bắn của nó)
    for (let s = 0; s < FX_SPARKS; s++) {
      const t = this.spT[s]!;
      if (this.spLife[s]! < 0 || t >= 0) continue;
      if (this.spMode[s] === SPARK_LINEAR || t < -STORM.fall * 1.15) this.spLife[s] = -1;
    }
  }

  private fade(a: Act): void {
    if (a.state === END) return;
    a.state = END;
    a.t = 0;
  }

  /**
   * Ghi vết của chiêu `a` vào ô `i`, uốn theo mặt sân quanh (x, z) trong ô vuông ±R: lấy mẫu 9 điểm độ cao (tâm, bốn cạnh, bốn góc) rồi khớp mặt bậc hai.
   * Mẫu được giữ lại tới khi vết dời quá 0,35 m hoặc đổi cỡ (vết đứng yên lấy mẫu đúng một lần).
   */
  private put(
    a: Act,
    i: number,
    x: number,
    z: number,
    R: number,
    dx: number,
    dz: number,
    kind: number,
    p: number,
    k: number,
    w: number,
    e: number,
    seed: number,
    wash: number,
    alpha: number,
    line: number,
  ): void {
    const dec = this.decals;
    const g = this.hooks.ground;
    if (!g) {
      dec.set(i, x, this.gy + DECAL_Y, z, R, dx, dz, kind, p, k, w, e, seed, wash, alpha, line);
      return;
    }
    const f = a.fit;
    if (!a.fitOk || Math.abs(x - f[0]!) + Math.abs(z - f[1]!) > 0.35 || Math.abs(R - f[2]!) > 0.2) {
      const h0 = g(x, z);
      const xp = g(x + R, z);
      const xm = g(x - R, z);
      const zp = g(x, z + R);
      const zm = g(x, z - R);
      f[0] = x;
      f[1] = z;
      f[2] = R;
      f[3] = h0;
      f[4] = (xp - xm) / 2;
      f[5] = (zp - zm) / 2;
      f[6] = (xp + xm) / 2 - h0;
      f[7] = (zp + zm) / 2 - h0;
      f[8] = (g(x + R, z + R) - g(x + R, z - R) - g(x - R, z + R) + g(x - R, z - R)) / 4;
      a.fitOk = true;
    }
    // vết lớn nhô thêm một chút: mặt bậc hai không bám hết gợn nhỏ của sân
    dec.set(i, x, f[3]! + DECAL_Y + R * DECAL_LIFT, z, R, dx, dz, kind, p, k, w, e, seed, wash, alpha, line);
    dec.fit(i, f[4]!, f[5]!, f[6]!, f[7]!, f[8]!);
  }

  /**
   * Vết đồng tâm nhỏ hơn vết chính của `a` (bán kính `R0`, vết này cỡ `s`·R0, 0 < s ≤ 1) ghi ngay sau `put` của vết chính: đổi thang mặt khớp bậc hai sẵn có (u = s·u′) thay vì
   * lấy mẫu lại — vết có R đổi từng khung (gợn nở) sẽ làm `put` lấy 9 mẫu mỗi khung.
   */
  private putInner(a: Act, i: number, R0: number, s: number, kind: number, p: number, e: number, seed: number, wash: number, alpha: number, line: number): void {
    const dec = this.decals;
    const R = R0 * s;
    if (!this.hooks.ground || !a.fitOk) {
      dec.set(i, a.x, this.gy + DECAL_Y, a.z, R, a.dx, a.dz, kind, p, 1, -1, e, seed, wash, alpha, line);
      return;
    }
    const f = a.fit;
    const s2 = s * s;
    dec.set(i, a.x, f[3]! + DECAL_Y + R * DECAL_LIFT, a.z, R, a.dx, a.dz, kind, p, 1, -1, e, seed, wash, alpha, line);
    dec.fit(i, f[4]! * s, f[5]! * s, f[6]! * s2, f[7]! * s2, f[8]! * s2);
  }

  /** Mỗi khung (giây thật): tiến các pha, bám người chơi (px, pz) cho hình gắn theo người, ghi bộ đệm hai lưới. `gy` = độ cao mặt đất tại người chơi. */
  update(dt: number, px: number, pz: number, gy: number): void {
    const d = Math.min(Math.max(dt, 0), 0.1);
    this.clock += d;
    this.gy = gy;
    const g = this.hooks.ground;
    const dec = this.decals;
    const bl = this.blades;
    let nd = 0;
    let nb = 0;
    this.nr = 0;
    this.ns = 0;
    this.nk = 0;
    this.nf = 0;
    for (const a of this.acts) {
      if (!a.on) continue;
      a.t += d;
      const sh = a.shape;
      if (a.state === CAST) {
        // báo trước quá hạn mà không có nhịp trúng (người chơi gục giữa lúc vung): bỏ
        // (phiến ấn / ngón tay thì rã trong `abortSec` giây thay vì tắt cứng)
        if (a.abort < 0 && a.t > a.wait + 0.6) {
          if (heavy(a.skin)) a.abort = 0;
          else {
            a.on = false;
            continue;
          }
        }
        if (a.abort >= 0) {
          a.abort += d;
          if (a.abort >= abortSec(a.skin)) {
            a.on = false;
            continue;
          }
        }
      } else {
        a.age += d;
        if (a.w >= 0) a.w += d;
        if (a.state === LIVE) {
          if (a.age > liveTtl(sh)) this.fade(a);
        } else if (
          a.t >= (a.skin === SKIN_STORM ? STORM.out : FADE[sh.kind]) &&
          (sh.kind !== 'drop' || a.age > dropLife(a.skin)) &&
          (sh.kind !== 'fan' || a.age >= FAN_FX.life)
        ) {
          a.on = false;
          continue;
        }
      }
      const cast = a.state === CAST;
      const k = cast ? Math.min(1, a.t / a.wait) : 1;
      const e = a.state === END ? Math.min(1, a.t / (a.skin === SKIN_STORM ? STORM.out : FADE[sh.kind])) : 0;
      const w = !cast && a.w >= 0 && a.wDur > 0 && a.w <= a.wDur * 1.25 ? a.w / a.wDur : -1;
      if (nd < dec.capacity) {
        switch (sh.kind) {
          case 'fan': {
            const x = cast ? px : a.x;
            const z = cast ? pz : a.z;
            // quạt một nhịp: sau sóng trúng tự tan (không chờ END)
            const ef = cast ? 0 : Math.min(1, Math.max(0, a.age - 0.08) / FADE.fan);
            if (ef < 1)
              this.put(
                a,
                nd++,
                x,
                z,
                sh.range,
                a.dx,
                a.dz,
                AOE_FAN,
                Math.cos(sh.arc / 2),
                k,
                w,
                Math.max(e, ef),
                a.seed,
                washFor(sh.range),
                1,
                1,
              );
            // gợn mực tròn từ chân người (sóng xung kích): vành mỏng nở 0,25R → 1,15R, rã dần
            if (!cast && a.age < FAN_FX.ripple && nd < dec.capacity) {
              const q = a.age / FAN_FX.ripple;
              const R = sh.range * (0.25 + 0.9 * (1 - (1 - q) * (1 - q)));
              this.put(
                a,
                nd++,
                a.x,
                a.z,
                R,
                a.dx,
                a.dz,
                AOE_RING,
                Math.max(0, 1 - 0.55 / R),
                1,
                -1,
                q,
                a.seed + 0.37,
                0.32,
                1 - q * 0.5,
                0.45,
              );
            }
            if (!cast && ef >= 1 && a.age >= FAN_FX.life) a.on = false;
            break;
          }
          case 'drop': {
            const ef = cast ? 0 : Math.min(1, Math.max(0, a.age - 0.18) / FADE.drop);
            // tuyệt chiêu r18 của ngón tay: mép vùng hiện sớm (từ ~0,3 pha báo trước) thay vì chỉ đủ vòng lúc sắp trúng
            const kc = a.skin === SKIN_FINGER ? Math.min(1, 0.6 + k) : k;
            this.put(a, nd++, a.x, a.z, sh.radius, a.dx, a.dz, AOE_CIRCLE, 0, kc, w, Math.max(e, ef), a.seed, washFor(sh.radius), 1, 1);
            if (a.skin === SKIN_SEAL) nd = this.sealDecals(a, nd, cast, k, e);
            else if (a.skin === SKIN_FINGER) nd = this.fingerDecals(a, nd, cast, k, e);
            if (!cast && ef >= 1 && a.age > dropLife(a.skin)) a.on = false;
            break;
          }
          case 'rain':
            this.put(
              a,
              nd++,
              a.x,
              a.z,
              sh.radius,
              a.dx,
              a.dz,
              AOE_CIRCLE,
              0,
              k,
              w,
              e,
              a.seed,
              washFor(sh.radius) * (cast ? 1 : 0.85) * (a.skin === SKIN_STORM ? STORM.wash : 1),
              cast && a.abort >= 0 ? Math.max(0, 1 - a.abort / abortSec(a.skin)) : 1,
              cast ? 1 : 0.8,
            );
            // lốc mưa xiên (#C11): mỗi nhịp mưa một gợn mực tròn nở từ chân phễu ra gần mép vùng (sóng mặt đất của Tấn công)
            // máy yếu bỏ gợn (vết vuông phủ cả vùng, tốn tô điểm ảnh); gợn đồng tâm dùng lại mặt khớp của vết chính, không lấy mẫu lại mỗi khung
            if (a.skin === SKIN_STORM && !this.low && !cast && a.state === LIVE && a.w >= 0 && a.w < STORM.ripple && nd < dec.capacity) {
              const q = a.w / STORM.ripple;
              const Rr = sh.radius * (0.15 + 0.8 * (1 - (1 - q) * (1 - q)));
              this.putInner(a, nd++, sh.radius, Rr / sh.radius, AOE_RING, Math.max(0, 1 - 0.5 / Rr), q, a.seed + 0.53, 0.3, 1 - q * 0.5, 0.4);
            }
            break;
          case 'orbit': {
            const R = sh.radius + sh.width;
            // vành bám người chơi; lúc báo trước vành nở từ trong ra
            const grow = cast ? 0.35 + 0.65 * k : 1;
            this.put(
              a,
              nd++,
              px,
              pz,
              R * grow,
              a.dx,
              a.dz,
              AOE_RING,
              (sh.radius - sh.width) / R,
              1,
              -1,
              e,
              a.seed,
              cast ? 0.16 : 0.1,
              cast ? k : 1,
              cast ? 1 : 0.55,
            );
            break;
          }
          case 'line': {
            const R = sh.len / 2;
            const ox = cast ? px : a.x;
            const oz = cast ? pz : a.z;
            this.put(
              a,
              nd++,
              ox + a.dx * R,
              oz + a.dz * R,
              R,
              a.dx,
              a.dz,
              AOE_RECT,
              sh.half / R,
              k,
              w,
              e,
              a.seed,
              washFor(sh.half * 2),
              1,
              cast ? 1 : 0.7,
            );
            break;
          }
        }
      }
      if (sh.kind === 'fan') this.fanCore(a, cast, k, px, pz, gy);
      else if (sh.kind === 'rain' && a.skin === SKIN_STORM) this.stormCore(a, cast, k, d, gy);
      // lưỡi kiếm của chiêu
      if (sh.kind === 'orbit') {
        const n = sh.swords;
        if (!cast) a.ang += sh.spin * d;
        const grow = cast ? 0.25 + 0.75 * k : a.state === END ? 1 + 0.3 * e : 1;
        const rad = sh.radius * grow;
        const alpha = cast ? k : 1 - e;
        // lúc báo trước kiếm đã xoay (chậm dần đều tới tốc độ thật) để không giật khi nhịp đầu tới
        const base = cast ? a.ang - sh.spin * (a.wait - a.t) * 0.5 : a.ang;
        for (let i = 0; i < n && nb < bl.capacity; i++) {
          const th = base + (i / n) * Math.PI * 2;
          const sx = Math.sin(th);
          const sz = Math.cos(th);
          // trục kiếm = tiếp tuyến theo chiều xoay (mũi kiếm đi trước); góc tăng thì (sin, cos) quay theo (cos, −sin)
          const tx = Math.cos(th);
          const tz = -Math.sin(th);
          bl.set(
            nb++,
            px + sx * rad - tx * ORBIT.len * 0.5,
            gy + ORBIT.y,
            pz + sz * rad - tz * ORBIT.len * 0.5,
            ORBIT.len,
            tx,
            0,
            tz,
            ORBIT.width,
            alpha,
            e,
            a.seed + i * 0.13,
            1,
          );
        }
      } else if (sh.kind === 'drop' && a.skin === SKIN_SEAL) {
        this.sealCore(a, cast, gy);
      } else if (sh.kind === 'drop' && a.skin === SKIN_FINGER) {
        this.fingerCore(a, cast, gy);
      } else if (sh.kind === 'drop' && nb < bl.capacity) {
        const len = Math.max(4, Math.min(9, sh.radius * 0.45));
        const fall = Math.min(GIANT.fall, a.wait * 0.6);
        // mũi kiếm chạm đất đúng lúc trúng: rơi trong `fall` giây cuối của pha báo trước, cắm, rồi tan
        const h = cast ? (a.t >= a.wait - fall ? Math.max(0, (a.wait - a.t) / fall) * GIANT.height : -1) : 0;
        if (h >= 0) {
          const dis = cast ? 0 : Math.min(1, Math.max(0, a.age - GIANT.stick) / GIANT.fade);
          // trục chỉ xuống: chuôi ở trên, mũi cắm sâu 6% chiều dài
          bl.set(nb++, a.x, (g ? g(a.x, a.z) : gy) + h + len * 0.94, a.z, len, 0, -1, 0, len * 0.15, 1, dis, a.seed, GIANT.glow);
        }
      } else if (sh.kind === 'line' && !cast) {
        // lưỡi trăng: mép trước ở đúng quãng đường lưỡi của mô phỏng đã đi (tuổi × tốc độ), bề ngang = bề rộng dải trúng
        const T = sh.len / sh.speed;
        const L = sh.half;
        for (let i = 0; i < CRESCENT.max && i < a.waves; i++) {
          let t = a.wt[i]!;
          if (t < 0) continue;
          t += d;
          if (t > T + CRESCENT.fade) {
            a.wt[i] = -1;
            continue;
          }
          a.wt[i] = t;
          if (nb >= bl.capacity) continue;
          const dist = Math.min(sh.len, t * sh.speed) - L;
          const cx = a.wx[i]! + a.dx * dist;
          const cz = a.wz[i]! + a.dz * dist;
          bl.set(
            nb++,
            cx,
            (g ? g(cx, cz) : gy) + CRESCENT.y,
            cz,
            L,
            a.dx,
            0,
            a.dz,
            sh.half * 2,
            Math.min(1, t / 0.04),
            t > T ? (t - T) / CRESCENT.fade : 0,
            a.seed + i * 0.21,
            BLADE_CRESCENT + 1,
          );
        }
      }
    }
    // mưa kiếm: mỗi thanh rơi → cắm → tan theo đồng hồ riêng
    const at = this.dropAt;
    for (let s = 0; s < FX_DROPS; s++) {
      const land = at[s]!;
      if (land < 0) continue;
      const t = this.clock - land;
      if (t < -RAIN.fall) continue;
      if (t > RAIN.stick + RAIN.fade) {
        at[s] = -1;
        continue;
      }
      if (nb >= bl.capacity) continue;
      const h = t < 0 ? (-t / RAIN.fall) * RAIN.height : 0;
      const tx = this.dropTx[s]!;
      const tz = this.dropTz[s]!;
      const l = Math.sqrt(tx * tx + 1 + tz * tz);
      const ax = tx / l;
      const ay = -1 / l;
      const az = tz / l;
      const dis = t > RAIN.stick ? (t - RAIN.stick) / RAIN.fade : 0;
      // mũi ở (dropX, gy + h − 12% chiều dài chìm đất), chuôi lùi ngược trục
      const base = this.dropY[s]!;
      const tipY = (base === base ? base : gy) + h - RAIN.len * 0.12;
      bl.set(
        nb++,
        this.dropX[s]! - ax * RAIN.len,
        tipY - ay * RAIN.len,
        this.dropZ[s]! - az * RAIN.len,
        RAIN.len,
        ax,
        ay,
        az,
        RAIN.width,
        t < 0 ? Math.min(1, (t + RAIN.fall) / 0.06) : 1,
        dis,
        this.dropSeed[s]!,
        1,
      );
    }
    nb = this.stepSparks(d, px, pz, gy, nb);
    dec.count = nd;
    bl.count = nb;
    this.decalsLive = nd;
    this.bladesLive = nb;
    if (nd > 0) dec.commit();
    if (nb > 0) bl.commit();
    const rb = this.ribbons;
    if (rb) {
      rb.count = this.nr;
      if (this.nr > 0) rb.commit();
    }
    const sp = this.sparks;
    if (sp) {
      sp.count = this.ns;
      if (this.ns > 0) sp.commit();
    }
    const sk = this.seals;
    if (sk) {
      sk.count = this.nk;
      if (this.nk > 0) sk.commit();
    }
    const fg = this.fingers;
    if (fg) {
      fg.count = this.nf;
      if (this.nf > 0) fg.commit();
    }
    this.ribbonsLive = this.nr;
    this.sparksLive = this.ns;
    this.sealsLive = this.nk;
    this.fingersLive = this.nf;
  }

  /**
   * Vết sát đất riêng của ấn vuông (#C6), ghi tiếp từ ô `nd`, trả ô kế. Báo hiệu: bóng ấn vuông đặc to hơn phiến, co về đúng cỡ và đậm dần khi phiến rơi,
   * chỉ vàng mép hiện theo `k`. Sau nhịp trúng: vết lún vuông đậm rã chậm + vành mực vuông nở từ mép phiến ra gần mép vùng.
   */
  private sealDecals(a: Act, nd: number, cast: boolean, k: number, e: number): number {
    if (a.shape.kind !== 'drop') return nd;
    const cap = this.decals.capacity;
    const R = a.shape.radius;
    const h = sealHalf(R);
    if (nd < cap) {
      const side = cast ? h * (1 + 0.6 * (1 - k)) : h * 1.04;
      const es = cast ? 0 : Math.max(e, Math.min(1, Math.max(0, a.age - SEAL.erodeAt) / SEAL.erode));
      const fade = cast && a.abort >= 0 ? Math.max(0, 1 - a.abort / SEAL.abort) : 1;
      this.put(
        a,
        nd++,
        a.x,
        a.z,
        side,
        a.dx,
        a.dz,
        AOE_SQUARE,
        -1,
        1,
        -1,
        es,
        a.seed + 0.61,
        cast ? 0.12 + 0.3 * k : 0.5,
        fade,
        cast ? k : 0.8,
      );
    }
    if (!cast && a.age < SEAL.ripple && nd < cap) {
      const q = a.age / SEAL.ripple;
      const side = h * 1.05 + (R * 0.92 - h * 1.05) * (1 - (1 - q) * (1 - q));
      this.put(
        a,
        nd++,
        a.x,
        a.z,
        side,
        a.dx,
        a.dz,
        AOE_SQUARE,
        Math.max(0, 1 - 0.6 / side),
        1,
        -1,
        q,
        a.seed + 0.29,
        0.34,
        1 - q * 0.5,
        0.5,
      );
    }
    return nd;
  }

  /**
   * Phiến ấn của ấn vuông (#C6). Báo trước: ngưng tụ trên cao (to dần, xoay vào thế, hiện dần bằng rã ngược, nét triện sáng dần) rồi dập xuống nhanh dần,
   * chạm đất đúng nhịp trúng. Sau nhịp trúng: nén dẹt + phình rồi hồi, chớp giấy trắng, lún xuống còn mặt trên làm dấu ấn, lõi cộng tắt, rã nhiễu.
   */
  private sealCore(a: Act, cast: boolean, gy: number): void {
    const sk = this.seals;
    if (!sk || this.nk >= sk.capacity || a.shape.kind !== 'drop') return;
    const h = sealHalf(a.shape.radius);
    const thick = h * SEAL.thick;
    const th0 = Math.atan2(a.dx, a.dz);
    const y0 = this.hooks.ground ? this.hooks.ground(a.x, a.z) : gy;
    if (cast) {
      // bị hủy giữa lúc ngưng tụ (gục / hết trận): rã nhiễu + tắt lõi trong `SEAL.abort` giây
      const ab = a.abort < 0 ? 0 : Math.min(1, a.abort / SEAL.abort);
      const tf = a.wait * SEAL.formAt;
      if (a.t < tf) {
        const q = a.t / tf;
        const eo = 1 - (1 - q) * (1 - q) * (1 - q);
        sk.set(
          this.nk++,
          a.x,
          y0 + SEAL.hover * (1 - 0.12 * q),
          a.z,
          h * (0.45 + 0.55 * eo),
          th0 + SEAL.spin * (1 - eo),
          thick,
          1,
          1,
          1,
          Math.max(1 - eo, ab),
          a.seed,
          (0.25 + 0.45 * q) * (1 - ab),
          0,
          SEAL.jade,
        );
      } else {
        const q = Math.min(1, (a.t - tf) / Math.max(1e-3, a.wait - tf));
        // rơi nhanh dần (đáy chạm đất đúng lúc trúng); giãn dọc nhẹ chỉ khi đang lao, nhịp trúng tới muộn thì phiến nằm nguyên dáng chờ
        sk.set(
          this.nk++,
          a.x,
          y0 + SEAL.hover * 0.88 * (1 - q * q * q),
          a.z,
          h,
          th0,
          thick,
          a.t <= a.wait ? 1 + 0.15 * q : 1,
          1,
          1,
          ab,
          a.seed,
          (0.7 + 0.3 * q) * (1 - ab),
          0,
          SEAL.jade,
        );
      }
      return;
    }
    const t = a.age;
    if (t >= SEAL.life) return;
    const qs = Math.min(1, t / SEAL.settle);
    const eo = 1 - (1 - qs) * (1 - qs);
    const squash = SEAL.squash + (0.85 - SEAL.squash) * eo;
    const bulge = SEAL.bulge + (1.02 - SEAL.bulge) * eo;
    const hot = t < SEAL.flash ? (1 - t / SEAL.flash) * (1 - t / SEAL.flash) : 0;
    const core = t < SEAL.coreHold ? 1 - 0.4 * Math.min(1, t / 0.15) : Math.max(0, 0.6 * (1 - (t - SEAL.coreHold) / SEAL.coreOut));
    const qk = Math.min(1, Math.max(0, (t - SEAL.sinkAt) / SEAL.sink));
    // lún: mặt trên dừng `rest` m trên đất (dấu ấn), phần dưới khuất trong đất (thử độ sâu)
    const sink = -(thick * squash - SEAL.rest) * qk * qk * (3 - 2 * qk);
    const e = Math.min(1, Math.max(0, (t - SEAL.erodeAt) / SEAL.erode));
    sk.set(this.nk++, a.x, y0 + sink, a.z, h, th0, thick, squash, bulge, 1 - 0.3 * e, e, a.seed, core, hot, SEAL.jade);
  }

  /**
   * Vết sát đất riêng của ngón tay (#C9), ghi tiếp từ ô `nd`, trả ô kế. Báo hiệu: dấu vân tay vàng nhỏ ở tâm hiện dần theo `k` (chỗ đầu ngón sẽ ấn). Sau
   * nhịp trúng: dấu vân tay đậm in lại rồi rã chậm + sóng vân tay (vân rỗng dần về tâm) lan từ dấu tới mép vùng trong `FINGER.wave` giây.
   */
  private fingerDecals(a: Act, nd: number, cast: boolean, k: number, e: number): number {
    if (a.shape.kind !== 'drop') return nd;
    const cap = this.decals.capacity;
    const R = a.shape.radius;
    const pr = fingerRad(R) * FINGER.print;
    if (nd < cap) {
      const es = cast ? 0 : Math.max(e, Math.min(1, Math.max(0, a.age - FINGER.erodeAt - 0.3) / FINGER.erode));
      const fade = cast && a.abort >= 0 ? Math.max(0, 1 - a.abort / FINGER.abort) : 1;
      this.put(a, nd++, a.x, a.z, pr, a.dx, a.dz, AOE_WHORL, FINGER.printRidges, cast ? k : 1, -1, es, a.seed + 0.43, cast ? 0.06 + 0.16 * k : 0.34, fade, cast ? 0.35 + 0.65 * k : 1);
    }
    if (!cast && a.age < FINGER.wave && nd < cap) {
      const q = a.age / FINGER.wave;
      const Rw = pr + (R * 0.98 - pr) * (1 - (1 - q) * (1 - q));
      this.put(
        a,
        nd++,
        a.x,
        a.z,
        Rw,
        a.dx,
        a.dz,
        AOE_WHORL,
        FINGER.ridges + 0.7,
        1,
        -1,
        Math.max(0, (q - 0.5) / 0.5),
        a.seed + 0.17,
        0.04,
        1 - 0.4 * q,
        1 - 0.3 * q,
      );
    }
    return nd;
  }

  /**
   * Cột ngón tay (#C9). Báo trước: hiện từ mây trên cao (đầu ngón hạ từ `from` xuống `hover`, thân hiện dần từ trên xuống, chỉ vàng nếp đốt sáng dần) rồi
   * hạ nhanh dần, đầu ngón chạm đất đúng nhịp trúng. Sau nhịp trúng: đầu ngón ấn lún, đốt phình rồi hồi, chớp giấy trắng ở đầu ngón, lõi tắt dần, ngón nhấc
   * lên và rã (mây ăn dần xuống thân).
   */
  private fingerCore(a: Act, cast: boolean, gy: number): void {
    const fg = this.fingers;
    if (!fg || this.nf >= fg.capacity || a.shape.kind !== 'drop') return;
    const rad = fingerRad(a.shape.radius);
    const y0 = this.hooks.ground ? this.hooks.ground(a.x, a.z) : gy;
    if (cast) {
      // bị hủy giữa lúc báo trước (gục / hết trận): rã nhiễu + tắt lõi trong `FINGER.abort` giây
      const ab = a.abort < 0 ? 0 : Math.min(1, a.abort / FINGER.abort);
      const tf = a.wait * FINGER.formAt;
      let tip: number;
      let form = 1;
      let cloud: number = FINGER.cloud;
      let core: number;
      if (a.t < tf) {
        const q = a.t / tf;
        const eo = 1 - (1 - q) * (1 - q) * (1 - q);
        tip = FINGER.from + (FINGER.hover - FINGER.from) * eo;
        form = eo;
        cloud += 0.3 * (1 - eo);
        core = 0.2 + 0.3 * q;
      } else {
        // hạ nhanh dần: đầu ngón chạm đất đúng lúc trúng (nhịp trúng tới muộn thì ngón nằm chờ trên đất)
        const q = Math.min(1, (a.t - tf) / Math.max(1e-3, a.wait - tf));
        tip = FINGER.hover * (1 - q * q * q);
        core = 0.5 + 0.5 * q;
      }
      fg.set(this.nf++, a.x, y0, a.z, rad, FINGER.len, tip, 1, cloud, form, 1, ab, a.seed, core * (1 - ab), 0, FINGER.jade);
      return;
    }
    const t = a.age;
    if (t >= FINGER.life) return;
    const qp = Math.min(1, t / FINGER.pressT);
    const ql = Math.min(1, Math.max(0, (t - FINGER.liftAt) / (FINGER.life - FINGER.liftAt)));
    // ấn lún (chậm dần) rồi nhấc lên (nhanh dần), phần lún hồi khi bắt đầu nhấc
    const tip = -FINGER.press * qp * (2 - qp) * (1 - Math.min(1, ql * 3)) + FINGER.lift * ql * ql;
    const qs = 1 - Math.min(1, t / FINGER.settle);
    const bulge = 1 + (FINGER.bulge - 1) * qs * qs;
    const hot = t < FINGER.flash ? (1 - t / FINGER.flash) * (1 - t / FINGER.flash) : 0;
    const core = t < FINGER.coreHold ? 1 - 0.3 * Math.min(1, t / 0.15) : Math.max(0, 0.7 * (1 - (t - FINGER.coreHold) / FINGER.coreOut));
    const e = Math.min(1, Math.max(0, (t - FINGER.erodeAt) / FINGER.erode));
    fg.set(this.nf++, a.x, y0, a.z, rad, FINGER.len, tip, bulge, Math.min(0.95, FINGER.cloud + 0.45 * e), 1, 1 - 0.3 * e, e, a.seed, core, hot, FINGER.jade);
  }

  /** Lõi của `fan`: lõi khí ở ngực lúc báo trước (+ chớp lúc trúng) và vách trăng ngang sau nhịp trúng. */
  private fanCore(a: Act, cast: boolean, k: number, px: number, pz: number, gy: number): void {
    if (a.shape.kind !== 'fan') return;
    const sp = this.sparks;
    if (sp && this.ns < sp.capacity) {
      const ox = cast ? px : a.x;
      const oz = cast ? pz : a.z;
      const cx = ox + a.dx * CHEST.fwd;
      const cz = oz + a.dz * CHEST.fwd;
      if (cast) {
        // lõi khí lớn và nóng dần tới lúc trúng
        // nhỏ (≤ 0,3 m) để không phủ thân nhân vật suốt pha báo hiệu; đốm tụ mới là phần chính
        sp.set(this.ns++, cx, gy + CHEST.y, cz, 0.12 + 0.18 * k * k, 0, 0, 0, 0, 0.3 + 0.5 * k, 0.25 + 0.6 * k, 1);
      } else if (a.age < 0.14) {
        // chớp lúc trúng: đốm giấy trắng lớn, tắt nhanh
        const q = a.age / 0.14;
        sp.set(this.ns++, cx, gy + CHEST.y, cz, 0.3 + 0.15 * q, 0, 0, 0, 0, 0.6 * (1 - q) * (1 - q), 1, 1);
      }
    }
    const rb = this.ribbons;
    if (!rb || this.nr >= rb.capacity) return;
    const half = a.shape.arc / 2;
    const th0 = Math.atan2(a.dx, a.dz);
    // Chuẩn bị: dải mực nhỏ cuộn SAU lưng (thu kiếm thế), đầu chạy ngược chiều quét theo k, chỉ vàng nóng dần; lúc trúng văng ra ngoài và rã trong 0,12 s
    const wind = cast ? 0 : Math.min(1, a.age / 0.12);
    if (cast || wind < 1) {
      const ox = cast ? px : a.x;
      const oz = cast ? pz : a.z;
      const y0 = this.hooks.ground ? this.hooks.ground(ox, oz) : gy;
      const R = a.shape.range * WIND.r * (1 + wind * 0.8);
      rb.set(
        this.nr++,
        ox,
        y0,
        oz,
        R,
        th0 + Math.PI,
        half,
        a.seed + 0.5,
        -1,
        0.15 + 0.85 * k,
        WIND.tail,
        wind,
        (0.35 + 0.5 * k) * (1 - wind * 0.5),
        WIND.rIn,
        WIND.rOut,
        WIND.yIn,
        WIND.yOut,
        0.3 + 0.7 * k * k,
        0,
        wind,
      );
      if (cast || this.nr >= rb.capacity) return;
    }
    if (a.age >= FAN_FX.life) return;
    const t = a.age;
    const q = Math.min(1, t / FAN_FX.sweep);
    const head = FAN_FX.head0 + (1 - FAN_FX.head0) * (1 - (1 - q) * (1 - q) * (1 - q));
    const e = Math.min(1, Math.max(0, t - FAN_FX.erodeAt) / FAN_FX.erode);
    // sau khi quét hết, đuôi co lại một nửa (vách dồn về đầu) rồi rã thành tàn mực lún dần
    const tail = FAN_FX.tail * (1 - 0.5 * Math.min(1, Math.max(0, t - FAN_FX.sweep) / 0.3));
    const core = t < FAN_FX.sweep ? 1 : Math.max(0, 1 - (t - FAN_FX.sweep) / FAN_FX.coreOut);
    const y = this.hooks.ground ? this.hooks.ground(a.x, a.z) : gy;
    rb.set(
      this.nr++,
      a.x,
      y,
      a.z,
      a.shape.range,
      th0,
      half,
      a.seed,
      1,
      head,
      tail,
      e,
      1 - 0.4 * e,
      FAN_FX.rIn,
      FAN_FX.rOut,
      FAN_FX.yIn,
      FAN_FX.yOut,
      core,
      -FAN_FX.sink * e * e,
      e,
    );
  }

  /**
   * Tiến và ghi tia / đốm cộng của pool (giây hình `d`; lúc khựng `d` = 0 nên tia đứng). Vệt mưa (`SPARK_LINEAR`, #C11) ghi kèm một nét mực trộn thường
   * vào lưới lưỡi kiếm từ ô `nb` (lõi ngọc cộng không đọc được trên giấy sáng); trả ô lưỡi kế.
   */
  private stepSparks(d: number, px: number, pz: number, gy: number, nb: number): number {
    const sp = this.sparks;
    if (!sp) return nb;
    const bl = this.blades;
    const drag = Math.exp(-3.2 * d);
    for (let s = 0; s < FX_SPARKS; s++) {
      const life = this.spLife[s]!;
      if (life < 0) continue;
      const t0 = this.spT[s]!;
      const t = t0 + d;
      this.spT[s] = t;
      if (t > life) {
        this.spLife[s] = -1;
        continue;
      }
      if (t < 0) continue;
      const q = t / life;
      const mode = this.spMode[s]!;
      if (mode === SPARK_LINEAR) {
        // vệt mưa: vị trí giải tích (gốc + v·tuổi), hiện trong 0,05 s, đậm đều tới lúc chạm đất (giọt bắn nối tiếp)
        const vx = this.spVx[s]!;
        const vy = this.spVy[s]!;
        const vz = this.spVz[s]!;
        const hx = this.spX[s]! + vx * t;
        const hy = this.spY[s]! + vy * t;
        const hz = this.spZ[s]! + vz * t;
        const fade = Math.min(1, t / 0.05, (life - t) / 0.03);
        if (nb < bl.capacity) {
          const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
          const L = v * STORM.inkLen;
          bl.set(nb++, hx - (vx / v) * L, hy - (vy / v) * L, hz - (vz / v) * L, L, vx / v, vy / v, vz / v, STORM.inkW, STORM.inkA * fade, 0, this.spSize[s]!, BLADE_STREAK);
        }
        if (this.ns >= sp.capacity) continue;
        sp.set(
          this.ns++,
          hx,
          hy,
          hz,
          this.spSize[s]!,
          vx,
          vy,
          vz,
          STORM.trail,
          0.8 * fade,
          this.spHeat[s]!,
          0,
          this.spJade[s]!,
        );
        continue;
      }
      if (mode !== SPARK_BALLISTIC) {
        // xoáy vào ngực người chơi (bám vị trí đang vẽ) hoặc vào điểm cố định (tâm ấn): lệch co theo (1 − q)², quay thêm 1,1 rad trên đường
        if (this.ns >= sp.capacity) continue;
        const f = (1 - q) * (1 - q);
        const rot = (1 - q) * 1.1;
        const c = Math.cos(rot);
        const sn = Math.sin(rot);
        const ox = this.spVx[s]!;
        const oz = this.spVz[s]!;
        const lx = (ox * c - oz * sn) * f;
        const lz = (ox * sn + oz * c) * f;
        const ly = this.spVy[s]! * f;
        const pt = mode === SPARK_POINT;
        const cx = pt ? this.spX[s]! : px + this.spDx[s]! * CHEST.fwd;
        const cy = pt ? this.spY[s]! : gy + CHEST.y;
        const cz = pt ? this.spZ[s]! : pz + this.spDz[s]! * CHEST.fwd;
        // vệt hướng vào tâm (vận tốc ước = −lệch); hiện dần rồi nóng dần khi tới gần
        sp.set(
          this.ns++,
          cx + lx,
          cy + ly,
          cz + lz,
          this.spSize[s]!,
          -lx * 3,
          -ly * 3,
          -lz * 3,
          0.05,
          Math.min(1, q * 4) * (0.5 + 0.3 * q),
          Math.min(1, this.spHeat[s]! + 0.3 * q),
          0,
          this.spJade[s]!,
        );
        continue;
      }
      // tia đạn đạo (khung vừa hết chờ thì chỉ hiện, chưa bay)
      if (t0 >= 0) {
        this.spVx[s] = this.spVx[s]! * drag;
        this.spVz[s] = this.spVz[s]! * drag;
        this.spVy[s] = this.spVy[s]! * drag - 7 * d;
        this.spX[s] = this.spX[s]! + this.spVx[s]! * d;
        this.spY[s] = this.spY[s]! + this.spVy[s]! * d;
        this.spZ[s] = this.spZ[s]! + this.spVz[s]! * d;
      }
      if (this.ns >= sp.capacity) continue;
      const fade = 1 - q;
      sp.set(
        this.ns++,
        this.spX[s]!,
        this.spY[s]!,
        this.spZ[s]!,
        this.spSize[s]!,
        this.spVx[s]!,
        this.spVy[s]!,
        this.spVz[s]!,
        0.06,
        fade * fade,
        this.spHeat[s]! * fade,
        0,
        this.spJade[s]!,
      );
    }
    return nb;
  }
}
