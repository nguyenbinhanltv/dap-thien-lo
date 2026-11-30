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

/** Chùm tia khối 3D tỏa quanh điểm trúng: `n` tia, góc ngẩng thay đổi, dài ngắn xen kẽ. */
function sparkBurst(n, t, { at = 'target', y = 1.2, len = 1.6, tone = 'body', tier = 0 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const yaw = Math.round((i * 360) / n + (i % 2 ? 11 : -7));
    const pitch = -(14 + ((i * 7) % 22));
    const l = i % 2 ? len : len * 0.66;
    out.push(mesh('spark_streak', { t, dur: 0.22 + (i % 3) * 0.04, at, offset: [0, y, 0], rot: [pitch, yaw, 0], scale: [0.34, 0.34, l], scaleTo: [0.2, 0.2, l * 2], tone, alpha: 1, tier }));
  }
  return out;
}

function layers(id) {
  const loi = LOI.has(id);
  const hit = HIT.has(id);
  const basic = id.startsWith('fx_basic_');
  const small = hit || basic;
  const ev = [];
  // 1. Tụ lực (không cho đòn thường / va chạm: chúng ngắn).
  if (!small) {
    ev.push({ type: 'particles', kind: 'spark', t: -0.34, n: 16, at: 'self', offset: [0.45, 1.15, 0.55], speed: 2.6, spread: 1, life: 0.3, size: 0.06, tone: 'rim', inward: true, tier: 0 });
    if (loi) ev.push(mesh('bolt_b', { t: -0.3, dur: 0.28, at: 'self', offset: [0.45, 1.15, 0.7], rot: [0, 0, 0], scale: 0.35, scaleTo: 0.8, tone: 'core', alpha: 0.7 }));
    else ev.push(mesh('blade_ghost', { t: -0.3, dur: 0.28, at: 'self', offset: [0.4, 1.1, 0.6], rot: [0, 0, 0], scale: 0.5, scaleTo: 0.95, tone: 'rim', alpha: 0.45, tier: 1 }));
  }
  // 3. Va chạm: tia khối + nhát chéo mỏng + lõi ngà ngắn.
  ev.push(...sparkBurst(small ? 4 : 6, small ? -0.02 : 0, { len: small ? 1.1 : 1.7 }));
  if (!hit) ev.push(mesh('slash_cross', { t: 0, dur: 0.2, at: 'target', offset: [0, 1.3, 0], rot: [0, 0, 0], billboard: true, scale: small ? 1.4 : 2.4, tone: loi ? 'rim' : 'body', alpha: 0.95, tier: 0 }));
  // 4. Dư âm: vết mực + bụi mực bốc chậm + tàn rơi (chỉ chiêu, không đòn thường).
  if (!small) {
    ev.push({ type: 'decal', tex: 'strike', ink: true, t: 0.04, at: 'target', r: 1.1, grow: 0.08, dur: 1.5, tone: 'shadow', alpha: 0.7, tier: 0 });
    ev.push({ type: 'particles', kind: 'dust', t: 0.1, n: 10, at: 'target', offset: [0, 0.3, 0], speed: 1.1, spread: 1, life: 0.9, size: 0.12, tone: 'shadow', grav: -0.4, tier: 1 });
    ev.push({ type: 'particles', kind: 'spark', t: 0.12, n: 8, at: 'target', offset: [0, 1.4, 0], speed: 1.4, spread: 1, life: 0.8, size: 0.04, tone: 'accent', grav: 2.2, tier: 1 });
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
