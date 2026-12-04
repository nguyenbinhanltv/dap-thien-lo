// #C76: `startAt` đăng ký lượt phát dưới khóa riêng `~mon<N>`; trạng thái theo người ra chiêu (Kiếm Ấn / Kiếm Ý, điểm xuất phát lướt) phải tra theo
// `lookupSid` (sid thật), khóa `drop` vẫn là khóa riêng, và cast dùng lại từ kho không mang `lookupSid` cũ sang lượt sau.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import type { FxEvent, FxTimeline } from '@dtl/shared';
import { FxRunner } from './fxTimeline';

const STATE: Record<string, { marks: number; kiemY: number }> = { me: { marks: 3, kiemY: 5 } };

function mk() {
  const asked: string[] = [];
  const ctxs: { skill: string; marks?: number; kiemY?: number }[] = [];
  const env = {
    camera: () => new THREE.PerspectiveCamera(),
    targetOf: () => null,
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
    soundRate: () => {},
    sound: () => {},
    areaOf: () => null,
    originOf: () => null,
    kiemOf: (sid: string) => (asked.push(sid), STATE[sid] ?? null),
    variantOf: () => undefined,
  } as never;
  const v = { kiem: (skill: string, c: { marks?: number; kiemY?: number }) => ctxs.push({ skill, marks: c.marks, kiemY: c.kiemY }) } as never;
  return { r: new FxRunner(v, env), asked, ctxs };
}

const kiemTl = (skill: string): FxTimeline => ({ skill: `skl_${skill}__kiem`, events: [{ type: 'kiem', t: 0, from: 'start', skill, dur: 1 } as FxEvent] }) as FxTimeline;
const actor = { x: 0, y: 0, z: 0, yaw: 0, model: {} };

describe('FxRunner: lookupSid cho lượt phát có khóa riêng', () => {
  it('không có lookupSid: tra theo khóa `~mon<N>` (null, như trước #C76)', () => {
    const { r, asked, ctxs } = mk();
    const key = r.startAt(kiemTl('phi_kiem_truy_hon'), { actor, palette: '', tgt: null, soundSid: 'me' });
    r.update(1 / 60);
    expect(key).toMatch(/^~mon\d+$/);
    expect(asked).toEqual([key]);
    expect(ctxs[0]).toEqual({ skill: 'phi_kiem_truy_hon', marks: undefined, kiemY: undefined });
  });

  it('có lookupSid: Kiếm Ấn / Kiếm Ý của sid thật tới v.kiem; khóa trả về vẫn riêng và drop được', () => {
    const { r, asked, ctxs } = mk();
    const key = r.startAt(kiemTl('loi_dinh_nhat_kiem'), { actor, palette: '', tgt: null, soundSid: 'me', lookupSid: 'me' });
    expect(key).toMatch(/^~mon\d+$/);
    expect(key).not.toBe('me');
    r.update(1 / 60);
    expect(asked).toEqual(['me']);
    expect(ctxs[0]).toEqual({ skill: 'loi_dinh_nhat_kiem', marks: 3, kiemY: 5 });
    // `drop('me')` (windup kế tiếp của chính người chơi qua `FxRunner.start`) không đụng lượt khóa riêng; drop đúng khóa thì tắt
    const key2 = r.startAt({ ...kiemTl('phi_kiem_truy_hon'), events: [{ type: 'kiem', t: 0.5, from: 'start', skill: 'phi_kiem_truy_hon', dur: 1 } as FxEvent] }, { actor, palette: '', tgt: null, lookupSid: 'me' });
    r.drop('me');
    r.drop(key2);
    for (let i = 0; i < 60; i++) r.update(1 / 60);
    expect(ctxs.length).toBe(1);
  });

  it('cast dùng lại từ kho không mang lookupSid cũ (playAt / startAt sau đó tra theo khóa của chính nó)', () => {
    const { r, asked, ctxs } = mk();
    r.startAt(kiemTl('basic'), { actor, palette: '', tgt: null, lookupSid: 'me' });
    for (let i = 0; i < 30; i++) r.update(1 / 60); // xong, cast về kho
    asked.length = 0;
    ctxs.length = 0;
    r.playAt(kiemTl('basic'), { actor, palette: '', tgt: null });
    const key = r.startAt(kiemTl('basic'), { actor, palette: '', tgt: null });
    r.update(1 / 60);
    expect(asked).toEqual(['~mon', key]);
    expect(ctxs.every((c) => c.marks === undefined && c.kiemY === undefined)).toBe(true);
  });
});
