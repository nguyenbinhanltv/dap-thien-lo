import { describe, expect, it } from 'vitest';
import { LOCO_DIR_HOLD_SEC, LocoDirHold } from './locoDirHold';

const DT = 1 / 60;

describe('LocoDirHold', () => {
  it('bắt đầu chạy tới lấy ngay, đứng yên thì xóa', () => {
    const h = new LocoDirHold();
    expect(h.update('forward', DT)).toBe('forward');
    expect(h.update(undefined, DT)).toBeUndefined();
    expect(h.update('forward', DT)).toBe('forward');
  });

  it('lọc nhấp nháy back/strafe ngắn khi quay gấp', () => {
    const h = new LocoDirHold();
    h.update('forward', DT);
    // đảo 180°: vận tốc còn trễ ~70 ms (4 khung ở 60 Hz) rồi về lại tới
    for (let i = 0; i < 4; i++) expect(h.update('back', DT)).toBe('forward');
    expect(h.update('forward', DT)).toBe('forward');
    for (let i = 0; i < 3; i++) expect(h.update('right', DT)).toBe('forward');
    expect(h.update('left', DT)).toBe('forward');
    expect(h.update('forward', DT)).toBe('forward');
  });

  it('đổi hướng thật khi giữ đủ lâu', () => {
    const h = new LocoDirHold();
    h.update('forward', DT);
    let out = h.update('back', DT);
    let t = DT;
    while (out !== 'back') {
      out = h.update('back', DT);
      t += DT;
      expect(t).toBeLessThan(LOCO_DIR_HOLD_SEC + 2 * DT);
    }
    expect(t).toBeGreaterThanOrEqual(LOCO_DIR_HOLD_SEC - 1e-9);
    // quay về tới cũng cần giữ (tránh nhấp nháy ngược)
    expect(h.update('forward', DT)).toBe('back');
  });

  it('khởi đầu lùi/ngang (đứng yên rồi đi lùi) chờ đủ giữ, trong lúc đó coi là tới', () => {
    const h = new LocoDirHold();
    expect(h.update('left', DT)).toBe('forward');
    let out: string | undefined = 'forward';
    for (let i = 0; i < Math.ceil(LOCO_DIR_HOLD_SEC / DT) + 1; i++) out = h.update('left', DT);
    expect(out).toBe('left');
  });

  it('không phụ thuộc tần số khung (144 Hz)', () => {
    const h = new LocoDirHold();
    h.update('forward', 1 / 144);
    for (let i = 0; i < 10; i++) expect(h.update('back', 1 / 144)).toBe('forward'); // ~69 ms
  });

  it('force (T3): hướng chân ép theo nhịp quay thân lấy ngay, bỏ ứng viên đang chờ; sau đó update lọc lại từ hướng ép', () => {
    const h = new LocoDirHold();
    h.update('forward', DT);
    h.update('back', DT); // ứng viên lùi đang chờ
    expect(h.force('left')).toBe('left');
    expect(h.update('back', DT)).toBe('left');
    expect(h.update('left', DT)).toBe('left');
  });
});
