import { beforeEach, describe, expect, it, vi } from 'vitest';

const playMusic = vi.fn();
const playSting = vi.fn(() => true);
vi.mock('./audio', () => ({ playMusic: (...a: unknown[]) => playMusic(...a), playSting: (...a: unknown[]) => playSting(...(a as [])) }));

import { IdleMusic, idleTrackFor } from './idleMusic';

describe('idleTrackFor', () => {
  it('mỗi cảnh giới một chủ đề, Âm Hư/Dương Thực chung bài đỉnh, Ải Chủ luôn bài riêng', () => {
    const want = ['idle_ai_nk', 'idle_ai_tc', 'idle_ai_kd', 'idle_ai_na', 'idle_ai_ht', 'idle_ai_ab', 'idle_ai_vd', 'idle_ai_dinh', 'idle_ai_dinh'];
    want.forEach((t, r) => expect(idleTrackFor(r, false), `cảnh giới ${r}`).toBe(t));
    expect(idleTrackFor(99, false)).toBe('idle_ai_dinh');
    expect(idleTrackFor(-1, false)).toBe('idle_ai_nk');
    for (const r of [0, 3, 8]) expect(idleTrackFor(r, true)).toBe('idle_ai_chu');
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
