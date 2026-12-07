import { describe, expect, it } from 'vitest';
import * as tune from './tune';

// sổ chỉ sống trong phòng tập (trang `/dienvo`, bản dev): entry trang bật sổ trước khi nạp mã game
const { enableTuneRegistry, knobKind, tunables } = tune;
expect(tune.tuneRegistry).toBeNull();
const reg = enableTuneRegistry()!;
expect(tune.tuneRegistry).toBe(reg);

describe('sổ núm tunables()', () => {
  const T = tunables('test.a', {
    n: { v: 0.5, min: 0, max: 1 },
    deg: { v: 15, unit: '°' },
    on: { v: true },
    mode: { v: 'a', options: ['a', 'b'] as const },
    tint: { v: 0x112233, kind: 'color' },
    off: { v: [0, 1, 2] as const, min: -1, max: 3 },
  });

  it('trả object giá trị gốc, đăng ký theo thứ tự, và vals là CÙNG tham chiếu với object trả về', () => {
    expect(reg).not.toBeNull();
    expect(T).toEqual({ n: 0.5, deg: 15, on: true, mode: 'a', tint: 0x112233, off: [0, 1, 2] });
    const g = reg.groups().find((x) => x.id === 'test.a')!;
    expect(g.vals).toBe(T);
    tunables('test.b', { x: { v: 1 } });
    const ids = reg.groups().map((x) => x.id);
    expect(ids.indexOf('test.a')).toBeLessThan(ids.indexOf('test.b'));
  });

  it('suy loại núm từ giá trị gốc', () => {
    expect(knobKind({ v: 1 })).toBe('num');
    expect(knobKind({ v: false })).toBe('bool');
    expect(knobKind({ v: 'x' })).toBe('enum');
    expect(knobKind({ v: [0, 0, 0] })).toBe('vec3');
    expect(knobKind({ v: 0xff, kind: 'color' })).toBe('color');
  });

  it('set ghi đè thuộc tính của object sống, kẹp min/max', () => {
    reg.set('test.a', 'n', 0.7);
    expect(T.n).toBe(0.7);
    expect(reg.get('test.a', 'n')).toBe(0.7);
    reg.set('test.a', 'n', 5);
    expect(T.n).toBe(1);
    reg.set('test.a', 'n', -2);
    expect(T.n).toBe(0);
    reg.set('test.a', 'off', [-9, 1.5, 9]);
    expect(T.off).toEqual([-1, 1.5, 3]);
    reg.set('test.a', 'tint', 0x1ffffff);
    expect(T.tint).toBe(0xffffff);
    reg.set('test.a', 'mode', 'b');
    expect(T.mode).toBe('b');
    reg.set('test.a', 'on', false);
    expect(T.on).toBe(false);
  });

  it('sai kiểu / ngoài options / núm lạ thì ném lỗi, giá trị giữ nguyên', () => {
    const before = T.n;
    expect(() => reg.set('test.a', 'n', 'x')).toThrow();
    expect(() => reg.set('test.a', 'n', Number.NaN)).toThrow();
    expect(() => reg.set('test.a', 'mode', 'c')).toThrow();
    expect(() => reg.set('test.a', 'off', [1, 2] as unknown as readonly [number, number, number])).toThrow();
    expect(() => reg.set('test.a', 'nope', 1)).toThrow();
    expect(() => reg.get('test.zzz', 'n')).toThrow();
    expect(T.n).toBe(before);
  });

  it('isDirty và reset (một khóa / cả nhóm)', () => {
    reg.set('test.a', 'deg', 20);
    expect(reg.isDirty('test.a', 'deg')).toBe(true);
    reg.reset('test.a', 'deg');
    expect(T.deg).toBe(15);
    expect(reg.isDirty('test.a', 'deg')).toBe(false);
    reg.set('test.a', 'off', [1, 1, 1]);
    expect(reg.isDirty('test.a', 'off')).toBe(true);
    reg.set('test.a', 'off', [0, 1, 2]);
    expect(reg.isDirty('test.a', 'off')).toBe(false);
    reg.set('test.a', 'n', 0.9);
    reg.reset('test.a');
    expect(T).toEqual({ n: 0.5, deg: 15, on: true, mode: 'a', tint: 0x112233, off: [0, 1, 2] });
    for (const k of Object.keys(T)) expect(reg.isDirty('test.a', k)).toBe(false);
  });

  it('sự kiện: phát khi giá trị đổi (set, reset), không phát khi không đổi; gỡ được', () => {
    const seen: string[] = [];
    const off = reg.on((g, k) => seen.push(`${g}.${k}`));
    reg.set('test.a', 'n', 0.25);
    reg.set('test.a', 'n', 0.25);
    reg.reset('test.a');
    reg.reset('test.a');
    off();
    reg.set('test.a', 'n', 0.3);
    reg.reset('test.a', 'n');
    expect(seen).toEqual(['test.a.n', 'test.a.n']);
  });

  it('người nghe lỗi không chặn lần sửa', () => {
    const off = reg.on(() => {
      throw new Error('x');
    });
    reg.set('test.a', 'n', 0.4);
    expect(T.n).toBe(0.4);
    off();
    reg.reset('test.a', 'n');
  });

  it('khai lại nhóm (nạp lại module) giữ núm đã chỉnh còn hợp lệ, thay tại chỗ', () => {
    const A = tunables('test.hmr', { x: { v: 1, min: 0, max: 10 }, y: { v: 2 } });
    tunables('test.after', { z: { v: 0 } });
    reg.set('test.hmr', 'x', 7);
    const B = tunables('test.hmr', { x: { v: 1, min: 0, max: 5 }, y: { v: 3 } });
    expect(B).not.toBe(A);
    expect(B).toEqual({ x: 5, y: 3 });
    const ids = reg.groups().map((g) => g.id);
    expect(ids.filter((i) => i === 'test.hmr')).toHaveLength(1);
    expect(ids.indexOf('test.hmr')).toBeLessThan(ids.indexOf('test.after'));
    expect(reg.groups().find((g) => g.id === 'test.hmr')!.vals).toBe(B);
  });
});
