// Thủy Mặc: NHÌN XUYÊN Ải Chủ che người chơi (polish #C38). Ải Chủ to (Hàn Giao, Địa Mạch Long…) đứng giữa camera và người chơi thì che hẳn nhân
// vật: không biết mình đứng đâu, né vạch báo bằng đoán. Lớp này "đốt thủng" phần thân boss nằm TRƯỚC người chơi trong một vòng tròn trên màn hình
// quanh ngực người chơi, như mực ăn thủng giấy: mép lỗ rách theo nhiễu bám thân (không cắt tròn phẳng), viền mực cháy + sợi kim tuyến mảnh ngay mép.
// - Chỉ phần thân gần camera hơn người chơi ít nhất `TM_SEE_NEAR[0]` m mới bị ăn (boss đứng sau / ngang người chơi không đổi).
// - `Discard` (bỏ điểm ảnh, trong `outputNode`) chỉ chạy ở lượt vẽ chính: lượt bóng dùng material bóng riêng (`scene.overrideMaterial`) nên bóng của boss nguyên vẹn;
//   lượt vẽ chính là MỘT pass MRT (màu + độ sâu chung) nên độ sâu khớp với màu (sương/hậu kỳ không thấy "boss ma").
// - Vạch báo của boss là mesh riêng, không bị ăn (màu vạch báo không đổi). Không đỏ/cam, không cộng sáng HDR.
// - Uniform toàn cục (người chơi + độ mạnh, hệ số bán kính) do sân khấu chơi tay ghi mỗi khung (`tmSeeThroughSet`), không cấp phát; nơi khác
//   (Tháp, Luận Đạo, phát lại, `?style=goc`) độ mạnh 0 nên không đổi gì. Không thêm draw call.
// - Ải Chủ đang GỒNG đòn (#C41: vạch báo đặc chiêu / vung đòn thường) thì vòng thu còn `TM_SEE_WIND` × bán kính trong `TM_SEE_WIND_EASE` giây:
//   đầu / vuốt đang báo đòn trên thân không bị lỗ ăn mất, người chơi vẫn thấy ngực mình.
// - Tinh anh Biển Quái (#C73) dùng cùng lớp với kênh uniform riêng `'elite'` (vòng `TM_SEE_ELITE_R` nhỏ hơn, do `HordeLayer` ghi, co lại lúc tinh anh
//   gồng đặc chiêu); Ải Chủ giữ kênh `'boss'`.
import * as THREE from 'three/webgpu';
import { cameraProjectionMatrix, cameraViewMatrix, color, Discard, float, Fn, If, mix, mx_noise_float, output, positionLocal, positionView, smoothstep, uniform, vec2, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { THUYMAC } from './env';

/** Bán kính vòng nhìn xuyên (m, đo ở độ sâu của người chơi): đủ ôm thân + vòng chân người chơi từ camera chơi tay. */
export const TM_SEE_R = 1.35;
/** Phần thân cách người chơi về phía camera bao nhiêu (m) thì bắt đầu / ăn hết: thân áp sát người chơi (vuốt, đầu rồng đang cắn) vẫn hiện. */
export const TM_SEE_NEAR: readonly [number, number] = [0.3, 1.0];
/** Vòng trong (tỉ lệ bán kính) ăn hết; từ đó ra mép ăn dần theo nhiễu. */
export const TM_SEE_CORE = 0.5;
/** Ngưỡng ăn = `TM_SEE_THR[0] + TM_SEE_THR[1] × nhiễu`: phần thân có mức ăn vượt ngưỡng bị bỏ; nhiễu bám thân làm mép rách như giấy cháy mực. */
export const TM_SEE_THR: readonly [number, number] = [0.15, 0.7];
/** Khuếch biên độ nhiễu mép lỗ (Perlin dồn quanh 0). */
export const TM_SEE_NOISE_GAIN = 2.2;
/** Viền mực cháy quanh lỗ (độ rộng theo mức ăn, độ phủ mực) và sợi kim tuyến mảnh sát mép (độ mạnh, không HDR). */
export const TM_SEE_RIM_W = 0.14;
export const TM_SEE_RIM_INK = 0.75;
export const TM_SEE_GOLD = 0.45;
/** Thời gian (giây) vòng nhìn xuyên hiện / tắt khi có / hết Ải Chủ: không bật tắt giật. */
export const TM_SEE_FADE = 0.3;

/** Hệ số bán kính vòng lúc Ải Chủ gồng đòn (#C41) và thời gian (giây) co / giãn giữa 1 và hệ số đó (làm mượt smoothstep). */
export const TM_SEE_WIND = 0.6;
export const TM_SEE_WIND_EASE = 0.15;

/** Khóa trên `material.userData`: material đã gắn lớp nhìn xuyên. */
export const TM_SEE_PATCHED = 'tmSeeThrough';

/**
 * Tinh anh Biển Quái (#C73): kênh riêng, vòng nhỏ hơn. Camera Biển Quái lùi xa (26 m, nghiêng 57°) nên dáng người chơi trên màn hình chỉ cao ~1 m
 * (đo ở độ sâu người chơi) quanh điểm giữa thân: vòng `TM_SEE_ELITE_R` ôm vừa thân + vòng chân, thân tinh anh ngoài vòng (đầu, đuôi, vuốt đang vung)
 * vẫn đọc được. Ải Chủ giữ kênh mặc định `TM_SEE_R`. Hai kênh độc lập: Ải Chủ và tinh anh cùng sân không giành uniform của nhau.
 */
export const TM_SEE_ELITE_R = 0.85;

/** Kênh nhìn xuyên: uniform vị trí người chơi + độ mạnh, hệ số bán kính, bán kính gốc (m). */
interface SeeChannel {
  /** xyz = điểm ngực người chơi (thế giới), w = độ mạnh 0..1. */
  readonly target: ReturnType<typeof uniform<THREE.Vector4>>;
  /** Hệ số bán kính vòng (1 = bán kính gốc; `TM_SEE_WIND` lúc gồng đòn). */
  readonly radMul: ReturnType<typeof uniform<number>>;
  readonly r: number;
}

export type TmSeeChannel = 'boss' | 'elite';

const channel = (r: number): SeeChannel => ({ target: uniform(new THREE.Vector4(0, 0, 0, 0)), radMul: uniform(1), r });
const CHANNELS: Record<TmSeeChannel, SeeChannel> = { boss: channel(TM_SEE_R), elite: channel(TM_SEE_ELITE_R) };

/** Ghi vị trí người chơi + độ mạnh + hệ số bán kính (gọi mỗi khung từ sân khấu chơi tay; không cấp phát). `w` = 0 tắt hẳn. */
export function tmSeeThroughSet(x: number, y: number, z: number, w: number, rMul = 1, ch: TmSeeChannel = 'boss'): void {
  const c = CHANNELS[ch];
  (c.target.value as THREE.Vector4).set(x, y, z, w);
  c.radMul.value = rMul;
}

/** Hệ số bán kính hiện tại (để kiểm / công cụ đo). */
export function tmSeeThroughRadius(ch: TmSeeChannel = 'boss'): number {
  return CHANNELS[ch].radMul.value as number;
}

/** Bước pha co vòng `u` 0..1 về đích `wind` (Ải Chủ đang gồng đòn = 1) trong `TM_SEE_WIND_EASE` giây (hàm thuần). */
export function tmSeeWindStep(u: number, wind: boolean, dt: number): number {
  const k = dt / TM_SEE_WIND_EASE;
  return wind ? Math.min(1, u + k) : Math.max(0, u - k);
}

/** Pha co `u` 0..1 → hệ số bán kính (1 → `TM_SEE_WIND`, smoothstep: vào / ra êm, không giật). */
export function tmSeeWindMul(u: number): number {
  const t = Math.min(1, Math.max(0, u));
  return 1 - (1 - TM_SEE_WIND) * t * t * (3 - 2 * t);
}

/** Độ mạnh hiện tại (để kiểm / công cụ đo). */
export function tmSeeThroughLevel(ch: TmSeeChannel = 'boss'): number {
  return (CHANNELS[ch].target.value as THREE.Vector4).w;
}

/** Bước làm mượt độ mạnh về đích `want` (0/1) trong `TM_SEE_FADE` giây (hàm thuần). */
export function tmSeeThroughStep(cur: number, want: number, dt: number): number {
  const k = dt / TM_SEE_FADE;
  return want > cur ? Math.min(want, cur + k) : Math.max(want, cur - k);
}

/** Mức ăn 0..1 của một điểm (bản JS khớp shader, để kiểm): `q` = khoảng cách tới tâm / bán kính trên màn hình, `ahead` = m trước người chơi. */
export function tmSeeCut(q: number, ahead: number, w: number): number {
  const ss = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return (1 - ss(TM_SEE_CORE, 1, q)) * ss(TM_SEE_NEAR[0], TM_SEE_NEAR[1], ahead) * w;
}

/**
 * Gắn lớp nhìn xuyên vào material của Ải Chủ (gọi một lần lúc dựng, SAU `tmBossReadable`/`tmHurtInk`: bọc `outputNode` đã có). `height` = chiều
 * cao thân theo đơn vị model (hạt nhiễu mép lỗ cùng cỡ bất kể asset). Material trong suốt (`ghost`) không gắn. `ch` = kênh uniform (Ải Chủ mặc
 * định; tinh anh Biển Quái `'elite'`, vòng nhỏ). Material đã gắn (kênh nào cũng vậy) thì giữ nguyên: một material chỉ một lớp nhìn xuyên.
 */
export function tmSeeThrough<M extends THREE.NodeMaterial>(m: M, height = 1, ch: TmSeeChannel = 'boss'): M {
  if (m.userData[TM_SEE_PATCHED] || m.transparent) return m;
  const { target, radMul, r: baseR } = CHANNELS[ch];
  const freq = 12 / Math.max(0.05, height);
  const src = (m.outputNode as Node | null) ?? output;
  // Mọi thứ trong MỘT hàm bọc `outputNode` (cuối shader màu): tính mức ăn / ngưỡng, bỏ điểm ảnh (`Discard`) khi vượt ngưỡng, không thì tô viền.
  // Hai nhánh theo uniform / vùng liền: độ mạnh 0 (Tháp, Luận Đạo, phát lại, không có Ải Chủ) bỏ cả phép chiếu lẫn nhiễu; ngoài vòng / sau
  // người chơi bỏ nhiễu. (#C38 ghi rằng đặt vào `maskNode` + `If` lồng thì lỗ không hiện; điều đó CHƯA được kiểm chứng (không có ảnh / bản
  // tái hiện), chỉ là lý do đã chọn `outputNode`. Đừng coi là hạn chế đã xác nhận của three.)
  // Công thức mức ăn khớp `tmSeeCut` (bản JS để kiểm): sửa một bên thì sửa cả bên kia.
  const see = Fn(([base]: [Node]) => {
    const b = base as ReturnType<typeof vec4>;
    const col = b.rgb.toVar();
    If(target.w.greaterThan(0), () => {
      // Chiếu người chơi + hai điểm lệch bán kính (ngang / dọc) bằng camera của lượt vẽ: vòng tròn theo điểm ảnh ở mọi tỉ lệ khung.
      const tV = cameraViewMatrix.mul(vec4(target.xyz, 1)).toVar();
      const tC = cameraProjectionMatrix.mul(tV);
      const tN = tC.xy.div(tC.w).toVar();
      const R = radMul.mul(baseR);
      const rx = cameraProjectionMatrix.mul(tV.add(vec4(R, 0, 0, 0)));
      const ry = cameraProjectionMatrix.mul(tV.add(vec4(0, R, 0, 0)));
      const rad = vec2(rx.x.div(rx.w).sub(tN.x).abs(), ry.y.div(ry.w).sub(tN.y).abs()).max(vec2(1e-4));
      const fC = cameraProjectionMatrix.mul(vec4(positionView, 1));
      const q = fC.xy.div(fC.w).sub(tN).div(rad).length();
      // Thân nằm trước người chơi bao nhiêu mét (dọc trục nhìn; camera nhìn về −z nên gần camera hơn = z lớn hơn).
      const ahead = positionView.z.sub(tV.z);
      const cut = float(1)
        .sub(smoothstep(TM_SEE_CORE, 1, q))
        .mul(smoothstep(TM_SEE_NEAR[0], TM_SEE_NEAR[1], ahead))
        .mul(target.w)
        .toVar();
      If(cut.greaterThan(0.001), () => {
        // Nhiễu bám thân (không gian model): mép lỗ rách theo thớ, đứng yên trên thân khi boss/camera chuyển động. Hai octave: thớ lớn làm lỗ
        // không tròn, thớ nhỏ làm mép xơ như giấy bản cháy. Perlin của MaterialX dồn quanh 0 (độ lệch ~0,25): khuếch `TM_SEE_NOISE_GAIN` lần.
        const pl = positionLocal.mul(freq).toVar();
        const raw = mx_noise_float(pl).mul(0.65).add(mx_noise_float(pl.mul(2.7).add(7.3)).mul(0.35));
        const n = raw.mul(TM_SEE_NOISE_GAIN * 0.5).add(0.5).clamp(0, 1);
        const thr = float(TM_SEE_THR[0]).add(n.mul(TM_SEE_THR[1])).toVar();
        Discard(cut.greaterThanEqual(thr));
        // Gần ngưỡng: mực cháy loang vào; sát ngưỡng: sợi kim tuyến mảnh.
        const near = smoothstep(thr.sub(TM_SEE_RIM_W), thr, cut);
        const gold = smoothstep(thr.sub(0.05), thr.sub(0.01), cut).mul(TM_SEE_GOLD);
        col.assign(mix(col, color(THUYMAC.ink), near.mul(TM_SEE_RIM_INK)).add(color(THUYMAC.gold).mul(gold)));
      });
    });
    return vec4(col, b.a);
  });
  m.outputNode = see(src);
  m.userData[TM_SEE_PATCHED] = true;
  m.userData.tmSeeCh = ch;
  m.needsUpdate = true;
  return m;
}
