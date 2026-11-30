#!/usr/bin/env node
// VFX Thủy Mặc — PILOT Kiếm tu (kế hoạch 30/11, người dùng duyệt): 6 hiệu ứng dựng từ recipes-thuymac.mjs (nét cọ + loang + vẩy + kim tuyến + lõi ngà), không sprite Codex.
//   fx_basic_kiem_tu (đòn thường), skl_kiem_khi_tram (khe 3), skl_phi_kiem_truy_hon (khe 2), skl_hoanh_kiem_pha_mach (khe 0), skl_thien_kiem_vu (khe 1), skl_van_kiem_quy_tong (ult).
// Chạy lại an toàn: bỏ mesh, decal rune, scorch alpha 0,78, hạt do recipes sinh (dust grav 9 / spark grav 1,5 / spark rim tier 1), giữ âm thanh/rung/hitstop/chớp/vignette/camera/decal crack ink.
// Dùng: node tools/vfx-forge/kiem-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, brushTriplet, coreFlash, goldFleck, groundSprite, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5; // BRUSH_WIDTH (render/vfx/brush.ts): bề rộng dải / chiều dài ở scale 1
const r2 = (x) => Math.round(x * 100) / 100;
/** Nét thẳng dài `len` m, rộng `wid` m (scale không đều: x = rộng, z = dài). */
const line = ({ len, wid, ...o }) => brushStroke({ scale: [r2(wid / BW), 1, len], ...o });
const lineUnder = ({ len, wid, ...o }) => brushStroke({ tone: 'shadow', alpha: 0.7, ragged: 0.8, sweep: 0.34, erodeFrom: 0.4, ...o, scale: [r2((wid * 0.55) / BW), 1, r2(len * 0.96)] });

/** Nét thẳng có vân cọ vẽ tay (`tm_brush_N`, 1–8); `rev`: đầu nặng ở mũi tiến (đạn bay). */
const tline = (tex, o) => line({ sprite: `tm_brush_${tex}`, ...o });

const SPEC = {
  // Đòn thường: một nhát cọ ngang qua mục tiêu + chấm mực, nhẹ (auto-battle bắn liên tục).
  fx_basic_kiem_tu: () => [
    tline(1, { len: 2.8, wid: 0.9, t: 0, dur: 0.24, at: 'target', offset: [0, 1.3, -1.4], rot: [0, 0, -18], sweep: 0.3, erodeFrom: 0.45, alpha: 0.95 }),
    coreFlash({ t: 0.03, offset: [0, 1.3, 0], scale: 0.9 }),
    splatter({ t: 0, offset: [0, 1.2, 0], n: 6, speed: 3.5, life: 0.3, size: 0.07 }),
  ],
  // Kiếm Khí Trảm: nhát cung lớn đầu nặng đuôi khô quét tới mục tiêu.
  skl_kiem_khi_tram: () =>
    brushTriplet({ tex: 'tm_brush_2', arc: true, at: 'ahead', offset: [0, 0.35, 0.5], rot: [0, 0, -28], scale: 7, scaleTo: 9.5, move: { to: 'target', ahead: 9, ease: 'out' }, hit: { at: 'target', offset: [0, 1.4, 0] } }),
  // Phi Kiếm Truy Hồn: nét cọ mảnh đầu giọt mực lao tới mục tiêu rồi vòng về bằng cung khô.
  skl_phi_kiem_truy_hon: () => [
    tline(6, { rev: true, len: 5, wid: 1.1, t: -0.1, dur: 0.3, at: 'self', offset: [0, 1.4, 0.8], sweep: 0.5, erodeFrom: 0.55, alpha: 0.95, move: { to: 'target', ease: 'in', offset: [0, 0.8, -3.5] } }),
    coreFlash({ t: 0.03, offset: [0, 0.9, 0], scale: 1.1 }),
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: 0.16, dur: 0.5, at: 'target', offset: [0, 0.9, 0], rot: [0, 160, 0], scale: 4, alpha: 0.7, sweep: 0.5, erodeFrom: 0.2, tier: 1 }),
    standSprite('tm_splat', { t: 0, dur: 0.5, offset: [0, 1.1, 0], size: 2.6, alpha: 0.9, erodeFrom: 0.3 }),
    goldFleck({ offset: [0, 1.1, 0], n: 6 }),
    inkBloom({ t: 0.16, r: 1.3, alpha: 0.6 }),
  ],
  // Hoành Kiếm Phá Mạch: nhát ngang rất rộng (hai vân cọ song song) quét qua cả bầy + loang dài.
  skl_hoanh_kiem_pha_mach: () => [
    ...brushTriplet({ tex: 'tm_brush_5', arc: true, at: 'ahead', offset: [0, 0.4, 2], rot: [0, 0, -6], scale: 10, scaleTo: 13, hit: { at: 'ahead', offset: [0, 1.2, 6] } }),
    tline(1, { len: 12, wid: 1.4, t: 0.02, dur: 0.4, at: 'ahead', offset: [0, 0.6, 1], sweep: 0.4, erodeFrom: 0.4, alpha: 0.65, tier: 1, move: { to: 'ahead', ahead: 12, ease: 'out' } }),
    inkBloom({ t: 0.16, at: 'ahead', offset: [0, 0.05, 6], r: 3.2, alpha: 0.6 }),
  ],
  // Thiên Kiếm Vũ: mưa nét cọ rơi cả vùng (đầu giọt mực hướng xuống); mỗi nét một chấm loang.
  skl_thien_kiem_vu: () => {
    const ev = [inkBloom({ t: -0.3, at: 'area', offset: [0, 0.05, 0], r: 0.12, alpha: 0.3, fit: 'area' }), coreFlash({ t: 0.35, at: 'area', offset: [0, 1.2, 0], scale: 2.2 })];
    const spots = [[0, 0], [0.5, 0.3], [-0.45, 0.35], [0.25, -0.5], [-0.3, -0.45], [0.7, -0.15], [-0.7, 0.05]];
    spots.forEach(([x, z], i) => {
      const t = 0.1 + i * 0.07;
      ev.push(
        standSprite('tm_sword', { t, dur: 0.34, at: 'area', offset: [x * 5, 11, z * 5], size: 5.2, alpha: 0.95, erodeFrom: 0.75, tone: i % 2 ? 'body' : 'shadow', move: { to: 'area', ease: 'in', offset: [x * 5, 2.7, z * 5] } }),
        inkBloom({ t: t + 0.26, at: 'area', offset: [x * 5, 0.05, z * 5], r: 0.55, alpha: 0.6 }),
      );
    });
    ev.push(splatter({ t: 0.4, at: 'area', offset: [0, 0.6, 0], n: 28, speed: 6 }), goldFleck({ t: 0.4, at: 'area', offset: [0, 1.2, 0], n: 14, speed: 4 }));
    return ev;
  },
  // Vạn Kiếm Quy Tông (ult): vòng phi kiếm đầu giọt mực xoáy hội tụ về tâm (như concept), một thanh kiếm mực giáng xuống, đất nứt giấy xé + loang.
  skl_van_kiem_quy_tong: () => {
    const ev = [inkBloom({ t: -0.55, at: 'area', offset: [0, 0.05, 0], r: 1.4, alpha: 0.35 })];
    const N = 12;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const R = 7.5 + (i % 2) * 1.5;
      const tex = i % 3 === 0 ? 4 : 2;
      ev.push(
        brushStroke({ arc: true, sprite: `tm_brush_${tex}`, rev: true, t: r2(-0.5 + i * 0.03), dur: 0.5, at: 'area', rot: [0, r2((a * 180) / Math.PI + 90), 0], offset: [r2(Math.sin(a) * R), 1.2, r2(Math.cos(a) * R)], scale: 4.6, sweep: 0.6, erodeFrom: 0.6, alpha: 0.85, tone: i % 4 === 0 ? 'shadow' : 'body', tier: i < 8 ? 0 : 1, move: { to: 'area', ease: 'in', offset: [r2(Math.sin(a + 0.9) * 0.8), 1.2, r2(Math.cos(a + 0.9) * 0.8)] } }),
      );
    }
    ev.push(
      standSprite('tm_sword', { t: -0.4, dur: 0.42, at: 'area', offset: [0, 10, 0], size: 7, alpha: 0.98, erodeFrom: 0.97, tone: 'body', move: { to: 'area', ease: 'in', offset: [0, 3.6, 0] } }),
      standSprite('tm_sword', { t: 0.02, dur: 0.9, at: 'area', offset: [0, 3.6, 0], size: 7, alpha: 0.98, erodeFrom: 0.5, tone: 'body' }),
      coreFlash({ t: 0.03, at: 'area', offset: [0, 1.5, 0], scale: 3 }),
      groundSprite('tm_tear', { t: 0.04, dur: 1, at: 'area', size: 9, alpha: 0.9, yaw: 20 }),
      groundSprite('tm_tear', { t: 0.06, dur: 1, at: 'area', size: 5.5, alpha: 0.8, yaw: 130 }),
      inkBloom({ t: 0.05, at: 'area', offset: [0, 0.05, 0], r: 3.4, alpha: 0.7 }),
      inkBloom({ t: 0.22, at: 'area', offset: [0, 0.05, 0], r: 2.4, alpha: 0.45, dur: 1 }),
      standSprite('tm_splat', { t: 0, dur: 0.6, at: 'area', offset: [0, 1.4, 0], size: 7, alpha: 0.9 }),
      splatter({ t: 0, at: 'area', offset: [0, 1, 0], n: 36, speed: 8, life: 0.5, size: 0.08 }),
      goldFleck({ t: 0.02, at: 'area', offset: [0, 1.5, 0], n: 18, speed: 5, life: 0.7, size: 0.035 }),
    );
    return ev;
  },
};

/** Hình riêng của biến thức (tín hiệu thị giác của lựa chọn build): thay phần mesh cũ của từng biến thức. */
const VARIANTS = {
  skl_hoanh_kiem_pha_mach: () => ({
    long: [tline(1, { len: 17, wid: 1.6, t: 0.15, dur: 0.5, at: 'ahead', offset: [0, 0.7, 1], sweep: 0.4, erodeFrom: 0.35, alpha: 0.7, tier: 1, move: { to: 'ahead', ahead: 16, ease: 'out' } })],
    twin: [tline(3, { len: 8, wid: 1.2, t: 0.02, dur: 0.34, at: 'ahead', offset: [0, 0.9, 1], rot: [0, 18, 0], sweep: 0.4, erodeFrom: 0.4, alpha: 0.7, tier: 1, move: { to: 'ahead', offset: [0, 0.9, 11], ease: 'out' } })],
  }),
  skl_phi_kiem_truy_hon: () => ({
    deep: [tline(6, { rev: true, len: 5.5, wid: 1.2, t: 0.05, dur: 0.3, at: 'target', rot: [90, 0, 0], offset: [0, 6, 0], sweep: 0.1, erodeFrom: 0.7, alpha: 0.95, move: { to: 'target', ease: 'in', offset: [0, 2.2, 0] } })],
    spread: [
      tline(6, { rev: true, len: 3.6, wid: 0.9, t: 0.1, dur: 0.3, at: 'target', rot: [0, 40, 0], offset: [0, 1, 0], sweep: 0.5, erodeFrom: 0.5, alpha: 0.85, move: { to: 'target', ease: 'out', offset: [2.6, 1, 1.2] } }),
      tline(6, { rev: true, len: 3.6, wid: 0.9, t: 0.1, dur: 0.3, at: 'target', rot: [0, -40, 0], offset: [0, 1, 0], sweep: 0.5, erodeFrom: 0.5, alpha: 0.85, move: { to: 'target', ease: 'out', offset: [-2.4, 1, 1.8] } }),
    ],
  }),
  skl_thien_kiem_vu: () => ({
    wide: [inkBloom({ t: 0.2, dur: 0.8, at: 'area', offset: [0, 0.05, 0], r: 0.4, alpha: 0.4, fit: 'area' })],
    focus: [standSprite('tm_sword', { t: 0.2, dur: 0.6, at: 'area', offset: [0, 7, 0], size: 10, alpha: 0.95, erodeFrom: 0.6, tone: 'shadow', move: { to: 'area', ease: 'in', offset: [0, 4.5, 0] } }), coreFlash({ t: 0.6, at: 'area', offset: [0, 1.2, 0], scale: 2 })],
  }),
};

/** Chỉnh decal giữ lại từ timeline cũ (vết nứt/vết cháy cỡ vùng): trên giấy sáng chúng phủ quá nhiều, thu nhỏ cho đủ ngân sách phủ. Idempotent (đặt về giá trị cố định). */
const FIX = {};
const HEAD = { fx_basic_kiem_tu: { trigger: 'fx', fxKind: '~basic_kiem_tu', palette: 'lac_kiem_quyet' } };

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(1000);
  const p = `packages/content/data/fx/${id}.json`;
  const t = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { skill: id, ...(HEAD[id] ?? {}), events: [] };
  t.events = t.events.filter(
    (e) =>
      e.type !== 'mesh' &&
      !(e.type === 'decal' && (e.tex === 'crack' || e.tex === 'scorch')) &&
      !(e.type === 'decal' && e.tex === 'rune') &&
      !(e.type === 'decal' && e.tex === 'scorch' && e.alpha === 0.78) &&
      !(e.type === 'particles' && e.tier === 1 && ((e.tone === 'rim' && e.kind === 'spark') || (e.kind === 'dust' && e.grav === 9) || (e.kind === 'spark' && e.grav === 1.5))),
  );
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  FIX[id]?.(t);
  // Biến thể cũ (sprite) bỏ phần hình: nhát chính đã thay toàn bộ.
  if (t.variants) {
    const v = VARIANTS[id]?.() ?? {};
    for (const k of Object.keys(t.variants)) t.variants[k] = [...t.variants[k].filter((e) => e.type !== 'mesh'), ...(v[k] ?? [])];
  }
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện mới`);
}
