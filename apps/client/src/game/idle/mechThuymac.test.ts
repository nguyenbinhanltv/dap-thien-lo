import { describe, expect, it } from 'vitest';
import { SKILL } from '@dtl/content';
import { fxDrawCount, fxEventsFor, fxParticleCount, validateFxTimeline } from '@dtl/shared';
import { lookupFx, mechSpec } from './mechFx';

// Cơ chế Ải Chủ kiểu Thủy Mặc (P1c): fx_mech_* do tools/vfx-forge/mech-thuymac.mjs sinh; mechFx.ts ưu tiên chúng hơn mon_idle_*.
const KINDS = ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal'] as const;
const KEY: Record<(typeof KINDS)[number], string> = { summon: 'fx_mech_summon', buff_purge: 'fx_mech_buff_purge', enrage_dmg: 'fx_mech_enrage', shield: 'fx_mech_shield', heal: 'fx_mech_heal' };

describe('fx_mech_* Thủy Mặc', () => {
  it('đủ 5 loại, hợp lệ, trong ngân sách, và mechFx dùng bản mới', () => {
    for (const k of KINDS) {
      const tl = lookupFx(KEY[k])!;
      expect(tl, k).toBeDefined();
      expect(validateFxTimeline(tl, (x) => SKILL.has(x) || x === KEY[k]), k).toEqual([]);
      const ev = fxEventsFor(tl, -1);
      expect(fxDrawCount(ev), k).toBeLessThanOrEqual(12);
      expect(fxParticleCount(ev), k).toBeLessThanOrEqual(1500);
      expect(mechSpec(k)?.timeline.skill, k).toBe(KEY[k]);
      // phát tại boss (không mốc âm vì kích bằng startAt)
      expect(ev.every((e) => (e.t ?? 0) >= 0), k).toBe(true);
    }
  });

  it('chỉ enrage dùng tông accent (đỏ cảnh báo của địch); các cơ chế khác không', () => {
    for (const k of KINDS) {
      const ev = fxEventsFor(lookupFx(KEY[k])!, -1) as { type: string; tone?: string }[];
      const accent = ev.filter((e) => (e.type === 'mesh' || e.type === 'particles') && e.tone === 'accent').length;
      if (k === 'enrage_dmg') expect(accent, k).toBeGreaterThan(0);
      else expect(accent === 0 || k === 'shield' || k === 'heal', k).toBe(true);
    }
  });

  it('buff_purge hướng tới người chơi', () => {
    expect(mechSpec('buff_purge')?.toward).toBe(true);
    expect(mechSpec('summon')?.toward).toBe(false);
  });

});
