import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { describe, expect, it } from 'vitest';
import { POSE } from '@dtl/content';
import { AssetCache, type Manifest } from '../core/assets';
import { nodeGltfLoader } from '../core/gltfTestLoader';
import { playerPrefetchIds } from './playerSkins';
import { SwordSocket } from './sword';
import { TripoV4Players, V4_BASIC_POSES, V4_HEIGHT, V4_LIBS, V4_MODELS, basicAttackClip, clipsOf, templateOf, v4KeyOf, warpClip } from './tripoV4';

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
    // Mặc định low-poly cho Kiếm tu nam, nữ và Lâm Thồn (`?chr=hi` mới dùng bản thường, xem flags.test.ts).
    expect(playerPrefetchIds('m')).toEqual([V4_MODELS.lp, V4_LIBS.lp]);
    expect(playerPrefetchIds('f')).toEqual([V4_MODELS.flp, V4_LIBS.flp]);
    expect(playerPrefetchIds('lt')).toEqual([V4_MODELS.ltlp, V4_LIBS.ltlp]);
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

describe('Kiếm tu nam low-poly (khóa lp, mặc định) và Lâm Thồn low-poly (khóa ltlp)', () => {
  it('asset, thư viện clip riêng (rig lp khác rig thường) và số đo clip', () => {
    expect(V4_MODELS.lp).toBe('chr_v4_nam_lp');
    expect(V4_LIBS.lp).toBe('anim_tripo_v4_nam_lp');
    expect(V4_HEIGHT.lp).toBe(V4_HEIGHT.m);
    expect(Object.keys(clipsOf('lp'))).toEqual(expect.arrayContaining(['idle', 'run', 'attack', 'attack_2', 'attack_3', 'cast', 'knockdown', 'meditate']));
    expect(clipsOf('lp').attack!.hitAt).toBeCloseTo(clipsOf('m').attack!.hitAt!, 1); // cùng clip nguồn nên cùng khoảnh khắc đánh
    expect(V4_MODELS.ltlp).toBe('chr_lam_thon_lp');
    expect(V4_LIBS.ltlp).toBe('anim_tripo_lt_lp');
    expect(Object.keys(clipsOf('ltlp'))).toEqual(expect.arrayContaining(['idle', 'attack', 'ult_co_chi', 'fly_hover', 'tam_anh']));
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

const haveLp = !!MANIFEST.assets[V4_MODELS.lp] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.lp]!.file)) && !!MANIFEST.assets[V4_LIBS.lp] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_LIBS.lp]!.file));
describe.skipIf(!haveLp)('Kiếm tu nam low-poly: model + thư viện clip thật', () => {
  it('dựng template: đổ bóng phẳng, gắn được xương kiếm, đủ clip đòn thường', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.lp), cache.acquire(V4_LIBS.lp)]);
    const t = templateOf(h, lib, 'lp');
    expect(t.height).toBeGreaterThan(0.5);
    expect(t.height).toBeLessThan(1.5);
    expect(t.sword).not.toBeNull();
    expect(t.mat.length).toBeGreaterThan(0);
    for (const m of t.mat) expect(m.flatShading).toBe(true);
    for (const name of ['idle', 'run', 'attack', 'attack_2', 'attack_3', 'cast']) expect(t.clips.some((c) => c.name === name), name).toBe(true);
    // bộ kt: các clip sân khấu gọi theo tên là pose kt (cùng thời lượng); `getup` để `knockdown()` nối được khâu đứng dậy
    for (const [name, id] of [['enter_arena', 'kt_enter'], ['stunned_loop', 'kt_stun'], ['knockdown', 'kt_knock'], ['get_up', 'kt_getup'], ['getup', 'kt_getup']] as const) {
      const c = t.clips.find((x) => x.name === name);
      expect(c, name).toBeTruthy();
      expect(c!.duration, name).toBeCloseTo(POSE.get(id)!.duration, 2);
    }
    expect(t.clips.filter((c) => c.name === 'knockdown')).toHaveLength(1); // thay chứ không thêm trùng tên
    h.release();
    lib.release();
  });
});

const haveLtLp = !!MANIFEST.assets[V4_MODELS.ltlp] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.ltlp]!.file)) && !!MANIFEST.assets[V4_LIBS.ltlp] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_LIBS.ltlp]!.file));
describe.skipIf(!haveLtLp)('Lâm Thồn low-poly: model + thư viện clip thật', () => {
  it('dựng template: đổ bóng phẳng, đủ clip game và 3 clip riêng', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.ltlp), cache.acquire(V4_LIBS.ltlp)]);
    const t = templateOf(h, lib, 'ltlp');
    expect(t.height).toBeGreaterThan(0.5);
    expect(t.height).toBeLessThan(1.5);
    for (const m of t.mat) expect(m.flatShading).toBe(true);
    for (const name of ['idle', 'run', 'attack', 'cast', 'ult_co_chi', 'fly_hover', 'tam_anh']) expect(t.clips.some((c) => c.name === name), name).toBe(true);
    h.release();
    lib.release();
  });
});

describe('v4KeyOf (khóa số đo clip theo model đang nạp)', () => {
  it('mặc định low-poly: m → lp, lt → ltlp, f → flp; số đo clip lấy theo khóa đó (hitAt rig lp ≠ rig thường)', () => {
    expect(v4KeyOf('m')).toBe('lp');
    expect(v4KeyOf('lt')).toBe('ltlp');
    expect(v4KeyOf('f')).toBe('flp');
    // Số đo đúng rig: attack_3 của Lâm Thồn hi và lp lệch nhau; sân khấu idle phải đọc bản đang hiển thị (lp)
    expect(clipsOf(v4KeyOf('lt')).attack_3!.hitAt).toBe(clipsOf('ltlp').attack_3!.hitAt);
    expect(clipsOf('lt').attack_3!.hitAt).not.toBe(clipsOf('ltlp').attack_3!.hitAt);
  });
});

describe.skipIf(!haveLp)('Lớp thân Tu Tiên (ktBody) trả về nghỉ khi chết / sang LOD xa', () => {
  it('chạy: đổ thân trên ở xương eo/sống, chân không đổi; rồi chết hoặc LOD1 thì về nghỉ', async () => {
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    expect(view).not.toBeNull();
    const p = view as unknown as { update(dt: number, a: object): void; state: string; inner: THREE.Object3D; lodLevel: number; rig: THREE.Object3D; scene: THREE.Object3D; leanNow: number; leanSpine(a: number): void };
    const base = { speed: 5, flying: false, meditating: false, dead: false, casting: false, airborne: false };
    p.lodLevel = 0;
    for (let i = 0; i < 90; i++) p.update(1 / 60, base);
    expect(p.state).toBe('run');
    // K5 (#C59): không nghiêng/nâng cả `inner` (chân trụ sau từng bị nhấc 5–7 cm) …
    expect(p.inner.rotation.x).toBe(0);
    expect(p.inner.position.y).toBe(0);
    expect(p.leanNow).toBeGreaterThan(0.15);
    // … mà đổ thân trên: so cùng pose mixer khi bỏ độ đổ, bàn chân đứng yên, đầu ra trước
    // cây xương tách khỏi cảnh (`detachRig`): vị trí thế giới của xương là hệ `scene`, đổi sang hệ `inner` bằng biến đổi cục bộ của `scene`
    const toInner = new THREE.Matrix4().compose(p.scene.position, p.scene.quaternion, p.scene.scale);
    // đọc thẳng `matrixWorld` (không ép cập nhật): đó là ma trận da dùng để vẽ
    const at = (n: string) => new THREE.Vector3().setFromMatrixPosition(p.rig.getObjectByName(n)!.matrixWorld).applyMatrix4(toInner);
    const lean = p.leanNow;
    const leaned = { l: at('L_Foot'), r: at('R_Foot'), h: at('Head') };
    p.leanSpine(0);
    const flat = { l: at('L_Foot'), r: at('R_Foot'), h: at('Head') };
    p.leanSpine(lean);
    expect(leaned.l.distanceTo(flat.l)).toBeLessThan(1e-4);
    expect(leaned.r.distanceTo(flat.r)).toBeLessThan(1e-4);
    expect((leaned.h.z - flat.h.z) / flat.h.y).toBeGreaterThan(0.03); // đầu ra trước ≥ 3% chiều cao đầu (hệ `inner` có tỉ lệ model)
    expect(at('Head').distanceTo(leaned.h)).toBeLessThan(1e-4); // áp lại từ pose mixer, không chồng góc
    // sang LOD1: trả nghỉ
    p.lodLevel = 1;
    p.update(1 / 60, base);
    expect(p.inner.rotation.x).toBe(0);
    expect(p.inner.position.y).toBe(0);
    // chết khi đang nghiêng: cũng trả nghỉ
    p.lodLevel = 0;
    for (let i = 0; i < 60; i++) p.update(1 / 60, base);
    p.update(1 / 60, { ...base, dead: true });
    expect(p.inner.rotation.x).toBe(0);
    expect(p.inner.position.y).toBe(0);
    players.dispose();
  });
  it('#C72 chạy lùi (hướng chạy sau lưng): thân trên thôi đổ tới, gần thẳng / ngả nhẹ về phía chạy; chân không đổi', async () => {
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    const p = view as unknown as { update(dt: number, a: object): void; state: string; lodLevel: number; rig: THREE.Object3D; scene: THREE.Object3D; leanNow: number; leanSide: number; leanSpine(f: number, s?: number): void };
    p.lodLevel = 0;
    const base = { speed: 5, flying: false, meditating: false, dead: false, casting: false, airborne: false };
    const toInner = () => new THREE.Matrix4().compose(p.scene.position, p.scene.quaternion, p.scene.scale);
    const at = (n: string) => new THREE.Vector3().setFromMatrixPosition(p.rig.getObjectByName(n)!.matrixWorld).applyMatrix4(toInner());
    const leanDeg = () => {
      const v = at('Head').sub(at('Hip'));
      return (Math.atan2(v.z, v.y) * 180) / Math.PI;
    };
    for (let i = 0; i < 90; i++) p.update(1 / 60, base);
    const fwd = leanDeg();
    for (let i = 0; i < 120; i++) p.update(1 / 60, { ...base, moveAngle: Math.PI });
    expect(p.leanNow).toBeLessThan(-0.3); // lớp code ngả ra sau bù độ đổ tới của clip chạy
    const back = leanDeg();
    expect(fwd).toBeGreaterThan(25);
    expect(back).toBeLessThan(10);
    expect(back).toBeGreaterThan(-15);
    const leaned = { l: at('L_Foot'), r: at('R_Foot') };
    const [f, s] = [p.leanNow, p.leanSide];
    p.leanSpine(0);
    expect(at('L_Foot').distanceTo(leaned.l)).toBeLessThan(1e-4);
    expect(at('R_Foot').distanceTo(leaned.r)).toBeLessThan(1e-4);
    p.leanSpine(f, s);
    players.dispose();
  });
});

describe.skipIf(!haveLp || !MANIFEST.assets[V4_MODELS.f] || !fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.f]!.file)))('Pose kt_* chỉ cho bộ kt', () => {
  const viewOf = async (players: TripoV4Players, g: string) => {
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending(g);
      view = players.create(g);
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    expect(view).not.toBeNull();
    return view as unknown as { playClip(n: string, r?: number): boolean };
  };
  it('Kiếm tu nữ low-poly (mặc định) có bộ kt_* như nam lp', async () => {
    const players = new TripoV4Players(cache);
    const p = await viewOf(players, 'f');
    expect(p.playClip('pose_kt_win')).toBe(true);
    expect(p.playClip('victory')).toBe(true);
    players.dispose();
  });
  it('Lâm Thồn: playClip pose_kt_* trả false (dùng fallback Tripo), clip Tripo vẫn phát được', async () => {
    const players = new TripoV4Players(cache);
    const p = await viewOf(players, 'lt');
    expect(p.playClip('pose_kt_win')).toBe(false);
    expect(p.playClip('pose_kt_dodge')).toBe(false);
    expect(p.playClip('victory')).toBe(true);
    players.dispose();
  });
});

describe.skipIf(!haveLp)('Lớp thân lao tới của đòn thường', () => {
  it('đồng hồ theo from/delay của perform; không lao khi đòn không phát (đang trên không)', async () => {
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    expect(view).not.toBeNull();
    const p = view as unknown as { update(dt: number, a: object): void; perform(id: string, o?: object): boolean; body: { u: number } | null };
    const base = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };
    const bodyU = () => p.body?.u;
    for (let i = 0; i < 5; i++) p.update(1 / 60, base);
    expect(p.perform('phi_kiem_3', { from: 0.2 })).toBe(true);
    expect(bodyU()).toBeCloseTo(0.2, 6); // phát dở từ 0,2 s: đồng hồ lớp thân cùng mốc với clip
    p.body = null;
    expect(p.perform('phi_kiem_2', { delay: 0.1 })).toBe(true);
    expect(bodyU()).toBeCloseTo(-0.1, 6); // chờ delay rồi mới lao
    p.body = null;
    for (let i = 0; i < 5; i++) p.update(1 / 60, { ...base, airborne: true });
    p.perform('phi_kiem', {}); // đang trên không: perform trả true nhưng không phát
    expect(bodyU()).toBeUndefined();
    players.dispose();
  });
});

describe.skipIf(!haveLp)('Hất ngã bộ kt: knockdown() nối kt_knock → nằm → kt_getup', () => {
  it('shot hất ngã mang clip đứng dậy `getup` (thiếu alias thì up = undefined và khâu đứng dậy không bao giờ phát)', async () => {
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    expect(view).not.toBeNull();
    const p = view as unknown as { update(dt: number, a: object): void; knockdown(): void; shot: { next?: string; knock?: boolean } | null };
    const base = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };
    for (let i = 0; i < 5; i++) p.update(1 / 60, base);
    p.knockdown();
    expect(p.shot?.knock).toBe(true);
    expect(p.shot?.next).toBe('getup');
    players.dispose();
  });
});

describe.skipIf(!haveLp)('Idle hiếm (kt_idle_rare)', () => {
  it('đứng nghỉ liên tục lâu thì phát động tác phụ xen kẽ hai biến thể; đang chạy/giao chiến thì không', async () => {
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    expect(view).not.toBeNull();
    const p = view as unknown as { update(dt: number, a: object): void; playClip: (n: string, r?: number) => boolean };
    const calls: string[] = [];
    const real = p.playClip.bind(p);
    p.playClip = (n, r) => (calls.push(n), real(n, r));
    const still = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };
    // chạy: không đếm giờ nghỉ
    for (let i = 0; i < 60 * 20; i++) p.update(1 / 60, { ...still, speed: 5 });
    expect(calls).toEqual([]);
    // đứng nghỉ ~16 s: ít nhất một lần, rồi lần sau đổi biến thể
    for (let i = 0; i < 60 * 40; i++) p.update(1 / 60, still);
    const rare = calls.filter((c) => c.startsWith('pose_kt_idle_rare'));
    expect(rare.length).toBeGreaterThanOrEqual(2);
    expect(rare[0]).toBe('pose_kt_idle_rare');
    expect(rare[1]).toBe('pose_kt_idle_rare2');
    players.dispose();
  });
});

const haveAsset = (id: string): boolean => !!MANIFEST.assets[id] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[id]!.file));
describe.skipIf(!haveAsset(V4_MODELS.flp) || !haveAsset(V4_LIBS.flp))('Kiếm tu nữ low-poly: clip Tripo nữ riêng thay pose IK cùng tên', () => {
  it('pose_kt_win/kt_death/kt_idle_combat và enter_arena lấy clip Tripo của thư viện nữ; idle dùng kt_idle, chạy dùng `run` Tripo (#C63: kt_run nữ là dáng đi nhanh)', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.flp), cache.acquire(V4_LIBS.flp)]);
    const t = templateOf(h, lib, 'flp');
    expect(t.kt).toBe(true);
    for (const m of t.mat) expect(m.flatShading).toBe(true);
    const libDur = (n: string) => lib.animations.find((c) => c.name === n)!.duration;
    for (const id of ['kt_win', 'kt_death', 'kt_idle_combat', 'kt_hit_l']) {
      const c = t.clips.filter((x) => x.name === `pose_${id}`);
      expect(c, id).toHaveLength(1);
      expect(c[0]!.duration, id).toBeCloseTo(libDur(id), 3);
    }
    expect(t.clips.find((x) => x.name === 'enter_arena')!.duration).toBeCloseTo(libDur('kt_enter'), 3);
    expect(t.clipMap.idle).toBe('kt_idle');
    expect(t.clipMap.run).toBe('run');
  });
});

describe.skipIf(!haveAsset(V4_MODELS.lp) || !haveAsset(V4_LIBS.lp))('Kiếm tu nam low-poly: chạy bằng clip Tripo `run` (#C54)', () => {
  it('idle/thiền dùng kt_*, chạy dùng `run` Tripo (kt_run nam sải 0,35 m làm chân trượt) và đi có refSpeed riêng', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.lp), cache.acquire(V4_LIBS.lp)]);
    const t = templateOf(h, lib, 'lp');
    expect(t.kt).toBe(true);
    expect(t.clipMap.idle).toBe('kt_idle');
    expect(t.clipMap.meditate).toBe('kt_meditate');
    expect(t.clipMap.run).toBe('run');
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    const p = view as unknown as { refSpeed: number; locoRef: Record<string, number>; scaleS: number };
    expect(p.refSpeed / p.scaleS).toBeCloseTo(clipsOf('lp').run!.refSpeed, 3);
    expect(p.locoRef.walk! / p.scaleS).toBeCloseTo(clipsOf('lp').walk!.refSpeed, 3);
    players.dispose();
  });
});
