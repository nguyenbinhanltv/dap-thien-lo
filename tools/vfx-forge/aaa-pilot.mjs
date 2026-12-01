#!/usr/bin/env node
// VFX chất lượng AAA (MẶC ĐỊNH từ 01/12, `?fxq=0` lùi; pilot của worker -369): sinh `<id>__aaa` từ timeline hiện hành (bản chính; bản `__sh` đã đổi thành bản chính ở R-10) bằng cách THÊM các lớp theo nhịp 5 pha
// của skill threejs-aaa-vfx-builder, trong khung Thủy Mặc (mực/giấy, KHÔNG neon, đỏ/cam chỉ cho vạch báo quái):
//   1. Tụ lực (anticipation): hạt hút vào tay + hình khối nhỏ (kiếm mờ / tia sét non) lớn dần ở tay, trước mốc trúng.
//   2. Khựng + khung va chạm (hold/impact): hitstop 80 ms (trần của schema), khung `impact` 2 khung.
//   3. Va chạm: chùm tia `spark_streak` (khối 3D, tỏa 360° và hất lên), nhát chéo `slash_cross` mỏng, lõi ngà `burst` nhỏ.
//   4. Dư âm (aftermath): vết mực `decal` trên đất, bụi mực bốc chậm, hạt tàn rơi.
// Chạy lại an toàn. Dùng: node tools/vfx-forge/aaa-pilot.mjs [id...]
import fs from 'node:fs';

const DIR = 'packages/content/data/fx/';
const LOI = new Set(['skl_loi_an_kich', 'skl_phich_lich']);
const HIT = new Set(['fx_hit_cut']);
export const PILOT = [...LOI, ...HIT];

/**
 * Điểm tụ lực = tay/mũi kiếm. Neo `self` của FxRunner đã ở ngang ngực (y + 1,15 m) nên độ cao tay là lệch nhẹ quanh 0; đặt 1,1 là cao hơn đầu (~2,2 m).
 * Dùng chung cho chiêu thí điểm (`layers`) và bản mở rộng (`layersFor`).
 */
const HAND = [0.45, 0.05, 0.55];

let seed = 9000;
const mesh = (shape, o) => ({ type: 'mesh', shape, sweep: 0, tone: 'body', alpha: 0.9, tier: 0, seed: seed++, ...o });

/** Chùm tia khối 3D xiên lên quanh điểm trúng: dài, dày, xen màu tối/thân để đọc được trên giấy sáng. */
function sparkBurst(n, t, { y = 1.2, len = 2.2, at = 'target' } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const yaw = Math.round((i * 360) / n + (i % 2 ? 13 : -9));
    const pitch = -(32 + ((i * 11) % 30));
    const l = i % 2 ? len : len * 0.7;
    out.push(mesh('spark_streak', { t, dur: 0.3 + (i % 3) * 0.05, at, offset: [0, y, 0], rot: [pitch, yaw, 0], scale: [0.5, 0.5, l * 0.5], scaleTo: [0.22, 0.22, l * 1.7], tone: i % 2 ? 'shadow' : 'body', alpha: 1, tier: 0 }));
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
    const hand = HAND;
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

// ---------------------------------------------------------------------------------------------------------------
// MỞ RỘNG (01/12, worker -378): mọi chiêu Pháp Lệnh của game idle. Mỗi hướng tu một HỌ hình (ngôn ngữ hình riêng);
// điểm neo lớp va chạm/dư âm lấy từ bản gốc (`impactAnchor`): `target` = đánh vào mục tiêu (va chạm ở ngực mục tiêu, thêm khựng + khung va chạm);
// `area` = chiêu theo vùng (hình nở tại vùng chiêu rơi); `ahead` = chiêu rơi phía trước (đường thẳng, trận đặt trước mặt); `self` = chiêu quanh mình (hỗ trợ, tư thế).
// Ba loại sau KHÔNG thêm khựng/khung va chạm. 7 chiêu thí điểm ở trên giữ nguyên công thức cũ.
// ---------------------------------------------------------------------------------------------------------------
/** Hướng tu → họ hình. */
export const FAMILY = { kiem_tu: 'kiem', tuyet_thuc: 'kiem', loi_tu: 'loi', dao_tu: 'dao', the_tu: 'the', co_than: 'the', hon_tu: 'hon', co_tu: 'co', dan_su: 'dan', cam_che_su: 'cam' };

/** Chiêu Pháp Lệnh của game idle → hướng tu (đọc `idle/tactics.json`). */
export function idleSkills() {
  const out = new Map();
  const walk = (o, path) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return void o.forEach((x) => walk(x, path));
    const p = o.path ?? path;
    for (const v of Object.values(o)) {
      if (typeof v === 'string' && v.startsWith('skl_')) out.set(v, p);
      else walk(v, p);
    }
  };
  walk(JSON.parse(fs.readFileSync('packages/content/data/idle/tactics.json', 'utf8')), '');
  return out;
}

/** Vài mảnh hình `shape` bắn tỏa từ điểm va chạm. */
function fling(shape, n, t, at, { y = 1.1, sc = 0.7, r = 1.6, tones = ['shadow', 'rim'] } = {}) {
  const out = [];
  for (let i = 0; i < n; i++)
    out.push(mesh(shape, { t, dur: 0.5, at, offset: [0, y, 0], rot: [-24 - i * 8, Math.round((i * 360) / n + 20), 0], scale: sc, scaleTo: sc * 1.5, tone: tones[i % tones.length], alpha: 0.95, tier: 0, move: { to: at, ease: 'out', offset: [Math.cos(i * 2.1) * r, 0.4, Math.sin(i * 2.1) * r] } }));
  return out;
}

/** Hình đứng (+Y, đáy y = 0) mọc quanh điểm đặt: `n` cái trên vòng bán kính `r`, lớn dần từ thấp lên cao. */
function sprout(shape, n, t, at, { r = 1.2, sc = 0.9, dur = 0.7, tone = 'shadow' } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.6;
    const k = sc * (1 - (i % 3) * 0.18);
    out.push(mesh(shape, { t: t + i * 0.03, dur, at, offset: [Math.cos(a) * r, 0, Math.sin(a) * r], rot: [0, Math.round((a * 180) / Math.PI), 0], scale: [k, k * 0.25, k], scaleTo: [k, k * 1.25, k], tone, alpha: 0.95, tier: 0 }));
  }
  return out;
}

const ANTIC = {
  kiem: [['blade_ghost', 1.7, 0.5, 'shadow'], ['slash_thin', 1.3, 0.3, 'rim']],
  loi: [['bolt_b', 1.2, 0.25, 'body'], ['bolt_c', 1.0, 0.2, 'shadow']],
  dao: [['blade_ghost', 2.1, 0.6, 'shadow'], ['slash_thick', 1.2, 0.3, 'rim']],
  the: [['shock_cone', 1.1, 0.25, 'shadow'], ['rubble_c', 0.9, 0.3, 'rim']],
  hon: [['rift_line', 1.0, 0.25, 'shadow'], ['petal_blade', 0.6, 0.2, 'body']],
  co: [['petal_blade', 0.7, 0.2, 'body'], ['spark_streak', 1.2, 0.3, 'shadow']],
  dan: [['pill_orb', 0.55, 0.16, 'body'], ['petal_blade', 0.55, 0.18, 'rim']],
  cam: [['rune_ring2', 0.9, 0.22, 'body'], ['rift_line', 1.2, 0.3, 'shadow']],
};

/**
 * Điểm neo của lớp va chạm/dư âm, lấy từ bản gốc: có sự kiện ở `target` → mục tiêu; không thì có sự kiện ở `area` → vùng chiêu rơi (chiêu đánh/hồi theo vùng:
 * `FxRunner.anchor` đưa `area` về vùng chiêu, KHÔNG phải người ra chiêu); không thì → quanh mình.
 */
export function impactAnchor(events) {
  if (events.some((e) => e.at === 'target')) return 'target';
  if (events.some((e) => e.at === 'area')) return 'area';
  return aheadOf(events) ? 'ahead' : 'self';
}

/**
 * Chiêu rơi PHÍA TRƯỚC người ra chiêu (đường thẳng, trận đặt phía trước): bản gốc neo `ahead`. Tính là chiêu phía trước khi từ mốc trúng trở đi có ít nhất
 * 3 sự kiện ở `ahead` hoặc chúng chiếm từ 30% số sự kiện có neo (một sự kiện `ahead` lẻ giữa chiêu quanh mình thì không tính). Trả khoảng lệch z (m) trung vị
 * của các sự kiện đó để lớp thêm vào rơi đúng chỗ; null nếu không phải.
 */
export function aheadOf(events) {
  const live = events.filter((e) => (e.t ?? 0) >= -0.05 && (e.at === 'ahead' || e.at === 'self'));
  const ahead = live.filter((e) => e.at === 'ahead');
  if (!ahead.length || (ahead.length < 3 && ahead.length < live.length * 0.3)) return null;
  const zs = ahead.map((e) => e.offset?.[2] ?? 0).sort((a, b) => a - b);
  return { z: zs[Math.floor(zs.length / 2)] };
}

function layersFor(id, fam, at, aheadZ = 0) {
  const onTarget = at === 'target';
  if (fam === 'kiem' && onTarget) return layers(id);
  const ev = [];
  // Neo `self` của FxRunner đã ở ngang ngực (y + 1,15): tay = lệch nhẹ ra trước ngang ngực.
  const hand = HAND;
  const chest = onTarget ? 1.3 : 1.0;
  // 1. Tụ lực neo tay: hạt hút + hai hình của họ co về tay.
  ev.push({ type: 'particles', kind: 'spark', t: -0.4, n: 22, at: 'self', offset: hand, speed: 3.2, spread: 1, life: 0.36, size: 0.08, tone: 'rim', inward: true, tier: 0 });
  ANTIC[fam].forEach(([shape, a, b, tone], i) => ev.push(mesh(shape, { t: -0.4 + i * 0.04, dur: 0.36 - i * 0.05, at: 'self', offset: hand, rot: [0, i * 90, i ? 35 : 0], scale: a, scaleTo: b, tone, alpha: i ? 0.85 : 0.7 })));
  // 3. Va chạm: silhouette khối của họ.
  const ground = { t: 0.02, dur: 0.9, at, offset: [0, 0.05, 0], rot: [0, 40, 0], scale: 2.2, scaleTo: 2.7, tone: 'shadow', alpha: 0.85 };
  if (fam === 'kiem') {
    // chiêu quanh mình của kiếm tu: vòng kiếm cắm quanh người + quạt kiếm
    ev.push(...sprout('blade_stuck', 6, 0, at, { r: 1.5, sc: 0.9, tone: 'body' }));
    ev.push(mesh('slash_fan', { t: 0, dur: 0.3, at, offset: [0, 1.0, 0], scale: 2.4, scaleTo: 3.0, tone: 'rim', alpha: 0.9 }));
  } else if (fam === 'loi') {
    for (const [k, shp] of [[0, 'bolt'], [0.05, 'bolt_b'], [0.1, 'bolt_c']]) ev.push(mesh(shp, { t: k, dur: 0.13, at, offset: [0, 0, 0], rot: [-90, k * 200, 0], scale: [1.3, 1.3, 5.2], tone: k === 0.05 ? 'core' : 'body', alpha: 0.95, tier: 0 }));
    ev.push(mesh('crack_radial', ground));
  } else if (fam === 'dao') {
    for (const [k, rz] of [[0, -28], [0.05, 34]]) ev.push(mesh('slash_thick', { t: k, dur: 0.26, at, offset: [0, chest, at === 'self' ? 1.5 : 0], rot: [0, 25 + k * 400, rz], scale: onTarget ? 3.4 : 2.4, scaleTo: onTarget ? 4.3 : 3.1, tone: k ? 'shadow' : 'body', alpha: 0.95, tier: 0 }));
    ev.push(...fling('rubble_a', 3, 0.02, at, { y: 0.4, sc: 0.5, r: 1.9 }));
    ev.push(mesh('rift_line', { t: 0.02, dur: 1.0, at, offset: [0, 0.05, -1.6], rot: [0, 0, 0], scale: [1.4, 1, 3.4], tone: 'shadow', alpha: 0.9 }));
  } else if (fam === 'the') {
    ev.push(mesh('shock_cone', { t: 0, dur: 0.34, at, offset: [0, 0.05, 0], scale: 1.0, scaleTo: 2.6, tone: 'body', alpha: 0.9, tier: 0 }));
    ev.push(...sprout('rock_spire', 3, 0.02, at, { r: 1.3, sc: 1.0, tone: 'shadow' }));
    ev.push(...fling('rubble_b', 3, 0.02, at, { y: 0.5, sc: 0.45, r: 2.0 }));
    ev.push(mesh('crack_radial', ground));
  } else if (fam === 'hon') {
    ev.push(...fling('petal_blade', 5, 0, at, { y: chest, sc: 0.45, r: 2.0, tones: ['shadow', 'body'] }));
    ev.push(mesh('slash_cross', { t: 0, dur: 0.26, at, offset: [0, chest, 0], rot: [0, 20, 15], scale: 1.3, scaleTo: 1.9, tone: 'shadow', alpha: 0.8, tier: 0 }));
    ev.push({ type: 'particles', kind: 'dust', t: 0.04, n: 18, at, offset: [0, 0.9, 0], speed: 1.2, spread: 1, life: 1.3, size: 0.22, tone: 'shadow', grav: -0.5, tier: 0 });
  } else if (fam === 'co') {
    ev.push(...fling('petal_blade', 6, 0, at, { y: chest - 0.3, sc: 0.4, r: 1.7, tones: ['body', 'shadow'] }));
    ev.push(...sparkBurst(4, 0.04, { y: 0.6, len: 1.4, at }));
    ev.push(mesh('crack_radial', { ...ground, scale: 1.6, scaleTo: 2.0 }));
  } else if (fam === 'dan') {
    ev.push(mesh('lotus_bloom', { t: 0, dur: 0.9, at, offset: [0, 0.05, 0], scale: 1.1, scaleTo: 1.7, sweep: 0.35, tone: 'body', alpha: 0.9, tier: 0 }));
    ev.push(...fling('petal_blade', 4, 0.05, at, { y: 0.8, sc: 0.35, r: 1.8, tones: ['rim', 'body'] }));
    ev.push(mesh('pill_orb', { t: -0.02, dur: 0.3, at, offset: [0, chest, 0], scale: 0.35, scaleTo: 0.6, tone: 'rim', alpha: 0.95, tier: 0 }));
  } else if (fam === 'cam') {
    ev.push(mesh('rune_ring2', { t: 0, dur: 0.9, at, offset: [0, 0.06, 0], scale: 1.5, scaleTo: 2.3, tone: 'body', alpha: 0.9, tier: 0 }));
    for (let i = 0; i < 3; i++) ev.push(mesh('rift_line', { t: 0.03 + i * 0.03, dur: 0.8, at, offset: [0, 0.05, 0], rot: [0, i * 120 + 15, 0], scale: [0.9, 1, 2.4], tone: 'shadow', alpha: 0.85 }));
    ev.push(...sprout('seal_block', 3, 0.05, at, { r: 1.6, sc: 0.45, dur: 0.6, tone: 'rim' }));
  }
  if (onTarget) {
    ev.push(mesh('sh_core', { t: -0.01, dur: 0.16, at, offset: [0, chest, 0], billboard: true, scale: 0.7, tone: 'core', alpha: 1, tier: 0 }));
    ev.push(...sparkBurst(6, 0, { len: 2.2, at }));
  }
  // 4. Dư âm: vết mực trên đất + bụi mực + tàn rơi.
  ev.push({ ...decalInk('strike', onTarget ? 1.8 : 2.2, 1.9, onTarget ? 0.85 : 0.6), at });
  ev.push({ type: 'particles', kind: 'dust', t: 0.1, n: 14, at, offset: [0, 0.3, 0], speed: 1.6, spread: 1, life: 1.1, size: 0.18, tone: 'shadow', grav: -0.3, tier: 0 });
  ev.push({ type: 'particles', kind: 'spark', t: 0.14, n: 10, at, offset: [0, 1.5, 0], speed: 1.6, spread: 1, life: 0.9, size: 0.05, tone: 'accent', grav: 2.4, tier: 1 });
  return ev.map((e) => grounded(e, at, aheadZ));
}

/**
 * Mọi lớp va chạm/dư âm ở trên được viết với độ cao TÍNH TỪ MẶT ĐẤT. FxRunner thì đặt `self`/`target` ở ngang ngực (y + 1,15) và `ground`/`area` sát đất,
 * nên: chiêu neo mục tiêu đổi sang `ground` (chân mục tiêu), chiêu theo vùng giữ `area`, chiêu quanh mình giữ `self` nhưng trừ 1,15 m. Lớp tụ lực (t < 0, ở tay) giữ nguyên.
 */
function grounded(e, at, aheadZ = 0) {
  if ((e.t ?? 0) < -0.05 && e.at === 'self') return e;
  if (e.at !== at) return e;
  const g = at === 'target' ? 'ground' : at;
  // `self` và `ahead` của FxRunner đều ở ngang ngực (y + 1,15); `ahead` còn cộng khoảng lệch z của bản gốc để rơi đúng chỗ chiêu rơi.
  const chestAnchor = at === 'self' || at === 'ahead';
  const y = (h) => +(chestAnchor ? h - 1.15 : h).toFixed(2);
  const z = (v) => (at === 'ahead' ? +(v + aheadZ).toFixed(2) : v);
  const out = { ...e, at: g };
  if (e.offset) out.offset = [e.offset[0], y(e.offset[1]), z(e.offset[2])];
  else if (chestAnchor && e.type !== 'decal') out.offset = [0, -1.15, z(0)];
  else if (at === 'ahead') out.offset = [0, 0, z(0)];
  if (e.move) out.move = { ...e.move, to: e.move.to === at ? g : e.move.to, ...(at === 'ahead' && e.move.to === at ? { ahead: 1.2 } : {}), ...(e.move.offset ? { offset: [e.move.offset[0], y(e.move.offset[1]), z(e.move.offset[2])] } : {}) };
  // `move.to: 'ahead'` mặc định lấy 8 m (điểm xuất phát lấy 1,2 m): không đặt `ahead: 1.2` thì mảnh văng phóng thẳng ~7 m ra trước thay vì tỏa quanh điểm chiêu rơi.
  return out;
}

const SKILL_PATH = idleSkills();
const args = process.argv.slice(2);
/** `--path a,b`: sinh mọi chiêu idle của các hướng tu đó; `--all`: mọi hướng; không cờ: 7 chiêu thí điểm; còn lại là danh sách id. */
const pathArg = args.includes('--path') ? args[args.indexOf('--path') + 1].split(',') : args.includes('--all') ? Object.keys(FAMILY) : null;
const ids = pathArg ? [...SKILL_PATH].filter(([, p]) => pathArg.includes(p)).map(([k]) => k) : args.length ? args : PILOT;
for (const id of ids) {
  // Chiêu Kiếm tu dùng bản `<id>__kiem` (bộ VFX Kiếm tu), không còn timeline gốc/__aaa để sinh từ đó.
  if (!fs.existsSync(`${DIR}${id}.json`) && fs.existsSync(`${DIR}${id}__kiem.json`)) continue;
  seed = 9000;
  const base = JSON.parse(fs.readFileSync(`${DIR}${id}.json`, 'utf8'));
  const pilot = PILOT.includes(id);
  const fam = FAMILY[SKILL_PATH.get(id)];
  if (!pilot && !fam) throw new Error(`${id}: không thuộc Pháp Lệnh idle nào, không biết họ hình`);
  const anchor = impactAnchor(base.events);
  // Khựng 80 ms + khung va chạm chỉ thêm cho chiêu đánh vào MỘT mục tiêu; chiêu theo vùng (có cả hồi máu, trận) và chiêu quanh mình giữ nhịp của bản gốc.
  const strike = pilot || anchor === 'target';
  const events = base.events.map((e) => (e.type === 'hitstop' && strike ? { ...e, ms: Math.min(80, Math.max(e.ms, 80)) } : e));
  if (strike && !HIT.has(id) && !id.startsWith('fx_basic_') && !events.some((e) => e.type === 'impact')) events.push({ type: 'impact', t: 0, frames: 2, tint: 'cool', tier: 1 });
  const out = { ...base, skill: `${id}__aaa`, events: [...events, ...(pilot ? layers(id) : layersFor(id, fam, anchor, aheadOf(base.events)?.z ?? 0))] };
  delete out.replaces;
  fs.writeFileSync(`${DIR}${id}__aaa.json`, JSON.stringify(out, null, 2) + '\n');
  console.log(`${id}__aaa: ${out.events.length} sự kiện`);
}
