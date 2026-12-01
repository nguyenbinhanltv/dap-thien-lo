import { describe, expect, it } from 'vitest';
import { engineKeysActive, HELD, isHeld, isKeyFor, KEY_ACTIONS, preventsDefault, skillSlot } from './bindings';
import { KEY_LOG_SIZE, KeyState } from './keyboard';

describe('bindings', () => {
  it('giữ đúng bảng phím cũ', () => {
    expect(KEY_ACTIONS.Tab).toBe('target');
    expect(KEY_ACTIONS.KeyF).toBe('fly');
    expect(KEY_ACTIONS.KeyB).toBe('bag');
    expect(KEY_ACTIONS.KeyI).toBe('bag');
    expect(KEY_ACTIONS.KeyJ).toBe('quests');
    expect(KEY_ACTIONS.Escape).toBe('cancel');
    expect(KEY_ACTIONS.F3).toBe('debug');
    expect(HELD.down).toEqual(['ShiftLeft']);
  });

  it('E2-E: T là bản mệnh pháp bảo, bảng Công pháp ở K; không phím nào trùng', () => {
    expect(KEY_ACTIONS.KeyT).toBe('bonded');
    expect(KEY_ACTIONS.KeyK).toBe('method');
    expect(Object.values(KEY_ACTIONS).filter((a) => a === 'method')).toHaveLength(1);
  });

  it('phím số → ô chiêu', () => {
    expect(skillSlot('Digit1')).toBe(0);
    expect(skillSlot('Digit6')).toBe(5);
    expect(skillSlot('Digit0')).toBe(-1);
    expect(skillSlot('KeyQ')).toBe(-1);
  });

  it('isHeld/isKeyFor/preventsDefault', () => {
    expect(isHeld(new Set(['KeyW']), 'forward')).toBe(true);
    expect(isHeld(new Set(['KeyW']), 'back')).toBe(false);
    expect(isKeyFor('ShiftLeft', 'down')).toBe(true);
    expect(isKeyFor('KeyW', 'left')).toBe(false);
    expect(preventsDefault('Space')).toBe(true);
    expect(preventsDefault('ArrowUp')).toBe(true);
    expect(preventsDefault('F3')).toBe(true);
    expect(preventsDefault('KeyW')).toBe(false);
  });

  it('engineKeysActive: idle nhường bàn phím cho UI, trừ khi Đài Thí Luyện mở', () => {
    expect(engineKeysActive(true, false)).toBe(true);
    expect(engineKeysActive(true, true)).toBe(true);
    expect(engineKeysActive(false, false)).toBe(false);
    expect(engineKeysActive(false, true)).toBe(true);
  });
});

describe('KeyState', () => {
  const press = (k: KeyState, code: string, alt = false): void => {
    k.onDown(code, alt, false);
    k.press(code);
  };

  it('nhấn hướng ngược chiều thì bỏ hướng cũ', () => {
    const k = new KeyState(() => 0);
    press(k, 'KeyW');
    press(k, 'KeyS');
    expect([...k.held]).toEqual(['KeyS']);
    k.onUp('KeyS');
    expect(k.held.size).toBe(0);
  });

  it('Ctrl/Cmd xóa sạch phím đang giữ', () => {
    const k = new KeyState(() => 0);
    press(k, 'KeyW');
    press(k, 'KeyA');
    k.onDown('ControlLeft', false, false);
    expect(k.has('KeyW')).toBe(false);
    expect(k.has('KeyA')).toBe(false);
  });

  it('chạm Alt không xóa; thả Alt sau tổ hợp Alt+phím thì xóa', () => {
    const k = new KeyState(() => 0);
    press(k, 'KeyW');
    press(k, 'AltLeft');
    k.onUp('AltLeft');
    expect(k.has('KeyW')).toBe(true);
    press(k, 'AltLeft');
    press(k, 'KeyD', true);
    k.onUp('AltLeft');
    expect(k.held.size).toBe(0);
  });

  it('Shift không tính là tổ hợp Alt', () => {
    const k = new KeyState(() => 0);
    press(k, 'KeyW');
    press(k, 'AltLeft');
    k.onDown('ShiftLeft', true, false);
    k.onUp('AltLeft');
    expect(k.has('KeyW')).toBe(true);
  });

  it('nhật ký giữ 8 sự kiện gần nhất, bỏ phím lặp', () => {
    let t = 0;
    const k = new KeyState(() => t++);
    k.onDown('KeyW', false, false);
    k.onDown('KeyW', false, true);
    expect(k.log).toHaveLength(1);
    for (let i = 0; i < 10; i++) k.onUp('KeyQ');
    k.clear('blur');
    expect(k.log).toHaveLength(KEY_LOG_SIZE);
    expect(k.log.at(-1)).toMatchObject({ kind: 'clear', code: 'blur' });
  });
});
