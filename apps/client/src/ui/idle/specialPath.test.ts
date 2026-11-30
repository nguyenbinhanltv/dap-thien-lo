import { describe, expect, it } from 'vitest';
import { IDLE_SPECIAL_PATH, IDLE_SPECIAL_UNLOCK_LEVEL, specialPathReady } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';

const NOW = 1_700_000_000_000;

describe('hướng tu đặc biệt (Tuyệt Thức Kiếm Tu)', () => {
  it('specialPathReady: đủ cấp và chưa nhận', () => {
    expect(specialPathReady({ level: IDLE_SPECIAL_UNLOCK_LEVEL - 1, path: 'kiem_tu' })).toBe(false);
    expect(specialPathReady({ level: IDLE_SPECIAL_UNLOCK_LEVEL, path: 'kiem_tu' })).toBe(true);
    expect(specialPathReady({ level: 50, path: IDLE_SPECIAL_PATH })).toBe(false);
  });
  it('API cục bộ: thấp cấp bị từ chối, đủ cấp nhận được và giữ cấp', () => {
    const lo = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), level: 10 });
    expect(lo.setPath?.(IDLE_SPECIAL_PATH)).toMatchObject({ ok: false, err: 'level' });
    const hi = createLocalIdleApi(() => NOW, { ...demoState(NOW, 'mid'), level: 32 });
    expect(hi.setPath?.(IDLE_SPECIAL_PATH)).toMatchObject({ ok: true });
    expect(hi.view()).toMatchObject({ path: IDLE_SPECIAL_PATH, level: 32 });
    expect(hi.setPath?.(IDLE_SPECIAL_PATH)).toMatchObject({ ok: false, err: 'same_path' });
  });
});
