#!/usr/bin/env node
// VFX Thủy Mặc — HỌ TẦM XA (30/11): Lôi tu, Đan sư, Hồn tu, Cổ tu, Cấm chế sư. Dựng từ recipes-thuymac.mjs như pilot Kiếm tu (kiem-thuymac.mjs).
// Ngôn ngữ tầm xa: cue niệm ≤ 0,3 s ở tay (nét mảnh tụ vào) → ĐẠN (đầu nặng + đuôi mực khô, bay từ tay tới mục tiêu) → điểm trúng nhẹ (loang + vẩy nhỏ + lõi ngà);
//   vùng = loang/ấn dưới đất; triệu hồi = bóng mực. Đỏ/cam không dùng; màu nguyên tố do bảng hướng tu (vfxPalette) tô lại.
// Dùng: node tools/vfx-forge/tam-xa-thuymac.mjs [id...]   (không đối số = mọi chiêu của mọi hướng đã có công thức)
import fs from 'node:fs';
import { brushStroke, coreFlash, goldFleck, groundSprite, inkBloom, inkUnder, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5;
const r2 = (x) => Math.round(x * 100) / 100;
const line = ({ len, wid, ...o }) => brushStroke({ scale: [r2(wid / BW), 1, len], ...o });
const tline = (tex, o) => line({ sprite: `tm_brush_${tex}`, ...o });

/** Cue niệm ở tay/pháp khí: hạt mảnh tụ vào ≤ 0,3 s + nét cọ mảnh cuộn (báo trước). */
const cast = ({ t = -0.3, n = 10, off = [0, 1.4, 0.7], tone = 'body' } = {}) => [
  { type: 'particles', kind: 'spark', t, n, speed: 2.2, spread: 1, life: 0.28, size: 0.04, at: 'self', offset: off, tone, inward: true, tier: 1 },
  tline(6, { rev: false, len: 1.6, wid: 0.5, t, dur: 0.3, at: 'self', offset: off, rot: [0, 0, 20], sweep: 0.9, erodeFrom: 0.5, alpha: 0.4, tier: 1 }),
];

/** Đạn: nét cọ đầu nặng ở mũi, bay từ tay tới mục tiêu (+ nét mực nền dưới). `rot` lệch hướng để ghép zigzag. */
const bolt = ({ tex = 6, len = 5, wid = 1, t = 0, dur = 0.3, off = [0, 1.4, 0.8], to = null, rot = [0, 0, 0], tone = 'body', alpha = 0.95, tier = 0, at = 'self', toAt = 'target' } = {}) => [
  // sprite quay mặt camera, tranh nét cọ chạy dọc hướng bay (đầu nặng ở mũi): đọc rõ ở camera chéo (dải phẳng nằm đất bị nhìn mép)
  { ...standSprite(`tm_brush_${tex}`, { t, dur: r2(dur * 1.5), at, offset: off, size: r2(len * 1.5), sizeTo: r2(len * 1.5), alpha, erodeFrom: 0.7, tone, align: 'aim', move: { to: toAt, ease: 'in', offset: to ?? [0, 1.2, r2(0.3 - len * 0.75)] } }), rot: [0, 0, 180 + (rot[1] || 0) * 0.5], tier },
];

/** Sét zigzag: chuỗi đoạn cọ gấp khúc lần lượt lao tới mục tiêu (mỗi đoạn lệch hướng một góc). */
const zig = ({ segs = 4, angle = 32, t = 0, step = 0.05, len = 3, wid = 1.5, ...o } = {}) =>
  Array.from({ length: segs }, (_, i) => bolt({ ...o, tex: i % 2 ? 4 : 6, len, wid: r2(wid * (1 - i * 0.08)), t: r2(t + i * step), dur: 0.26, rot: [0, (i % 2 ? 1 : -1) * angle, 0], tone: i % 2 ? 'body' : 'shadow', tier: i < 2 ? 0 : 1 })).flat();

/** Sét giáng từ trời xuống một điểm của vùng/mục tiêu. */
const sky = ({ t = 0, at = 'target', x = 0, z = 0, h = 10, tex = 6, len = 5.5, wid = 1.1, tone = 'body', fall = 0.3 } = {}) => [
  { ...standSprite(`tm_brush_${tex}`, { t, dur: fall, at, offset: [x, h, z], size: len * 1.1, alpha: 0.75, erodeFrom: 0.8, tone, move: { to: at, ease: 'in', offset: [x, 2.6, z] } }), rot: [0, 0, 90] },
  coreFlash({ t: r2(t + fall * 0.9), at, offset: [x, 1.2, z], scale: 0.45 }),
  inkBloom({ t: r2(t + fall * 0.9), at, offset: [x, 0.05, z], r: 0.55, alpha: 0.4 }),
];

const spots = [[0, 0], [0.5, 0.3], [-0.45, 0.35], [0.25, -0.5], [-0.3, -0.45], [0.7, -0.15], [-0.7, 0.05], [0.1, 0.75], [-0.1, -0.8]];
const rain = (n, R, t0, step, o = {}) => spots.slice(0, n).flatMap(([x, z], i) => sky({ at: 'area', x: r2(x * R), z: r2(z * R), t: r2(t0 + i * step), tone: i % 2 ? 'body' : 'shadow', ...o }));
const hit = (o = {}) => [coreFlash({ offset: [0, 1.3, 0], ...o }), splatter({ n: 8, speed: 3, life: 0.3, size: 0.07 }), goldFleck({ n: 4 })];


/** Vòng cọ khép kín ôm thân (khiên/hộ thể): các cung 120° nối nhau quanh `self`. */
const ring = ({ r = 1.5, t = 0, n = 2, alpha = 0.85 } = {}) =>
  Array.from({ length: n * 2 }, (_, i) => brushStroke({ arc: true, sprite: `tm_brush_${i % 2 ? 4 : 2}`, t: r2(t + i * 0.03), dur: 0.7, at: 'self', offset: [0, 0.7 + (i >> 1) * 0.3, 0], rot: [0, i * 180 + (i >> 1) * 40, 0], scale: r2(r * 2.1), alpha, sweep: 0.7, erodeFrom: 0.55, tone: i % 2 ? 'shadow' : 'body', tier: i < 2 ? 0 : 1 }));

/** Lá bay lên (hạt petal tông thân). */
const leaves = ({ t = 0, at = 'self', n = 10 } = {}) => ({ type: 'particles', kind: 'petal', t, n, speed: 2.4, spread: 1, life: 0.9, size: 0.09, at, offset: [0, 0.8, 0], tone: 'body', grav: -0.6, tier: 1 });

/** Đài sen: 5 nét cung rộng xòe như cánh lá quanh `self` (hồi sinh). */
const lotus = () => Array.from({ length: 5 }, (_, i) => brushStroke({ arc: true, sprite: `tm_brush_${[2, 4, 5][i % 3]}`, t: r2(i * 0.04), dur: 0.9, at: 'self', offset: [0, 0.5, 0], rot: [0, i * 72, 0], scale: 4.4, scaleTo: 5.2, alpha: 0.6, sweep: 0.5, erodeFrom: 0.5, tone: i % 2 ? 'shadow' : 'body', tier: i < 3 ? 0 : 1 }));

/** Timeline kéo dài (stage giữ tới hết thời gian chiêu): tư thế `fx_stance_<hướng>`, trận `fx_formation_<id>` (+`_tick`), hiện thân `fx_summon_<id>` (bóng mực quanh chủ). */
const HELD = {};
const stanceRing = (r) => ring({ r, t: 0, n: 1, alpha: 0.55 }).map((e) => ({ ...e, dur: 3.6, erodeFrom: 0.8, tier: 1 }));
for (const [path, r] of [['hon_tu', 1.3], ['co_tu', 1.3], ['cam_che_su', 1.5]]) {
  HELD[`fx_stance_${path}`] = () => [inkBloom({ t: 0, at: 'self', offset: [0, 0.3, 0], r: r + 0.4, alpha: 0.3, dur: 3.6 }), ...stanceRing(r), goldFleck({ t: 0.5, at: 'self', offset: [0, 1.2, 0], n: 4, speed: 1.2 })];
}
for (const [id, r] of [['khon_tran', 5], ['mau_don_cam', 9]]) {
  HELD[`fx_formation_${id}`] = () => [groundSprite('tm_tear', { t: 0, dur: 3.8, size: r * 1.6, alpha: 0.45, yaw: 20 }), inkBloom({ t: 0, r: r * 0.5, alpha: 0.28, dur: 3.8, offset: [0, 0.3, 0] }), goldFleck({ t: 0.6, n: 8, speed: 2.5, offset: [0, 0.4, 0] })];
  HELD[`fx_formation_${id}_tick`] = () => [inkBloom({ t: 0, r: r * 0.28, alpha: 0.3, dur: 0.6 }), coreFlash({ t: 0.05, offset: [0, 0.8, 0], scale: 0.9 }), goldFleck({ t: 0.05, n: 5, speed: 2.5, offset: [0, 0.6, 0] })];
}
for (const id of ['tat_dau_thanh_binh', 'hoa_co_vuong', 'co_trieu']) {
  HELD[`fx_summon_${id}`] = () => [standSprite('tm_splat', { t: 0, dur: 3.6, at: 'self', offset: [0, 1, 0], size: 2, alpha: 0.8, erodeFrom: 0.85, tone: 'shadow' }), inkBloom({ t: 0, at: 'self', offset: [0, 0.3, 0], r: 0.9, alpha: 0.3, dur: 3.6 }), splatter({ t: 0.3, at: 'self', offset: [0, 0.6, 0], n: 5, speed: 1.5, life: 0.5, size: 0.05 })];
}

/** Bầy trùng/hạt nhỏ bắn theo hướng tiến (spread 0) hoặc tỏa (spread 1): hạt mực mịn, không trọng lực. */
const swarm = ({ t = 0, at = 'self', offset = [0, 1.3, 0.8], n = 36, speed = 10, spread = 0.12, life = 0.32 } = {}) => ({ type: 'particles', kind: 'dust', t, n, speed, spread, life, size: 0.075, at, offset, tone: 'shadow', tier: 1 });
/** Triện văn dưới đất bằng NÉT (decal rune_*, kiểu mực): trận đồ của Cấm chế sư/Đan sư. */
const rune = ({ tex = 'rune', r = 4, t = 0, dur = 1.6, at = 'self', offset = [0, 0, 0], tone = 'body', alpha = 0.5, grow = 0.25 } = {}) => ({ type: 'decal', tex, ink: true, t, at, offset, r, grow, dur, tone, alpha, tier: 0 });
/** Hồn binh bóng mực đứng (hình soul_soldier, tông bóng). */
const soldier = ({ t = 0, k = 0, scale = 1.8, dur = 1.1 } = {}) => ({ type: 'mesh', shape: 'soul_soldier', t, dur, at: 'self', offset: [k * 1.7, 0, 1.3], scale, sweep: 0.5, erodeFrom: 0.6, ragged: 0.5, tone: 'shadow', alpha: 0.72, tier: 0, seed: 1900 + k });

const SPEC = {
  // (Lôi tu do loi-thuymac.mjs của -350 làm, đã đăng ở P1b — không dựng lại ở đây)
  // ===== ĐAN SƯ (lục + vàng-kim, hỗ trợ: hồi/khiên bằng loang lục + vòng cọ ôm thân; lửa vàng không cam) =====
  fx_basic_dan_su: () => [...bolt({ tex: 3, len: 2.2, wid: 0.5, t: 0, dur: 0.22, off: [0, 1.3, 0.8], to: [0, 1.2, -0.4] }), coreFlash({ t: 0.12, offset: [0, 1.3, 0], scale: 0.7 }), goldFleck({ t: 0.12, n: 4 }), inkBloom({ t: 0.12, r: 0.6, alpha: 0.28 })],
  // Ngưng Đan Hộ Thể: vòng cọ khép kín ôm thân + loang lục dưới chân + kim tuyến (khiên).
  skl_ngung_dan_ho_the: () => [...cast({ t: -0.25, n: 8, off: [0, 1.2, 0.5] }), ...ring({ r: 1.5, t: 0, n: 2 }), inkBloom({ t: 0.05, at: 'self', offset: [0, 0.3, 0], r: 1.7, alpha: 0.3 }), inkBloom({ t: 0.2, at: 'self', offset: [0, 0.3, 0], r: 1.3, alpha: 0.25, dur: 1 }), goldFleck({ at: 'self', offset: [0, 1.2, 0], n: 8, speed: 2.2 })],
  // Hồi Xuân Quyết (hồi dần): loang lục nở dưới thân + lá bay lên (hạt petal), nhịp nhẹ.
  skl_hoi_xuan_quyet: () => [...cast({ t: -0.2, n: 6, off: [0, 1.2, 0.5] }), inkBloom({ t: 0, at: 'self', offset: [0, 0.3, 0], r: 1.8, alpha: 0.4, dur: 1.1 }), leaves({ at: 'self', n: 10 }), ...ring({ r: 1.1, t: 0.08, n: 1, alpha: 0.6 }), inkBloom({ t: 0.2, at: 'self', offset: [0, 0.3, 0], r: 1.3, alpha: 0.25, dur: 1 })],
  // Đan Hỏa Phong Trận: trận đồ vàng-kim dưới đất (vòng giấy xé + loang), dựng → phát.
  skl_dan_hoa_phong_tran: () => [...cast({ n: 10, off: [0, 1.3, 0.6] }), groundSprite('tm_tear', { t: -0.1, dur: 1.1, at: 'area', size: 5.2, alpha: 0.5, yaw: 15, fit: 'area' }), inkBloom({ t: 0, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.35, fit: 'area', dur: 1.1 }), coreFlash({ t: 0.25, at: 'area', offset: [0, 1.2, 0], scale: 1.8 }), goldFleck({ t: 0.25, at: 'area', offset: [0, 1.2, 0], n: 14, speed: 4 }), splatter({ t: 0.25, at: 'area', offset: [0, 0.6, 0], n: 14, speed: 4 })],
  // Đan Hỏa Vũ: mưa đạn lửa vàng-kim (đầu giọt mực rơi xuống vùng) + loang nhỏ mỗi điểm.
  skl_dan_hoa_vu: () => [...cast({ n: 10, off: [0, 2, 0.4] }), inkBloom({ t: -0.2, at: 'area', offset: [0, 0.3, 0], r: 0.25, alpha: 0.25, fit: 'area' }), ...rain(7, 5, 0.05, 0.07, { tex: 3, len: 2.6, wid: 0.7, h: 9 }), goldFleck({ t: 0.45, at: 'area', offset: [0, 1.2, 0], n: 14, speed: 4 })],
  // Hồi Thiên Đan Lộ (hồi sinh): đài sen lá lục nở (5 nét cung), quầng vàng-kim, loang lớn nhạt.
  skl_hoi_thien_dan_lo: () => [...cast({ t: -0.3, n: 12, off: [0, 1.3, 0.6] }), ...lotus(), inkBloom({ t: 0.05, at: 'self', offset: [0, 0.3, 0], r: 2.6, alpha: 0.35, dur: 1.2 }), coreFlash({ t: 0.2, at: 'self', offset: [0, 2.6, 0], scale: 1.6 }), goldFleck({ t: 0.2, at: 'self', offset: [0, 2.2, 0], n: 18, speed: 4 }), leaves({ at: 'self', n: 14 })],

  // ===== HỒN TU (xám lục u): đạn hồn, hồn trào, hồn binh bóng mực =====
  fx_basic_hon_tu: () => [...bolt({ tex: 3, len: 2.2, wid: 0.5, t: 0, dur: 0.22, off: [0, 1.3, 0.8], to: [0, 1.2, -0.4] }), coreFlash({ t: 0.12, offset: [0, 1.3, 0], scale: 0.6 }), splatter({ t: 0.12, n: 5, speed: 2.5, size: 0.06 })],
  // Phệ Hồn: đạn hồn nặng, đuôi khô, kéo vệt hồn về chủ (cung ngược khô) + loang xám.
  skl_phe_hon: () => [...cast(), ...bolt({ tex: 6, len: 4.4, wid: 1.8, t: 0, dur: 0.34, to: [0, 1.2, -0.4] }), ...hit({ t: 0.26 }), brushStroke({ arc: true, sprite: 'tm_brush_4', t: 0.28, dur: 0.5, at: 'target', offset: [0, 0.9, 0], rot: [0, 160, 0], scale: 3.4, alpha: 0.6, sweep: 0.5, erodeFrom: 0.2, tier: 1 }), inkBloom({ t: 0.28, r: 1.3, alpha: 0.38 })],
  // Hoàng Tuyền Đạn: loang xám lục nở trên vùng, hồn đạn rơi vào tâm.
  skl_hoang_tuyen_dan: () => [...cast({ n: 10 }), inkBloom({ t: -0.1, at: 'area', offset: [0, 0.3, 0], r: 0.32, alpha: 0.4, fit: 'area', dur: 1.2 }), ...rain(3, 3, 0.1, 0.1, { tex: 3, len: 3.6, wid: 1.2, h: 8 }), splatter({ t: 0.3, at: 'area', offset: [0, 0.6, 0], n: 18, speed: 5 })],
  // Âm Phong: gió âm cuộn qua vùng (hai nét cung quét ngang) + loang xám.
  skl_am_phong: () => [...cast({ n: 8 }), inkBloom({ t: 0, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.35, fit: 'area', dur: 1.2 }), brushStroke({ arc: true, sprite: 'tm_brush_5', t: 0, dur: 0.6, at: 'area', offset: [0, 0.8, -2], rot: [0, 0, -8], scale: 9, scaleTo: 11, alpha: 0.7, sweep: 0.6, erodeFrom: 0.4, tier: 0 }), brushStroke({ arc: true, sprite: 'tm_brush_7', t: 0.1, dur: 0.6, at: 'area', offset: [0, 1.2, 2], rot: [0, 180, 8], scale: 8, scaleTo: 10, alpha: 0.6, sweep: 0.6, erodeFrom: 0.4, tone: 'shadow', tier: 1 }), splatter({ t: 0.2, at: 'area', offset: [0, 0.6, 0], n: 16, speed: 4 })],
  // Tát Đậu Thành Binh (ult): ấn hồn giấy xé dưới chân, ba hồn binh bóng mực trào lên, loang lớn nhạt (hồn binh quanh chủ do fx_summon_<id>).
  skl_tat_dau_thanh_binh: () => [...cast({ t: -0.3, n: 14, off: [0, 1.4, 0.6] }), inkBloom({ t: -0.1, at: 'self', offset: [0, 0.3, 0], r: 2.2, alpha: 0.35, dur: 1.2 }), groundSprite('tm_tear', { t: 0, dur: 1, at: 'self', size: 4.4, alpha: 0.5, yaw: 40 }), ...[-1, 0, 1].map((k) => standSprite('tm_splat', { t: r2(0.1 + k * 0.05), dur: 0.7, at: 'self', offset: [k * 1.6, 1.3, 1.2], size: 2.2, alpha: 0.85, erodeFrom: 0.45, tone: 'shadow' })), coreFlash({ t: 0.1, at: 'self', offset: [0, 1.6, 1], scale: 1.8 }), splatter({ t: 0.05, at: 'self', offset: [0, 0.8, 1], n: 24, speed: 5 }), goldFleck({ t: 0.1, at: 'self', offset: [0, 1.5, 1], n: 10, speed: 3 })],

  // ===== CỔ TU (lục độc): cổ trùng bắn, bầy cổ, cổ vương =====
  fx_basic_co_tu: () => [...bolt({ tex: 3, len: 2, wid: 0.45, t: 0, dur: 0.22, off: [0, 1.3, 0.8], to: [0, 1.2, -0.4] }), coreFlash({ t: 0.12, offset: [0, 1.3, 0], scale: 0.6 }), splatter({ t: 0.12, n: 7, speed: 2.5, size: 0.06 })],
  // Thả Cổ: cổ trùng đạn lục độc đầu tròn đuôi khô bay tới, nổ vẩy độc + loang lục.
  skl_tha_co: () => [...cast(), ...bolt({ tex: 3, len: 4.2, wid: 1, t: 0, dur: 0.3, to: [0, 1.2, -0.4] }), ...hit({ t: 0.26 }), inkBloom({ t: 0.28, r: 1.4, alpha: 0.4 })],
  // Cổ Bão: bầy cổ tỏa trên vùng, nhiều nét cọ ngắn xoáy vào tâm + loang độc.
  skl_co_bao: () => [...cast({ n: 12 }), inkBloom({ t: 0, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.38, fit: 'area', dur: 1.2 }), ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return brushStroke({ arc: true, sprite: `tm_brush_${i % 2 ? 4 : 2}`, rev: true, t: r2(i * 0.04), dur: 0.5, at: 'area', rot: [0, r2((a * 180) / Math.PI + 90), 0], offset: [r2(Math.sin(a) * 5.5), 0.9, r2(Math.cos(a) * 5.5)], scale: 3.2, alpha: 0.8, sweep: 0.6, erodeFrom: 0.5, tone: i % 3 === 0 ? 'shadow' : 'body', tier: i < 5 ? 0 : 1, move: { to: 'area', ease: 'in', offset: [r2(Math.sin(a + 0.8) * 0.6), 0.9, r2(Math.cos(a + 0.8) * 0.6)] } }); }), splatter({ t: 0.3, at: 'area', offset: [0, 0.6, 0], n: 22, speed: 5 })],
  // Hóa Cổ Vương / Cổ Triều: nhát thi triển (bùn độc trào + bóng cổ); hiện thân quanh chủ do fx_summon_*.
  skl_hoa_co_vuong: () => [...cast({ n: 12 }), inkBloom({ t: 0, at: 'self', offset: [0, 0.3, 1.4], r: 2, alpha: 0.4, dur: 1.1 }), standSprite('tm_splat', { t: 0.08, dur: 0.7, at: 'self', offset: [0, 1.4, 1.6], size: 2.8, alpha: 0.85, erodeFrom: 0.45, tone: 'shadow' }), coreFlash({ t: 0.1, at: 'self', offset: [0, 1.4, 1.4], scale: 1.2 }), splatter({ t: 0.08, at: 'self', offset: [0, 0.8, 1.4], n: 16, speed: 4 })],
  skl_co_trieu: () => [...cast({ t: -0.3, n: 14 }), inkBloom({ t: -0.1, at: 'self', offset: [0, 0.3, 0], r: 2.4, alpha: 0.38, dur: 1.2 }), groundSprite('tm_tear', { t: 0, dur: 1, at: 'self', size: 4.6, alpha: 0.5, yaw: 70 }), ...[-1.5, -0.5, 0.5, 1.5].map((k, i) => standSprite('tm_splat', { t: r2(0.06 + i * 0.04), dur: 0.7, at: 'self', offset: [k * 1.4, 1.2, 1.4], size: 1.9, alpha: 0.85, erodeFrom: 0.45, tone: 'shadow' })), coreFlash({ t: 0.1, at: 'self', offset: [0, 1.5, 1], scale: 1.8 }), splatter({ t: 0.05, at: 'self', offset: [0, 0.8, 1], n: 26, speed: 5 }), goldFleck({ t: 0.1, at: 'self', offset: [0, 1.5, 1], n: 8, speed: 3 })],

  // ===== CẤM CHẾ SƯ (kim/mực): đạn dây cầm, ấn, trận đồ dựng → phát =====
  fx_basic_cam_che_su: () => [...bolt({ tex: 6, len: 2.8, wid: 0.3, t: 0, dur: 0.22, off: [0, 1.3, 0.8], to: [0, 1.2, -0.4] }), coreFlash({ t: 0.12, offset: [0, 1.3, 0], scale: 0.6 }), goldFleck({ t: 0.12, n: 4 })],
  // Phá Diệt Cầm: dây cầm mảnh bắn thẳng, mũi nặng, nổ ấn giấy xé nhỏ + kim tuyến.
  skl_pha_diet_cam: () => [...cast(), ...bolt({ tex: 6, len: 6, wid: 0.7, t: 0, dur: 0.28, to: [0, 1.2, -0.4] }), ...hit({ t: 0.24 }), groundSprite('tm_tear', { t: 0.26, dur: 0.8, size: 2.6, alpha: 0.5 }), inkBloom({ t: 0.26, r: 1.2, alpha: 0.36 })],
  // Phiên Thiên Ấn: ấn đè từ trên xuống vùng (nét cọ lớn giáng, giấy xé ấn dưới đất).
  skl_phien_thien_an: () => [...cast({ n: 10, off: [0, 2, 0.3] }), ...sky({ at: 'area', t: 0, h: 11, len: 6, wid: 3.6, tex: 2, fall: 0.34 }), groundSprite('tm_tear', { t: 0.3, dur: 1, at: 'area', size: 4.8, alpha: 0.55, fit: 'area' }), inkBloom({ t: 0.32, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.36, fit: 'area' }), goldFleck({ t: 0.32, at: 'area', offset: [0, 1.2, 0], n: 12, speed: 4 }), splatter({ t: 0.32, at: 'area', offset: [0, 0.6, 0], n: 16, speed: 5 })],

  // Tư thế (cast): cue niệm + vòng cọ ôm thân bật lên; phần giữ do fx_stance_<hướng>. Tế Phiên (Hồn tu), Nuôi Cổ (Cổ tu), Bố Trận (Cấm chế sư).
  skl_te_phien: () => [...cast({ t: -0.25, n: 10, off: [0, 1.3, 0.6] }), ...ring({ r: 1.3, t: 0, n: 1 }), inkBloom({ t: 0.05, at: 'self', offset: [0, 0.3, 0], r: 1.6, alpha: 0.3 }), inkBloom({ t: 0.2, at: 'self', offset: [0, 0.3, 0], r: 1.2, alpha: 0.25, dur: 1 }), splatter({ at: 'self', offset: [0, 0.8, 0], n: 8, speed: 3 })],
  skl_nuoi_co: () => [...cast({ t: -0.25, n: 10, off: [0, 1.3, 0.6] }), ...ring({ r: 1.3, t: 0, n: 1 }), inkBloom({ t: 0.05, at: 'self', offset: [0, 0.3, 0], r: 1.6, alpha: 0.35 }), splatter({ at: 'self', offset: [0, 0.8, 0], n: 8, speed: 3 })],
  skl_bo_tran: () => [...cast({ t: -0.25, n: 10, off: [0, 1.3, 0.6] }), ...ring({ r: 1.5, t: 0, n: 1 }), groundSprite('tm_tear', { t: 0, dur: 0.9, at: 'self', size: 3.4, alpha: 0.45 }), goldFleck({ at: 'self', offset: [0, 1, 0], n: 8, speed: 2.5 })],
  // Trận (cast): dựng trận đồ dưới mục tiêu (giấy xé + loang), kim tuyến; phần giữ/phát tác do fx_formation_<id>(+_tick).
  skl_khon_tran: () => [...cast({ n: 10 }), groundSprite('tm_tear', { t: -0.1, dur: 1, at: 'ahead', offset: [0, 0.3, 5], size: 6, alpha: 0.5, yaw: 25 }), inkBloom({ t: 0, at: 'ahead', offset: [0, 0.3, 5], r: 2.6, alpha: 0.35, dur: 1 }), goldFleck({ t: 0.3, at: 'ahead', offset: [0, 0.6, 5], n: 10, speed: 3 })],
  // Mẫu Đơn Cầm (ult): trận lớn dưới chân dựng bằng nét cọ + giấy xé, cánh hoa nét cung xòe, kim tuyến, phủ ≤ 0,35.
  skl_mau_don_cam: () => [...cast({ t: -0.3, n: 14, off: [0, 1.4, 0.6] }), inkBloom({ t: -0.2, at: 'self', offset: [0, 0.3, 0], r: 3.4, alpha: 0.3, dur: 1.4 }), groundSprite('tm_tear', { t: 0, dur: 1.2, at: 'self', size: 9, alpha: 0.55, yaw: 20 }), ...lotus(), coreFlash({ t: 0.25, at: 'self', offset: [0, 1.2, 0], scale: 2.2 }), goldFleck({ t: 0.25, at: 'self', offset: [0, 1.2, 0], n: 16, speed: 5 }), splatter({ t: 0.25, at: 'self', offset: [0, 0.6, 0], n: 24, speed: 6 })],

  ...HELD,
};

// ===== VÒNG 2 (30/11, theo ảnh so concept): nhỏ + nhạt hơn, họ màu đúng, bầy trùng, trận đồ nét, hồn binh bóng mực =====
Object.assign(SPEC, {
  skl_ngung_dan_ho_the: () => [...cast({ t: -0.25, n: 8, off: [0, 1.2, 0.5] }), groundSprite('tm_tear', { t: 0, dur: 1.4, at: 'self', size: 3.4, alpha: 0.8, yaw: 10 }), groundSprite('tm_tear', { t: 0.04, dur: 1.4, at: 'self', size: 2.4, alpha: 0.6, yaw: 80 }), inkBloom({ t: 0.05, at: 'self', offset: [0, 0.3, 0], r: 1.5, alpha: 0.28 }), inkBloom({ t: 0.2, at: 'self', offset: [0, 0.3, 0], r: 1.2, alpha: 0.22, dur: 1 }), leaves({ at: 'self', n: 12 }), goldFleck({ at: 'self', offset: [0, 1.2, 0], n: 10, speed: 2.2 })],
  skl_dan_hoa_vu: () => [...cast({ n: 10, off: [0, 2, 0.4] }), inkBloom({ t: -0.2, at: 'area', offset: [0, 0.3, 0], r: 0.25, alpha: 0.22, fit: 'area' }), ...rain(7, 5, 0.05, 0.07, { tex: 3, len: 2.4, wid: 0.9, h: 8 }), leaves({ t: 0.1, at: 'area', n: 22 }), goldFleck({ t: 0.35, at: 'area', offset: [0, 1.2, 0], n: 20, speed: 4 }), inkBloom({ t: 0.3, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.2, fit: 'area', dur: 1 })],
  skl_dan_hoa_phong_tran: () => [...cast({ n: 10, off: [0, 1.3, 0.6] }), rune({ tex: 'rune', r: 4.2, at: 'area', tone: 'accent', t: -0.1, dur: 1.8 }), groundSprite('tm_tear', { t: -0.1, dur: 1.1, at: 'area', size: 5.2, alpha: 0.45, yaw: 15, fit: 'area' }), inkBloom({ t: 0.2, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.3, fit: 'area', dur: 1.1 }), coreFlash({ t: 0.25, at: 'area', offset: [0, 1.2, 0], scale: 1.4 }), goldFleck({ t: 0.25, at: 'area', offset: [0, 1.2, 0], n: 16, speed: 4 })],
  skl_hoi_thien_dan_lo: () => [...cast({ t: -0.3, n: 12, off: [0, 1.3, 0.6] }), groundSprite('tm_tear', { t: 0, dur: 1.4, at: 'self', size: 5.6, alpha: 0.6, yaw: 30 }), ...lotus(), inkBloom({ t: 0.05, at: 'self', offset: [0, 0.3, 0], r: 2.4, alpha: 0.3, dur: 1.2 }), inkBloom({ t: 0.22, at: 'self', offset: [0, 0.3, 0], r: 1.6, alpha: 0.22, dur: 1 }), coreFlash({ t: 0.2, at: 'self', offset: [0, 3, 0], scale: 1.3 }), goldFleck({ t: 0.2, at: 'self', offset: [0, 2.6, 0], n: 26, speed: 4 }), leaves({ at: 'self', n: 24 })],

  skl_phe_hon: () => [...cast(), ...bolt({ tex: 2, len: 4.6, wid: 1.6, t: 0, dur: 0.34 }), ...hit({ t: 0.26 }), brushStroke({ arc: true, sprite: 'tm_brush_4', t: 0.28, dur: 0.5, at: 'target', offset: [0, 0.9, 0], rot: [0, 160, 0], scale: 3.4, alpha: 0.6, sweep: 0.5, erodeFrom: 0.2, tier: 1 }), inkBloom({ t: 0.28, r: 1.3, alpha: 0.38 })],
  skl_hoang_tuyen_dan: () => [...cast({ n: 10 }), rune({ tex: 'rune', r: 3.4, at: 'area', t: -0.1, dur: 1.6, alpha: 0.6 }), inkBloom({ t: -0.1, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.35, fit: 'area', dur: 1.2 }), ...rain(3, 3, 0.1, 0.1, { tex: 3, len: 1.8, wid: 1, h: 7 }), splatter({ t: 0.3, at: 'area', offset: [0, 0.6, 0], n: 18, speed: 5 })],
  skl_tat_dau_thanh_binh: () => [...cast({ t: -0.3, n: 14, off: [0, 1.4, 0.6] }), inkBloom({ t: -0.1, at: 'self', offset: [0, 0.3, 0], r: 2.2, alpha: 0.3, dur: 1.2 }), groundSprite('tm_tear', { t: 0, dur: 1, at: 'self', size: 4.4, alpha: 0.5, yaw: 40 }), ...[-1, 0, 1].map((k, i) => soldier({ t: r2(0.05 + i * 0.05), k })), coreFlash({ t: 0.1, at: 'self', offset: [0, 1.6, 1], scale: 1.4 }), splatter({ t: 0.05, at: 'self', offset: [0, 0.8, 1], n: 20, speed: 5 }), goldFleck({ t: 0.1, at: 'self', offset: [0, 1.5, 1], n: 8, speed: 3 })],

  skl_tha_co: () => [...cast(), swarm({ t: -0.05, n: 44 }), ...bolt({ tex: 1, len: 3, wid: 0.6, t: 0, dur: 0.3, alpha: 0.7 }), ...hit({ t: 0.26 }), swarm({ t: 0.26, at: 'target', offset: [0, 1, 0], n: 30, speed: 3, spread: 1, life: 0.5 }), inkBloom({ t: 0.28, r: 1.4, alpha: 0.4 })],
  skl_co_bao: () => [...cast({ n: 12 }), inkBloom({ t: 0, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.35, fit: 'area', dur: 1.2 }), ...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return brushStroke({ arc: true, sprite: `tm_brush_${i % 2 ? 4 : 2}`, rev: true, t: r2(i * 0.04), dur: 0.5, at: 'area', rot: [0, r2((a * 180) / Math.PI + 90), 0], offset: [r2(Math.sin(a) * 5.5), 0.9, r2(Math.cos(a) * 5.5)], scale: 3.2, alpha: 0.8, sweep: 0.6, erodeFrom: 0.5, tone: i % 3 === 0 ? 'shadow' : 'body', tier: i < 5 ? 0 : 1, move: { to: 'area', ease: 'in', offset: [r2(Math.sin(a + 0.8) * 0.6), 0.9, r2(Math.cos(a + 0.8) * 0.6)] } }); }), swarm({ t: 0.05, at: 'area', offset: [0, 0.8, 0], n: 90, speed: 5, spread: 1, life: 0.7 }), splatter({ t: 0.3, at: 'area', offset: [0, 0.6, 0], n: 22, speed: 5 })],
  skl_co_trieu: () => [...cast({ t: -0.3, n: 14 }), inkBloom({ t: -0.1, at: 'self', offset: [0, 0.3, 0], r: 2.4, alpha: 0.32, dur: 1.2 }), groundSprite('tm_tear', { t: 0, dur: 1, at: 'self', size: 4.6, alpha: 0.5, yaw: 70 }), swarm({ t: 0, at: 'self', offset: [0, 0.8, 1], n: 90, speed: 3.5, spread: 1, life: 0.9 }), ...[-1.5, -0.5, 0.5, 1.5].map((k, i) => standSprite('tm_splat', { t: r2(0.06 + i * 0.04), dur: 0.7, at: 'self', offset: [k * 1.4, 1.1, 1.4], size: 1.3, alpha: 0.7, erodeFrom: 0.45, tone: 'shadow' })), coreFlash({ t: 0.1, at: 'self', offset: [0, 1.5, 1], scale: 1.4 }), splatter({ t: 0.05, at: 'self', offset: [0, 0.8, 1], n: 20, speed: 5 }), goldFleck({ t: 0.1, at: 'self', offset: [0, 1.5, 1], n: 8, speed: 3 })],

  skl_pha_diet_cam: () => [...cast(), ...bolt({ tex: 6, len: 5, wid: 0.5, t: 0, dur: 0.28, alpha: 0.8 }), ...hit({ t: 0.24 }), rune({ tex: 'rune', r: 1.8, at: 'target', t: 0.22, dur: 1.2, tone: 'accent' }), groundSprite('tm_tear', { t: 0.26, dur: 0.8, size: 2.6, alpha: 0.45 }), inkBloom({ t: 0.26, r: 1.2, alpha: 0.32 })],
  skl_phien_thien_an: () => [...cast({ n: 10, off: [0, 2, 0.3] }), rune({ tex: 'rune', r: 5, at: 'area', t: -0.05, dur: 1.8, fit: 'area' }), groundSprite('tm_tear', { t: 0.1, dur: 1, at: 'area', size: 4.8, alpha: 0.5, fit: 'area' }), inkBloom({ t: 0.2, at: 'area', offset: [0, 0.3, 0], r: 0.3, alpha: 0.3, fit: 'area' }), coreFlash({ t: 0.15, at: 'area', offset: [0, 1, 0], scale: 1.5 }), goldFleck({ t: 0.18, at: 'area', offset: [0, 1.2, 0], n: 14, speed: 4 }), splatter({ t: 0.18, at: 'area', offset: [0, 0.6, 0], n: 14, speed: 5 })],
  skl_mau_don_cam: () => [...cast({ t: -0.3, n: 14, off: [0, 1.4, 0.6] }), rune({ tex: 'rune', r: 8, t: -0.1, dur: 2, alpha: 0.5 }), rune({ tex: 'rune', r: 5.5, t: 0, dur: 2, tone: 'accent', alpha: 0.6 }), inkBloom({ t: -0.2, at: 'self', offset: [0, 0.3, 0], r: 3.2, alpha: 0.25, dur: 1.4 }), groundSprite('tm_tear', { t: 0, dur: 1.2, at: 'self', size: 9, alpha: 0.45, yaw: 20 }), ...lotus(), coreFlash({ t: 0.25, at: 'self', offset: [0, 1.2, 0], scale: 1.8 }), goldFleck({ t: 0.25, at: 'self', offset: [0, 1.2, 0], n: 20, speed: 5 }), splatter({ t: 0.25, at: 'self', offset: [0, 0.6, 0], n: 20, speed: 6 })],
  skl_khon_tran: () => [...cast({ n: 10 }), rune({ tex: 'rune', r: 5, at: 'ahead', offset: [0, 0, 5], t: -0.1, dur: 1.8 }), groundSprite('tm_tear', { t: -0.1, dur: 1, at: 'ahead', offset: [0, 0.3, 5], size: 6, alpha: 0.45, yaw: 25 }), inkBloom({ t: 0.2, at: 'ahead', offset: [0, 0.3, 5], r: 2.4, alpha: 0.28, dur: 1 }), goldFleck({ t: 0.3, at: 'ahead', offset: [0, 0.6, 5], n: 10, speed: 3 })],
  skl_bo_tran: () => [...cast({ t: -0.25, n: 10, off: [0, 1.3, 0.6] }), ...ring({ r: 1.5, t: 0, n: 1 }), rune({ tex: 'rune', r: 2.2, t: 0, dur: 1.4 }), groundSprite('tm_tear', { t: 0, dur: 0.9, at: 'self', size: 3.4, alpha: 0.4 }), goldFleck({ at: 'self', offset: [0, 1, 0], n: 8, speed: 2.5 })],
});
HELD.fx_formation_khon_tran = () => [rune({ tex: 'rune', r: 5, t: 0, dur: 3.8, alpha: 0.6, at: 'self' }), groundSprite('tm_tear', { t: 0, dur: 3.8, size: 8, alpha: 0.4, yaw: 20 }), inkBloom({ t: 0, r: 2.5, alpha: 0.22, dur: 3.8, offset: [0, 0.3, 0] }), goldFleck({ t: 0.6, n: 8, speed: 2.5, offset: [0, 0.4, 0] })];
HELD.fx_formation_mau_don_cam = () => [rune({ tex: 'rune', r: 9, t: 0, dur: 3.8, alpha: 0.6, at: 'self' }), groundSprite('tm_tear', { t: 0, dur: 3.8, size: 14, alpha: 0.4, yaw: 20 }), inkBloom({ t: 0, r: 4.5, alpha: 0.22, dur: 3.8, offset: [0, 0.3, 0] }), goldFleck({ t: 0.6, n: 10, speed: 2.5, offset: [0, 0.4, 0] })];
HELD.fx_summon_tat_dau_thanh_binh = () => [{ ...soldier({ t: 0, k: 0, scale: 1.1, dur: 3.6 }), offset: [0, 0, 0], erodeFrom: 0.9 }, inkBloom({ t: 0, at: 'self', offset: [0, 0.3, 0], r: 0.9, alpha: 0.25, dur: 3.6 })];
Object.assign(SPEC, HELD);


const HEAD = {};
for (const p of ['loi_tu', 'dan_su', 'hon_tu', 'co_tu', 'cam_che_su']) HEAD[`fx_basic_${p}`] = { trigger: 'fx', fxKind: `~basic_${p}`, palette: 'lac_kiem_quyet' };

const PALETTE_OF = [
  [/dan_su|dan_ho_the|hoi_xuan|dan_hoa|hoi_thien_dan/, 'thanh_moc_dan_kinh'],
  [/hon_tu|phe_hon|hoang_tuyen|am_phong|tat_dau|te_phien/, 'dan_hon_kinh'],
  [/co_tu|tha_co|co_bao|co_vuong|co_trieu|nuoi_co/, 'duong_co_kinh'],
  [/cam_che|pha_diet|phien_thien|khon_tran|mau_don|bo_tran/, 'cam_che_kinh'],
];
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(2000);
  const p = `packages/content/data/fx/${id}.json`;
  const t = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { skill: id, ...(HEAD[id] ?? (/^fx_(stance|formation|summon)_/.test(id) ? { palette: 'lac_kiem_quyet' } : id.startsWith('skl_') ? {} : { trigger: 'fx' })), events: [] };
  // bỏ hình cũ: mesh, decal rune/scorch/crack, hạt do bộ sinh này sinh (dust grav 9 / spark grav 1,5 / spark inward tier 1)
  t.events = t.events.filter(
    (e) =>
      e.type !== 'mesh' &&
      !(e.type === 'decal' && ['crack', 'scorch', 'rune', 'strike', 'rune_hex', 'rune_cage', 'rune_twin'].includes(e.tex)) &&
      !(e.type === 'particles' && e.tier === 1 && (e.kind === 'dust' || e.kind === 'spark')),
  );
  // Bảng màu họ (không ép thì lab/ảnh dùng bảng Kiếm tu lam): theo công pháp của hướng; chiêu đã khai bảng riêng (tran_sat...) giữ nguyên.
  const pal = PALETTE_OF.find(([re]) => re.test(id))?.[1];
  if (pal && (!t.palette || t.palette === 'lac_kiem_quyet')) t.palette = pal;
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện mới`);
}
