// Nhạc nền Ải của chế độ Idle (`?game=idle`): một khung chung, mỗi bài chỉ đổi thang, nhịp, nhạc cụ, độ dồn.
// 32 ô = 4 phần × 8 ô: A nền (pad + bass + chuông thưa), B chủ đề, C chủ đề cao + nhịp, D quay về có biến tấu.
// Độ dồn `drive` 0..3 quyết định lớp trống/bass móc; Ải Chủ dùng drive 3. Chỉ dùng nhạc cụ soundfont GS, CC0.
import { Scale, Song } from './lib.mjs';

/** Gốc hợp âm theo bậc, đổi mỗi 2 ô. */
const PROG = [0, 3, 2, 4];

export function idleAi(cfg) {
  const s = new Song({ id: cfg.id, bpm: cfg.bpm, bars: 32, seed: cfg.seed, reverb: { macro: cfg.hall ?? 4, time: 70 }, tailSec: 5 });
  const S = new Scale(cfg.root, cfg.mode);
  const lead = s.track('lead', { ch: 0, program: cfg.lead, vol: 100, pan: -0.05, reverb: 60, humanTime: 0.008 });
  const echo = s.track('echo', { ch: 1, program: cfg.echo, vol: 78, pan: 0.35, reverb: 70 });
  const pad = s.track('pad', { ch: 2, program: cfg.pad, vol: 70, pan: 0, reverb: 90, humanVel: 0 });
  const bass = s.track('bass', { ch: 3, program: cfg.bass, vol: 92, pan: -0.2, reverb: 40, humanTime: 0.004 });
  const bell = s.track('bell', { ch: 4, program: 9, vol: 66, pan: 0.45, reverb: 100 });
  const taiko = s.track('taiko', { ch: 5, program: 116, vol: 90, pan: 0, reverb: 50, humanTime: 0.005 });
  s.section('A', 0, 8).section('B', 8, 16).section('C', 16, 24).section('D', 24, 32);

  const drive = cfg.drive;
  const vib = cfg.vib ?? 0;
  const rootOf = (bar) => PROG[Math.floor((bar % 8) / 2)];
  // nền: pad hợp âm 2 ô + bass
  for (let b = 0; b < 32; b += 2) {
    const d = rootOf(b);
    pad.chord(s.bar(b), S.chord(d - 5, d - 3, d - 1), 7.8, 64 + (b >= 16 ? 8 : 0));
  }
  for (let b = 0; b < 32; b++) {
    const d = rootOf(b) - 10;
    const t = s.bar(b);
    if (drive >= 2 && b >= 8) {
      for (let i = 0; i < 8; i++) bass.note(t + i / 2, S.deg(d + (i % 4 === 3 ? 2 : 0)), 0.4, i % 4 === 0 ? 104 : 70);
    } else {
      bass.note(t, S.deg(d), 3.6, 84);
      if (drive >= 1 && b >= 8) bass.note(t + 2, S.deg(d + 4), 1.6, 70);
    }
  }
  // chuông thưa
  for (let b = 0; b < 32; b += 2) bell.phrase(s.bar(b) + 2, S, b % 4 ? '7:1/2 6:1/2 5:1' : '9:1/2 7:1/2 5:1', { vel: 56 });
  // chủ đề (8 ô) và biến tấu
  lead.phrase(s.bar(8), S, cfg.theme.join(' | '), { vel: 96, legato: 0.92, vib });
  lead.phrase(s.bar(16), S, cfg.theme.join(' | '), { oct: 1, vel: 98, legato: 0.92, vib });
  lead.phrase(s.bar(24), S, cfg.answer.join(' | '), { vel: 100, legato: 0.95, vib });
  echo.phrase(s.bar(0) + 4, S, cfg.hook, { vel: 70 });
  echo.phrase(s.bar(4) + 4, S, cfg.hook, { vel: 74 });
  // đáp lại bằng nhạc cụ thứ hai ở phần C (lệch 2 phách)
  echo.phrase(s.bar(16) + 2, S, cfg.theme.slice(0, 4).join(' | '), { oct: 1, vel: 62 });
  // nhịp
  if (drive >= 1) {
    const pat =
      drive >= 3
        ? [112, 0, 70, 0, 100, 0, 70, 60, 110, 0, 70, 0, 100, 60, 80, 70]
        : drive === 2
          ? [100, 0, 0, 0, 80, 0, 0, 0, 96, 0, 0, 0, 80, 0, 60, 0]
          : [88, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0];
    for (let b = 8; b < 32; b++) taiko.pattern(s.bar(b), s.bar(b) + 4, 1 / 4, pat, S.deg(-10), 0.3);
    for (const b of [7, 15, 23, 31])
      taiko.pattern(s.bar(b) + 2, s.bar(b) + 4, 1 / 8, [60, 70, 80, 90, 100, 108, 116, 124], S.deg(-10), 0.12);
  }
  return s;
}
