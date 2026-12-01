// S3 (kế hoạch animation Tu Tiên): ngự kiếm — kiếm rời tay, bay theo quỹ đạo điều khiển bằng code rồi quay về vỏ. Chỉ là phần DIỄN ở client:
// luật trúng/sát thương vẫn do server (nhật ký trận) quyết định; mốc thời gian bám timeline fx của bộ VFX Kiếm tu (phát từ lúc clip bắt đầu, nhân `rate`).
// Thuần toán học (không three-scene): `swordPose(plan, u, ...)` trả vị trí + hướng mũi + hướng lưỡi trong hệ nhân vật (m; +Y lên, +Z trước mặt, +X là bên TRÁI).
import * as THREE from 'three/webgpu';

/** Kiểu bay. */
export type FlightKind = 'phi_kiem' | 'ult' | 'win' | 'truy' | 'orbit';

export interface FlightPlan {
  kind: FlightKind;
  /** Giây (đồng hồ clip, trước khi nhân rate) kiếm rời tay. */
  detach: number;
  /** Giây kiếm chạm đích / mốc trúng (khớp `hit[0]` của pose). */
  hit: number;
  /** Giây bắt đầu quay về. */
  back: number;
  /** Giây về tới vỏ (hết bay). */
  end: number;
}

export const FLIGHTS: Readonly<Record<string, FlightPlan>> = {
  kt_cast_phi_kiem: { kind: 'phi_kiem', detach: 0.4, hit: 0.46, back: 0.62, end: 1.15 },
  kt_ult: { kind: 'ult', detach: 0.2, hit: 1.45, back: 1.95, end: 2.75 },
  /** Thu Kiếm: kiếm tung lên trên đầu xoay một vòng rồi tự bay về vỏ khi hai tay đã chắp sau lưng. */
  kt_win: { kind: 'win', detach: 1.4, hit: 1.75, back: 1.75, end: 2.7 },
  /** Truy Hồn: kiếm bay vòng cung rộng sang bên rồi quặt vào mục tiêu, đuổi theo, rồi về vỏ. */
  kt_truy_hon: { kind: 'truy', detach: 0.3, hit: 0.95, back: 1.1, end: 1.9 },
  /** Idle hiếm: kiếm tự bay lên, xoay quanh người đúng một vòng rồi về vỏ. */
  kt_idle_rare2: { kind: 'orbit', detach: 0.6, hit: 2.0, back: 2.0, end: 2.8 },
};

export interface SwordPose {
  pos: THREE.Vector3;
  /** Hướng mũi (đơn vị). */
  tip: THREE.Vector3;
  /** Hướng lưỡi (đơn vị, vuông góc với mũi). */
  edge: THREE.Vector3;
}

const easeOut = (x: number) => 1 - (1 - x) * (1 - x) * (1 - x);
const easeIn = (x: number) => x * x * x;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Mũi `tip` + một hướng tham chiếu → hướng lưỡi vuông góc. */
function edgeFor(tip: THREE.Vector3, ref: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  out.copy(ref).addScaledVector(tip, -ref.dot(tip));
  if (out.lengthSq() < 1e-6) out.set(1, 0, 0).addScaledVector(tip, -tip.x);
  return out.normalize();
}

const _t = new THREE.Vector3();
const _ref = new THREE.Vector3();
const _ref2 = new THREE.Vector3();

/**
 * Tư thế kiếm ở thời điểm `u` giây (đồng hồ clip). `hand`/`sheath`: chỗ kiếm lúc rời tay và chỗ tra vỏ (hệ nhân vật, m); `reach`: tầm đích phía trước (m).
 * Trả null khi chưa rời tay hoặc đã về tới vỏ (kiếm theo xương như thường).
 */
export function swordPose(plan: FlightPlan, u: number, hand: THREE.Vector3, sheath: THREE.Vector3, reach: number, out: SwordPose): SwordPose | null {
  if (u < plan.detach || u >= plan.end) return null;
  const { pos, tip, edge } = out;
  if (plan.kind === 'phi_kiem') {
    const far = new THREE.Vector3(0, 1.15, reach);
    if (u < plan.hit) {
      // lao thẳng tới đích: nhanh dần
      const k = easeIn(clamp01((u - plan.detach) / (plan.hit - plan.detach)));
      pos.lerpVectors(hand, far, k);
      tip.set(0, -0.05, 1).normalize();
    } else if (u < plan.back) {
      // ghim ở đích, rung nhẹ
      pos.copy(far);
      pos.y += Math.sin((u - plan.hit) * 60) * 0.015;
      tip.set(0, -0.05, 1).normalize();
    } else {
      // vòng cung về vỏ: nhấc cao ở giữa
      const k = easeInOut(clamp01((u - plan.back) / (plan.end - plan.back)));
      pos.lerpVectors(far, sheath, k);
      pos.y += Math.sin(k * Math.PI) * 0.8;
      pos.x += Math.sin(k * Math.PI) * 0.5;
      tip.lerpVectors(_t.set(0, -0.05, 1), _ref.set(0.4, -0.9, 0.05).normalize(), k).normalize();
    }
    edgeFor(tip, _ref.set(0, 1, 0), edge);
    // xoay quanh trục mũi khi bay
    const spin = (u - plan.detach) * 18;
    edge.applyAxisAngle(tip, spin);
    return out;
  }
  if (plan.kind === 'truy') {
    const far = new THREE.Vector3(0, 1.15, reach);
    const at = (t: number, o: THREE.Vector3) => {
      if (t < plan.hit) {
        const k = easeInOut(clamp01((t - plan.detach) / (plan.hit - plan.detach)));
        o.lerpVectors(hand, far, k);
        o.x += Math.sin(k * Math.PI) * 1.8; // vòng cung rộng sang trái rồi quặt vào
        o.y += Math.sin(k * Math.PI) * 0.5;
      } else if (t < plan.back) o.copy(far);
      else {
        const k = easeInOut(clamp01((t - plan.back) / (plan.end - plan.back)));
        o.lerpVectors(far, sheath, k);
        o.y += Math.sin(k * Math.PI) * 0.8;
      }
      return o;
    };
    at(u, pos);
    at(u + 0.03, _t);
    tip.copy(_t).sub(pos);
    if (tip.lengthSq() < 1e-8) tip.set(0, -0.05, 1);
    tip.normalize();
    edgeFor(tip, _ref.set(0, 1, 0), edge);
    return out;
  }
  if (plan.kind === 'orbit') {
    if (u < plan.hit) {
      // bay lên rồi vòng quanh người (bán kính 0,9 m, cao 1,2 m), một vòng trọn
      const rise = clamp01((u - plan.detach) / 0.35);
      const a = easeInOut(clamp01((u - plan.detach) / (plan.hit - plan.detach))) * Math.PI * 2;
      const r = 0.9 * easeOut(rise);
      pos.set(Math.sin(a) * r, 1.2 + 0.15 * Math.sin(a * 2), Math.cos(a) * r);
      pos.lerp(hand, 1 - easeOut(rise));
      tip.set(Math.cos(a), 0, -Math.sin(a)).normalize();
    } else {
      const k = easeInOut(clamp01((u - plan.back) / (plan.end - plan.back)));
      const start = _t.set(0, 1.2, 0.9);
      pos.lerpVectors(start, sheath, k);
      tip.lerpVectors(_ref.set(1, 0, 0), _ref2.set(0.4, -0.9, 0.05).normalize(), k).normalize();
    }
    edgeFor(tip, _ref.set(0, 1, 0), edge);
    return out;
  }
  if (plan.kind === 'win') {
    const head = new THREE.Vector3(0.1, 2.0, 0.1);
    if (u < plan.hit) {
      const k = easeOut(clamp01((u - plan.detach) / (plan.hit - plan.detach)));
      pos.lerpVectors(hand, head, k);
      pos.x += Math.sin(k * Math.PI * 2) * 0.25;
      tip.set(Math.sin(k * 6), 1, Math.cos(k * 6) * 0.3).normalize();
    } else {
      const k = easeInOut(clamp01((u - plan.back) / (plan.end - plan.back)));
      pos.lerpVectors(head, sheath, k);
      pos.x += Math.sin(k * Math.PI) * 0.4;
      tip.lerpVectors(_t.set(0, 1, 0.3).normalize(), _ref.set(0.4, -0.9, 0.05).normalize(), k).normalize();
    }
    edgeFor(tip, _ref.set(1, 0, 0), edge);
    return out;
  }
  // ult: bay lên đầu → quay vòng quanh thân → giáng xuống đích → về vỏ
  const rise = 0.55;
  const head = new THREE.Vector3(0, 2.15, 0.1);
  if (u < plan.detach + rise) {
    const k = easeOut(clamp01((u - plan.detach) / rise));
    pos.lerpVectors(hand, head, k);
    tip.set(0, 1, 0.05).normalize();
  } else if (u < plan.hit - 0.2) {
    // vòng tròn quanh người, bán kính 0,9 m, chậm dần (khựng ở cuối)
    const span = plan.hit - 0.2 - (plan.detach + rise);
    const k = (u - plan.detach - rise) / span;
    const a = easeOut(clamp01(k)) * Math.PI * 2.2;
    pos.set(Math.sin(a) * 0.9, 2.15 + Math.sin(a * 2) * 0.12, Math.cos(a) * 0.9);
    tip.set(Math.cos(a) * 0.5, 0.8, -Math.sin(a) * 0.5).normalize();
  } else if (u < plan.hit) {
    // khựng: treo trên đầu, mũi chúc xuống đích
    pos.copy(head);
    tip.set(0, -0.6, 0.8).normalize();
  } else if (u < plan.back) {
    // giáng xuống đích
    const k = easeIn(clamp01((u - plan.hit) / 0.18));
    pos.lerpVectors(head, _t.set(0, 0.3, reach), k);
    tip.set(0, -0.6, 0.8).normalize();
  } else {
    const k = easeInOut(clamp01((u - plan.back) / (plan.end - plan.back)));
    pos.lerpVectors(_t.set(0, 0.3, reach), sheath, k);
    pos.y += Math.sin(k * Math.PI) * 1.1;
    tip.lerpVectors(_ref.set(0, -0.6, 0.8).normalize(), _t.set(0.4, -0.9, 0.05).normalize(), k).normalize();
  }
  edgeFor(tip, _ref.set(1, 0, 0), edge);
  return out;
}

/** Ma trận khung kiếm (X = lưỡi, Y = X×... , Z = mũi, gốc = tâm chuôi) từ một tư thế, trong hệ nhân vật. */
export function swordMatrix(p: SwordPose, scale: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const y = new THREE.Vector3().crossVectors(p.tip, p.edge);
  return out.makeBasis(p.edge, y, p.tip).setPosition(p.pos.x * scale, p.pos.y * scale, p.pos.z * scale);
}
