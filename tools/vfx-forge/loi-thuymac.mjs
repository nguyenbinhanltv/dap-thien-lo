#!/usr/bin/env node
// VFX Thủy Mặc — Lôi tu (TẦM XA, kế hoạch mục 10, concept `concept_loi_tu_v01`): cue niệm ở tay, tia sét BAY có quỹ đạo đọc được (đầu sét + đuôi mực khô), điểm trúng nhẹ
// (lõi ngà, vẩy mực, kim tuyến, loang nhạt). Giữ các sprite tia sét `loi_*` đã có (tím mực nhờ bảng Thủy Mặc), BỎ decal vết cháy/nứt/ấn và mây `loi_cloud`
// (trên giấy ra mảng đen + xúc tu che mục tiêu), thêm nét cọ vân `tm_brush_*`, loang `tm_bloom`.
//   skl_loi_an_kich (khe 3), skl_phich_lich (khe 2), skl_loi_phat (khe 1), skl_loi_hai (khe 0, AoE), skl_cuu_tieu_thien_loi (ult), fx_basic_loi_tu (đòn thường).
// Chạy lại an toàn: bỏ mesh seed >= 2000 và hạt do recipes sinh. Dùng: node tools/vfx-forge/loi-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, coreFlash, goldFleck, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5;
const r2 = (x) => Math.round(x * 100) / 100;
/** Cue niệm: nét cọ cuộn mảnh tụ vào bàn tay (≤ 0,3 s trước khi bắn). */
const cast = (t = -0.3) => [
  brushStroke({ arc: true, sprite: 'tm_brush_4', t, dur: 0.32, at: 'self', offset: [0.5, 1.4, 0.9], rot: [0, 0, 20], scale: 2.4, alpha: 0.75, sweep: 0.6, erodeFrom: 0.5, tier: 1 }),
  brushStroke({ arc: true, sprite: 'tm_brush_6', rev: true, t: t + 0.05, dur: 0.28, at: 'self', offset: [-0.4, 1.2, 0.9], rot: [0, 180, -20], scale: 2, alpha: 0.6, sweep: 0.6, erodeFrom: 0.5, tier: 1 }),
];
/** Tia sét bay từ tay tới mục tiêu: đầu sét (sprite zigzag) + đuôi mực khô (nét cọ đầu giọt mực ở mũi). */
const flyBolt = ({ t = -0.05, dur = 0.26, sprite = 'tm_bolt_h', size = 4.2, tail = 8, to = 'target', toOff = [0, 1.2, 0] } = {}) => [
  standSprite(sprite, { t, dur, at: 'self', offset: [0, 1.4, 1], size, alpha: 0.98, erodeFrom: 0.7, tone: 'body', align: 'aim', rot: [0, 0, 180], move: { to, offset: toOff, ease: 'in' } }),
  brushStroke({ sprite: 'tm_brush_6', rev: true, scale: [r2(1.3 / BW), 1, tail], t, dur: dur + 0.06, at: 'self', offset: [0, 1.4, r2(1 - tail)], sweep: 0.5, erodeFrom: 0.5, alpha: 0.85, tier: 1, move: { to, offset: [toOff[0], toOff[1], r2(toOff[2] - tail + 0.5)], ease: 'in' } }),
];
const hit = (o = {}) => [
  coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 1.5, ...o }),
  splatter({ t: 0, offset: [0, 1.1, 0], n: 16, speed: 5, ...o }),
  goldFleck({ t: 0.02, offset: [0, 1.2, 0], n: 8, ...o }),
  inkBloom({ t: 0.16, r: 1.3, alpha: 0.35 }),
];
/** Tia sét rơi từ trên xuống (sprite phân nhánh đứng, đầu ở trên), kèm loang. */
const strike = (x, z, t, sprite = 'tm_bolt_fork', size = 7, at = 'target', extras = true) => [
  standSprite(sprite, { t, dur: 0.3, at, offset: [x, r2(size / 2 - 0.1), z], size, alpha: 0.98, erodeFrom: 0.3, tone: 'body' }),
  ...(extras ? [coreFlash({ t: t + 0.03, at, offset: [x, 0.8, z], scale: 1.1 }), inkBloom({ t: t + 0.12, at, offset: [x, 0.3, z], r: 0.9, alpha: 0.35 })] : []),
];

const SPEC = {
  fx_basic_loi_tu: () => [...flyBolt({ t: 0, dur: 0.2, size: 2.6, tail: 4 }), coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 0.9 }), splatter({ t: 0, offset: [0, 1.1, 0], n: 6, speed: 3.5, life: 0.3, size: 0.07 })],
  // Lôi Ấn Kích (chiêu ký): niệm ở tay → một tia sét zigzag bay thẳng tới mục tiêu.
  skl_loi_an_kich: () => [...cast(), ...flyBolt({}), ...hit()],
  // Phích Lịch (đường 2×): tia sét dài xuyên hàng địch.
  skl_phich_lich: () => [
    ...cast(-0.25),
    ...flyBolt({ t: -0.05, dur: 0.3, size: 5.2, tail: 11, to: 'ahead', toOff: [0, 1.2, 9] }),
    coreFlash({ t: 0.03, at: 'ahead', offset: [0, 1.2, 6], scale: 1.6 }),
    splatter({ t: 0, at: 'ahead', offset: [0, 1.1, 6], n: 20, speed: 6 }),
    goldFleck({ t: 0.02, at: 'ahead', offset: [0, 1.2, 6], n: 10 }),
    inkBloom({ t: 0.16, at: 'ahead', offset: [0, 0.3, 6], r: 2, alpha: 0.3 }),
  ],
  // Lôi Phạt: một tia sét phân nhánh giáng từ trên xuống mục tiêu.
  skl_loi_phat: () => [...cast(-0.25), ...strike(0, 0, 0, 'tm_bolt_fork', 5.6), splatter({ t: 0, offset: [0, 1, 0], n: 14, speed: 5 }), goldFleck({ t: 0.03, offset: [0, 1.2, 0], n: 8 }), inkBloom({ t: 0.18, r: 1.4, alpha: 0.3 })],
  // Lôi Hải (AoE): năm tia giáng quanh vùng, loang ở mỗi điểm.
  skl_loi_hai: () => [
    ...cast(-0.25),
    ...[[0, 0], [2.4, 1.4], [-2.4, 1.2], [1.2, -2.2], [-1.4, -2]].flatMap(([x, z], i) => strike(x, z, 0.02 + i * 0.05, i % 2 ? 'tm_bolt_v' : 'tm_bolt_fork', 4.6, 'target')),
    splatter({ t: 0.05, offset: [0, 0.8, 0], n: 24, speed: 6 }),
    goldFleck({ t: 0.08, offset: [0, 1, 0], n: 12 }),
  ],
  // Cửu Tiêu Thiên Lôi (ult): chín tia giáng từ trời xuống vùng, loang rộng viền sậm, giấy xé.
  skl_cuu_tieu_thien_loi: () => [
    ...cast(-0.4),
    ...[[0, 0], [2.2, 1.8], [-2.2, 1.6], [1.6, -2.2], [-1.6, -2.4], [3.4, -0.4], [-3.4, -0.2], [0.8, 3], [-0.8, -3.2]].flatMap(([x, z], i) => strike(x, z, 0.0 + i * 0.045, i % 3 ? 'tm_bolt_fork' : 'tm_bolt_v', i === 0 ? 6.4 : 5, 'target', i < 3)),
    inkBloom({ t: 0.08, r: 2.4, alpha: 0.32 }),
    inkBloom({ t: 0.24, r: 1.6, alpha: 0.18, dur: 1 }),
    splatter({ t: 0.05, offset: [0, 1, 0], n: 40, speed: 8, life: 0.5, size: 0.09 }),
    goldFleck({ t: 0.08, offset: [0, 1.4, 0], n: 18, speed: 5, life: 0.7, size: 0.035 }),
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
