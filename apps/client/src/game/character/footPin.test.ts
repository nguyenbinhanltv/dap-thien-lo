import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { backRunOf, FOOT_PIN, FootPin, IkRig, PinFoot, type PoseSample, reachDrop, slantOf } from './ikpose';
import { buildMixamoFixture } from './mixamoFixture';

const pose = (zR: number, liftR: number, zL: number, liftL: number, hipY = 0): PoseSample => ({
  hipsPos: [0, hipY, 0],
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
  /** Lớp hạ hông (#C78); mặc định bật như trong game. `zL` = cổ chân trái (chân vung, hệ nhân vật). */
  dropOn?: boolean;
  zL?: number;
  /** Hông của clip hạ thêm (m, gối hơi gập) và chỗ cổ chân phải lúc đầu (hệ nhân vật). */
  hipY?: number;
  zR0?: number;
}) {
  const rig = IkRig.from(buildMixamoFixture())!;
  const pin = new FootPin();
  const dt = 1 / 60;
  const v = o.v ?? 3;
  const yaw = o.yaw ?? 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  let dist = 0;
  const out: { x: number; z: number; w: number; locked: boolean; drop: number; need: number; hipY: number; reach: number }[] = [];
  const wp = (b: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  pin.dropOn = o.dropOn ?? true;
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
    const z0 = o.zR0 ?? 0.25;
    const zR = o.back ? -z0 + (o.sweep ?? 0.8) * v * dt * i : z0 - (o.sweep ?? 0.8) * v * dt * i;
    // như mixer (ghi giá trị cục bộ, không phụ thuộc nhóm đỡ): `apply` đặt hông theo vị trí THẾ GIỚI nên trả nhóm đỡ về chỗ cũ trước
    rig.releaseFeet();
    rig.apply(pose(zR, o.liftAt?.(i) ?? 0, o.zL ?? 0.1, 0.2, o.hipY ?? 0));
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
    out.push({
      x: x + p.x * c + p.z * s,
      z: z - p.x * s + p.z * c,
      w: pin.side.R.w,
      locked: pin.side.R.locked,
      drop: pin.drop,
      need: pin.dropNeed,
      hipY: wp(rig.bones.hips!).y,
      // độ duỗi chân phải hiện: 1 = IK kẹp tầm với (chân khóa thẳng)
      reach:
        wp(rig.bones.upLegR!).distanceTo(wp(rig.bones.footR!)) /
        (wp(rig.bones.upLegR!).distanceTo(wp(rig.bones.legR!)) + wp(rig.bones.legR!).distanceTo(wp(rig.bones.footR!))),
    });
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
    // thả ở khung đầu tiên độ lệch (3 m/s · i/60) chạm `maxShift` (bội đúng thì có thể trễ một khung vì sai số cộng dồn)
    const k = f.findIndex((r) => !r.locked);
    expect(k * (3 / 60)).toBeGreaterThanOrEqual(FOOT_PIN.maxShift - 1e-9);
    expect((k - 1) * (3 / 60)).toBeLessThanOrEqual(FOOT_PIN.maxShift + 1e-9);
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
      expect(
        f.every((r) => r.locked && r.w > 0.99),
        `yaw ${yaw}`,
      ).toBe(true);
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

  it('T3 clip lùi / ngang riêng: slantOf đo lệch so với trục clip, velAlong lấy vận tốc theo trục đó (không nhảy khi đổi trục)', () => {
    const d = Math.PI / 180;
    // trục 0 giữ nguyên hành vi cũ
    expect(slantOf(30 * d, false, 0)).toBeCloseTo(30 * d, 9);
    // clip lùi (trục π, không phát ngược): đi thẳng sau lưng = lệch 0; lệch 20° hai phía đều 20°
    expect(slantOf(Math.PI, false, Math.PI)).toBeCloseTo(0, 9);
    expect(slantOf(-160 * d, false, Math.PI)).toBeCloseTo(20 * d, 9);
    expect(slantOf(160 * d, false, Math.PI)).toBeCloseTo(20 * d, 9);
    // clip ngang trái (+90°) / phải (−90°)
    expect(slantOf(90 * d, false, Math.PI / 2)).toBeCloseTo(0, 9);
    expect(slantOf(-75 * d, false, -Math.PI / 2)).toBeCloseTo(15 * d, 9);
    expect(slantOf(-90 * d, false, Math.PI / 2)).toBeCloseTo(Math.PI, 9);
    // velAlong: cổ chân đi +X 0,02/khung → vận tốc theo trục trái (+X) = +1,2 m/s, theo trục phải = −1,2, theo trục tới = 0
    const f = new PinFoot();
    const dt = 1 / 60;
    f.velAlong(0, 0, dt, 1, 0);
    expect(f.velAlong(0.02, 0, dt, 1, 0)).toBeCloseTo(1.2, 9);
    expect(f.velAlong(0.04, 0, dt, -1, 0)).toBeCloseTo(-1.2, 9);
    expect(f.velAlong(0.06, 0, dt, 0, 1)).toBeCloseTo(0, 9);
    // vel(z) = velAlong trên trục tới
    expect(f.vel(0.01, dt)).toBeCloseTo(0.6, 9);
    // dt = 0 (khựng hình) giữ vận tốc cũ
    expect(f.velAlong(5, 5, 0, 0, 1)).toBeCloseTo(0.6, 9);
  });
});

describe('hạ hông cho chân trụ với tới (#C78)', () => {
  // thân đi 0,9 m/s, cổ chân clip đứng yên trong hệ nhân vật dưới hông (trượt 100%): chỗ ghim lùi dần ra sau tới khi lệch quá `maxShift`;
  // gối clip gần thẳng (hông hạ 1 cm) nên lúc đầu chỉ vừa tầm, chỗ ghim càng xa thì chân càng cần dài hơn cả chân
  const stretch = (dropOn: boolean) =>
    run({ v: 0.9, sweep: 0, zR0: 0, hipY: -0.01, frames: 60, dropOn, liftAt: (i) => (i < 20 ? 0 : 0.2) });

  it('reachDrop: phần hông phải hạ để tới đích ở đúng tầm `lr`', () => {
    expect(reachDrop(1, 0.6, 0, 1)).toBeCloseTo(0.2, 9);
    expect(reachDrop(1, 0, 0.6, 0.7)).toBeCloseTo(-0.1, 9);
    expect(reachDrop(1, 1.2, 0, 0.5)).toBe(0.5);
  });

  it('chỗ ghim vượt tầm chân: không hạ thì chân khóa thẳng (IK kẹp), có hạ thì gối còn gập và cổ chân đứng đúng chỗ ghim', () => {
    const off = stretch(false);
    const on = stretch(true);
    const pinned = (f: typeof on) => f.filter((r) => r.locked && r.w > 0.99);
    // đối chứng: cùng clip, không hạ hông → có khung chân duỗi hết tầm
    expect(Math.max(...pinned(off).map((r) => r.reach))).toBeGreaterThan(0.9999);
    expect(off.every((r) => r.drop === 0)).toBe(true);
    // có hạ: không khung ghim nào duỗi tới 99,5% (gối giữ hơi gập), cổ chân đứng yên đúng chỗ ghim (≤ 2 mm) suốt pha trọng số đủ
    const p = pinned(on);
    expect(p.length).toBeGreaterThanOrEqual(5);
    expect(Math.max(...p.map((r) => r.reach))).toBeLessThan(0.995);
    for (const r of p) expect(Math.hypot(r.x - p[0]!.x, r.z - p[0]!.z)).toBeLessThan(0.002);
    // hông thật sự hạ (so với không hạ), không quá trần
    const peak = Math.max(...on.map((r) => r.drop));
    expect(peak).toBeGreaterThan(0.005);
    expect(peak).toBeLessThanOrEqual(FOOT_PIN.dropMax + 1e-9);
    const i = on.findIndex((r) => r.drop === peak);
    expect(off[i]!.hipY - on[i]!.hipY).toBeCloseTo(peak, 4);
  });

  it('hạ / về mượt (không giật), về 0 sau khi thả ghim', () => {
    const on = stretch(true);
    // mỗi khung hạ tối đa `dropRate`·dt, lên êm hơn thế
    for (let i = 1; i < on.length; i++) expect(Math.abs(on[i]!.drop - on[i - 1]!.drop)).toBeLessThanOrEqual(FOOT_PIN.dropRate / 60 + 1e-9);
    const rel = on.findIndex((r, i) => i > 0 && !r.locked);
    expect(rel).toBeGreaterThan(0);
    // về hết trong ~0,6 s, không vọt xuống âm (không nâng hông)
    expect(on[Math.min(on.length - 1, rel + 36)]!.drop).toBeLessThan(0.0005);
    expect(on.every((r) => r.drop >= 0)).toBe(true);
  });

  it('chân clip tự duỗi thẳng mà không ghim thì không hạ (không nhún hông khi chạy thẳng)', () => {
    // fixture đứng chân thẳng: cổ chân clip 25 cm trước hông đã ở hết tầm; không ghim → độ hạ luôn 0
    const f = run({ allow: false, frames: 20 });
    expect(f.every((r) => r.drop === 0 && r.need === 0)).toBe(true);
    // ghim trong phần dư tầm của gối clip (hông clip hạ 6 cm): chân với tới mà không cần hạ
    const g = run({ v: 0.9, sweep: 0, zR0: 0, hipY: -0.06, frames: 12 });
    expect(g.filter((r) => r.locked).length).toBeGreaterThan(8);
    expect(g.every((r) => r.drop === 0)).toBe(true);
  });

  it('hạ theo kịp có trần tốc độ, về bằng lò xo không vọt; khựng hình (dt = 0) giữ nguyên; reset về 0', () => {
    const pin = new FootPin();
    const dt = 1 / 60;
    (pin as unknown as { dt: number }).dt = dt;
    // độ cần nhảy 3 cm: hạ đều `dropRate`·dt mỗi khung tới đích, không quá trần
    expect(pin.settleDrop(0.03, 1)).toBeCloseTo(FOOT_PIN.dropRate * dt, 9);
    for (let i = 0; i < 10; i++) pin.settleDrop(0.03, 1);
    expect(pin.drop).toBeCloseTo(0.03, 9);
    expect(pin.settleDrop(0.5, 1)).toBeLessThanOrEqual(FOOT_PIN.dropMax);
    const d = pin.drop;
    (pin as unknown as { dt: number }).dt = 0;
    expect(pin.settleDrop(0, 1)).toBe(d);
    (pin as unknown as { dt: number }).dt = dt;
    // về: giảm đơn điệu, không xuống dưới 0
    let prev = pin.drop;
    for (let i = 0; i < 40; i++) {
      const x = pin.settleDrop(0, 1);
      expect(x).toBeLessThanOrEqual(prev + 1e-12);
      expect(x).toBeGreaterThanOrEqual(0);
      prev = x;
    }
    expect(pin.drop).toBeLessThan(0.0005);
    // tắt lớp (A/B): về 0 dù còn độ cần
    pin.settleDrop(0.03, 1);
    pin.dropOn = false;
    for (let i = 0; i < 60; i++) pin.settleDrop(0.03, 1);
    expect(pin.drop).toBeLessThan(0.0005);
    pin.reset();
    expect(pin.drop).toBe(0);
  });
});
