#!/usr/bin/env node
// VFX Thủy Mặc — Lôi tu (TẦM XA, kế hoạch mục 10, concept `concept_loi_tu_v01`): cue niệm ở tay, tia sét BAY có quỹ đạo đọc được (đầu sét + đuôi mực khô), điểm trúng nhẹ
// (lõi ngà, vẩy mực, kim tuyến, loang nhạt). Giữ các sprite tia sét `loi_*` đã có (tím mực nhờ bảng Thủy Mặc), BỎ decal vết cháy/nứt/ấn và mây `loi_cloud`
// (trên giấy ra mảng đen + xúc tu che mục tiêu), thêm nét cọ vân `tm_brush_*`, loang `tm_bloom`.
//   skl_loi_an_kich (khe 3), skl_phich_lich (khe 2), skl_loi_phat (khe 1), skl_loi_hai (khe 0, AoE), skl_cuu_tieu_thien_loi (ult), fx_basic_loi_tu (đòn thường).
// Chạy lại an toàn: bỏ mesh seed >= 2000 và hạt do recipes sinh. Dùng: node tools/vfx-forge/loi-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, coreFlash, goldFleck, groundSprite, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5;
const r2 = (x) => Math.round(x * 100) / 100;
/** Cue niệm: nét cọ cuộn mảnh tụ vào bàn tay (≤ 0,3 s trước khi bắn). */
const cast = (t = -0.3) => [
  brushStroke({ arc: true, sprite: 'tm_brush_4', t, dur: 0.32, at: 'self', offset: [0.5, 1.4, 0.9], rot: [0, 0, 20], scale: 2.4, alpha: 0.75, sweep: 0.6, erodeFrom: 0.5, tier: 1 }),
  brushStroke({ arc: true, sprite: 'tm_brush_6', rev: true, t: t + 0.05, dur: 0.28, at: 'self', offset: [-0.4, 1.2, 0.9], rot: [0, 180, -20], scale: 2, alpha: 0.6, sweep: 0.6, erodeFrom: 0.5, tier: 1 }),
];
/**
 * Tia sét mảnh = chuỗi nét cọ ngắn gãy khúc (sprite `tm_brush_*` mảnh, đầu nặng + đuôi khô), xen mực xám (shadow) và tím nhạt (body) cho ánh tím chỉ là ánh.
 * Không dùng sprite zigzag đặc `tm_bolt_*` (dày, phẳng, bão hòa) nữa.
 */
const seg = (sprite, x, y, z, rotZ, size, t, dur, tone, at, move) => ({
  ...standSprite(sprite, { t, dur, at, offset: [x, y, z], size, alpha: tone === 'shadow' ? 0.85 : 0.75, erodeFrom: 0.35, tone, ...(move ? { move } : {}) }),
  rot: [0, 0, rotZ],
});
/** Tia giáng từ trời: n đoạn gãy khúc nối nhau từ trên xuống, vẽ liên tiếp (đỉnh trước), một nhánh rẽ ở giữa. */
const zigStrike = (x, z, t, { at = 'target', n = 5, step = 1.5, size = 2, fork = true, soft = false } = {}) => {
  const top = n * step;
  const out = [];
  for (let k = 0; k < n; k++) {
    const sgn = k % 2 ? 1 : -1;
    out.push(seg(['tm_brush_1', 'tm_brush_6', 'tm_brush_4'][k % 3], r2(x + sgn * 0.32), r2(top - k * step), z, 90 + sgn * 24, size, r2(t + k * 0.025), 0.3, k % 2 ? 'body' : 'shadow', at));
  }
  if (fork) out.push(seg('tm_brush_6', r2(x + 0.7), r2(top - 2.4 * step), z, 90 - 52, size * 0.7, r2(t + 0.06), 0.26, 'body', at));
  if (!soft) out.push(coreFlash({ t: r2(t + n * 0.025), at, offset: [x, 0.9, z], scale: 0.75 }));
  return out;
};
/** Điểm trúng: loang xám mực đậm ở đất + vẩy mực + kim tuyến (tím chỉ nhạt qua tia). */
const ground = (x, z, t, r, at = 'target', a = 0.4) => [
  inkBloom({ t: r2(t + 0.1), at, offset: [x, 0.3, z], r, alpha: a, tone: 'shadow' }),
  splatter({ t: r2(t + 0.1), at, offset: [x, 0.8, z], n: 8, speed: 4, life: 0.4, size: 0.07 }),
  goldFleck({ t: r2(t + 0.12), at, offset: [x, 1, z], n: 4, speed: 2.5 }),
];
/** Tia sét bay ngang tới mục tiêu: ba đoạn nét cọ mảnh lệch nhau trên đường bay (gãy khúc), đầu sắc. */
const flyBolt = ({ t = -0.05, dur = 0.26, size = 2.4, to = 'target', toOff = [0, 1.2, 0], n = 4, gap = 1.1 } = {}) =>
  Array.from({ length: n }, (_, k) => {
    const sgn = k % 2 ? 1 : -1;
    return {
      ...standSprite(['tm_brush_6', 'tm_brush_1', 'tm_brush_4', 'tm_brush_6'][k % 4], { t: r2(t + k * 0.015), dur, at: 'self', offset: [0, 1.4, r2(1 - k * gap)], size, alpha: k % 2 ? 0.75 : 0.88, erodeFrom: 0.6, tone: k % 2 ? 'body' : 'shadow', align: 'aim', move: { to, offset: [toOff[0], toOff[1], toOff[2]], ease: 'in' } }),
      rot: [0, 0, 180 + sgn * 26],
    };
  });
const hit = (o = {}) => [
  coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 0.9, ...o }),
  splatter({ t: 0, offset: [0, 1.1, 0], n: 12, speed: 4.5, size: 0.07, ...o }),
  goldFleck({ t: 0.02, offset: [0, 1.2, 0], n: 7, ...o }),
  inkBloom({ t: 0.16, r: 1.4, alpha: 0.42, tone: 'shadow' }),
];

const SPEC = {
  fx_basic_loi_tu: () => [...flyBolt({ t: 0, dur: 0.2, size: 1.8, n: 3, gap: 0.8 }), coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 0.6 }), splatter({ t: 0.05, offset: [0, 1.1, 0], n: 6, speed: 3.5, life: 0.3, size: 0.06 })],
  // Lôi Ấn Kích (chiêu ký): niệm ở tay → tia gãy khúc mảnh bay tới mục tiêu → loang xám + vẩy + kim tuyến.
  skl_loi_an_kich: () => [...cast(), ...flyBolt({}), ...hit()],
  // Phích Lịch (đường 2×): tia gãy khúc dài xuyên hàng địch.
  skl_phich_lich: () => [
    ...cast(-0.25),
    ...flyBolt({ t: -0.05, dur: 0.3, size: 3, to: 'ahead', toOff: [0, 1.2, 9], n: 6, gap: 1.5 }),
    coreFlash({ t: 0.05, at: 'ahead', offset: [0, 1.2, 6], scale: 1 }),
    splatter({ t: 0.05, at: 'ahead', offset: [0, 1.1, 6], n: 16, speed: 5, size: 0.07 }),
    goldFleck({ t: 0.06, at: 'ahead', offset: [0, 1.2, 6], n: 8 }),
    inkBloom({ t: 0.16, at: 'ahead', offset: [0, 0.3, 6], r: 2, alpha: 0.35, tone: 'shadow' }),
  ],
  // Lôi Phạt: một tia gãy khúc có nhánh giáng từ trời xuống mục tiêu + loang xám.
  skl_loi_phat: () => [...cast(-0.25), ...zigStrike(0, 0, 0, { n: 6, step: 1.6, size: 2.2 }), ...ground(0, 0, 0.1, 1.5, 'target', 0.45)],
  // Lôi Hải (AoE): mưa tia mảnh quanh vùng, mỗi điểm một loang xám.
  skl_loi_hai: () => [
    ...cast(-0.25),
    ...[[0, 0], [2.4, 1.4], [-2.4, 1.2], [1.2, -2.2], [-1.4, -2], [3.2, -0.6]].flatMap(([x, z], i) => [...zigStrike(x, z, 0.02 + i * 0.05, { n: 5, step: 1.4, size: 1.9, fork: i % 2 === 0 }), ...ground(x, z, 0.02 + i * 0.05, 1, 'target', 0.32)]),
    inkBloom({ t: 0.1, r: 2.6, alpha: 0.3, tone: 'shadow', dur: 1.1 }),
  ],
  // Cửu Tiêu Thiên Lôi (ult): mưa tia mảnh từ trên, loang xám đậm lớn ở đất + giấy xé (không phải Z khổng lồ).
  skl_cuu_tieu_thien_loi: () => [
    ...cast(-0.4),
    inkBloom({ t: 0.0, r: 3, alpha: 0.38, tone: 'shadow', dur: 1.3 }),
    ...[[0, 0], [2.2, 1.8], [-2.2, 1.6], [1.6, -2.2], [-1.6, -2.4], [3.4, -0.4], [-3.4, -0.2], [0.8, 3], [-0.8, -3.2], [2.8, 3], [-2.8, 2.6]].flatMap(([x, z], i) => [...zigStrike(x, z, i * 0.04, { n: 6, step: 1.7, size: 2.1, fork: i % 2 === 0, soft: i > 4 }), ...(i < 6 ? ground(x, z, i * 0.04, 0.9, 'target', 0.3) : [])]),
    groundSprite('tm_tear', { t: 0.3, dur: 1, at: 'target', size: 5, alpha: 0.4 }),
    inkBloom({ t: 0.3, r: 2, alpha: 0.25, tone: 'shadow', dur: 1 }),
    splatter({ t: 0.25, offset: [0, 1, 0], n: 36, speed: 7, life: 0.5, size: 0.08 }),
    goldFleck({ t: 0.3, offset: [0, 1.4, 0], n: 16, speed: 5, life: 0.7, size: 0.035 }),
  ],
};

const HEAD = { fx_basic_loi_tu: { trigger: 'fx', fxKind: '~basic_loi_tu', palette: 'cuu_tieu_loi_kinh' } };
const DROP_SPRITES = new Set(['loi_cloud', 'loi_mark', 'loi_ground_arcs', 'loi_tablet']);

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(2000);
  const p = `packages/content/data/fx/${id}.json`;
  const t = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : { skill: id, ...(HEAD[id] ?? {}), events: [] };
  // Bỏ: mesh do bản này sinh (seed >= 2000) và mây/ấn/vòng đất cũ; decal vết cháy/nứt/ấn; hạt do recipes sinh. Giữ sprite tia sét gốc (`loi_bolt_*`, `loi_flash`, `loi_sparks`...) là hình riêng của họ lôi.
  t.events = t.events.filter(
    (e) =>
      !(e.type === 'mesh' && (e.seed ?? 0) >= 2000) &&
      !(e.type === 'mesh' && e.sprite && DROP_SPRITES.has(e.sprite)) &&
      !(e.type === 'decal' && ['crack', 'scorch', 'strike', 'rune'].includes(e.tex)) &&
      !(e.type === 'particles' && ((e.kind === 'dust' && e.grav === 9) || (e.kind === 'spark' && e.grav === 1.5))),
  );
  // Sprite gốc nằm trong vòng đời `FIX_BASE`: giữ nhưng chỉ ở chiêu chưa dựng lại hoàn toàn (loi_hai/cuu_tieu dùng hình dựng lại, bỏ sprite gốc để không chồng).
  if (['skl_loi_hai', 'skl_cuu_tieu_thien_loi', 'skl_loi_phat', 'skl_loi_an_kich', 'skl_phich_lich'].includes(id)) t.events = t.events.filter((e) => e.type !== 'mesh');
  // Ép bảng màu theo công pháp của hướng (bảng mặc định theo người ra chiêu = Kiếm tu lam).
  t.palette = 'cuu_tieu_loi_kinh';
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện mới`);
}
