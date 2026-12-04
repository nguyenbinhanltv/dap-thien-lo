import * as THREE from 'three/webgpu';
import { type KiemFx, type SwordOpts } from '../../render/vfx/kiemFx';

/**
 * Kịch bản VFX từng chiêu Kiếm tu, port từ `castSkill` của demo "Donghua Cinematic VFX" (`lac-kiem-quyet-v3-thuymac.html`, theme THỦY MẶC `isInk`:
 * mực `#262A29`, bạc xám `#647470`, lõi kim tuyến `#B6A15A`). Chỉ là hình: sát thương, hồi chiêu, tài nguyên (Kiếm Ý/Kiếm Ấn) do server/mô phỏng quyết định;
 * `scheduleSkill` của demo → `fx.after`; `damageEnemy/addKiemY/audioFX` bỏ (game có SFX riêng qua timeline). Không port: sân khấu, trời xoáy, cột sáng khối, đá bay,
 * nhân vật/kẻ địch của demo.
 *
 * MỖI CHIÊU MỘT HÀM (`KiemScript`), đăng ký ở `KIEM_SCRIPTS`: thay/thêm chiêu = sửa hoặc đăng ký một hàm, không đụng engine.
 * Hệ tọa độ demo (tiến +x, ngang z) quy về hướng nhắm: `off(base, dx, dy, dz)` = tiến dx, cao dy, ngang dz.
 */
export type KiemKey =
  | 'basic'
  | 'kiem_khi_tram'
  | 'phi_kiem_truy_hon'
  | 'kiem_anh_bo'
  | 'thien_kiem_vu'
  | 'van_kiem_quy_tong'
  | 'hoanh_kiem_pha_mach'
  | 'kiem_vu_tam_diep'
  | 'kiem_dan_ban_menh'
  | 'nghich_kiem_chuyen_phong'
  | 'phan_anh_kiem_anh'
  | 'thuan_di_tram'
  | 'thien_kiem_hoa_hinh'
  | 'ngu_kiem_tran'
  | 'tran_kiem'
  | 'tran_kiem_tram'
  | 'tran_kiem_vu'
  | 'loi_dinh_nhat_kiem'
  | 'linh_khi_ho_the'
  | 'hoi_nguyen_thuat';

export const KIEM_KEYS: readonly KiemKey[] = [
  'basic',
  'kiem_khi_tram',
  'phi_kiem_truy_hon',
  'kiem_anh_bo',
  'thien_kiem_vu',
  'van_kiem_quy_tong',
  'hoanh_kiem_pha_mach',
  'kiem_vu_tam_diep',
  'kiem_dan_ban_menh',
  'nghich_kiem_chuyen_phong',
  'phan_anh_kiem_anh',
  'thuan_di_tram',
  'thien_kiem_hoa_hinh',
  'ngu_kiem_tran',
  'tran_kiem',
  'tran_kiem_tram',
  'tran_kiem_vu',
  'loi_dinh_nhat_kiem',
  'linh_khi_ho_the',
  'hoi_nguyen_thuat',
];

export interface KiemCtx {
  /** Người ra chiêu (đọc sống: vị trí chân mỗi khung cho dải lụa bám người). */
  actor: { x: number; y: number; z: number };
  /** Tâm vùng chiêu / mục tiêu (chân). */
  tx: number;
  ty: number;
  tz: number;
  /** Số tầng Kiếm Ấn đang có trên mục tiêu (từ trạng thái, 0 nếu không biết): Phi Kiếm Truy Hồn bắn thêm kiếm theo số tầng. */
  marks?: number;
  /** Số Kiếm Ý đang có lúc ra chiêu (từ trạng thái, 0 nếu không biết): Lôi Đình Nhất Kiếm thêm một tia thiên lôi mỗi điểm. */
  kiemY?: number;
  /** Chiêu của chính người xem; của người khác (Luận Đạo) thì phần thêm theo Kiếm Ấn / Kiếm Ý giảm (#C76, như luật hạ bậc FX người khác). */
  mine?: boolean;
  /** Nhịp đánh thường (0,1,2) nếu biết; không thì engine tự đếm. */
  combo?: number;
}

/**
 * Trễ HIỂN THỊ số sát thương (giây replay) sau mốc `hitAt` của mô phỏng, để số và cái chết khớp lúc kiếm chạm thật (quyết định 01/12: chỉ trễ ở replay client,
 * KHÔNG đổi `hitAt`/mô phỏng). Giá trị = thời điểm va chạm của kịch bản trừ `hitAt` của chiêu (`methods.json`).
 */
export const KIEM_HIT_DELAY: Readonly<Record<string, number>> = {
  skl_van_kiem_quy_tong: 1.2,
  skl_thien_kiem_vu: 0.2,
  skl_kiem_khi_tram: 0.1,
  skl_phi_kiem_truy_hon: 0.32,
  skl_kiem_anh_bo: 0.3,
  skl_hoanh_kiem_pha_mach: 0.1,
  skl_kiem_vu_tam_diep: 0.05,
  skl_nghich_kiem_chuyen_phong: 0.1,
  skl_thuan_di_tram: 0.3,
  skl_thien_kiem_hoa_hinh: 0.28,
  skl_tran_kiem: 0.24,
  skl_tran_kiem_tram: 0.22,
  skl_tran_kiem_vu: 0.3,
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Vector nháp cho thân `fx.ticker` (gọi mỗi khung): chỉ dùng cho hàm chép giá trị ngay (`ribbonPush`), không giữ tham chiếu. */
const _tickP = new THREE.Vector3();
/** Phi kiếm con của Kiếm Đan (mỗi giây một lần trong ticker): `sword()` chỉ đọc tùy chọn, dùng chung một đối tượng hằng. */
const KIEM_DAN_CHILD: Readonly<SwordOpts> = { flightDur: 0.24, holdDur: 0.08, scale: 0.65, secondary: true, ribbon: 0.16, sparks: 10, ring: 1.45, ringP: 0.7 };

/** Số định danh theo người ra chiêu (`KiemFx` là singleton; khóa ticker/khe trang trí riêng từng người để hai Kiếm tu cùng ra Kiếm Đan/Phân Anh không đè nhau). */
const actorIds = new WeakMap<object, number>();
let actorSeq = 0;
function actorKey(a: object): string {
  let id = actorIds.get(a);
  if (id === undefined) actorIds.set(a, (id = ++actorSeq));
  return String(id);
}

/** Dựng bộ đổi tọa độ theo hướng nhắm. */
function frame(c: KiemCtx) {
  const ox = c.actor.x;
  const oy = c.actor.y;
  const oz = c.actor.z;
  let fx = c.tx - ox;
  let fz = c.tz - oz;
  const len = Math.hypot(fx, fz) || 1;
  fx /= len;
  fz /= len;
  const lx = fz;
  const lz = -fx;
  const o = (y = 0) => V(ox, oy + y, oz);
  const t = (y = 0) => V(c.tx, c.ty + y, c.tz);
  /** Điểm = gốc + tiến dx + cao dy + ngang dz (hệ demo). */
  const off = (b: THREE.Vector3, dx: number, dy: number, dz: number) => b.clone().add(V(fx * dx + lx * dz, dy, fz * dx + lz * dz));
  const yaw = Math.atan2(fx, fz);
  return { ox, oy, oz, fx, fz, lx, lz, len, o, t, off, yaw, ang: Math.atan2(fz, fx) };
}

/** Bộ đổi tọa độ theo hướng nhắm (xem `frame`). */
export type KiemFrame = ReturnType<typeof frame>;
/** Một kịch bản chiêu: mỗi chiêu MỘT hàm; thay/thêm chiêu = sửa/đăng ký trong `KIEM_SCRIPTS`, không đụng engine. */
export type KiemScript = (fx: KiemFx, c: KiemCtx, F: KiemFrame) => void;

/**
 * Đánh thường, combo 3 nhịp (vòng #52 — 0 draw call thêm, đủ 4 phong cách Long Uyên):
 * - Nhịp 1–2: nhát chém chéo nét cọ ngược chiều + vệt cọ phụ mỏng + 6 tia lửa bắn theo chiều vung + vệt cắt không khí & chớp sao 8 cánh.
 * - Nhịp 3 (kết liễu combo): cổng ấn Bát Quái 3D mini khởi phóng + 2 dải xoáy kép + Long Uyên lao thẳng (`scale 1,48`) → va chạm cắt chữ X 2 tầng + sóng 12 múi + sao 8 cánh & tia lửa.
 */
const basic: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw, fx: dfx, fz: dfz, lx, lz } = F;
  const step = (c.combo ?? fx.comboStep++) % 3;
  const start = off(o(1.15), 1.4, 0, 0);
  if (step < 2) {
    const sign = step === 0 ? 1 : -1;
    fx.slash(start.x, start.y, start.z, yaw, 5.7, 2.15, { tiltZ: 0.36 * sign, dur: 0.28, secondary: step === 1 });
    fx.slash(start.x, start.y + 0.08, start.z, yaw, 4.3, 1.55, { tiltZ: 0.22 * sign, inner: 0.66, dur: 0.22, secondary: step === 0 });
    fx.airCut(c.tx, c.ty + 1.3, c.tz, 0.58 * sign, 4.3, 0.3, step === 1);
    for (let k = 0; k < 6; k++) {
      const s = (k / 5 - 0.5) * 1.4 * sign;
      fx.spark(
        c.tx + lx * s * 0.4,
        c.ty + 1.2 + (fx.rand() - 0.5) * 0.5,
        c.tz + lz * s * 0.4,
        (dfx * 2.2 + lx * sign * 3.8) * (0.7 + fx.rand() * 0.5),
        1.2 + fx.rand() * 1.6,
        (dfz * 2.2 + lz * sign * 3.8) * (0.7 + fx.rand() * 0.5),
        0.34,
        -11,
        0.78,
      );
    }
    fx.after(0.11, () => fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 1.65, 0.28));
  } else {
    // nhịp 3: cổng Bát Quái 3D mini khởi phóng + gió xoáy hai dải + Long Uyên lao kết liễu
    const a = o(1.25);
    const b = t(1.25);
    const dir = b.clone().sub(a).normalize();
    fx.portal(a.x + dir.x * 0.55, a.y, a.z + dir.z * 0.55, dir, 0.92, 0.36, true);
    fx.hitFlare(a.x + dir.x * 0.45, a.y, a.z + dir.z * 0.45, 1.05, 0.2);
    const end = off(o(1.0), 6.5, 0, 0);
    fx.spiral(o(1.0), end, 0.62, 2.2, 0.32, 0.22, true, 0);
    fx.spiral(o(1.0), end, 0.62, 2.2, 0.32, 0.22, false, Math.PI);
    fx.sword(a, a.clone().lerp(b, 0.5).setY(c.ty + 1.3), b, b, { flightDur: 0.18, holdDur: 0.08, scale: 1.48, ribbon: 0.28, ring: 1.85, ringP: 1, sparks: 12 });
    fx.after(0.16, () => {
      fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 2.1, 0.34);
      fx.airCut(c.tx, c.ty + 1.3, c.tz, 0.65, 3.6, 0.3, false);
      fx.airCut(c.tx, c.ty + 1.3, c.tz, -0.65, 3.4, 0.3, true);
      fx.ring(c.tx, c.ty, c.tz, 2.2, 0.38);
      fx.burst(c.tx, c.ty + 1.25, c.tz, 10, 5.2, 0.82);
    });
  }
};

/**
 * Kiếm Khí Trảm (vòng #38 — 5 nhịp AAA, đủ 4 phong cách):
 *   1. Chuẩn bị (0,00 s): trận đồ Thái Cực tụ khí + 2 dải xoáy hút kiếm ý vào tay kiếm.
 *   2. Báo hiệu (0,06 s): vạch kiếm khí dẫn trục trên đường chém + vòng khóa mục tiêu.
 *   3. Điểm giữ nén lực (0,17–0,25 s, đúng 80 ms): chớp sao 8 cánh nén tại mũi kiếm trước khoảnh khắc xuất chiêu.
 *   4. Tấn công (0,25 s): Long Uyên lao dọc trục, 6 sóng trăng khuyết chẻ, 2 dải lụa mực song song, 3 vết rạn đất, 4 chùm tia lửa rải dọc đường bay (BeamAbility pattern), sao 8 cánh + sóng vỏ sò 12 thùy + bụi mực.
 *   5. Hậu quả (0,42–1,65 s): hố mực giọt vệ tinh + sóng dư chấn vỏ sò vòng 2 tan bằng noise erosion.
 */
const kiem_khi_tram: KiemScript = (fx, c, F) => {
  const { o, off, yaw, lx, lz, ang } = F;
  const start = o(1.25);
  const end = off(V(c.tx, c.ty + 1.25, c.tz), 1.8, 0, 0);
  end.y = c.ty + 1.25;
  // Nhịp 1 (Anticipation): trận đồ tụ khí + xoáy ngắn hội tụ kiếm ý
  fx.array(F.ox, F.oy, F.oz, 2.4, 0.5);
  fx.spiral(off(o(0.6), -1.1, 0, 0), start, 0.55, 1.4, 0.16, 0.18, false, 0);
  fx.spiral(off(o(0.6), -1.1, 0, 0), start, 0.55, 1.4, 0.16, 0.18, true, Math.PI);
  // Nhịp 2 (Telegraph): đường kiếm dẫn hướng tuyến tính + vòng khóa mục tiêu
  fx.after(0.06, () => {
    fx.line(F.ox, F.oy + 0.12, F.oz, c.tx, c.ty + 0.12, c.tz, 0.16, 0.18, true);
    fx.ring(c.tx, c.ty, c.tz, 2.1, 0.22);
  });
  // Nhịp 3 (Hold / Compression, 80 ms: 0,17 → 0,25 s): nén sao sáng tại mũi kiếm trước cú xuất chiêu
  fx.after(0.17, () => fx.hitFlare(start.x, start.y, start.z, 1.4, 0.09));
  // Nhịp 4 (Impact, 0,25 s): bùng phát đường kiếm khí tuyến tính
  fx.after(0.25, () => {
    fx.sword(start, start.clone().lerp(end, 0.5), end, end, { flightDur: 0.24, holdDur: 0.04, scale: 1.4, secondary: true });
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const p = start.clone().lerp(end, 1 - Math.pow(1 - k, 2));
      fx.after(k * 0.28, () => fx.slash(p.x, p.y, p.z, yaw, 2.8, 2.2, { inner: 0.4, dur: 0.24, sweep: 0 }));
    }
    // Rải 4 chùm tia lửa dọc đường bay (BeamAbility SPARK_BATCHES) + 3 vết rạn đất
    for (let g = 1; g <= 4; g++) {
      const gp = start.clone().lerp(end, g / 4.2);
      fx.after(g * 0.052, () => {
        if (g <= 3) fx.crack(gp.x, c.ty, gp.z, 3.4, ang, 1.45);
        fx.burst(gp.x, c.ty + 0.65, gp.z, 6, 4.6, 0.72);
      });
    }
    // Hai dải lụa mực song song bám sóng kiếm khí
    const rL = fx.ribbonNew(start, 0.26, false);
    const rR = fx.ribbonNew(start, 0.26, true);
    const pos = new THREE.Vector3();
    fx.ticker('kkt_rib:' + actorKey(c.actor), 0.32, (_dt, _age, p) => {
      const e = 1 - Math.pow(1 - p, 3);
      pos.lerpVectors(start, end, e);
      // `ribbonPush` chép x/y/z ngay: dùng chung một vector nháp, không `new Vector3` mỗi khung
      fx.ribbonPush(rL, _tickP.set(pos.x + lx * 1.55, pos.y, pos.z + lz * 1.55), p > 0.7 ? (1 - p) / 0.3 : 1);
      fx.ribbonPush(rR, _tickP.set(pos.x - lx * 1.55, pos.y, pos.z - lz * 1.55), p > 0.7 ? (1 - p) / 0.3 : 1);
      return true;
    }, () => {
      fx.ribbonFree(rL);
      fx.ribbonFree(rR);
    });
    // Chạm mục tiêu: sao 8 cánh + sóng vỏ sò 12 thùy + bụi mực văng
    fx.after(0.13, () => {
      fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 2.5);
      fx.ring(c.tx, c.ty, c.tz, 3.6, 0.52);
      fx.burst(c.tx, c.ty + 0.8, c.tz, 22, 6.4, 0.95);
    });
    // Nhịp 5 (Aftermath): miệng hố mực vệ tinh + sóng dư chấn vòng 2
    fx.after(0.24, () => {
      fx.crater(c.tx, c.ty, c.tz, 2.4, 1.35);
      fx.ring(c.tx, c.ty, c.tz, 4.5, 0.56);
    });
  });
};

/**
 * Phi Kiếm Truy Hồn (vòng #46 — 5 nhịp AAA, đủ 4 phong cách Long Uyên, 0 draw call thêm):
 *   1. Chuẩn bị (`0,00 s`): trận đồ tụ khí dưới chân + 2 sợi xoáy hội tụ kiếm ý + ấn khóa Truy Hồn (`lockOn`) co chặt trên mục tiêu + vòng khóa đất.
 *   2. Báo hiệu (`0,06–0,16 s`): 2 cổng ấn Bát Quái 3D dựng đứng vuông góc tiếp tuyến đường bay chữ S (`fx.portal`) + đường chỉ mực-kim dẫn lối chữ S.
 *   3. Điểm giữ nén lực (`0,17–0,24 s`, đúng 70 ms): chớp sao 8 cánh nén tại điểm phóng `p0`.
 *   4. Tấn công (`0,24–0,62 s`): Long Uyên lao xuyên qua Cổng 1 (`0,36 s`, nổ vành sóng + tia) → Cổng 2 (`0,49 s`, nổ vành sóng + tia) →
 *      chạm mục tiêu (`0,62 s`: sao 8 cánh + sóng vỏ sò 12 thùy + 2 vết chém chữ X + 24 tia văng + ấn sen 3 tầng + cổng trả kiếm 3D & boomerang về tay);
 *      mỗi Kiếm Ấn (1..3) bắn thêm phi kiếm đan chéo qua 2 cổng.
 *   5. Hậu quả (`0,72–1,55 s`): hố mực giọt vệ tinh + sóng dư chấn vòng 2 + chớp thu kiếm về tay (`0,98 s`).
 */
const phi_kiem_truy_hon: KiemScript = (fx, c, F) => {
  const { o, t, off } = F;
  const p0 = o(1.5);
  const p1 = off(o().lerp(t(), 0.35), 0, 3.4, 4.2);
  const p2 = off(o().lerp(t(), 0.72), 0, 2.6, -3.6);
  const p3 = t(1.2);
  // Tính chính xác 2 điểm xuyên cổng & tiếp tuyến trên đường cong Bézier bậc ba
  const evalBez = (u: number) => {
    const i = 1 - u;
    return V(
      i * i * i * p0.x + 3 * i * i * u * p1.x + 3 * i * u * u * p2.x + u * u * u * p3.x,
      i * i * i * p0.y + 3 * i * i * u * p1.y + 3 * i * u * u * p2.y + u * u * u * p3.y,
      i * i * i * p0.z + 3 * i * i * u * p1.z + 3 * i * u * u * p2.z + u * u * u * p3.z,
    );
  };
  const evalTan = (u: number) => {
    const i = 1 - u;
    return V(
      3 * i * i * (p1.x - p0.x) + 6 * i * u * (p2.x - p1.x) + 3 * u * u * (p3.x - p2.x),
      3 * i * i * (p1.y - p0.y) + 6 * i * u * (p2.y - p1.y) + 3 * u * u * (p3.y - p2.y),
      3 * i * i * (p1.z - p0.z) + 6 * i * u * (p2.z - p1.z) + 3 * u * u * (p3.z - p2.z),
    ).normalize();
  };
  const q1 = evalBez(0.32);
  const d1 = evalTan(0.32);
  const q2 = evalBez(0.68);
  const d2 = evalTan(0.68);
  const dEnd = evalTan(0.96);

  // Nhịp 1 (Anticipation): tụ khí dưới chân + 2 dải xoáy + ấn khóa Truy Hồn trên mục tiêu
  fx.array(F.ox, F.oy, F.oz, 2.1, 0.44);
  fx.spiral(off(o(0.6), -1.0, 0, 0), p0, 0.5, 1.3, 0.16, 0.16, false, 0);
  fx.spiral(off(o(0.6), -1.0, 0, 0), p0, 0.5, 1.3, 0.16, 0.16, true, Math.PI);
  fx.lockOn(c.tx, c.ty + 1.25, c.tz, 1.65, 0.72, true);
  fx.ring(c.tx, c.ty, c.tz, 2.5, 0.54);

  // Nhịp 2 (Telegraph): 2 cổng ấn Bát Quái 3D dựng đứng vuông góc đường bay + đường chỉ dẫn chữ S
  fx.after(0.06, () => {
    fx.portal(q1.x, q1.y, q1.z, d1, 1.95, 0.72, false);
    fx.line(p0.x, p0.y, p0.z, q1.x, q1.y, q1.z, 0.11, 0.22, true);
  });
  fx.after(0.13, () => {
    fx.portal(q2.x, q2.y, q2.z, d2, 1.95, 0.76, true);
    fx.line(q1.x, q1.y, q1.z, q2.x, q2.y, q2.z, 0.11, 0.24, false);
    fx.line(q2.x, q2.y, q2.z, p3.x, p3.y, p3.z, 0.11, 0.24, true);
  });

  // Nhịp 3 (Hold / Compression — đúng 70 ms: 0,17 → 0,24 s): nén chớp sao tại điểm phóng
  fx.after(0.17, () => fx.hitFlare(p0.x, p0.y, p0.z, 1.45, 0.08));

  // Nhịp 4 (Impact — 0,24 s phóng, 0,36 s & 0,49 s xuyên 2 cổng 3D, 0,62 s trúng đích + boomerang)
  fx.after(0.24, () => {
    fx.sword(p0, p1, p2, p3, { flightDur: 0.38, holdDur: 0.12, scale: 1.65, ribbon: 0.38 });
    // Xuyên Cổng 1 (0,36 s)
    fx.after(0.12, () => {
      fx.plane(1, q1.x, q1.y, q1.z, 3.4, 3.4, 0.26, { dir: d1, mode: 2, secondary: true });
      fx.burst(q1.x, q1.y, q1.z, 10, 4.8, 0.75);
    });
    // Xuyên Cổng 2 (0,49 s)
    fx.after(0.25, () => {
      fx.plane(1, q2.x, q2.y, q2.z, 3.4, 3.4, 0.26, { dir: d2, mode: 2, secondary: false });
      fx.burst(q2.x, q2.y, q2.z, 10, 4.8, 0.75);
    });
    // Chạm mục tiêu (0,62 s) + mở cổng trả kiếm 3D & boomerang về tay
    fx.after(0.38, () => {
      fx.hitFlare(p3.x, p3.y, p3.z, 2.55);
      fx.ring(c.tx, c.ty, c.tz, 3.8, 0.56);
      fx.airCut(p3.x, p3.y, p3.z, 0.62, 4.6, 0.32, false);
      fx.airCut(p3.x, p3.y, p3.z, -0.62, 4.6, 0.32, true);
      fx.burst(p3.x, p3.y, p3.z, 24, 6.6, 0.95);
      fx.array(c.tx, c.ty, c.tz, 3.4, 0.85, true);
      fx.portal(p3.x + dEnd.x * 1.1, p3.y + dEnd.y * 0.4, p3.z + dEnd.z * 1.1, dEnd, 1.75, 0.52, true);
      fx.sword(p3, off(p2, 0, 0.8, -5.8), off(p1, 0, -0.4, 2.2), p0, { flightDur: 0.36, holdDur: 0.02, scale: 1.25, secondary: true, ribbon: 0.24 });
      // Nhịp 5 (Aftermath): hố mực giọt vệ tinh + dư chấn vòng 2 + chớp thu kiếm về tay
      fx.after(0.1, () => {
        fx.crater(c.tx, c.ty, c.tz, 2.5, 1.35);
        fx.ring(c.tx, c.ty, c.tz, 4.6, 0.58);
      });
      fx.after(0.36, () => fx.hitFlare(p0.x, p0.y, p0.z, 1.35, 0.22));
    });
    // Phi kiếm bổ sung theo số tầng Kiếm Ấn (1..3)
    const seals = Math.min(c.mine === false ? 1 : 3, c.marks ?? 0);
    for (let k = 0; k < seals; k++) {
      const sign = k % 2 === 0 ? 1 : -1;
      fx.sword(p0, off(p1, 0, 0, sign * (2.2 + k)), off(p2, 0, 0, -sign * 2.5), p3, { delay: 0.07 * (k + 1), flightDur: 0.34, holdDur: 0.15, scale: 1.12, secondary: true, ribbon: 0.2 });
    }
  });
};

/**
 * Kiếm Ảnh Bộ (vòng #47 — 5 nhịp AAA, đủ 4 phong cách Long Uyên, 0 draw call thêm):
 *   1. Chuẩn bị (`0,00 s`): hố mực đạp bước khởi hành + vòng xung kích 12 thùy + dải lụa mực-kim đôi bám thân khi lướt.
 *   2. Báo hiệu & Tàn ảnh (`0,00–0,16 s`): 5 kiếm bóng Long Uyên nghiêng nhịp võ học dọc cung chữ S, dưới mỗi bước để lại vũng mực giọt vệ tinh +
 *      tia sét kiếm ý gãy khúc nối chuỗi tàn ảnh + ấn khóa `lockOn` chốt trên mục tiêu (`0,06 s`).
 *   3. Điểm giữ nén lực (`0,165–0,24 s`, đúng 75 ms): 5 sợi kiếm ý hội tụ về điểm dừng `stop` kèm chớp sao 8 cánh nén lực.
 *   4. Tấn công (`0,24–0,48 s`): đại chém chữ X 2 tầng ngược chiều (`slash` đôi + 4 `airCut` chữ X + 2 vết rạn đất) →
 *      chớp trúng (`0,30 s`: sao 8 cánh + sóng 12 thùy + 22 tia) → bùng phát dư ảnh chuỗi tàn ảnh (`0,48 s`: sao kết liễu + sóng rộng 4,4 m + 18 tia).
 *   5. Hậu quả (`0,48–1,65 s`): vũng mực giọt vệ tinh tại mục tiêu & dọc đường bước tàn ảnh tan dần.
 */
const kiem_anh_bo: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw, lx, lz, ang } = F;
  const stop = off(t(), -2.1, 0, 0);
  // Nhịp 1 (Anticipation): đạp bước khởi hành + dải lụa mực-kim đôi bám thân
  fx.crater(F.ox, F.oy, F.oz, 1.35, 0.95);
  fx.ring(F.ox, F.oy, F.oz, 2.2, 0.34);
  fx.follow(c.actor, 1.15, 0.68, 0.56, false, 0.58);
  fx.follow(c.actor, 0.72, 0.64, 0.28, true, 0.52);
  fx.after(0.06, () => fx.lockOn(c.tx, c.ty + 1.3, c.tz, 1.45, 0.34, true));

  // Nhịp 2 (Telegraph): 5 kiếm bóng tàn ảnh + vũng mực dưới mỗi bước + tia sét kiếm ý nối chuỗi
  const nodes: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const frac = i / 4;
    const n = V(F.ox + (stop.x - F.ox) * frac, F.oy + 1.45 + Math.sin(frac * Math.PI) * 0.22, F.oz + (stop.z - F.oz) * frac);
    const side = Math.sin(frac * Math.PI) * 1.65;
    n.x += lx * side;
    n.z += lz * side;
    nodes.push(n);
    const sign = i % 2 === 0 ? 1 : -1;
    fx.after(frac * 0.155, () => {
      fx.sword(n, n, n, n, { flightDur: 0.01, holdDur: 0.32, scale: 1.18 + i * 0.05, secondary: i % 2 === 1, ghost: { yaw, pitch: 0.26 * sign, roll: 0.28 * sign } });
      fx.crater(n.x, F.oy, n.z, 0.85, 0.95);
      fx.burst(n.x, F.oy + 0.35, n.z, 5, 3.4, 0.6);
      const prev = nodes[i - 1];
      if (prev) bolt(fx, prev, n, 3, 0.22, 0.14, 0.38, i % 2 === 1);
    });
  }

  // Nhịp 3 (Hold / Compression — đúng 75 ms: 0,165 → 0,24 s): 5 sợi kiếm ý hội tụ về điểm dừng + sao nén lực
  fx.after(0.165, () => {
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i]!;
      fx.line(nd.x, nd.y, nd.z, stop.x, F.oy + 1.25, stop.z, 0.1, 0.14, i % 2 === 0);
    }
    fx.hitFlare(stop.x, F.oy + 1.25, stop.z, 1.55, 0.085);
  });

  // Nhịp 4 (Impact — 0,24 s đại chém chữ X 2 tầng → 0,30 s trúng trực diện → 0,48 s nổ chuỗi dư ảnh)
  fx.after(0.24, () => {
    for (let i = 1; i < nodes.length; i++) {
      fx.line(nodes[i - 1]!.x, nodes[i - 1]!.y + 0.1, nodes[i - 1]!.z, nodes[i]!.x, nodes[i]!.y + 0.1, nodes[i]!.z, 0.17, 0.26, false);
    }
    fx.slash(stop.x, F.oy + 1.2, stop.z, yaw, 5.2, 2.35, { tiltX: 0.55, tiltZ: 0.42, dur: 0.32, secondary: false });
    fx.slash(stop.x, F.oy + 1.15, stop.z, yaw, 4.8, 2.25, { tiltX: -0.45, tiltZ: -0.48, dur: 0.3, secondary: true });
    for (let k = 0; k < 4; k++) fx.airCut(c.tx, c.ty + 1.35, c.tz, (k / 4) * Math.PI + 0.32, 4.8, 0.42, k % 2 === 1);
    fx.crack(c.tx, c.ty, c.tz, 3.8, ang + 0.55, 1.35);
    fx.crack(c.tx, c.ty, c.tz, 3.8, ang - 0.55, 1.35);

    fx.after(0.06, () => {
      fx.hitFlare(c.tx, c.ty + 1.35, c.tz, 2.45);
      fx.ring(c.tx, c.ty, c.tz, 3.4, 0.5);
      fx.burst(c.tx, c.ty + 0.9, c.tz, 22, 6.2, 0.9);
    });
    // Nhịp 5 (Aftermath + Shadow-Link Echo Detonation ở 0,48 s)
    fx.after(0.24, () => {
      fx.hitFlare(c.tx, c.ty + 1.35, c.tz, 2.7);
      fx.ring(c.tx, c.ty, c.tz, 4.4, 0.56);
      fx.burst(c.tx, c.ty + 0.85, c.tz, 18, 6.8, 0.95);
      fx.crater(c.tx, c.ty, c.tz, 2.4, 1.35);
    });
  });
  void o;
};

/**
 * Thiên Kiếm Vũ (vòng #54 — 5 nhịp AAA, 0 draw call thêm, đồng bộ 4 phong cách Long Uyên):
 * 1. Chuẩn bị (`0,00 s`): xoáy mây kiếm thiên khung (`fx.sky`) + ấn trời 3 tầng + 2 dải xoắn kép nối từ tay người chơi lên tâm cổng trời.
 * 2. Báo hiệu (`0,05 s`): ấn đất 3 tầng + khóa vùng Truy Hồn (`fx.lockOn`) + 6 tia dẫn thiên quang dựng đứng quanh chu vi vùng mưa.
 * 3. Điểm giữ nén lực (`0,10→0,18 s`, 80 ms): chớp sao 8 cánh + vòng sóng 12 múi mở nắp cổng trời.
 * 4. Tấn công (`0,18→1,15 s`): 46 thanh Long Uyên cắm dốc kèm 3 đợt vệt tốc độ đứng (`VerticalSpeedLines`) + 2 đợt cao trào sóng 12 múi, sao 8 cánh & 5 khe rạn đất tỏa tia.
 * 5. Hậu quả (`0,85→2,25 s`): hố mực giọt vệ tinh trung tâm + 3 vũng mực phụ quanh vành + sóng dư chấn, 46 kiếm tan sạch bằng noise dissolve.
 */
const thien_kiem_vu: KiemScript = (fx, c, F) => {
  const R = () => fx.rand();
  const { o } = F;
  const rad = 6.4;
  // Pha 1 (Chuẩn bị): xoáy mây trời + cổng trời Bát Quái 3 tầng + 2 dải xoắn nối tay người chơi lên tâm cổng trời
  fx.sky(c.tx, c.ty + 13.0, c.tz, rad * 1.15, 1.9, false);
  fx.array(c.tx, c.ty + 12.5, c.tz, rad * 0.98, 1.95);
  const skyCenter = V(c.tx, c.ty + 12.2, c.tz);
  fx.spiral(o(1.2), skyCenter, 1.15, 2.2, 0.36, 0.22, false, 0);
  fx.spiral(o(1.2), skyCenter, 1.15, 2.2, 0.36, 0.22, true, Math.PI);
  // Pha 2 (Báo hiệu, 0,05 s): ấn sen mặt đất + ấn khóa Truy Hồn + 6 tia dẫn thiên quang quanh chu vi
  fx.after(0.05, () => {
    fx.array(c.tx, c.ty, c.tz, rad, 1.85, true);
    fx.lockOn(c.tx, c.ty + 1.35, c.tz, 3.2, 0.35, true);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const gx = c.tx + Math.cos(a) * rad * 0.72;
      const gz = c.tz + Math.sin(a) * rad * 0.72;
      fx.line(gx, c.ty + 12.4, gz, gx, c.ty + 0.2, gz, 0.12, 0.24, k % 2 === 0);
    }
  });
  // Pha 3 (Điểm giữ nén lực — đúng 80 ms: 0,10→0,18 s): tụ sao 8 cánh + mở nắp cổng trời
  fx.after(0.1, () => {
    fx.hitFlare(c.tx, c.ty + 12.2, c.tz, 3.0, 0.16);
    fx.ring(c.tx, c.ty + 12.2, c.tz, 6.2, 0.36);
  });
  // Pha 4 (Tấn công — 0,18→1,15 s): 46 thanh Long Uyên cắm dốc + vệt tốc độ đứng + 2 đợt cao trào
  const count = 46;
  for (let i = 0; i < count; i++) {
    const a = R() * Math.PI * 2;
    const r = Math.sqrt(R()) * rad;
    const tx = c.tx + Math.cos(a) * r;
    const tz = c.tz + Math.sin(a) * r;
    const sPos = V(tx + (R() - 0.5) * 2.5, c.ty + 12.5, tz + (R() - 0.5) * 2.5);
    const ePos = V(tx, c.ty + 0.3, tz);
    fx.sword(sPos, sPos.clone().lerp(ePos, 0.4), sPos.clone().lerp(ePos, 0.7), ePos, {
      delay: 0.18 + (i / count) * 0.88,
      flightDur: 0.28,
      holdDur: 0.55,
      scale: 0.96,
      secondary: i % 3 === 0,
      ribbon: i % 5 === 0 ? 0.2 : 0,
      ring: 1.35,
      ringP: 0.26,
      sparks: i % 6 === 0 ? 6 : 0,
      plant: true,
    });
  }
  for (let w = 0; w < 3; w++) {
    fx.after(0.24 + w * 0.26, () => {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + w * 0.65;
        const rr = 1.6 + (k % 2) * 2.6;
        const lx = c.tx + Math.cos(a) * rr;
        const lz = c.tz + Math.sin(a) * rr;
        fx.line(lx, c.ty + 11.8, lz, lx, c.ty + 0.4, lz, 0.14, 0.22, k % 2 === 0);
      }
    });
  }
  fx.after(0.46, () => {
    fx.ring(c.tx, c.ty, c.tz, 4.4, 0.65);
    fx.hitFlare(c.tx, c.ty + 1.2, c.tz, 2.4, 0.36);
    fx.burst(c.tx, c.ty + 0.8, c.tz, 20, 6.2, 0.95);
    fx.crater(c.tx, c.ty, c.tz, 3.1, 1.9);
  });
  fx.after(0.78, () => {
    fx.ring(c.tx, c.ty, c.tz, 6.4, 0.74);
    fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 2.8, 0.4);
    fx.burst(c.tx, c.ty + 0.85, c.tz, 24, 7.0, 1.05);
    for (let k = 0; k < 5; k++) {
      fx.crack(c.tx, c.ty, c.tz, 4.2 + (k % 2) * 1.1, (k / 5) * Math.PI * 2 + 0.2, 1.45);
    }
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      fx.crater(c.tx + Math.cos(a) * 3.4, c.ty, c.tz + Math.sin(a) * 3.4, 1.5, 1.5);
    }
  });
  // Pha 5 (Hậu quả): sóng dư chấn kết thúc mưa kiếm
  fx.after(1.06, () => {
    fx.ring(c.tx, c.ty, c.tz, 7.4, 0.72);
  });
};

/**
 * Vạn Kiếm Quy Tông (vòng #53 — port demo 02/12 + nâng cấp AAA 5 nhịp):
 * kiếm mọc thành trận sen 640 thanh trên không → quay mũi → mưa kiếm cắm đất → ấn trời + nhịp nén 80 ms + khóa mục tiêu Truy Hồn +
 * 8 vệt tốc độ đứng (`VerticalSpeedLines`) ôm trục cự kiếm giáng (`1,50 s`) → chạm đất ở `VK_T.impact = 1,67 s` bùng sao 8 cánh,
 * 2 đợt sóng 12 múi, 2 vòm làm mềm chân tiếp đất, rạn đất phân nhánh & bụi mực văng (tổng <= 11 draws, 0 khi rảnh).
 */
const van_kiem_quy_tong: KiemScript = (fx, c) => {
  fx.after(1.36, () => {
    fx.lockOn(c.tx, c.ty + 1.4, c.tz, 3.2, 0.3, true);
  });
  fx.after(1.5, () => {
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + (k % 2) * 0.22;
      const rad = 1.45 + (k % 3) * 0.65;
      const sx = c.tx + Math.cos(ang) * rad;
      const sz = c.tz + Math.sin(ang) * rad;
      fx.line(sx, c.ty + 15.5 + (k % 2) * 2.5, sz, sx, c.ty + 0.5, sz, 0.14 + (k % 2) * 0.06, 0.24, k % 2 === 0);
    }
  });
  fx.vanKiem().play(c.tx, c.ty, c.tz, () => {
    fx.burst(c.tx, c.ty + 1.2, c.tz, 56, 8.5, 1.4);
    fx.hitFlare(c.tx, c.ty + 1.8, c.tz, 3.5, 0.42);
    fx.ring(c.tx, c.ty, c.tz, 9.2, 0.65);
    fx.after(0.16, () => fx.ring(c.tx, c.ty, c.tz, 11.2, 0.72));
  });
};


/**
 * Hoành Kiếm Phá Mạch (vòng #40 — port nguyên bản `Mặc Nhận Liên Bộc 墨刃連爆`, `render/vfx/macNhanFx.ts`, 2,4 s không nén):
 * 26 sợi tụ khí + vòng mực + chớp phóng → 8 đạo trăng khuyết khối 3D × 4 lớp lao xé rãnh mạch đất + sóng cày + 64 đá bật nảy + 88 tia lửa + 64 tia kim +
 * 112 vệt tốc độ mực + 320 hạt → 8 đợt nổ liên hoàn tại mục tiêu (sẹo chém + 40 lưỡi bùng nổ × 2 lớp + 72 gai đâm + 48 gai mực + 96 đá vỡ + 128 tàn bay).
 */
const hoanh_kiem_pha_mach: KiemScript = (fx, c, F) => {
  fx.macNhan().play(F.ox, F.oy, F.oz, c.tx, c.ty, c.tz);
};

/**
 * Kiếm Vũ Tam Điệp (vòng #41 — port nguyên bản `Nhất Thuấn Thiên Trảm 一瞬千斬`, `render/vfx/thienTramFx.ts`, 2,5 s không nén):
 * 3 cung Hero + 3 cung Echo + 40 nhát loạn trảm instanced + 12 vệt cung mực tàu đậm + 6 chữ thập kim cương 3D (gồm 2 Finale X-Slash) +
 * lõi xoáy mực billboard + vũng mực nền + 32 vết chém sàn + 20 khe nứt tỏa tia.
 */
const kiem_vu_tam_diep: KiemScript = (fx, c, F) => {
  fx.thienTram().play(c.tx, Math.max(c.ty, F.oy), c.tz);
};

/**
 * Kiếm Đan Bản Mệnh (vòng #49): ấn sen 3 tầng + sóng 12 múi + khóa mục tiêu Truy Hồn + chớp sinh đan,
 * kiếm đan bay quỹ đạo số 8 kéo dải mực (10 s); mỗi giây tụ sáng mở cổng ấn Bát Quái 3D mini + phóng phi kiếm con có chớp va chạm.
 */
const kiem_dan_ban_menh: KiemScript = (fx, c) => {
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 3.2, 1.05, true);
  fx.ring(a.x, a.y, a.z, 3.8, 0.42);
  fx.lockOn(c.tx, c.ty + 1.25, c.tz, 1.35, 0.72, true);
  const orb = V();
  const tgt = V();
  const p1 = V();
  const dir = V();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const place = (age: number) => orb.set(a.x + Math.sin(age * 2.6) * 1.65, a.y + 1.85 + Math.sin(age * 5.2) * 0.55, a.z + Math.cos(age * 2.6) * 1.65);
  place(0);
  fx.hitFlare(orb.x, orb.y, orb.z, 1.45, 0.36);
  fx.burst(orb.x, orb.y, orb.z, 14, 4.4, 0.85);
  const rib = fx.ribbonNew(orb, 0.22, true);
  let fireAcc = 0.25;
  let emberAcc = 0.14;
  const slot = fx.decoAcquire();
  fx.ticker(
    'kiem_dan:' + actorKey(a),
    10,
    (dt, age, p) => {
      place(age);
      fx.ribbonPush(rib, orb, p > 0.92 ? (1 - p) / 0.08 : 1);
      // tụ sáng nhẹ trước mỗi nhịp bắn phi kiếm con
      const charge = fireAcc < 0.22 && age < 8.6 ? 1 - Math.max(0, fireAcc) / 0.22 : 0;
      e.set(Math.sin(age * 5.2) * 0.35, age * 6, Math.cos(age * 2.6) * 0.22);
      q.setFromEuler(e);
      if (slot >= 0) fx.decoSword(slot, orb.x, orb.y, orb.z, q.x, q.y, q.z, q.w, 0.58 + charge * 0.1, false, 0.95 + charge * 0.65);
      emberAcc -= dt;
      if (emberAcc <= 0 && age < 8.7) {
        emberAcc = 0.26;
        fx.spark(
          orb.x + (fx.rand() - 0.5) * 0.28,
          orb.y + (fx.rand() - 0.5) * 0.22,
          orb.z + (fx.rand() - 0.5) * 0.28,
          (fx.rand() - 0.5) * 0.7,
          0.9 + fx.rand() * 0.8,
          (fx.rand() - 0.5) * 0.7,
          0.52,
          0.6,
          0.62,
        );
      }
      fireAcc -= dt;
      if (fireAcc <= 0 && age < 8.6) {
        fireAcc = 1;
        tgt.set(c.tx, c.ty + 1.2, c.tz);
        dir.subVectors(tgt, orb);
        if (dir.lengthSq() > 1e-4) dir.normalize();
        else dir.set(0, 0, 1);
        fx.portal(orb.x, orb.y, orb.z, dir, 0.72, 0.38, true);
        fx.hitFlare(orb.x, orb.y, orb.z, 0.95, 0.24);
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * Math.PI * 2 + age;
          fx.spark(orb.x, orb.y, orb.z, Math.cos(ang) * 2.4 + dir.x * 2.2, 1.1 + fx.rand() * 1.4, Math.sin(ang) * 2.4 + dir.z * 2.2, 0.36, -6, 0.72);
        }
        p1.copy(orb).lerp(tgt, 0.4).setY(orb.y + (tgt.y - orb.y) * 0.4 + 2.2);
        p1.z += (fx.rand() - 0.5) * 3;
        fx.sword(orb, p1, p1, tgt, KIEM_DAN_CHILD);
        const hitX = c.tx;
        const hitY = c.ty + 1.2;
        const hitZ = c.tz;
        const cutTilt = (fx.rand() - 0.5) * 1.4;
        fx.after(0.24, () => {
          fx.hitFlare(hitX, hitY, hitZ, 1.05, 0.26);
          fx.airCut(hitX, hitY, hitZ, cutTilt, 2.3, 0.24, true);
        });
      }
      return true;
    },
    () => {
      fx.ribbonFree(rib);
      if (slot >= 0) fx.decoSlotClear(slot);
    },
  );
};

/**
 * Nghịch Kiếm Chuyển Phong (vòng #43 — port nguyên bản `azure-sweep.js` / `蒼刃迴斬`, `render/vfx/hoiToanFx.ts`, 0,85 s không nén):
 * Hồi toàn trảm 300° (bán kính 3,0 m) bám thân nhân vật, đủ 4 lớp (`blade` 192 đoạn vân dòng chảy khử răng cưa `fwidth` + `halo` Gauss + `edge` lưỡi cắt rực sáng + 12 dải `streaks` gợn sin instanced).
 */
const nghich_kiem_chuyen_phong: KiemScript = (fx, c, F) => {
  fx.hoiToan().play(c.actor, F.yaw, 1);
};

/**
 * Phân Anh Kiếm Ảnh (vòng #49): ấn sen 3 tầng + sóng kép có nhịp giữ 60 ms + cổng hào quang Bát Quái 3D dựng đứng sau chuôi cự kiếm gương
 * + chớp hiển linh 8 cánh + hạt linh khí bay lên dọc thân cự kiếm trong 10 s (0 draw call thêm, 0 dải lụa thêm).
 */
const phan_anh_kiem_anh: KiemScript = (fx, c, F) => {
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 3.8, 1.15);
  fx.ring(a.x, a.y, a.z, 4.8, 0.48);
  const haloDir = V(F.fx, 0.14, F.fz).normalize();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(-Math.PI / 2, 0, 0);
  q.setFromEuler(e);
  fx.after(0.06, () => {
    const hx = a.x - 1.0;
    const hy = a.y + 2.3;
    const hz = a.z - 1.2;
    fx.ring(a.x, a.y, a.z, 3.4, 0.42);
    fx.hitFlare(hx, hy, hz, 1.9, 0.42);
    fx.portal(hx, hy, hz, haloDir, 1.65, 1.05, true);
    fx.burst(hx, hy, hz, 16, 4.4, 0.85);
  });
  let haloAcc = 1.45;
  let emberAcc = 0.18;
  let pulseSwap = false;
  const slot = fx.decoAcquire();
  fx.ticker(
    'phan_anh:' + actorKey(a),
    10,
    (dt, age, p) => {
      const fade = p > 0.9 ? (1 - p) / 0.1 : p < 0.05 ? p / 0.05 : 1;
      const hx = a.x - 1.0;
      const hy = a.y + 2.3 + Math.sin(age * 2.2) * 0.18;
      const hz = a.z - 1.2;
      e.set(-Math.PI / 2, Math.sin(age * 1.4) * 0.05, Math.cos(age * 1.1) * 0.03);
      q.setFromEuler(e);
      const breathGlow = 0.95 + 0.35 * Math.sin(age * 3.4);
      // cự kiếm gương: materialize/tan dần (kênh reveal) thay vì hiện đặc bật/tắt; phần hiện thật chỉ tới ~70% thân để khỏi che người
      if (slot >= 0) fx.decoSword(slot, hx, hy, hz, q.x, q.y, q.z, q.w, 2.7, false, breathGlow, 1.2 * fade * 0.7);
      haloAcc -= dt;
      if (haloAcc <= 0 && age < 8.4) {
        haloAcc = 1.65;
        pulseSwap = !pulseSwap;
        fx.portal(hx, hy, hz, haloDir, 1.38, 1.1, pulseSwap);
      }
      emberAcc -= dt;
      if (emberAcc <= 0 && age < 8.8) {
        emberAcc = 0.22;
        const ang = fx.rand() * Math.PI * 2;
        const rad = 0.3 + fx.rand() * 0.75;
        fx.spark(
          hx + Math.cos(ang) * rad,
          hy - 0.8 + fx.rand() * 2.1,
          hz + Math.sin(ang) * rad,
          (fx.rand() - 0.5) * 0.55,
          1.35 + fx.rand() * 0.95,
          (fx.rand() - 0.5) * 0.55,
          0.7,
          0.45,
          0.66,
        );
      }
      return true;
    },
    () => {
      if (slot >= 0) fx.decoSlotClear(slot);
    },
  );
};

/**
 * Thuấn Di Trảm (vòng #44 — port nguyên bản `dimensional-rend.js` / `裂空碎斬`, `render/vfx/lietKhongFx.ts`, 3,4 s không nén):
 * 3 tia dẫn đường → 18 vết chém xé không gian 3D + 18 dư ảnh echo (`0,2→1,9 s`) + 9 cửa sổ tam giác bẻ cong khúc xạ nền thực (`0,2→1,2 s`) +
 * chớp kim cương tại tâm (`1,0→1,18 s`) + 38 mảnh kính không gian tam giác/hình thang vỡ tung lơ lửng (`1,0→3,4 s`).
 */
const thuan_di_tram: KiemScript = (fx, c, F) => {
  fx.lietKhong().play(c.tx, Math.max(c.ty, F.oy), c.tz, F.yaw);
};

/**
 * Thiên Kiếm Hóa Hình (vòng #45 — port nguyên bản không nén `fire-god-sword.js` / `火神劍墜落`, `render/vfx/thienKiemFx.ts`, 17 lớp, 6 giai đoạn):
 * Tầng mây bão xoáy 156 m + 58 mây bão → khe nứt thiên khung + 2 vòng phù văn + 14 thiên quang + 44 sợi tụ khí + cự kiếm 70 m 9 tiết diện + 28 luồng nhiệt →
 * lao thiên thạch bọc 2 tầng sóng Mach (viền mực răng cưa + 6 gân sét mực + vệt tốc độ AA) → cắm đất sâu, 3 tầng khe nứt Voronoi có thị sai + 56 phiến đá +
 * 44 cột lửa khe nứt + vòm/trụ va chạm + 84 đá văng + 88 tia sao → cự kiếm vỡ 68 mảnh + siêu trụ năng lượng 1,5x→2x kèm 48 gai hắc diện thạch + 4 dải lốc +
 * hệ gió đáy 3 lớp + 44 đá quỹ đạo + 90 tàn lông vũ + 280 tàn lửa xoắn ốc → kết vảy nguội & noise dissolve.
 */
const thien_kiem_hoa_hinh: KiemScript = (fx, c, F) => {
  fx.thienKiem().play(c.tx, Math.max(c.ty, F.oy), c.tz);
};

/**
 * Ngự Kiếm Trận (vòng #51 — 5 nhịp AAA, 0 draw call thêm):
 * Chuẩn bị: vũng mực nền + ấn sen 3 tầng + 2 dải xoắn kép ôm thân; Báo hiệu (`0,02→0,08 s`): 12 sợi chỉ kiếm quang dựng đứng +
 * 12 thanh Long Uyên ngưng tụ vòng tường `r = 2,05 m`; Giữ nén (`0,08→0,14 s`, 60 ms): 12 thanh trồi vọt xòe cánh sen 3D kèm vương miện 12 cạnh nối mũi kiếm;
 * Khai trận (`0,14 s`): 2 cổng ấn Bát Quái 3D đối xứng trục nhìn + 2 đợt sóng 12 múi + sao 8 cánh & 26 hạt kiếm khí; Hậu quả: 12 kiếm tường tan bằng noise dissolve.
 */
const ngu_kiem_tran: KiemScript = (fx, c, F) => {
  const { o } = F;
  const a = c.actor;
  const n = 12;
  const R = 2.05;
  fx.crater(a.x, a.y, a.z, 2.8, 1.45);
  fx.array(a.x, a.y, a.z, 3.8, 1.35);
  fx.spiral(o(0.1), o(3.5), 1.85, 2.0, 0.42, 0.18, false, 0);
  fx.spiral(o(0.1), o(3.5), 1.85, 2.0, 0.42, 0.18, true, Math.PI);
  for (let k = 0; k < n; k++) {
    const ang = (k / n) * Math.PI * 2;
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    const x = a.x + cx * R;
    const z = a.z + cz * R;
    fx.line(x, a.y + 0.1, z, x, a.y + 3.4, z, 0.2, 0.44, k % 2 === 1);
    const base = V(x, a.y + 0.55, z);
    const top = V(x, a.y + 1.95, z);
    fx.sword(base, base, top, top, {
      delay: 0.08 + k * 0.004,
      flightDur: 0.06,
      holdDur: 0.54,
      scale: 1.02,
      secondary: k % 2 === 1,
      ghost: { pitch: -Math.PI / 2 + 0.28, yaw: Math.atan2(cx, cz), roll: 0 },
    });
  }
  // điểm giữ nén lực 60 ms (0,08→0,14 s): nối vương miện 12 cạnh quanh đỉnh tường kiếm
  fx.after(0.08, () => {
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = ((k + 1) / n) * Math.PI * 2;
      fx.line(a.x + Math.cos(a0) * R, a.y + 2.15, a.z + Math.sin(a0) * R, a.x + Math.cos(a1) * R, a.y + 2.15, a.z + Math.sin(a1) * R, 0.12, 0.36, k % 2 === 0);
    }
  });
  // khai trận tại 0,14 s: 2 cổng Bát Quái 3D đối xứng + 2 đợt sóng 12 múi + sao 8 cánh
  fx.after(0.14, () => {
    const axis = V(F.fx, 0.08, F.fz).normalize();
    fx.portal(a.x + axis.x * R, a.y + 1.65, a.z + axis.z * R, axis, 1.45, 0.72, true);
    fx.portal(a.x - axis.x * R, a.y + 1.65, a.z - axis.z * R, axis, 1.45, 0.72, false);
    fx.ring(a.x, a.y + 0.05, a.z, 4.4, 0.48);
    fx.hitFlare(a.x, a.y + 1.5, a.z, 1.9, 0.38);
    fx.burst(a.x, a.y + 1.4, a.z, 24, 5.4, 0.9);
    fx.after(0.1, () => fx.ring(a.x, a.y + 0.05, a.z, 5.6, 0.52));
  });
};

/**
 * Trận Kiếm (vòng #51 — 5 nhịp AAA tách kiếm phóng xuyên cổng 3D, 0 draw call thêm):
 * Chuẩn bị: cổng ấn Bát Quái 3D khởi phóng + sao 8 cánh tụ mũi + ấn khóa Truy Hồn tại đích;
 * Giữ nén (`0,00→0,06 s`, 60 ms): mũi chính & 2 kiếm sườn nén trước cổng kèm tia dẫn đường;
 * Tấn công (`0,06→0,30 s`): phóng xuyên 2 cổng Bát Quái 3D dọc quỹ đạo + 4 đợt rải tia lửa (`SPARK_BATCHES`) dọc trục bay → trúng đích: sao 8 cánh + cắt chéo chữ X + sóng 12 múi;
 * Hậu quả (`0,34→1,15 s`): hố mực giọt vệ tinh + 2 tia rạn đất + sóng dư chấn.
 */
const tran_kiem: KiemScript = (fx, c, F) => {
  const a = c.actor;
  const idx = Math.floor(fx.rand() * 12);
  const ang = (idx / 12) * Math.PI * 2;
  const start = V(a.x + Math.cos(ang) * 1.9, a.y + 1.85, a.z + Math.sin(ang) * 1.9);
  const end = V(c.tx, c.ty + 1.25, c.tz);
  const dir = end.clone().sub(start).normalize();
  const dist = start.distanceTo(end);
  // Chuẩn bị + Báo hiệu: cổng ấn 3D khởi phóng + sao tụ mũi + khóa mục tiêu Truy Hồn
  fx.portal(start.x, start.y, start.z, dir, 1.08, 0.52, true);
  fx.hitFlare(start.x, start.y, start.z, 1.15, 0.24);
  fx.lockOn(end.x, end.y, end.z, 1.45, 0.58, true);
  // Tia dẫn đường trong nhịp giữ 60 ms
  fx.after(0.03, () => {
    fx.line(start.x, start.y, start.z, end.x, end.y, end.z, 0.14, 0.16, true);
  });
  // 2 cổng gió/ấn 3D dọc trục bay khi mũi chính lao qua
  for (let i = 0; i < 2; i++) {
    const frac = 0.28 + i * 0.32;
    fx.after(0.07 + i * 0.065, () => {
      const px = start.x + dir.x * dist * frac;
      const py = start.y + dir.y * dist * frac + 0.35;
      const pz = start.z + dir.z * dist * frac;
      fx.portal(px, py, pz, dir, 1.18 - i * 0.14, 0.42, i === 0);
    });
  }
  // 4 đợt tia lửa rải dọc trục đường bay (SPARK_BATCHES)
  for (let b = 0; b < 4; b++) {
    const frac = 0.2 + b * 0.22;
    fx.after(0.09 + b * 0.05, () => {
      const bx = start.x + dir.x * dist * frac;
      const by = start.y + dir.y * dist * frac + 0.3;
      const bz = start.z + dir.z * dist * frac;
      for (let s = 0; s < 5; s++) {
        fx.spark(
          bx + (fx.rand() - 0.5) * 0.7,
          by + (fx.rand() - 0.5) * 0.5,
          bz + (fx.rand() - 0.5) * 0.7,
          dir.x * (2.5 + fx.rand() * 2.5) + (fx.rand() - 0.5) * 2.2,
          0.9 + fx.rand() * 1.8,
          dir.z * (2.5 + fx.rand() * 2.5) + (fx.rand() - 0.5) * 2.2,
          0.38,
          -9,
          0.75,
        );
      }
    });
  }
  // Nhịp giữ nén lực 60 ms (delay: 0.06) rồi mũi chính & 2 kiếm sườn phóng
  fx.sword(start, start.clone().lerp(end, 0.5).add(V(0, 1.1, 0)), end, end, {
    delay: 0.06,
    flightDur: 0.24,
    holdDur: 0.16,
    scale: 1.32,
    ribbon: 0.24,
    ring: 2.1,
    ringP: 1,
    sparks: 14,
  });
  const side = V(-F.fz, 0, F.fx);
  for (const flank of [-1, 1]) {
    const fs = start.clone().addScaledVector(side, flank * 0.8);
    const fm = fs.clone().lerp(end, 0.5).addScaledVector(side, flank * 1.15).add(V(0, 0.9, 0));
    fx.sword(fs, fm, end, end, { delay: 0.09, flightDur: 0.24, holdDur: 0.1, scale: 0.86, secondary: true, ribbon: 0.15 });
  }
  // Va chạm (0,30 s) + Hậu quả (0,34 s)
  fx.after(0.3, () => {
    fx.hitFlare(end.x, end.y, end.z, 1.85, 0.36);
    fx.airCut(end.x, end.y, end.z, 0.68, 3.4, 0.32, false);
    fx.airCut(end.x, end.y, end.z, -0.68, 3.2, 0.32, true);
    fx.ring(c.tx, c.ty, c.tz, 2.5, 0.42);
    fx.burst(end.x, end.y, end.z, 20, 6.2, 0.9);
  });
  fx.after(0.34, () => {
    fx.crater(c.tx, c.ty, c.tz, 1.55, 1.15);
    fx.crack(c.tx, c.ty, c.tz, 2.6, F.ang + 0.32, 0.95);
    fx.crack(c.tx, c.ty, c.tz, 2.4, F.ang - 0.32, 0.95);
    fx.after(0.05, () => fx.ring(c.tx, c.ty, c.tz, 3.3, 0.46));
  });
};

/**
 * Trận Kiếm Trảm (vòng #42 + #45 — chuyển bộ `Kiếm Khí Quạt` 5 đạo quạt 60° `render/vfx/kiemQuatFx.ts`, 1,55 s không nén sang Trận Kiếm Trảm
 * để giữ trọn thành quả vòng #42 khi Thiên Kiếm Hóa Hình dùng siêu cự kiếm giáng lâm 17 lớp):
 * 5 đạo kiếm khí trăng khuyết quạt 60° lao 17,5 m × 4 lớp + rãnh cày đất + sóng cày mũi + 18 khói + 290 đá nảy + 360 tia lửa + 230 tia kim + 110 vệt mực + 190 sao.
 */
const tran_kiem_tram: KiemScript = (fx, c, F) => {
  fx.kiemQuat().play(F.ox, F.oy, F.oz, c.tx, c.ty, c.tz);
};

/**
 * Trận Kiếm Vũ (vòng #54 — 5 nhịp Mandala 2 vòng đồng tâm, 0 draw call thêm, phân biệt rõ với mưa rải `thien_kiem_vu`):
 * 1. Chuẩn bị (`0,00 s`): ấn sen dưới chân nhân vật + 12 kiếm vút lên hội tụ về tâm thiên khung.
 * 2. Báo hiệu (`0,18 s`): xoáy mây kiếm thiên khung (`fx.sky`) + ấn khóa Truy Hồn (`fx.lockOn`).
 * 3. Điểm giữ nén lực (`0,26→0,335 s`, 75 ms): 12 kiếm hội tụ bùng sao 8 cánh tại cổng trời + mở đồng thời cổng trời/ấn đất 3 tầng + 6 tia dẫn trời→đất.
 * 4. Tấn công (`0,335→1,05 s`): 24 kiếm Mandala xếp **2 vòng đồng tâm xoay ngược chiều** (8 kiếm vòng trong `2,2 m` + 16 kiếm vòng ngoài `5,2 m`) kèm vệt tốc độ đứng + 2 đợt sóng 12 múi, sao 8 cánh & 6 tia rạn đất lục giác.
 * 5. Hậu quả (`0,90→2,10 s`): hố mực giọt vệ tinh trung tâm + 24 thanh Mandala cắm đất tan sạch bằng noise dissolve.
 */
const tran_kiem_vu: KiemScript = (fx, c) => {
  const a = c.actor;
  // Pha 1 (Chuẩn bị): ấn dưới chân + 12 kiếm vút lên hội tụ đỉnh thiên khung
  fx.array(a.x, a.y, a.z, 2.6, 0.55, true);
  for (let k = 0; k < 12; k++) {
    const ang = (k / 12) * Math.PI * 2;
    const p0 = V(a.x + Math.cos(ang) * 1.9, a.y + 1.8, a.z + Math.sin(ang) * 1.9);
    fx.sword(p0, p0.clone().setY(a.y + 8), V(c.tx, c.ty + 12, c.tz), V(c.tx, c.ty + 12.5, c.tz), { flightDur: 0.26, holdDur: 0.02, scale: 0.92, secondary: k % 2 === 1 });
  }
  // Pha 2 (Báo hiệu, 0,18 s): xoáy mây kiếm thiên khung + ấn khóa Truy Hồn tại đích
  fx.after(0.18, () => {
    fx.sky(c.tx, c.ty + 12.8, c.tz, 7.2, 1.55, true);
    fx.lockOn(c.tx, c.ty + 1.35, c.tz, 3.0, 0.34, true);
  });
  // Pha 3 (Điểm giữ nén lực — đúng 75 ms: 0,26→0,335 s): 12 kiếm tụ đỉnh bùng sao + mở đồng thời cổng trời/ấn đất + 6 tia dẫn lục giác
  fx.after(0.26, () => {
    fx.hitFlare(c.tx, c.ty + 12.4, c.tz, 3.2, 0.16);
    fx.ring(c.tx, c.ty + 12.4, c.tz, 6.4, 0.34);
    fx.array(c.tx, c.ty + 12.2, c.tz, 6.4, 1.5, true);
    fx.array(c.tx, c.ty, c.tz, 6.2, 1.45);
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const lx = c.tx + Math.cos(ang) * 5.2;
      const lz = c.tz + Math.sin(ang) * 5.2;
      fx.line(lx, c.ty + 12.2, lz, lx, c.ty + 0.2, lz, 0.14, 0.26, k % 2 === 0);
    }
  });
  // Pha 4 (Tấn công, 0,335 s): 24 kiếm Mandala 2 vòng đồng tâm xoay ngược chiều (8 trong + 16 ngoài)
  fx.after(0.335, () => {
    const innerN = 8;
    for (let i = 0; i < innerN; i++) {
      const ang = (i / innerN) * Math.PI * 2;
      const tx = c.tx + Math.cos(ang) * 2.2;
      const tz = c.tz + Math.sin(ang) * 2.2;
      fx.sword(V(tx, c.ty + 12.2, tz), V(tx, c.ty + 8, tz), V(tx, c.ty + 4, tz), V(tx, c.ty + 0.3, tz), {
        delay: (i / innerN) * 0.24,
        flightDur: 0.22,
        holdDur: 0.48,
        scale: 1.12,
        secondary: true,
        ring: i % 2 === 0 ? 1.65 : 0,
        ringP: 0.45,
        sparks: i % 2 === 0 ? 7 : 0,
        plant: true,
      });
    }
    const outerN = 16;
    for (let i = 0; i < outerN; i++) {
      const ang = -(i / outerN) * Math.PI * 2 + 0.18;
      const tx = c.tx + Math.cos(ang) * 5.2;
      const tz = c.tz + Math.sin(ang) * 5.2;
      fx.sword(V(tx, c.ty + 12.2, tz), V(tx, c.ty + 8, tz), V(tx, c.ty + 4, tz), V(tx, c.ty + 0.3, tz), {
        delay: 0.18 + (i / outerN) * 0.42,
        flightDur: 0.24,
        holdDur: 0.44,
        scale: 1.04,
        secondary: i % 2 === 0,
        ring: i % 4 === 0 ? 1.6 : 0,
        ringP: 0.35,
        sparks: i % 4 === 0 ? 6 : 0,
        plant: true,
      });
    }
    fx.after(0.28, () => {
      fx.ring(c.tx, c.ty, c.tz, 5.6, 0.7);
      fx.hitFlare(c.tx, c.ty + 1.35, c.tz, 2.7, 0.38);
      fx.crater(c.tx, c.ty, c.tz, 3.6, 1.65);
      fx.burst(c.tx, c.ty + 0.85, c.tz, 30, 7.0, 1.1);
      for (let k = 0; k < 6; k++) fx.crack(c.tx, c.ty, c.tz, 5.1, (k / 6) * Math.PI * 2, 1.45);
    });
    // Pha 5 (Hậu quả): sóng dư chấn vòng ngoài
    fx.after(0.56, () => {
      fx.ring(c.tx, c.ty, c.tz, 7.2, 0.74);
    });
  });
};

/** Bảng kịch bản theo khóa chiêu (chiêu chưa có = không làm gì). Đổi bản chiêu: thay hàm tương ứng ở đây. */
/** Tia sét gãy khúc A→B bằng `segs` đoạn `line` lệch ngang ngẫu nhiên tối đa `jit` m (đầu/cuối cố định). */
function bolt(fx: KiemFx, a: THREE.Vector3, b: THREE.Vector3, segs: number, jit: number, w: number, dur: number, secondary: boolean): void {
  let prev = a;
  for (let i = 1; i <= segs; i++) {
    const p = a.clone().lerp(b, i / segs);
    if (i < segs) p.add(V((fx.rand() - 0.5) * 2 * jit, (fx.rand() - 0.5) * jit * 0.4, (fx.rand() - 0.5) * 2 * jit));
    fx.line(prev.x, prev.y, prev.z, p.x, p.y, p.z, w, dur, secondary);
    prev = p;
  }
}

/**
 * Lôi Đình Nhất Kiếm (vòng #48 — 5 nhịp AAA, đủ 4 phong cách Long Uyên, 0 draw call thêm):
 *   1. Chuẩn bị (`0,00 s`): trận đồ tụ lôi dưới chân + 2 dải xoắn ngược chiều vọt lên trời + xoáy mây lôi & ấn Bát Quái trên thiên khung mục tiêu.
 *   2. Báo hiệu (`0,03–0,08 s`): ấn khóa `lockOn` co chặt lên mục tiêu + vòng khóa đất + trụ ánh dẫn lôi + tia sét mở đường từ ấn trời.
 *   3. Điểm giữ nén lực (`0,08–0,175 s`, đúng 95 ms): kiếm sét treo dưới ấn trời kèm chớp sao 8 cánh nén lực tại chuôi trước khoảnh khắc bổ xuống.
 *   4. Tấn công (`0,175–0,30 s` giáng → `0,30 s` lôi kích đúng mốc trúng mô phỏng): Long Uyên lớn (`scale: 2,1`) bổ thẳng kèm 8 vệt tốc độ đứng
 *      (`VerticalSpeedLines`) + tia thiên lôi phân nhánh 2 chạc → chạm đất: sao 8 cánh lớn + sóng vỏ sò 12 thùy + vòng quét lôi khí + 7 tia rạn đất +
 *      34 tia lửa + 10 mảnh đá bật; mỗi Kiếm Ý đã tiêu giáng thêm 1 tia thiên lôi phân nhánh kèm vòng chấn & tia văng.
 *   5. Hậu quả (`0,42–1,55 s`): hố mực giọt vệ tinh + sóng dư chấn vòng 2 (`5,8 m`) + tia tàn lôi rồi tan biến sạch.
 */
const loi_dinh_nhat_kiem: KiemScript = (fx, c, F) => {
  const { o, t } = F;
  // Nhịp 1 (Anticipation): tụ lôi dưới chân + xoáy đôi vọt trời + xoáy mây lôi & ấn trời trên mục tiêu
  fx.array(F.ox, F.oy, F.oz, 2.5, 0.65, true);
  fx.spiral(o(0.35), o(7.2), 0.62, 2.4, 0.3, 0.22, false, 0);
  fx.spiral(o(0.35), o(7.2), 0.62, 2.4, 0.3, 0.22, true, Math.PI);
  fx.sky(c.tx, c.ty + 11.4, c.tz, 5.2, 0.95, false);
  fx.array(c.tx, c.ty + 10.6, c.tz, 4.2, 0.92, true);

  // Nhịp 2 (Telegraph): ấn khóa mục tiêu + vòng khóa đất + trụ ánh dẫn lôi + tia mở đường
  fx.after(0.03, () => {
    fx.lockOn(c.tx, c.ty + 1.3, c.tz, 1.75, 0.34, true);
    fx.ring(c.tx, c.ty, c.tz, 3.2, 0.32);
    fx.pillar(c.tx, c.ty, c.tz, 0.78, 13.5, 0.34, true);
    bolt(fx, t(10.8), t(0.2), 6, 0.65, 0.16, 0.2, false);
  });

  // Nhịp 3 (Hold / Compression — đúng 95 ms: 0,08 → 0,175 s): nén sao sáng dưới ấn trời trước cú bổ
  const top = t(10.8);
  const end = t(0.3);
  fx.after(0.08, () => {
    fx.hitFlare(c.tx, c.ty + 10.4, c.tz, 2.2, 0.11);
    fx.burst(c.tx, c.ty + 10.2, c.tz, 10, 4.2, 0.75);
  });

  // Nhịp 4 (Impact — 0,175 s bổ xuống kèm 8 vệt tốc độ đứng → 0,30 s chạm đất đúng mốc mô phỏng)
  fx.sword(top, top.clone().lerp(end, 0.35), top.clone().lerp(end, 0.7), end, {
    appearTime: 0.08,
    delay: 0.175,
    flightDur: 0.125,
    holdDur: 0.55,
    scale: 2.1,
    ribbon: 0.36,
    plant: true,
  });
  fx.after(0.175, () => {
    // 8 vệt tốc độ đứng (VerticalSpeedLines) ôm quanh trục bổ kiếm
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      const r = 1.15 + (k % 2) * 0.95;
      const sx = c.tx + Math.cos(a) * r;
      const sz = c.tz + Math.sin(a) * r;
      fx.line(sx, c.ty + 10.6, sz, sx, c.ty + 0.6, sz, k % 2 === 0 ? 0.12 : 0.08, 0.24, k % 2 === 0);
    }
    bolt(fx, t(11.4), t(0.1), 7, 0.85, 0.46, 0.3, true);
    bolt(fx, t(7.5), V(c.tx + 2.6, c.ty + 2.2, c.tz + 1.8), 4, 0.55, 0.18, 0.22, false);
  });

  fx.after(0.3, () => {
    bolt(fx, t(11.0), t(0.1), 6, 1.1, 0.36, 0.28, true);
    bolt(fx, t(6.8), V(c.tx - 2.4, c.ty + 1.6, c.tz - 2.1), 4, 0.6, 0.18, 0.24, true);
    fx.hitFlare(c.tx, c.ty + 1.4, c.tz, 3.2);
    fx.ring(c.tx, c.ty, c.tz, 4.6, 0.56);
    fx.slash(c.tx, c.ty + 0.85, c.tz, F.yaw, 4.8, 2.8, { dur: 0.3, secondary: true });
    fx.crater(c.tx, c.ty, c.tz, 2.6, 1.45);
    for (let k = 0; k < 7; k++) fx.crack(c.tx, c.ty, c.tz, 3.8, (k / 7) * Math.PI * 2 + 0.25, 1.35);
    fx.burst(c.tx, c.ty + 0.6, c.tz, 38, 7.6, 1.05);
    fx.airCut(c.tx, c.ty + 1.4, c.tz, 0.48, 5.0, 0.3, false);
    fx.airCut(c.tx, c.ty + 1.4, c.tz, -0.48, 5.0, 0.3, true);

    // Kiếm Ý đã tiêu: mỗi điểm một tia thiên lôi phân nhánh kèm vòng chấn & tia lửa quanh mục tiêu
    const extra = Math.min(c.mine === false ? 2 : 5, Math.max(0, c.kiemY ?? 0));
    for (let k = 0; k < extra; k++) {
      const a = (k / Math.max(1, extra)) * Math.PI * 2 + fx.rand() * 0.6;
      const r = 2.4 + fx.rand() * 1.8;
      const x = c.tx + Math.cos(a) * r;
      const z = c.tz + Math.sin(a) * r;
      fx.after(0.05 + k * 0.06, () => {
        // #C79: 4 đoạn (trước 5) lệch mạnh hơn chút: vẫn gãy khúc, bớt 1 ô `KF.planes` mỗi tia (5 tia chồng nhau lúc dư chấn 0,44 s)
        bolt(fx, V(x + (fx.rand() - 0.5) * 2, c.ty + 11.2, z + (fx.rand() - 0.5) * 2), V(x, c.ty + 0.1, z), 4, 0.8, 0.2, 0.26, k % 2 === 0);
        fx.ring(x, c.ty, z, 1.8, 0.38);
        fx.crater(x, c.ty, z, 0.9, 0.95);
        fx.burst(x, c.ty + 0.4, z, 8, 4.5, 0.75);
      });
    }

    // Nhịp 5 (Aftermath): sóng dư chấn vòng 2 + tia tàn lôi
    fx.after(0.14, () => {
      fx.ring(c.tx, c.ty, c.tz, 5.8, 0.62);
      bolt(fx, t(9.5), t(0.2), 5, 0.95, 0.14, 0.2, false);
    });
  });
};

/**
 * Linh Khí Hộ Thể (vòng #50 — 5 nhịp AAA, 0 draw call thêm, 0 cấp phát trong ticker):
 * Chuẩn bị: ấn hộ thân 3 tầng + 2 dải xoắn ôm thân; Báo hiệu (`0,16→0,32 s`): 6 thanh Long Uyên trồi lên xếp cánh sen 3D;
 * Giữ nén lực (`0,32→0,38 s`, 60 ms): 6 thanh khép nhẹ vào thân tụ sáng; Khóa khiên (`0,38 s`): 6 thanh bật xòe cánh sen nối mạng lục giác +
 * 2 cổng ấn Bát Quái 3D trực giao ôm thân + 2 đợt sóng 12 múi + chớp 8 cánh & 18 hạt linh khí; Hậu quả: 6 kiếm quay hộ thân bám theo người rồi tan dần.
 */
const linh_khi_ho_the: KiemScript = (fx, c, F) => {
  const { o } = F;
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 2.9, 1.55, true);
  fx.spiral(o(0.1), o(3.3), 1.25, 2.0, 0.42, 0.18, false, 0);
  fx.spiral(o(0.1), o(3.3), 1.25, 2.0, 0.42, 0.18, true, Math.PI);
  const n = 6;
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const dirA = V(1, 0, 0);
  const dirB = V(0, 0, 1);
  let emberAcc = 0.42;
  const slots = Array.from({ length: n }, () => fx.decoAcquire());
  fx.ticker(
    'ho_the:' + actorKey(a),
    1.6,
    (dt, age, p) => {
      const rise = Math.min(1, Math.max(0, (age - 0.16) / 0.16)); // trồi lên 0,16→0,32 s
      // điểm giữ nén lực 60 ms (0,32→0,38 s): khép nhẹ vào thân và sáng rực, sau 0,38 s bật xòe cánh sen
      const hold = age >= 0.32 && age < 0.38 ? (age - 0.32) / 0.06 : 0;
      const snap = age >= 0.38 ? Math.min(1, (age - 0.38) / 0.12) : 0;
      const R = hold > 0 ? 1.35 - hold * 0.16 : 1.19 + snap * 0.28 + (age < 0.32 ? 0.16 : 0);
      const outTilt = hold > 0 ? 0.24 - hold * 0.14 : age >= 0.38 ? 0.1 + snap * 0.26 : 0.24;
      const glow = hold > 0 ? 1.0 + hold * 0.75 : age >= 0.38 ? 1.75 - snap * 0.55 : 1.0;
      const fade = p > 0.76 ? (1 - p) / 0.24 : 1;
      for (let k = 0; k < n; k++) {
        const sl = slots[k]!;
        if (sl < 0) continue;
        const ang = (k / n) * Math.PI * 2 + age * 1.45;
        const cx = Math.cos(ang);
        const cz = Math.sin(ang);
        e.set(-Math.PI / 2 + outTilt, Math.atan2(cx, cz), 0, 'YXZ');
        q.setFromEuler(e);
        fx.decoSword(sl, a.x + cx * R, a.y - 0.55 + rise * 1.45, a.z + cz * R, q.x, q.y, q.z, q.w, 0.9, k % 2 === 0, glow, 2 * rise * fade);
      }
      emberAcc -= dt;
      if (emberAcc <= 0 && age >= 0.38 && age < 1.25) {
        emberAcc = 0.14;
        const ang = age * 4.2 + fx.rand() * Math.PI * 2;
        fx.spark(a.x + Math.cos(ang) * 1.45, a.y + 0.9 + fx.rand() * 0.8, a.z + Math.sin(ang) * 1.45, -Math.sin(ang) * 0.9, 1.1 + fx.rand() * 0.6, Math.cos(ang) * 0.9, 0.42, 0.4, 0.65);
      }
      return true;
    },
    () => {
      for (const sl of slots) if (sl >= 0) fx.decoSlotClear(sl);
    },
  );
  fx.after(0.38, () => {
    // khóa lồng hộ thân 3D: 2 cổng ấn Bát Quái trực giao + mạng lục giác nối 6 mũi kiếm + sóng 12 múi 2 đợt
    fx.portal(a.x, a.y + 1.15, a.z, dirA, 1.55, 0.72, true);
    fx.portal(a.x, a.y + 1.15, a.z, dirB, 1.55, 0.72, false);
    fx.plane(1, a.x, a.y + 1.2, a.z, 3.1, 3.1, 0.52, { billboard: true, secondary: true });
    fx.ring(a.x, a.y, a.z, 3.0, 0.48);
    fx.hitFlare(a.x, a.y + 1.2, a.z, 1.65, 0.34);
    fx.burst(a.x, a.y + 1.1, a.z, 18, 4.2, 0.8);
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2 + 0.38 * 1.45;
      const a1 = ((k + 1) / n) * Math.PI * 2 + 0.38 * 1.45;
      fx.line(
        a.x + Math.cos(a0) * 1.46,
        a.y + 1.35,
        a.z + Math.sin(a0) * 1.46,
        a.x + Math.cos(a1) * 1.46,
        a.y + 1.35,
        a.z + Math.sin(a1) * 1.46,
        0.13,
        0.48,
        k % 2 === 0,
      );
    }
    fx.after(0.09, () => fx.ring(a.x, a.y, a.z, 3.9, 0.52));
  });
};

/**
 * Hồi Nguyên Thuật (vòng #50 — 5 nhịp thanh tịnh liên hoa, 0 draw call thêm, phân biệt rõ với lồng kiếm `linh_khi_ho_the`):
 * Chuẩn bị: vũng mực trầm lắng dưới chân + trận sen 3 tầng + 2 dải xoắn mảnh; Báo hiệu: 28 hạt linh khí bay ngược lên + đĩa thiên khung phía trên đầu;
 * Giữ nén (`0,34→0,40 s`, 60 ms): ấn khóa nội tức co về đan điền; Hồi nguyên (`0,40 s`): trụ linh khí thanh tịnh + 4 sợi kim tuyến/ngọc so le + 2 đợt sóng 12 múi + sao 8 cánh dịu;
 * Hậu quả (`0,52→1,30 s`): 14 tàn linh khí bay xoắn nhẹ từ ngực tỏa lên trời.
 */
const hoi_nguyen_thuat: KiemScript = (fx, c, F) => {
  const { o } = F;
  const a = c.actor;
  fx.crater(a.x, a.y, a.z, 2.1, 1.35);
  fx.array(a.x, a.y, a.z, 2.5, 1.45, true);
  fx.spiral(o(0), o(3.5), 0.95, 2.5, 0.82, 0.15, false, 0);
  fx.spiral(o(0), o(3.5), 0.95, 2.5, 0.82, 0.15, true, Math.PI);
  for (let i = 0; i < 28; i++) {
    fx.after((i / 28) * 0.55, () => {
      const ang = fx.rand() * Math.PI * 2;
      const r = 0.55 + fx.rand() * 1.3;
      fx.spark(a.x + Math.cos(ang) * r, a.y + 0.12, a.z + Math.sin(ang) * r, -Math.cos(ang) * 0.42, 1.7 + fx.rand() * 1.3, -Math.sin(ang) * 0.42, 0.88 + fx.rand() * 0.35, 1.45, 0.65 + fx.rand() * 0.35);
    });
  }
  fx.after(0.22, () => {
    fx.sky(a.x, a.y + 3.6, a.z, 1.5, 0.92, true);
  });
  // nhịp giữ nội tức 60 ms (0,34→0,40 s) trước khi bùng hồi nguyên
  fx.after(0.34, () => {
    fx.lockOn(a.x, a.y + 1.25, a.z, 1.2, 0.44, true);
  });
  fx.after(0.4, () => {
    fx.pillar(a.x, a.y, a.z, 1.35, 4.4, 0.58, true);
    fx.line(a.x, a.y, a.z, a.x, a.y + 4.7, a.z, 0.14, 0.62, true);
    fx.line(a.x + 0.34, a.y + 0.25, a.z + 0.22, a.x + 0.34, a.y + 3.7, a.z + 0.22, 0.08, 0.54, false);
    fx.line(a.x - 0.34, a.y + 0.25, a.z - 0.22, a.x - 0.34, a.y + 3.5, a.z - 0.22, 0.08, 0.54, true);
    fx.line(a.x + 0.12, a.y + 0.4, a.z - 0.36, a.x + 0.12, a.y + 3.2, a.z - 0.36, 0.07, 0.48, false);
    fx.ring(a.x, a.y, a.z, 2.7, 0.56);
    fx.hitFlare(a.x, a.y + 1.3, a.z, 1.65, 0.42);
    fx.after(0.12, () => {
      fx.ring(a.x, a.y, a.z, 3.6, 0.6);
      for (let k = 0; k < 14; k++) {
        const ang = (k / 14) * Math.PI * 2;
        const r = 0.35 + (k % 3) * 0.25;
        fx.spark(a.x + Math.cos(ang) * r, a.y + 1.15, a.z + Math.sin(ang) * r, Math.cos(ang) * 1.1, 1.9 + fx.rand() * 0.9, Math.sin(ang) * 1.1, 0.72, 0.75, 0.72);
      }
    });
  });
};

export const KIEM_SCRIPTS: Partial<Record<KiemKey, KiemScript>> = {
  basic,
  kiem_khi_tram,
  phi_kiem_truy_hon,
  kiem_anh_bo,
  thien_kiem_vu,
  van_kiem_quy_tong,
  hoanh_kiem_pha_mach,
  kiem_vu_tam_diep,
  kiem_dan_ban_menh,
  nghich_kiem_chuyen_phong,
  phan_anh_kiem_anh,
  thuan_di_tram,
  thien_kiem_hoa_hinh,
  ngu_kiem_tran,
  tran_kiem,
  tran_kiem_tram,
  tran_kiem_vu,
  loi_dinh_nhat_kiem,
  linh_khi_ho_the,
  hoi_nguyen_thuat,
};

/** Phát chiêu `key`. */
export function castKiem(fx: KiemFx, key: KiemKey, c: KiemCtx): void {
  const script = KIEM_SCRIPTS[key];
  if (!script) return;
  fx.floorY = c.ty;
  script(fx, c, frame(c));
}
