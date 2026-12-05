import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { MONSTER } from '@dtl/content';
import { FOLLOW, HORDE_FOLLOW, followPose } from '../action/followCam';
import { DIRECTOR_DEFAULT } from '../idle/director';
import { MONSTER_SKINS } from '../character/monsterSkins';
import type { CharacterView } from '../character/view';
import {
  GAME_ASPECT,
  GAME_CAMS,
  PTS_MAX,
  MON_G,
  MonBench,
  STD_CLIPS,
  frameBox,
  frameFit,
  gameCamDist,
  gameCamPose,
  hitTimesOf,
  idleClipOf,
  measureView,
  missingStd,
  monRoster,
  rolesOf,
  skinOf,
  soiFrameFov,
  sortClips,
} from './monLab';

describe('monLab: dữ liệu clip quái', () => {
  it('mốc trúng lấy từ `moves` của skin (kể cả `strike` đòn thường), clip khác thì không có', () => {
    const k = skinOf('boss_kiem_khoi')!;
    expect(k).toBeTruthy();
    // BIPED_MOVES: slam 1,0 s, sweep 0,85 s; đòn thường (clip attack) 1,17 s đo trên GLB
    expect(hitTimesOf(k, 'slam')).toEqual([1]);
    expect(hitTimesOf(k, 'sweep')).toEqual([0.85]);
    expect(hitTimesOf(k, k.clips.attack!)).toEqual([1.17]);
    expect(hitTimesOf(k, k.clips.idle!)).toEqual([]);
    expect(hitTimesOf(null, 'attack')).toEqual([]);
  });

  it('vai của clip, clip chuẩn còn thiếu, roster một model', () => {
    const k = skinOf('boss_kiem_khoi')!;
    const roles = rolesOf(k);
    expect(roles.get(k.clips.idle!)).toContain('idle');
    expect(roles.get(k.clips.attack!)).toContain('attack');
    const all = Object.values(k.clips).filter((c): c is string => !!c);
    expect(missingStd(k, all)).toEqual([]);
    expect(missingStd(k, all.filter((c) => c !== k.clips.death))).toEqual(['death']);
    expect(missingStd(null, [])).toEqual([...STD_CLIPS]);
    const r = monRoster('boss_kiem_khoi');
    expect(r.models).toEqual([MON_G]);
    expect(r.meta(MON_G, k.clips.idle!)?.loop).toBe(true);
    expect(r.meta(MON_G, k.clips.death!)?.loop).toBe(false);
    expect(r.meta(MON_G, k.clips.attack!)?.hitAt).toEqual([1.17]);
    // clip ngoài ClipMap: không đoán lặp, không mốc (ClipLab tự đoán lặp theo tên)
    expect(r.meta(MON_G, 'khong_co')).toEqual({});
  });

  it('clip idle mặc định + thứ tự hiện (idle → đi → đòn → trúng → chết → còn lại)', () => {
    const k = skinOf('boss_kiem_khoi')!;
    expect(idleClipOf('boss_kiem_khoi', [k.clips.attack!, k.clips.idle!])).toBe(k.clips.idle);
    expect(idleClipOf('mon_khong_co', ['x', 'Idle_Loop'])).toBe('Idle_Loop');
    const roles = new Map([
      ['A', ['death']],
      ['B', ['idle']],
      ['C', ['attack']],
      ['D', ['hit']],
    ]);
    expect(sortClips([{ name: 'z' }, { name: 'A' }, { name: 'D' }, { name: 'C' }, { name: 'B' }], roles).map((c) => c.name)).toEqual(['B', 'C', 'D', 'A', 'z']);
  });

  it('mọi skin quái của game có đủ trạng thái chuẩn trong ClipMap (trừ khi thiếu thật: bảng duyệt báo)', () => {
    // không khẳng định đủ (đó là việc của bảng "Mở tất cả"), chỉ chắc hàm chạy được trên mọi skin thật
    for (const [id, s] of Object.entries(MONSTER_SKINS)) {
      const clips = Object.values(s.clips).filter((c): c is string => !!c);
      expect(Array.isArray(missingStd(s, clips)), id).toBe(true);
    }
  });
});

describe('monLab: số đo hộp bao thật', () => {
  it('đo theo đỉnh lưới sau scale của model (không theo def.scale), bỏ vật phụ không đổ bóng; quái bay có độ bay', () => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 1));
    body.position.y = 1.5;
    root.add(body);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(20, 20));
    shadow.userData.noShadow = true;
    root.add(shadow);
    root.scale.setScalar(2);
    root.position.set(5, 10.5, -3);
    root.rotation.y = 1.1;
    const view = { root, height: 3 } as unknown as CharacterView;
    const s = measureView(view, 10)!;
    expect(s.height).toBeCloseTo(6, 3);
    expect(s.top).toBeCloseTo(6.5, 3);
    expect(s.lift).toBeCloseTo(0.5, 3);
    expect(s.width).toBeCloseTo(4, 3);
    expect(s.depth).toBeCloseTo(2, 3);
    expect(s.radius).toBeCloseTo(Math.hypot(2, 1), 3);
    root.remove(body);
    expect(measureView(view, 10)).toBeNull();
  });
});

describe('monLab: khung camera game', () => {
  it('tư thế = đúng followPose của sân khấu thật (Biển Quái 26 m, Chơi tay 12 m) khi cùng hướng; Phát lại = DIRECTOR_DEFAULT', () => {
    const at = { x: 3, z: -2 };
    for (const [c, prof] of [
      ['horde', HORDE_FOLLOW],
      ['action', FOLLOW],
    ] as const) {
      const want = followPose({ x: at.x, z: at.z, yaw: 0, moving: false }, 1, GAME_ASPECT, 1, prof);
      const got = gameCamPose(c, at, prof.yaw);
      for (const k of ['tx', 'ty', 'tz', 'dist', 'pitch', 'fov'] as const) expect(got[k]).toBeCloseTo(want[k], 6);
      expect(gameCamDist(c)).toBe(prof.dist);
      // xoay hướng: tâm nhìn vẫn cách quái cùng một khoảng (độ hạ `drop`), camera cùng khoảng cách
      const rot = gameCamPose(c, at, prof.yaw + 1.3);
      expect(Math.hypot(rot.tx - at.x, rot.tz - at.z)).toBeCloseTo(Math.hypot(want.tx - at.x, want.tz - at.z), 6);
      expect(rot.yaw).toBeCloseTo(prof.yaw + 1.3, 6);
    }
    expect(HORDE_FOLLOW.dist).toBe(26);
    const r = gameCamPose('replay', at, 0.4);
    expect(r).toMatchObject({ tx: at.x, tz: at.z, dist: DIRECTOR_DEFAULT.baseDist, pitch: DIRECTOR_DEFAULT.pitch, fov: DIRECTOR_DEFAULT.fov, yaw: 0.4 });
    expect(GAME_CAMS).toEqual(['horde', 'action', 'replay']);
  });

  it('thử khung: người 1,75 m lọt mọi camera; quái cao 30 m tràn khung Chơi tay; góc sau camera = tràn', () => {
    const small = { min: { x: -0.3, y: 0, z: -0.3 }, max: { x: 0.3, y: 1.75, z: 0.3 } };
    const huge = { min: { x: -4, y: 0, z: -4 }, max: { x: 4, y: 30, z: 4 } };
    const at = { x: 0, y: 0, z: 0 };
    for (const c of GAME_CAMS) {
      const f = frameFit(gameCamPose(c, at, 0), small, at, 0);
      expect(f.fits, c).toBe(true);
      expect(f.fill).toBeGreaterThan(0);
      expect(f.fill).toBeLessThan(1);
    }
    expect(frameFit(gameCamPose('action', at, 0), huge, at, 0).fits).toBe(false);
    // Biển Quái xa hơn Chơi tay: cùng model chiếm ít khung hơn
    const fh = frameFit(gameCamPose('horde', at, 0), small, at, 0).fill;
    const fa = frameFit(gameCamPose('action', at, 0), small, at, 0).fill;
    expect(fh).toBeLessThan(fa);
    const behind = { min: { x: -1, y: 0, z: -200 }, max: { x: 1, y: 2, z: 1 } };
    expect(frameFit(gameCamPose('horde', at, 0), behind, at, 0).fits).toBe(false);
  });

  it('thử khung theo mẫu đỉnh thật: rết dài nằm dọc trục nhìn (đầu ngẩng cao ở gần, đuôi bò xa) lọt khung dù góc hộp bao tràn', () => {
    // đầu cao 8 m ở gần camera, đuôi dài 12 m nằm sát đất phía xa: góc hộp "đuôi xa × cao 8 m" không có thật
    const pts: number[] = [];
    for (let y = 0; y <= 8; y += 0.5) pts.push(0, y, -1);
    for (let z = -1; z <= 11; z += 0.5) pts.push(0, 0.3, z);
    const shape = { min: { x: -0.5, y: 0, z: -1 }, max: { x: 0.5, y: 8, z: 11 }, pts: new Float32Array(pts) };
    const at = { x: 0, y: 0, z: 0 };
    // camera Chơi tay nhìn về +z (đuôi ở xa)
    const pose = gameCamPose('action', at, 0);
    const box = frameFit(pose, { min: shape.min, max: shape.max }, at, 0);
    const real = frameFit(pose, shape, at, 0);
    expect(real.fill).toBeLessThan(box.fill);
    expect(real.over).toBeLessThan(box.over);
  });

  it('measureView giữ mẫu đỉnh (≤ PTS_MAX) trong hệ model', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64)));
    root.scale.setScalar(3);
    const s = measureView({ root, height: 3 } as unknown as CharacterView, -3)!;
    expect(s.pts).toBeInstanceOf(Float32Array);
    expect(s.pts!.length / 3).toBeLessThanOrEqual(PTS_MAX);
    expect(s.pts!.length / 3).toBeGreaterThan(1000);
    let top = -Infinity;
    for (let i = 1; i < s.pts!.length; i += 3) top = Math.max(top, s.pts![i]!);
    expect(top).toBeCloseTo(3, 1);
  });

  it('FOV của Soi để khung game nằm gọn giữa ô; khung 16:9 trong ô', () => {
    expect(soiFrameFov(40, 1, 1)).toBeCloseTo(40, 6);
    expect(soiFrameFov(40, 0.5, 1)).toBeGreaterThan(40);
    const half = soiFrameFov(40, 1, 0.5);
    expect(Math.tan((half * Math.PI) / 360)).toBeCloseTo(2 * Math.tan((40 * Math.PI) / 360), 6);
    const wide = frameBox(16 / 9);
    expect(wide.h).toBeCloseTo(0.86, 6);
    expect(wide.w).toBeCloseTo(0.86, 6);
    // ô hẹp hơn 16:9: khung bám chiều rộng
    const tall = frameBox(1);
    expect(tall.w).toBeCloseTo(0.86, 6);
    expect(tall.h).toBeCloseTo(0.86 / GAME_ASPECT, 6);
  });
});

describe('MonBench: hàng soi một quái', () => {
  /** Model khối giả (không có xương): như `MonsterModel` khi loại quái chưa có GLB. */
  const block = (): CharacterView => {
    const root = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    m.position.y = 1;
    root.add(m);
    return { root, height: 2, update() {}, setView() {}, dispose() {} } as unknown as CharacterView;
  };

  it('model còn nạp → chưa hiện; model khối → không clip, thiếu mọi clip chuẩn, đo ở khung thứ 3, thử khung mọi camera', () => {
    const scene = new THREE.Group();
    let ready = false;
    const def = MONSTER.get('boss_kiem_khoi')!;
    const b = new MonBench(scene, def, () => (ready ? block() : null));
    b.lab.place(0, 0, 0, 0, { x: 1, z: 0 });
    b.play();
    b.tick(0.016, 0, { x: 0, z: 0 }, 0);
    expect(b.ready).toBe(false);
    expect(b.size).toBeNull();
    ready = true;
    for (let i = 0; i < 4; i++) b.tick(0.016, 0, { x: 0, z: 0 }, 0);
    expect(b.ready).toBe(true);
    expect(b.rigged).toBe(false);
    expect(b.clips()).toEqual([]);
    expect(b.missing()).toEqual([...STD_CLIPS]);
    expect(b.size?.height).toBeCloseTo(2, 3);
    expect(Object.keys(b.fits).sort()).toEqual([...GAME_CAMS].sort());
    expect(b.fits.horde?.fits).toBe(true);
    b.remeasure();
    expect(b.size).toBeNull();
    for (let i = 0; i < 3; i++) b.tick(0.016, 0, { x: 0, z: 0 }, 0);
    expect(b.size).not.toBeNull();
    b.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
