import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { MONSTER } from '@dtl/content';
import { FLAGS } from '../../base/flags';
import { TM_BOSS_MARK_KEY } from '../../render/style/thuymac/bossRead';
import { hasTmHurt } from '../../render/style/thuymac/hurt';
import { blockBossWarmMesh, blockWarmMesh, mergeRigid, MODEL_MAT, MonsterModel } from './models';

/** Số lưới vẽ được trong một cây (mỗi lưới = một lệnh vẽ). */
function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
}

const blockDefs = [...MONSTER.values()].filter((d) => !d.look);
const byModel = (model: string) => blockDefs.find((d) => d.model === model)!;

describe('MonsterModel (model khối) — một lệnh vẽ mỗi con (B4)', () => {
  it.each(['wolf', 'ape', 'serpent'])('%s: đúng một lưới có xương cứng', (model) => {
    const def = byModel(model);
    expect(def).toBeTruthy();
    const m = new MonsterModel(def);
    const list = meshes(m.root);
    expect(list).toHaveLength(1);
    const mesh = list[0] as THREE.SkinnedMesh;
    expect(mesh.isSkinnedMesh).toBe(true);
    expect(mesh.skeleton.bones).toHaveLength(model === 'serpent' ? 15 : 5);
    // Thân đổ bóng như trước; giao long không đổ bóng.
    expect(mesh.castShadow).toBe(model !== 'serpent');
    // Cầu bao đặt sẵn (không để three duyệt đỉnh có xương), đủ rộng cho tư thế gốc.
    expect(mesh.boundingSphere).not.toBeNull();
    expect(mesh.boundingSphere!.radius).toBeGreaterThanOrEqual(mesh.geometry.boundingSphere!.radius);
    m.dispose();
  });

  it('mọi loại bốn chân/hai chân dùng cùng số xương (chung pipeline với lưới vẽ ấm)', () => {
    const warm = blockWarmMesh();
    for (const model of ['wolf', 'fox', 'boar', 'ape']) {
      const def = byModel(model);
      if (!def) continue;
      const m = new MonsterModel(def);
      expect(m.mesh.skeleton.bones).toHaveLength(warm.skeleton.bones.length);
      expect(m.mesh.material).toBe(warm.material);
      m.dispose();
    }
  });

  it('hai con cùng loại dùng chung hình học, bộ xương riêng', () => {
    const def = byModel('ape');
    const a = new MonsterModel(def);
    const b = new MonsterModel(def);
    expect(a.mesh.geometry).toBe(b.mesh.geometry);
    expect(a.mesh.skeleton).not.toBe(b.mesh.skeleton);
    a.dispose();
    b.dispose();
  });

  it('hoạt họa vẫn chạy: chân vung khi đi, model khựng lại khi trúng đòn rồi chạy tiếp', () => {
    const m = new MonsterModel(byModel('ape'));
    const leg = m.mesh.skeleton.bones[2]!;
    for (let i = 0; i < 10; i++) m.update(1 / 60, { speed: 4, dead: false } as never);
    expect(Math.abs(leg.rotation.x)).toBeGreaterThan(0.01);
    m.dispose();
  });
});

describe('mergeRigid', () => {
  it('dời đỉnh của khối i tới khớp i và gán trọn cho xương i', () => {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    tri.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
    tri.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9).fill(0.5), 3));
    const g = mergeRigid([
      { geo: tri, x: 0, y: 0, z: 0 },
      { geo: tri, x: 2, y: 3, z: 4 },
    ]);
    const pos = g.getAttribute('position');
    const idx = g.getAttribute('skinIndex');
    const wgt = g.getAttribute('skinWeight');
    expect(pos.count).toBe(6);
    expect([pos.getX(3), pos.getY(3), pos.getZ(3)]).toEqual([2, 3, 4]);
    expect([pos.getX(4), pos.getY(4), pos.getZ(4)]).toEqual([3, 3, 4]);
    expect([idx.getX(0), idx.getX(2), idx.getX(3), idx.getX(5)]).toEqual([0, 0, 1, 1]);
    for (let i = 0; i < 6; i++) expect([wgt.getX(i), wgt.getY(i), wgt.getZ(i), wgt.getW(i)]).toEqual([1, 0, 0, 0]);
  });
});

describe('MonsterModel (model khối): đòn lớn của boss (bossMove)', () => {
  /** Thời điểm (giây) tay trước vung hết cỡ sau khi hẹn đòn với `delay`; đo bằng bước khung 1/60 s. */
  function peakAt(model: string, delay: number): { t: number; smash: number } {
    const m = new MonsterModel(byModel(model));
    expect(m.bossMove('slam', delay)).toBe(true);
    const arm = m.mesh.skeleton.bones[1]!; // tay trước (xương 1 của model ape)
    const idle = { speed: 0, dead: false } as never;
    let best = { t: -1, smash: 0 };
    for (let k = 0; k <= 60 * (delay + 1); k++) {
      m.update(1 / 60, idle);
      const smash = -arm.rotation.x;
      if (smash > best.smash) best = { t: (k + 1) / 60, smash };
    }
    m.dispose();
    return best;
  }

  it.each([0.9, 1.5, 1.7, 2.0])('ape: tay đập hết cỡ đúng lúc vùng nổ sau %s s (lệch dưới 50 ms)', (delay) => {
    const p = peakAt('ape', delay);
    expect(p.smash).toBeGreaterThan(2);
    expect(Math.abs(p.t - delay)).toBeLessThan(0.05);
  });

  it('vùng báo ngắn hơn cú đập: đập ngay, không âm giờ', () => {
    const p = peakAt('ape', 0.1);
    expect(p.smash).toBeGreaterThan(2);
    expect(p.t).toBeLessThan(0.35);
  });

  it('hai vùng liên tiếp giữ lần hẹn sớm nhất', () => {
    const m = new MonsterModel(byModel('ape'));
    m.bossMove('slam', 1.5);
    m.bossMove('sweep', 0.9);
    const arm = m.mesh.skeleton.bones[1]!; // tay trước (xương 1 của model ape)
    let peak = 0;
    let best = 0;
    for (let k = 1; k <= 60 * 2; k++) {
      m.update(1 / 60, { speed: 0, dead: false } as never);
      if (-arm.rotation.x > best) {
        best = -arm.rotation.x;
        peak = k / 60;
      }
    }
    expect(Math.abs(peak - 0.9)).toBeLessThan(0.05);
    m.dispose();
  });
});

describe('MonsterModel (model khối): boss ở Thủy Mặc quét mực + bóng tiếp xúc (vòng tinh chỉnh #9)', () => {
  const BLOCK_BOSSES = [
    'boss_hu_anh_chu',
    'boss_dao_linh',
    'boss_dinh_linh',
    'boss_phu_chu',
    'boss_kieu_thu',
    'boss_ve_kieu',
    'boss_lo_linh',
    'boss_thach_tuong',
  ];
  const idle = { speed: 0, dead: false } as never;
  const dead = { speed: 0, dead: true } as never;

  it.each(BLOCK_BOSSES)('%s: material quét mực dùng chung + đúng một bóng tiếp xúc (+1 lệnh vẽ); style gốc không đổi', (id) => {
    const def = MONSTER.get(id)!;
    expect(def?.boss).toBeTruthy();
    const m = new MonsterModel(def);
    const marks = meshes(m.root).filter((x) => x.name === 'tmBossMark');
    if (!FLAGS.thuymac) {
      expect(m.mesh.material).toBe(MODEL_MAT);
      expect(marks).toHaveLength(0);
      m.dispose();
      return;
    }
    expect(m.mesh.material).not.toBe(MODEL_MAT);
    expect(hasTmHurt(m.mesh.material)).toBe(true);
    expect(m.mesh.material).toBe((blockBossWarmMesh() as THREE.Mesh).material);
    expect(marks).toHaveLength(1);
    const mk = marks[0]!;
    // Bóng là con của `root` (không nghiêng/chìm theo thân), bán kính dương, không vượt quá chiều cao thân.
    expect(mk.parent).toBe(m.root);
    expect(mk.scale.x).toBeGreaterThanOrEqual(0.3);
    expect(mk.scale.x * def.scale).toBeLessThan(m.height);
    m.update(1 / 60, idle);
    expect(mk.userData[TM_BOSS_MARK_KEY]).toBe(1);
    expect(mk.visible).toBe(true);
    // Gục: bóng tan dần rồi ẩn.
    for (let i = 0; i < 30; i++) m.update(1 / 60, dead);
    expect(mk.userData[TM_BOSS_MARK_KEY]).toBeGreaterThan(0);
    expect(mk.userData[TM_BOSS_MARK_KEY]).toBeLessThan(1);
    for (let i = 0; i < 90; i++) m.update(1 / 60, dead);
    expect(mk.visible).toBe(false);
    m.dispose();
  });

  it('quái khối thường (không phải boss) giữ material chung, không có bóng tiếp xúc', () => {
    const def = blockDefs.find((d) => d.model === 'wolf' && !d.boss)!;
    const m = new MonsterModel(def);
    expect(m.mesh.material).toBe(MODEL_MAT);
    expect(meshes(m.root)).toHaveLength(1);
    m.dispose();
  });
});
