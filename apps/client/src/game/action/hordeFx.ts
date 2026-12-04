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
// Mai Hoa Phong Ấn của Lâm Thồn (`orbit` r 3,5, "hoa mai năm cánh", polish #C14) có bóng riêng (`SKIN_PLUM`) thay vòng kiếm xoay của Phi Kiếm Truy Hồn:
// Chuẩn bị (nụ mai năm cánh khép hiện dần ở ngực, đốm ngọc / vàng xoáy về ngực) → Báo hiệu (vành dải trúng nở + nụ hé, chỉ ngọc sáng dần) → Giữ (khựng
// thuần hình `SKILL_FEEL.orbit`: nụ vừa bung, đầu cánh chớp giấy trắng) → Tấn công (năm cánh bung phủ đúng dải trúng, vòng hoa nghiêng xoay quanh người,
// gợn mực tròn, phấn ngọc bắn từ đầu cánh, mỗi nhịp lõi sáng lại + rụng phấn; rung do `SKILL_FEEL.orbit`) → Hậu quả (cánh rời vòng, lật nhẹ rơi xuống đất,
// rã thành tàn mực; ấn hoa mai năm thùy + nhị vàng in xuống đúng chỗ cánh rơi rồi rã nhiễu).
// Kiếm Khí Trảm (`line`, cả hai hướng tu, "ba trăng đứng nối đuôi", polish #C17) có bóng `SKIN_MOON` (tự nhận khi có bồn dải lụa): Chuẩn bị (lưỡi trăng
// nhỏ trồi lên từ đất trước người, đốm vàng tụ về ngực) → Báo hiệu (dải chữ nhật mực + chỉ vàng mép) → Giữ (khựng thuần hình `SKILL_FEEL.line`: lưỡi đầu
// vừa rời gốc, phình + đầu nét chớp) → Tấn công (ba lưỡi trăng DỰNG ĐỨNG 3D bay thấp nối đuôi đúng tốc độ mô phỏng, bóng lưu vàng phía sau, rãnh mực kéo
// theo lưỡi đầu, tia vàng ở gốc + dưới hai sừng, gợn mực ở gốc; rung do `SKILL_FEEL.line`) → Hậu quả (lưỡi dừng cuối tầm, lún và rã mép vàng; rãnh mực rã).
// Phi Kiếm Truy Hồn (`orbit` r 4, "vương miện kiếm ngang", polish #C28) có bóng `SKIN_CROWN`: Chuẩn bị (bảy kiếm lần lượt rút ra từ ngực, trượt ra quỹ đạo,
// xoay nằm ngang; vệt lụa bắt đầu kéo) → Báo hiệu (vành dải trúng nở + vòng lụa khép dần) → Giữ (khựng thuần hình `SKILL_FEEL.orbit`: vòng khép đủ, lõi
// chớp, tia vàng tóe từ bảy kiếm) → Tấn công (bảy kiếm nằm ngang xoay ngang hông kéo bảy vệt lụa vàng nối thành vòng liền, mỗi nhịp lõi sáng lại + tia ở
// mũi kiếm, gợn mực tròn ở nhịp đầu; rung do `SKILL_FEEL.orbit`) → Hậu quả (kiếm quay mũi bay vút ra ngoài và rã, vòng lụa giãn, đứt thành vệt, chùng, rã).
// Vạn Kiếm Quy Tông (`drop` r 20, tuyệt chiêu, "cự kiếm đứng + vòm mực", polish #C33) có bóng `SKIN_DOME`: Chuẩn bị (cự kiếm 9 m hiện bằng rã ngược lơ lửng,
// đốm vàng từ khắp vùng xoáy về chắn tay, ensō nhỏ cọ vẽ quanh chỗ cắm) → Báo hiệu (vòng vùng trúng r20, kiếm nhấc lấy đà rồi lao xuống, sống kiếm nóng dần)
// → Giữ (khựng 100 ms của `SKILL_FEEL.ult`: kiếm vừa cắm, sống + chắn tay chớp giấy trắng, vòm nhỏ) → Tấn công (vòm mực dẹt nở tới mép r20, chân vòm chỉ vàng
// cộng, sóng vàng mặt đất nở cùng nhịp, chạy trước chân vòm, vết nứt vàng tỏa tia, tia vàng bắn thấp + mảnh vọt dọc thân, tóe mực quanh chân kiếm; MỘT nguồn rung) →
// Hậu quả (vòm rã nhiễu, kiếm đứng rồi lún + rã, vết nứt rã chậm).
import { HFX_CAST, HFX_END, HFX_HIT, type HordeShape } from '@dtl/shared';
import { AOE_CIRCLE, AOE_CRACK, AOE_FAN, AOE_PLUM, AOE_RECT, AOE_RING, AOE_SQUARE, AOE_WHORL, BLADE_CRESCENT, BLADE_STREAK } from '../../render/crowd/aoeFx';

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
    /** Dựng đứng (#C17): 1 = cung trong mặt phẳng đứng vuông góc hướng θ0 (lưỡi trăng bay), `leanX` thành độ ngả sừng về sau theo R. */
    stand?: number,
    /** Lụa vàng (#C28): thân mực trộn thường ngả vàng cổ ở nửa trước (0..1); bỏ trống = 0. */
    silk?: number,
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
/**
 * Cánh hoa mai (#C14, `AoePetals`): gốc (x, y, z), dài, trục A (đơn vị, gốc → đầu), khum, pháp tuyến N (đơn vị, ⟂ A), cong ngược, mực, rã, hạt giống,
 * lõi cộng, độ nóng đầu cánh, ngọc.
 */
export interface PetalSink {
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
    cup: number,
    nx: number,
    ny: number,
    nz: number,
    curl: number,
    ink: number,
    erode: number,
    seed: number,
    core: number,
    hot: number,
    jade: number,
  ): void;
  commit(): void;
}
/** Bồn của lõi cộng (#C4), phiến ấn (#C6), ngón tay (#C9) và cánh mai (#C14); thiếu thì chiêu chỉ còn vết + lưỡi như trước. */
export interface CoreSinks {
  ribbons?: RibbonSink;
  sparks?: SparkSink;
  seals?: SealSink;
  fingers?: FingerSink;
  petals?: PetalSink;
}

export interface HordeFxHooks {
  /** Độ cao mặt sân tại (x, z). Có thì vết uốn theo sân và kiếm cắm đúng mặt đất tại chỗ rơi; không có thì mọi thứ nằm ở `gy` của `update`. */
  ground?(x: number, z: number): number;
  /** Bóng riêng của mục `ki` trong bộ chiêu (`SKIN_*`, xem `fxSkin`); không có = bóng mặc định theo loại hình. */
  skin?(ki: number): number;
  /** Kiếm mưa của "kim trời" (#C25) vừa cắm đất ở (x, z): tóe mực nhỏ sát đất (`InkSplats.stamp`). Gọi cho một trong `SKY_SPLASH_EVERY` kiếm. */
  splash?(x: number, z: number): void;
}

/** Bóng mặc định theo loại hình (cự kiếm của `drop`…). */
export const SKIN_DEFAULT = 0;
/** "Ấn vuông dập" (#C6): `drop` vẽ phiến ấn triện thay cự kiếm. */
export const SKIN_SEAL = 1;
/** "Cột ngón tay cổ" (#C9): `drop` vẽ ngón tay khổng lồ ấn từ mây xuống thay cự kiếm. */
export const SKIN_FINGER = 2;
/** "Lốc mưa xiên" (#C11): `rain` vẽ phễu gió mực xoáy nghiêng + mưa ngọc xiên thay mưa kiếm. */
export const SKIN_STORM = 3;
/** "Hoa mai năm cánh" (#C14): `orbit` vẽ vòng hoa mai nghiêng xoay quanh người thay vòng kiếm xoay. */
export const SKIN_PLUM = 4;
/**
 * "Ba trăng đứng nối đuôi" (#C17): `line` vẽ lưỡi trăng dựng đứng 3D (`AoeRibbons` dựng đứng) + bóng lưu vàng + rãnh mực thay lưỡi trăng phẳng. Không theo
 * mã chiêu: MỌI chiêu `line` (Kiếm Khí Trảm của cả hai hướng tu) tự nhận bóng này khi có bồn dải lụa.
 */
export const SKIN_MOON = 5;
/**
 * "Kim trời từ ấn mây" (#C25): `rain` của Thiên Kiếm Vũ vẽ ấn mây vàng lơ lửng (`AoeRibbons` nằm ngang) + kiếm rơi thẳng xuyên ấn, cắm đất tóe mực. Theo mã
 * chiêu (Hô Phong Hoán Vũ cùng loại hình giữ "lốc mưa xiên"); thiếu bồn dải lụa thì về mưa kiếm mặc định.
 */
export const SKIN_SKY = 6;
/**
 * "Vương miện kiếm ngang" (#C28): `orbit` của Phi Kiếm Truy Hồn vẽ bảy kiếm nằm ngang xoay ngang hông, mỗi kiếm kéo một vệt lụa vàng (`AoeRibbons` nằm
 * ngang) nối thành vòng liền. Theo mã chiêu (Mai Hoa Phong Ấn cùng loại hình giữ "hoa mai năm cánh"); thiếu bồn dải lụa thì về vòng kiếm xoay mặc định.
 */
export const SKIN_CROWN = 7;
/**
 * "Cự kiếm đứng + vòm mực" (#C33): `drop` của Vạn Kiếm Quy Tông vẽ cự kiếm cắm thẳng (lưỡi kiếm + sống cộng) + vòm mực dẹt nở tới mép vùng (`AoeRibbons` nằm
 * ngang xếp tầng) + vết nứt vàng tỏa tia (`AOE_CRACK`). Theo mã chiêu (Cổ Chỉ Trấn Thế giữ ngón tay, Ngưng Thần Ấn giữ ấn vuông); thiếu bồn dải lụa thì về
 * cự kiếm mặc định.
 */
export const SKIN_DOME = 8;
/** Bóng riêng theo mã chiêu (chiêu cùng loại hình nhưng khác bản sắc, backlog VFX Biển Quái). */
export function fxSkin(skill: string | undefined): number {
  switch (skill) {
    case 'skl_thien_kiem_vu':
      return SKIN_SKY;
    case 'skl_phi_kiem_truy_hon':
      return SKIN_CROWN;
    case 'skl_van_kiem_quy_tong':
      return SKIN_DOME;
    case 'skl_mai_hoa_phong_an':
      return SKIN_PLUM;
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
/** Bóng có khối lớn (phiến ấn, ngón tay, phễu gió, nụ mai): bị hủy giữa lúc báo trước thì rã trong `abortSec` giây thay vì tắt cứng. */
const heavy = (skin: number): boolean =>
  skin === SKIN_SEAL || skin === SKIN_FINGER || skin === SKIN_STORM || skin === SKIN_PLUM || skin === SKIN_MOON || skin === SKIN_SKY || skin === SKIN_CROWN || skin === SKIN_DOME;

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
/**
 * Hoa mai năm cánh của Mai Hoa Phong Ấn (#C14; giây, m, rad, phần). Hoa nằm quanh người chơi, mỗi cánh dựng theo khung riêng: gốc cách tâm `rb` m trong mặt
 * vòng hoa, trục cánh ngả lên khỏi mặt vòng `β` rad (lòng chảo), dài `L` m. Báo trước (`a.wait`, ~0,2 s): trong `formAt` phần đầu nụ khép (β `bud`, gốc
 * `budR`, dài `budL`·dải) hiện dần bằng rã ngược ở ngực (`budY`), rồi hé (β → `ajar`, gốc → `ajarR`). Trúng (khung Giữ = nụ vừa hé, đầu cánh chớp giấy
 * trắng trong `flash`): trong `bloom` giây cánh bung tới ĐÚNG mép ngoài dải trúng (gốc ở `inner` m, đầu cánh ở r + width; cánh tròn rộng gần bằng dài nên năm
 * cánh gần chạm nhau thành một đóa, người chơi là nhụy), dài vượt `over` rồi hồi, tâm hạ về `y`. Đang trúng:
 * vòng hoa nghiêng `tilt` rad, trục nghiêng quay `prec` rad/s, hoa xoay `spin` rad/s (chậm hơn kiếm xoay: hoa đọc được, không thành đĩa nhòe); mỗi nhịp lõi
 * sáng lại (`pulse`) và rụng phấn ngọc. Hậu quả (`out` giây): cánh rời vòng lệch nhịp `stagger`, trôi ra `drift` m, lật nhẹ, rơi nằm phẳng trên đất trong
 * `fall`, rã thành tàn mực từ `erodeAt` trong `erode`; ấn hoa mai (`AOE_PLUM`) hiện từ `printAt`, rã từ `printErode` tới hết.
 */
export const PLUM = {
  petals: 5,
  inner: 1.2,
  printWash: 0.4,
  y: 1.15,
  budY: 1.35,
  bud: 1.2,
  budR: 0.14,
  budL: 0.34,
  ajar: 0.7,
  ajarR: 0.4,
  formAt: 0.45,
  open: 0.16,
  bloom: 0.22,
  over: 1.12,
  tilt: 0.24,
  prec: 0.7,
  spin: 1.7,
  cup: 0.1,
  curl: 0.05,
  flash: 0.12,
  pulse: 0.12,
  ripple: 0.4,
  out: 1.7,
  stagger: 0.05,
  fall: 0.55,
  drift: 0.6,
  erodeAt: 0.5,
  erode: 0.6,
  printAt: 0.35,
  printErode: 0.95,
  jade: 0.85,
  abort: 0.25,
} as const;
/** Bán kính gốc cánh mai khi nở (m): `PLUM.inner`, không quá mép trong dải trúng. */
export const plumIn = (sh: { radius: number; width: number }): number => Math.min(PLUM.inner, sh.radius - sh.width);
/** Đốm tụ về ngực lúc Chuẩn bị, phấn bắn từ đầu cánh lúc bung (mỗi cánh), phấn rụng mỗi nhịp (desktop / máy yếu). */
export const PLUM_SPARKS = { gather: { desktop: 12, low: 6 }, burst: { desktop: 3, low: 1 }, shed: { desktop: 2, low: 1 } } as const;
/**
 * Ba trăng đứng nối đuôi của Kiếm Khí Trảm (#C17; giây, m, rad, phần). Mỗi lưỡi = một dải lụa DỰNG ĐỨNG (`AoeRibbons`, `stand`): cung bán kính `R` nửa
 * góc `half` trong mặt phẳng đứng vuông góc hướng bay, đỉnh ở trên (∩), tâm cung chìm `y` m dưới đất nên hai sừng gần chạm đất (bay thấp); mặt cắt từ
 * `rIn`·R tới `rOut`·R, mép trong lùi `yIn` m sau mép ngoài (vát lưỡi), hai sừng ngả về sau `back`·R·(1 − cos a) (nhìn từ camera Biển Quái gần thẳng xuống
 * vẫn là trăng lưỡi liềm sừng kéo sau). Đầu nét (giấy trắng nóng) ở một sừng, đuôi tưa ở sừng kia; ba lưỡi đổi chiều nét xen kẽ.
 * Chuẩn bị (`a.wait`): lưỡi nhỏ trồi lên từ đất ngay trước người (`form`: cách `fwd` m, cỡ `scale` → 1, chìm `sink` m → 0, hiện bằng rã ngược), đốm vàng
 * xoáy về ngực. Báo hiệu: dải chữ nhật mực + chỉ vàng mép (vết `AOE_RECT` sẵn có). Giữ: khựng 50 ms sẵn có của `SKILL_FEEL.line` (lưỡi đầu vừa rời
 * gốc, phình `pop` + đầu nét chớp trong `flash`). Tấn công: lưỡi bay đúng tốc độ mô phỏng; mỗi lưỡi để lại `ghosts` bóng lưu (chỉ vàng cộng + chút mực,
 * trễ `lag` giây trên đường bay), tia vàng bật ở gốc (`launch`) và dọc đường dưới hai sừng (`path`, trễ theo lúc lưỡi đi qua); gợn mực vòng tròn ở gốc
 * (`ring` giây, máy yếu bỏ); rãnh mực (`groove`, nét `BLADE_STREAK` trên lưới lưỡi kiếm, 0 draw thêm) kéo dài theo lưỡi đầu. Hậu quả: lưỡi tới cuối
 * tầm thì dừng, lún `endSink` m và rã nhiễu mép vàng trong `end` giây (bóng lưu dồn về rồi tắt); rãnh mực còn lại rã trong `out` giây.
 */
export const MOON = {
  R: 1.68,
  half: 1.2,
  wide: 1.05,
  rIn: 0.5,
  rOut: 1,
  yIn: -1.05,
  yOut: 0,
  back: 0.6,
  y: -0.4,
  tail: 1.4,
  form: { fwd: 1.3, scale: 0.5, sink: 0.9 },
  pop: 0.14,
  flash: 0.1,
  ghosts: [
    { lag: 0.04, core: 0.6, ink: 0.32, scale: 0.97 },
    { lag: 0.085, core: 0.34, ink: 0.16, scale: 0.92 },
  ],
  end: 0.3,
  endSink: 0.45,
  groove: { w: 0.75, a: 1, lift: 0.22 },
  ring: 0.35,
  rect: 0.35,
  out: 0.75,
  abort: 0.15,
} as const;
/** Đốm tụ về ngực lúc Chuẩn bị, tia bật ở gốc mỗi lưỡi, tia dọc đường dưới sừng mỗi lưỡi (desktop / máy yếu). */
export const MOON_SPARKS = { gather: { desktop: 10, low: 5 }, launch: { desktop: 4, low: 2 }, path: { desktop: 6, low: 3 } } as const;
/**
 * "Kim trời từ ấn mây" của Thiên Kiếm Vũ (#C25; giây, m, rad, phần). Ấn = ba dải lụa NẰM NGANG (`AoeRibbons`, yIn = yOut) quanh tâm vùng ở độ cao `h`:
 * vầng mây mực loang (dải rộng, không lõi cộng) + vòng ấn vàng ngoài + vòng trong ngược chiều, mỗi vòng là một nét ensō (đầu sắc giấy trắng, đuôi tưa nối
 * về đúng chỗ đầu). Camera Biển Quái đứng cố định phía +z (yaw π, nghiêng 1,0 rad): ấn cao 11 m bị mép trên khung cắt, nên hạ còn `h` và trượt về phía
 * camera `lean` m mỗi m cao (dải nghiêng `iRLean.y`, sâu thêm tới `leanFar` khi vùng ở nửa xa khung); kiếm rơi theo đường trượt đó (phần trượt nằm trong mặt
 * phẳng y–z nên trên màn không làm kiếm xiên) từ trong vòng ấn (gốc = tâm ấn + `spread` × độ lệch chỗ cắm) xuống vòng vùng trúng: kiếm giữa rơi thẳng như kim,
 * kiếm ở mép tỏa ra nhẹ (≤ ~20° trên màn) như mưa từ miệng ấn.
 * Chuẩn bị (`a.wait`): đốm vàng bốc từ ngực người chơi xoáy lên tâm ấn (`gatherAt` phần đầu); từng vòng được cọ vẽ quanh (`at` → `at + draw` của tiến độ,
 * đầu nét nóng chạy vòng), mây hiện bằng rã ngược. Báo hiệu: vòng vùng trúng mực + chỉ vàng mép (vết `AOE_CIRCLE` sẵn có), lõi ấn sáng dần. Giữ: khựng
 * 50 ms sẵn có (`SKILL_FEEL.rain`), khung đầu là ấn chớp (`flash`) + tia vàng bắn ngang từ vành ấn. Tấn công: mỗi nhịp ấn nhún xuống `dip` m rồi hồi,
 * lõi sáng lại (`pulse`), xoay nhanh hơn; kiếm cắm đất có tóe mực nhỏ (`InkSplats`, hook `splash`, một trong `SKY_SPLASH_EVERY` kiếm) + tia vàng. Hậu quả (`out`): ấn
 * nhấc lên `lift` m, nở, rã nhiễu, lõi tắt; kiếm cắm tan như cũ.
 */
export const SKY = {
  h: 5.6,
  over: 0.9,
  lean: 0.5,
  leanFar: 0.45,
  spread: 0.5,
  rings: [
    // vẽ theo thứ tự: mây dưới cùng, rồi vòng vàng ngoài, vòng trong. Mực nhạt (ấn đọc là VÀNG trên mây, không thành vành đen khoét sân)
    { rIn: 0.4, rOut: 0.74, y: -0.3, sweep: 1, ink: 0.26, core: 0, at: 0, draw: 0.5, spin: 0.4, phase: 0.9, bleed: 0.7 },
    { rIn: 0.53, rOut: 0.61, y: 0, sweep: 1, ink: 0.82, core: 1, at: 0.04, draw: 0.5, spin: 0.55, phase: 0, bleed: 0 },
    { rIn: 0.27, rOut: 0.32, y: 0.12, sweep: -1, ink: 0.7, core: 0.85, at: 0.22, draw: 0.42, spin: -0.9, phase: 2.2, bleed: 0 },
  ],
  gatherAt: 0.55,
  spin: 1.2,
  pulse: 0.14,
  dip: 0.3,
  dipT: 0.2,
  flash: 0.1,
  out: 0.7,
  lift: 1.4,
  abort: 0.22,
} as const;
/**
 * Độ trượt về camera của ấn mây (#C25) theo chỗ vùng so với người chơi (`dz` = z vùng − z người chơi, `range` = tầm ra chiêu): vùng càng về phía xa camera
 * (nửa trên khung, dz âm) thì ấn càng trượt về camera để không lọt khỏi mép trên; vùng ở gần / ngay người chơi giữ `SKY.lean`.
 */
export const skyLean = (dz: number, range: number): number => SKY.lean + SKY.leanFar * Math.min(1, Math.max(0, -dz / Math.max(1, range)));
/** Đốm tụ từ ngực lên ấn lúc Chuẩn bị, tia vàng mỗi kiếm cắm đất, tia bắn ngang từ vành ấn ở nhịp đầu (desktop / máy yếu). */
export const SKY_SPARKS = { gather: { desktop: 12, low: 6 }, land: { desktop: 2, low: 1 }, rim: { desktop: 10, low: 5 } } as const;
/** Tóe mực cho một trong bấy nhiêu kiếm cắm (desktop / máy yếu): vùng 6 m không thành vũng mực che quái lính mực, bộ đệm vết chung còn chỗ cho vết chết. */
export const SKY_SPLASH_EVERY = { desktop: 2, low: 3 } as const;
/**
 * "Vương miện kiếm ngang" của Phi Kiếm Truy Hồn (#C28; giây, m, rad, phần). Bảy kiếm nằm ngang xoay ngang hông (`y`, đúng quỹ đạo + tốc độ của mô phỏng),
 * mỗi kiếm kéo một vệt lụa (`AoeRibbons` NẰM NGANG: đầu nét nóng giấy trắng ngay dưới thân kiếm, dài `arc` (máy yếu `arcLow`) lần khoảng cách hai kiếm nên bảy vệt chồng
 * đuôi thành một vòng lụa vàng liền; vồng giữa của dải lụa làm vòng gợn thành răng vương miện). Mặt cắt `rIn`..`rOut` phần bán kính quỹ đạo, mép ngoài cao
 * hơn mép trong `2·tilt` m (ngửa về camera Biển Quái). Thân lụa trộn thường ngả vàng cổ `silk` (về đuôi tan lại thành mực), độ đậm `ink`.
 * Kiếm dài `len`, rộng `width` (nhỉnh hơn kiếm xoay mặc định: đọc được từ camera 26 m).
 * Chuẩn bị (`a.wait`): kiếm lần lượt (lệch `stagger` phần) được rút ra từ ngực: mũi hướng ra ngoài hơi chếch lên, trượt từ `from` m ra quỹ đạo, hạ từ ngực
 * xuống hông, xoay dần về tiếp tuyến; vệt lụa bắt đầu kéo từ `trailAt` phần; lõi khí ngực lớn dần. Báo hiệu: vành dải trúng mực + chỉ vàng (vết `AOE_RING`
 * sẵn có) + vòng lụa khép dần. Giữ: khựng 50 ms sẵn có (`SKILL_FEEL.orbit`, MỘT nguồn rung), khung đầu = vòng khép đủ, lõi chớp (`flash`) + tia vàng tóe
 * từ bảy kiếm. Tấn công: mỗi nhịp (0,2 s) lõi vòng sáng lại (`pulse`) + tia vàng bật ở mũi vài kiếm (chỗ vòng cắt qua bầy); gợn mực tròn ở nhịp đầu
 * (`ripple`, máy yếu bỏ). Hậu quả (`out`): kiếm quay mũi ra ngoài và bay vút `fly` m (nhấc `rise` m), rã nhiễu; vòng lụa giãn `spread`, đứt thành từng
 * vệt rời (`unravel`), lụa về lại mực, chùng xuống `droop` m, loang và rã; vành dải trúng rã tại chỗ.
 */
export const CROWN = {
  y: 1.0,
  len: 2.0,
  width: 0.36,
  rIn: 0.91,
  rOut: 1.09,
  tilt: 0.08,
  arc: 1.3,
  arcLow: 1.12,
  ink: 0.75,
  silk: 0.75,
  core: 0.7,
  pulse: 0.1,
  /** Máy yếu: lõi vòng lụa = phần nhịp `pulse` vượt ngưỡng này (≈ 0,08 s đầu mỗi nhịp 0,2 s), ngoài đó tắt. */
  lowPulse: 0.45,
  flash: 0.1,
  stagger: 0.06,
  trailAt: 0.55,
  from: 0.35,
  ripple: 0.4,
  out: 0.85,
  fly: 3.2,
  rise: 0.6,
  spread: 0.12,
  unravel: 0.6,
  droop: 0.45,
  abort: 0.2,
} as const;
/** Tia vàng của vương miện (desktop / máy yếu): mỗi kiếm lúc vòng khép (nhịp đầu), số kiếm tóe tia mỗi nhịp sau, mỗi kiếm lúc bay ra (Hậu quả). */
export const CROWN_SPARKS = { burst: { desktop: 2, low: 1 }, cut: { desktop: 3, low: 2 }, release: { desktop: 1, low: 0 } } as const;
/**
 * "Cự kiếm đứng + vòm mực" của Vạn Kiếm Quy Tông (#C33; giây, m, rad, phần). Cự kiếm = một lưỡi dài `len` trên lưới lưỡi kiếm sẵn có (thân mực, mép vàng
 * `glow`) + sống kiếm CỘNG (một vệt `AoeSparks` dọc thân, đầu nóng ở mũi cắm đất, bề `spineW`) + quầng chắn tay (đốm cộng `guardR`). Kiếm dựng gần thẳng,
 * chuôi ngả về camera `lean` m mỗi m cao (thêm tới `leanFar` khi vùng ở nửa xa khung, `domeLean`): chuôi không lên tới băng HUD trên ở phone dọc (#C25 ấn
 * mây từng chạm). Vòm = các dải lụa NẰM NGANG xếp tầng (`bands`: mặt cắt theo kinh tuyến của vòm dẹt bán kính ρ, cao `hK`·ρ kẹp `hMax`; dải chân có chỉ vàng
 * cộng, dải trên chỉ mực) nở từ `r0` tới `reach` phần bán kính vùng trong `grow` giây (ease-out). Vòm thấp (≤ `hMax`) và mực nhạt dần khi nở: đọc như vỏ mực
 * nổ ra, không lấp khung hình phone.
 * Chuẩn bị (`formAt` phần đầu pha báo trước): kiếm hiện bằng rã ngược, mũi lơ lửng `hover` m; đốm vàng từ khắp vùng xoáy về chắn tay; vòng ensō nhỏ (`seal`
 * m) cọ vẽ quanh chỗ sẽ cắm. Báo hiệu: vòng vùng trúng mực + chỉ vàng (vết sẵn có), kiếm nhấc `pull` m rồi lao xuống trong `fall` giây cuối, sống nóng dần.
 * Giữ: khựng 100 ms sẵn có (`SKILL_FEEL.ult`, MỘT nguồn rung): khung đầu = kiếm vừa cắm sâu `sink` m, sống + chắn tay chớp giấy trắng (`flash`), vòm nhỏ r0
 * đầu nét nóng. Tấn công: vòm nở, chân vòm chỉ vàng cộng; sóng vàng của vết vùng trúng nở cùng nhịp, chạy trước chân vòm tới mép vùng; vết nứt vàng (`AOE_CRACK`, `crack`) tỏa tia từ
 * chân kiếm lan theo vòm; tia vàng bắn thấp dọc các tia nứt + mảnh vọt lên dọc thân; tóe mực quanh chân kiếm. Hậu quả: vòm rã nhiễu từ `domeErodeAt` tới
 * `domeOut`; kiếm đứng tới `stick` rồi lún thêm `settle` m và rã nhiễu trong `erode`; vết nứt rã chậm tới `life`.
 */
export const DOME = {
  len: 9,
  width: 0.15,
  glow: 0.45,
  hover: 1.8,
  pull: 0.4,
  formAt: 0.55,
  fall: 0.16,
  sink: 0.8,
  lean: 0.12,
  leanFar: 0.3,
  spineW: 0.16,
  guardR: 0.55,
  flash: 0.12,
  coreHold: 0.3,
  coreOut: 0.5,
  stick: 0.85,
  settle: 0.5,
  erode: 0.55,
  seal: 2.4,
  r0: 2.4,
  /** Vòm nở tới phần này của bán kính vùng (máy yếu nhỏ hơn: phone dọc không bị vòm phủ kín); sóng vàng mặt đất vẫn chạy tới mép vùng. */
  reach: { desktop: 0.85, low: 0.55 },
  grow: 0.5,
  hK: 0.32,
  hMax: 5.5,
  spin: 0.6,
  domeErodeAt: 0.22,
  domeOut: 0.78,
  crack: { R: { desktop: 0.62, low: 0.45 }, rays: 13, at: 0.04, grow: 0.4, erodeAt: 0.55, erode: 0.95 },
  life: 1.6,
  abort: 0.25,
} as const;
/** Độ ngả chuôi cự kiếm về camera (#C33, m mỗi m cao) theo chỗ vùng so với người chơi (`dz` = z vùng − z người chơi), như `skyLean`. */
export const domeLean = (dz: number, range: number): number => DOME.lean + DOME.leanFar * Math.min(1, Math.max(0, -dz / Math.max(1, range)));
/** Bán kính vòm mực (m) ở tuổi `t` giây từ nhịp trúng: `r0` → bán kính vùng trong `DOME.grow` (ease-out bậc hai), giữ nguyên sau đó. */
export function domeRho(R: number, t: number): number {
  const q = Math.min(1, Math.max(0, t / DOME.grow));
  return DOME.r0 + (Math.max(R, DOME.r0) - DOME.r0) * (1 - (1 - q) * (1 - q));
}
/**
 * Tầng vòm (#C33): mặt cắt từ (rIn·ρ, yIn·H) tới (rOut·ρ, yOut·H) (mép trong cao hơn: theo kinh tuyến vòm), độ đậm mực, lõi cộng, pha / hệ số xoay / chiều
 * nét của nét ensō. Tầng chân mang chỉ vàng cộng (mặt sóng xung kích), tầng trên chỉ mực, nhạt dần lên nắp. Máy yếu hai tầng (đỡ tô điểm ảnh).
 */
export const DOME_BANDS = {
  desktop: [
    { rIn: 0.8, rOut: 1, yIn: 0.55, yOut: 0, ink: 0.78, core: 1, phase: 0, spin: 1, sweep: 1 },
    { rIn: 0.48, rOut: 0.82, yIn: 0.9, yOut: 0.53, ink: 0.45, core: 0, phase: 2.1, spin: -0.7, sweep: -1 },
    { rIn: 0.12, rOut: 0.5, yIn: 1, yOut: 0.88, ink: 0.42, core: 0, phase: 4.2, spin: 0.5, sweep: 1 },
  ],
  low: [
    { rIn: 0.72, rOut: 1, yIn: 0.68, yOut: 0, ink: 0.7, core: 1, phase: 0, spin: 1, sweep: 1 },
    { rIn: 0.15, rOut: 0.74, yIn: 1, yOut: 0.66, ink: 0.45, core: 0, phase: 2.6, spin: -0.6, sweep: -1 },
  ],
} as const;
/** Đốm vàng tụ về chắn tay lúc Chuẩn bị, tia vàng bắn thấp tỏa tròn, mảnh vọt lên dọc thân, vết tóe mực quanh chân kiếm (desktop / máy yếu). */
export const DOME_SPARKS = { gather: { desktop: 14, low: 7 }, burst: { desktop: 22, low: 11 }, up: { desktop: 6, low: 3 }, splash: { desktop: 4, low: 2 } } as const;
/** Bán kính cung lưỡi trăng (m) theo nửa bề rộng dải trúng `half` của mô phỏng: hai sừng phủ đúng dải (nhỉnh `wide`); `MOON.R` = cỡ ở dải 1,5 m. */
export const moonR = (half: number): number => (half * MOON.wide) / Math.sin(MOON.half);
/** Chỗ lưỡi trồi lên lúc Chuẩn bị và rời gốc lúc trúng (m trước người): mép trong vát của lưỡi không phủ lên nhân vật. */
export const moonFwd = (half: number): number => MOON.form.fwd * (moonR(half) / MOON.R);
/** Quãng hình (m từ gốc) của lưỡi tuổi `t`: rời đúng chỗ lưỡi trồi lên (`fwd`, không giật lùi ở khung Giữ), đi đúng tốc độ mô phỏng, kẹp tầm. */
const moonAt = (sh: { len: number; speed: number }, fwd: number, t: number): number => Math.min(sh.len, fwd + t * sh.speed);
/** Số dải lụa một lần ra chiêu `line` dùng nhiều nhất: mỗi lưỡi + bóng lưu (lúc báo trước chỉ một lưỡi nhỏ). */
export const moonRibbons = (waves: number, low: boolean): number => waves * (1 + (low ? 1 : MOON.ghosts.length));
/** Giây rã khi bị hủy giữa lúc báo trước, theo bóng. */
const abortSec = (skin: number): number =>
  skin === SKIN_FINGER
    ? FINGER.abort
    : skin === SKIN_STORM
      ? STORM.abort
      : skin === SKIN_PLUM
        ? PLUM.abort
        : skin === SKIN_MOON
          ? MOON.abort
          : skin === SKIN_SKY
            ? SKY.abort
            : skin === SKIN_CROWN
              ? CROWN.abort
              : skin === SKIN_DOME
                ? DOME.abort
                : SEAL.abort;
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
  /** Hoa mai (#C14): tâm vòng hoa (x, mặt đất, z) bám người tới lúc tan, giữ nguyên trong Hậu quả. */
  hx: number;
  hy: number;
  hz: number;
  /** Rãnh mực của lưỡi trăng đứng (#C17): quãng lưỡi đầu đã đi (m), giữ lại sau khi lưỡi tắt. */
  gl: number;
  /** Ấn mây (#C25): độ trượt về camera (m mỗi m cao), chốt lúc ra chiêu theo chỗ vùng so với người chơi (`skyLean`). */
  lean: number;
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

/** Giây tan (pha END) theo bóng: phễu gió và hoa mai có Hậu quả dài riêng. */
const outSec = (a: { skin: number; shape: HordeShape }): number =>
  a.skin === SKIN_STORM
    ? STORM.out
    : a.skin === SKIN_PLUM
      ? PLUM.out
      : a.skin === SKIN_MOON
        ? MOON.out
        : a.skin === SKIN_SKY
          ? SKY.out
          : a.skin === SKIN_CROWN
            ? CROWN.out
            : FADE[a.shape.kind];

/** Tuổi (giây từ nhịp trúng) mà chiêu `drop` mới được tắt: cự kiếm cắm + tan, hay phiến ấn lún + rã hết (#C6). */
const dropLife = (skin: number): number =>
  skin === SKIN_SEAL ? SEAL.life : skin === SKIN_FINGER ? FINGER.life : skin === SKIN_DOME ? DOME.life : GIANT.stick + GIANT.fade;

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
  /** "Kim trời" (#C25): 1 = kiếm rơi từ ấn mây (gốc theo tâm vùng `dropCx/Cz`), 0 = mưa kiếm mặc định; đã cắm đất (tóe mực + tia đã phát). */
  private readonly dropK = new Uint8Array(FX_DROPS);
  private readonly dropHit = new Uint8Array(FX_DROPS);
  private readonly dropCx = new Float32Array(FX_DROPS);
  private readonly dropCz = new Float32Array(FX_DROPS);
  /** Độ trượt về camera của đường rơi (m mỗi m cao, = `a.lean` của chiêu lúc rải loạt). */
  private readonly dropL = new Float32Array(FX_DROPS);
  /** Vị trí người chơi ở khung trước (đốm tụ của ấn mây bốc từ ngực), đếm kiếm cắm (máy yếu tóe mực một nửa). */
  private px = 0;
  private pz = 0;
  private landTick = 0;
  private readonly skyGatherN: number;
  private readonly skyLandN: number;
  private readonly skyRimN: number;
  private readonly crownBurstN: number;
  private readonly crownCutN: number;
  private readonly crownReleaseN: number;
  private readonly domeGatherN: number;
  private readonly domeBurstN: number;
  private readonly domeUpN: number;
  private readonly domeSplashN: number;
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
  private readonly petals: PetalSink | null;
  private readonly plumGatherN: number;
  private readonly plumBurstN: number;
  private readonly plumShedN: number;
  private readonly moonGatherN: number;
  private readonly moonLaunchN: number;
  private readonly moonPathN: number;
  /** Khung cánh mai vừa dựng (`plumPose`): gốc, trục A, pháp tuyến N. */
  private readonly pp = new Float64Array(9);
  /** Tư thế cự kiếm của vòm mực vừa dựng (`domePose`, #C33): mũi, chuôi, trục. */
  private readonly dp = new Float64Array(9);
  /** Số dải / tia / phiến ấn / ngón tay / cánh mai đã ghi ở khung đang dựng. */
  private nr = 0;
  /** Ô dải lụa còn giữ cho vương miện kiếm (#C28) chưa ghi ở khung này: dải của chiêu khác chừa lại, vòng không mất / nhấp nháy khi bồn chật. */
  private ribRes = 0;
  private ns = 0;
  private nk = 0;
  private nf = 0;
  private np = 0;
  /** Số vết và số lưỡi kiếm ở khung vừa ghi. */
  decalsLive = 0;
  bladesLive = 0;
  ribbonsLive = 0;
  sparksLive = 0;
  sealsLive = 0;
  fingersLive = 0;
  petalsLive = 0;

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
    this.petals = core.petals ?? null;
    this.plumGatherN = low ? PLUM_SPARKS.gather.low : PLUM_SPARKS.gather.desktop;
    this.plumBurstN = low ? PLUM_SPARKS.burst.low : PLUM_SPARKS.burst.desktop;
    this.plumShedN = low ? PLUM_SPARKS.shed.low : PLUM_SPARKS.shed.desktop;
    this.moonGatherN = low ? MOON_SPARKS.gather.low : MOON_SPARKS.gather.desktop;
    this.moonLaunchN = low ? MOON_SPARKS.launch.low : MOON_SPARKS.launch.desktop;
    this.moonPathN = low ? MOON_SPARKS.path.low : MOON_SPARKS.path.desktop;
    this.skyGatherN = low ? SKY_SPARKS.gather.low : SKY_SPARKS.gather.desktop;
    this.skyLandN = low ? SKY_SPARKS.land.low : SKY_SPARKS.land.desktop;
    this.skyRimN = low ? SKY_SPARKS.rim.low : SKY_SPARKS.rim.desktop;
    this.crownBurstN = low ? CROWN_SPARKS.burst.low : CROWN_SPARKS.burst.desktop;
    this.crownCutN = low ? CROWN_SPARKS.cut.low : CROWN_SPARKS.cut.desktop;
    this.crownReleaseN = low ? CROWN_SPARKS.release.low : CROWN_SPARKS.release.desktop;
    this.domeGatherN = low ? DOME_SPARKS.gather.low : DOME_SPARKS.gather.desktop;
    this.domeBurstN = low ? DOME_SPARKS.burst.low : DOME_SPARKS.burst.desktop;
    this.domeUpN = low ? DOME_SPARKS.up.low : DOME_SPARKS.up.desktop;
    this.domeSplashN = low ? DOME_SPARKS.splash.low : DOME_SPARKS.splash.desktop;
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
        hx: 0,
        hy: 0,
        hz: 0,
        gl: 0,
        lean: SKY.lean,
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
    if (this.petals) this.petals.count = 0;
    this.petalsLive = 0;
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
    const moon = a.shape.kind === 'line' && a.skin === SKIN_MOON;
    if (!this.sparks || a.wait < 0.12 || (a.shape.kind !== 'fan' && !moon)) return;
    const th0 = Math.atan2(a.dx, a.dz);
    // lưỡi trăng (#C17): đốm sinh hai bên + sau lưng (nửa góc ~100°), tụ về ngực nơi lưỡi trồi lên
    const half = a.shape.kind === 'fan' ? a.shape.arc / 2 : 1.6;
    const n = moon ? this.moonGatherN : this.gatherN;
    for (let i = 0; i < n; i++) {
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
    for (let b = 0; b < bands.length && this.nr + this.ribRes < rb.capacity; b++) {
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

  /** Tầm ra chiêu của hình (m): `rain` / `drop` có `range`, hình bám người chơi thì 1. */
  private rangeOf(sh: HordeShape): number {
    return sh.kind === 'rain' || sh.kind === 'drop' ? sh.range : 1;
  }

  /** Độ cao mặt đất ở tâm vùng của chiêu `a` (không có `ground` thì `gy`). */
  private groundOf(a: Act, gy: number): number {
    return this.hooks.ground ? this.hooks.ground(a.x, a.z) : gy;
  }

  /**
   * Chuẩn bị của ấn mây (#C25): đốm vàng bốc từ quanh ngực người chơi, xoáy lên tâm ấn, tới nơi ở `SKY.gatherAt` phần pha báo trước (trước kiếm đầu tiên).
   * Đốm tụ điểm quay thêm 1,1 rad trên đường (`stepSparks`): độ lệch lúc sinh xoay ngược trước để đốm bắt đầu ĐÚNG ở ngực.
   */
  private skyGather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'rain') return;
    const cy = this.groundOf(a, this.gy) + SKY.h;
    const cz = a.z + a.lean * SKY.h;
    const c = Math.cos(1.1);
    const sn = Math.sin(1.1);
    for (let i = 0; i < this.skyGatherN; i++) {
      const s = this.spark();
      const th = (i / this.skyGatherN) * Math.PI * 2 + this.rng() * 0.5;
      const r = 0.4 + this.rng() * 0.7;
      const ox = this.px + Math.sin(th) * r - a.x;
      const oz = this.pz + Math.cos(th) * r - cz;
      this.spVx[s] = ox * c + oz * sn;
      this.spVy[s] = this.gy + CHEST.y + this.rng() * 0.6 - cy;
      this.spVz[s] = oz * c - ox * sn;
      this.spX[s] = a.x;
      this.spY[s] = cy;
      this.spZ[s] = cz;
      const delay = this.rng() * a.wait * 0.2;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, a.wait * SKY.gatherAt - delay);
      this.spSize[s] = 0.09 + this.rng() * 0.06;
      this.spHeat[s] = 0.35 + this.rng() * 0.3;
      this.spMode[s] = SPARK_POINT;
      this.spJade[s] = 0;
    }
  }

  /** Giữ / Tấn công của ấn mây (#C25, nhịp đầu): tia vàng bắn ngang ra ngoài từ vành ấn vàng, hơi chúc xuống. */
  private skyRim(a: Act): void {
    if (!this.sparks || a.shape.kind !== 'rain') return;
    const R = a.shape.radius * SKY.rings[1].rOut;
    const cy = this.groundOf(a, this.gy) + SKY.h;
    const cz = a.z + a.lean * SKY.h;
    for (let i = 0; i < this.skyRimN; i++) {
      const s = this.spark();
      const th = (i / this.skyRimN) * Math.PI * 2 + this.rng() * 0.4;
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      this.spX[s] = a.x + ox * R;
      this.spY[s] = cy;
      this.spZ[s] = cz + oz * R;
      const out = 5 + this.rng() * 3;
      this.spVx[s] = ox * out;
      this.spVy[s] = -1 - this.rng() * 1.5;
      this.spVz[s] = oz * out;
      this.spT[s] = 0;
      this.spLife[s] = 0.28 + this.rng() * 0.12;
      this.spSize[s] = 0.07;
      this.spHeat[s] = 0.75;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = 0;
    }
  }

  /** Kiếm `s` của ấn mây vừa cắm đất (#C25): tóe mực nhỏ sát đất (hook `splash`, một trong `SKY_SPLASH_EVERY` kiếm) + tia vàng bật lên ở mũi. */
  private skyLand(s: number, gy: number): void {
    const x = this.dropX[s]!;
    const z = this.dropZ[s]!;
    const b = this.dropY[s]!;
    const y = b === b ? b : gy;
    if (this.landTick++ % (this.low ? SKY_SPLASH_EVERY.low : SKY_SPLASH_EVERY.desktop) === 0) this.hooks.splash?.(x, z);
    if (!this.sparks) return;
    for (let j = 0; j < this.skyLandN; j++) {
      const q = this.spark();
      const ang = this.rng() * Math.PI * 2;
      const out = 1.5 + this.rng() * 2.5;
      this.spX[q] = x;
      this.spY[q] = y + 0.08;
      this.spZ[q] = z;
      this.spVx[q] = Math.sin(ang) * out;
      this.spVy[q] = 2.5 + this.rng() * 3;
      this.spVz[q] = Math.cos(ang) * out;
      this.spT[q] = 0;
      this.spLife[q] = 0.18 + this.rng() * 0.12;
      this.spSize[q] = 0.05 + this.rng() * 0.02;
      // tia đầu nóng hơn (giấy trắng), các tia sau vàng cổ; cộng chồng vẫn dưới trần HDR
      this.spHeat[q] = j === 0 ? 0.8 : 0.45 + this.rng() * 0.25;
      this.spMode[q] = SPARK_BALLISTIC;
      this.spJade[q] = 0;
    }
  }

  /**
   * Kiếm `s` của ấn mây (#C25) ở tuổi `t` (giây từ lúc chạm đất; âm = đang rơi): rơi thẳng từ trong vòng ấn (tâm ấn + `SKY.spread` × độ lệch chỗ cắm, trên
   * ấn `SKY.over` m để kiếm xuyên qua ấn) xuống chỗ cắm theo đường trượt về camera của ấn, cắm sâu 12% chiều dài, rồi tan như mưa kiếm cũ.
   */
  private skySword(s: number, t: number, gy: number, nb: number): number {
    const b = this.dropY[s]!;
    const y0 = b === b ? b : gy;
    const lx = this.dropX[s]!;
    const lz = this.dropZ[s]!;
    const cx = this.dropCx[s]!;
    const cz = this.dropCz[s]!;
    const H = SKY.h + SKY.over;
    const sx = cx + (lx - cx) * SKY.spread;
    const sy = y0 + H;
    const sz = cz + (lz - cz) * SKY.spread + this.dropL[s]! * H;
    const vx = lx - sx;
    const vy = y0 - sy;
    const vz = lz - sz;
    const l = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const ax = vx / l;
    const ay = vy / l;
    const az = vz / l;
    const f = t < 0 ? -t / RAIN.fall : 0;
    const sink = RAIN.len * 0.12;
    const tipX = lx - vx * f + ax * sink;
    const tipY = y0 - vy * f + ay * sink;
    const tipZ = lz - vz * f + az * sink;
    const dis = t > RAIN.stick ? (t - RAIN.stick) / RAIN.fade : 0;
    this.blades.set(
      nb++,
      tipX - ax * RAIN.len,
      tipY - ay * RAIN.len,
      tipZ - az * RAIN.len,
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
    return nb;
  }

  /**
   * Ấn mây của Thiên Kiếm Vũ (#C25): ba dải lụa nằm ngang (`SKY.rings`) ở độ cao `SKY.h`, trượt về camera (`iRLean.y`). Báo trước: cọ vẽ từng vòng (đầu nét
   * chạy quanh), mây hiện bằng rã ngược, lõi sáng dần. Đang mưa: chớp ở khung Giữ, mỗi nhịp nhún xuống rồi hồi + lõi sáng lại + xoay nhanh hơn. Hậu quả:
   * nhấc lên, nở, rã nhiễu, lõi tắt. Góc xoay tích theo giây hình (`d` = 0 lúc khựng: ấn đứng).
   */
  private skyCore(a: Act, cast: boolean, k: number, d: number, gy: number): void {
    const rb = this.ribbons;
    if (!rb || a.shape.kind !== 'rain') return;
    const R = a.shape.radius;
    const y0 = this.groundOf(a, gy);
    let ab = 0;
    let scale = 1;
    let ink = 1;
    let coreK: number;
    let erode = 0;
    let sink = 0;
    let bleed = 0;
    let spinK = 1;
    if (cast) {
      ab = a.abort < 0 ? 0 : Math.min(1, a.abort / SKY.abort);
      coreK = (0.3 + 0.6 * k * k) * (1 - ab);
      erode = ab;
      spinK = 0.5 + 0.5 * k;
    } else if (a.state === LIVE) {
      const pulse = a.w >= 0 ? Math.exp(-a.w / SKY.pulse) : 0;
      // nhún: 0 ở khung trúng (không giật ở khung Giữ), sâu nhất giữa `dipT`, hồi về 0
      const dq = a.w >= 0 ? Math.min(1, a.w / SKY.dipT) : 1;
      sink = -SKY.dip * Math.sin(dq * Math.PI);
      coreK = a.age < SKY.flash ? 1 : Math.min(1, 0.7 + 0.3 * pulse);
      spinK = 1 + pulse;
    } else {
      const e = Math.min(1, a.t / SKY.out);
      scale = 1 + 0.3 * e;
      ink = 1 - 0.3 * e;
      coreK = 0.7 * (1 - e) * (1 - e);
      erode = e;
      sink = SKY.lift * e * e;
      bleed = e;
      spinK = 1 - 0.5 * e;
    }
    a.ang += d * SKY.spin * spinK;
    const rings = SKY.rings;
    for (let b = 0; b < rings.length && this.nr + this.ribRes < rb.capacity; b++) {
      const B = rings[b]!;
      // máy yếu bỏ vầng mây (dải rộng nhất, chỉ trang trí): đỡ tô điểm ảnh; vòng ấn vàng + vòng trong là phần đọc được
      if (this.low && B.core === 0) continue;
      let head = 1;
      let tail = 1.25;
      let er = erode;
      let sc = scale;
      if (cast) {
        // vòng b được vẽ trong [at, at + draw] của tiến độ báo trước; mây (không lõi) hiện bằng rã ngược thay vì vẽ vòng
        const pr = Math.min(1, Math.max(0, (k - B.at) / B.draw));
        if (pr <= 0) continue;
        const eo = 1 - (1 - pr) * (1 - pr);
        if (B.core > 0) {
          head = eo;
          tail = Math.max(0.02, eo * 1.25);
        } else er = Math.max(er, 1 - eo);
        sc = 0.9 + 0.1 * eo;
      }
      const y = SKY.h + B.y;
      rb.set(
        this.nr++,
        a.x,
        y0,
        a.z,
        R * sc,
        a.ang * B.spin + B.phase,
        Math.PI,
        a.seed + b * 0.37,
        B.sweep,
        head,
        tail,
        er,
        ink * B.ink,
        B.rIn,
        B.rOut,
        y,
        y,
        B.core * coreK,
        sink,
        Math.max(bleed, B.bleed),
        0,
        a.lean,
        0,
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
    let skin = this.hooks.skin?.(ki) ?? SKIN_DEFAULT;
    // lưỡi trăng đứng (#C17): mọi chiêu `line` khi có bồn dải lụa (thiếu thì lưỡi trăng phẳng cũ trên lưới lưỡi kiếm)
    if (skin === SKIN_DEFAULT && shape.kind === 'line' && this.ribbons) skin = SKIN_MOON;
    a.skin =
      (skin === SKIN_SEAL && !this.seals) ||
      (skin === SKIN_FINGER && !this.fingers) ||
      ((skin === SKIN_STORM || skin === SKIN_SKY || skin === SKIN_CROWN || skin === SKIN_DOME) && !this.ribbons) ||
      (skin === SKIN_PLUM && !this.petals)
        ? SKIN_DEFAULT
        : skin;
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
    a.hx = x;
    a.hy = this.gy;
    a.hz = z;
    a.gl = 0;
    a.lean = a.skin === SKIN_DOME ? domeLean(z - this.pz, this.rangeOf(shape)) : skyLean(z - this.pz, this.rangeOf(shape));
    return a;
  }

  /** Một loạt kiếm mưa chạm đất sau `inSec` giây, rải đều trong vòng tròn (đúng vùng trúng của nhịp). `sky` = rơi từ ấn mây (#C25). */
  private rainBatch(x: number, z: number, radius: number, inSec: number, sky = false, lean = 0): void {
    for (let i = 0; i < this.rainN; i++) {
      const s = this.dropNext;
      this.dropNext = (s + 1) % FX_DROPS;
      this.dropK[s] = sky ? 1 : 0;
      this.dropL[s] = lean;
      this.dropHit[s] = 0;
      this.dropCx[s] = x;
      this.dropCz[s] = z;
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
      else if (shape.kind === 'rain') {
        this.rainBatch(x, z, shape.radius, a.wait, a.skin === SKIN_SKY, a.lean);
        if (a.skin === SKIN_SKY) this.skyGather(a);
      } else if (shape.kind === 'fan') this.gather(a);
      else if (shape.kind === 'drop' && a.skin === SKIN_SEAL) this.sealGather(a);
      else if (shape.kind === 'drop' && a.skin === SKIN_FINGER) this.fingerGather(a);
      else if (shape.kind === 'drop' && a.skin === SKIN_DOME) this.domeGather(a);
      else if (shape.kind === 'orbit' && a.skin === SKIN_PLUM) this.plumGather(a);
      else if (shape.kind === 'line' && a.skin === SKIN_MOON) this.gather(a);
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
          else if (a.skin === SKIN_DOME) this.domeBurst(a);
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
          } else {
            // ấn mây (#C25): nhịp đầu = khung Giữ, tia vàng bắn ngang từ vành ấn
            if (a.skin === SKIN_SKY && v === 0) this.skyRim(a);
            if (v + 1 < shape.ticks && slot >= 0) this.rainBatch(x, z, shape.radius, shape.every, a.skin === SKIN_SKY, a.lean);
          }
          break;
        case 'orbit':
          if (a.skin === SKIN_PLUM) {
            // hoa mai giữ góc xoay hình riêng (chậm hơn kiếm xoay của mô phỏng); mỗi nhịp: lõi sáng lại + rụng phấn, nhịp đầu: phấn bắn từ đầu cánh
            a.w = 0;
            if (v === 0) this.plumBurst(a);
            else this.plumShed(a);
          } else {
            // kiếm xoay đồng bộ góc thanh kiếm số 0 của mô phỏng ở mỗi nhịp
            a.ang = Math.atan2(dx, dz);
            if (a.skin === SKIN_CROWN) {
              // vương miện (#C28): nhịp đầu = khung Giữ, tia tóe từ bảy kiếm; nhịp sau tia bật ở mũi vài kiếm; lõi vòng sáng lại mỗi nhịp
              a.w = 0;
              this.crownSparks(a, v === 0);
            }
          }
          break;
        case 'line':
          a.dx = dx;
          a.dz = dz;
          if (a.waves < CRESCENT.max) {
            a.wt[a.waves] = 0;
            a.wx[a.waves] = x;
            a.wz[a.waves] = z;
          }
          if (a.skin === SKIN_MOON) this.moonLaunch(a, a.waves);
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
      // đốm tụ chưa bắt đầu bay (ấn mây #C25 đang rã vì hủy) cũng bỏ
      if (this.spMode[s] === SPARK_LINEAR || this.spMode[s] === SPARK_POINT || t < -STORM.fall * 1.15) this.spLife[s] = -1;
    }
  }

  private fade(a: Act): void {
    if (a.state === END) return;
    a.state = END;
    a.t = 0;
    if (a.skin === SKIN_CROWN) this.crownRelease(a);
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
  private putInner(a: Act, i: number, R0: number, s: number, kind: number, p: number, e: number, seed: number, wash: number, alpha: number, line: number, x = a.x, z = a.z, k = 1): void {
    const dec = this.decals;
    const R = R0 * s;
    if (!this.hooks.ground || !a.fitOk) {
      dec.set(i, x, this.gy + DECAL_Y, z, R, a.dx, a.dz, kind, p, k, -1, e, seed, wash, alpha, line);
      return;
    }
    const f = a.fit;
    const s2 = s * s;
    dec.set(i, x, f[3]! + DECAL_Y + R * DECAL_LIFT, z, R, a.dx, a.dz, kind, p, k, -1, e, seed, wash, alpha, line);
    dec.fit(i, f[4]! * s, f[5]! * s, f[6]! * s2, f[7]! * s2, f[8]! * s2);
  }

  /** Mỗi khung (giây thật): tiến các pha, bám người chơi (px, pz) cho hình gắn theo người, ghi bộ đệm hai lưới. `gy` = độ cao mặt đất tại người chơi. */
  update(dt: number, px: number, pz: number, gy: number): void {
    const d = Math.min(Math.max(dt, 0), 0.1);
    this.clock += d;
    this.gy = gy;
    this.px = px;
    this.pz = pz;
    const g = this.hooks.ground;
    const dec = this.decals;
    const bl = this.blades;
    let nd = 0;
    let nb = 0;
    this.nr = 0;
    this.ribRes = 0;
    if (this.ribbons) for (const a of this.acts) if (a.on && a.skin === SKIN_CROWN && a.shape.kind === 'orbit') this.ribRes += a.shape.swords;
    this.ns = 0;
    this.nk = 0;
    this.nf = 0;
    this.np = 0;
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
          a.t >= outSec(a) &&
          (sh.kind !== 'drop' || a.age > dropLife(a.skin)) &&
          (sh.kind !== 'fan' || a.age >= FAN_FX.life)
        ) {
          a.on = false;
          continue;
        }
      }
      const cast = a.state === CAST;
      const k = cast ? Math.min(1, a.t / a.wait) : 1;
      const e = a.state === END ? Math.min(1, a.t / outSec(a)) : 0;
      // hoa mai / vương miện kiếm: tâm bám người tới lúc tan, Hậu quả rơi / bay ra tại chỗ
      if ((a.skin === SKIN_PLUM || a.skin === SKIN_CROWN) && a.state !== END) {
        a.hx = px;
        a.hy = gy;
        a.hz = pz;
      }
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
            const dome = a.skin === SKIN_DOME;
            const kc = a.skin === SKIN_FINGER || dome ? Math.min(1, 0.6 + k) : k;
            // vòm mực (#C33): sóng vàng của vết vùng trúng nở cùng nhịp ease-out với vòm (chạy trước chân vòm, tới mép vùng), rồi trượt ra ngoài mặt nạ vùng
            // tới 1,25 và đứng đó: mực tóe sau sóng rã theo `ef` thay vì tắt cứng khi sóng hết
            const wd = dome && !cast ? (a.age <= DOME.grow ? domeRho(sh.radius, a.age) / sh.radius : Math.min(1.25, 1 + (a.age - DOME.grow) / WAVE.drop)) : w;
            this.put(a, nd++, a.x, a.z, sh.radius, a.dx, a.dz, AOE_CIRCLE, 0, kc, wd, Math.max(e, ef), a.seed, washFor(sh.radius), 1, 1);
            if (a.skin === SKIN_SEAL) nd = this.sealDecals(a, nd, cast, k, e);
            else if (a.skin === SKIN_FINGER) nd = this.fingerDecals(a, nd, cast, k, e);
            else if (dome) nd = this.domeDecals(a, nd, cast);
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
            const plum = a.skin === SKIN_PLUM;
            // hoa mai / vương miện kiếm: vành dải trúng nằm lại chỗ Hậu quả (hoa rơi / kiếm bay ra), không trôi theo người chơi
            const held = (plum || a.skin === SKIN_CROWN) && a.state === END;
            // hoa mai: vành dải trúng tan theo nhịp cũ (0,35 s) dù Hậu quả dài 1,7 s; hủy giữa lúc báo trước thì mờ theo nụ rã
            const er = plum && a.state === END ? Math.min(1, a.t / FADE.orbit) : e;
            if (er < 1)
              this.put(
                a,
                nd++,
                held ? a.hx : px,
                held ? a.hz : pz,
                R * grow,
                a.dx,
                a.dz,
                AOE_RING,
                (sh.radius - sh.width) / R,
                1,
                -1,
                er,
                a.seed,
                cast ? 0.16 : 0.1,
                // vương miện: vòng lụa vàng là nét đọc chính lúc trúng, vành dải trúng lùi xuống nền
                cast ? k * (a.abort >= 0 ? Math.max(0, 1 - a.abort / abortSec(a.skin)) : 1) : a.skin === SKIN_CROWN ? 0.6 : 1,
                cast ? 1 : 0.55,
              );
            if (plum) nd = this.plumDecals(a, nd, px, pz);
            // vương miện kiếm (#C28): gợn mực tròn nở từ chân người ở nhịp trúng đầu (sóng mặt đất của Tấn công); máy yếu bỏ
            else if (a.skin === SKIN_CROWN && !this.low && a.state === LIVE && a.age < CROWN.ripple && nd < dec.capacity) {
              const q = a.age / CROWN.ripple;
              const Rr = R * (0.2 + 0.95 * (1 - (1 - q) * (1 - q)));
              this.putInner(a, nd++, R, Rr / R, AOE_RING, Math.max(0, 1 - 0.45 / Rr), q, a.seed + 0.43, 0.28, 1 - q * 0.5, 0.45, px, pz);
            }
            break;
          }
          case 'line': {
            const R = sh.len / 2;
            const ox = cast ? px : a.x;
            const oz = cast ? pz : a.z;
            const moon = a.skin === SKIN_MOON;
            // lưỡi trăng đứng (#C17): dải báo hiệu rã nhanh hơn (rãnh mực mới là tàn tích), hủy lúc báo trước thì mờ theo lưỡi đang trồi
            const er = moon && a.state === END ? Math.min(1, a.t / MOON.rect) : e;
            const fade = moon && cast && a.abort >= 0 ? Math.max(0, 1 - a.abort / MOON.abort) : 1;
            if (er < 1)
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
                er,
                a.seed,
                washFor(sh.half * 2),
                fade,
                cast ? 1 : 0.7,
              );
            // gợn mực tròn ở gốc lúc lưỡi đầu rời đi (sóng mặt đất của Tấn công); máy yếu bỏ
            if (moon && !this.low && !cast && a.age < MOON.ring && nd < dec.capacity) {
              const q = a.age / MOON.ring;
              const Rr = 0.6 + 2.6 * (1 - (1 - q) * (1 - q));
              // vành nhỏ (≤ 3,2 m): một mẫu độ cao + nhô thêm 0,1 m thay vì khớp mặt (không đè bộ nhớ mặt khớp của dải báo hiệu → không lấy mẫu lại mỗi khung)
              const y = (g ? g(a.x, a.z) : gy) + DECAL_Y + 0.1;
              dec.set(nd++, a.x, y, a.z, Rr, a.dx, a.dz, AOE_RING, Math.max(0, 1 - 0.45 / Rr), 1, -1, q, a.seed + 0.37, 0.3, 1 - q * 0.5, 0.45);
            }
            break;
          }
        }
      }
      if (sh.kind === 'fan') this.fanCore(a, cast, k, px, pz, gy);
      else if (sh.kind === 'rain' && a.skin === SKIN_STORM) this.stormCore(a, cast, k, d, gy);
      else if (sh.kind === 'rain' && a.skin === SKIN_SKY) this.skyCore(a, cast, k, d, gy);
      // lưỡi kiếm của chiêu (hoa mai thay vòng kiếm bằng năm cánh)
      if (sh.kind === 'orbit' && a.skin === SKIN_PLUM) {
        this.plumCore(a, cast, k, d);
      } else if (sh.kind === 'orbit' && a.skin === SKIN_CROWN) {
        nb = this.crownCore(a, cast, k, e, d, px, pz, gy, nb);
      } else if (sh.kind === 'orbit') {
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
      } else if (sh.kind === 'drop' && a.skin === SKIN_DOME) {
        nb = this.domeCore(a, cast, k, d, gy, nb);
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
      } else if (sh.kind === 'line' && a.skin === SKIN_MOON) {
        nb = this.moonCore(a, cast, k, d, px, pz, gy, nb);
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
      const sky = this.dropK[s] === 1;
      // kiếm của ấn mây vừa cắm (#C25): tóe mực + tia vàng đúng một lần, ở khung đầu tiên mũi chạm đất
      if (sky && t >= 0 && this.dropHit[s] === 0) {
        this.dropHit[s] = 1;
        this.skyLand(s, gy);
      }
      if (nb >= bl.capacity) continue;
      if (sky) {
        nb = this.skySword(s, t, gy, nb);
        continue;
      }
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
    const pt = this.petals;
    if (pt) {
      pt.count = this.np;
      if (this.np > 0) pt.commit();
    }
    this.ribbonsLive = this.nr;
    this.sparksLive = this.ns;
    this.sealsLive = this.nk;
    this.fingersLive = this.nf;
    this.petalsLive = this.np;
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

  /**
   * Tư thế cự kiếm của vòm mực (#C33) vào `this.dp`: trục A = chuôi → mũi (đơn vị, chúc xuống, chuôi ngả về camera +z theo `a.lean`), mũi cách điểm chạm
   * đất (tâm vùng, mặt đất `y0`) `tipH` m ngược trục (âm = đã cắm sâu). Ghi [mũi x, y, z, chuôi x, y, z, A x, y, z].
   */
  private domePose(a: Act, y0: number, tipH: number): Float64Array {
    const n = Math.sqrt(1 + a.lean * a.lean);
    const ay = -1 / n;
    const az = -a.lean / n;
    const p = this.dp;
    p[0] = a.x;
    p[1] = y0 - ay * tipH;
    p[2] = a.z - az * tipH;
    p[3] = a.x;
    p[4] = p[1]! - ay * DOME.len;
    p[5] = p[2]! - az * DOME.len;
    p[6] = 0;
    p[7] = ay;
    p[8] = az;
    return p;
  }

  /** Chuẩn bị của vòm mực (#C33): đốm vàng từ khắp vùng xoáy về chắn tay của cự kiếm đang hiện (tới nơi trước lúc kiếm lao xuống). */
  private domeGather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'drop') return;
    const R = a.shape.radius;
    const y0 = this.groundOf(a, this.gy);
    // đốm tới nơi lúc kiếm đã nhấc lấy đà một phần (~0,8 pha báo trước): nhắm chắn tay ở tư thế đó
    const p = this.domePose(a, y0, DOME.hover + DOME.pull * 0.7);
    // chắn tay ở 18% chiều dài tính từ chuôi
    const gx = p[3]! + p[6]! * DOME.len * 0.18;
    const gyy = p[4]! + p[7]! * DOME.len * 0.18;
    const gz = p[5]! + p[8]! * DOME.len * 0.18;
    const reach = a.wait * Math.min(1, DOME.formAt + 0.25);
    for (let i = 0; i < this.domeGatherN; i++) {
      const s = this.spark();
      const th = (i / this.domeGatherN + this.rng() * 0.15) * Math.PI * 2;
      const r = R * (0.25 + this.rng() * 0.4);
      this.spVx[s] = a.x + Math.sin(th) * r - gx;
      this.spVy[s] = y0 + 0.3 + this.rng() * 1.5 - gyy;
      this.spVz[s] = a.z + Math.cos(th) * r - gz;
      this.spX[s] = gx;
      this.spY[s] = gyy;
      this.spZ[s] = gz;
      const delay = this.rng() * a.wait * 0.25;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, reach - delay);
      this.spSize[s] = 0.12 + this.rng() * 0.08;
      this.spHeat[s] = 0.3 + this.rng() * 0.3;
      this.spMode[s] = SPARK_POINT;
      this.spJade[s] = 0;
    }
  }

  /** Tấn công của vòm mực (#C33): tia vàng bắn thấp tỏa tròn từ chân kiếm (theo các tia nứt), mảnh nóng vọt lên dọc thân, tóe mực quanh chân kiếm. */
  private domeBurst(a: Act): void {
    if (a.shape.kind !== 'drop') return;
    const y0 = this.groundOf(a, this.gy);
    if (this.hooks.splash)
      for (let j = 0; j < this.domeSplashN; j++) {
        const th = (j / this.domeSplashN) * Math.PI * 2 + a.seed * 6.283;
        this.hooks.splash(a.x + Math.sin(th) * 1.4, a.z + Math.cos(th) * 1.4);
      }
    if (!this.sparks) return;
    const n = this.domeBurstN + this.domeUpN;
    for (let i = 0; i < n; i++) {
      const s = this.spark();
      const up = i >= this.domeBurstN;
      const th = (i / n) * Math.PI * 2 + this.rng() * 0.4;
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      const r0 = up ? 0.35 : 0.7;
      this.spX[s] = a.x + ox * r0;
      this.spY[s] = y0 + (up ? 0.8 + this.rng() * 2.4 : 0.12);
      this.spZ[s] = a.z + oz * r0 + (up ? a.lean * (this.spY[s]! - y0) : 0);
      const out = up ? 0.8 + this.rng() * 1.2 : 9 + this.rng() * 7;
      this.spVx[s] = ox * out;
      this.spVy[s] = up ? 6 + this.rng() * 3 : 0.5 + this.rng() * 1.8;
      this.spVz[s] = oz * out;
      this.spT[s] = -this.rng() * 0.04;
      this.spLife[s] = up ? 0.4 + this.rng() * 0.12 : 0.4 + this.rng() * 0.25;
      this.spSize[s] = up ? 0.09 : 0.08 + this.rng() * 0.05;
      // tia thấp nguội (cộng chồng vẫn dưới trần HDR), mảnh vọt lên nóng hơn
      this.spHeat[s] = up ? 0.75 : 0.3 + this.rng() * 0.3;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = 0;
    }
  }

  /** Vết nứt vàng tỏa tia của vòm mực (#C33): mọc từ chân kiếm ra theo vòm (`crack.grow`), rã chậm sau khi vòm tan; trước nhịp trúng chưa có. */
  private domeDecals(a: Act, nd: number, cast: boolean): number {
    if (cast || nd >= this.decals.capacity || a.shape.kind !== 'drop') return nd;
    const C = DOME.crack;
    const t = a.age;
    const es = Math.min(1, Math.max(0, (t - C.erodeAt) / C.erode));
    if (t >= DOME.life || es >= 0.99) return nd;
    const q = Math.min(1, Math.max(0, (t - C.at) / C.grow));
    const reach = 1 - (1 - q) * (1 - q);
    // vết đồng tâm với vết vùng trúng: đổi thang mặt khớp sẵn có, không lấy mẫu lại mỗi khung
    this.putInner(a, nd++, a.shape.radius, this.low ? C.R.low : C.R.desktop, AOE_CRACK, C.rays, es, a.seed + 0.61, 0, 1, 1, a.x, a.z, reach);
    return nd;
  }

  /**
   * Cự kiếm + vòm mực (#C33), ghi lưỡi từ ô `nb` (trả ô kế), dải lụa vòm và tia lõi (sống kiếm, chắn tay) thẳng vào bồn. Xem `DOME` cho năm nhịp. Góc xoay
   * nét ensō của vòm tích theo giây hình (`d` = 0 lúc khựng: vòm đứng).
   */
  private domeCore(a: Act, cast: boolean, k: number, d: number, gy: number, nb: number): number {
    if (a.shape.kind !== 'drop') return nb;
    const R = a.shape.radius;
    const y0 = this.groundOf(a, gy);
    const rb = this.ribbons;
    const sp = this.sparks;
    let tipH: number;
    let dis = 0;
    let spine: number;
    let heat: number;
    let guard: number;
    let wid = 1;
    a.ang += d * DOME.spin;
    if (cast) {
      const ab = a.abort < 0 ? 0 : Math.min(1, a.abort / DOME.abort);
      const tf = a.wait * DOME.formAt;
      const fall = Math.min(DOME.fall, a.wait * 0.3);
      const tp = Math.max(tf, a.wait - fall);
      if (a.t < tf) {
        // hiện bằng rã ngược, mũi lơ lửng
        const q = a.t / tf;
        const eo = 1 - (1 - q) * (1 - q) * (1 - q);
        tipH = DOME.hover;
        dis = 1 - eo;
        spine = 0.2 * eo;
        heat = 0.3;
        guard = 0.25 * eo;
      } else if (a.t < tp) {
        // nhấc lên lấy đà (Báo hiệu), sống nóng dần
        const q = (a.t - tf) / Math.max(1e-3, tp - tf);
        tipH = DOME.hover + DOME.pull * q * q * (3 - 2 * q);
        spine = 0.25 + 0.35 * q;
        heat = 0.35 + 0.3 * q;
        guard = 0.25 + 0.15 * q;
      } else {
        // lao xuống nhanh dần: mũi cắm sâu `sink` đúng lúc trúng (nhịp trúng tới muộn thì kiếm nằm chờ đã cắm)
        const q = Math.min(1, (a.t - tp) / Math.max(1e-3, a.wait - tp));
        tipH = (DOME.hover + DOME.pull) * (1 - q * q) - DOME.sink * q * q;
        spine = 0.6 + 0.3 * q;
        heat = 0.65 + 0.3 * q;
        guard = 0.4;
      }
      dis = Math.max(dis, ab);
      spine *= 1 - ab;
      guard *= 1 - ab;
      // ensō nhỏ cọ vẽ quanh chỗ sẽ cắm (dấu báo vòm sẽ nở từ đây)
      const pr = Math.min(1, Math.max(0, (k - 0.1) / 0.6));
      if (rb && pr > 0 && this.nr + this.ribRes < rb.capacity) {
        const eo = 1 - (1 - pr) * (1 - pr);
        rb.set(this.nr++, a.x, y0, a.z, DOME.seal, a.ang, Math.PI, a.seed + 0.17, 1, eo, Math.max(0.02, eo * 1.25), ab, 0.8, 0.8, 1, 0.06, 0.06, (0.35 + 0.5 * k) * (1 - ab), 0, 0);
      }
    } else {
      const t = a.age;
      // vòm: nở r0 → R (ease-out), cao theo ρ (kẹp), mực nhạt dần khi nở, rã nhiễu; lõi cộng chỉ ở tầng chân, chớp ở khung Giữ rồi tắt dần khi nở
      if (rb && t < DOME.domeOut) {
        const rho = domeRho(R * (this.low ? DOME.reach.low : DOME.reach.desktop), t);
        const H = Math.min(DOME.hK * rho, DOME.hMax);
        const q = Math.min(1, t / DOME.grow);
        const er = Math.min(1, Math.max(0, (t - DOME.domeErodeAt) / (DOME.domeOut - DOME.domeErodeAt)));
        // máy yếu: chỉ vàng chân vòm chủ yếu chớp ở khung Giữ (quầng bloom của vòng r11 không phủ ngang khung phone dọc)
        const coreK = (t < DOME.flash ? 1 : (this.low ? 0.35 : 0.85) * (1 - q)) * (1 - er);
        const bands = this.low ? DOME_BANDS.low : DOME_BANDS.desktop;
        for (let b = 0; b < bands.length && this.nr + this.ribRes < rb.capacity; b++) {
          const B = bands[b]!;
          rb.set(
            this.nr++,
            a.x,
            y0,
            a.z,
            rho,
            a.ang * B.spin + B.phase,
            Math.PI,
            a.seed + b * 0.29,
            B.sweep,
            1,
            1.25,
            er,
            B.ink * (1 - 0.65 * q),
            B.rIn,
            B.rOut,
            B.yIn * H,
            B.yOut * H,
            B.core * coreK,
            0,
            q,
          );
        }
      }
      const qs = Math.min(1, Math.max(0, (t - DOME.stick) / DOME.erode));
      if (qs >= 1) return nb;
      tipH = -DOME.sink - DOME.settle * qs * qs;
      dis = qs;
      const hot = t < DOME.flash ? (1 - t / DOME.flash) * (1 - t / DOME.flash) : 0;
      spine = t < DOME.coreHold ? 1 - 0.3 * Math.min(1, t / 0.15) : Math.max(0, 0.7 * (1 - (t - DOME.coreHold) / DOME.coreOut));
      heat = 0.55 + 0.45 * hot;
      guard = Math.min(1, hot + 0.35 * spine);
      wid = 1 + 0.12 * hot;
    }
    const p = this.domePose(a, y0, tipH);
    const len = DOME.len;
    if (nb < this.blades.capacity) this.blades.set(nb++, p[3]!, p[4]!, p[5]!, len, p[6]!, p[7]!, p[8]!, len * DOME.width * wid, 1, dis, a.seed, DOME.glow);
    if (sp) {
      const keep = 1 - dis;
      // sống kiếm cộng: vệt từ mũi (hoặc chỗ thân xuyên mặt đất) ngược lên tới dưới chắn tay; đầu vệt (nóng nhất) ở mũi cắm
      const under = Math.max(0, -tipH);
      const vis = len * 0.8 - under;
      if (spine > 0.01 && vis > 0.2 && this.ns < sp.capacity) {
        const hx = p[0]! - p[6]! * under;
        const hy = p[1]! - p[7]! * under;
        const hz = p[2]! - p[8]! * under;
        sp.set(this.ns++, hx, hy, hz, DOME.spineW, p[6]! * 10, p[7]! * 10, p[8]! * 10, vis / 10, spine * keep, heat, 0);
      }
      // quầng chắn tay: đốm tròn (tụ khí ở Chuẩn bị, chớp giấy trắng ở khung Giữ)
      if (guard > 0.01 && this.ns < sp.capacity) {
        const gl = len * 0.18;
        sp.set(this.ns++, p[3]! + p[6]! * gl, p[4]! + p[7]! * gl, p[5]! + p[8]! * gl, DOME.guardR * (1 + 0.5 * guard), 0, 0, 0, 0, guard * keep, Math.min(1, heat), 1);
      }
    }
    return nb;
  }

  /** Góc quay của trục nghiêng vòng hoa mai (#C14): theo giây hình từ nhịp trúng, đứng yên trong Hậu quả. */
  private plumPrec(a: Act): number {
    return a.seed * Math.PI * 2 + PLUM.prec * (a.state === END ? a.age - a.t : a.age);
  }

  /**
   * Khung một cánh mai (#C14) vào `pp`: tâm vòng hoa (cx, cy, cz), góc cánh θ quanh trục, gốc cách tâm `rb` m trong mặt vòng, trục cánh ngả lên khỏi mặt
   * vòng `beta` rad; mặt vòng nghiêng `tilt` rad về phía góc `phi`. Trả về pp = [gốc x, y, z, A x, y, z, N x, y, z].
   */
  private plumPose(cx: number, cy: number, cz: number, theta: number, rb: number, beta: number, tilt: number, phi: number): Float64Array {
    const st = Math.sin(tilt);
    const wx = st * Math.sin(phi);
    const wy = Math.cos(tilt);
    const wz = st * Math.cos(phi);
    const hx = Math.sin(theta);
    const hz = Math.cos(theta);
    const hw = hx * wx + hz * wz;
    let rx = hx - wx * hw;
    let ry = -wy * hw;
    let rz = hz - wz * hw;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl;
    ry /= rl;
    rz /= rl;
    const cb = Math.cos(beta);
    const sb = Math.sin(beta);
    const p = this.pp;
    p[0] = cx + rx * rb;
    p[1] = cy + ry * rb;
    p[2] = cz + rz * rb;
    p[3] = rx * cb + wx * sb;
    p[4] = ry * cb + wy * sb;
    p[5] = rz * cb + wz * sb;
    p[6] = wx * cb - rx * sb;
    p[7] = wy * cb - ry * sb;
    p[8] = wz * cb - rz * sb;
    return p;
  }

  /** Chuẩn bị của hoa mai (#C14): đốm ngọc / vàng sinh quanh dải trúng (360°), xoáy về ngực, tới nơi đúng lúc nụ bung. */
  private plumGather(a: Act): void {
    if (!this.sparks || a.wait < 0.12 || a.shape.kind !== 'orbit') return;
    const r0 = a.shape.radius - a.shape.width;
    for (let i = 0; i < this.plumGatherN; i++) {
      const s = this.spark();
      const th = (i / this.plumGatherN + this.rng() * 0.2) * Math.PI * 2;
      const r = r0 * (0.6 + this.rng() * 0.5);
      this.spVx[s] = Math.sin(th) * r;
      this.spVy[s] = (this.rng() - 0.4) * 1.2;
      this.spVz[s] = Math.cos(th) * r;
      const delay = this.rng() * a.wait * 0.3;
      this.spT[s] = -delay;
      this.spLife[s] = Math.max(0.08, a.wait - delay);
      this.spSize[s] = 0.09 + this.rng() * 0.06;
      this.spHeat[s] = 0.35 + this.rng() * 0.3;
      this.spMode[s] = SPARK_GATHER;
      this.spJade[s] = i % 3 === 2 ? 0 : PLUM.jade;
      this.spDx[s] = a.dx;
      this.spDz[s] = a.dz;
    }
  }

  /** Tấn công của hoa mai (#C14, nhịp đầu): phấn ngọc bắn ra từ năm cánh đang bung (ra ngoài + xoáy cùng chiều hoa), mỗi cánh một tia vàng nóng. */
  private plumBurst(a: Act): void {
    if (!this.sparks || a.shape.kind !== 'orbit') return;
    // phấn bung từ chính đóa hoa (tâm đi theo người chơi), không từ điểm niệm chú
    const y0 = a.hy + PLUM.budY;
    const n = this.plumBurstN;
    for (let i = 0; i < PLUM.petals; i++) {
      for (let j = 0; j < n; j++) {
        const s = this.spark();
        const hot = j === 0;
        const th = a.ang + (i / PLUM.petals) * Math.PI * 2 + (this.rng() - 0.5) * 0.35;
        const ox = Math.sin(th);
        const oz = Math.cos(th);
        const r = 0.8 + this.rng() * 0.5;
        this.spX[s] = a.hx + ox * r;
        this.spY[s] = y0 + (this.rng() - 0.5) * 0.4;
        this.spZ[s] = a.hz + oz * r;
        const out = 7 + this.rng() * 4;
        const tan = 2 + this.rng() * 2;
        this.spVx[s] = ox * out + oz * tan;
        this.spVy[s] = 1.5 + this.rng() * 2;
        this.spVz[s] = oz * out - ox * tan;
        this.spT[s] = -this.rng() * 0.03;
        this.spLife[s] = 0.35 + this.rng() * 0.2;
        this.spSize[s] = hot ? 0.07 : 0.06 + this.rng() * 0.04;
        // phấn nguội (cộng chồng vẫn dưới trần HDR), tia vàng mỗi cánh nóng hơn
        this.spHeat[s] = hot ? 0.7 : 0.3 + this.rng() * 0.25;
        this.spMode[s] = SPARK_BALLISTIC;
        this.spJade[s] = hot ? 0 : PLUM.jade;
      }
    }
  }

  /** Nhịp sau của hoa mai (#C14): vài hạt phấn ngọc rụng từ đầu một cánh, văng theo chiều xoay rồi rơi. */
  private plumShed(a: Act): void {
    if (!this.sparks || a.shape.kind !== 'orbit' || a.state !== LIVE) return;
    const sh = a.shape;
    const phi = this.plumPrec(a);
    for (let j = 0; j < this.plumShedN; j++) {
      const i = Math.floor(this.rng() * PLUM.petals) % PLUM.petals;
      const th = a.ang + (i / PLUM.petals) * Math.PI * 2;
      const r0 = plumIn(sh);
      const L = (sh.radius + sh.width - r0) * (0.75 + 0.2 * this.rng());
      const p = this.plumPose(a.hx, a.hy + PLUM.y, a.hz, th, r0, PLUM.open, PLUM.tilt, phi);
      const s = this.spark();
      this.spX[s] = p[0]! + p[3]! * L;
      this.spY[s] = p[1]! + p[4]! * L;
      this.spZ[s] = p[2]! + p[5]! * L;
      const tan = 2 + this.rng() * 1.5;
      this.spVx[s] = Math.cos(th) * tan + Math.sin(th);
      this.spVy[s] = 1 + this.rng() * 0.8;
      this.spVz[s] = -Math.sin(th) * tan + Math.cos(th);
      this.spT[s] = 0;
      this.spLife[s] = 0.45 + this.rng() * 0.15;
      this.spSize[s] = 0.05 + this.rng() * 0.02;
      this.spHeat[s] = 0.3 + this.rng() * 0.15;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = PLUM.jade;
    }
  }

  /**
   * Vết sát đất riêng của hoa mai (#C14), ghi tiếp từ ô `nd`, trả ô kế: gợn mực tròn nở từ chân người ở nhịp trúng đầu (máy yếu bỏ), và ấn hoa mai năm thùy
   * + nhị vàng in đúng chỗ cánh rơi ở Hậu quả (hiện trong 0,25 s, rã nhiễu tới hết).
   */
  private plumDecals(a: Act, nd: number, px: number, pz: number): number {
    if (a.shape.kind !== 'orbit') return nd;
    const sh = a.shape;
    const cap = this.decals.capacity;
    const R1 = sh.radius + sh.width;
    if (!this.low && a.state === LIVE && a.age < PLUM.ripple && nd < cap) {
      const q = a.age / PLUM.ripple;
      const Rr = R1 * (0.2 + 0.95 * (1 - (1 - q) * (1 - q)));
      this.putInner(a, nd++, R1, Rr / R1, AOE_RING, Math.max(0, 1 - 0.45 / Rr), q, a.seed + 0.41, 0.28, 1 - q * 0.5, 0.45, px, pz);
    }
    if (a.state === END && a.t >= PLUM.printAt && nd < cap) {
      const R = R1 + PLUM.drift;
      const q = Math.min(1, (a.t - PLUM.printAt) / 0.25);
      const ep = Math.min(1, Math.max(0, (a.t - PLUM.printErode) / (PLUM.out - PLUM.printErode)));
      this.put(a, nd++, a.hx, a.hz, R, Math.sin(a.ang), Math.cos(a.ang), AOE_PLUM, (plumIn(sh) + PLUM.drift) / R, q, -1, ep, a.seed + 0.77, PLUM.printWash, q, 1);
    }
    return nd;
  }

  /**
   * Năm cánh mai (#C14). Báo trước: nụ khép hiện dần ở ngực (rã ngược) rồi hé, xoay chậm. Sau nhịp trúng: bung trong `PLUM.bloom` giây phủ đúng dải trúng
   * (vượt rồi hồi), đầu cánh chớp giấy trắng, vòng hoa nghiêng xoay quanh người, lõi sáng lại mỗi nhịp. Hậu quả: từng cánh rời vòng (lệch nhịp), trôi ra,
   * lật nhẹ rồi nằm phẳng trên đất, rã thành tàn mực. Góc xoay tích theo giây hình (`d` = 0 lúc khựng: hoa đứng).
   */
  private plumCore(a: Act, cast: boolean, k: number, d: number): void {
    const pt = this.petals;
    if (!pt || a.shape.kind !== 'orbit') return;
    const sh = a.shape;
    const r0 = plumIn(sh);
    const band = sh.radius + sh.width - r0;
    const phi = this.plumPrec(a);
    let rb: number;
    let L: number;
    let beta: number;
    let cy: number;
    let tilt = 0;
    let er = 0;
    let core: number;
    let hot = 0;
    let cup: number = PLUM.cup;
    if (cast) {
      // bị hủy giữa lúc báo trước (gục / hết trận): rã nhiễu + tắt lõi trong `PLUM.abort` giây
      const ab = a.abort < 0 ? 0 : Math.min(1, a.abort / PLUM.abort);
      a.ang += d * PLUM.spin * 0.5;
      cy = PLUM.budY;
      cup = 0.16;
      if (k < PLUM.formAt) {
        const q = k / PLUM.formAt;
        const eo = 1 - (1 - q) * (1 - q) * (1 - q);
        rb = PLUM.budR;
        L = PLUM.budL * band * (0.6 + 0.4 * eo);
        beta = PLUM.bud;
        er = Math.max(1 - eo, ab);
        core = (0.3 + 0.4 * q) * (1 - ab);
      } else {
        const q = (k - PLUM.formAt) / (1 - PLUM.formAt);
        const q2 = q * q;
        rb = PLUM.budR + (PLUM.ajarR - PLUM.budR) * q2;
        L = PLUM.budL * band * (1 + 0.25 * q);
        beta = PLUM.bud + (PLUM.ajar - PLUM.bud) * q2;
        er = ab;
        core = (0.7 + 0.3 * q) * (1 - ab);
      }
    } else {
      const qb = Math.min(1, a.age / PLUM.bloom);
      const eo = 1 - (1 - qb) * (1 - qb) * (1 - qb);
      rb = PLUM.ajarR + (r0 - PLUM.ajarR) * eo;
      L = (PLUM.budL * band * 1.25 + (band - PLUM.budL * band * 1.25) * eo) * (1 + (PLUM.over - 1) * Math.sin(Math.PI * qb));
      beta = PLUM.ajar + (PLUM.open - PLUM.ajar) * eo;
      cy = PLUM.budY + (PLUM.y - PLUM.budY) * eo;
      tilt = PLUM.tilt * eo;
      hot = a.age < PLUM.flash ? (1 - a.age / PLUM.flash) * (1 - a.age / PLUM.flash) : 0;
      const pulse = a.w >= 0 ? Math.exp(-a.w / PLUM.pulse) : 0;
      core = Math.min(1, 0.7 + 0.3 * pulse);
      if (a.state === LIVE) a.ang += d * PLUM.spin * (1 + 0.3 * pulse);
    }
    const end = a.state === END;
    // hết chỗ thì bỏ cả đóa (không vẽ đóa thiếu cánh)
    const room = this.np + PLUM.petals <= pt.capacity;
    for (let i = 0; i < PLUM.petals && room; i++) {
      const th = a.ang + (i / PLUM.petals) * Math.PI * 2;
      let prb = rb;
      let pbeta = beta;
      let ptilt = tilt;
      let pcy = cy;
      let pcup = cup;
      let per = er;
      let pcore = core;
      if (end) {
        // cánh rời vòng lệch nhịp: trôi ra, lật nhẹ (đập theo nhịp riêng), rơi nhanh dần và nằm phẳng sát đất; rã thành tàn mực
        const tq = Math.max(0, a.t - i * PLUM.stagger);
        const q = Math.min(1, tq / PLUM.fall);
        const qs = q * q * (3 - 2 * q);
        prb = rb + PLUM.drift * qs;
        ptilt = tilt * (1 - qs);
        pbeta = beta * (1 - qs) + Math.sin(tq * 11 + i * 1.9) * 0.45 * (1 - q);
        pcy = cy + (0.05 - cy) * q * q;
        pcup = cup * (1 - qs) + 0.02 * qs;
        per = Math.min(1, Math.max(0, (a.t - PLUM.erodeAt - i * 0.03) / PLUM.erode));
        pcore = core * Math.max(0, 1 - a.t / 0.5);
      }
      const p = this.plumPose(a.hx, a.hy + pcy, a.hz, th, prb, pbeta, ptilt, phi);
      pt.set(
        this.np++,
        p[0]!,
        p[1]!,
        p[2]!,
        L,
        p[3]!,
        p[4]!,
        p[5]!,
        pcup,
        p[6]!,
        p[7]!,
        p[8]!,
        PLUM.curl,
        1 - 0.3 * per,
        per,
        a.seed + i * 0.19,
        pcore,
        hot,
        PLUM.jade,
      );
    }
  }

  /**
   * Tia vàng của vương miện kiếm (#C28) ở một nhịp trúng: nhịp đầu (`all`, khung Giữ) mỗi kiếm tóe `crownBurstN` tia; nhịp sau `crownCutN` kiếm ngẫu nhiên
   * tóe một tia ở mũi (chỗ vòng cắt qua bầy). Tia bật theo chiều xoay + ra ngoài + lên, rơi theo trọng lực.
   */
  private crownSparks(a: Act, all: boolean): void {
    const sh = a.shape;
    if (!this.sparks || sh.kind !== 'orbit' || a.state !== LIVE) return;
    const n = sh.swords;
    const sg = sh.spin < 0 ? -1 : 1;
    const m = all ? n * this.crownBurstN : this.crownCutN;
    for (let j = 0; j < m; j++) {
      const i = all ? Math.floor(j / this.crownBurstN) : Math.floor(this.rng() * n) % n;
      const th = a.ang + (i / n) * Math.PI * 2;
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      const tx = oz * sg;
      const tz = -ox * sg;
      // mũi kiếm: tâm trên quỹ đạo + nửa thân theo tiếp tuyến
      const s = this.spark();
      this.spX[s] = a.hx + ox * sh.radius + tx * CROWN.len * 0.5;
      this.spY[s] = a.hy + CROWN.y;
      this.spZ[s] = a.hz + oz * sh.radius + tz * CROWN.len * 0.5;
      const tan = (all ? 4 : 3) + this.rng() * 3;
      const out = 1.5 + this.rng() * 2;
      this.spVx[s] = tx * tan + ox * out;
      this.spVy[s] = 1.2 + this.rng() * 2;
      this.spVz[s] = tz * tan + oz * out;
      this.spT[s] = 0;
      this.spLife[s] = (all ? 0.3 : 0.2) + this.rng() * 0.12;
      this.spSize[s] = 0.05 + this.rng() * 0.03;
      // tia đầu của mỗi kiếm lúc vòng khép nóng hơn (giấy trắng); tia nhịp sau vàng cổ, cộng chồng vẫn dưới trần HDR
      this.spHeat[s] = all && j % this.crownBurstN === 0 ? 0.75 : 0.4 + this.rng() * 0.2;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = 0;
    }
  }

  /** Hậu quả của vương miện kiếm (#C28), lúc vào pha tan: mỗi kiếm một vệt tia vàng vút ra ngoài theo hướng kiếm bay (máy yếu bỏ). */
  private crownRelease(a: Act): void {
    const sh = a.shape;
    if (!this.sparks || sh.kind !== 'orbit') return;
    const n = sh.swords;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < this.crownReleaseN; j++) {
        const th = a.ang + (i / n) * Math.PI * 2;
        const ox = Math.sin(th);
        const oz = Math.cos(th);
        const s = this.spark();
        this.spX[s] = a.hx + ox * sh.radius;
        this.spY[s] = a.hy + CROWN.y;
        this.spZ[s] = a.hz + oz * sh.radius;
        const out = 8 + this.rng() * 3;
        this.spVx[s] = ox * out;
        this.spVy[s] = 1 + this.rng();
        this.spVz[s] = oz * out;
        this.spT[s] = 0;
        this.spLife[s] = 0.28 + this.rng() * 0.1;
        this.spSize[s] = 0.06;
        this.spHeat[s] = 0.6;
        this.spMode[s] = SPARK_BALLISTIC;
        this.spJade[s] = 0;
      }
    }
  }

  /**
   * Vương miện kiếm ngang (#C28): bảy kiếm (lưới lưỡi kiếm, ghi từ ô `nb`, trả ô kế) + bảy vệt lụa vàng nằm ngang (`AoeRibbons`, đủ bảy hoặc không vẽ:
   * vòng thiếu vệt đọc như hỏng) + lõi khí ở ngực lúc Chuẩn bị (`AoeSparks`). Góc xoay tích theo giây hình (`d` = 0 lúc khựng: vương miện đứng) và chốt lại
   * theo góc của mô phỏng ở mỗi nhịp trúng.
   */
  private crownCore(a: Act, cast: boolean, k: number, e: number, d: number, px: number, pz: number, gy: number, nb: number): number {
    const sh = a.shape;
    if (sh.kind !== 'orbit') return nb;
    const bl = this.blades;
    const rb = this.ribbons;
    const n = sh.swords;
    const sg = sh.spin < 0 ? -1 : 1;
    const end = a.state === END;
    // tâm bám người tới lúc tan; Hậu quả bay ra / rã tại chỗ
    const cx = end ? a.hx : px;
    const cz = end ? a.hz : pz;
    const y0 = end ? a.hy : gy;
    const ab = cast && a.abort >= 0 ? Math.min(1, a.abort / CROWN.abort) : 0;
    let base: number;
    if (cast) {
      // lúc báo trước vòng đã xoay ở nửa tốc độ, đặt pha sao cho tới nhịp đầu đúng góc mô phỏng (bước nhảy tốc độ nằm trong khung khựng)
      base = a.ang - sh.spin * (a.wait - a.t) * 0.5;
    } else {
      // Hậu quả: xoay chậm dần tới đứng
      a.ang += sh.spin * d * (end ? (1 - e) * (1 - e) : 1);
      base = a.ang;
    }
    const pulse = !cast && !end && a.w >= 0 ? Math.exp(-a.w / CROWN.pulse) : 0;
    const L = CROWN.len;
    for (let i = 0; i < n && nb < bl.capacity; i++) {
      const th = base + (i / n) * Math.PI * 2;
      const ox = Math.sin(th);
      const oz = Math.cos(th);
      // tiếp tuyến theo chiều xoay (mũi kiếm đi trước)
      const tx = oz * sg;
      const tz = -ox * sg;
      let r: number = sh.radius;
      let y: number = CROWN.y;
      let ax = tx;
      let ay = 0;
      let az = tz;
      let alpha = 1;
      let dis = 0;
      if (cast) {
        // rút kiếm: kiếm i bắt đầu muộn hơn i·stagger, mũi hướng ra ngoài hơi chếch lên, trượt từ ngực ra quỹ đạo, hạ xuống hông, xoay về tiếp tuyến
        const q = Math.min(1, Math.max(0, (k - i * CROWN.stagger) / Math.max(0.2, 1 - (n - 1) * CROWN.stagger)));
        const eo = 1 - (1 - q) * (1 - q) * (1 - q);
        r = CROWN.from + (sh.radius - CROWN.from) * eo;
        y = CHEST.y + (CROWN.y - CHEST.y) * eo;
        const tw = Math.min(1, Math.max(0, (q - 0.35) / 0.65));
        const tq = tw * tw * (3 - 2 * tw);
        ax = ox * (1 - tq) + tx * tq;
        ay = 0.35 * (1 - tq);
        az = oz * (1 - tq) + tz * tq;
        const l = Math.hypot(ax, ay, az) || 1;
        ax /= l;
        ay /= l;
        az /= l;
        alpha = Math.min(1, q * 4);
        // hiện bằng rã ngược (không bật cứng); bị hủy thì rã lại
        dis = Math.max(ab, 1 - Math.min(1, q * 2.2));
      } else if (end) {
        // bay ra: quay mũi ra ngoài, vút đi nhanh dần, nhấc lên, rã nhiễu
        r = sh.radius + CROWN.fly * e * e;
        y = CROWN.y + CROWN.rise * e;
        const tw = Math.min(1, e * 2.5);
        ax = tx * (1 - tw) + ox * tw;
        az = tz * (1 - tw) + oz * tw;
        const l = Math.hypot(ax, az) || 1;
        ax /= l;
        az /= l;
        dis = Math.min(1, Math.max(0, (e - 0.2) / 0.8));
        alpha = 1 - e * e;
      }
      // tâm thân kiếm trên quỹ đạo (`glow` 1 = mép vàng dày; ≥ 1,5 là mã lưỡi trăng nên không cộng nhịp vào đây: nhịp sáng ở lõi vòng lụa)
      bl.set(nb++, cx + ox * r - ax * L * 0.5, y0 + y - ay * L * 0.5, cz + oz * r - az * L * 0.5, L, ax, ay, az, CROWN.width, alpha, dis, a.seed + i * 0.13, 1);
    }
    // ô đã giữ cho vương miện này được trả lại (dù vẽ hay không)
    this.ribRes = Math.max(0, this.ribRes - n);
    if (rb && this.nr + this.ribRes + n <= rb.capacity) {
      // bảy vệt lụa: đầu nét (u = 1) ngay dưới tâm kiếm `th`, thân kéo ngược chiều xoay dài `arc` lần khoảng cách hai kiếm
      // máy yếu chồng đuôi ít hơn (đỡ tô điểm ảnh hai lượt), vẫn liền vòng
      const half = (Math.PI / n) * (this.low ? CROWN.arcLow : CROWN.arc);
      let tail = 1;
      let R: number = sh.radius;
      let erode = ab;
      let core: number;
      let ink: number = CROWN.ink;
      let sink = 0;
      let bleed = 0;
      let silk: number = CROWN.silk;
      let on = true;
      if (cast) {
        const q = Math.min(1, Math.max(0, (k - CROWN.trailAt) / (1 - CROWN.trailAt)));
        on = q > 0;
        tail = Math.max(0.03, q);
        core = (0.4 + 0.4 * q) * (1 - ab);
        ink = CROWN.ink * (0.5 + 0.5 * q);
      } else if (end) {
        // tháo vòng: giãn ra, mỗi vệt co về đầu (đứt thành vệt rời), chùng xuống, loang và rã; lõi tắt trước mực
        R = sh.radius * (1 + CROWN.spread * e);
        tail = 1 - CROWN.unravel * e;
        erode = Math.min(1, e * 1.15);
        core = CROWN.core * (1 - e) * (1 - e);
        ink = CROWN.ink * (1 - 0.3 * e);
        sink = -CROWN.droop * e * e;
        bleed = e;
        // vệt đứt về lại mực trước khi rã (lụa tan thành mực, không thành mảnh vàng phẳng)
        silk = CROWN.silk * (1 - e) * (1 - e);
      } else {
        // khung Giữ: vòng khép đủ, lõi chớp; mỗi nhịp sau lõi sáng lại
        core = a.age < CROWN.flash ? 1 : Math.min(1, CROWN.core + (1 - CROWN.core) * pulse);
        // máy yếu (#C37): ngoài khung chớp lõi chỉ sáng theo nhịp rồi tắt mềm về 0 (lõi 0 → bản thể co về một điểm, bớt ~23 m² tô cộng phần lớn thời gian)
        if (this.low && a.age >= CROWN.flash) core = Math.max(0, (pulse - CROWN.lowPulse) / (1 - CROWN.lowPulse));
      }
      for (let i = 0; i < n && on; i++) {
        const th = base + (i / n) * Math.PI * 2;
        rb.set(
          this.nr++,
          cx,
          y0,
          cz,
          R,
          th - half * sg,
          half,
          a.seed + i * 0.11,
          sg,
          1,
          tail,
          erode,
          ink,
          CROWN.rIn,
          CROWN.rOut,
          CROWN.y - CROWN.tilt,
          CROWN.y + CROWN.tilt,
          core,
          sink,
          bleed,
          0,
          0,
          0,
          0,
          silk,
        );
      }
    }
    // lõi khí ở ngực lúc Chuẩn bị: lớn và nóng dần (kiếm được rút ra từ đây); bị hủy thì tắt theo
    const sp = this.sparks;
    if (cast && sp && this.ns < sp.capacity && ab < 1) {
      const s = (1 - ab) * (0.3 + 0.5 * k);
      sp.set(this.ns++, cx + a.dx * CHEST.fwd * 0.5, y0 + CHEST.y, cz + a.dz * CHEST.fwd * 0.5, 0.1 + 0.16 * k * k, 0, 0, 0, 0, s, 0.25 + 0.55 * k, 1);
    }
    return nb;
  }

  /**
   * Tấn công của lưỡi trăng đứng (#C17), mỗi lưỡi lúc rời gốc: tia vàng bật về trước ở gốc + tia dọc đường dưới hai sừng (trễ đúng lúc lưỡi đi qua theo tốc
   * độ mô phỏng), bắn ngang ra ngoài + lên, hơi ngược hướng bay.
   */
  private moonLaunch(a: Act, i: number): void {
    const sh = a.shape;
    if (!this.sparks || sh.kind !== 'line') return;
    const g = this.hooks.ground;
    const dx = a.dx;
    const dz = a.dz;
    // ngang (vuông góc hướng bay)
    const sx = dz;
    const sz = -dx;
    const span = moonR(sh.half) * MOON.rOut * Math.sin(MOON.half);
    const x0 = a.wx[Math.min(i, CRESCENT.max - 1)] ?? a.x;
    const z0 = a.wz[Math.min(i, CRESCENT.max - 1)] ?? a.z;
    const gy0 = g ? g(x0, z0) : this.gy;
    for (let j = 0; j < this.moonLaunchN; j++) {
      const s = this.spark();
      const side = this.rng() * 2 - 1;
      this.spX[s] = x0 + dx * 0.6 + sx * side * 0.8;
      this.spY[s] = gy0 + 0.5 + this.rng() * 0.8;
      this.spZ[s] = z0 + dz * 0.6 + sz * side * 0.8;
      const fwd = 7 + this.rng() * 5;
      this.spVx[s] = dx * fwd + sx * side * 3;
      this.spVy[s] = 1 + this.rng() * 2;
      this.spVz[s] = dz * fwd + sz * side * 3;
      this.spT[s] = -this.rng() * 0.02;
      this.spLife[s] = 0.22 + this.rng() * 0.15;
      this.spSize[s] = 0.05 + this.rng() * 0.04;
      this.spHeat[s] = 0.5 + this.rng() * 0.3;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = 0;
    }
    for (let j = 0; j < this.moonPathN; j++) {
      const s = this.spark();
      const dist = (sh.len * (j + this.rng())) / this.moonPathN;
      const hs = j & 1 ? 1 : -1;
      const x = x0 + dx * dist + sx * hs * span * 0.95;
      const z = z0 + dz * dist + sz * hs * span * 0.95;
      this.spX[s] = x;
      this.spY[s] = (g ? g(x, z) : this.gy) + 0.12;
      this.spZ[s] = z;
      const out = 2 + this.rng() * 2.5;
      const back = 1.5 + this.rng() * 2;
      this.spVx[s] = sx * hs * out - dx * back;
      this.spVy[s] = 2.5 + this.rng() * 2.5;
      this.spVz[s] = sz * hs * out - dz * back;
      // chờ tới lúc sừng đi qua (mép trước của lưỡi đi `speed` m/s từ gốc)
      this.spT[s] = -dist / sh.speed;
      this.spLife[s] = 0.25 + this.rng() * 0.15;
      this.spSize[s] = 0.05 + this.rng() * 0.03;
      this.spHeat[s] = 0.35 + this.rng() * 0.3;
      this.spMode[s] = SPARK_BALLISTIC;
      this.spJade[s] = 0;
    }
  }

  /**
   * Ba trăng đứng nối đuôi (#C17); ghi dải lụa dựng đứng, trả ô lưỡi kế (rãnh mực đi chung lưới lưỡi kiếm). Báo trước: một lưỡi nhỏ trồi lên từ đất trước
   * người (rã ngược, lõi nóng dần). Sau mỗi nhịp: lưỡi bay đúng quãng mô phỏng (tuổi × tốc độ, kẹp tầm), phình + đầu nét chớp lúc rời gốc, bóng lưu vàng
   * trễ phía sau; tới cuối tầm thì dừng, lún và rã. Rãnh mực theo lưỡi xa nhất, rã ở pha tan. Giây hình `d` = 0 lúc khựng: lưỡi đứng.
   */
  private moonCore(a: Act, cast: boolean, k: number, d: number, px: number, pz: number, gy: number, nb: number): number {
    const rb = this.ribbons;
    const sh = a.shape;
    if (!rb || sh.kind !== 'line') return nb;
    const g = this.hooks.ground;
    const th0 = Math.atan2(a.dx, a.dz);
    const R = moonR(sh.half);
    const fwd = moonFwd(sh.half);
    if (cast) {
      if (this.nr + this.ribRes >= rb.capacity) return nb;
      const ab = a.abort < 0 ? 0 : Math.min(1, a.abort / MOON.abort);
      const eo = 1 - (1 - k) * (1 - k) * (1 - k);
      const x = px + a.dx * fwd;
      const z = pz + a.dz * fwd;
      const er = Math.max(1 - eo, ab);
      const Rn = R * (MOON.form.scale + (1 - MOON.form.scale) * eo);
      rb.set(
        this.nr++,
        x,
        (g ? g(x, z) : gy) + MOON.y - MOON.form.sink * (1 - eo),
        z,
        Rn,
        th0,
        MOON.half,
        a.seed,
        1,
        1,
        MOON.tail,
        er,
        (0.55 + 0.45 * k) * (1 - 0.5 * ab),
        MOON.rIn,
        MOON.rOut,
        // vát lưỡi (m) theo cỡ: lưỡi nhỏ lúc trồi lên không có mép trong lùi ra sau lưng người chơi
        MOON.yIn * (Rn / MOON.R),
        MOON.yOut,
        (0.25 + 0.6 * k * k) * (1 - ab),
        0,
        er,
        MOON.back,
        0,
        0,
        1,
      );
      return nb;
    }
    const T = sh.len / sh.speed;
    // lượt 1: lưỡi chính (ưu tiên khi bồn dải lụa đầy: bóng lưu chỉ ghi ở lượt 2)
    for (let i = 0; i < CRESCENT.max && i < a.waves; i++) {
      let t = a.wt[i]!;
      if (t < 0) continue;
      t += d;
      if (t > T + MOON.end) {
        a.wt[i] = -1;
        continue;
      }
      a.wt[i] = t;
      const dist = moonAt(sh, fwd, t);
      if (dist > a.gl) a.gl = dist;
      if (this.nr + this.ribRes >= rb.capacity) continue;
      const q = t > T ? (t - T) / MOON.end : 0;
      const hot = t < MOON.flash ? (1 - t / MOON.flash) * (1 - t / MOON.flash) : 0;
      const cx = a.wx[i]! + a.dx * dist;
      const cz = a.wz[i]! + a.dz * dist;
      const Rn = R * (1 + MOON.pop * hot);
      rb.set(
        this.nr++,
        cx,
        (g ? g(cx, cz) : gy) + MOON.y,
        cz,
        Rn,
        th0,
        MOON.half,
        a.seed + i * 0.21,
        // ba lưỡi đổi chiều nét xen kẽ (đầu nóng ở sừng trái / phải)
        i & 1 ? -1 : 1,
        1,
        MOON.tail,
        q,
        1 - 0.3 * q,
        MOON.rIn,
        MOON.rOut,
        MOON.yIn * (Rn / MOON.R),
        MOON.yOut,
        Math.min(1, 0.85 + 0.5 * hot) * (1 - q) * (1 - q),
        -MOON.endSink * q * q,
        q,
        MOON.back,
        0,
        0,
        1,
      );
    }
    // lượt 2: bóng lưu vàng = cùng lưỡi ở quãng trễ `lag` giây, chỉ vàng cộng + chút mực, mép tưa; dồn về lưỡi khi lưỡi dừng cuối tầm thì tắt. Lõi bóng
    // lưu tắt trong lúc lưỡi đang chớp (đầu nét giấy trắng của lưỡi không cộng chồng thêm lõi)
    const ng = this.low ? 1 : MOON.ghosts.length;
    for (let i = 0; i < CRESCENT.max && i < a.waves; i++) {
      const t = a.wt[i]!;
      if (t < 0) continue;
      const dist = moonAt(sh, fwd, t);
      const q = t > T ? (t - T) / MOON.end : 0;
      const cool = t < MOON.flash ? 1 - (1 - t / MOON.flash) * (1 - t / MOON.flash) : 1;
      for (let j = 0; j < ng && this.nr + this.ribRes < rb.capacity; j++) {
        const G = MOON.ghosts[j]!;
        const tg = t - G.lag;
        if (tg <= 0) continue;
        const dg = moonAt(sh, fwd, tg);
        if (dist - dg < 0.15) continue;
        const gx = a.wx[i]! + a.dx * dg;
        const gz = a.wz[i]! + a.dz * dg;
        const f = Math.min(1, (dist - dg) / 0.6) * (1 - q);
        const Rn = R * G.scale;
        rb.set(
          this.nr++,
          gx,
          (g ? g(gx, gz) : gy) + MOON.y,
          gz,
          Rn,
          th0,
          MOON.half,
          a.seed + i * 0.21,
          i & 1 ? -1 : 1,
          1,
          MOON.tail,
          0.15 + 0.25 * j,
          G.ink * f,
          MOON.rIn,
          MOON.rOut,
          MOON.yIn * (Rn / MOON.R),
          MOON.yOut,
          G.core * f * cool,
          0,
          0.3,
          MOON.back,
          0,
          0,
          1,
        );
      }
    }
    // rãnh mực: nét mực thon (đầu đậm ở phía lưỡi xa nhất, đuôi nhạt ở gốc) sát đất theo dải, rã ở pha tan
    if (a.waves > 0 && a.gl > 0.3 && nb < this.blades.capacity) {
      const ox = a.wx[0]!;
      const oz = a.wz[0]!;
      const x1 = ox + a.dx * a.gl;
      const z1 = oz + a.dz * a.gl;
      const y0 = (g ? g(ox, oz) : gy) + MOON.groove.lift;
      const y1 = (g ? g(x1, z1) : gy) + MOON.groove.lift;
      const vx = x1 - ox;
      const vy = y1 - y0;
      const vz = z1 - oz;
      const L = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const dis = a.state === END ? Math.min(1, a.t / MOON.out) : 0;
      this.blades.set(nb++, ox, y0, oz, L, vx / L, vy / L, vz / L, MOON.groove.w * (R / MOON.R), MOON.groove.a, dis, a.seed + 0.77, BLADE_STREAK);
    }
    return nb;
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
    if (!rb || this.nr + this.ribRes >= rb.capacity) return;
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
      if (cast || this.nr + this.ribRes >= rb.capacity) return;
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
