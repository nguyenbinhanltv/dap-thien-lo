#!/usr/bin/env node
// VFX Thủy Mặc — Thể tu (CẬN CHIẾN, concept `concept_the_tu_v01`): quyền nện đất nứt mạng + loang ocher + kim tuyến, pha lê (đa giác kim tuyến) hộ thể, giấy xé bay.
//   fx_basic_the_tu, skl_thiet_quyen_chan_dia (khe 1, AoE), skl_tran_son_an (khe 3), skl_thiet_bich_xung (khe 2, lướt), skl_kim_chung_tran (khe 0, hộ thể), skl_kim_cuong_bat_hoai (ult).
// Chạy lại an toàn (bỏ mesh, decal crack/scorch/rune, hạt do recipes sinh; biến thức giữ khóa, thay hình). Dùng: node tools/vfx-forge/the-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, coreFlash, goldFleck, groundSprite, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5;
const r2 = (x) => Math.round(x * 100) / 100;
const tline = (tex, { len, wid, ...o }) => brushStroke({ sprite: `tm_brush_${tex}`, scale: [r2(wid / BW), 1, len], ...o });
const across = (tex, { len, wid, tilt = 0, dx = 0, dz = 0, y = 1.2, ...o }) => tline(tex, { len, wid, rot: [0, 90, tilt], offset: [r2(dx - len / 2), y, dz], ...o });
/** Nổ mực trên đất: vệt cọ bắn tỏa từ tâm (đầu dày ở tâm, đuôi khô ra ngoài), loang hoàng thổ, vết nứt mảnh màu mực + chút kim tuyến. */
const cracks = ({ t = 0.04, at = 'target', offset = [0, 0.3, 0], size = 6, yaw = 20, alpha = 0.9 } = {}) => [
  ...Array.from({ length: 8 }, (_, i) =>
    tline(i % 2 ? 3 : 1, { len: r2(size * 0.62), wid: i % 2 ? 1 : 1.5, t: t + i * 0.008, dur: 0.6, at, offset: [offset[0], offset[1] + 0.05, offset[2]], rot: [0, (i / 8) * 360 + yaw, 0], alpha: 0.9 * alpha, sweep: 0.3, erodeFrom: 0.5, tone: i % 3 ? 'shadow' : 'body', tier: i < 5 ? 0 : 1 }),
  ),
  groundSprite('tm_crack_net', { t, dur: 1.3, at, offset, size: size * 0.8, alpha: 0.5 * alpha, tone: 'shadow', yaw, erodeFrom: 0.5 }),
  groundSprite('tm_crack_net', { t: t + 0.01, dur: 1.3, at, offset: [offset[0], offset[1] + 0.08, offset[2]], size: size * 0.5, alpha: 0.4 * alpha, tone: 'accent', yaw, erodeFrom: 0.55 }),
  inkBloom({ t: t + 0.01, at, offset: [offset[0], 0.2, offset[2]], r: size * 0.4, alpha: 0.42, tone: 'body' }),
  inkBloom({ t: t + 0.04, at, offset: [offset[0] + 0.5, 0.22, offset[2] - 0.4], r: size * 0.28, alpha: 0.3, tone: 'shadow' }),
];
/** Quả cầu xoáy mực quanh thân (thay khung dây đa giác): nhiều cung cọ xoay + loang + đốm kim tuyến, mép tan vào giấy. */
const gem = ({ t = 0, dur = 1, size = 4.5, at = 'self', y = 1.2 } = {}) => [
  ...Array.from({ length: 5 }, (_, i) =>
    brushStroke({ arc: true, sprite: ['tm_brush_4', 'tm_brush_5', 'tm_brush_1'][i % 3], t: t + i * 0.04, dur: dur * 0.8, at, offset: [0, y + (i % 2) * 0.5, 0], rot: [0, i * 72, 0], scale: size * 0.9, scaleTo: size * 1.05, alpha: 0.75, sweep: 0.5, erodeFrom: 0.55, tone: i % 2 ? 'shadow' : 'body', tier: i < 3 ? 0 : 1 }),
  ),
  inkBloom({ t, at, offset: [0, 0.2, 0], r: size * 0.45, alpha: 0.4, dur }),
];
/** Ba cung nét cọ xoáy quanh thân (dồn lực). */
const swirl = ({ t = -0.2, r = 4, alpha = 0.8, at = 'self', y = 0.9 } = {}) =>
  [0, 120, 240].map((a, i) => brushStroke({ arc: true, sprite: i % 2 ? 'tm_brush_5' : 'tm_brush_4', t: t + i * 0.05, dur: 0.6, at, offset: [0, y, 0], rot: [0, a, 0], scale: r, scaleTo: r * 1.1, alpha, sweep: 0.5, erodeFrom: 0.6, tone: i % 2 ? 'shadow' : 'body', tier: 1 }));

const SPEC = {
  fx_basic_the_tu: () => [
    across(2, { len: 2.6, wid: 2, tilt: -10, t: 0, dur: 0.24, at: 'target', sweep: 0.3, erodeFrom: 0.45, alpha: 0.95 }),
    coreFlash({ t: 0.03, offset: [0, 1.1, 0], scale: 1 }),
    splatter({ t: 0, offset: [0, 1, 0], n: 8, speed: 4, life: 0.3, size: 0.08 }),
  ],
  // Thiết Quyền Chấn Địa (AoE): dồn lực xoáy quanh thân → nện đất, mạng nứt ocher + kim tuyến tỏa, đá vẩy.
  skl_thiet_quyen_chan_dia: () => [
    ...swirl({ t: -0.25, r: 3.2 }),
    across(2, { len: 4, wid: 2.8, tilt: -10, t: -0.08, dur: 0.3, at: 'target', y: 1.3, sweep: 0.3, erodeFrom: 0.45, alpha: 0.95 }),
    coreFlash({ t: 0.03, offset: [0, 1, 0], scale: 2 }),
    ...cracks({ t: 0.04, size: 7.5 }),
    splatter({ t: 0, offset: [0, 0.8, 0], n: 28, speed: 7 }),
    goldFleck({ t: 0.03, offset: [0, 1, 0], n: 14 }),
    inkBloom({ t: 0.3, r: 1.5, alpha: 0.2, dur: 0.8 }),
  ],
  // Trấn Sơn Ấn: ấn đa giác kim tuyến trên đất đè xuống mục tiêu, nứt nén, loang đậm.
  skl_tran_son_an: () => [
    ...swirl({ t: -0.25, r: 2.8, alpha: 0.6 }),
    groundSprite('tm_tear', { t: -0.03, dur: 1.1, at: 'target', offset: [0, 0.4, 0], size: 5.6, alpha: 0.6, tone: 'body', yaw: 12 }),
    groundSprite('tm_tear', { t: 0, dur: 1.1, at: 'target', offset: [0, 0.42, 0], size: 3.6, alpha: 0.5, tone: 'shadow', yaw: 100 }),
    coreFlash({ t: 0.03, offset: [0, 0.8, 0], scale: 1.8 }),
    ...cracks({ t: 0.05, size: 5, alpha: 0.85 }),
    splatter({ t: 0.02, offset: [0, 0.6, 0], n: 20, speed: 5 }),
    goldFleck({ t: 0.04, offset: [0, 0.8, 0], n: 10 }),
    inkBloom({ t: 0.28, r: 1.4, alpha: 0.2, dur: 0.9 }),
  ],
  // Thiết Bích Xung (lướt vai): nét cọ dày quét ngang, bụi đá, nứt nhẹ.
  skl_thiet_bich_xung: () => [
    across(2, { len: 5, wid: 3.4, t: 0, dur: 0.34, at: 'ahead', dz: 1.5, sweep: 0.4, erodeFrom: 0.4, alpha: 0.95 }),
    tline(3, { len: 6, wid: 1.6, t: 0.02, dur: 0.4, at: 'ahead', offset: [0, 0.7, -2], sweep: 0.5, erodeFrom: 0.4, alpha: 0.6, tier: 1, rev: true }),
    coreFlash({ t: 0.04, at: 'ahead', offset: [0, 1, 3], scale: 1.4 }),
    ...cracks({ t: 0.06, at: 'ahead', offset: [0, 0.3, 3], size: 4.2 }),
    splatter({ t: 0.02, at: 'ahead', offset: [0, 1, 3], n: 16, speed: 5 }),
    inkBloom({ t: 0.22, at: 'ahead', offset: [0, 0.3, 3], r: 1.3, alpha: 0.25, dur: 0.8 }),
  ],
  // Kim Chung Tráng (hộ thể HP < 60%): pha lê kim tuyến + ba cung xoáy + loang đất.
  skl_kim_chung_tran: () => [
    ...swirl({ t: -0.1, r: 3.6, alpha: 0.75 }),
    ...gem({ t: 0, dur: 1.1, size: 4.2 }),
    coreFlash({ t: 0.03, at: 'self', offset: [0, 1.3, 0], scale: 1.5 }),
    groundSprite('tm_tear', { t: 0.02, dur: 1, at: 'self', offset: [0, 0.3, 0], size: 4.2, alpha: 0.5 }),
    inkBloom({ t: 0.05, at: 'self', offset: [0, 0.2, 0], r: 1.5, alpha: 0.3 }),
    goldFleck({ t: 0.05, at: 'self', offset: [0, 0.4, 0], n: 10, speed: 2.5 }),
    inkBloom({ t: 0.25, at: 'self', offset: [0, 0.2, 0], r: 1.1, alpha: 0.2, dur: 0.9 }),
  ],
  // Kim Cương Bất Hoại (ult): pha lê lớn bao thân, cung xoáy dày, đá vỡ + loang đậm dưới chân, vòng giấy xé bay.
  skl_kim_cuong_bat_hoai: () => [
    ...swirl({ t: -0.4, r: 4.4 }),
    ...gem({ t: -0.1, dur: 1.4, size: 6, y: 1.4 }),
    groundSprite('tm_tear', { t: 0.02, dur: 1.2, at: 'self', offset: [0, 0.32, 0], size: 6.5, alpha: 0.45, yaw: 30 }),
    inkBloom({ t: 0.02, at: 'self', offset: [0, 0.2, 0], r: 2, alpha: 0.4 }),
    inkBloom({ t: 0.25, at: 'self', offset: [0, 0.2, 0], r: 1.5, alpha: 0.2, dur: 1 }),
    coreFlash({ t: 0.03, at: 'self', offset: [0, 1.5, 0], scale: 2.6 }),
    splatter({ t: 0, at: 'self', offset: [0, 0.8, 0], n: 30, speed: 6, life: 0.5, size: 0.09 }),
    goldFleck({ t: 0.04, at: 'self', offset: [0, 1.4, 0], n: 30, speed: 4, life: 0.9, size: 0.05 }),
  ],
};

/** Hình riêng của biến thức (thay phần mesh cũ). */
const VARIANTS = {
  skl_kim_chung_tran: () => ({
    thorn: [...cracks({ t: 0.08, at: 'self', offset: [0, 0.3, 0], size: 4 })],
    ally: [...gem({ t: 0.1, dur: 0.9, size: 2.4 })],
  }),
  skl_thiet_quyen_chan_dia: () => ({
    wide: [...cracks({ t: 0.1, size: 10, alpha: 0.7 })],
    slow: [inkBloom({ t: 0.12, r: 2.4, alpha: 0.35, dur: 1 })],
  }),
  skl_tran_son_an: () => ({
    wide: [groundSprite('tm_tear', { t: 0.06, dur: 1, at: 'target', offset: [0, 0.38, 0], size: 8, alpha: 0.45, tone: 'body', yaw: 30 })],
    guard: [...gem({ t: 0.1, dur: 0.9, size: 2.6 })],
  }),
};

const HEAD = { fx_basic_the_tu: { trigger: 'fx', fxKind: '~basic_the_tu' } };

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(1000);
  const p = `packages/content/data/fx/${id}.json`;
  const t = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { skill: id, ...(HEAD[id] ?? {}), events: [] };
  t.events = t.events.filter(
    (e) =>
      e.type !== 'mesh' &&
      !(e.type === 'decal' && ['crack', 'scorch', 'rune'].includes(e.tex)) &&
      !(e.type === 'particles' && e.tier === 1 && ((e.tone === 'rim' && e.kind === 'spark') || (e.kind === 'dust' && e.grav === 9) || (e.kind === 'spark' && e.grav === 1.5))),
  );
  t.palette = 'bat_dong_kim_than';
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  if (t.variants) {
    const v = VARIANTS[id]?.() ?? {};
    for (const k of Object.keys(t.variants)) {
      const vs = [...t.variants[k].filter((e) => e.type !== 'mesh' && !(e.type === 'decal' && ['crack', 'scorch', 'rune'].includes(e.tex))), ...(v[k] ?? [])];
      t.variants[k] = vs;
    }
  }
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện mới`);
}
