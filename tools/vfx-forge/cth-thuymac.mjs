#!/usr/bin/env node
// VFX Thủy Mặc — Cổ Thần (CẬN CHIẾN nặng, concept `concept_co_than_v01`): đá xám + kim tuyến, bụi cuộn xoáy quanh thân, đĩa đất nứt có mép kim tuyến, quyền nện đá vỡ.
//   fx_basic_co_than, skl_huyet_cu_ho (khe 1, hộ), skl_thai_co_quyen (khe 3), skl_co_than_nhat_kich (ult).
//   skl_hoa_hinh: GIỮ khoảnh khắc Cổ Thần khổng lồ (thẻ colossus, shock_cone, slowmo: có test riêng), chỉ THÊM lớp nét cọ/đĩa nứt/kim tuyến (`KEEP`: không xóa mesh cũ).
//   skl_hinh_chan (chiêu tư thế, khe 2): quyền chấn đá xoáy bụi + đĩa nứt + vẩy mực (timeline riêng, không `replaces`).
// Chạy lại an toàn. Dùng: node tools/vfx-forge/cth-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, coreFlash, goldFleck, groundSprite, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5;
const r2 = (x) => Math.round(x * 100) / 100;
const tline = (tex, { len, wid, ...o }) => brushStroke({ sprite: `tm_brush_${tex}`, scale: [r2(wid / BW), 1, len], ...o });
const across = (tex, { len, wid, tilt = 0, dx = 0, dz = 0, y = 1.2, ...o }) => tline(tex, { len, wid, rot: [0, 90, tilt], offset: [r2(dx - len / 2), y, dz], ...o });
/** Bụi cuộn xoáy quanh một điểm (ba cung nét cọ, như vòng bụi trong concept). */
const swirl = ({ t = -0.2, r = 4.4, alpha = 0.8, at = 'self', y = 0.9 } = {}) =>
  [0, 120, 240].map((a, i) => brushStroke({ arc: true, sprite: i % 2 ? 'tm_brush_5' : 'tm_brush_4', t: t + i * 0.05, dur: 0.7, at, offset: [0, y, 0], rot: [0, a, 0], scale: r, scaleTo: r * 1.12, alpha, sweep: 0.5, erodeFrom: 0.6, tone: i % 2 ? 'shadow' : 'body', tier: 1 }));
/** Nổ đĩa đất: vệt cọ bắn tỏa + loang xám + vết nứt mảnh mực/kim tuyến + mép giấy xé (như concept: bụi loang, đá vụn, nứt mảnh). */
const disc = ({ t = 0.04, at = 'target', offset = [0, 0.3, 0], size = 8, yaw = 20, lip = true } = {}) => [
  ...Array.from({ length: 8 }, (_, i) =>
    tline(i % 2 ? 3 : 1, { len: r2(size * 0.6), wid: i % 2 ? 1.1 : 1.7, t: t + i * 0.008, dur: 0.65, at, offset: [offset[0], offset[1] + 0.05, offset[2]], rot: [0, (i / 8) * 360 + yaw, 0], alpha: 0.88, sweep: 0.3, erodeFrom: 0.5, tone: i % 3 ? 'shadow' : 'body', tier: i < 5 ? 0 : 1 }),
  ),
  groundSprite('tm_crack_net', { t, dur: 1.4, at, offset, size: size * 0.8, alpha: 0.5, tone: 'shadow', yaw, erodeFrom: 0.5 }),
  groundSprite('tm_crack_net', { t: t + 0.01, dur: 1.4, at, offset: [offset[0], offset[1] + 0.08, offset[2]], size: size * 0.5, alpha: 0.4, tone: 'accent', yaw, erodeFrom: 0.55 }),
  ...(lip ? [groundSprite('tm_tear', { t: t + 0.02, dur: 1.3, at, offset: [offset[0], offset[1] + 0.04, offset[2]], size: size * 0.85, alpha: 0.5, tone: 'body', yaw: yaw + 40 })] : []),
  inkBloom({ t: t + 0.01, at, offset: [offset[0], 0.2, offset[2]], r: size * 0.4, alpha: 0.4 }),
];

const SPEC = {
  fx_basic_co_than: () => [
    across(2, { len: 2.4, wid: 2.4, tilt: -10, t: 0, dur: 0.26, at: 'target', sweep: 0.3, erodeFrom: 0.45, alpha: 0.95 }),
    coreFlash({ t: 0.03, offset: [0, 1.1, 0], scale: 1.1 }),
    splatter({ t: 0, offset: [0, 1, 0], n: 10, speed: 4, life: 0.35, size: 0.09 }),
  ],
  // Huyết Cụ Hộ (hộ 5 s): đá vỡ ôm quanh thân + loang xám + kim tuyến.
  skl_huyet_cu_ho: () => [
    ...swirl({ t: -0.1, r: 3.6, alpha: 0.7 }),
    standSprite('tm_poly', { t: 0, dur: 1.1, at: 'self', offset: [0, 1.4, 0.4], size: 4, alpha: 0.85, erodeFrom: 0.5, tone: 'accent' }),
    groundSprite('tm_tear', { t: 0.02, dur: 1, at: 'self', offset: [0, 0.3, 0], size: 4, alpha: 0.55 }),
    coreFlash({ t: 0.03, at: 'self', offset: [0, 1.3, 0], scale: 1.4 }),
    inkBloom({ t: 0.05, at: 'self', offset: [0, 0.2, 0], r: 1.5, alpha: 0.3 }),
    goldFleck({ t: 0.05, at: 'self', offset: [0, 0.5, 0], n: 8, speed: 2.5 }),
    inkBloom({ t: 0.25, at: 'self', offset: [0, 0.2, 0], r: 1.1, alpha: 0.2, dur: 0.9 }),
  ],
  // Thái Cổ Quyền (chiêu ký): quyền đá nện, nát đá, đĩa nứt nhỏ.
  skl_thai_co_quyen: () => [
    ...swirl({ t: -0.3, r: 3, alpha: 0.65 }),
    across(2, { len: 4.4, wid: 3.4, tilt: -10, t: -0.1, dur: 0.3, at: 'target', y: 1.3, sweep: 0.3, erodeFrom: 0.45, alpha: 0.97 }),
    coreFlash({ t: 0.03, offset: [0, 1, 0], scale: 1.9 }),
    ...disc({ t: 0.04, size: 5.8, lip: false }),
    splatter({ t: 0, offset: [0, 0.9, 0], n: 22, speed: 6 }),
    goldFleck({ t: 0.03, offset: [0, 1, 0], n: 10 }),
    inkBloom({ t: 0.28, r: 1.3, alpha: 0.2, dur: 0.8 }),
  ],
  // Cổ Thần Nhất Kích (ult): cung cọ nặng bổ xuống, quyền nện toác đĩa đất lớn: mép kim tuyến, vết toác, giấy xé, bụi cuộn.
  skl_co_than_nhat_kich: () => [
    ...swirl({ t: -0.4, r: 5.2 }),
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: -0.2, dur: 0.5, at: 'target', offset: [0, 1.5, -1.5], rot: [0, 0, 0], scale: 10, scaleTo: 11.5, alpha: 0.85, sweep: 0.45, erodeFrom: 0.55, tone: 'shadow' }),
    coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 3 }),
    ...disc({ t: 0.04, size: 11, yaw: 15 }),
    groundSprite('tm_cleft', { t: 0.05, dur: 1.4, size: 9, alpha: 0.9, tone: 'shadow', yaw: 25, offset: [0, 0.34, 0], erodeFrom: 0.5 }),
    groundSprite('tm_cleft_edge', { t: 0.07, dur: 1.4, size: 9, alpha: 0.98, tone: 'accent', yaw: 25, offset: [0, 0.42, 0], erodeFrom: 0.55 }),
    splatter({ t: 0, offset: [0, 1, 0], n: 40, speed: 8, life: 0.55, size: 0.1 }),
    goldFleck({ t: 0.03, offset: [0, 1.3, 0], n: 22, speed: 5, life: 0.8, size: 0.04 }),
    inkBloom({ t: 0.26, r: 2, alpha: 0.2, dur: 1 }),
  ],
  // Hóa Hình (tư thế 12 s, khe 0): bụi cuộn xoáy quanh người + đĩa nứt kim tuyến dưới chân; bóng Cổ Thần cũ giữ nguyên.
  skl_hoa_hinh: () => [
    ...swirl({ t: -0.3, r: 4.2, alpha: 0.75 }),
    groundSprite('tm_crack_net', { t: 0.02, dur: 1.8, at: 'self', offset: [0, 0.3, 0], size: 6.5, alpha: 0.5, tone: 'shadow', yaw: 20, erodeFrom: 0.5 }),
    groundSprite('tm_crack_net', { t: 0.03, dur: 1.8, at: 'self', offset: [0, 0.38, 0], size: 4.2, alpha: 0.4, tone: 'accent', yaw: 20, erodeFrom: 0.55 }),
    groundSprite('tm_tear', { t: 0.04, dur: 1.5, at: 'self', offset: [0, 0.34, 0], size: 6, alpha: 0.5, tone: 'body', yaw: 60 }),
    standSprite('tm_poly', { t: 0.1, dur: 1.4, at: 'self', offset: [0, 1.4, 0.4], size: 4.2, alpha: 0.7, erodeFrom: 0.5, tone: 'accent' }),
    coreFlash({ t: 0.03, at: 'self', offset: [0, 1.3, 0], scale: 2 }),
    inkBloom({ t: 0.05, at: 'self', offset: [0, 0.2, 0], r: 2.4, alpha: 0.3 }),
    goldFleck({ t: 0.05, at: 'self', offset: [0, 0.6, 0], n: 14, speed: 3.5, life: 0.8 }),
  ],
  // Hình Chấn (tư thế, AoE bán kính 6 làm choáng 0,5 s): quyền đá nện, đĩa nứt lan, bụi xoáy.
  skl_hinh_chan: () => [
    ...swirl({ t: -0.28, r: 3.4, alpha: 0.65 }),
    across(2, { len: 4, wid: 3, tilt: -10, t: -0.08, dur: 0.3, at: 'target', y: 1.3, sweep: 0.3, erodeFrom: 0.45, alpha: 0.96 }),
    coreFlash({ t: 0.03, offset: [0, 1, 0], scale: 1.8 }),
    ...disc({ t: 0.04, size: 7.5, lip: false }),
    splatter({ t: 0, offset: [0, 0.9, 0], n: 22, speed: 6 }),
    goldFleck({ t: 0.03, offset: [0, 1, 0], n: 10 }),
    inkBloom({ t: 0.28, r: 1.5, alpha: 0.2, dur: 0.8 }),
  ],
};

// Chiêu giữ nguyên sự kiện cũ (chỉ thêm lớp Thủy Mặc): bộ sinh chỉ xóa mesh do chính nó dựng (seed >= 1000).
const KEEP = new Set(['skl_hoa_hinh']);

const HEAD = {
  fx_basic_co_than: { trigger: 'fx', fxKind: '~basic_co_than' },
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(1000);
  const p = `packages/content/data/fx/${id}.json`;
  const t = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { skill: id, ...(HEAD[id] ?? {}), events: [] };
  // chạy lại an toàn: bỏ sự kiện do bộ sinh dựng lần trước (mesh seed >= 1000, hạt cũ)
  if (KEEP.has(id)) t.events = t.events.filter((e) => !(e.type === 'mesh' && (e.seed ?? 0) >= 1000) && !(e.type === 'particles' && (e.grav === 9 || e.grav === 1.5)));
  else t.events = t.events.filter(
    (e) =>
      e.type !== 'mesh' &&
      !(e.type === 'decal' && ['crack', 'scorch', 'rune'].includes(e.tex)) &&
      !(e.type === 'particles' && e.tier === 1 && ((e.tone === 'rim' && e.kind === 'spark') || (e.kind === 'dust' && e.grav === 9) || (e.kind === 'spark' && e.grav === 1.5))),
  );
  t.palette = 'co_than_quyet';
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện mới`);
}
