#!/usr/bin/env node
// VFX Thủy Mặc — Tuyệt Thức Kiếm Tu (nhân vật Lâm Thồn, hướng tu đặc biệt thứ 10; kế hoạch lam-thon-plan.md mục 4, H3).
// Bảng màu: tím tro loãng (họ `loi` của Thủy Mặc) + mực + kim tuyến; KHÔNG đỏ/cam (đỏ chỉ ở đôi mắt trên model).
// Mỗi chiêu ba pha: Khởi thủ (t < 0) → Bộc phát (t = 0, lõi ngà +30 ms) → Dư chấn (t ≥ 0,15); lớp đất dưới, lớp phủ trên.
//   fx_basic_tuyet_thuc (một nhịp đòn thường), fx_tam_anh_kiem (3 nhịp), fx_sat_y_tu_loi (nội tại: vòng tụ + Thần Thức Quy Nhất),
//   skl_mai_hoa_phong_an (K1), skl_ngung_than_an (K2), skl_ho_phong_hoan_vu (K3), skl_co_chi_tran_the (ult).
// Dùng sprite `tm_*` sẵn có; atlas riêng (cánh mai, ấn, tay mực) chờ ảnh Codex (lam-thon-codex-prompts.md L3–L5). Chạy lại an toàn.
// Dùng: node tools/vfx-forge/tuyet-thuc.mjs [id...]
import fs from 'node:fs';
import { brushStroke, coreFlash, goldFleck, groundSprite, inkBloom, inkUnder, paperTear, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const r2 = (x) => Math.round(x * 100) / 100;
const PALETTE = 'tuyet_thuc_quyet';

/** Cánh mai: hạt `petal` tông nhấn (kim tuyến) xen tông thân (tím tro). */
const petals = ({ t = 0.03, at = 'target', offset = [0, 1.1, 0], n = 24, speed = 5, life = 0.9, size = 0.12, tone = 'accent' } = {}) => ({
  type: 'particles', kind: 'petal', t, n, speed, spread: 1, life, size, at, offset, tone, grav: 1.2, tier: 1,
});
/** Vòng mực quanh thân (Sát Ý Tụ Lôi): n cung cọ, mỗi tầng thêm một cung. */
const rings = ({ t = -0.3, n = 3, r = 1.6, at = 'self' } = {}) =>
  Array.from({ length: n }, (_, i) =>
    brushStroke({ arc: true, sprite: i % 2 ? 'tm_brush_5' : 'tm_brush_4', t: t + i * 0.04, dur: 0.55, at, offset: [0, 0.9 + i * 0.25, 0], rot: [0, i * (360 / n), 0], scale: r2(r + i * 0.2), alpha: 0.8, sweep: 0.5, erodeFrom: 0.55, tone: i % 2 ? 'shadow' : 'body', tier: 1 }),
  );
/** Một đường xuyên (Thần Thức Quy Nhất): nét cọ dài ngang qua nhiều mục tiêu, đầu nặng đuôi khô, mực nền dưới. */
const piercing = ({ t = 0, len = 12, y = 1.2 } = {}) => [
  inkUnder({ sprite: 'tm_brush_1', t, dur: 0.35, at: 'self', offset: [0, y, 0.6], rot: [0, 0, 0], scale: len, alpha: 0.8 }),
  brushStroke({ sprite: 'tm_brush_1', t, dur: 0.35, at: 'self', offset: [0, y, 0.6], rot: [0, 0, 0], scale: len, alpha: 0.95, sweep: 0.2, erodeFrom: 0.5 }),
  coreFlash({ t: t + 0.03, at: 'target', offset: [0, y, 0], scale: 1.3 }),
];
/** Nứt gương: mạng nứt phẳng dưới + trên. */
const mirror = ({ t = 0, size = 4 } = {}) => [
  groundSprite('tm_crack_net', { t, dur: 1.1, size, alpha: 0.7, tone: 'shadow', erodeFrom: 0.5 }),
  standSprite('tm_crack_net', { t: t + 0.02, dur: 0.9, offset: [0, 1.4, 0], size: size * 0.7, alpha: 0.6, tone: 'accent', erodeFrom: 0.55 }),
];

const SPEC = {
  // Đòn thường (concept ns08, 02/12): ba lưỡi liềm mực viền kim tuyến (sprite `tm_arc_v` quay mặt camera, `align: aim`) lao từ phía người đánh vào mục tiêu,
  // vẩy giọt mực dọc đường, chớp lõi ngà + vẩy + kim tuyến khi trúng, loang mực trên đất. Mảng sự kiện viết sẵn (khớp JSON đã chỉnh tay), không qua shader-pilot.
  fx_basic_tuyet_thuc: () => [
    {"type": "mesh", "shape": "sprite", "sprite": "tm_arc_v", "billboard": true, "align": "aim", "t": 0, "dur": 0.18, "at": "target", "offset": [0, 1.2, -3.0], "move": {"to": "target", "ease": "out", "offset": [0, 1.2, 0.3]}, "sweep": 0, "erodeFrom": 0.6, "ragged": 0.5, "tier": 0, "tone": "accent", "alpha": 0.7, "scale": 0.59, "seed": 4100},
    {"type": "mesh", "shape": "sprite", "sprite": "tm_arc_v", "billboard": true, "align": "aim", "t": 0, "dur": 0.18, "at": "target", "offset": [0, 1.2, -3.0], "move": {"to": "target", "ease": "out", "offset": [0, 1.2, 0.3]}, "sweep": 0, "erodeFrom": 0.6, "ragged": 0.5, "tier": 0, "tone": "shadow", "alpha": 1, "scale": 0.55, "spriteStyle": 14, "seed": 4101},
    {"type": "mesh", "shape": "sprite", "sprite": "tm_arc_v", "billboard": true, "align": "aim", "t": 0.05, "dur": 0.18, "at": "target", "offset": [0, 1.2, -2.4], "move": {"to": "target", "ease": "out", "offset": [0, 1.2, 0.3]}, "sweep": 0, "erodeFrom": 0.6, "ragged": 0.5, "tier": 0, "tone": "accent", "alpha": 0.7, "scale": 0.73, "seed": 4102},
    {"type": "mesh", "shape": "sprite", "sprite": "tm_arc_v", "billboard": true, "align": "aim", "t": 0.05, "dur": 0.18, "at": "target", "offset": [0, 1.2, -2.4], "move": {"to": "target", "ease": "out", "offset": [0, 1.2, 0.3]}, "sweep": 0, "erodeFrom": 0.6, "ragged": 0.5, "tier": 0, "tone": "shadow", "alpha": 1, "scale": 0.68, "spriteStyle": 14, "seed": 4103},
    {"type": "mesh", "shape": "sprite", "sprite": "tm_arc_v", "billboard": true, "align": "aim", "t": 0.1, "dur": 0.18, "at": "target", "offset": [0, 1.2, -1.8], "move": {"to": "target", "ease": "out", "offset": [0, 1.2, 0.3]}, "sweep": 0, "erodeFrom": 0.6, "ragged": 0.5, "tier": 0, "tone": "accent", "alpha": 0.7, "scale": 0.89, "seed": 4104},
    {"type": "mesh", "shape": "sprite", "sprite": "tm_arc_v", "billboard": true, "align": "aim", "t": 0.1, "dur": 0.18, "at": "target", "offset": [0, 1.2, -1.8], "move": {"to": "target", "ease": "out", "offset": [0, 1.2, 0.3]}, "sweep": 0, "erodeFrom": 0.6, "ragged": 0.5, "tier": 0, "tone": "shadow", "alpha": 1, "scale": 0.82, "spriteStyle": 14, "seed": 4105},
    {"type": "particles", "kind": "dust", "t": 0.04, "n": 10, "speed": 2.5, "spread": 0.6, "life": 0.4, "size": 0.07, "at": "target", "offset": [0, 1.2, -1.6], "tone": "shadow", "grav": 6, "tier": 1},
    {"type": "mesh", "shape": "burst", "t": 0.12, "dur": 0.1, "at": "target", "offset": [0, 1.1, 0], "scale": 0.8, "billboard": true, "sweep": 0, "tone": "shadow", "alpha": 0.85, "tier": 0, "camFade": true, "seed": 4106},
    {"type": "particles", "kind": "dust", "t": 0.12, "n": 10, "speed": 4, "spread": 1, "life": 0.35, "size": 0.08, "at": "target", "offset": [0, 1, 0], "tone": "shadow", "grav": 9, "tier": 1},
    {"type": "particles", "kind": "spark", "t": 0.12, "n": 6, "speed": 3, "spread": 1, "life": 0.6, "size": 0.045, "at": "target", "offset": [0, 1.2, 0], "tone": "accent", "grav": 1.5, "tier": 1},
    {"type": "mesh", "shape": "sprite", "sprite": "tm_bloom", "billboard": false, "t": 0.14, "dur": 0.9, "at": "target", "offset": [0, 0.3, 0], "rot": [-90, 0, 40], "scale": 1.6, "scaleTo": 2.1, "sweep": 0, "erodeFrom": 0.45, "ragged": 0.6, "tone": "shadow", "alpha": 0.45, "tier": 0, "seed": 4107},
  ],
  // Tam Ảnh Kiếm: ba nhát cọ chồng 0 / 0,1 / 0,24 s; nhát 3 nặng (viền kim tuyến, lõi ngà, hit-stop 0,05 s do replay).
  fx_tam_anh_kiem: () => [
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: -0.15, dur: 0.2, at: 'self', offset: [0, 1.2, 1.2], rot: [0, 0, 30], scale: 2.4, alpha: 0.35, sweep: 0.9, erodeFrom: 0.8, tier: 1 }),
    brushStroke({ arc: true, sprite: 'tm_brush_2', t: 0, dur: 0.26, at: 'target', offset: [0, 1.2, 0], rot: [0, 0, -20], scale: 3.4, alpha: 0.85 }),
    brushStroke({ arc: true, rev: true, sprite: 'tm_brush_6', t: 0.1, dur: 0.26, at: 'target', offset: [0, 1.1, 0], rot: [0, 0, 22], scale: 3.6, alpha: 0.85, tone: 'shadow' }),
    inkUnder({ arc: true, sprite: 'tm_brush_4', t: 0.24, dur: 0.4, at: 'target', offset: [0, 1.2, 0], rot: [0, 0, -8], scale: 4.4 }),
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: 0.24, dur: 0.4, at: 'target', offset: [0, 1.2, 0], rot: [0, 0, -8], scale: 4.4, alpha: 0.95 }),
    coreFlash({ t: 0.27, offset: [0, 1.2, 0], scale: 1.7 }),
    splatter({ t: 0.24, n: 16, speed: 5.5 }),
    goldFleck({ t: 0.27, n: 10 }),
    inkBloom({ t: 0.4, r: 1.3, alpha: 0.25, dur: 0.8 }),
  ],
  // Sát Ý Tụ Lôi (nội tại, kích khi đủ 10 tầng): vòng mực khởi thủ → tia tím tro xuyên một đường → dư chấn loang + kim tuyến.
  fx_sat_y_tu_loi: () => [
    ...rings({ t: -0.45, n: 4, r: 1.7 }),
    brushStroke({ arc: true, sprite: 'tm_brush_6', t: -0.2, dur: 0.2, at: 'self', offset: [0.4, 1.4, 0.8], rot: [0, 0, 20], scale: 1.8, alpha: 0.7, sweep: 0.6, tier: 1 }),
    ...piercing({ t: 0, len: 12 }),
    splatter({ n: 18, speed: 6 }),
    goldFleck({ t: 0.04, n: 12, speed: 4 }),
    inkBloom({ t: 0.22, r: 1.1, alpha: 0.22, dur: 0.8 }),
  ],
  // Mai Hoa Phong Ấn (K1): ấn mai kim tuyến/mực đóng lên mục tiêu (18 ấn ở cơ chế; hình: 6 ấn đại diện quay quanh), cánh mai.
  skl_mai_hoa_phong_an: () => [
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: -0.25, dur: 0.3, at: 'self', offset: [0.3, 1.4, 0.9], rot: [0, 0, 25], scale: 2.2, alpha: 0.7, sweep: 0.6, tier: 1 }),
    ...Array.from({ length: 6 }, (_, i) =>
      standSprite('tm_poly', { t: 0 + i * 0.03, dur: 1.2, at: 'target', offset: [r2(Math.cos((i / 6) * Math.PI * 2) * 0.9), r2(1 + (i % 3) * 0.35), r2(Math.sin((i / 6) * Math.PI * 2) * 0.9)], size: 0.7, alpha: 0.85, tone: i % 2 ? 'accent' : 'shadow', erodeFrom: 0.6 }),
    ),
    groundSprite('tm_tear', { t: 0.02, dur: 1.2, size: 2.6, alpha: 0.5, tone: 'body' }),
    coreFlash({ t: 0.03, offset: [0, 1.3, 0], scale: 1.1 }),
    petals({ n: 14, speed: 3, life: 1 }),
    goldFleck({ t: 0.05, n: 8 }),
    inkBloom({ t: 0.3, r: 1, alpha: 0.2, dur: 0.8 }),
  ],
  // Ngưng Thần Ấn (K2): ấn mực + nứt gương quanh mục tiêu; đảo mực giấy ↔ mực 0,3 s làm bằng mảng mực + chớp ngà ngắn (không đảo toàn màn).
  skl_ngung_than_an: () => [
    brushStroke({ sprite: 'tm_brush_1', t: -0.2, dur: 0.22, at: 'self', offset: [0, 1.5, 0.8], rot: [0, 0, 8], scale: 2.4, alpha: 0.6, sweep: 0.8, tier: 1 }),
    inkBloom({ t: 0, dur: 0.3, r: 2.2, alpha: 0.75, tone: 'shadow' }),
    standSprite('tm_poly', { t: 0.0, dur: 1.1, offset: [0, 1.6, 0], size: 1.6, alpha: 0.9, tone: 'accent', erodeFrom: 0.5 }),
    coreFlash({ t: 0.03, offset: [0, 1.5, 0], scale: 1.6 }),
    ...mirror({ t: 0.03, size: 4 }),
    splatter({ t: 0.03, n: 14, speed: 4, life: 0.4 }),
    goldFleck({ t: 0.05, n: 10, speed: 2.5 }),
    inkBloom({ t: 0.3, r: 1.2, alpha: 0.2, dur: 0.9 }),
  ],
  // Hô Phong Hoán Vũ (K3, trận 4 s): rồng gió mực cuộn từ đất lên + mưa linh lực (vòng gợn) + lôi nhỏ; chỉ tối vùng chiêu.
  skl_ho_phong_hoan_vu: () => [
    ...[0, 1, 2].map((i) => brushStroke({ arc: true, sprite: i % 2 ? 'tm_brush_5' : 'tm_brush_4', t: -0.4 + i * 0.1, dur: 1.2, at: 'target', offset: [0, 0.6 + i * 0.9, 0], rot: [0, i * 120, 0], scale: r2(2.2 + i * 0.5), scaleTo: r2(3 + i * 0.6), alpha: 0.8, sweep: 0.5, erodeFrom: 0.6, tone: i % 2 ? 'shadow' : 'body', tier: 0 })),
    groundSprite('tm_bloom', { t: -0.2, dur: 3.4, size: 7, alpha: 0.35, tone: 'shadow', erodeFrom: 0.8 }),
    petals({ t: 0, n: 40, speed: 2, life: 1.6, size: 0.06, tone: 'body' }),
    ...[0, 1, 2].map((i) => inkBloom({ t: 0.5 + i * 0.7, r: 0.8, alpha: 0.25, dur: 0.6, yaw: i * 70 })),
    brushStroke({ sprite: 'tm_brush_6', t: 0.9, dur: 0.22, at: 'target', offset: [0.8, 3.6, 0], rot: [0, 0, 105], scale: 3.2, alpha: 0.85, sweep: 0.25, tier: 1 }),
    coreFlash({ t: 1.05, offset: [0.4, 1, 0], scale: 0.8 }),
    goldFleck({ t: 0.2, n: 12, speed: 2 }),
  ],
  // Cổ Chỉ Trấn Thế (ult): hư ảnh thần mực xé giấy từ trên khung, chỉ tay giáng xuống; kim tuyến thay lửa; chớp giấy 2 khung do replay; nứt kim tuyến.
  skl_co_chi_tran_the: () => [
    paperTear({ sprite: 'tm_brush_3', t: -0.5, dur: 0.7, at: 'target', offset: [0, 5.5, -1], rot: [0, 0, 90], scale: 10, scaleTo: 11, alpha: 0.7 }),
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: -0.4, dur: 0.6, at: 'target', offset: [0, 4, -1], rot: [0, 0, 0], scale: 9, scaleTo: 10.5, alpha: 0.85, sweep: 0.5, erodeFrom: 0.55, tone: 'shadow' }),
    standSprite('tm_brush_7', { t: -0.2, dur: 0.5, offset: [0, 4, 0], size: 6, sizeTo: 5, alpha: 0.9, tone: 'shadow', move: [0, -3, 0] }),
    coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 3.2 }),
    groundSprite('tm_cleft', { t: 0.05, dur: 1.5, size: 10, alpha: 0.9, tone: 'shadow', yaw: 20, offset: [0, 0.34, 0], erodeFrom: 0.5 }),
    groundSprite('tm_cleft_edge', { t: 0.07, dur: 1.5, size: 10, alpha: 0.98, tone: 'accent', yaw: 20, offset: [0, 0.42, 0], erodeFrom: 0.55 }),
    groundSprite('tm_crack_net', { t: 0.06, dur: 1.5, size: 9, alpha: 0.55, tone: 'accent', erodeFrom: 0.55 }),
    groundSprite('tm_tear', { t: 0.08, dur: 1.4, size: 10, alpha: 0.5, tone: 'body', yaw: 60 }),
    inkBloom({ t: 0.06, r: 4, alpha: 0.4 }),
    splatter({ n: 40, speed: 8, life: 0.55, size: 0.1 }),
    goldFleck({ t: 0.04, offset: [0, 1.3, 0], n: 26, speed: 5, life: 0.9, size: 0.04 }),
    inkBloom({ t: 0.3, r: 2.2, alpha: 0.2, dur: 1 }),
  ],
};

// Timeline `fx_*` kích theo S.FX (không gắn chiêu); timeline `skl_*` thay loại FX (`fx`) của chiêu trong methods.json (`replaces`).
const HEAD = {
  fx_basic_tuyet_thuc: { trigger: 'fx', fxKind: '~basic_tuyet_thuc' },
  fx_tam_anh_kiem: { trigger: 'fx', fxKind: '~tam_anh_kiem' },
  fx_sat_y_tu_loi: { trigger: 'fx', fxKind: '~sat_y_tu_loi' },
  skl_mai_hoa_phong_an: { replaces: ['maiphong'] },
  skl_ngung_than_an: { replaces: ['ngungthan'] },
  skl_ho_phong_hoan_vu: { replaces: ['hophong'] },
  skl_co_chi_tran_the: { replaces: ['cochi'] },
};

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(1000);
  const p = `packages/content/data/fx/${id}.json`;
  const t = { skill: id, ...(HEAD[id] ?? {}), events: [] };
  t.palette = PALETTE;
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện`);
}
