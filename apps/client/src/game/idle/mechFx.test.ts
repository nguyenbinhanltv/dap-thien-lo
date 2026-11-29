import { describe, expect, it } from 'vitest';
import { ENRAGE_KIND, mechOnMe, mechSpec, playMech } from './mechFx';
import type { FxRunner } from '../fx/fxTimeline';

describe('dấu hiệu cơ chế Ải Chủ', () => {
  it('mọi loại cơ chế của sim đều có timeline; loại lạ thì không', () => {
    for (const k of ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal']) expect(mechSpec(k), k).toBeTruthy();
    expect(mechSpec('gi_la')).toBeUndefined();
    expect(mechSpec(ENRAGE_KIND)?.palette).toBe('mon_boss');
  });
  it('chỉ xóa khiên phát tại phe ta', () => {
    expect(mechOnMe('buff_purge')).toBe(true);
    expect(['summon', 'enrage_dmg', 'shield', 'heal'].some(mechOnMe)).toBe(false);
  });
  it('playMech gọi startAt với actor cao hơn đất 1 m', () => {
    const calls: { actor: { y: number }; palette: string }[] = [];
    const runner = { startAt: (_t: unknown, o: { actor: { y: number }; palette: string }) => calls.push(o) } as unknown as FxRunner;
    expect(playMech(runner, 'summon', { x: 1, y: 2, z: 3, yaw: 0 })).toBe(true);
    expect(calls[0]!.actor.y).toBe(3);
    expect(playMech(runner, 'khong', { x: 0, y: 0, z: 0, yaw: 0 })).toBe(false);
    expect(calls).toHaveLength(1);
  });
  it('timeline: mỗi cái có âm và không quá 8 sự kiện', () => {
    for (const k of ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal']) {
      const tl = mechSpec(k)!.timeline;
      expect(tl.events.some((e) => e.type === 'soundAt'), k).toBe(true);
      expect(tl.events.length).toBeLessThanOrEqual(8);
    }
  });
});
