#!/usr/bin/env node
// VFX Thủy Mặc — cơ chế Ải Chủ (P1c): fx_mech_summon / buff_purge / enrage / shield / heal, phát tại boss (actor cao hơn đất 1 m: mặt đất = offset y −0,7), `buff_purge` hướng tới người chơi (`tgt`).
// Đây là dấu hiệu của ĐỊCH: được dùng bảng màu quái (đỏ HPL2 chỉ ở `enrage`, tông accent). Âm lấy lại từ mon_idle_*. Dùng atlas `tm` + nét cọ `brush`.
// Dùng: node tools/vfx-forge/mech-thuymac.mjs [kind...]
import fs from 'node:fs';
import { brushStroke, goldFleck, groundSprite, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5;
const r2 = (x) => Math.round(x * 100) / 100;
const G = -0.7; // mặt đất so với actor boss
const sound = (id, gain, rate, t = 0) => ({ type: 'soundAt', t, id, gain, rate, jitter: 0.04 });
/** Loang đất tại boss (sprite phẳng; `y` offset so với actor). */
const bloom = (o) => inkBloom({ at: 'self', offset: [0, G + 1.0, 0], ...o });

const SPEC = {
  // Triệu hồi: mực trào từ đất ở hai bên boss (hai bóng quái hình thành), loang + vòng giấy xé.
  summon: {
    kind: 'summon',
    pal: 'mon_neutral',
    ev: () => [
      sound('cast', 0.55, 0.8),
      bloom({ t: -0.1, r: 2.2, alpha: 0.5 }),
      groundSprite('tm_tear', { t: 0, dur: 0.9, at: 'self', offset: [0, G + 1.05, 0], size: 5, alpha: 0.5 }),
      standSprite('tm_swish', { t: 0.05, dur: 0.7, at: 'self', offset: [-1.8, 1.4, 0.8], size: 3.4, alpha: 0.9, erodeFrom: 0.5, tone: 'shadow' }),
      standSprite('tm_swish', { t: 0.15, dur: 0.7, at: 'self', offset: [1.8, 1.4, 0.8], size: 3.4, alpha: 0.9, erodeFrom: 0.5, tone: 'shadow' }),
      splatter({ t: 0.05, at: 'self', offset: [0, G + 1.3, 0], n: 20, speed: 4 }),
      bloom({ t: 0.3, r: 1.6, alpha: 0.25, dur: 0.9 }),
    ],
  },
  // Xóa khiên (Phá Cảnh): nét cọ nặng quét từ boss tới người chơi, khiên vỡ thành mảnh giấy xé tại người chơi.
  buff_purge: {
    kind: 'buff_purge',
    pal: 'mon_boss',
    ev: () => [
      sound('block', 0.7, 0.8),
      brushStroke({ sprite: 'tm_brush_1', rev: true, scale: [r2(2.2 / BW), 1, 7], t: -0.1, dur: 0.4, at: 'self', offset: [0, 0.4, -3], sweep: 0.4, erodeFrom: 0.5, alpha: 0.95, move: { to: 'target', offset: [0, 1, -6], ease: 'in' } }),
      groundSprite('tm_tear', { t: 0.1, dur: 0.8, at: 'target', offset: [0, 0.4, 0], size: 3.6, alpha: 0.7 }),
      groundSprite('tm_tear', { t: 0.12, dur: 0.8, at: 'target', offset: [0, 0.4, 0], size: 2.2, alpha: 0.6, yaw: 90 }),
      standSprite('tm_splat', { t: 0.1, dur: 0.5, at: 'target', offset: [0, 1.2, 0], size: 2.8, alpha: 0.9, erodeFrom: 0.3 }),
      splatter({ t: 0.1, at: 'target', offset: [0, 1.1, 0], n: 18, speed: 5 }),
      inkBloom({ t: 0.22, at: 'target', offset: [0, 0.35, 0], r: 1.1, alpha: 0.3 }),
    ],
  },
  // Cuồng nộ: loang đen dồn quanh boss đập hai nhịp, vòng giấy xé viền ĐỎ cảnh báo (tông accent của bảng quái), rung nhẹ.
  enrage: {
    kind: 'enrage',
    pal: 'mon_boss',
    ev: () => [
      sound('cast', 0.7, 0.6),
      bloom({ t: 0, r: 2.6, alpha: 0.55, tone: 'shadow', dur: 1 }),
      groundSprite('tm_tear', { t: 0.02, dur: 1, at: 'self', offset: [0, G + 1.08, 0], size: 5.4, alpha: 0.85, tone: 'accent' }),
      bloom({ t: 0.35, r: 3.2, alpha: 0.5, tone: 'shadow', dur: 1 }),
      groundSprite('tm_tear', { t: 0.37, dur: 1, at: 'self', offset: [0, G + 1.08, 0], size: 7, alpha: 0.7, tone: 'accent', yaw: 140 }),
      splatter({ t: 0.35, at: 'self', offset: [0, G + 1.3, 0], n: 28, speed: 6, tone: 'accent' }),
      sound('impact', 0.6, 0.6, 0.35),
      { type: 'shake', t: 0.35, level: 0.3 },
    ],
  },
  // Khiên: ba cung nét cọ khép thành vòng ôm boss + kim tuyến.
  shield: {
    kind: 'shield',
    pal: 'mon_kim',
    ev: () => [
      sound('shield', 0.6, 0.9),
      ...[0, 120, 240].map((a, i) => brushStroke({ arc: true, sprite: 'tm_brush_5', t: i * 0.06, dur: 0.8, at: 'self', offset: [0, G + 1.2, 0], rot: [0, a, 0], scale: 4.4, scaleTo: 4.8, alpha: 0.9, sweep: 0.5, erodeFrom: 0.6, tone: i % 2 ? 'shadow' : 'body' })),
      bloom({ t: 0.1, r: 1.8, alpha: 0.28, dur: 1 }),
      goldFleck({ t: 0.1, at: 'self', offset: [0, 0.4, 0], n: 12, speed: 2.5 }),
    ],
  },
  // Hồi máu: loang nhạt tại chân boss, vệt mực bốc lên, kim tuyến.
  heal: {
    kind: 'heal',
    pal: 'mon_moc',
    ev: () => [
      sound('heal', 0.55, 0.95),
      bloom({ t: 0, r: 2, alpha: 0.4, dur: 1 }),
      standSprite('tm_swish', { t: 0.05, dur: 0.9, at: 'self', offset: [0, 1.2, 0.6], size: 4, alpha: 0.7, erodeFrom: 0.4, tone: 'body' }),
      goldFleck({ t: 0.1, at: 'self', offset: [0, 0.3, 0], n: 14, speed: 3, life: 0.9 }),
      bloom({ t: 0.3, r: 1.4, alpha: 0.2, dur: 0.9 }),
    ],
  },
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const k of ids) {
  const sp = SPEC[k];
  if (!sp) throw new Error(`chưa có công thức cho ${k}`);
  resetSeed(3000);
  const id = `fx_mech_${k}`;
  const t = { skill: id, trigger: 'fx', fxKind: `~mech_${k}`, palette: sp.pal, events: sp.ev().flat() };
  // timeline kích theo `startAt`: không có mốc âm
  for (const e of t.events) e.t = Math.max(0, e.t);
  fs.writeFileSync(`packages/content/data/fx/${id}.json`, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${t.events.length} sự kiện`);
}
