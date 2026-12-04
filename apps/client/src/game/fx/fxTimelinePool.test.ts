// #C74: FxRunner dùng lại Cast + hàng đợi từ kho. Cast đã trả kho không được rò trạng thái sang lượt sau; các lượt phát cùng lúc độc lập;
// hình còn đọc cast (follow/camFade) giữ cast khỏi kho; khóa `startAt` cũ bỏ muộn không giết lượt mới.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { FX_TIMELINE, SKILL } from '@dtl/content';
import { fxEventsFor, skillTiming, type FxEvent, type FxTimeline } from '@dtl/shared';
import { FX_LAYER_OFF, FxRunner, scheduleEvents } from './fxTimeline';

type Snd = { id: string; sid: string; t: number };

function mkEnv(log: Snd[], clock: { t: number }, targets: string[] = []) {
  return {
    camera: () => new THREE.PerspectiveCamera(),
    targetOf: (sid: string) => {
      targets.push(sid);
      return null;
    },
    quality: () => 'high',
    hitStopOn: () => false,
    shake: () => {},
    flash: () => {},
    impact: () => {},
    impactOn: () => false,
    staticOn: () => false,
    hostile: () => false,
    camPull: () => {},
    camFov: () => {},
    slowmo: () => {},
    vignette: () => {},
    soundRate: (id: string, _g: number, sid: string) => log.push({ id, sid, t: clock.t }),
    sound: (id: string, _g: number, sid: string) => log.push({ id, sid, t: clock.t }),
    areaOf: () => null,
    originOf: () => null,
    variantOf: () => undefined,
  } as never;
}

/** Vfx giả đủ cho `mesh`: lưới có các trường shader + hàng `track` chạy tay. */
function mkVfx() {
  const tracks: { dur: number; t: number; update: (k: number) => void; end: () => void }[] = [];
  const v = {
    fx: () => ({
      fxA: new THREE.Vector4(),
      fxB: new THREE.Vector4(),
      scale: new THREE.Vector3(1, 1, 1),
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      renderOrder: 0,
      fxOpacity: 1,
      fxK: 0,
    }),
    track: (dur: number, update: (k: number) => void, end: () => void) => tracks.push({ dur, t: 0, update, end }),
    drop: () => {},
  };
  const tick = (dt: number) => {
    for (let i = tracks.length - 1; i >= 0; i--) {
      const tr = tracks[i]!;
      tr.t += dt;
      const k = Math.min(1, tr.t / tr.dur);
      tr.update(k);
      if (k >= 1) {
        tracks.splice(i, 1);
        tr.end();
      }
    }
  };
  return { v: v as never, tracks, tick };
}

const snd = (id: string, t: number, from: 'start' | 'hit' = 'start'): FxEvent => ({ type: 'sound', id, t, from }) as FxEvent;
const tl = (skill: string, events: FxEvent[]): FxTimeline => ({ skill, events }) as FxTimeline;
const actor = (x: number, yaw = 0) => ({ x, y: 0, z: 0, yaw, model: {} });

type Inner = {
  live: ({ sid: string; anon: boolean; tgt: unknown; area: unknown; aimYaw?: number; mul: number; delay?: number; variant?: string; soundSid?: string; n: number; refs: number } | null)[];
  liveN: number;
  free: unknown[];
  aim(c: unknown, t: unknown): number;
};

function run(r: FxRunner, clock: { t: number }, sec: number, dt = 1 / 60) {
  for (let i = 0; i < Math.round(sec / dt); i++) {
    clock.t += dt;
    r.update(dt);
  }
}

describe('FxRunner dùng lại cast (#C74)', () => {
  it('scheduleInto giữ nguyên lịch cũ (mốc, thứ tự ổn định, chọn mốc trúng) trên mọi timeline thật', () => {
    // bản tham chiếu = thuật toán cũ (sort ổn định của Array.prototype.sort)
    const ref = (events: readonly FxEvent[], hitAt: readonly number[], tier: 0 | 1 | 2) => {
      const out: { at: number; ev: FxEvent; hit: number }[] = [];
      for (const ev of events) {
        if ((ev.tier ?? 0) > tier) continue;
        if (ev.from === 'start') out.push({ at: ev.t, ev, hit: 0 });
        else {
          const only = ev.hit === undefined ? null : Array.isArray(ev.hit) ? ev.hit : [ev.hit];
          hitAt.forEach((h, i) => {
            if (!only || only.includes(i)) out.push({ at: h + ev.t, ev, hit: i });
          });
        }
      }
      return out.sort((x, y) => x.at - y.at);
    };
    expect(FX_LAYER_OFF.size).toBe(0);
    let n = 0;
    for (const t of FX_TIMELINE.values()) {
      const def = SKILL.get(t.skill);
      const hits = def ? skillTiming(def, undefined).hitAt : [0, 0.25, 0.5];
      for (const tier of [0, 1, 2] as const) {
        const evs = fxEventsFor(t, -1);
        expect(scheduleEvents(evs, hits, tier, t), t.skill).toEqual(ref(evs, hits, tier));
        n++;
      }
    }
    expect(n).toBeGreaterThan(30);
  });

  it('cast trả kho không rò trạng thái sang lượt sau (tgt, vùng, hướng ngắm, cỡ, sid âm thanh, biến thức, hàng đợi)', () => {
    const log: Snd[] = [];
    const clock = { t: 0 };
    const targets: string[] = [];
    const r = new FxRunner({} as never, mkEnv(log, clock, targets));
    const inner = r as unknown as Inner;
    const a = tl('mon_a', [snd('a0', 0), snd('a1', 0.1), snd('a2', 0.2), snd('a3', 0.3)]);
    r.playAt(a, {
      actor: actor(5, 0.4),
      palette: 'mon_kim',
      tgt: { x: 1, y: 0, z: 1, chest: 1 },
      area: { x: 3, z: 3, r: 2 },
      aimYaw: 1.1,
      mul: 2.5,
      delay: 0.7,
      variant: 'boss',
      soundSid: 'me',
    });
    const first = inner.live[0]!;
    run(r, clock, 0.5);
    expect(inner.liveN).toBe(0);
    expect(inner.free).toContain(first);
    expect(log.map((s) => `${s.id}:${s.sid}`)).toEqual(['a0:me', 'a1:me', 'a2:me', 'a3:me']);

    // lượt sau KHÔNG có tùy chọn nào: phải ra mặc định, không mang của lượt trước
    log.length = 0;
    const b = tl('mon_b', [snd('b0', 0.05)]);
    r.playAt(b, { actor: actor(-2, -0.8), palette: '' });
    const t0 = clock.t;
    const c = inner.live[0]!;
    expect(c).toBe(first); // đúng là dùng lại
    expect(c.tgt).toBeUndefined();
    expect(c.area).toBeUndefined();
    expect(c.aimYaw).toBeUndefined();
    expect(c.mul).toBe(1);
    expect(c.delay).toBeUndefined();
    expect(c.variant).toBeUndefined();
    expect(c.soundSid).toBeUndefined();
    expect(c.n).toBe(1);
    expect(inner.aim(c, null)).toBeCloseTo(-0.8, 6); // hướng thân của lượt mới, không phải aimYaw 1,1 cũ
    run(r, clock, 0.2);
    // sid âm thanh mặc định là khóa giả (env im lặng), sự kiện đúng một lần ở đúng mốc
    expect(log).toHaveLength(1);
    expect(log[0]!.id).toBe('b0');
    expect(log[0]!.sid.startsWith('~')).toBe(true);
    expect(log[0]!.t - t0).toBeGreaterThanOrEqual(0.05 - 1e-9);
    expect(log[0]!.t - t0).toBeLessThan(0.05 + 1 / 60 + 1e-6);
  });

  it('nhiều lượt phát cùng lúc độc lập; bỏ một lượt có khóa không ảnh hưởng lượt khác', () => {
    const log: Snd[] = [];
    const clock = { t: 0 };
    const r = new FxRunner({} as never, mkEnv(log, clock));
    const at = (id: string) => log.filter((s) => s.id === id).map((s) => +s.t.toFixed(4));
    r.playAt(tl('x', [snd('x0', 0), snd('x1', 0.2), snd('x2', 0.4)]), { actor: actor(0), palette: '', soundSid: 'sx' });
    run(r, clock, 0.1);
    const k = r.startAt(tl('y', [snd('y0', 0), snd('y1', 0.2), snd('y2', 0.4)]), { actor: actor(1), palette: '', soundSid: 'sy' });
    r.playAt(tl('z', [snd('z0', 0.15, 'hit')]), { actor: actor(2), palette: '', hitAt: 0.1, soundSid: 'sz' });
    run(r, clock, 0.25);
    r.drop(k); // y2 chưa phát → bỏ
    run(r, clock, 0.5);
    expect(at('x0')).toEqual([0]);
    expect(at('x1').length).toBe(1);
    expect(at('x2').length).toBe(1);
    expect(at('x2')[0]! - at('x1')[0]!).toBeCloseTo(0.2, 1);
    expect(at('y0')).toEqual([at('y0')[0]]);
    expect(at('y1').length).toBe(1);
    expect(at('y2')).toEqual([]);
    expect(at('z0').length).toBe(1);
    expect(at('z0')[0]! - at('y0')[0]!).toBeCloseTo(0.25, 1);
    // mỗi lượt giữ sid âm thanh của chính nó
    for (const s of log) expect(s.sid).toBe('s' + s.id[0]);
    expect(r.liveCount()).toBe(0);
  });

  it('khóa `startAt` đã xong rồi bị bỏ muộn (tickHeld) không giết lượt mới dùng lại cast đó', () => {
    const log: Snd[] = [];
    const clock = { t: 0 };
    const r = new FxRunner({} as never, mkEnv(log, clock));
    const old = r.startAt(tl('h', [snd('h0', 0)]), { actor: actor(0), palette: '', soundSid: 'h' });
    run(r, clock, 0.05);
    const k2 = r.startAt(tl('n', [snd('n0', 0.1)]), { actor: actor(0), palette: '', soundSid: 'n' });
    expect(k2).not.toBe(old);
    r.drop(old);
    r.playAt(tl('p', [snd('p0', 0.1)]), { actor: actor(0), palette: '', soundSid: 'p' });
    r.drop(old);
    run(r, clock, 0.3);
    expect(log.map((s) => s.id)).toEqual(['h0', 'n0', 'p0']);
  });

  it('hình còn đọc cast (follow) giữ cast khỏi kho tới khi tan; lượt mới không chiếm cast đó', () => {
    const log: Snd[] = [];
    const clock = { t: 0 };
    const { v, tracks, tick } = mkVfx();
    const r = new FxRunner(v, mkEnv(log, clock));
    const inner = r as unknown as Inner;
    const follow = { type: 'mesh', shape: 'crescent', t: 0, from: 'start', dur: 1, at: 'self', follow: true } as unknown as FxEvent;
    const a = actor(10);
    r.playAt(tl('f', [follow]), { actor: a, palette: '', tgt: null });
    const c = inner.live[0]!;
    expect(c.refs).toBe(1);
    run(r, clock, 0.05); // cast hết sự kiện → rời danh sách sống nhưng KHÔNG vào kho
    expect(inner.liveN).toBe(0);
    expect(inner.free).not.toContain(c);
    r.playAt(tl('g', [snd('g0', 0.5)]), { actor: actor(-10), palette: '', tgt: null });
    expect(inner.live[0]).not.toBe(c);
    // hình bám vẫn theo actor CŨ (x = 10 → 12 khi actor đi)
    a.x = 12;
    tick(0.3);
    expect(tracks.length).toBe(1);
    tick(0.8); // tan → trả kho
    expect(inner.free).toContain(c);
    expect(c.refs).toBe(0);
    // lượt tiếp theo dùng lại đúng cast đó, sạch
    r.playAt(tl('h', [snd('h0', 0)]), { actor: actor(0), palette: '' });
    expect(inner.live.includes(c as never)).toBe(true);
  });

  it('hình bám đọc đúng actor của lượt mình (không lẫn actor của lượt dùng lại)', () => {
    const clock = { t: 0 };
    const placed: number[] = [];
    const { v, tick } = mkVfx();
    const vv = v as unknown as { fx: () => { position: THREE.Vector3 } };
    const fx0 = vv.fx;
    vv.fx = () => {
      const m = fx0();
      const p = m.position;
      const set = p.set.bind(p);
      p.set = (x: number, y: number, z: number) => {
        placed.push(x);
        return set(x, y, z);
      };
      return m;
    };
    const r = new FxRunner(v, mkEnv([], clock));
    const follow = { type: 'mesh', shape: 'crescent', t: 0, from: 'start', dur: 1, at: 'self', follow: true } as unknown as FxEvent;
    const a = actor(7);
    r.playAt(tl('f', [follow]), { actor: a, palette: '', tgt: null });
    run(r, clock, 0.05);
    for (let i = 0; i < 5; i++) r.playAt(tl('q', [snd('q', 0)]), { actor: actor(-50), palette: '' });
    run(r, clock, 0.05);
    placed.length = 0;
    tick(0.2);
    expect(placed.length).toBeGreaterThan(0);
    for (const x of placed) expect(x).toBe(7);
  });
});
