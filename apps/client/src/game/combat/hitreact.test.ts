import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { HitReact } from './hitreact';
import { FLAGS } from '../../base/flags';
import { hasTmHurt, TM_HURT_CRIT_KEY, TM_HURT_DUR, TM_HURT_KEY, tmHurtInk, tmHurtLevel } from '../../render/style/thuymac/hurt';

const mesh = (): THREE.Mesh => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardNodeMaterial());

describe('chớp trúng đòn Thủy Mặc (mực ở viền, không đổi material)', () => {
  it('không đổi material, ghi mức mực 1 → 0 lên mesh trong TM_HURT_DUR', () => {
    const m = mesh();
    const mat = m.material;
    const h = new HitReact([m], true);
    h.react({});
    h.update(1 / 120);
    expect(m.material).toBe(mat);
    const first = m.userData[TM_HURT_KEY] as number;
    expect(first).toBeGreaterThan(0.9);
    let prev = first;
    for (let t = 0; t < TM_HURT_DUR; t += 1 / 60) {
      h.update(1 / 60);
      const v = m.userData[TM_HURT_KEY] as number;
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
    h.update(1 / 60);
    expect(m.userData[TM_HURT_KEY]).toBe(0);
    expect(m.material).toBe(mat);
  });

  it('chí mạng bật sợi kim tuyến, tắt khi mực rút hết; noFlash không chớp', () => {
    const m = mesh();
    const h = new HitReact([m], true);
    h.react({ crit: true });
    h.update(1 / 120);
    expect(m.userData[TM_HURT_CRIT_KEY]).toBe(1);
    for (let t = 0; t < TM_HURT_DUR + 0.05; t += 1 / 60) h.update(1 / 60);
    expect(m.userData[TM_HURT_CRIT_KEY]).toBe(0);
    const n = mesh();
    const h2 = new HitReact([n], true);
    h2.react({ noFlash: true });
    h2.update(1 / 120);
    expect(n.userData[TM_HURT_KEY] ?? 0).toBe(0);
  });

  it('style gốc vẫn đổi sang material chớp rồi trả lại', () => {
    const m = mesh();
    const mat = m.material;
    const h = new HitReact([m], false);
    h.react({});
    h.update(1 / 240);
    expect(m.material).not.toBe(mat);
    for (let t = 0; t < 0.2; t += 1 / 60) h.update(1 / 60);
    expect(m.material).toBe(mat);
  });

  it('mặc định: chỉ chớp mực khi Thủy Mặc và mọi material đã gắn tmHurtInk; model chưa gắn vẫn đổi material', () => {
    const plain = mesh();
    const mat = plain.material;
    const h = new HitReact([plain]);
    h.react({});
    h.update(1 / 240);
    expect(plain.material).not.toBe(mat);
    const inked = mesh();
    tmHurtInk(inked.material as THREE.MeshStandardNodeMaterial, 1.8);
    expect(hasTmHurt(inked.material)).toBe(true);
    const pm = inked.material;
    const h2 = new HitReact([inked]);
    h2.react({});
    h2.update(1 / 240);
    expect(inked.material === pm).toBe(FLAGS.thuymac);
  });

  it('chí mạng đến khi mức vẫn ở đỉnh vẫn bật kim tuyến', () => {
    const m = mesh();
    const h = new HitReact([m], true);
    h.react({});
    h.update(0);
    h.react({ crit: true });
    h.update(0);
    expect(m.userData[TM_HURT_CRIT_KEY]).toBe(1);
  });

  it('tmHurtLevel kẹp 0..1', () => {
    expect(tmHurtLevel(TM_HURT_DUR * 2)).toBe(1);
    expect(tmHurtLevel(-1)).toBe(0);
    expect(tmHurtLevel(TM_HURT_DUR / 2)).toBeCloseTo(0.5, 5);
  });
});
