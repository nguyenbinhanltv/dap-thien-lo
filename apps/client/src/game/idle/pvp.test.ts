import { describe, expect, it } from 'vitest';
import { mockPvp } from './mock';
import { runsFromPvp } from './feed';
import { ReplayPlayer, type Cue } from './replay';

describe('Luận Đạo trên sân khấu', () => {
  it('hai lượt đổi bên, phát hết, hai bên áp sát nhau', async () => {
    const m = await mockPvp({ seed: 3 });
    const runs = runsFromPvp(m);
    expect(runs.map((r) => r.pvp?.swapped)).toEqual([false, true]);
    expect(runs[1]!.pvp?.last).toBe(true);
    for (const r of runs) {
      expect(r.kind).toBe('pvp');
      const p = new ReplayPlayer(r.result.events, r.cfg);
      const cues: Cue[] = [];
      let minGap = Infinity;
      for (let i = 0; i < 40000 && !p.ended; i++) {
        cues.push(...p.advance(1 / 60));
        const a = p.ent(0)!;
        const b = p.ent(1)!;
        minGap = Math.min(minGap, Math.hypot(a.x - b.x, a.z - b.z));
      }
      expect(p.ended).toBe(true);
      expect(cues.some((c) => c.k === 'hit')).toBe(true);
      expect(minGap).toBeLessThan(3);
    }
  }, 30_000);
});
