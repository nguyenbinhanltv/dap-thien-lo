// Đợt quái mới (`sting_idle_wave`): một tiếng trống + chuông cảnh báo ngắn, không lấn nhạc nền. ~1,5 s.
import { n, Scale, Song } from './lib.mjs';

export default function stingIdleWave() {
  const s = new Song({ id: 'sting_idle_wave', bpm: 110, bars: 1, loop: false, seed: 33, reverb: { macro: 4, time: 60 }, tailSec: 2 });
  const A = new Scale('A3', 'shang');
  const taiko = s.track('taiko', { ch: 0, program: 116, vol: 100, pan: 0, reverb: 50, humanTime: 0 });
  const bell = s.track('bell', { ch: 1, program: 9, vol: 76, pan: 0.3, reverb: 100, humanTime: 0 });
  taiko.note(0, n('A2'), 0.5, 112);
  taiko.note(0.5, n('A2'), 0.3, 90);
  bell.phrase(0.5, A, '4:1/2 5>:1.5', { vel: 80 });
  return s;
}
