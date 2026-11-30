#!/usr/bin/env node
// VFX Thủy Mặc — PILOT Kiếm tu (kế hoạch 30/11, người dùng duyệt): 6 hiệu ứng dựng từ recipes-thuymac.mjs (nét cọ + loang + vẩy + kim tuyến + lõi ngà), không sprite Codex.
//   fx_basic_kiem_tu (đòn thường), skl_kiem_khi_tram (khe 3), skl_phi_kiem_truy_hon (khe 2), skl_hoanh_kiem_pha_mach (khe 0), skl_thien_kiem_vu (khe 1), skl_van_kiem_quy_tong (ult).
// Chạy lại an toàn: bỏ mesh, decal rune, scorch alpha 0,78, hạt do recipes sinh (dust grav 9 / spark grav 1,5 / spark rim tier 1), giữ âm thanh/rung/hitstop/chớp/vignette/camera/decal crack ink.
// Dùng: node tools/vfx-forge/kiem-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, brushTriplet, coreFlash, goldFleck, inkBloom, paperTear, resetSeed, splatter } from './recipes-thuymac.mjs';

const BW = 0.34; // BRUSH_WIDTH (render/vfx/brush.ts): bề rộng dải / chiều dài ở scale 1
const r2 = (x) => Math.round(x * 100) / 100;
/** Nét thẳng dài `len` m, rộng `wid` m (scale không đều: x = rộng, z = dài). */
const line = ({ len, wid, ...o }) => brushStroke({ scale: [r2(wid / BW), 1, len], ...o });
const lineUnder = ({ len, wid, ...o }) => brushStroke({ tone: 'shadow', alpha: 0.7, ragged: 0.8, sweep: 0.34, erodeFrom: 0.4, ...o, scale: [r2((wid * 0.55) / BW), 1, r2(len * 0.96)] });

const SPEC = {
  // Đòn thường: một nhát cọ ngang qua mục tiêu + chấm mực, nhẹ (auto-battle bắn liên tục).
  fx_basic_kiem_tu: () => [
    line({ len: 2.6, wid: 0.5, t: 0, dur: 0.22, at: 'target', offset: [0, 1.3, -1.3], rot: [0, 0, -18], sweep: 0.3, erodeFrom: 0.45, alpha: 0.85 }),
    lineUnder({ len: 2.6, wid: 0.5, t: 0, dur: 0.22, at: 'target', offset: [0, 1.3, -1.3], rot: [0, 0, -18], sweep: 0.34, erodeFrom: 0.4 }),
    coreFlash({ t: 0.03, offset: [0, 1.3, 0], scale: 0.9 }),
    splatter({ t: 0, offset: [0, 1.2, 0], n: 6, speed: 3.5, life: 0.3, size: 0.07 }),
  ],
  // Kiếm Khí Trảm: nhát cung lớn lam kiếm quét tới mục tiêu.
  skl_kiem_khi_tram: () =>
    brushTriplet({ arc: true, at: 'ahead', offset: [0, 0.35, 0.5], rot: [0, 0, -28], scale: 6, scaleTo: 8.5, move: { to: 'target', ahead: 9, ease: 'out' }, hit: { at: 'target', offset: [0, 1.4, 0] } }),
  // Phi Kiếm Truy Hồn: một nét cọ mảnh lao tới mục tiêu rồi vòng về bằng cung khô.
  skl_phi_kiem_truy_hon: () => [
    line({ len: 4.2, wid: 0.32, t: -0.1, dur: 0.3, at: 'self', offset: [0, 1.4, 0.8], sweep: 0.5, erodeFrom: 0.55, alpha: 0.9, move: { to: 'target', ease: 'in', offset: [0, 0.8, -3.5] } }),
    brushStroke({ tone: 'shadow', alpha: 0.7, ragged: 0.8, scale: [0.4, 1, 3.8], t: -0.1, dur: 0.3, at: 'self', offset: [0, 1.4, 0.8], sweep: 0.5, erodeFrom: 0.5, move: { to: 'target', ease: 'in', offset: [0, 0.8, -3.5] } }),
    coreFlash({ t: 0.03, offset: [0, 0.9, 0], scale: 1.1 }),
    brushStroke({ arc: true, t: 0.16, dur: 0.5, at: 'target', offset: [0, 0.9, 0], rot: [0, 160, 0], scale: 3.2, alpha: 0.55, ragged: 0.8, sweep: 0.5, erodeFrom: 0.2, tier: 1 }),
    splatter({ offset: [0, 0.9, 0], n: 12, speed: 4 }),
    goldFleck({ offset: [0, 1.1, 0], n: 6 }),
    inkBloom({ t: 0.16, r: 1.3, alpha: 0.5 }),
  ],
  // Hoành Kiếm Phá Mạch: nhát ngang rất rộng quét qua cả bầy + loang dài.
  skl_hoanh_kiem_pha_mach: () => [
    ...brushTriplet({ arc: true, at: 'ahead', offset: [0, 0.4, 2], rot: [0, 0, -6], scale: 9, scaleTo: 12, hit: { at: 'ahead', offset: [0, 1.2, 6] } }),
    line({ len: 11, wid: 0.45, t: 0.02, dur: 0.4, at: 'ahead', offset: [0, 0.6, 1], sweep: 0.4, erodeFrom: 0.4, alpha: 0.6, tier: 1, move: { to: 'ahead', ahead: 12, ease: 'out' } }),
    inkBloom({ t: 0.1, at: 'ahead', offset: [0, 0.05, 6], r: 3.2, alpha: 0.5 }),
  ],
  // Thiên Kiếm Vũ: mưa kiếm mực rơi cả vùng; mỗi nét một chấm loang.
  skl_thien_kiem_vu: () => {
    const ev = [inkBloom({ t: -0.3, at: 'area', offset: [0, 0.05, 0], r: 0.25, alpha: 0.22, fit: 'area' }), coreFlash({ t: 0.35, at: 'area', offset: [0, 1.2, 0], scale: 2.2 })];
    const spots = [[0, 0], [0.5, 0.3], [-0.45, 0.35], [0.25, -0.5], [-0.3, -0.45], [0.7, -0.15], [-0.7, 0.05]];
    spots.forEach(([x, z], i) => {
      const t = 0.1 + i * 0.07;
      ev.push(
        line({ len: 4, wid: 0.5, t, dur: 0.3, at: 'area', rot: [90, 0, 0], offset: [x * 5, 7, z * 5], sweep: 0.1, erodeFrom: 0.7, alpha: 0.9, move: { to: 'area', ease: 'in', offset: [x * 5, 3.4, z * 5] } }),
        inkBloom({ t: t + 0.22, at: 'area', offset: [x * 5, 0.05, z * 5], r: 0.8, alpha: 0.4 }),
      );
    });
    ev.push(splatter({ t: 0.4, at: 'area', offset: [0, 0.6, 0], n: 28, speed: 6 }), goldFleck({ t: 0.4, at: 'area', offset: [0, 1.2, 0], n: 14, speed: 4 }));
    return ev;
  },
  // Vạn Kiếm Quy Tông (ult): mười hai nét cọ hội tụ về tâm, một thanh kiếm mực giáng xuống, giấy xé + loang lớn.
  skl_van_kiem_quy_tong: () => {
    const ev = [inkBloom({ t: -0.55, at: 'area', offset: [0, 0.05, 0], r: 1, alpha: 0.2 })];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const R = 0.9;
      const t = -0.5 + i * 0.03;
      ev.push(
        line({ len: 3.2, wid: 0.32, t, dur: 0.5, at: 'area', rot: [0, r2((a * 180) / Math.PI + 180), 0], offset: [r2(Math.sin(a) * R * 8), 1.2, r2(Math.cos(a) * R * 8)], sweep: 0.6, erodeFrom: 0.6, alpha: i % 3 ? 0.75 : 0.9, tone: i % 3 ? 'body' : 'shadow', tier: i < 6 ? 0 : 1, move: { to: 'area', ease: 'in', offset: [0, 1.2, 0] } }),
      );
    }
    ev.push(
      line({ len: 9, wid: 0.8, t: 0, dur: 0.6, at: 'area', rot: [90, 0, 0], offset: [0, 9, 0], sweep: 0.15, erodeFrom: 0.55, alpha: 0.95, tone: 'shadow', ragged: 0.6 }),
      line({ len: 9, wid: 0.4, t: 0, dur: 0.6, at: 'area', rot: [90, 0, 0], offset: [0, 9, 0.05], sweep: 0.15, erodeFrom: 0.5, alpha: 0.95, tone: 'body' }),
      coreFlash({ t: 0.03, at: 'area', offset: [0, 1.5, 0], scale: 3 }),
      paperTear({ t: 0.04, at: 'area', rot: [0, 40, 0], offset: [-3.5, 0.06, -1], scale: 4.2 }),
      paperTear({ t: 0.04, at: 'area', rot: [0, -50, 0], offset: [3, 0.06, 1.5], scale: 3.6, ragged: 1 }),
      inkBloom({ t: 0.05, at: 'area', offset: [0, 0.05, 0], r: 2.4, alpha: 0.4 }),
      inkBloom({ t: 0.22, at: 'area', offset: [0, 0.05, 0], r: 1.6, alpha: 0.28, dur: 1 }),
      splatter({ t: 0, at: 'area', offset: [0, 1, 0], n: 60, speed: 8, life: 0.6, size: 0.12 }),
      goldFleck({ t: 0.02, at: 'area', offset: [0, 1.5, 0], n: 40, speed: 5, life: 0.9 }),
    );
    return ev;
  },
};

/** Chỉnh decal giữ lại từ timeline cũ (vết nứt/vết cháy cỡ vùng): trên giấy sáng chúng phủ quá nhiều, thu nhỏ cho đủ ngân sách phủ. Idempotent (đặt về giá trị cố định). */
const FIX = {
  skl_van_kiem_quy_tong: (t) => {
    for (const e of t.events) if (e.type === 'decal') e.r = e.tex === 'crack' ? 5 : e.tex === 'scorch' ? 2.6 : e.r;
  },
};

/** Hình riêng của biến thức (tín hiệu thị giác của lựa chọn build): thay phần mesh cũ của từng biến thức. */
const VARIANTS = {
  skl_hoanh_kiem_pha_mach: () => ({
    long: [line({ len: 17, wid: 0.5, t: 0.15, dur: 0.5, at: 'ahead', offset: [0, 0.7, 1], sweep: 0.4, erodeFrom: 0.35, alpha: 0.6, tier: 1, move: { to: 'ahead', ahead: 16, ease: 'out' } })],
    twin: [line({ len: 8, wid: 0.4, t: 0.02, dur: 0.34, at: 'ahead', offset: [0, 0.9, 1], rot: [0, 18, 0], sweep: 0.4, erodeFrom: 0.4, alpha: 0.6, tier: 1, move: { to: 'ahead', offset: [0, 0.9, 11], ease: 'out' } })],
  }),
  skl_phi_kiem_truy_hon: () => ({
    deep: [line({ len: 5, wid: 0.45, t: 0.05, dur: 0.3, at: 'target', rot: [90, 0, 0], offset: [0, 6, 0], sweep: 0.1, erodeFrom: 0.7, alpha: 0.9, move: { to: 'target', ease: 'in', offset: [0, 2.2, 0] } })],
    spread: [
      line({ len: 3.2, wid: 0.3, t: 0.1, dur: 0.3, at: 'target', rot: [0, 40, 0], offset: [0, 1, 0], sweep: 0.5, erodeFrom: 0.5, alpha: 0.8, move: { to: 'target', ease: 'out', offset: [2.6, 1, 1.2] } }),
      line({ len: 3.2, wid: 0.3, t: 0.1, dur: 0.3, at: 'target', rot: [0, -40, 0], offset: [0, 1, 0], sweep: 0.5, erodeFrom: 0.5, alpha: 0.8, move: { to: 'target', ease: 'out', offset: [-2.4, 1, 1.8] } }),
    ],
  }),
  skl_thien_kiem_vu: () => ({
    wide: [inkBloom({ t: 0.2, dur: 0.8, at: 'area', offset: [0, 0.05, 0], r: 0.35, alpha: 0.3, fit: 'area' })],
    focus: [line({ len: 9, wid: 1.4, t: 0.2, dur: 0.5, at: 'area', rot: [90, 0, 0], offset: [0, 9, 0], sweep: 0.1, erodeFrom: 0.6, alpha: 0.95, tone: 'shadow', move: { to: 'area', ease: 'in', offset: [0, 4.5, 0] } }), coreFlash({ t: 0.6, at: 'area', offset: [0, 1.2, 0], scale: 2 })],
  }),
};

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
