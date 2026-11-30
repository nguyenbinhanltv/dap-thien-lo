import { beforeAll, describe, expect, it, vi } from 'vitest';

// X3 pha 1: profile `sandbox` bỏ tick các hệ cảnh giới cao/liên level; `full` (mặc định) giữ nguyên.
process.env.DB_FILE = ':memory:';

let GameSim: typeof import('./sim').GameSim;
let WorldState: typeof import('../state').WorldState;

beforeAll(async () => {
  ({ GameSim } = await import('./sim'));
  ({ WorldState } = await import('../state'));
});

function mk(profile?: 'full' | 'sandbox') {
  const spawn = { x: 0, z: 0 };
  return new GameSim(new WorldState(), { broadcast: () => undefined } as never, {
    levelId: 'dien_vo_v2',
    roomName: 'sp',
    spawn,
    respawn: spawn,
    persistPosition: false,
    profile,
  });
}

describe('SimProfile', () => {
  it('sandbox: tick không gọi nguyên anh, phân thân, thần thức, cung gương, lĩnh vực, truyền tống', () => {
    const sim = mk('sandbox');
    const spies = [sim.soul, sim.clone, sim.spirit, sim.mirror, sim.domain, sim.tele].map((s) => vi.spyOn(s, 'tick'));
    sim.tick(50);
    expect(sim.sandbox).toBe(true);
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });

  it('full (mặc định): tick vẫn gọi các hệ đó', () => {
    const sim = mk();
    const spies = [sim.soul, sim.clone, sim.spirit, sim.mirror, sim.domain, sim.tele].map((s) => vi.spyOn(s, 'tick'));
    sim.tick(50);
    expect(sim.sandbox).toBe(false);
    for (const s of spies) expect(s).toHaveBeenCalledTimes(1);
  });
});
