import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { backRunOf, FOOT_PIN, FootPin, IkRig, type PoseSample, slantOf } from './ikpose';
import { buildMixamoFixture } from './mixamoFixture';

const pose = (zR: number, liftR: number, zL: number, liftL: number): PoseSample => ({
  hipsPos: [0, 0, 0],
  hipsRot: [0, 0, 0],
  spine: [0, 0, 0],
  head: [0, 0, 0],
  elbowR: [-0.5, -0.7, -0.4],
  elbowL: [0.5, -0.7, -0.4],
  kneeR: [0, 0, 1],
  kneeL: [0, 0, 1],
  footR: [-0.1, liftR, zR],
  footL: [0.1, liftL, zL],
});

/**
 * Một vòng giả lập: gốc chạy theo +Z (hoặc hướng `yaw`) với tốc độ `v`; cổ chân phải của "clip" chạm đất và lùi về sau
 * chậm hơn thân (`sweep` × v, tức trượt), chân trái đang vung. Trả vị trí cổ chân phải sau IK (thế giới) mỗi khung.
 */
function run(o: {
  v?: number;
  sweep?: number;
  yaw?: number;
  frames?: number;
  allow?: boolean;
  liftAt?: (i: number) => number;
  jumpAt?: number;
  lunge?: number;
  spin?: number;
  /** Chạy lùi (#C69): gốc đi NGƯỢC hướng mặt, clip phát ngược (cổ chân trụ tiến trong hệ nhân vật); `pinBack` = báo `FootPin.back`. */
  back?: boolean;
  pinBack?: boolean;
}) {
  const rig = IkRig.from(buildMixamoFixture())!;
  const pin = new FootPin();
  const dt = 1 / 60;
  const v = o.v ?? 3;
  const yaw = o.yaw ?? 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let dist = 0;
  const out: { x: number; z: number; w: number; locked: boolean }[] = [];
  const p = new THREE.Vector3();
  // nhóm giữa gốc và rig: thân lao tới `lunge` m/khung (một phần cộng SAU khóa chân như lớp thân bộ kt), xoay thân `spin`
  const inner = new THREE.Group();
  inner.rotation.y = o.spin ?? 0;
  for (let i = 0; i < (o.frames ?? 8); i++) {
    dist += (o.back ? -v : v) * dt;
    if (o.jumpAt === i) dist += 3;
    const x = s * dist;
    const z = c * dist;
    // cổ chân clip (hệ nhân vật): từ +0,25 m lùi về sau với `sweep`·v
    const zR = o.back ? -0.25 + (o.sweep ?? 0.8) * v * dt * i : 0.25 - (o.sweep ?? 0.8) * v * dt * i;
    rig.apply(pose(zR, o.liftAt?.(i) ?? 0, 0.1, 0.2));
    rig.measureFeet(new THREE.Vector3(), new THREE.Vector3());
    // khung trước lớp con cộng `lunge`·(i−1); khung này cộng `lunge`·i sau IK, nơi gọi báo phần cộng của khung trước
    inner.position.z = 0;
    pin.innerAddZ = (o.lunge ?? 0) * (i - 1);
    pin.back = o.pinBack ?? false;
    pin.update(rig, dt, x, z, yaw, 1, o.allow ?? true, inner);
    rig.groundFeet(0, 0, 0, pin);
    inner.position.z = (o.lunge ?? 0) * (i - 1);
    rig.root.updateMatrixWorld(true);
    p.setFromMatrixPosition(rig.bones.footR!.matrixWorld);
    // hệ rig → `inner` → thế giới (gốc + Ry(yaw)·(inner + Ry(spin)·p))
    p.applyEuler(inner.rotation).add(inner.position);
    out.push({ x: x + p.x * c + p.z * s, z: z - p.x * s + p.z * c, w: pin.side.R.w, locked: pin.side.R.locked });
  }
  return out;
}

describe('khóa chân trụ (#C66)', () => {
  it('chân chạm đất trượt theo thân thì được ghim đúng chỗ thế giới (≤ 2 mm), ở cả hướng chạy xiên', () => {
    for (const yaw of [0, 0.9, -2.4]) {
      const f = run({ yaw });
      expect(
        f.every((r) => r.locked && r.w > 0.99),
        `yaw ${yaw}`,
      ).toBe(true);
      for (const r of f) expect(Math.hypot(r.x - f[0]!.x, r.z - f[0]!.z), `yaw ${yaw}`).toBeLessThan(0.002);
    }
    // tắt khóa: cùng clip thì cổ chân trôi theo thân (đối chứng)
    const off = run({ allow: false });
    expect(Math.hypot(off[7]!.x - off[0]!.x, off[7]!.z - off[0]!.z)).toBeGreaterThan(0.07);
    expect(off.every((r) => !r.locked && r.w === 0)).toBe(true);
  });

  it('thân lao tới / xoay thân (nhóm `inner`) không kéo chân đang ghim', () => {
    // (ngắn: chân xoay theo thân 0,4 rad thì chỗ ghim ra ngoài tầm với sau ~6 khung, phần đó do `maxShift` lo)
    const f = run({ lunge: 0.012, spin: 0.4, yaw: 0.7, frames: 5 });
    expect(f.every((r) => r.locked)).toBe(true);
    for (const r of f) expect(Math.hypot(r.x - f[0]!.x, r.z - f[0]!.z)).toBeLessThan(0.002);
  });

  it('gót nhấc thì mờ dần rồi thả, không nhảy cổ chân', () => {
    const lift = (i: number) => (i < 4 ? 0 : Math.min(0.2, (i - 3) * 0.02));
    const f = run({ frames: 14, liftAt: lift });
    expect(f[3]!.locked).toBe(true);
    // giữa liftOn và liftOff: trọng số giảm dần (vẫn khóa)
    const mid = f.findIndex((_r, i) => lift(i) > FOOT_PIN.liftOn && lift(i) < FOOT_PIN.liftOff);
    expect(f[mid]!.w).toBeGreaterThan(0);
    expect(f[mid]!.w).toBeLessThan(1);
    expect(f[13]!.locked).toBe(false);
    expect(f[13]!.w).toBeLessThan(0.05);
    // trọng số chỉ giảm, không bật lại
    for (let i = 4; i < 14; i++) expect(f[i]!.w).toBeLessThanOrEqual(f[i - 1]!.w + 1e-9);
  });

  it('lệch quá tầm thì thả (chân không bị kéo căng)', () => {
    // chân clip đứng yên trong hệ nhân vật (trượt 100%) → độ lệch tăng v·t, vượt maxShift thì thả
    const f = run({ sweep: 0, frames: 14 });
    expect(f[0]!.locked).toBe(true);
    const k = Math.ceil(FOOT_PIN.maxShift / (3 / 60));
    expect(f.findIndex((r) => !r.locked)).toBe(k);
    // đã thả trong pha chạm này thì không ghim lại (không trượt từng nấc) cho tới khi chân nhấc lên
    expect(f.slice(k).every((r) => !r.locked)).toBe(true);
  });

  it('gốc nhảy (lướt / đặt lại) thì bỏ ghim ngay', () => {
    const f = run({ frames: 8, jumpAt: 4 });
    expect(f[3]!.locked).toBe(true);
    expect(f[4]!.w).toBe(0);
  });

  it('chạy lùi (#C69, clip phát ngược): chân trụ TIẾN trong hệ nhân vật vẫn được ghim; không báo `back` thì coi là pha vung, không ghim', () => {
    for (const yaw of [0, 2.2]) {
      const f = run({ yaw, back: true, pinBack: true });
      expect(f.every((r) => r.locked && r.w > 0.99), `yaw ${yaw}`).toBe(true);
      for (const r of f) expect(Math.hypot(r.x - f[0]!.x, r.z - f[0]!.z), `yaw ${yaw}`).toBeLessThan(0.002);
    }
    // (khung đầu chưa có vận tốc nên có thể ghim một khung, từ khung sau chân "vung tới" nên thả)
    expect(run({ back: true, pinBack: false }).filter((r) => r.locked).length).toBeLessThanOrEqual(1);
  });

  it('backRunOf / slantOf: trễ quanh 90°, chỉ khi được phép', () => {
    const d = Math.PI / 180;
    expect(backRunOf(false, true, 95 * d)).toBe(false);
    expect(backRunOf(false, true, -101 * d)).toBe(true);
    expect(backRunOf(true, true, 85 * d)).toBe(true);
    expect(backRunOf(true, true, -79 * d)).toBe(false);
    expect(backRunOf(true, false, 170 * d)).toBe(false);
    expect(backRunOf(true, true, undefined)).toBe(false);
    expect(slantOf(-170 * d, true)).toBeCloseTo(10 * d, 9);
    expect(slantOf(-170 * d, false)).toBeCloseTo(170 * d, 9);
  });
});
