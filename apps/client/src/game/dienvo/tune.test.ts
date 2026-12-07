import { describe, expect, it } from 'vitest';
import { enableTuneRegistry, tunables } from '../../base/tune';

// entry trang `/dienvo` bật sổ trước khi nạp mã game
const tuneRegistry = enableTuneRegistry();
const { dvTune } = await import('./tune');

describe('__dienvo.tune', () => {
  const O = tunables('anim.dvTest', { a: { v: 1, min: 0, max: 2, unit: 'm', label: 'dienvo.knob.x' }, b: { v: true } });
  tunables('vfx.dvTest', { c: { v: 0x00ff00, kind: 'color' } });
  const t = dvTune(tuneRegistry!);

  it('liệt kê nhóm theo tiền tố mô-đun', () => {
    expect(t.groups('anim.')).toContain('anim.dvTest');
    expect(t.groups('anim.')).not.toContain('vfx.dvTest');
    expect(t.groups()).toEqual(expect.arrayContaining(['anim.dvTest', 'vfx.dvTest']));
  });

  it('bảng núm JSON được, set/dirty/reset đi qua sổ và ghi vào object sống', () => {
    expect(t.list('anim.dvTest')).toEqual([
      { key: 'a', v: 1, base: 1, kind: 'num', min: 0, max: 2, unit: 'm', label: 'dienvo.knob.x', dirty: false },
      { key: 'b', v: true, base: true, kind: 'bool', dirty: false },
    ]);
    t.set('anim.dvTest', 'a', 9);
    expect(O.a).toBe(2);
    expect(t.dirty()).toEqual({ 'anim.dvTest.a': 2 });
    expect(JSON.parse(JSON.stringify(t.list('anim.dvTest')))[0]).toMatchObject({ v: 2, dirty: true });
    t.resetAll();
    expect(O.a).toBe(1);
    expect(t.dirty()).toEqual({});
    expect(() => t.list('nope')).toThrow();
  });
});
