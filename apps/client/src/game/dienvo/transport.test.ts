import { describe, expect, it } from 'vitest';
import { DV_RATES, Transport } from './transport';
import type { Game } from '../engine';
import type { IdleStage } from '../idle/stage';

const mk = () => {
  const eng = { timeScale: 1, stepLeft: 0 } as unknown as Game;
  const stage = { loop: true, next: null } as unknown as IdleStage;
  return { eng, stage, t: new Transport(eng, stage) };
};

describe('Transport', () => {
  it('tốc độ 100/50/25/10 % đặt timeScale', () => {
    const { eng, t } = mk();
    expect([...DV_RATES]).toEqual([1, 0.5, 0.25, 0.1]);
    for (const r of DV_RATES) {
      t.setRate(r);
      expect(eng.timeScale).toBe(r);
    }
  });
  it('dừng đặt timeScale 0 và nhớ tốc độ để tiếp tục', () => {
    const { eng, t } = mk();
    t.setRate(0.25);
    t.setPaused(true);
    expect(eng.timeScale).toBe(0);
    t.setPaused(false);
    expect(eng.timeScale).toBe(0.25);
  });
  it('bước khung tự dừng và cộng dồn', () => {
    const { eng, t } = mk();
    t.step();
    t.step(5);
    expect(t.paused).toBe(true);
    expect(eng.stepLeft).toBe(6);
  });
  it('lặp đổi stage.loop; dispose trả về giờ thật', () => {
    const { eng, stage, t } = mk();
    t.setLoop(false);
    expect(stage.loop).toBe(false);
    t.setPaused(true);
    t.dispose();
    expect(eng.timeScale).toBe(1);
  });
  it('restartable=false (chế độ GM server): restart không gọi gì và không ném lỗi', async () => {
    const { stage, t } = mk();
    let called = 0;
    (stage as unknown as { next: () => Promise<never> }).next = () => {
      called++;
      throw new TypeError('prev undefined');
    };
    t.restartable = false;
    await expect(t.restart()).resolves.toBeUndefined();
    expect(called).toBe(0);
  });
  it('báo thay đổi cho người nghe', () => {
    const { t } = mk();
    let n = 0;
    const off = t.onChange(() => n++);
    t.setRate(0.5);
    off();
    t.setRate(1);
    expect(n).toBe(1);
  });
});
