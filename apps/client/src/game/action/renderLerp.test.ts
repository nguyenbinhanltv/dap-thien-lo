import { describe, expect, it } from 'vitest';
import { ACTION_DT, type ActionInput } from '@dtl/shared';
import { actionPlan, refBuild } from '@dtl/content/idle-build';
import { LiveSource } from './liveSource';
import {
  AIM_BACK,
  AimHold,
  aimHoldSec,
  AIM_SECTOR_HYST,
  aimLocoSector,
  aimRunBack,
  aimYaw,
  bodyYawWhileAiming,
  LOCO_SNAP_HYST,
  locoDirOfSector,
  lerpPose,
  slewYaw,
  SNAP_DIST,
  TURN_CAP,
  TWIST_MAX,
  twistToward,
  wrapAngle,
  type RenderPose,
} from './renderLerp';

describe('renderLerp: tách thân dưới / ngực khi ra chiêu lúc chạy (#C60)', () => {
  it('ngắm trong tầm vặn: thân giữ hướng chạy, ngực vặn đủ góc tới hướng ngắm', () => {
    for (const d of [0.3, -0.9, TWIST_MAX - 1e-3, -(TWIST_MAX - 1e-3)]) {
      const move = 2.5;
      const aim = wrapAngle(move + d);
      const body = bodyYawWhileAiming(aim, move);
      expect(body).toBeCloseTo(move, 9);
      expect(wrapAngle(body + twistToward(aim, body) - aim)).toBeCloseTo(0, 9);
    }
  });

  it('ngắm quá tầm vặn (chéo sau, sau lưng): thân quay vừa đủ phần dư, ngực kẹp ±TWIST_MAX vẫn tới hướng ngắm; liên tục ở biên', () => {
    for (const d of [TWIST_MAX + 0.4, -(TWIST_MAX + 0.7), Math.PI - 0.01]) {
      const body = bodyYawWhileAiming(d, 0);
      const tw = twistToward(d, body);
      expect(Math.abs(tw)).toBeCloseTo(TWIST_MAX, 9);
      expect(wrapAngle(body + tw - d)).toBeCloseTo(0, 9);
    }
    const eps = 1e-6;
    expect(Math.abs(wrapAngle(bodyYawWhileAiming(TWIST_MAX + eps, 0) - bodyYawWhileAiming(TWIST_MAX - eps, 0)))).toBeLessThan(1e-5);
    expect(twistToward(Math.PI / 2 + 1, 0)).toBeCloseTo(TWIST_MAX, 9);
    expect(twistToward(-2, 0)).toBeCloseTo(-TWIST_MAX, 9);
  });

  it('ngắm thẳng sau lưng: dấu lệch nhiễu ±180° không làm thân giật trái/phải (giữ phía thân đang quay)', () => {
    const dt = 1 / 60;
    let body = 0;
    let tw = 0;
    for (let i = 0; i < 40; i++) {
      // hướng chạy dao động ±0,01 rad quanh 0 → aim − move nhảy giữa +179,4° và −179,4°
      const move = i % 2 ? 0.01 : -0.01;
      const prev = body;
      body = slewYaw(body, bodyYawWhileAiming(Math.PI, move, TWIST_MAX, body), dt);
      tw = slewYaw(tw, twistToward(Math.PI, body), dt);
      if (i > 0) expect(Math.abs(wrapAngle(body - prev))).toBeLessThanOrEqual(TURN_CAP * dt + 1e-9);
    }
    expect(Math.abs(wrapAngle(Math.abs(body) - TWIST_MAX))).toBeLessThan(0.05);
    expect(Math.abs(wrapAngle(body + tw - Math.PI))).toBeLessThan(0.01);
  });

  it('chạy lùi (#C69): ngắm ra sau thì hông quay lưng về hướng chạy, ngực vặn ≤ 90° vẫn tới hướng ngắm; trễ quanh 90°', () => {
    const move = 0.4;
    for (const off of [AIM_BACK.on + 0.01, 2.6, Math.PI - 0.01, -(AIM_BACK.on + 0.2), -Math.PI + 0.02]) {
      const aim = wrapAngle(move + off);
      expect(aimRunBack(aim, move, false)).toBe(true);
      const body = bodyYawWhileAiming(aim, move + Math.PI, TWIST_MAX, move + Math.PI);
      // hông trên trục chạy (quay lưng), ngực tới hướng ngắm trong tầm vặn
      expect(Math.abs(wrapAngle(body - move - Math.PI))).toBeLessThan(1e-9);
      const tw = twistToward(aim, body);
      expect(Math.abs(tw)).toBeLessThanOrEqual(TWIST_MAX - AIM_BACK.on + Math.PI / 2 + 1e-9);
      expect(wrapAngle(body + tw - aim)).toBeCloseTo(0, 9);
    }
    // trễ: giữa off và on thì giữ trạng thái khung trước
    const mid = (AIM_BACK.on + AIM_BACK.off) / 2;
    expect(aimRunBack(mid, 0, false)).toBe(false);
    expect(aimRunBack(mid, 0, true)).toBe(true);
    expect(aimRunBack(AIM_BACK.off - 0.01, 0, true)).toBe(false);
    // trong dải trễ chế độ nào cũng chỉ quay thân phần dư ≤ 15° và ngực vẫn tới hướng ngắm
    for (const back of [false, true]) {
      for (const off of [AIM_BACK.off + 0.01, AIM_BACK.on - 0.01]) {
        const body = bodyYawWhileAiming(off, back ? Math.PI : 0, TWIST_MAX, back ? Math.PI : 0);
        const axis = Math.abs(wrapAngle(body - (back ? Math.PI : 0)));
        expect(axis).toBeLessThanOrEqual(AIM_BACK.on - Math.PI / 2 + 1e-9);
        expect(wrapAngle(body + twistToward(off, body) - off)).toBeCloseTo(0, 9);
      }
    }
  });

  it('AimHold.aimFor (#C69): lần ra chiêu mới không giữ được hướng thì VFX không mượn hướng ngắm cũ, thân vẫn giữ', () => {
    const h = new AimHold();
    h.beginCast();
    h.start(1.2, 0, 0.5);
    expect(h.aimFor(0.1)).toBe(1.2);
    // chiêu mới thiếu dữ liệu (sec = 0): không đặt giữ
    h.beginCast();
    h.start(-2, 0.2, 0);
    expect(h.aimFor(0.25)).toBeNull();
    expect(h.holding(0.25)).toBe(true);
    expect(h.goal(0, 0.25)).toBe(1.2);
    // chiêu kế có dữ liệu thì trả hướng của nó
    h.beginCast();
    h.start(0.3, 0.3, 0.4);
    expect(h.aimFor(0.4)).toBe(0.3);
    expect(h.aimFor(0.71)).toBeNull();
  });

  it('AimHold.holding theo giây trận', () => {
    const h = new AimHold();
    expect(h.holding(0)).toBe(false);
    h.start(1, 0, 0.3);
    expect(h.holding(0.2)).toBe(true);
    expect(h.holding(0.31)).toBe(false);
  });
});

const pose = (): RenderPose => ({ x: 0, z: 0, yaw: 0, speed: 0, snap: false });

describe('renderLerp: nội suy vị trí giữa hai bước', () => {
  it('lerp theo alpha (kẹp 0..1), tốc độ = quãng bước / dt', () => {
    const o = pose();
    lerpPose(o, 0, 0, 0.2, 0, 1, 0.25, ACTION_DT);
    expect(o.x).toBeCloseTo(0.05, 9);
    expect(o.snap).toBe(false);
    expect(o.speed).toBeCloseTo(0.2 / ACTION_DT, 6);
    lerpPose(o, 0, 0, 0.2, 0, 1, 1.7, ACTION_DT);
    expect(o.x).toBeCloseTo(0.2, 9);
    lerpPose(o, 0, 0, 0.2, 0, 1, -1, ACTION_DT);
    expect(o.x).toBe(0);
  });

  it('bước dịch chuyển ≥ SNAP_DIST (lướt) thì nhảy thẳng tới vị trí mới, không trượt qua quãng đó', () => {
    const o = pose();
    lerpPose(o, 0, 0, 0, SNAP_DIST + 0.01, 0, 0.1, ACTION_DT);
    expect(o.snap).toBe(true);
    expect(o.z).toBeCloseTo(SNAP_DIST + 0.01, 9);
    expect(o.speed).toBe(0);
    lerpPose(o, 0, 0, 0, SNAP_DIST - 0.01, 0, 0.1, ACTION_DT);
    expect(o.snap).toBe(false);
  });
});

describe('renderLerp: hướng mặt xoay có trần', () => {
  it('quay đầu 180° không lật trong một khung; xong trong ~0,12–0,2 s ở 60 và 144 Hz', () => {
    for (const hz of [60, 144]) {
      const dt = 1 / hz;
      let y = 0;
      let maxStep = 0;
      let t = 0;
      while (Math.abs(wrapAngle(Math.PI - y)) > 0.02 && t < 1) {
        const n = slewYaw(y, Math.PI, dt);
        maxStep = Math.max(maxStep, Math.abs(wrapAngle(n - y)));
        y = n;
        t += dt;
      }
      expect(maxStep).toBeLessThanOrEqual(TURN_CAP * dt + 1e-9);
      expect(t).toBeGreaterThan(0.1);
      expect(t).toBeLessThan(0.2);
    }
  });

  it('góc nhỏ (45° đường chéo) tan trong vài khung, không vượt đích, đi đường ngắn qua ±π', () => {
    let y = 0;
    for (let i = 0; i < 12; i++) y = slewYaw(y, Math.PI / 4, 1 / 60);
    expect(y).toBeCloseTo(Math.PI / 4, 3);
    expect(y).toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
    // 170° → −170°: xoay 20° qua π, không quay ngược 340°
    const a = slewYaw((170 * Math.PI) / 180, (-170 * Math.PI) / 180, 1 / 60);
    expect(Math.abs(a)).toBeGreaterThan((170 * Math.PI) / 180);
  });

  it('lần đầu (NaN) nhận thẳng đích; dt 0 giữ nguyên', () => {
    expect(slewYaw(Number.NaN, 1.2, 1 / 60)).toBe(1.2);
    expect(slewYaw(0.3, 1.2, 0)).toBe(0.3);
  });
});

describe('LiveSource.renderPose: chạy thẳng không giật theo 30 Hz', () => {
  const plan = () => actionPlan(refBuild('kiem_tu', 8, { q: 2, plus: 0, bpLevel: 1 }), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 7 })!;
  const run: ActionInput = { mx: 1, mz: 0, cast: -1, auto: false };

  for (const hz of [60, 144]) {
    it(`${hz} Hz: vị trí vẽ đổi MỌI khung, không lùi, trễ mô phỏng ≤ 1 bước; tốc độ hằng`, () => {
      const src = new LiveSource(plan(), () => run);
      const o = pose();
      let lastX = Number.NaN;
      let zero = 0;
      let frames = 0;
      const speeds: number[] = [];
      for (let i = 0; i < hz * 0.5; i++) {
        src.advance(1 / hz);
        // nửa giây đầu có thể còn tăng tốc / va chạm: chỉ đo khi mô phỏng đã chạy đều
        if (src.steps < 4) continue;
        expect(src.renderPose(0, o)).toBe(true);
        const sm = src.sim.ents[0]!;
        if (Number.isFinite(lastX)) {
          const dx = o.x - lastX;
          expect(dx).toBeGreaterThanOrEqual(-1e-9);
          if (Math.abs(dx) < 1e-6) zero++;
          frames++;
        }
        expect(sm.x - o.x).toBeLessThanOrEqual(o.speed * ACTION_DT + 1e-6);
        speeds.push(o.speed);
        lastX = o.x;
      }
      expect(frames).toBeGreaterThan(10);
      expect(zero / frames).toBeLessThan(0.05);
      const moving = speeds.filter((s) => s > 0);
      expect(Math.max(...moving) - Math.min(...moving)).toBeLessThan(0.5);
    });
  }
});

describe('AimHold: giữ hướng ngắm khi ra chiêu lúc đang chạy (vòng #C55)', () => {
  it('giữ hướng ngắm tới hết cửa sổ (kể cả mốc cuối), rồi trả hướng mô phỏng; chiêu mới đè chiêu cũ', () => {
    const h = new AimHold();
    expect(h.goal(0.5, 0)).toBe(0.5);
    h.start(2, 10, 0.3);
    expect(h.goal(0.5, 10)).toBe(2);
    expect(h.goal(0.5, 10.3)).toBe(2);
    expect(h.goal(0.5, 10.31)).toBe(0.5);
    h.start(-1, 10.31, 0.2);
    expect(h.goal(0.5, 10.4)).toBe(-1);
    h.clear();
    expect(h.goal(0.5, 10.4)).toBe(0.5);
  });

  it('không giữ khi thời lượng ≤ 0 hoặc góc không phải số', () => {
    const h = new AimHold();
    h.start(1, 0, 0);
    expect(h.goal(0.2, 0)).toBe(0.2);
    h.start(Number.NaN, 0, 1);
    expect(h.goal(0.2, 0)).toBe(0.2);
  });

  it('aimHoldSec: chiêu = mốc trúng cuối (vận công: hết `cast`), đòn thường = khung chém clip, Linh Bạn / cue lạ = 0', () => {
    const data: Record<string, { hitAt?: number[]; cast?: number }> = { a: { hitAt: [0.28] }, tam_diep: { hitAt: [0.2, 0.5, 0.8] }, loi: { hitAt: [0.3], cast: 1.5 } };
    const of = (id: string) => data[id];
    expect(aimHoldSec('a', of, 0.26)).toBeCloseTo(0.28, 9);
    expect(aimHoldSec('tam_diep', of, 0.26)).toBeCloseTo(0.8, 9);
    expect(aimHoldSec('loi', of, 0.26)).toBeCloseTo(1.5, 9);
    expect(aimHoldSec('basic', of, 0.26)).toBeCloseTo(0.26, 9);
    expect(aimHoldSec('lb_tuyet_vi_ho', of, 0.26)).toBe(0);
  });

  it('aimYaw theo quy ước atan2(dx, dz) của mô phỏng; trùng điểm = NaN', () => {
    expect(aimYaw(0, 0, 0, 1)).toBeCloseTo(0, 9);
    expect(aimYaw(0, 0, 1, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(aimYaw(1, 1, 1, 1)).toBeNaN();
  });

  it('chạy về +z, chém nhắm −x: mặt tới hướng ngắm trước khung chém (≤ trần mỗi khung), hết giữ thì xoay về hướng chạy', () => {
    const h = new AimHold();
    const dt = 1 / 60;
    const run = 0;
    const aim = -Math.PI / 2;
    let yaw = run;
    let t = 0;
    h.start(aim, t, aimHoldSec('basic', () => undefined, 0.26) + ACTION_DT);
    let atStrike = Number.NaN;
    for (let i = 0; i < 60; i++) {
      t += dt;
      const prev = yaw;
      yaw = slewYaw(yaw, h.goal(run, t), dt);
      expect(Math.abs(wrapAngle(yaw - prev))).toBeLessThanOrEqual(TURN_CAP * dt + 1e-9);
      if (Number.isNaN(atStrike) && t >= 0.26) atStrike = yaw;
    }
    expect(Math.abs(wrapAngle(atStrike - aim))).toBeLessThan(0.02);
    expect(Math.abs(wrapAngle(yaw - run))).toBeLessThan(1e-3);
  });
  it('T3 aimLocoSector: hướng chạy so với hướng ngắm chia 4 góc phần tư (tới / trái / phải / lùi), trễ 15° ở biên', () => {
    const d = Math.PI / 180;
    const aim = 0.7;
    const at = (deg: number, prev = 0) => aimLocoSector(aim, wrapAngle(aim + deg * d), prev);
    expect(at(0)).toBe(0);
    expect(at(30)).toBe(0);
    expect(at(80)).toBeCloseTo(Math.PI / 2, 9);
    expect(at(-100)).toBeCloseTo(-Math.PI / 2, 9);
    expect(at(170)).toBeCloseTo(Math.PI, 9);
    expect(at(-170)).toBeCloseTo(Math.PI, 9);
    // trễ: góc 50° (qua biên 45°) vẫn giữ ô tới nếu khung trước là tới; từ ô trái thì giữ trái tới 30°
    expect(at(50, 0)).toBe(0);
    expect(at(61, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(at(35, Math.PI / 2)).toBeCloseTo(Math.PI / 2, 9);
    expect(at(29, Math.PI / 2)).toBe(0);
    // lùi ↔ ngang qua ±180°: không đổi dấu khi lắc quanh lưng
    expect(at(-178, Math.PI)).toBeCloseTo(Math.PI, 9);
    expect(at(178, Math.PI)).toBeCloseTo(Math.PI, 9);
    // thân = hướng chạy − ô: moveAngle (chạy − thân) đúng bằng trục clip, ngực vặn tới hướng ngắm ≤ 45° + trễ
    for (const deg of [10, 60, 120, -130, 175]) {
      const mv = wrapAngle(aim + deg * d);
      const k = aimLocoSector(aim, mv, 0);
      const body = wrapAngle(mv - k);
      expect(Math.abs(wrapAngle(aim - body))).toBeLessThanOrEqual(45 * d + 15 * d + 1e-9);
    }
  });
  it('T3 aimLocoSector đối xứng: chéo sau trái và chéo sau phải (±135°) đều ra lùi, ±45° ra hai ngang đối nhau', () => {
    const d = Math.PI / 180;
    const aim = -1.2;
    // prev ở xa (ngang phía bên kia) để bỏ trễ, chỉ thử phép làm tròn
    expect(aimLocoSector(aim, wrapAngle(aim + 135 * d), -Math.PI / 2, 0)).toBeCloseTo(Math.PI, 9);
    expect(aimLocoSector(aim, wrapAngle(aim - 135 * d), Math.PI / 2, 0)).toBeCloseTo(Math.PI, 9);
    expect(aimLocoSector(aim, wrapAngle(aim + 45 * d), Math.PI, 0)).toBeCloseTo(Math.PI / 2, 9);
    expect(aimLocoSector(aim, wrapAngle(aim - 45 * d), Math.PI, 0)).toBeCloseTo(-Math.PI / 2, 9);
    for (const deg of [20, 60, 100, 140, 170]) {
      const l = aimLocoSector(aim, wrapAngle(aim + deg * d), 0, 0);
      const r = aimLocoSector(aim, wrapAngle(aim - deg * d), 0, 0);
      expect(Math.abs(r)).toBeCloseTo(Math.abs(l), 9);
    }
  });
  it('T3 locoDirOfSector + LOCO_SNAP_HYST: ô hướng ra đúng hướng chân của bảng clip, trễ nhỏ hơn trễ ô ngắm', () => {
    expect(locoDirOfSector(0)).toBe('forward');
    expect(locoDirOfSector(Math.PI / 2)).toBe('left');
    expect(locoDirOfSector(-Math.PI / 2)).toBe('right');
    expect(locoDirOfSector(Math.PI)).toBe('back');
    expect(LOCO_SNAP_HYST).toBeLessThan(AIM_SECTOR_HYST);
    // thân đang vẽ quay giữa hai ô: đổi hướng chân ở 45° + 5° chứ không giữ tới 60°
    const d = Math.PI / 180;
    expect(aimLocoSector(0, 49 * d, 0, LOCO_SNAP_HYST)).toBe(0);
    expect(aimLocoSector(0, 51 * d, 0, LOCO_SNAP_HYST)).toBeCloseTo(Math.PI / 2, 9);
  });
});
