import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { BLEND_MAX, FOOT_FPS, blendW, clampBlend, clipTime, dataMarks, footContacts, headDur, lineupOffset, wrapHead } from './clipMarks';
import { CHECK_CLIP, ClipLab, LAB_MODELS, LINEUP_GAP, labCheck, modelOfPath, type LabModel } from './clipLab';
import { clipTrackRows } from './viewer';
import { clipsOf, heroKeyOf } from '../character/heroModels';
import type { CharacterView } from '../character/view';

/** Khoảng cách vòng (mod `cyc`) giữa hai mốc: lần chạm ngay chỗ nối cuối→đầu vòng có thể rơi vào khung cuối. */
const cdist = (a: number, b: number, cyc: number): number => {
  const d = Math.abs(a - b) % cyc;
  return Math.min(d, cyc - d);
};

/** Độ cao bàn chân của một bước: nhấc theo nửa sóng sin dương, chạm đất khi sóng về 0. */
const step = (t: number, phase: number): number => Math.max(0, Math.sin(2 * Math.PI * (t + phase))) * 0.3;

describe('mốc clip: hàm thuần', () => {
  it('footContacts: chân nhấc rồi hạ → mốc chạm đất đúng khung vận tốc dọc về ~0; vòng kín đếm cả lần chạm ở đầu vòng', () => {
    const n = 60;
    const L = Array.from({ length: n }, (_, i) => step(i / 30, 0));
    const R = Array.from({ length: n }, (_, i) => step(i / 30, 0.5));
    const tl = footContacts(L, 1 / 30, { loop: true, scale: 1 });
    expect(tl).toHaveLength(2);
    expect(tl[0]).toBeCloseTo(0.5, 1);
    expect(tl[1]).toBeCloseTo(1.5, 1);
    // chân phải hạ ở 1 s và ở chỗ nối vòng (2 s ≡ 0): đếm đúng một lần mỗi bước
    const tr = footContacts(R, 1 / 30, { loop: true, scale: 1 });
    expect(tr).toHaveLength(2);
    expect(tr[0]).toBeCloseTo(1, 1);
    expect(cdist(tr[1]!, 0, 2)).toBeLessThan(0.05);
    // clip một lần đứng sẵn trên đất lúc đầu: không có mốc ở 0
    expect(footContacts(R, 1 / 30, { loop: false, scale: 1 })[0]).toBeCloseTo(1, 1);
  });
  it('footContacts: chân gần như không nhấc (đứng, vung tay) → không có mốc', () => {
    const flat = Array.from({ length: 30 }, (_, i) => 0.01 * Math.sin(i));
    expect(footContacts(flat, 1 / 30, { loop: true, scale: 1 })).toEqual([]);
    expect(footContacts([0, 1], 1 / 30, { loop: true, scale: 1 })).toEqual([]);
  });
  it('dataMarks: khung trúng từ dữ liệu clip thật (heroClips.json), ngoài độ dài thì bỏ', () => {
    const lib = clipsOf(heroKeyOf('m'));
    expect(dataMarks(lib.atk_1, lib.atk_1!.duration)).toEqual([{ kind: 'hit', t: lib.atk_1!.hitAt, src: 'data' }]);
    expect(dataMarks(lib[ATK], lib[ATK]!.duration)).toEqual([{ kind: 'hit', t: 1.5, src: 'data' }]);
    expect(dataMarks(lib.base_guard, lib.base_guard!.duration)).toEqual([]);
    expect(dataMarks({ hitAt: 5 }, 2)).toEqual([]);
    // cả ba model đều có `skill_loi_dinh` trúng ở 1,5 s; clip mẫu `CHECK_CLIP` (`atk_1`) trúng trong ±1 khung của 0,26 s (đòn thường)
    for (const g of LAB_MODELS) expect(clipsOf(heroKeyOf(g))[ATK]?.hitAt).toBe(1.5);
    for (const g of LAB_MODELS) expect(Math.abs(clipsOf(heroKeyOf(g))[CHECK_CLIP]!.hitAt! - 0.26), g).toBeLessThanOrEqual(1 / 30 + 1e-3);
  });
  it('thời gian clip, playhead, hòa', () => {
    expect(clipTime(2.5, 2, true)).toBeCloseTo(0.5, 6);
    expect(clipTime(-0.5, 2, true)).toBeCloseTo(1.5, 6);
    expect(clipTime(2.5, 2, false)).toBe(2);
    expect(wrapHead(3.2, 3, true)).toBeCloseTo(0.2, 6);
    expect(wrapHead(-0.1, 3, true)).toBeCloseTo(2.9, 6);
    expect(wrapHead(3.2, 3, false)).toBe(3);
    expect(wrapHead(-1, 3, false)).toBe(0);
    expect(blendW(0.9, { at: 1, dur: 0.5 })).toBe(0);
    expect(blendW(1.25, { at: 1, dur: 0.5 })).toBeCloseTo(0.5, 6);
    expect(blendW(1, { at: 1, dur: 0 })).toBe(1);
    expect(headDur(2, null)).toBe(2);
    expect(headDur(2, { at: 1, dur: 0.3, durB: 1.5 })).toBe(2.5);
    expect(clampBlend({ at: 9, dur: 9 }, 2)).toEqual({ at: 2, dur: BLEND_MAX });
    expect([0, 1, 2].map((i) => lineupOffset(i, 3, 1))).toEqual([-1, 0, 1]);
    expect(lineupOffset(0, 1, 1)).toBe(0);
    expect(modelOfPath('lam_thon')).toBe('lt');
    expect(modelOfPath('kiem_tu')).toBe('m');
  });
});

/** Clip đánh mẫu của model giả (cùng khung trúng 1,5 s ở cả ba model thật; 08/12 thay `atk_old_1` đã gỡ). */
const ATK = 'skill_loi_dinh';
/** Clip chỉ model giả Kiếm tu có (Lâm Thồn giả thiếu): đường "model thiếu clip thì game tự diễn". */
const KT_ONLY = 'skill_phan_anh';

/** Model giả: rig có hông + hai bàn chân, mixer thật của three; `base_walk` nhấc hai chân lệch nửa vòng, `ATK` không bước (hông trượt x = thời gian). */
function fakeView(g: LabModel) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  const bone = (name: string, y: number): THREE.Object3D => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.y = y;
    rig.add(o);
    return o;
  };
  bone('pelvis', 1);
  bone('l_foot', 0);
  bone('r_foot', 0);
  const n = 31;
  const ts = Array.from({ length: n }, (_, i) => i / 30);
  const walk = new THREE.AnimationClip('base_walk', 1, [
    new THREE.NumberKeyframeTrack('l_foot.position[y]', ts, ts.map((t) => step(t, 0))),
    new THREE.NumberKeyframeTrack('r_foot.position[y]', ts, ts.map((t) => step(t, 0.5))),
  ]);
  const attack = new THREE.AnimationClip(ATK, 2, [new THREE.NumberKeyframeTrack('pelvis.position[x]', [0, 2], [0, 2])]);
  const idle = new THREE.AnimationClip('base_guard', 4, [new THREE.NumberKeyframeTrack('pelvis.position[z]', [0, 4], [0, 0])]);
  const clips = new Map<string, THREE.AnimationClip>([
    ['base_walk', walk],
    [ATK, attack],
    ['base_guard', idle],
    [CHECK_CLIP, idle.clone()],
  ]);
  if (g !== 'lt') clips.set(KT_ONLY, idle.clone());
  const mixer = new THREE.AnimationMixer(rig);
  // "game" đang diễn idle: móc phải tắt nó khi ép clip
  const gameIdle = mixer.clipAction(idle);
  gameIdle.play();
  const hook: { pre: (() => void) | null } = { pre: null };
  let disposed = false;
  const view = {
    root,
    height: 1.78,
    update(dt: number) {
      hook.pre?.();
      mixer.update(dt);
    },
    setView() {},
    labAnim: () => ({ mixer, rig, clips, hook }),
    dispose() {
      disposed = true;
    },
  } as unknown as CharacterView;
  return { view, rig, mixer, hook, gameIdle, get disposed() {
    return disposed;
  } };
}

function makeLab(pending: Set<LabModel> = new Set()) {
  const scene = new THREE.Group();
  const made = new Map<LabModel, ReturnType<typeof fakeView>>();
  let released = 0;
  const lab = new ClipLab(scene, () => ({
    make: (g) => {
      if (pending.has(g)) return null;
      const f = fakeView(g);
      made.set(g, f);
      return f.view;
    },
    dispose: () => void released++,
  }));
  return { lab, scene, made, pending, released: () => released };
}

describe('ClipLab: ba model, một playhead', () => {
  it('dựng cả ba model cạnh nhau, cùng mốc clip; model nạp muộn vào hàng khi xong', () => {
    const { lab, scene, made, pending } = makeLab(new Set<LabModel>(['lt']));
    lab.place(0, 0, 0, 0, { x: 1, z: 0 });
    lab.start(ATK);
    lab.tick(0.5);
    expect(scene.children).toHaveLength(2);
    expect(lab.state().models.map((m) => m.ready)).toEqual([true, true, false]);
    pending.clear();
    lab.tick(0.25);
    expect(scene.children).toHaveLength(3);
    expect(LAB_MODELS.map((g) => made.get(g)!.view.root.position.x)).toEqual([-LINEUP_GAP, 0, LINEUP_GAP]);
    const st = lab.state();
    expect(st.t).toBeCloseTo(0.75, 6);
    for (const m of st.models) {
      expect(m.hasA).toBe(true);
      expect(m.tA).toBeCloseTo(0.75, 6);
    }
    // móc tắt action idle của "game", clip ép đứng đúng mốc (pelvis.x chạy 0→2 trong 2 s)
    for (const g of LAB_MODELS) {
      const f = made.get(g)!;
      expect(f.gameIdle.enabled).toBe(false);
      expect(f.rig.getObjectByName('pelvis')!.position.x).toBeCloseTo(0.75, 3);
    }
  });
  it('mốc: TRÚNG từ dữ liệu (skill_loi_dinh 1,5 s), CHẠM ĐẤT suy từ xương chân (base_walk); bấm mốc → tua + Dừng', () => {
    const { lab, made } = makeLab();
    let held = 0;
    lab.onSeek = () => held++;
    lab.start(ATK);
    lab.tick(0.1);
    const mk = lab.marks();
    expect(mk).toHaveLength(3);
    for (const m of mk) expect(m.a).toEqual([{ kind: 'hit', t: 1.5, src: 'data' }]);
    expect(lab.seekMark('hit')).toBeCloseTo(1.5, 6);
    expect(held).toBe(1);
    lab.tick(0);
    for (const g of LAB_MODELS) expect(made.get(g)!.rig.getObjectByName('pelvis')!.position.x).toBeCloseTo(1.5, 3);
    expect(lab.seekMark('foot')).toBe(-1);

    lab.start('base_walk');
    lab.tick(0);
    const feet = lab.marks()[0]!.a.filter((m) => m.kind === 'foot');
    expect(feet.every((m) => m.src === 'infer')).toBe(true);
    const L = feet.filter((m) => m.side === 'L').map((m) => m.t);
    const R = feet.filter((m) => m.side === 'R').map((m) => m.t);
    expect(L).toHaveLength(1);
    expect(L[0]).toBeCloseTo(0.5, 1);
    expect(R).toHaveLength(1);
    expect(cdist(R[0]!, 0, 1)).toBeLessThan(0.05);
    // lấy mẫu xong trả action idle của game như cũ (móc sẽ tắt lại ở khung sau)
    expect(FOOT_FPS).toBe(30);
  });
  it('hòa sang clip B: trục = mốc hòa + độ dài B, trọng số tuyến tính; phát ngược đi lùi đúng từng khung', () => {
    const { lab, made } = makeLab();
    lab.start(ATK);
    lab.setBlend({ clip: 'base_walk', dur: 0.5, at: 1 });
    lab.tick(0);
    expect(lab.duration()).toBeCloseTo(2, 6);
    lab.seek(1.25);
    lab.tick(0);
    const m = lab.state().models[0]!;
    expect(m.w).toBeCloseTo(0.5, 6);
    expect(m.tB).toBeCloseTo(0.25, 6);
    const f = made.get('m')!;
    const acts = (f.mixer as unknown as { _actions: THREE.AnimationAction[] })._actions.filter((a) => a.enabled);
    expect(acts.map((a) => a.getClip().name).sort()).toEqual([ATK, 'base_walk'].sort());
    // B rơi vào mốc B của từng model: mốc chạm đất của walk dời theo mốc hòa
    expect(lab.marks()[0]!.b.some((x) => x.kind === 'foot' && Math.abs(x.t - 1.5) < 0.05)).toBe(true);
    // mốc hòa kẹp trong clip A, hòa sang chính clip A = bỏ hòa
    lab.setBlend({ clip: 'base_walk', dur: 9, at: 9 });
    expect(lab.blend).toMatchObject({ at: 2, dur: BLEND_MAX });
    lab.setBlend({ clip: ATK, dur: 1, at: 0 });
    expect(lab.blend).toBeNull();
    lab.seek(0.5);
    lab.setDir(-1);
    lab.tick(0.1);
    expect(lab.t).toBeCloseTo(0.4, 6);
    lab.setLoop(true);
    lab.seek(0.05);
    lab.tick(0.1);
    expect(lab.t).toBeCloseTo(1.95, 6);
    lab.setLoop(false);
    lab.seek(0.05);
    lab.tick(0.1);
    expect(lab.t).toBe(0);
  });
  it('hiện một model: chỉ model đó hiện và được cập nhật; model thiếu clip thì để game tự diễn', () => {
    const { lab, made } = makeLab();
    lab.start(KT_ONLY);
    lab.tick(0.1);
    const st = lab.state();
    expect(st.models.map((m) => m.hasA)).toEqual([true, true, false]);
    expect(made.get('lt')!.gameIdle.enabled).toBe(true);
    expect(made.get('lt')!.hook.pre).toBeNull();
    const rows = clipTrackRows(st, lab.marks(), (g, c) => clipsOf(heroKeyOf(g))[c]?.duration ?? 0);
    expect(rows.map((r) => r.key)).toEqual(['a:m', 'a:f', 'a:lt']);
    expect(rows[2]!.tone).toBe('ink');
    lab.setShow('f');
    lab.tick(0.1);
    expect(lab.visible()).toEqual(['f']);
    expect(made.get('m')!.view.root.visible).toBe(false);
    expect(made.get('f')!.view.root.visible).toBe(true);
    expect(made.get('f')!.view.root.position.x).toBe(0);
  });
  it('track: mỗi model một hàng clip A (+ hàng clip B khi hòa), mốc gắn theo hàng; tắt thì gỡ model và nhả asset', () => {
    const { lab, scene, made, released } = makeLab();
    lab.start(ATK);
    lab.setBlend({ clip: 'base_walk', dur: 0.4, at: 1.2 });
    lab.tick(0);
    const rows = clipTrackRows(lab.state(), lab.marks(), () => 0);
    expect(rows.map((r) => r.key)).toEqual(['a:m', 'b:m', 'a:f', 'b:f', 'a:lt', 'b:lt']);
    expect(rows[0]!.dur).toBeCloseTo(1.6, 6);
    expect(rows[1]!.t0).toBeCloseTo(1.2, 6);
    expect(rows[0]!.marks!.map((m) => m.t)).toEqual([1.5]);
    lab.stop();
    expect(scene.children).toHaveLength(0);
    expect([...made.values()].every((f) => f.disposed)).toBe(true);
    expect(released()).toBe(1);
  });
});

describe('labCheck (bước Kiểm toàn bộ)', () => {
  it('qua khi cả ba model nạp và đứng đúng mốc trúng; báo model chưa nạp', async () => {
    const { lab } = makeLab();
    let paused = false;
    lab.onSeek = () => (paused = true);
    const sleep = async (): Promise<void> => lab.tick(paused ? 0 : 1 / 60);
    expect(await labCheck(lab, { select: async (c) => lab.start(c), sleep })).toBe('');
    expect(lab.clip).toBe(CHECK_CLIP);
    expect(lab.t).toBeCloseTo(Math.min(...LAB_MODELS.map((g) => clipsOf(heroKeyOf(g))[CHECK_CLIP]!.hitAt!)), 6);
    const slow = makeLab(new Set<LabModel>(['f']));
    const why = await labCheck(slow.lab, { select: async (c) => slow.lab.start(c), sleep: async () => slow.lab.tick(0) });
    expect(why).toBe('models:m+a,f-,lt+a');
  });
});

describe('ClipLab: roster tiêm vào (DV2-4a, hàng soi một con quái)', () => {
  it('một model, dữ liệu clip từ roster (lặp + mốc trúng), clip thật đọc từ cổng labAnim; nhãn track không có tên model', () => {
    const scene = new THREE.Group();
    const lab = new ClipLab<'mon'>(scene, () => ({ make: () => fakeView('m').view, dispose: () => undefined }), {
      models: ['mon'],
      meta: (_g, c) => (c === ATK ? { loop: false, hitAt: [0.5, 1.5] } : c === 'base_guard' ? { loop: true } : undefined),
    });
    expect(lab.models).toEqual(['mon']);
    expect(lab.owner).toBe('mon');
    lab.place(0, 0, 0, 0, { x: 1, z: 0 });
    lab.start(ATK);
    lab.tick(0.1);
    expect(scene.children).toHaveLength(1);
    expect(lab.viewOf('mon')).not.toBeNull();
    expect(lab.clipsOf('mon').map((c) => c.name).sort()).toEqual([CHECK_CLIP, 'base_guard', 'base_walk', KT_ONLY, ATK].sort());
    const hits = lab.marks()[0]!.a.filter((m) => m.kind === 'hit');
    expect(hits.map((m) => m.t)).toEqual([0.5, 1.5]);
    expect(hits.every((m) => m.src === 'data')).toBe(true);
    const rows = clipTrackRows<'mon'>(lab.state(), lab.marks(), () => 0, () => '');
    expect(rows[0]!.label).toBe(ATK);
    expect(rows[0]!.marks?.filter((m) => m.kind === 'hit')).toHaveLength(2);
    lab.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
