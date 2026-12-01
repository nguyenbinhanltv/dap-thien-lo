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

/** Phát chiêu `key` (chỉ các chiêu đã port; chiêu khác không làm gì). */
export function castKiem(fx: KiemFx, key: KiemKey, c: KiemCtx): void {
  const F = frame(c);
  const { o, t, off, yaw } = F;
  const R = () => fx.rand();
  fx.floorY = c.ty;
  const toT = (k: number) => o().lerp(t(), k);
  switch (key) {
    case 'basic': {
      // Song Cung Kiếm: hai nhát trăng khuyết nối nhau.
      fx.slash(F.ox, F.oy + 1.15, F.oz, yaw, 5.4, 2.0, { tiltX: 0.22, dur: 0.3 });
      fx.after(0.07, () => fx.slash(F.ox, F.oy + 1.15, F.oz, yaw + 0.2, 4.8, 1.8, { tiltX: -0.25, secondary: true, dur: 0.28 }));
      break;
    }
    case 'kiem_khi_tram': {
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
      break;
    }
    case 'phi_kiem_truy_hon': {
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
      break;
    }
    case 'kiem_anh_bo': {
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
      break;
    }
    case 'thien_kiem_vu': {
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
      break;
    }
    case 'van_kiem_quy_tong': {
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
      break;
    }
    default:
      break;
  }
}
