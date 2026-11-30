#!/usr/bin/env node
// Pilot VFX chất lượng AAA (`?fxq=aaa`, worker -369): sinh `<id>__aaa` từ timeline hiện hành (ưu tiên bản `__sh`) bằng cách THÊM các lớp theo nhịp 5 pha
// của skill threejs-aaa-vfx-builder, trong khung Thủy Mặc (mực/giấy, KHÔNG neon, đỏ/cam chỉ cho vạch báo quái):
//   1. Tụ lực (anticipation): hạt hút vào tay + hình khối nhỏ (kiếm mờ / tia sét non) lớn dần ở tay, trước mốc trúng.
//   2. Khựng + khung va chạm (hold/impact): hitstop 80 ms (trần của schema), khung `impact` 2 khung.
//   3. Va chạm: chùm tia `spark_streak` (khối 3D, tỏa 360° và hất lên), nhát chéo `slash_cross` mỏng, lõi ngà `burst` nhỏ.
//   4. Dư âm (aftermath): vết mực `decal` trên đất, bụi mực bốc chậm, hạt tàn rơi.
// Chạy lại an toàn. Dùng: node tools/vfx-forge/aaa-pilot.mjs [id...]
import fs from 'node:fs';

const DIR = 'packages/content/data/fx/';
const KIEM = new Set(['skl_kiem_khi_tram', 'skl_phi_kiem_truy_hon', 'skl_thien_kiem_vu', 'fx_basic_kiem_tu']);
const LOI = new Set(['skl_loi_an_kich', 'skl_phich_lich']);
const HIT = new Set(['fx_hit_cut']);
export const PILOT = [...KIEM, ...LOI, ...HIT];

let seed = 9000;
const mesh = (shape, o) => ({ type: 'mesh', shape, sweep: 0, tone: 'body', alpha: 0.9, tier: 0, seed: seed++, ...o });

/** Chùm tia khối 3D xiên lên quanh điểm trúng: dài, dày, xen màu tối/thân để đọc được trên giấy sáng. */
function sparkBurst(n, t, { y = 1.2, len = 2.2 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const yaw = Math.round((i * 360) / n + (i % 2 ? 13 : -9));
    const pitch = -(32 + ((i * 11) % 30));
    const l = i % 2 ? len : len * 0.7;
    out.push(mesh('spark_streak', { t, dur: 0.3 + (i % 3) * 0.05, at: 'target', offset: [0, y, 0], rot: [pitch, yaw, 0], scale: [0.5, 0.5, l * 0.5], scaleTo: [0.22, 0.22, l * 1.7], tone: i % 2 ? 'shadow' : 'body', alpha: 1, tier: 0 }));
  }
  return out;
}

/** Mảnh lưỡi khối mỏng bắn ra từ điểm trúng. */
function shards(n, t, { y = 1.1, sc = 0.7 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++)
    out.push(mesh('blade_flying', { t, dur: 0.5, at: 'target', offset: [0, y, 0], rot: [-24 - i * 8, Math.round((i * 360) / n + 20), 0], scale: sc, scaleTo: sc * 1.5, tone: i % 2 ? 'shadow' : 'rim', alpha: 0.95, tier: 0, move: { to: 'target', ease: 'out', offset: [Math.cos(i * 2.1) * 1.6, 0.4, Math.sin(i * 2.1) * 1.6] } }));
  return out;
}

const decalInk = (tex, r, dur, alpha, o = {}) => ({ type: 'decal', tex, ink: true, t: 0.03, at: 'target', r, grow: 0.08, dur, tone: 'shadow', alpha, tier: 0, ...o });

function layers(id) {
  const loi = LOI.has(id);
  const hit = HIT.has(id);
  const basic = id.startsWith('fx_basic_');
  const small = hit || basic;
  const big = id === 'skl_kiem_khi_tram' || id === 'skl_phi_kiem_truy_hon';
  const ev = [];
  // 1. Tụ lực NEO tay/mũi kiếm: khối lưỡi/tia co về điểm tay (lớn → nhỏ) rồi bung ở mốc trúng; hạt hút vào cùng điểm.
  if (!small) {
    const hand = [0.45, 1.1, 0.55];
    ev.push({ type: 'particles', kind: 'spark', t: -0.4, n: 26, at: 'self', offset: hand, speed: 3.2, spread: 1, life: 0.36, size: 0.08, tone: 'rim', inward: true, tier: 0 });
    if (loi) {
      ev.push(mesh('bolt_b', { t: -0.4, dur: 0.36, at: 'self', offset: hand, rot: [0, 0, 30], scale: 1.2, scaleTo: 0.25, tone: 'body', alpha: 0.9 }));
      ev.push(mesh('bolt_c', { t: -0.36, dur: 0.32, at: 'self', offset: hand, rot: [0, 90, -40], scale: 1.0, scaleTo: 0.2, tone: 'shadow', alpha: 0.8 }));
    } else {
      ev.push(mesh('blade_ghost', { t: -0.4, dur: 0.36, at: 'self', offset: hand, rot: [0, 0, 0], scale: 1.7, scaleTo: 0.5, tone: 'shadow', alpha: 0.7 }));
      ev.push(mesh('slash_thin', { t: -0.36, dur: 0.3, at: 'self', offset: hand, rot: [0, 0, 35], scale: 1.3, scaleTo: 0.3, tone: 'rim', alpha: 0.85 }));
    }
  }
  // 3. Va chạm: silhouette khối.
  if (loi) {
    // cột sét khối ba biến thể chập chờn, dựng đứng từ đất tới trời (lib `bolt*` dọc +Z → xoay -90° quanh x thành dọc +Y).
    for (const [k, shp] of [[0, 'bolt'], [0.05, 'bolt_b'], [0.1, 'bolt_c']])
      ev.push(mesh(shp, { t: k, dur: 0.13, at: 'target', offset: [0, 0, 0], rot: [-90, k * 200, 0], scale: [1.3, 1.3, 5.2], tone: k === 0.05 ? 'core' : 'body', alpha: 0.95, tier: 0 }));
    ev.push(mesh('crack_radial', { t: 0.02, dur: 0.9, at: 'target', offset: [0, 0.05, 0], rot: [0, 40, 0], scale: 2.4, scaleTo: 2.9, tone: 'shadow', alpha: 0.85 }));
  } else {
    if (big) ev.push(mesh('blade_giant', { t: -0.14, dur: 0.3, at: 'ahead', offset: [0, 1.25, 0.4], rot: [0, 0, 0], scale: 1.6, scaleTo: 2.0, tone: 'shadow', alpha: 0.55, tier: 0, move: { to: 'target', ease: 'out' } }));
    ev.push(mesh('slash_thick', { t: 0, dur: 0.24, at: 'target', offset: [0, 1.3, 0], rot: [0, 25, -28], scale: small ? 2.0 : 3.2, scaleTo: small ? 2.5 : 4.0, tone: 'body', alpha: 0.95, tier: 0 }));
    ev.push(...shards(small ? 2 : 4, 0.0, { sc: small ? 0.5 : 0.8 }));
  }
  // Lõi HDR nhỏ ngay khung va chạm (≤ 5% màn, HDR ≤ 1,6).
  ev.push(mesh('sh_core', { t: -0.01, dur: 0.16, at: 'target', offset: [0, 1.3, 0], billboard: true, scale: small ? 0.45 : 0.7, tone: 'core', alpha: 1, tier: 0 }));
  ev.push(...sparkBurst(small ? 5 : 7, small ? -0.02 : 0, { len: small ? 1.6 : 2.4 }));
  // 4. Dư âm: vết mực trên đất + bụi mực + tàn (chỉ chiêu).
  if (!small) {
    ev.push(decalInk('strike', 1.8, 1.9, 0.85));
    ev.push(decalInk('crack', 1.3, 1.6, 0.7, { t: 0.06, yaw: 35 }));
    ev.push({ type: 'particles', kind: 'dust', t: 0.1, n: 16, at: 'target', offset: [0, 0.3, 0], speed: 1.6, spread: 1, life: 1.1, size: 0.18, tone: 'shadow', grav: -0.3, tier: 0 });
    ev.push({ type: 'particles', kind: 'spark', t: 0.14, n: 12, at: 'target', offset: [0, 1.5, 0], speed: 1.6, spread: 1, life: 0.9, size: 0.05, tone: 'accent', grav: 2.4, tier: 1 });
  }
  return ev;
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : PILOT;
for (const id of ids) {
  seed = 9000;
  const shp = `${DIR}${id}__sh.json`;
  const base = JSON.parse(fs.readFileSync(fs.existsSync(shp) ? shp : `${DIR}${id}.json`, 'utf8'));
  const events = base.events.map((e) => (e.type === 'hitstop' ? { ...e, ms: Math.min(80, Math.max(e.ms, 80)) } : e));
  if (!HIT.has(id) && !id.startsWith('fx_basic_') && !events.some((e) => e.type === 'impact')) events.push({ type: 'impact', t: 0, frames: 2, tint: 'cool', tier: 1 });
  const out = { ...base, skill: `${id}__aaa`, events: [...events, ...layers(id)] };
  delete out.replaces;
  fs.writeFileSync(`${DIR}${id}__aaa.json`, JSON.stringify(out, null, 2) + '\n');
  console.log(`${id}__aaa: ${out.events.length} sự kiện`);
}
