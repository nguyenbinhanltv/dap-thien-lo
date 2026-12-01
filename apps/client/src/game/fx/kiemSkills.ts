import * as THREE from 'three/webgpu';
import { type KiemFx } from '../../render/vfx/kiemFx';

/**
 * Kịch bản VFX từng chiêu Kiếm tu, port 1–1 từ `castSkill` của demo Gemini (`lac-kiem-quyet-gemini.html`). Chỉ là hình: sát thương, hồi chiêu, tài nguyên
 * (Kiếm Ý/Kiếm Ấn) do server/mô phỏng quyết định; `setTimeout` của demo → `fx.after`; `damageEnemy/addKiemY` bỏ.
 *
 * Hệ tọa độ demo: người ra chiêu bên -x, mục tiêu bên +x (tiến = +x, ngang = z). Ở game quy về hướng nhắm: `off(base, dx, dy, dz)` = tiến dx, cao dy, ngang dz.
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
  | 'tran_kiem_vu';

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
}

/**
 * Trễ HIỂN THỊ số sát thương (giây replay) sau mốc `hitAt` của mô phỏng, để số và cái chết khớp lúc kiếm chạm thật (quyết định 01/12: chỉ trễ ở replay client,
 * KHÔNG đổi `hitAt`/mô phỏng). Giá trị = thời điểm va chạm của kịch bản trừ `hitAt` của chiêu (`methods.json`): Vạn Kiếm cự kiếm 2,15 s − 0,5 s...
 */
export const KIEM_HIT_DELAY: Readonly<Record<string, number>> = {
  skl_van_kiem_quy_tong: 1.65,
  skl_thien_kiem_vu: 0.4,
  skl_kiem_khi_tram: 0.28,
  skl_phi_kiem_truy_hon: 0.4,
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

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
  return { ox, oy, oz, fx, fz, lx, lz, len, o, t, off, yaw };
}


/** Bộ đổi tọa độ theo hướng nhắm (xem `frame`). */
export type KiemFrame = ReturnType<typeof frame>;
/** Một kịch bản chiêu: mỗi chiêu MỘT hàm; thay/thêm chiêu = sửa/đăng ký trong `KIEM_SCRIPTS`, không đụng engine. */
export type KiemScript = (fx: KiemFx, c: KiemCtx, F: KiemFrame) => void;

/** basic */
const basic: KiemScript = (fx, _c, F) => {
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  const toT = (k: number) => o().lerp(t(), k);
  void R; void toT; void off; void yaw;
    // Song Cung Kiếm: hai nhát trăng khuyết nối nhau.
    fx.slash(F.ox, F.oy + 1.15, F.oz, yaw, 5.4, 2.0, { tiltX: 0.22, dur: 0.3 });
    fx.after(0.07, () => fx.slash(F.ox, F.oy + 1.15, F.oz, yaw + 0.2, 4.8, 1.8, { tiltX: -0.25, secondary: true, dur: 0.28 }));
};

/** kiem_khi_tram */
const kiem_khi_tram: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  const toT = (k: number) => o().lerp(t(), k);
  void R; void toT; void off; void yaw;
    fx.array(F.ox, F.oy, F.oz, 2.2, 0.85);
    fx.after(0.16, () => {
      const end = off(o(1.2), 10.6, 0, 0);
      fx.spiral(o(1.2), end, 1.1, 2.0, 0.55, 0.24, false, 0);
      fx.spiral(o(1.2), end, 1.1, 2.0, 0.55, 0.2, true, Math.PI);
      // sóng trăng khuyết lao tới (demo: một lưới trượt; ở đây chuỗi nhát instanced dọc đường)
      for (let i = 0; i < 6; i++) {
        const k = i / 5;
        const p = o(1.2).lerp(end, 1 - Math.pow(1 - k, 2));
        fx.after(k * 0.4, () => fx.slash(p.x, p.y, p.z, yaw, 2.6, 2.1, { inner: 0.42, dur: 0.22, sweep: 0 }));
      }
      fx.after(0.24, () => fx.ring(c.tx, c.ty, c.tz, 3.4, 0.55));
    });
};

/** phi_kiem_truy_hon */
const phi_kiem_truy_hon: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  const toT = (k: number) => o().lerp(t(), k);
  void R; void toT; void off; void yaw;
    const p0 = o(1.7);
    const p1 = off(toT(0.32), 0, 4.2, -4.2);
    const p2 = off(toT(0.72), 0, 2.6, 3.8);
    const p3 = t(0.35);
    fx.sword(p0, p1, p2, p3, { delay: 0.12, flightDur: 0.58, holdDur: 0.8, scale: 1.5, secondary: true, ribbon: 0.36, ring: 3.0, sparks: 24 });
    const n = Math.min(3, c.marks ?? 0);
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const c1 = off(toT(0.35), 0, 3 + i * 0.9, side * (3.6 + i));
      const c2 = off(toT(0.75), 0, 1.8, -side * 2.8);
      fx.sword(p0, c1, c2, t(0.4), { delay: 0.22 + i * 0.12, flightDur: 0.52, holdDur: 0.5, scale: 1.1, ribbon: 0.24, ring: 1.6 });
    }
};

/** kiem_anh_bo */
const kiem_anh_bo: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  const toT = (k: number) => o().lerp(t(), k);
  void R; void toT; void off; void yaw;
    const stop = off(t(), -1.5, 0, 0);
    // dải lụa bám người đang lướt + 5 kiếm bóng dọc đường S
    fx.follow(c.actor, 1.2, 0.55, 0.42, false, 0.55);
    for (let i = 0; i < 5; i++) {
      const k = i / 4;
      const pos = V(F.ox + (stop.x - F.ox) * k, F.oy + 1.15, F.oz + (stop.z - F.oz) * k);
      const side = Math.sin(k * Math.PI * 2) * 1.4;
      pos.x += F.lx * side;
      pos.z += F.lz * side;
      fx.sword(pos, pos, pos, pos, { flightDur: 0.001, holdDur: 0.6 + k * 0.15, scale: 1.35, ghost: { yaw, pitch: 0.32, roll: 0.22 } });
    }
    fx.after(0.2, () => {
      for (const tilt of [0.62, -0.62]) fx.plane(0, c.tx, c.ty + 1.3, c.tz, 5.0, 0.48, 0.34, { rotZ: tilt, billboard: true, mode: 1 });
      fx.ring(c.tx, c.ty, c.tz, 2.8, 0.45);
    });
};

/** thien_kiem_vu */
const thien_kiem_vu: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  const toT = (k: number) => o().lerp(t(), k);
  void R; void toT; void off; void yaw;
    // lốc xoáy kiếm: trận đồ trên đất, phễu xoắn từ trời, 64 phi kiếm rơi xoáy
    fx.array(c.tx, c.ty, c.tz, 6.0, 2.0);
    const sky = t(12.5);
    fx.spiral(sky, t(0.2), 4.2, 2.5, 1.35, 0.34, false, 0);
    fx.spiral(sky, t(0.2), 4.2, 2.5, 1.35, 0.3, true, Math.PI);
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 6 + R() * 0.5;
      const r = 0.8 + Math.sqrt(R()) * 5.2;
      const tx = c.tx + Math.cos(a) * r;
      const tz = c.tz + Math.sin(a) * r;
      const p0 = V(c.tx + Math.cos(a - 1.4) * (r + 1.8), c.ty + 11.5 + R() * 3.5, c.tz + Math.sin(a - 1.4) * (r + 1.8));
      const p1 = V(c.tx + Math.cos(a - 0.7) * (r + 0.8), c.ty + 7.2, c.tz + Math.sin(a - 0.7) * (r + 0.8));
      fx.sword(p0, p1, V(tx, c.ty + 3.2, tz), V(tx, c.ty + 0.1, tz), { delay: 0.08 + (i / 64) * 0.65, flightDur: 0.38, holdDur: 0.4, scale: 0.72, ribbon: i % 8 === 0 ? 0.2 : 0, ring: 1.2, ringP: 0.35 });
    }
};

/** van_kiem_quy_tong */
const van_kiem_quy_tong: KiemScript = (fx, c, F) => {
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  const toT = (k: number) => o().lerp(t(), k);
  void R; void toT; void off; void yaw;
    // Khai Trận → Kiếm Hà Du Long → Vạn Kiếm Triều Bái → Cự Kiếm Giáng Lâm
    fx.array(F.ox, F.oy, F.oz, 3.8, 4.6);
    fx.array(c.tx, c.ty, c.tz, 6.4, 5.2, true);
    fx.spiral(o(0.2), o(11.5), 2.4, 2.5, 1.35, 0.35, false, 0);
    fx.spiral(o(0.2), o(11.5), 2.4, 2.5, 1.35, 0.35, true, Math.PI);
    fx.after(0.36, () => {
      const org = o(1.2);
      // 48 kiếm vòng lễ (bán kính 5,4–6,8)
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const r = 5.4 + (i % 2) * 1.4;
        const tx = c.tx + Math.cos(a) * r;
        const tz = c.tz + Math.sin(a) * r;
        const halo = V(c.tx + Math.cos(a) * 3.8, c.ty + 12.8 + (i % 3) * 1.1, c.tz + Math.sin(a) * 3.8);
        const c1 = halo.clone().add(V(Math.cos(a + 0.6) * 2.5, -2.5, Math.sin(a + 0.6) * 2.5));
        const c2 = V(tx + Math.cos(a) * 1.2, c.ty + 4.0, tz + Math.sin(a) * 1.2);
        fx.sword(halo, c1, c2, V(tx, c.ty + 0.32, tz), {
          dragon: { ox: org.x, oy: org.y, oz: org.z, angle: a, rad: 2.2 },
          appearTime: 0.04 + (i / 48) * 0.35,
          delay: 0.95 + (i / 48) * 0.45,
          flightDur: 0.38,
          holdDur: 2.2,
          scale: 1.15,
          secondary: i % 2 === 0,
          ribbon: i % 4 === 0 ? 0.24 : 0,
        });
      }
      // 230 kiếm mưa hình nón
      for (let i = 0; i < 230; i++) {
        const a = R() * Math.PI * 2;
        const r = Math.sqrt(R()) * 4.8;
        const tx = c.tx + Math.cos(a) * r;
        const tz = c.tz + Math.sin(a) * r;
        const hr = 1.2 + R() * 5.2;
        const halo = V(c.tx + Math.cos(a) * hr, c.ty + 10.2 + R() * 6.2, c.tz + Math.sin(a) * hr);
        const c1 = halo.clone().lerp(V(tx, c.ty + 5.5, tz), 0.45).add(V(Math.sin(a) * 1.8, 0.8, Math.cos(a) * 1.8));
        fx.sword(halo, c1, V(tx, c.ty + 3.0, tz), V(tx, c.ty + 0.14, tz), {
          dragon: { ox: org.x, oy: org.y - 0.2, oz: org.z, angle: a, rad: 1.6 + R() * 1.5 },
          appearTime: 0.06 + R() * 0.45,
          delay: 0.95 + (i / 230) * 0.85,
          flightDur: 0.34 + R() * 0.1,
          holdDur: 1.25,
          scale: 0.78 + R() * 0.35,
          ribbon: i % 24 === 0 ? 0.2 : 0,
          ring: 1.15,
          ringP: 0.18,
        });
      }
      // Cự Kiếm giáng lâm, hai dải xoắn quấn thân
      fx.after(1.35, () => {
        fx.spiral(t(22), t(0.2), 2.4, 3.0, 1.25, 0.46, false, 0);
        fx.spiral(t(22), t(0.2), 2.4, 3.0, 1.25, 0.46, true, Math.PI);
        fx.giant(c.tx, c.ty, c.tz, {
          scale: 6.5,
          fromY: c.ty + 22,
          toY: c.ty + 3,
          dur: 2.2,
          fallFrac: 0.2,
          beam: true,
          secondary: true,
          onHit: () => {
            fx.ring(c.tx, c.ty, c.tz, 8.2, 1.0);
            fx.ring(c.tx, c.ty, c.tz, 5.0, 0.72);
            fx.burst(c.tx, c.ty, c.tz, 64, 11.5, 1.55);
          },
        });
      });
    });
};

// ======== PR-B: nhánh 7 chiêu ========

/** Hoành Kiếm Phá Mạch: nhát chém ngang rộng + dải xoắn + khe nứt đất. */
const hoanh_kiem_pha_mach: KiemScript = (fx, c, F) => {
  const { o, off, yaw } = F;
  fx.after(0.16, () => {
    const end = off(o(1.0), 12.5, 0, 0);
    fx.slash(F.ox, F.oy + 1.15, F.oz, yaw, 6.8, 1.5, { inner: 0.35, dur: 0.45 });
    fx.spiral(o(1.0), end, 1.6, 2.5, 0.65, 0.36, false, 0);
    const mid = o(0).lerp(end, 0.5);
    fx.plane(0, mid.x, c.ty + 0.05, mid.z, 0.6, 12.8, 1.5, { yaw, flat: true, secondary: true, mode: 2 });
  });
};

/** Kiếm Vũ Tam Điệp: ba nhát liên hoàn, nhát cuối vàng và to. */
const kiem_vu_tam_diep: KiemScript = (fx, c, F) => {
  const { yaw } = F;
  const slashes = [
    { delay: 0, tiltX: 0.4, tiltZ: 0.25, radius: 5.0, sec: false },
    { delay: 0.14, tiltX: -0.4, tiltZ: -0.25, radius: 5.5, sec: false },
    { delay: 0.29, tiltX: 0.06, tiltZ: 0, radius: 6.8, sec: true },
  ];
  slashes.forEach((sl, idx) => {
    const go = () => {
      fx.slash(F.ox, F.oy + 1.15, F.oz, yaw, sl.radius, 2.4, { tiltX: sl.tiltX, tiltZ: sl.tiltZ, secondary: sl.sec, dur: 0.4 });
      if (idx === 2) fx.ring(c.tx, c.ty, c.tz, 3.6, 0.55);
    };
    if (sl.delay > 0) fx.after(sl.delay, go);
    else go();
  });
};

/** Kiếm Đan Bản Mệnh: quả cầu + phi kiếm bay quỹ đạo số 8 quanh người, dải lụa theo sau, mỗi giây bắn một kiếm vào mục tiêu (10 s). */
const kiem_dan_ban_menh: KiemScript = (fx, c, F) => {
  const orb = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  let rib = -1;
  let fireAcc = 0.15;
  const a = c.actor;
  const place = (age: number) => {
    const ang = age * 2.6;
    orb.set(a.x + Math.sin(ang) * 1.65, a.y + 1.85 + Math.sin(ang * 2) * 0.55, a.z + Math.cos(ang) * 1.65);
    return ang;
  };
  place(0);
  rib = fx.ribbonNew(orb, 0.22, true);
  fx.ticker(
    'kiem_dan',
    10,
    (dt, age, p) => {
      const ang = place(age);
      fx.ribbonPush(rib, orb, p > 0.92 ? (1 - p) / 0.08 : 1);
      // quả cầu (tấm phẳng kiểu 2 mỗi khung bằng khe deco kiếm xoay) + kiếm đan
      e.set(0, age * 6, 0);
      q.setFromEuler(e);
      fx.decoSword(0, orb.x, orb.y, orb.z, q.x, q.y, q.z, q.w, 0.5, false, 1.4);
      void ang;
      fireAcc -= dt;
      if (fireAcc <= 0) {
        fireAcc = 1;
        const p0 = orb.clone();
        const p1 = p0.clone().lerp(new THREE.Vector3(c.tx, c.ty + 1.2, c.tz), 0.4).add(new THREE.Vector3(0, 2.2, (fx.rand() - 0.5) * 3));
        fx.sword(p0, p1, p1, new THREE.Vector3(c.tx, c.ty + 1.2, c.tz), { flightDur: 0.24, holdDur: 0.08, scale: 0.6, secondary: true, ribbon: 0.16 });
      }
      return true;
    },
    () => {
      fx.ribbonFree(rib);
      fx.decoSlotClear(0);
    },
  );
  void F;
};

/** Nghịch Kiếm Chuyển Phong: lốc ba dải xoắn dọc đường lướt, tia lửa ở mục tiêu. */
const nghich_kiem_chuyen_phong: KiemScript = (fx, c, F) => {
  const { o, off, t } = F;
  const end = off(o(1.1), 10.5, 0, 0);
  for (let k = 0; k < 3; k++) fx.spiral(o(1.1), end, 1.35, 3.5, 0.55, 0.3, k === 0, (k / 3) * Math.PI * 2);
  fx.after(0.15, () => fx.burst(c.tx, c.ty, c.tz, 28, 8, 1.1));
  void t;
};

/** Phân Anh Kiếm Ảnh: trận đồ dưới chân + cự kiếm gương trong suốt lơ lửng sau lưng 10 s. */
const phan_anh_kiem_anh: KiemScript = (fx, c) => {
  fx.array(c.actor.x, c.actor.y, c.actor.z, 2.6, 1.2, true);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const a = c.actor;
  fx.ticker(
    'phan_anh',
    10,
    (_dt, age, p) => {
      const fade = p > 0.9 ? (1 - p) / 0.1 : p < 0.05 ? p / 0.05 : 1;
      fx.decoSword(1, a.x - 1.0, a.y + 2.3 + Math.sin(age * 2.2) * 0.18, a.z - 1.2, q.x, q.y, q.z, q.w, 2.7, false, 0.45 * fade);
      return true;
    },
    () => fx.decoSlotClear(1),
  );
};

/** Thuấn Di Trảm: tia lửa ở chỗ đi, vết rạn không gian cạnh mục tiêu, dải xoắn từ trên cao rơi xuống. */
const thuan_di_tram: KiemScript = (fx, c, F) => {
  const { o, off, t } = F;
  fx.burst(F.ox, F.oy + 1.2, F.oz, 22, 6, 1.0);
  const rift = off(t(1.65), -0.85, 0, 0);
  fx.spiral(new THREE.Vector3(rift.x, rift.y + 2.55, rift.z), new THREE.Vector3(rift.x, c.ty + 0.1, rift.z), 0.7, 2.0, 0.55, 0.28, false, 0);
  fx.plane(3, rift.x, rift.y, rift.z, 0.9, 4.6, 0.58, { billboard: true, mode: 3 });
  fx.plane(0, rift.x, rift.y, rift.z, 0.32, 4.2, 0.58, { billboard: true, mode: 3 });
  fx.after(0.135, () => fx.ring(c.tx, c.ty, c.tz, 3.2, 0.5));
  void o;
};

/** Thiên Kiếm Hóa Hình: trận đồ lớn + hai dải xoắn quấn cự kiếm giáng xuống (song long). */
const thien_kiem_hoa_hinh: KiemScript = (fx, c, F) => {
  const { t } = F;
  fx.array(c.tx, c.ty, c.tz, 7.5, 2.5, true);
  fx.spiral(t(22), t(0.2), 2.8, 3.5, 1.35, 0.5, false, 0);
  fx.spiral(t(22), t(0.2), 2.8, 3.5, 1.35, 0.5, true, Math.PI);
  fx.giant(c.tx, c.ty, c.tz, {
    scale: 7.0,
    fromY: c.ty + 22,
    toY: c.ty + 3,
    dur: 1.9,
    fallFrac: 0.22,
    beam: false,
    secondary: false,
    onHit: () => {
      fx.ring(c.tx, c.ty, c.tz, 9.5, 1.05);
      fx.ring(c.tx, c.ty, c.tz, 5.8, 0.78);
      fx.burst(c.tx, c.ty, c.tz, 68, 12, 1.6);
    },
  });
};

/** Bảng kịch bản theo khóa chiêu (chiêu chưa có = không làm gì). Đổi bản chiêu: thay hàm tương ứng ở đây. */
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
};

/** Phát chiêu `key`. */
export function castKiem(fx: KiemFx, key: KiemKey, c: KiemCtx): void {
  const script = KIEM_SCRIPTS[key];
  if (!script) return;
  fx.floorY = c.ty;
  script(fx, c, frame(c));
}
