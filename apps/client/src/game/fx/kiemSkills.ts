import * as THREE from 'three/webgpu';
import { type KiemFx } from '../../render/vfx/kiemFx';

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
  /** Số Kiếm Ý đang có (từ trạng thái, 0 nếu không biết): Vạn Kiếm Quy Tông bắn thêm dòng hội tụ. */
  kiemY?: number;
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

/** Đánh thường, combo 3 nhịp: hai nhát chém chéo ngược chiều + vệt cắt không khí; nhịp ba: gió xoáy + một thanh kiếm lao tới. Nhát chém rõ, lõi kim tuyến. */
const basic: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw } = F;
  const step = (c.combo ?? fx.comboStep++) % 3;
  const start = off(o(1.15), 1.4, 0, 0);
  if (step < 2) {
    const sign = step === 0 ? 1 : -1;
    fx.slash(start.x, start.y, start.z, yaw, 5.6, 2.1, { tiltZ: 0.35 * sign, dur: 0.28, secondary: step === 1 });
    fx.airCut(c.tx, c.ty + 1.3, c.tz, 0.55 * sign, 4.2, 0.3, step === 1);
  } else {
    // gió xoáy hai dải + kiếm lao
    const end = off(o(1.0), 6.5, 0, 0);
    fx.spiral(o(1.0), end, 0.6, 2, 0.32, 0.22, true, 0);
    fx.spiral(o(1.0), end, 0.6, 2, 0.32, 0.22, false, Math.PI);
    const a = o(1.25);
    const b = t(1.25);
    fx.sword(a, a.clone().lerp(b, 0.5).setY(c.ty + 1.3), b, b, { flightDur: 0.18, holdDur: 0.08, scale: 1.4, ribbon: 0.28 });
  }
  fx.after(0.12, () => fx.hitFlare(c.tx, c.ty + 1.3, c.tz, step === 2 ? 2.0 : 1.6));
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
      fx.ribbonPush(rL, V(pos.x + lx * 1.55, pos.y, pos.z + lz * 1.55), p > 0.7 ? (1 - p) / 0.3 : 1);
      fx.ribbonPush(rR, V(pos.x - lx * 1.55, pos.y, pos.z - lz * 1.55), p > 0.7 ? (1 - p) / 0.3 : 1);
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

/** Phi Kiếm Truy Hồn: khóa mục tiêu, kiếm bay đường chữ S qua hai cổng vòng, chạm → lotus ấn + kiếm bay về (boomerang); mỗi Kiếm Ấn thêm một thanh. */
const phi_kiem_truy_hon: KiemScript = (fx, c, F) => {
  const { o, t, off } = F;
  fx.ring(c.tx, c.ty, c.tz, 2.4, 0.52);
  const p0 = o(1.5);
  const p1 = off(o().lerp(t(), 0.35), 0, 3.4, 4.2);
  const p2 = off(o().lerp(t(), 0.72), 0, 2.6, -3.6);
  const p3 = t(1.2);
  [p1, p2].forEach((gp, idx) => fx.after(0.18 + idx * 0.14, () => fx.ring(gp.x, c.ty, gp.z, 1.8, 0.35)));
  fx.after(0.24, () => {
    fx.sword(p0, p1, p2, p3, { flightDur: 0.38, holdDur: 0.12, scale: 1.55, ribbon: 0.34 });
    fx.after(0.38, () => {
      fx.hitFlare(p3.x, p3.y, p3.z, 2.1);
      fx.array(c.tx, c.ty, c.tz, 3.2, 0.75, true);
      fx.sword(p3, off(p2, 0, 0, -6.2), p1, p0, { flightDur: 0.36, holdDur: 0.02, scale: 1.15, secondary: true, ribbon: 0.2 });
    });
    const seals = Math.min(3, c.marks ?? 0);
    for (let k = 0; k < seals; k++) {
      const sign = k % 2 === 0 ? 1 : -1;
      fx.sword(p0, off(p1, 0, 0, sign * (2.2 + k)), off(p2, 0, 0, -sign * 2.5), p3, { delay: 0.08 * (k + 1), flightDur: 0.34, holdDur: 0.15, scale: 1.05, secondary: true, ribbon: 0.18 });
    }
  });
};

/** Kiếm Ảnh Bộ: lướt S-curve, dải mực lớn bám người, năm kiếm bóng dọc đường nối tia chớp, rồi chém chữ X và chớp va chạm. */
const kiem_anh_bo: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw, lx, lz } = F;
  const stop = off(t(), -2.1, 0, 0);
  fx.follow(c.actor, 1.2, 0.7, 0.55, false, 0.6);
  const nodes: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const frac = i / 4;
    const n = V(F.ox + (stop.x - F.ox) * frac, F.oy + 1.5, F.oz + (stop.z - F.oz) * frac);
    const side = Math.sin(frac * Math.PI) * 1.6;
    n.x += lx * side;
    n.z += lz * side;
    nodes.push(n);
    fx.after(frac * 0.16, () => {
      fx.sword(n, n, n, n, { flightDur: 0.01, holdDur: 0.28, scale: 1.15, ghost: { yaw, pitch: 0.3, roll: 0.2 } });
      const prev = nodes[i - 1];
      if (prev) fx.line(prev.x, prev.y, prev.z, n.x, n.y, n.z, 0.14, 0.34, true);
    });
  }
  fx.after(0.24, () => {
    for (let i = 1; i < nodes.length; i++) fx.line(nodes[i - 1]!.x, nodes[i - 1]!.y + 0.1, nodes[i - 1]!.z, nodes[i]!.x, nodes[i]!.y + 0.1, nodes[i]!.z, 0.16, 0.24, false);
    fx.slash(stop.x, F.oy + 1.15, stop.z, yaw, 4.4, 2.3, { tiltX: 0.55, tiltZ: 0.35, dur: 0.3 });
    for (let k = 0; k < 4; k++) fx.airCut(c.tx, c.ty + 1.35, c.tz, (k / 4) * Math.PI + 0.3, 4.6, 0.42, k % 2 === 1);
    fx.after(0.28, () => {
      fx.hitFlare(c.tx, c.ty + 1.35, c.tz, 2.4);
      fx.ring(c.tx, c.ty, c.tz, 2.8, 0.45);
    });
  });
  void o;
};

/** Thiên Kiếm Vũ: cổng trời + ấn sen mở trên đất, 46 phi kiếm rơi dốc, ấn sen/vòng trúng đất, hố mực loang. */
const thien_kiem_vu: KiemScript = (fx, c, F) => {
  const R = () => fx.rand();
  const { t } = F;
  const rad = 6.4;
  fx.array(c.tx, c.ty + 12.5, c.tz, rad * 0.95, 1.85);
  fx.array(c.tx, c.ty, c.tz, rad, 1.7, true);
  const count = 46;
  for (let i = 0; i < count; i++) {
    const a = R() * Math.PI * 2;
    const r = Math.sqrt(R()) * rad;
    const tx = c.tx + Math.cos(a) * r;
    const tz = c.tz + Math.sin(a) * r;
    const sPos = V(tx + (R() - 0.5) * 2.5, c.ty + 12.5, tz + (R() - 0.5) * 2.5);
    const ePos = V(tx, c.ty + 0.3, tz);
    fx.sword(sPos, sPos.clone().lerp(ePos, 0.4), sPos.clone().lerp(ePos, 0.7), ePos, {
      delay: 0.16 + (i / count) * 0.9,
      flightDur: 0.28,
      holdDur: 0.55,
      scale: 0.95,
      secondary: i % 3 === 0,
      ribbon: i % 5 === 0 ? 0.2 : 0,
      ring: 1.3,
      ringP: 0.25,
      plant: true,
    });
  }
  fx.after(0.55, () => {
    fx.ring(c.tx, c.ty, c.tz, 4.2, 0.8);
    fx.crater(c.tx, c.ty, c.tz, 2.8, 1.8);
  });
  void t;
};

/**
 * Vạn Kiếm Quy Tông: port demo "Vạn Kiếm Quy Tông — Thủy Mặc Tiên Kiếm" (02/12, `render/vfx/vanKiemFx.ts`): kiếm mọc thành trận sen trên không, quay mũi về
 * vùng chiêu, mưa kiếm cắm xuống, ấn trời + cự kiếm giáng (chạm đất ở `VK_T.impact` = 1,67 s, cùng mốc impact/rung/hitstop của timeline), vòm xung kích, rạn đất, kiếm tan thành mực.
 * Lúc chạm thêm bụi mực văng (`burst`, thay mảnh rơm/gỗ của demo).
 */
const van_kiem_quy_tong: KiemScript = (fx, c) => {
  fx.vanKiem().play(c.tx, c.ty, c.tz, () => fx.burst(c.tx, c.ty + 1.2, c.tz, 56, 8.5, 1.4));
};


/** Hoành Kiếm Phá Mạch (vòng #34): trận đồ tụ khí dưới chân → sóng chém ngang quét dài, rạn đất, năm mũi kiếm trồi lên, chớp + bụi mực & sóng dư chấn. */
const hoanh_kiem_pha_mach: KiemScript = (fx, c, F) => {
  const { o, off, yaw, ang } = F;
  const dist = 13;
  const start = o(1.1);
  const end = off(o(1.1), dist, 0, 0);
  fx.array(F.ox, F.oy, F.oz, 2.2, 0.45);
  for (let i = 0; i < 6; i++) {
    const k = i / 5;
    const p = start.clone().lerp(end, 1 - Math.pow(1 - k, 2));
    fx.after(k * 0.36, () => fx.slash(p.x, p.y, p.z, yaw, 3.4, 2.4, { inner: 0.44, dur: 0.28, sweep: 0 }));
  }
  const mid = start.clone().lerp(end, 0.5);
  fx.crack(mid.x, F.oy, mid.z, dist, ang, 2.4);
  for (let g = 1; g <= 5; g++) {
    const gp = start.clone().lerp(end, g / 5.2);
    fx.after(g * 0.075, () => {
      const base = V(gp.x, F.oy - 1.2, gp.z);
      const top = V(gp.x, F.oy + 2.4 + g * 0.3, gp.z);
      fx.sword(base, base, top, top, { flightDur: 0.16, holdDur: 0.5, scale: 1.1, secondary: g % 2 === 0 });
      fx.ring(gp.x, F.oy, gp.z, 2.2, 0.4);
    });
  }
  fx.after(0.18, () => {
    fx.hitFlare(c.tx, c.ty + 1.25, c.tz, 2.3);
    fx.ring(c.tx, c.ty, c.tz, 3.6, 0.5);
    fx.burst(c.tx, c.ty + 0.6, c.tz, 24, 6.2, 1.0);
  });
  fx.after(0.28, () => fx.ring(c.tx, c.ty, c.tz, 4.6, 0.55));
};

/** Kiếm Vũ Tam Điệp: ba nhát chém liên hoàn trước mục tiêu, mỗi nhát một ấn sen to dần; nhát cuối mạnh kèm gió xoáy ba dải. */
const kiem_vu_tam_diep: KiemScript = (fx, c, F) => {
  const { o, off, yaw } = F;
  const front = off(V(c.tx, c.ty + 1.15, c.tz), -1.6, 0, 0);
  for (let h = 0; h < 3; h++) {
    const last = h === 2;
    fx.after(h * 0.17, () => {
      fx.slash(front.x, front.y, front.z, yaw, last ? 6.2 : 4.6, 2.5, { tiltX: h % 2 === 0 ? 0.35 : -0.35, tiltZ: (h - 1) * 0.42, secondary: last, dur: 0.32 });
      fx.array(c.tx, c.ty, c.tz, 2.2 + h * 1.1, 0.55, last);
      if (last) {
        const end = off(o(1.0), 8.5, 0, 0);
        for (let k = 0; k < 3; k++) fx.spiral(o(1.0), end, 0.6, 2, 0.42, 0.22, k === 1, (k / 3) * Math.PI * 2);
        fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 2.4);
      }
    });
  }
};

/** Kiếm Đan Bản Mệnh: ấn sen dưới chân, rồi một thanh kiếm đan bay quỹ đạo số 8 quanh người kéo dải mực (10 s), mỗi giây bắn một kiếm vào mục tiêu. */
const kiem_dan_ban_menh: KiemScript = (fx, c) => {
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 2.8, 0.8, true);
  const orb = V();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const place = (age: number) => orb.set(a.x + Math.sin(age * 2.6) * 1.65, a.y + 1.85 + Math.sin(age * 5.2) * 0.55, a.z + Math.cos(age * 2.6) * 1.65);
  place(0);
  const rib = fx.ribbonNew(orb, 0.22, true);
  let fireAcc = 0.25;
  const slot = fx.decoAcquire();
  fx.ticker(
    'kiem_dan:' + actorKey(a),
    10,
    (dt, age, p) => {
      place(age);
      fx.ribbonPush(rib, orb, p > 0.92 ? (1 - p) / 0.08 : 1);
      e.set(0, age * 6, 0);
      q.setFromEuler(e);
      if (slot >= 0) fx.decoSword(slot, orb.x, orb.y, orb.z, q.x, q.y, q.z, q.w, 0.55, false, 1);
      fireAcc -= dt;
      if (fireAcc <= 0) {
        fireAcc = 1;
        const tgt = V(c.tx, c.ty + 1.2, c.tz);
        const p1 = orb.clone().lerp(tgt, 0.4).add(V(0, 2.2, (fx.rand() - 0.5) * 3));
        fx.sword(orb.clone(), p1, p1, tgt, { flightDur: 0.24, holdDur: 0.08, scale: 0.6, secondary: true, ribbon: 0.16 });
      }
      return true;
    },
    () => {
      fx.ribbonFree(rib);
      if (slot >= 0) fx.decoSlotClear(slot);
    },
  );
};

/** Nghịch Kiếm Chuyển Phong (vòng #34): trận đồ bật đà → mũi Long Uyên dẫn trục 6 dải xoắn khoan thẳng, chớp trúng + vệt cắt không khí + sóng chấn & bụi tung. */
const nghich_kiem_chuyen_phong: KiemScript = (fx, c, F) => {
  const { o, off } = F;
  const start = o(1.2);
  const end = off(o(1.2), 10.5, 0, 0);
  fx.array(F.ox, F.oy, F.oz, 2.0, 0.42, true);
  fx.sword(start, start.clone().lerp(end, 0.5), end, end, { flightDur: 0.24, holdDur: 0.08, scale: 1.45, ribbon: 0.3 });
  for (let i = 0; i < 3; i++) fx.spiral(start, end, 1.2, 3.2, 0.55, 0.34, i === 0, (i / 3) * Math.PI * 2);
  for (let k = 0; k < 3; k++) fx.spiral(start, off(o(1.2), 10, 0, 0), 0.6, 1.5, 0.45, 0.2, k === 1, (k / 3) * Math.PI * 2 + 0.5);
  fx.after(0.18, () => {
    fx.hitFlare(c.tx, c.ty + 1.25, c.tz, 2.2);
    fx.airCut(c.tx, c.ty + 1.3, c.tz, 0.45, 4.4, 0.35, true);
    fx.ring(c.tx, c.ty, c.tz, 3.2, 0.48);
  });
  fx.after(0.3, () => fx.burst(end.x, F.oy + 0.5, end.z, 26, 7, 1.1));
};

/** Phân Anh Kiếm Ảnh: ấn sen + sóng xung quanh người, một cự kiếm gương trong suốt lơ lửng sau lưng trong 10 s. */
const phan_anh_kiem_anh: KiemScript = (fx, c) => {
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 3.6, 0.9);
  fx.ring(a.x, a.y, a.z, 4.6, 0.45);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const slot = fx.decoAcquire();
  fx.ticker(
    'phan_anh:' + actorKey(a),
    10,
    (_dt, age, p) => {
      const fade = p > 0.9 ? (1 - p) / 0.1 : p < 0.05 ? p / 0.05 : 1;
      // cự kiếm gương: materialize/tan dần (kênh reveal) thay vì hiện đặc bật/tắt; phần hiện thật chỉ tới ~70% thân để khỏi che người
      if (slot >= 0) fx.decoSword(slot, a.x - 1.0, a.y + 2.3 + Math.sin(age * 2.2) * 0.18, a.z - 1.2, q.x, q.y, q.z, q.w, 2.7, false, 1, 1.2 * fade * 0.7);
      return true;
    },
    () => {
      if (slot >= 0) fx.decoSlotClear(slot);
    },
  );
};

/**
 * Thuấn Di Trảm (vòng #39 — 5 nhịp AAA + khe nứt mắt tối viền sáng):
 *   1. Chuẩn bị (0,00 s): kiếm bóng Long Uyên giữ tàn ảnh + trận đồ bật bước tại điểm đi + lằn mực chớp nối tới khe nứt.
 *   2. Báo hiệu (0,05 s): vòng khóa mục tiêu + khe nứt không gian mắt tối viền sáng (`fx.rift`, AetherRing pattern) xé dọc cạnh đích.
 *   3. Điểm giữ / Nén lực (0,14–0,23 s, khựng 90 ms): chớp sao 8 cánh nén tại tâm mắt tối + 2 dải xoắn hút khí vào miệng khe nứt.
 *   4. Tấn công (0,23–0,49 s): kiếm tàn ảnh lao xuyên khe nứt + 7 vệt cắt không gian nhọn hai đầu đan chữ thập + sao 8 cánh + sóng vỏ sò 12 thùy + bụi mực.
 *   5. Hậu quả (0,51 s): vũng mực loang giọt vệ tinh + 3 vết rạn chữ thập + sóng dư chấn vòng 2, khe nứt tan bằng noise erosion.
 */
const thuan_di_tram: KiemScript = (fx, c, F) => {
  const { o, off, t, yaw, ang } = F;
  const rift = off(t(2.45), -0.85, 0, 0);
  // Nhịp 1 (Anticipation): tàn ảnh kiếm + trận đồ điểm đi + lằn nối không gian
  fx.array(F.ox, F.oy, F.oz, 2.1, 0.42);
  fx.sword(o(1.55), o(1.55), o(1.55), o(1.55), { flightDur: 0.01, holdDur: 0.42, scale: 1.25, ghost: { yaw, pitch: -0.45, roll: 0.18 } });
  fx.line(F.ox, F.oy + 1.35, F.oz, rift.x, rift.y, rift.z, 0.18, 0.24, true);
  // Nhịp 2 (Telegraph): vòng khóa đích + khe nứt mắt tối viền sáng xé không gian (đáy lơ lửng sắc nhọn trên sàn)
  fx.after(0.05, () => {
    fx.ring(c.tx, c.ty, c.tz, 2.4, 0.24);
    fx.rift(rift.x, rift.y, rift.z, 1.75, 4.2, 0.86, 0.08);
  });
  // Nhịp 3 (Hold / Compression, 90 ms: 0,14 → 0,23 s): nén sao 8 cánh tại tâm mắt tối + hút xoáy mực vào miệng khe nứt
  fx.after(0.14, () => {
    fx.hitFlare(rift.x, rift.y, rift.z, 1.25, 0.095);
    fx.spiral(off(rift, -1.6, 0.6, 1.2), rift, 0.55, 1.2, 0.14, 0.16, false, 0);
    fx.spiral(off(rift, -1.6, -0.5, -1.2), rift, 0.55, 1.2, 0.14, 0.16, true, Math.PI);
  });
  // Nhịp 4 (Impact, 0,23 s): kiếm lao xuyên khe nứt + 7 nhát cắt không gian nhọn chữ thập + chớp đỉnh bùng nổ
  fx.after(0.23, () => {
    const out = off(t(1.35), 2.1, 0, 0);
    fx.sword(rift.clone(), rift.clone().lerp(out, 0.5), out, out, { flightDur: 0.14, holdDur: 0.04, scale: 1.35, secondary: true, ribbon: 0.26 });
    for (let i = 0; i < 7; i++) {
      fx.after(i * 0.036, () => fx.airCut(c.tx, c.ty + 1.45 + (fx.rand() - 0.5) * 1.1, c.tz, (i / 7) * Math.PI + 0.18, 5.8, 0.36, i % 2 === 1));
    }
    fx.after(0.23, () => {
      fx.hitFlare(c.tx, c.ty + 1.45, c.tz, 2.7);
      fx.ring(c.tx, c.ty, c.tz, 4.3, 0.5);
      fx.burst(c.tx, c.ty + 0.9, c.tz, 24, 6.8, 0.95);
    });
    // Nhịp 5 (Aftermath, 0,51 s): vũng mực giọt vệ tinh gọn quanh đích + 3 vết rạn chữ thập + sóng dư chấn vòng 2
    fx.after(0.28, () => {
      const groundY = Math.max(c.ty, F.oy);
      fx.crater(c.tx, groundY, c.tz, 2.8, 2.1);
      for (let k = 0; k < 3; k++) fx.crack(c.tx, groundY, c.tz, 3.6, ang + (k - 1) * 0.95, 1.65);
      fx.ring(c.tx, groundY, c.tz, 4.9, 0.55);
    });
  });
};

/** Thiên Kiếm Hóa Hình: dải xoắn vút lên trời, ba tia sấm, hai dải xoắn quấn cự kiếm giáng xuống; chạm → vòng chấn, hố mực, rạn tỏa, mười hai mũi kiếm trồi vòng ngoài, ba đợt dư chấn. */
const thien_kiem_hoa_hinh: KiemScript = (fx, c, F) => {
  const { o, t } = F;
  fx.spiral(o(1.2), t(22), 1.2, 2.8, 0.5 * 2.5, 0.38, false, 0);
  fx.after(0.45, () => {
    for (let k = 0; k < 3; k++) {
      fx.after(k * 0.09, () => {
        const a = (k / 3) * Math.PI * 2;
        const x = c.tx + Math.cos(a) * 3.8;
        const z = c.tz + Math.sin(a) * 3.8;
        fx.line(x, c.ty + 24, z, x, c.ty, z, 0.5, 0.45, k % 2 === 1);
      });
    }
    fx.spiral(t(24), t(0.5), 4.0, 3.0, 0.72, 0.5, false, 0);
    fx.spiral(t(24), t(0.5), 4.0, 3.0, 0.72, 0.5, true, Math.PI);
    fx.giant(c.tx, c.ty, c.tz, {
      scale: 8.1,
      fromY: c.ty + 24,
      toY: c.ty + 3.6,
      dur: 2.4,
      fallFrac: 0.18,
      beam: true,
      secondary: false,
      onHit: () => {
        fx.ring(c.tx, c.ty, c.tz, 13, 0.9);
        fx.ring(c.tx, c.ty, c.tz, 14.5, 0.62);
        fx.crater(c.tx, c.ty, c.tz, 11.5, 3.6);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          fx.crack(c.tx + Math.cos(a) * 5.8, c.ty, c.tz + Math.sin(a) * 5.8, 6.0, a, 2.4);
          const sx = c.tx + Math.cos(a) * 6.2;
          const sz = c.tz + Math.sin(a) * 6.2;
          const b = V(sx, c.ty - 1.5, sz);
          const top = V(sx, c.ty + 3.4, sz);
          fx.sword(b, b, top, top, { flightDur: 0.2, holdDur: 1.0, scale: 1.3, secondary: k % 2 === 0 });
        }
        for (let aw = 1; aw <= 3; aw++) fx.after(aw * 0.32, () => fx.ring(c.tx, c.ty, c.tz, 6 + aw * 2.5, 0.55));
      },
    });
  });
};

/** Ngự Kiếm Trận (tư thế 10 s): ấn sen dưới chân, vòng xung kích 4,2 m, mười hai sợi chỉ dựng đứng quanh người (`case 'ngu_kiem_tran'` của v4). */
const ngu_kiem_tran: KiemScript = (fx, c) => {
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 3.4, 0.9);
  fx.ring(a.x, a.y + 1.65, a.z, 4.2, 0.45);
  for (let k = 0; k < 12; k++) {
    const ang = (k / 12) * Math.PI * 2;
    const x = a.x + Math.cos(ang) * 1.9;
    const z = a.z + Math.sin(ang) * 1.9;
    fx.line(x, a.y + 0.1, z, x, a.y + 3.2, z, 0.2, 0.38, k % 2 === 1);
  }
};

/** Trận Kiếm (tách kiếm): một thanh trong 12 kiếm tư thế lao tới kèm hai kiếm sườn, hai vành gió, chớp trúng (`case 'tran_kiem'`). */
const tran_kiem: KiemScript = (fx, c, F) => {
  const a = c.actor;
  const idx = Math.floor(fx.rand() * 12);
  const ang = (idx / 12) * Math.PI * 2;
  const start = V(a.x + Math.cos(ang) * 1.9, a.y + 1.85, a.z + Math.sin(ang) * 1.9);
  const end = V(c.tx, c.ty + 1.25, c.tz);
  const dir = end.clone().sub(start).normalize();
  for (let i = 0; i < 2; i++) {
    fx.after(i * 0.055, () => {
      const s0 = start.clone().addScaledVector(dir, 0.8 + i * 0.6);
      fx.plane(1, s0.x + dir.x * 2.7, s0.y + dir.y * 2.7, s0.z + dir.z * 2.7, 2.6, 2.6, 0.3, { dir, secondary: i === 1 });
    });
  }
  fx.sword(start, start.clone().lerp(end, 0.5).add(V(0, 1.1, 0)), end, end, {
    flightDur: 0.24,
    holdDur: 0.15,
    scale: 1.22,
    ribbon: 0.24,
    ring: 1.9,
    ringP: 0.3,
  });
  const side = V(-F.fz, 0, F.fx);
  for (const flank of [-1, 1]) {
    const fs = start.clone().addScaledVector(side, flank * 0.75);
    const fm = fs.clone().lerp(end, 0.5).addScaledVector(side, flank * 1.1).add(V(0, 0.85, 0));
    fx.sword(fs, fm, end, end, { delay: 0.04, flightDur: 0.24, holdDur: 0.08, scale: 0.78, secondary: true, ribbon: 0.14 });
  }
  fx.after(0.24, () => fx.hitFlare(end.x, end.y, end.z, 1.55));
};

/** Trận Kiếm Trảm (hợp thể, vòng #34): trận đồ tụ khí + 12 sợi chỉ thu về ngực → chém chéo cung lớn 7,2 m, hố đất, 3 tia rạn, vòng xung kích, chớp lõi & bụi văng. */
const tran_kiem_tram: KiemScript = (fx, c, F) => {
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 2.6, 0.45, true);
  for (let k = 0; k < 12; k++) {
    const ang = (k / 12) * Math.PI * 2;
    fx.line(a.x + Math.cos(ang) * 1.9, a.y + 1.8, a.z + Math.sin(ang) * 1.9, a.x, a.y + 1.6, a.z, 0.2, 0.24, true);
  }
  fx.after(0.22, () => {
    const p = V(a.x + F.fx * 2.2, a.y + 1.25, a.z + F.fz * 2.2);
    fx.slash(p.x, p.y, p.z, F.yaw, 7.2, 2.4, { dur: 0.36, secondary: true });
    fx.slash(p.x, p.y + 0.15, p.z, F.yaw, 5.8, 2.1, { tiltZ: -0.25, dur: 0.28 });
    fx.crater(c.tx, c.ty, c.tz, 4.8, 1.8);
    fx.ring(c.tx, c.ty, c.tz, 5.2, 0.65);
    fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 2.6);
    fx.burst(c.tx, c.ty + 0.8, c.tz, 30, 7.2, 1.15);
    for (let k = -1; k <= 1; k++) fx.crack(c.tx, c.ty, c.tz, 4.2, F.ang + k * 0.48, 1.4);
  });
};

/** Trận Kiếm Vũ (mandala, vòng #34): 12 kiếm vút lên trời → cổng trời + ấn mặt đất mở đồng thời, 24 kiếm giáng xuống kèm sóng chấn, hố mực & bụi kiếm khí lúc cao trào. */
const tran_kiem_vu: KiemScript = (fx, c) => {
  const a = c.actor;
  for (let k = 0; k < 12; k++) {
    const ang = (k / 12) * Math.PI * 2;
    const p0 = V(a.x + Math.cos(ang) * 1.9, a.y + 1.8, a.z + Math.sin(ang) * 1.9);
    fx.sword(p0, p0.clone().setY(a.y + 8), V(c.tx, c.ty + 12, c.tz), V(c.tx, c.ty + 12.5, c.tz), { flightDur: 0.28, holdDur: 0.02, scale: 0.9 });
  }
  fx.after(0.28, () => {
    fx.array(c.tx, c.ty + 12.2, c.tz, 6.2, 1.4, true);
    fx.array(c.tx, c.ty, c.tz, 6.0, 1.3);
    const R = () => fx.rand();
    for (let i = 0; i < 24; i++) {
      const ang = R() * Math.PI * 2;
      const r = Math.sqrt(R()) * 5.8;
      const tx = c.tx + Math.cos(ang) * r;
      const tz = c.tz + Math.sin(ang) * r;
      fx.sword(V(tx, c.ty + 12.2, tz), V(tx, c.ty + 8, tz), V(tx, c.ty + 4, tz), V(tx, c.ty + 0.3, tz), {
        delay: (i / 24) * 0.55,
        flightDur: 0.24,
        holdDur: 0.4,
        scale: 1.05,
        secondary: i % 2 === 0,
        ring: i % 4 === 0 ? 1.5 : 0,
        ringP: 0.3,
        plant: true,
      });
    }
    fx.after(0.3, () => {
      fx.ring(c.tx, c.ty, c.tz, 5.4, 0.72);
      fx.crater(c.tx, c.ty, c.tz, 3.6, 1.6);
      fx.burst(c.tx, c.ty + 0.8, c.tz, 28, 6.8, 1.1);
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
 * Lôi Đình Nhất Kiếm (chiêu chung, tiêu hết Kiếm Ý): giơ kiếm dồn lôi (trận đồ dưới chân + dải xoắn lên trời), cột sáng mảnh trên mục tiêu,
 * rồi MỘT thanh kiếm sét bổ thẳng xuống đúng mốc trúng (0,3 s) kèm tia sét gãy khúc; mỗi Kiếm Ý thêm một tia sét phụ quanh mục tiêu.
 */
const loi_dinh_nhat_kiem: KiemScript = (fx, c, F) => {
  const { o, t } = F;
  fx.array(F.ox, F.oy, F.oz, 2.2, 0.6, true);
  fx.spiral(o(0.4), o(7), 0.55, 2.2, 0.3, 0.2, false, 0);
  fx.after(0.1, () => fx.pillar(c.tx, c.ty, c.tz, 0.8, 18, 0.4, true));
  // thanh kiếm sét: từ trên cao bổ xuống, chạm đất đúng mốc trúng của mô phỏng
  const top = t(15);
  const end = t(0.3);
  fx.sword(top, top.clone().lerp(end, 0.35), top.clone().lerp(end, 0.7), end, { delay: 0.14, flightDur: 0.16, holdDur: 0.45, scale: 1.7, ribbon: 0.3, plant: true });
  fx.after(0.16, () => bolt(fx, t(16), t(0.1), 7, 0.9, 0.5, 0.32, true));
  fx.after(0.3, () => {
    bolt(fx, t(14), t(0.1), 6, 1.2, 0.32, 0.28, true);
    fx.hitFlare(c.tx, c.ty + 1.3, c.tz, 2.8);
    fx.ring(c.tx, c.ty, c.tz, 3.8, 0.55);
    fx.crater(c.tx, c.ty, c.tz, 1.0, 0.9);
    for (let k = 0; k < 5; k++) fx.crack(c.tx, c.ty, c.tz, 3.2, (k / 5) * Math.PI * 2 + 0.3, 1.2);
    fx.burst(c.tx, c.ty, c.tz, 28, 6.5, 1.1);
    // Kiếm Ý đã tiêu: mỗi điểm một tia sét phụ rơi quanh mục tiêu
    const extra = Math.min(5, Math.max(0, c.kiemY ?? 0));
    for (let k = 0; k < extra; k++) {
      const a = (k / Math.max(1, extra)) * Math.PI * 2 + fx.rand() * 0.6;
      const r = 2.2 + fx.rand() * 1.6;
      const x = c.tx + Math.cos(a) * r;
      const z = c.tz + Math.sin(a) * r;
      fx.after(0.05 + k * 0.06, () => {
        bolt(fx, V(x + (fx.rand() - 0.5) * 2, c.ty + 12, z + (fx.rand() - 0.5) * 2), V(x, c.ty + 0.1, z), 5, 0.7, 0.16, 0.24, k % 2 === 0);
        fx.ring(x, c.ty, z, 1.4, 0.35);
      });
    }
  });
};

/**
 * Linh Khí Hộ Thể (chiêu chung, khiên): trận đồ bảo hộ dưới chân + linh khí xoắn quanh thân, rồi sáu thanh kiếm hộ thân trồi lên quanh người
 * (đủ cao đúng mốc khiên 0,38 s), quay chậm và bám theo người ~1,6 s; vành sáng bao thân lúc khiên lên.
 */
const linh_khi_ho_the: KiemScript = (fx, c, F) => {
  const { o } = F;
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 2.4, 1.0, true);
  fx.spiral(o(0.1), o(3.2), 1.2, 2.0, 0.42, 0.18, false, 0);
  fx.spiral(o(0.1), o(3.2), 1.2, 2.0, 0.42, 0.18, true, Math.PI);
  // sáu kiếm hộ thân mũi chĩa lên, quay chậm quanh người và BÁM THEO người (người chơi idle chạy đi ngay sau khi ra chiêu)
  const n = 6;
  const R = 1.35;
  const up = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const slots = Array.from({ length: n }, () => fx.decoAcquire());
  fx.ticker(
    'ho_the:' + actorKey(a),
    1.6,
    (_dt, age, p) => {
      const rise = Math.min(1, Math.max(0, (age - 0.2) / 0.18)); // trồi lên từ 0,2 s, đủ cao đúng mốc khiên 0,38 s
      const fade = p > 0.75 ? (1 - p) / 0.25 : 1;
      for (let k = 0; k < n; k++) {
        const sl = slots[k]!;
        if (sl < 0) continue;
        const ang = (k / n) * Math.PI * 2 + age * 1.4;
        fx.decoSword(sl, a.x + Math.cos(ang) * R, a.y - 0.6 + rise * 1.4, a.z + Math.sin(ang) * R, up.x, up.y, up.z, up.w, 0.75, k % 2 === 0, 1, 2 * rise * fade);
      }
      return true;
    },
    () => {
      for (const sl of slots) if (sl >= 0) fx.decoSlotClear(sl);
    },
  );
  fx.after(0.38, () => {
    fx.plane(1, a.x, a.y + 1.2, a.z, 3.4, 3.4, 0.6, { billboard: true, secondary: true });
    fx.ring(a.x, a.y, a.z, 2.6, 0.5);
    fx.hitFlare(a.x, a.y + 1.2, a.z, 1.4, 0.3);
  });
};

/**
 * Hồi Nguyên Thuật (chiêu chung, hồi máu): linh khí từ đất bốc lên quanh người (hạt bay ngược lên chậm), dải xoắn mảnh ôm thân,
 * đúng mốc hồi (0,4 s) hai tia kim tuyến mảnh dựng đứng + vòng tỏa ở chân, kết bằng chớp nhẹ ở ngực.
 */
const hoi_nguyen_thuat: KiemScript = (fx, c, F) => {
  const { o } = F;
  const a = c.actor;
  fx.array(a.x, a.y, a.z, 2.0, 1.2, true);
  fx.spiral(o(0), o(3.4), 0.9, 2.5, 0.8, 0.14, false, 0);
  fx.spiral(o(0), o(3.4), 0.9, 2.5, 0.8, 0.14, true, Math.PI);
  for (let i = 0; i < 24; i++) {
    fx.after((i / 24) * 0.6, () => {
      const ang = fx.rand() * Math.PI * 2;
      const r = 0.6 + fx.rand() * 1.2;
      fx.spark(a.x + Math.cos(ang) * r, a.y + 0.1, a.z + Math.sin(ang) * r, -Math.cos(ang) * 0.4, 1.6 + fx.rand() * 1.2, -Math.sin(ang) * 0.4, 0.9 + fx.rand() * 0.4, 1.5, 0.8);
    });
  }
  fx.after(0.4, () => {
    fx.line(a.x, a.y, a.z, a.x, a.y + 4.5, a.z, 0.12, 0.6, true);
    fx.line(a.x + 0.25, a.y + 0.2, a.z, a.x + 0.25, a.y + 3.4, a.z, 0.07, 0.5, true);
    fx.ring(a.x, a.y, a.z, 2.4, 0.6);
    fx.hitFlare(a.x, a.y + 1.3, a.z, 1.5, 0.35);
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
