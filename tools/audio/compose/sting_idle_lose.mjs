// Thua Ải (`sting_idle_lose`): hạ giọng, nhị trầm + chuông ngân, không nặng nề (đã có `sting_death` cho tử vong). ~3 s.
import { n, Scale, Song } from './lib.mjs';

export default function stingIdleLose() {
  const s = new Song({ id: 'sting_idle_lose', bpm: 72, bars: 1, loop: false, seed: 32, reverb: { macro: 4, time: 90 }, tailSec: 3.5 });
  const D = new Scale('D4', 'yu');
  const erhu = s.track('erhu', { ch: 0, program: 40, vol: 96, pan: -0.1, reverb: 70, humanTime: 0 });
  const bell = s.track('bell', { ch: 1, program: 9, vol: 70, pan: 0.3, reverb: 100, humanTime: 0 });
  const pad = s.track('pad', { ch: 2, program: 89, vol: 66, pan: 0, reverb: 100, humanVel: 0 });
  erhu.phrase(0, D, '4~:1 3:1/2 2:1/2 0:2', { vel: 88, vib: 1 });
  bell.note(1.6, D.deg(0), 3, 70);
  pad.chord(0, [n('D3'), n('A3'), n('F4')], 3.6, 60);
  return s;
}
