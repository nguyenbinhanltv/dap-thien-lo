import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import type { CharacterView } from '../character/view';
import type { LabPose } from '../character/animLayers';
import { emptyLabPose } from '../character/animLayers';
import { DRAW_KINDS, DvDebugDraw, STEP_KEEP } from './debugDraw';

/** Nhân vật giả: cây ba xương (gốc → hông → ngực), tư thế đọc đặt tay. */
function fake(pose: LabPose) {
  const root = new THREE.Group();
  const rig = new THREE.Bone();
  const hip = new THREE.Bone();
  const chest = new THREE.Bone();
  hip.position.y = 1;
  chest.position.y = 0.5;
  rig.add(hip);
  hip.add(chest);
  root.add(rig);
  root.updateMatrixWorld(true);
  const port = { rig, hook: { pre: null }, pose: (o: LabPose) => Object.assign(o, pose, { pinR: { ...pose.pinR }, pinL: { ...pose.pinL } }) };
  const view = {
    root,
    height: 1.8,
    labAnim: () => port,
    bladePoints: (a: THREE.Vector3, b: THREE.Vector3) => (a.set(0, 1, 0), b.set(0, 1, 1), true),
  } as unknown as CharacterView;
  return { view, pose };
}

describe('Lớp vẽ kiểm tra (debugDraw, DV2-2b)', () => {
  it('tắt hết: lưới ẩn, 0 draw call, không đoạn nào', () => {
    const scene = new THREE.Scene();
    const { view } = fake({ ...emptyLabPose(), ok: true });
    const d = new DvDebugDraw(scene, () => [view]);
    d.tick();
    expect(d.lines.visible).toBe(false);
    expect(d.cost()).toBe(0);
    expect(d.stats()).toEqual({ segs: 0, draws: 0 });
    expect(d.lines.parent).toBe(scene);
    d.dispose();
    expect(d.lines.parent).toBe(null);
  });

  it('từng loại vẽ đúng số đoạn; bật hết = đúng 1 draw call', () => {
    const scene = new THREE.Scene();
    const { view } = fake({ ...emptyLabPose(), ok: true, hasAim: true, hip: 0.3, chest: 0.5, aim: 0.9 });
    const d = new DvDebugDraw(scene, () => [view]);
    const segs = (k: (typeof DRAW_KINDS)[number]) => {
      d.set('all', false);
      d.set(k, true);
      d.tick();
      return d.stats().segs;
    };
    expect(segs('bones')).toBe(2); // hông, ngực (xương có cha là xương)
    expect(segs('hip')).toBe(3); // thân + hai nét đầu mũi
    expect(segs('chest')).toBe(3);
    expect(segs('aim')).toBe(3);
    expect(segs('blade')).toBe(1);
    expect(segs('pins')).toBe(0); // không chân nào khóa
    d.set('all', true);
    d.tick();
    expect(d.stats()).toEqual({ segs: 12, draws: 1 });
    expect(d.lines.geometry.drawRange.count).toBe(24);
    d.dispose();
  });

  it('không có hướng ngắm: không vẽ mũi tên ngắm; nhân vật ẩn: không vẽ', () => {
    const { view } = fake({ ...emptyLabPose(), ok: true, hasAim: false });
    const d = new DvDebugDraw(new THREE.Scene(), () => [view]);
    d.set('aim', true);
    d.tick();
    expect(d.lines.visible).toBe(false);
    d.set('bones', true);
    view.root.visible = false;
    d.tick();
    expect(d.stats().segs).toBe(0);
    d.dispose();
  });

  it('vòng ghim khi chân khóa; vết chân ghi đúng sườn lên của khóa, nhớ tối đa STEP_KEEP', () => {
    const pose: LabPose = { ...emptyLabPose(), ok: true, pinR: { locked: true, x: 1, z: 2, w: 1 } };
    const { view } = fake(pose);
    const d = new DvDebugDraw(new THREE.Scene(), () => [view]);
    d.set('pins', true);
    d.tick();
    expect(d.stats().segs).toBe(16 + 10); // vòng ngoài + vòng trong (đủ trọng số)
    d.set('all', false);
    d.set('steps', true);
    d.tick();
    expect(d.stats().segs).toBe(6); // lần khóa đầu (khung bật vòng ghim) đã ghi một vết; khung này chân vẫn khóa: không thêm
    // nhấc rồi khóa lại nhiều lần: mỗi lần một vết (6 nét), nhớ tối đa STEP_KEEP
    for (let i = 0; i < STEP_KEEP + 4; i++) {
      pose.pinR.locked = false;
      d.tick();
      pose.pinR.locked = true;
      pose.pinR.x = i;
      d.tick();
    }
    expect(d.stats().segs).toBe(STEP_KEEP * 6);
    pose.pinR.locked = false; // chân đang nhấc: xóa xong không ghi lại vết nào
    d.clearSteps();
    d.tick();
    expect(d.stats().segs).toBe(0);
    d.dispose();
  });

  it('báo đổi khi bật/tắt', () => {
    const d = new DvDebugDraw(new THREE.Scene(), () => []);
    let n = 0;
    const off = d.onChange(() => n++);
    d.set('hip', true);
    expect(d.any).toBe(true);
    off();
    d.set('all', false);
    expect(n).toBe(1);
    expect(d.any).toBe(false);
    d.dispose();
  });
});
