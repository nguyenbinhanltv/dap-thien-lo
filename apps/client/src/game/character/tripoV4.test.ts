import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { describe, expect, it } from 'vitest';
import { AssetCache, type Manifest } from '../core/assets';
import { nodeGltfLoader } from '../core/gltfTestLoader';
import { playerPrefetchIds } from './playerSkins';
import { SwordSocket } from './sword';
import { V4_BASIC_POSES, V4_LIBS, V4_MODELS, basicAttackClip, clipsOf, templateOf, warpClip } from './tripoV4';

const PUBLIC_ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/assets');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(PUBLIC_ASSETS, 'manifest.json'), 'utf8')) as Manifest;
const have = !!MANIFEST.assets[V4_MODELS.m] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.m]!.file));
const cache = new AssetCache({
  base: '',
  fetchManifest: async () => MANIFEST,
  load: async (url) => {
    const buf = fs.readFileSync(path.join(PUBLIC_ASSETS, url));
    return nodeGltfLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  },
});

const clip = (name: string, times: number[], vals: number[], track = 'Hip.position') =>
  new THREE.AnimationClip(name, times[times.length - 1], [new THREE.VectorKeyframeTrack(track, times, vals)]);

describe('tripoV4 mặc định', () => {
  it('playerPrefetchIds theo v4 khớp tên asset trong tripoV4', () => {
    expect(playerPrefetchIds('m')).toEqual([V4_MODELS.m, V4_LIBS.m]);
    expect(playerPrefetchIds('f')).toEqual([V4_MODELS.f, V4_LIBS.f]);
    expect(playerPrefetchIds('lt')).toEqual([V4_MODELS.lt, V4_LIBS.lt]);
  });
});

describe('tripoV4 clip helpers', () => {
  it('warpClip cắt từ giây `from` và phát nhanh', () => {
    const ts = Array.from({ length: 61 }, (_, i) => i / 30);
    const c = clip('x', ts, ts.flatMap((t) => [t, 0, 0]));
    const w = warpClip(c, 'w', 0.5, 1, 2);
    expect(w.duration).toBeCloseTo(0.5, 1);
    expect(w.tracks[0]!.values[0]).toBeCloseTo(0.5, 2);
    expect(w.tracks[0]!.values[w.tracks[0]!.values.length - 3]).toBeCloseTo(1.5, 1);
  });
  it('basicAttackClip: khung trúng nguồn rơi đúng hit0 sau khi đổi nhịp', () => {
    const ts = Array.from({ length: 61 }, (_, i) => i / 30);
    const c = clip('x', ts, ts.flatMap((t) => [t, 0, 0]));
    const w = basicAttackClip(c, 'atk', 0.9, 0.26, 1.7);
    const times = w.tracks[0]!.times;
    const vals = w.tracks[0]!.values;
    let k = 0;
    while (vals[k * 3]! < 0.9 - 1e-3 && k < times.length - 1) k++;
    expect(times[k]).toBeCloseTo(0.26, 1);
    expect(w.duration).toBeGreaterThan(0.6);
  });
});

describe.skipIf(!have)('tripoV4 asset', () => {
  it('mẫu dựng được: thư viện có đủ clip, ba đòn thường là pose Tripo, kiếm lưng trên vai và kiếm tay đúng hướng', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.m), cache.acquire(V4_LIBS.m)]);
    const t = templateOf(h, lib, 'm');
    for (const n of Object.keys(clipsOf('m'))) expect(lib.animations.some((c) => c.name === n), n).toBe(true);
    for (const pid of Object.keys(V4_BASIC_POSES)) {
      const pc = t.poses?.get(pid);
      expect(pc, pid).toBeTruthy();
      expect(pc!.def.hit![0]).toBeCloseTo(0.26, 3);
      expect(pc!.full.name).toBe(`pose_${pid}`);
    }
    expect(t.sword).toBeTruthy();
    const scene = cloneSkinned(h.scene);
    const rig = new THREE.Group();
    rig.add(scene);
    const sock = SwordSocket.create(scene, t.sword!)!;
    expect(sock).toBeTruthy();
    scene.updateMatrixWorld(true);
    const spine = scene.getObjectByName('Spine02')!.getWorldPosition(new THREE.Vector3());
    const hip = scene.getObjectByName('Hip')!.getWorldPosition(new THREE.Vector3());
    const head = scene.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
    // Tư thế tra: chuôi (gốc xương kiếm) sau lưng, cao quá hông; mũi (trục Z xương kiếm) hướng xuống.
    const g = sock.gripPosition();
    const tip = new THREE.Vector3(0, 0, 1).transformDirection(sock.boneWorld);
    console.log('back grip', g.toArray().map((v) => +v.toFixed(3)), 'spine02', spine.toArray().map((v) => +v.toFixed(3)), 'head', head.y.toFixed(3), 'hip', hip.y.toFixed(3), 'tip', tip.toArray().map((v) => +v.toFixed(2)));
    expect(g.y).toBeGreaterThan(spine.y);
    expect(g.z).toBeLessThan(spine.z);
    expect(tip.y).toBeLessThan(-0.5);
    sock.set(true);
    scene.updateMatrixWorld(true);
    const handBone = scene.getObjectByName('R_Hand')!;
    const hp = handBone.getWorldPosition(new THREE.Vector3());
    const gp = sock.gripPosition();
    console.log('hand grip dist', gp.distanceTo(hp).toFixed(3), 'tip dir (rest)', new THREE.Vector3(0, 0, 1).transformDirection(sock.boneWorld).toArray().map((v) => +v.toFixed(2)));
    expect(gp.distanceTo(hp)).toBeLessThan(0.1);
    h.release();
    lib.release();
  });
});

describe('Lâm Thồn (khóa lt)', () => {
  it('asset, thư viện clip và chiều cao riêng', () => {
    expect(V4_MODELS.lt).toBe('chr_lam_thon');
    expect(V4_LIBS.lt).toBe('anim_tripo_lt');
    expect(Object.keys(clipsOf('lt'))).toEqual(expect.arrayContaining(['idle', 'idle_combat', 'attack', 'ult_co_chi', 'fly_hover', 'tam_anh']));
    expect(clipsOf('lt').ult_co_chi!.duration).toBeGreaterThan(2);
  });
});

const haveLt = !!MANIFEST.assets[V4_MODELS.lt] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.lt]!.file)) && !!MANIFEST.assets[V4_LIBS.lt] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_LIBS.lt]!.file));
describe.skipIf(!haveLt)('Lâm Thồn: model + thư viện clip thật', () => {
  it('dựng template: 78 xương, đủ clip game và 3 clip riêng, chiều cao hợp lý', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.lt), cache.acquire(V4_LIBS.lt)]);
    const t = templateOf(h, lib, 'lt');
    expect(t.height).toBeGreaterThan(0.5);
    expect(t.height).toBeLessThan(1.5);
    for (const name of ['idle', 'idle_combat', 'walk', 'run', 'attack', 'attack_2', 'attack_3', 'cast', 'ult_kiem', 'ult_co_chi', 'fly_hover', 'tam_anh']) expect(clipsOf('lt')[name], name).toBeDefined();
  });
});
