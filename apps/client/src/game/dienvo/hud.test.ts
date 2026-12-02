import { describe, expect, it } from 'vitest';
import { DEFAULT_SHOT, dmgMsg } from './dmgShot';
import { activeDisplay } from './meters';

const ids = { me: 'me1', foe: 'i3' };

describe('dmgMsg', () => {
  it('bắn quái: mình là nguồn, quái là đích; cờ phụ chỉ có khi bật', () => {
    const m = dmgMsg(DEFAULT_SHOT, ids)!;
    expect(m).toMatchObject({ dst: 'i3', src: 'me1', n: 4321, tr: 1 });
    expect(m.crit).toBeUndefined();
    expect(m.heal).toBeUndefined();
    expect(m.ke).toBeUndefined();
  });
  it('chí mạng, khắc hệ, hồi máu', () => {
    expect(dmgMsg({ ...DEFAULT_SHOT, crit: true, ke: 1 }, ids)).toMatchObject({ crit: true, ke: 1 });
    const h = dmgMsg({ ...DEFAULT_SHOT, target: 'me', heal: true }, ids)!;
    expect(h).toMatchObject({ dst: 'me1', src: 'me1', heal: true });
  });
  it('bắn mình: quái là nguồn nếu có', () => {
    expect(dmgMsg({ ...DEFAULT_SHOT, target: 'me' }, ids)).toMatchObject({ dst: 'me1', src: 'i3' });
  });
  it('chưa có quái trên sân thì không bắn quái; số làm tròn, tối thiểu 1', () => {
    expect(dmgMsg(DEFAULT_SHOT, { me: 'me1', foe: undefined })).toBeNull();
    expect(dmgMsg({ ...DEFAULT_SHOT, n: 0.2 }, ids)!.n).toBe(1);
  });
});

describe('nhóm Hiển thị đánh dấu lựa chọn đang chạy', () => {
  it('renderer theo backend thật, VFX theo chất lượng đang dùng, model theo cờ', () => {
    expect(activeDisplay('WebGPU', 'high', false)).toEqual({ renderer: 'webgpu', fxq: 'high', chr: 'lowpoly' });
    expect(activeDisplay('WebGL2', 'low', true)).toEqual({ renderer: 'webgl2', fxq: 'low', chr: 'hi' });
    expect(activeDisplay('WebGL2', 'medium', false).fxq).toBe('medium');
    expect(activeDisplay('WebGL2', 'xx', false).fxq).toBe('high');
  });
});
