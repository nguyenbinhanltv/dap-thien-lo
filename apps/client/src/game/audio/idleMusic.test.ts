import { beforeEach, describe, expect, it, vi } from 'vitest';

const playMusic = vi.fn();
const playSting = vi.fn(() => true);
vi.mock('./audio', () => ({ playMusic: (...a: unknown[]) => playMusic(...a), playSting: (...a: unknown[]) => playSting(...(a as [])) }));

import { IdleMusic, idleTrackFor } from './idleMusic';

describe('idleTrackFor', () => {
  it('chọn bài theo cảnh giới, Ải Chủ luôn bài riêng', () => {
    expect(idleTrackFor(0, false)).toBe('idle_ai_nk');
    expect(idleTrackFor(1, false)).toBe('idle_ai_tc');
    expect(idleTrackFor(2, false)).toBe('idle_ai_kd');
    expect(idleTrackFor(5, false)).toBe('idle_ai_kd');
    expect(idleTrackFor(0, true)).toBe('idle_ai_chu');
    expect(idleTrackFor(3, true)).toBe('idle_ai_chu');
  });
});

describe('IdleMusic', () => {
  beforeEach(() => {
    playMusic.mockClear();
    playSting.mockClear();
  });
  it('chỉ đổi bài khi bài đổi', () => {
    const m = new IdleMusic();
    m.enter(0, false);
    m.enter(0, false);
    expect(playMusic).toHaveBeenCalledTimes(1);
    m.enter(0, true);
    expect(playMusic).toHaveBeenLastCalledWith('idle_ai_chu', 1.2);
    m.enter(0, false);
    expect(playMusic).toHaveBeenCalledTimes(3);
    expect(m.current).toBe('idle_ai_nk');
  });
  it('leave tắt nhạc một lần; event gọi đúng sting', () => {
    const m = new IdleMusic();
    m.leave();
    expect(playMusic).not.toHaveBeenCalled();
    m.enter(1, false);
    m.leave();
    expect(playMusic).toHaveBeenLastCalledWith(null, 1.5);
    expect(m.event('win')).toBe(true);
    expect(playSting).toHaveBeenLastCalledWith('sting_idle_win', 1);
    m.event('wave');
    expect(playSting).toHaveBeenLastCalledWith('sting_idle_wave', 0.6);
  });
});
