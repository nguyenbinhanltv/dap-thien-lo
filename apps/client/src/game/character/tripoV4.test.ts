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
import { BASIC_HIT, BASIC_MOVES, DIR_LOCO_CLIPS, TURN_CLIPS } from './skillClips';
import { DIR_LOCO } from './ikpose';
import { TripoV4Players, V4_ATK_RATE, V4_CLIP_MAP, V4_HEIGHT, V4_LIBS, V4_MODELS, basicAttackClip, basicMoveClip, clipsOf, dirLocoRefs, templateOf, v4KeyOf, warpClip } from './tripoV4';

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
  it('basicMoveClip: clip riêng atk_* phát nguyên clip nhịp 1; thiếu thì atk_old_* cắt + nhịp V4_ATK_RATE', () => {
    const ts = Array.from({ length: 61 }, (_, i) => i / 30);
    const long = clip('atk_old_1', ts, ts.flatMap((t) => [t, 0, 0]));
    const own = clip('atk_1', ts.slice(0, 24), ts.slice(0, 24).flatMap((t) => [t, 0, 0]));
    const both = new Map([['atk_old_1', long], ['atk_1', own]]);
    const CL = { atk_old_1: { duration: 2, loop: false, fps: 30, refSpeed: 0, hitAt: 0.7 }, atk_1: { duration: 0.8, loop: false, fps: 30, refSpeed: 0, hitAt: 0.267 } };
    const a = basicMoveClip(both, CL, 'phi_kiem')!;
    expect(a).toMatchObject({ src: 'atk_1', rate: 1 });
    expect(a.clip.name).toBe('move_phi_kiem');
    expect(a.clip.duration).toBeCloseTo(own.duration, 5);
    expect(own.name).toBe('atk_1'); // clip gốc của thư viện không bị đổi tên
    const b = basicMoveClip(new Map([['atk_old_1', long]]), CL, 'phi_kiem')!;
    expect(b).toMatchObject({ src: 'atk_old_1', rate: V4_ATK_RATE });
    expect(b.clip.duration).toBeLessThan(long.duration);
    expect(basicMoveClip(new Map(), CL, 'phi_kiem')).toBeNull();
    expect(basicMoveClip(both, CL, 'khong_co')).toBeNull();
  });
});

describe.skipIf(!have)('tripoV4 asset', () => {
  it('mẫu dựng được: thư viện có đủ clip (chỉ clip Tripo), ba đòn thường atk_*, kiếm lưng trên vai và kiếm tay đúng hướng', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.m), cache.acquire(V4_LIBS.m)]);
    const t = templateOf(h, lib, 'm');
    for (const n of Object.keys(clipsOf('m'))) expect(lib.animations.some((c) => c.name === n), n).toBe(true);
    expect(t.clips.map((c) => c.name).sort()).toEqual(Object.keys(clipsOf('m')).sort());
    for (const id of Object.keys(BASIC_MOVES)) {
      const mc = t.moves?.get(id);
      expect(mc, id).toBeTruthy();
      // Kiếm tu nam có clip riêng `atk_*`: động tác dài đúng clip (nhịp 1)
      expect(mc!.full.duration, id).toBeCloseTo(clipsOf('m')[BASIC_MOVES[id]!]!.duration, 1);
      expect(mc!.def.hit![0]).toBeCloseTo(BASIC_HIT, 3);
      expect(mc!.full.name).toBe(`move_${id}`);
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

describe('T3 chạy lùi / ngang / xoay riêng Kiếm tu', () => {
  it('bốn thư viện Kiếm tu có clip lùi / ngang (vòng lặp, tốc độ gốc riêng) và xoay 90° đã bỏ quay; Lâm Thồn không có nên lùi về `run`', () => {
    expect(V4_CLIP_MAP).toMatchObject({ back: DIR_LOCO_CLIPS.back, strafeL: DIR_LOCO_CLIPS.strafeL, strafeR: DIR_LOCO_CLIPS.strafeR });
    for (const k of ['m', 'lp', 'f', 'flp'] as const) {
      const CL = clipsOf(k);
      const refs = dirLocoRefs(CL);
      expect(refs, k).not.toBeNull();
      for (const st of ['back', 'strafeL', 'strafeR'] as const) {
        const c = CL[DIR_LOCO_CLIPS[st]]!;
        expect(c.loop, `${k} ${st}`).toBe(true);
        expect(c.own, `${k} ${st}`).toBe(true);
        expect(refs![st], `${k} ${st}`).toBe(c.refSpeed);
        // tốc độ gốc nguồn (1–2,2 đv/s), 6 m/s trong game thì nhịp phát vẫn dưới trần 2,2
        expect(c.refSpeed, `${k} ${st}`).toBeGreaterThan(0.9);
        expect(c.refSpeed, `${k} ${st}`).toBeLessThan(2.5);
      }
      for (const id of [TURN_CLIPS.left, TURN_CLIPS.right]) expect(CL[id]?.own, `${k} ${id}`).toBe(true);
      expect(Math.abs(CL[TURN_CLIPS.left]!.turn ?? 0), k).toBeGreaterThan(80);
      expect(Math.abs(CL[TURN_CLIPS.right]!.turn ?? 0), k).toBeGreaterThan(80);
      // phản ảnh: clip riêng, đỉnh 0,4 s như hitAt của chiêu
      expect(CL.skill_phan_anh!.hitAt, k).toBeCloseTo(0.4, 1);
    }
    for (const k of ['lt', 'ltlp'] as const) expect(dirLocoRefs(clipsOf(k)), k).toBeNull();
  });
});

describe('Lâm Thồn (khóa lt)', () => {
  it('asset, thư viện clip và chiều cao riêng', () => {
    expect(V4_MODELS.lt).toBe('chr_lam_thon');
    expect(V4_LIBS.lt).toBe('anim_tripo_lt');
    expect(Object.keys(clipsOf('lt'))).toEqual(expect.arrayContaining(['base_guard', 'atk_old_1', 'ult_co_chi']));
    expect(clipsOf('lt').ult_co_chi!.duration).toBeGreaterThan(2);
  });
});

describe('Kiếm tu nam low-poly (khóa lp, mặc định) và Lâm Thồn low-poly (khóa ltlp)', () => {
  it('asset, thư viện clip riêng (rig lp khác rig thường) và số đo clip', () => {
    expect(V4_MODELS.lp).toBe('chr_v4_nam_lp');
    expect(V4_LIBS.lp).toBe('anim_tripo_v4_nam_lp');
    expect(V4_HEIGHT.lp).toBe(V4_HEIGHT.m);
    expect(Object.keys(clipsOf('lp'))).toEqual(expect.arrayContaining(['base_guard', 'base_run', 'atk_old_1', 'atk_old_2', 'atk_old_3', 'react_knockdown', 'atk_1']));
    expect(clipsOf('lp').atk_old_1!.hitAt).toBeCloseTo(clipsOf('m').atk_old_1!.hitAt!, 1); // cùng clip nguồn nên cùng khoảnh khắc đánh
    expect(V4_MODELS.ltlp).toBe('chr_lam_thon_lp');
    expect(V4_LIBS.ltlp).toBe('anim_tripo_lt_lp');
    expect(Object.keys(clipsOf('ltlp'))).toEqual(expect.arrayContaining(['base_guard', 'atk_old_1', 'ult_co_chi']));
  });
});

const haveLt = !!MANIFEST.assets[V4_MODELS.lt] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.lt]!.file)) && !!MANIFEST.assets[V4_LIBS.lt] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_LIBS.lt]!.file));
describe.skipIf(!haveLt)('Lâm Thồn: model + thư viện clip thật', () => {
  it('dựng template: 78 xương, đủ clip game và clip riêng ult_co_chi, chiều cao hợp lý', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.lt), cache.acquire(V4_LIBS.lt)]);
    const t = templateOf(h, lib, 'lt');
    expect(t.height).toBeGreaterThan(0.5);
    expect(t.height).toBeLessThan(1.5);
    for (const name of ['base_guard', 'base_walk', 'base_run', 'atk_old_1', 'atk_old_2', 'atk_old_3', 'ult_old', 'ult_co_chi']) expect(clipsOf('lt')[name], name).toBeDefined();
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
    for (const name of ['base_guard', 'base_run', 'atk_old_1', 'atk_old_2', 'atk_old_3', 'atk_1', 'atk_2', 'atk_3']) expect(t.clips.some((c) => c.name === name), name).toBe(true);
    // clip sân khấu gọi theo tên là clip Tripo của thư viện (cùng thời lượng), không còn pose IK `pose_*`
    const libDur = (n: string) => lib.animations.find((c) => c.name === n)!.duration;
    for (const name of ['cue_enter', 'react_stun', 'react_knockdown', 'react_getup', 'cue_win', 'ult_old', 'move_dodge']) {
      const c = t.clips.filter((x) => x.name === name);
      expect(c, name).toHaveLength(1);
      expect(c[0]!.duration, name).toBeCloseTo(libDur(name), 3);
    }
    expect(t.clips.some((c) => c.name.startsWith('pose_'))).toBe(false);
    h.release();
    lib.release();
  });
});

const haveLtLp = !!MANIFEST.assets[V4_MODELS.ltlp] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_MODELS.ltlp]!.file)) && !!MANIFEST.assets[V4_LIBS.ltlp] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[V4_LIBS.ltlp]!.file));
describe.skipIf(!haveLtLp)('Lâm Thồn low-poly: model + thư viện clip thật', () => {
  it('dựng template: đổ bóng phẳng, đủ clip game và clip riêng ult_co_chi', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.ltlp), cache.acquire(V4_LIBS.ltlp)]);
    const t = templateOf(h, lib, 'ltlp');
    expect(t.height).toBeGreaterThan(0.5);
    expect(t.height).toBeLessThan(1.5);
    for (const m of t.mat) expect(m.flatShading).toBe(true);
    for (const name of ['base_guard', 'base_run', 'atk_old_1', 'ult_co_chi']) expect(t.clips.some((c) => c.name === name), name).toBe(true);
    h.release();
    lib.release();
  });
});

describe('v4KeyOf (khóa số đo clip theo model đang nạp)', () => {
  it('mặc định low-poly: m → lp, lt → ltlp, f → flp; số đo clip lấy theo khóa đó (hitAt rig lp ≠ rig thường)', () => {
    expect(v4KeyOf('m')).toBe('lp');
    expect(v4KeyOf('lt')).toBe('ltlp');
    expect(v4KeyOf('f')).toBe('flp');
    // Số đo đúng rig: atk_old_3 của Lâm Thồn hi và lp lệch nhau; sân khấu idle phải đọc bản đang hiển thị (lp)
    expect(clipsOf(v4KeyOf('lt')).atk_old_3!.hitAt).toBe(clipsOf('ltlp').atk_old_3!.hitAt);
    expect(clipsOf('lt').atk_old_3!.hitAt).not.toBe(clipsOf('ltlp').atk_old_3!.hitAt);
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

describe.skipIf(!haveLp || !haveLtLp)('playClip: clip Tripo, clip riêng model chỉ có ở model đó', () => {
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
  it('Kiếm tu nam: clip chiêu mượn tạm (atk_old_*), lướt, tuyệt chiêu phát được; tên pose cũ và tên clip cũ (trước 08/12) thì không', async () => {
    const players = new TripoV4Players(cache);
    const p = await viewOf(players, 'm');
    for (const c of ['atk_old_1', 'atk_old_2', 'atk_old_3', 'move_dodge', 'ult_old', 'cue_win', 'ult_van_kiem']) expect(p.playClip(c), c).toBe(true);
    expect(p.playClip('pose_kt_win')).toBe(false);
    for (const c of ['kt_win', 'victory', 'attack', 'idle', 'kt_idle']) expect(p.playClip(c), c).toBe(false);
    players.dispose();
  });
  it('Lâm Thồn: clip Tripo phát được (kể cả clip mượn), pose cũ không', async () => {
    const players = new TripoV4Players(cache);
    const p = await viewOf(players, 'lt');
    for (const c of ['atk_old_1', 'atk_old_2', 'atk_old_3', 'cue_win']) expect(p.playClip(c), c).toBe(true);
    expect(p.playClip('pose_kt_dodge')).toBe(false);
    players.dispose();
  });
});

describe.skipIf(!haveLp || !haveLtLp)('Mốc đổi kiếm trong clip vào sân / thắng (T2 08/12)', () => {
  type P = { update(dt: number, a: object): void; playClip(n: string, r?: number): boolean; swordDrawn: boolean };
  const viewOf = async (players: TripoV4Players, g: string): Promise<P> => {
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending(g);
      view = players.create(g);
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    expect(view).not.toBeNull();
    return view as unknown as P;
  };
  const base = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };
  const run = (p: P, sec: number) => {
    for (let t = 0; t < sec; t += 1 / 60) p.update(1 / 60, base);
  };
  it('Kiếm tu: cue_enter bắt đầu kiếm trên lưng, rút ở mốc; cue_win bắt đầu kiếm ở tay, tra ở mốc', async () => {
    const players = new TripoV4Players(cache);
    const p = await viewOf(players, 'm');
    const enter = clipsOf('lp').cue_enter!;
    const win = clipsOf('lp').cue_win!;
    expect(enter).toMatchObject({ own: true, swordDrawn: true });
    expect(win).toMatchObject({ own: true, swordDrawn: false });
    run(p, 0.1);
    expect(p.playClip('cue_enter')).toBe(true);
    expect(p.swordDrawn).toBe(false);
    run(p, enter.swordAt! - 0.05);
    expect(p.swordDrawn).toBe(false);
    run(p, 0.1);
    expect(p.swordDrawn).toBe(true);
    expect(p.playClip('cue_win')).toBe(true);
    expect(p.swordDrawn).toBe(true);
    run(p, win.swordAt! - 0.05);
    expect(p.swordDrawn).toBe(true);
    run(p, 0.1);
    expect(p.swordDrawn).toBe(false);
    players.dispose();
  });
  it('Lâm Thồn: cue_win là clip chung, không có mốc (kiếm không đổi)', async () => {
    expect(clipsOf('ltlp').cue_win!.swordAt).toBeUndefined();
    const players = new TripoV4Players(cache);
    const p = await viewOf(players, 'lt');
    run(p, 0.1);
    const before = p.swordDrawn;
    expect(p.playClip('cue_win')).toBe(true);
    run(p, 2);
    expect(p.swordDrawn).toBe(before);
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

describe.skipIf(!haveLp)('Hất ngã: knockdown() nối clip Tripo react_knockdown → nằm → react_getup', () => {
  it('shot hất ngã mang clip đứng dậy `react_getup` (thiếu thì up = undefined và khâu đứng dậy không bao giờ phát)', async () => {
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
    expect(p.shot?.next).toBe('react_getup');
    players.dispose();
  });
});

const haveAsset = (id: string): boolean => !!MANIFEST.assets[id] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[id]!.file));
describe.skipIf(!haveAsset(V4_MODELS.flp) || !haveAsset(V4_LIBS.flp))('Kiếm tu nữ low-poly: đứng nghỉ riêng nữ, phản ứng / vào sân / thắng là clip riêng Kiếm tu (T2 08/12)', () => {
  it('trạng thái nền: đứng nghỉ = `base_idle` riêng, thủ thế / đi / chạy chung; react_hit / react_death / cue_* là clip riêng Kiếm tu (#C63)', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.flp), cache.acquire(V4_LIBS.flp)]);
    const t = templateOf(h, lib, 'flp');
    for (const m of t.mat) expect(m.flatShading).toBe(true);
    expect(t.clipMap).toMatchObject({ idle: 'base_idle', combatIdle: 'base_guard', walk: 'base_walk', hit: 'react_hit', death: 'react_death', run: 'base_run' });
    // `base_guard` giữ clip chung (thế chuẩn G-khớp); `base_idle` nữ riêng (khác bản nam)
    for (const id of ['base_guard', 'base_walk', 'base_run']) expect(clipsOf('flp')[id]!.own, id).toBeUndefined();
    for (const id of ['base_idle', 'react_hit', 'react_death', 'cue_enter', 'cue_win', 'atk_2']) expect(clipsOf('flp')[id]!.own, id).toBe(true);
    // mỗi tên đúng một animation (clip riêng thay clip chung cùng tên, không trùng)
    const names = t.clips.map((c) => c.name);
    expect(names.length).toBe(new Set(names).size);
    for (const id of ['cue_win', 'cue_enter', 'base_idle']) expect(names, id).toContain(id);
    expect(t.clips.some((c) => c.name.startsWith('pose_'))).toBe(false);
    h.release();
    lib.release();
  });
});

describe.skipIf(!haveAsset(V4_MODELS.lp) || !haveAsset(V4_LIBS.lp))('Kiếm tu nam low-poly: chạy bằng clip Tripo `base_run` (#C54)', () => {
  it('đứng nghỉ = `base_idle` riêng (T2 08/12), trúng đòn / chết dùng clip riêng Kiếm tu cùng tên, chạy dùng `base_run` Tripo (kt_run nam sải 0,35 m làm chân trượt, đã gỡ) và đi có refSpeed riêng', async () => {
    const [h, lib] = await Promise.all([cache.acquire(V4_MODELS.lp), cache.acquire(V4_LIBS.lp)]);
    const t = templateOf(h, lib, 'lp');
    expect(t.clipMap).toMatchObject({ idle: 'base_idle', combatIdle: 'base_guard', hit: 'react_hit', death: 'react_death' });
    const names = t.clips.map((c) => c.name);
    expect(names.length).toBe(new Set(names).size);
    expect(t.clipMap.meditate).toBeUndefined(); // thiền: lùi về đứng (`states.ts`), clip kt_meditate đã gỡ
    expect(t.clipMap.run).toBe('base_run');
    const players = new TripoV4Players(cache);
    let view: ReturnType<TripoV4Players['create']> = null;
    for (let i = 0; i < 400 && !view; i++) {
      players.pending('m');
      view = players.create('m');
      if (!view) await new Promise((r) => setTimeout(r, 25));
    }
    const p = view as unknown as { refSpeed: number; locoRef: Record<string, number>; scaleS: number };
    expect(p.refSpeed / p.scaleS).toBeCloseTo(clipsOf('lp').base_run!.refSpeed, 3);
    expect(p.locoRef.walk! / p.scaleS).toBeCloseTo(clipsOf('lp').base_walk!.refSpeed, 3);
    // T3: lùi / ngang có clip riêng + tốc độ gốc riêng; núm `anim.dirLoco` mặc định BẬT (08/12 sau #1558), tắt thì về đường cũ
    expect(DIR_LOCO.on).toBe(true);
    expect(view!.hasDirLoco?.()).toBe(true);
    DIR_LOCO.on = false;
    try {
      expect(view!.hasDirLoco?.()).toBe(false);
    } finally {
      DIR_LOCO.on = true;
    }
    expect(p.locoRef.back! / p.scaleS).toBeCloseTo(clipsOf('lp').move_run_back!.refSpeed, 3);
    expect(p.locoRef.strafeL! / p.scaleS).toBeCloseTo(clipsOf('lp').move_strafe_l!.refSpeed, 3);
    for (const id of Object.values(DIR_LOCO_CLIPS)) expect(names, id).toContain(id);
    players.dispose();
  });
});
