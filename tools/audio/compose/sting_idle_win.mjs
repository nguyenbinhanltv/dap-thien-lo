// Thắng Ải (`sting_idle_win`): chuông + đàn tranh lướt lên, hợp âm sáng. Một lần ~3 s.
import { n, Scale, Song } from './lib.mjs';

export default function stingIdleWin() {
  const s = new Song({ id: 'sting_idle_win', bpm: 100, bars: 1, loop: false, seed: 31, reverb: { macro: 4, time: 80 }, tailSec: 3 });
  const G = new Scale('G4', 'gong');
  const koto = s.track('koto', { ch: 0, program: 107, vol: 100, pan: -0.2, reverb: 80, humanTime: 0 });
  const bell = s.track('bell', { ch: 1, program: 14, vol: 84, pan: 0.3, reverb: 100, humanTime: 0 });
  const pad = s.track('pad', { ch: 2, program: 49, vol: 72, pan: 0, reverb: 100, humanVel: 0 });
  koto.phrase(0, G, '0:1/4 2:1/4 4:1/4 5:1/4 7>:2', { vel: 96 });
  bell.note(0.9, G.deg(7), 2.4, 88);
  bell.note(1.3, G.deg(9), 2.4, 80);
  pad.chord(0.8, [n('G3'), n('D4'), n('B4')], 3.2, 70);
  return s;
}
