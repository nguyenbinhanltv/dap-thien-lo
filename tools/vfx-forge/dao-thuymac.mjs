#!/usr/bin/env node
// VFX Thủy Mặc — Đao tu (CẬN CHIẾN, kế hoạch mục 10, concept `concept_dao_tu_v01`): chém nặng đầu cọ dày đuôi khô bám cung đòn, va chạm nặng tại mục tiêu
// (lõi ngà, vẩy mực, kim tuyến, hitstop sẵn có), nứt đất = vòng giấy xé + loang. Dùng atlas `tm` của Kiếm tu (nét cọ `tm_brush_*`, `tm_tear`, `tm_bloom`), màu thép lạnh `kim`.
//   fx_basic_dao_tu (đòn thường), skl_bao_nhan (khe 2), skl_hoanh_dao (khe 1), skl_doan_luu (khe 3), skl_liet_dia_tram (khe 0, AoE), skl_tram_son_dao (ult).
// Chạy lại an toàn (bỏ mesh, decal crack/scorch/rune, hạt do recipes sinh). Dùng: node tools/vfx-forge/dao-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, brushTriplet, coreFlash, goldFleck, groundSprite, inkBloom, resetSeed, splatter, standSprite } from './recipes-thuymac.mjs';

const BW = 0.5; // BRUSH_WIDTH
const r2 = (x) => Math.round(x * 100) / 100;
const tline = (tex, { len, wid, ...o }) => brushStroke({ sprite: `tm_brush_${tex}`, scale: [r2(wid / BW), 1, len], ...o });
/** Nứt đất: vòng giấy xé phẳng + loang, nhỏ và nhạt (chừa giấy). */
const crack = (o = {}) => [groundSprite('tm_tear', { size: 4, alpha: 0.55, ...o }), inkBloom({ r: 1.3, alpha: 0.3, t: (o.t ?? 0) + 0.04, at: o.at ?? 'target', offset: o.offset })];

/** Nét chém NGANG màn hình: dải chạy theo trục X của khung hướng nhìn (xoay y 90), căn giữa mục tiêu; `tilt` nghiêng thêm quanh trục nhìn. */
const across = (tex, { len, wid, tilt = 0, dx = 0, dz = 0, y = 1.2, ...o }) =>
  tline(tex, { len, wid, rot: [0, 90, tilt], offset: [r2(dx - len / 2), y, dz], ...o });

const SPEC = {
  // Đòn thường: một nhát chém nặng ngắn ngang mục tiêu.
  fx_basic_dao_tu: () => [
    across(2, { len: 3.6, wid: 2.6, tilt: -12, t: 0, dur: 0.26, at: 'target', sweep: 0.3, erodeFrom: 0.45, alpha: 0.98 }),
    coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 1 }),
    splatter({ t: 0, offset: [0, 1.1, 0], n: 8, speed: 4, life: 0.3, size: 0.08 }),
  ],
  // Bạo Nhận (chiêu ký): một nhát cung dày bổ ngang qua mục tiêu, vẩy mực + kim tuyến, nứt nhỏ.
  skl_bao_nhan: () => [
    ...brushTriplet({ tex: 'tm_brush_2', arc: true, at: 'target', offset: [0, 1.2, -0.8], rot: [0, 0, 0], scale: 6, scaleTo: 7.5, hit: { at: 'target', offset: [0, 1.2, 0] }, anticipation: 0.12 }),
    ...crack({ t: 0.03, size: 3 }),
  ],
  // Hoành Đao: nét ngang dài quét qua cả hàng địch.
  skl_hoanh_dao: () => [
    across(1, { len: 11, wid: 4, t: -0.08, dur: 0.4, at: 'ahead', dz: 4, sweep: 0.4, erodeFrom: 0.45, alpha: 0.98 }),
    across(3, { len: 9, wid: 2.4, dz: 3.4, y: 0.8, t: 0, dur: 0.34, at: 'ahead', sweep: 0.4, erodeFrom: 0.4, alpha: 0.6, tier: 1 }),
    coreFlash({ t: 0.03, at: 'ahead', offset: [0, 1.2, 4], scale: 1.6 }),
    splatter({ t: 0, at: 'ahead', offset: [0, 1.1, 4], n: 22, speed: 6 }),
    goldFleck({ t: 0.02, at: 'ahead', offset: [0, 1.2, 4], n: 8 }),
    inkBloom({ t: 0.16, at: 'ahead', offset: [0, 0.3, 4], r: 2.2, alpha: 0.3 }),
  ],
  // Đoạn Lưu: nhát ngược nhanh, vệt mảnh đuôi dài.
  skl_doan_luu: () => [
    across(3, { len: 5.5, wid: 2.6, rev: true, tilt: 14, t: -0.2, dur: 0.3, at: 'target', sweep: 0.35, erodeFrom: 0.4, alpha: 0.95 }),
    coreFlash({ t: 0.03, offset: [0, 1.1, 0], scale: 1.1 }),
    splatter({ t: 0, offset: [0, 1.1, 0], n: 12, speed: 5 }),
    goldFleck({ t: 0.02, offset: [0, 1.1, 0], n: 5 }),
    inkBloom({ t: 0.16, r: 1, alpha: 0.28 }),
  ],
  // Liệt Địa Trảm (AoE): nhát bổ ngang, đất nứt tỏa mạng nứt mực + đường kim tuyến, loang xám, giấy xé.
  skl_liet_dia_tram: () => [
    across(2, { len: 6, wid: 3.6, tilt: -8, t: -0.15, dur: 0.32, at: 'target', y: 1.4, sweep: 0.3, erodeFrom: 0.45, alpha: 0.98 }),
    across(1, { len: 6, wid: 2.4, tilt: -8, t: -0.13, dur: 0.3, at: 'target', y: 1.3, sweep: 0.3, erodeFrom: 0.4, alpha: 0.9, tone: 'shadow', tier: 1 }),
    coreFlash({ t: 0.03, offset: [0, 1.2, 0], scale: 1.8 }),
    groundSprite('tm_crack_net', { t: 0.04, dur: 1.3, size: 6.2, alpha: 0.8, tone: 'shadow', yaw: 20, erodeFrom: 0.5 }),
    groundSprite('tm_crack_net', { t: 0.06, dur: 1.3, size: 4.8, alpha: 0.85, tone: 'accent', yaw: 20, offset: [0, 0.4, 0], erodeFrom: 0.55 }),
    ...crack({ t: 0.05, size: 5, alpha: 0.45 }),
    splatter({ t: 0, offset: [0, 0.8, 0], n: 26, speed: 7 }),
    goldFleck({ t: 0.03, offset: [0, 1, 0], n: 12 }),
    inkBloom({ t: 0.3, r: 1.4, alpha: 0.2, dur: 0.8 }),
  ],
  // Trảm Sơn Đao (ult): vòng cung cọ ĐỨNG đậm bổ xuống (sprite cung quay mặt camera), đất toác dài viền kim tuyến, giấy xé bay.
  skl_tram_son_dao: () => [
    brushStroke({ arc: true, sprite: 'tm_brush_4', t: -0.25, dur: 0.5, at: 'target', offset: [0, 1.4, -1.5], rot: [0, 0, 0], scale: 10, scaleTo: 11.5, alpha: 0.8, sweep: 0.45, erodeFrom: 0.55, tone: 'shadow' }),
    standSprite('tm_arc_v', { t: -0.15, dur: 0.75, at: 'target', offset: [-3.2, 3.4, -1.5], size: 8.4, sizeTo: 9.4, alpha: 0.95, erodeFrom: 0.45, tone: 'shadow' }),
    standSprite('tm_arc_v', { t: -0.12, dur: 0.7, at: 'target', offset: [-2.8, 3.3, -1.5], size: 8, sizeTo: 9, alpha: 0.6, erodeFrom: 0.4, tone: 'body' }),
    coreFlash({ t: 0.03, offset: [0, 1.3, 0], scale: 2.8 }),
    groundSprite('tm_cleft', { t: 0.04, dur: 1.4, size: 12, alpha: 0.95, tone: 'shadow', yaw: 0, offset: [0, 0.3, 0], erodeFrom: 0.5 }),
    groundSprite('tm_cleft_edge', { t: 0.06, dur: 1.4, size: 12, alpha: 0.98, tone: 'accent', yaw: 0, offset: [0, 0.4, 0], erodeFrom: 0.55 }),
    groundSprite('tm_crack_net', { t: 0.05, dur: 1.2, size: 7, alpha: 0.8, tone: 'shadow', yaw: 70, offset: [0, 0.35, 0], erodeFrom: 0.5 }),
    groundSprite('tm_tear', { t: 0.06, dur: 1.1, size: 6, alpha: 0.5, yaw: 15 }),
    inkBloom({ t: 0.08, r: 1.8, alpha: 0.28 }),
    inkBloom({ t: 0.24, r: 1.3, alpha: 0.16, dur: 1 }),
    splatter({ t: 0, offset: [0, 1, 0], n: 40, speed: 8, life: 0.5, size: 0.09 }),
    goldFleck({ t: 0.03, offset: [0, 1.4, 0], n: 22, speed: 5, life: 0.8, size: 0.04 }),
  ],
};

const HEAD = { fx_basic_dao_tu: { trigger: 'fx', fxKind: '~basic_dao_tu', palette: 'liet_nhan_dao_kinh' } };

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
  // Ép bảng màu theo công pháp của hướng (bảng mặc định theo người ra chiêu = Kiếm tu lam).
  t.palette = 'liet_nhan_dao_kinh';
  const evs = SPEC[id]().flat();
  if (t.trigger === 'fx') for (const e of evs) e.t = Math.max(0, e.t);
  t.events.push(...evs);
  fs.writeFileSync(p, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${evs.length} sự kiện mới`);
}
