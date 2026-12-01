#!/usr/bin/env node
// Pilot VFX shader-first (`?fxsh=1`, render/vfx/shaderFx.ts): sinh timeline `<chiêu>__sh` từ timeline Thủy Mặc hiện có.
// Giữ MỌI sự kiện không phải nét cọ/sprite vẽ tay (âm, hitstop, rung, hạt, lõi ngà `burst`...), bỏ mesh `brush`/`brush_arc`/`sprite tm_*`
// rồi thêm hình do shader sinh (`sh_arc`, `sh_ring`, `sh_bolt`). Chạy lại an toàn. Dùng: node tools/vfx-forge/shader-pilot.mjs [id...]
// ĐÃ HOÀN THÀNH (R-10, 01/12): `<id>__sh` đã đổi thành bản chính; script này chuyển sprite → shader từ bản sprite cũ (không còn) nên KHÔNG chạy lại được. Giữ để tra cứu công thức.
console.error('script đã hoàn thành ở R-10; bản chính đã là bản shader-first. Xem lịch sử git để chạy lại.');
process.exit(1);
import fs from 'node:fs';

const isHand = (e) => e.type === 'mesh' && (e.shape === 'brush' || e.shape === 'brush_arc' || (e.shape === 'sprite' && /^tm_/.test(e.sprite ?? '')));
let seed = 3000;
const sh = (shape, o) => ({ type: 'mesh', shape, sweep: 0, erodeFrom: 0.55, ragged: 0.55, tone: 'body', alpha: 0.9, tier: 0, seed: seed++, ...o });
const arc = (o) => sh('sh_arc', o);
const ring = (o) => sh('sh_ring', { billboard: false, rot: [0, 0, 0], offset: [0, 0.3, 0], at: 'target', ...o });
const bolt = (o) => sh('sh_bolt', { billboard: true, at: 'target', ...o });


// Giữ sprite: skl_bao_nhan (cung nhỏ thế quyền: bản shader 'chìm vào nền' 12–13% < ngưỡng 13%, bản sprite 17%).
// ---- Bộ chuyển tự động (nhóm Lôi/Đao/Kiếm...): mỗi mesh vẽ tay -> hình shader; sprite loang lớn/nứt/hiện thân GIỮ NGUYÊN ----
const KEEP_SPRITE = /^tm_(crack|cleft|tear|poly|ink|stain|seal|fig|sword|splat|arc)/; // nứt đất, giấy xé, hiện thân...: giữ sprite Codex
/** Đổi một mesh vẽ tay thành hình shader tương đương; trả null nếu giữ nguyên. */
function convertOne(e, mode) {
  if (e.type !== 'mesh') return null;
  const base = { ...e };
  delete base.sprite;
  delete base.shape;
  delete base.rev;
  const s0 = Array.isArray(e.scale) ? e.scale[0] : (e.scale ?? 1);
  const sT = e.scaleTo === undefined ? undefined : Array.isArray(e.scaleTo) ? e.scaleTo[0] : e.scaleTo;
  const k = (v, f) => (v === undefined ? undefined : Math.round(v * f * 100) / 100);
  if (mode === 'melee') {
    // Họ cận chiến (worker -369): nét thẳng `brush` -> sh_streak (cùng dải, giữ scale/rot), kiếm hiện thân tm_sword -> sh_blade; loang/nứt/xé GIỮ sprite.
    // nét thẳng `brush` -> sh_streak: ĐO 30/11 (-369) xấu hơn sprite (lưỡi thoi mờ, sọc xanh): GIỮ sprite; bật lại bằng STREAK=1 để thử.
    if (e.shape === 'brush' && process.env.STREAK === '1') return sh('sh_streak', { ...base, seed: seed++ });
    if (e.shape === 'sprite' && e.sprite === 'tm_sword' && process.env.SWORD === '1') return sh('sh_blade', { ...base, seed: seed++ });
  }
  if (e.shape === 'brush_arc') return sh('sh_arc', { ...base, alpha: Math.min(1, (e.alpha ?? 0.9) * 1.2), scale: k(s0, 0.72), scaleTo: k(sT, 0.72), seed: seed++ });
  // nét thẳng `brush`: GIỮ sprite (đo 30/11: cung thoải bằng shader mảnh và mờ hơn nét cọ vẽ tay trên nền tối)
  if (e.shape === 'sprite' && /^tm_brush/.test(e.sprite ?? '')) {
    if (mode !== 'bolt') return null; // chỉ nhóm Lôi mới đổi nét đứng thành tia sét (Cấm chế/Đao/Kiếm giữ sprite)
    if (!e.billboard) return sh('sh_arc', { ...base, scale: k(s0 * 1.4, 0.62), scaleTo: undefined, seed: seed++ });
    // nét đứng/chéo quay mặt camera -> tia (đường gấp khúc): rộng ~0,6, dài ~1,5 lần nửa cạnh sprite
    return sh(mode === 'streak' ? 'sh_bolt' : 'sh_bolt', { ...base, scale: [k(s0, 0.85), k(s0, 1.5), 1], alpha: Math.min(1, (e.alpha ?? 0.9) * 1.25), scaleTo: sT === undefined ? undefined : [k(sT, 0.6), k(sT, 1.5), 1], seed: seed++ });
  }
  return null; // burst, tm_crack..., sprite khác: giữ
}
function convertList(list, mode) {
  if (mode === 'none') return list;
  return list.map((e) => (KEEP_SPRITE.test(e.sprite ?? '') && !(mode === 'melee' && e.sprite === 'tm_sword' && process.env.SWORD === '1') ? e : (convertOne(e, mode) ?? e)));
}
function auto(mode, extra = []) {
  return { auto: true, mode, extra };
}
const array = (o) => sh('sh_array', { billboard: false, rot: [0, 0, 0], offset: [0, 0.12, 0], at: 'self', ...o });
const shield = (o) => sh('sh_shield', { billboard: true, at: 'self', offset: [0, 1.2, 0], ...o });

const SPEC = {
  // Kiếm Khí Trảm: một nhát cung quét theo đường bay tới mục tiêu: lớp mực nền + lớp màu, nhát dọn đường mờ, loang chạm.
  skl_kiem_khi_tram: () => ({
    events: [
      arc({ t: -0.15, dur: 0.22, at: 'ahead', offset: [0, 0.35, 0.5], rot: [0, 0, -28], scale: 3.6, alpha: 0.35, tier: 1, move: { to: 'target', ahead: 9, ease: 'out' } }),
      arc({ t: 0, dur: 0.42, at: 'ahead', offset: [0, 0.35, 0.5], rot: [0, 0, -28], scale: 4.5, scaleTo: 5.8, tone: 'shadow', alpha: 0.95, move: { to: 'target', ahead: 9, ease: 'out' } }),
      arc({ t: 0, dur: 0.42, at: 'ahead', offset: [0, 0.36, 0.5], rot: [0, 0, -28], scale: 4.6, scaleTo: 6.1, alpha: 1, move: { to: 'target', ahead: 9, ease: 'out' } }),
      ring({ t: 0.14, dur: 0.8, offset: [0, 0.05, 0], scale: 2.2, scaleTo: 2.7, alpha: 0.55 }),
    ],
  }),
  // Thiết Quyền Chấn Địa: sóng xung kích hai lớp + nổ mực quanh mục tiêu; thế quyền = hai nhát cung quanh người ra chiêu.
  skl_thiet_quyen_chan_dia: () => ({
    events: [
      arc({ t: -0.25, dur: 0.55, at: 'self', offset: [0, 0.9, 0], rot: [0, 0, 0], scale: 1.0, scaleTo: 1.15, alpha: 0.55, tier: 1 }),
      arc({ t: -0.18, dur: 0.5, at: 'self', offset: [0, 0.9, 0], rot: [0, 150, 0], scale: 1.7, scaleTo: 1.9, tone: 'shadow', alpha: 0.75, tier: 1 }),
      ring({ t: 0.04, dur: 0.85, scale: 3.8, tone: 'shadow', alpha: 0.95 }),
      ring({ t: 0.06, dur: 0.75, scale: 3, offset: [0, 0.36, 0], alpha: 0.95 }),
      ring({ t: 0.1, dur: 1, scale: 2.2, scaleTo: 2.6, offset: [0, 0.2, 0], tone: 'shadow', alpha: 0.4 }),
    ],
    variants: {
      wide: [ring({ t: 0.1, dur: 0.9, scale: 3.4, alpha: 0.85 }), ring({ t: 0.12, dur: 0.8, scale: 2.6, offset: [0, 0.36, 0], tone: 'shadow', alpha: 0.8 })],
      slow: [ring({ t: 0.12, dur: 1, scale: 1.5, scaleTo: 1.8, alpha: 0.5 })],
    },
  }),
  // Lôi Ấn Kích: tia sét gãy khúc giáng xuống mục tiêu (lõi ngà, thân tím, viền mực), tia vọng chớp sau, vết mực chạm đất.
  skl_loi_an_kich: () => ({
    events: [
      bolt({ t: -0.06, dur: 0.34, offset: [0, 2.05, 0], scale: [1.1, 2.1, 1], alpha: 0.95, erodeFrom: 0.6 }),
      bolt({ t: 0.0, dur: 0.3, offset: [0.15, 2.05, 0], scale: [0.8, 2.1, 1], tone: 'shadow', alpha: 0.7, erodeFrom: 0.5 }),
      ring({ t: 0.04, dur: 0.7, scale: 1.2, scaleTo: 1.5, offset: [0, 0.1, 0], alpha: 0.55 }),
    ],
  }),
};

// Họ cận chiến (-369): Đao tu + Kiếm tu dùng bộ chuyển 'melee' (cung + nét thẳng + kiếm hiện thân bằng shader).
for (const id of ['fx_basic_dao_tu', 'skl_tram_son_dao', 'skl_liet_dia_tram', 'skl_hoanh_dao', 'skl_doan_luu', 'fx_basic_kiem_tu', 'skl_hoanh_kiem_pha_mach', 'skl_thien_kiem_vu', 'skl_phi_kiem_truy_hon']) SPEC[id] = () => auto('melee');
for (const id of ['fx_basic_loi_tu', 'skl_loi_hai', 'skl_loi_phat', 'skl_phich_lich', 'skl_cuu_tieu_thien_loi']) SPEC[id] = () => auto('bolt');
// Nhóm 3: vòng/khiên/trận đồ (thêm hình shader mới cạnh cung/nét đã chuyển).
// Mây mực loang xanh xám dưới trận đồ (sprite loang Codex `tm_bloom`: giữ sprite cho loang lớn).
const cloud = (o) => sh('sprite', { sprite: 'tm_bloom', billboard: false, at: 'self', rot: [-90, 0, 40], offset: [0, 0.08, 0], scale: 3.2, scaleTo: 4, sweep: 0, erodeFrom: 0.5, tone: 'body', alpha: 0.42, ...o });
// Trận đồ: nét MẢNH, alpha thấp (concept: bát quái mờ trong mây mực loang; kim tuyến chỉ là chấm điểm xuyết trong shader).
const G3 = {
  skl_tran_son_an: () => [array({ t: 0.02, dur: 1.3, at: 'target', scale: 2.4, alpha: 0.8, tone: 'shadow' })],
  skl_thiet_bich_xung: () => [],
  fx_basic_the_tu: () => [],
  skl_mau_don_cam: () => [shield({ t: 0.02, dur: 1.1, scale: 1.9, alpha: 0.8, tone: 'shadow' }), array({ t: 0, dur: 1.4, scale: 2.4, alpha: 0.8, tone: 'shadow' })],
  skl_bo_tran: () => [cloud({ t: 0, dur: 1.9, scale: 3.4, scaleTo: 4.3 }), array({ t: 0, dur: 1.9, scale: 3.6, alpha: 1, tone: 'shadow' })],
  skl_khon_tran: () => [array({ t: 0.05, dur: 1.6, at: 'ahead', offset: [0, 0.12, 2.4], scale: 2.8, alpha: 0.85, tone: 'shadow' })],
  skl_phien_thien_an: () => [array({ t: 0.05, dur: 1.7, at: 'area', offset: [0, 0.12, 0], scale: 4.2, alpha: 1, tone: 'shadow' })],
  skl_pha_diet_cam: () => [array({ t: 0.04, dur: 1.2, at: 'target', scale: 1.9, alpha: 0.75, tone: 'shadow' })],
  fx_basic_cam_che_su: () => [],
};
const G3_NOARC = new Set([]); // cung quanh thân đã che thân khi đổi sang shader: giữ sprite, chỉ thêm trận đồ. Vòng khiên ôm thân (sh_shield) chồng lên mục tiêu đứng sát (che 46%) nên chỉ dùng ở Cấm chế.
for (const [id, ex] of Object.entries(G3)) SPEC[id] = () => auto(G3_NOARC.has(id) ? 'none' : 'arc', ex);

// Thể tu / Cổ Thần / Ải Chủ (-369): chỉ cung `brush_arc` -> sh_arc (nét thẳng, kiếm, loang, nứt giữ sprite).
for (const id of ['skl_kim_chung_tran', 'fx_mech_shield']) SPEC[id] = () => auto('melee');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  seed = 3000;
  const base = JSON.parse(fs.readFileSync(`packages/content/data/fx/${id}.json`, 'utf8'));
  const add = SPEC[id]();
  if (add.auto) {
    const conv = (list) => convertList(list, add.mode);
    const out = { ...base, skill: `${id}__sh`, events: [...conv(base.events), ...(typeof add.extra === 'function' ? add.extra() : add.extra)] };
    delete out.replaces;
    if (base.variants) out.variants = Object.fromEntries(Object.entries(base.variants).map(([k, v]) => [k, conv(v)]));
    if (base.combo) out.combo = Object.fromEntries(Object.entries(base.combo).map(([k, v]) => [k, conv(v)]));
    const fp = `packages/content/data/fx/${id}__sh.json`;
    if (JSON.stringify({ ...out, skill: id }) === JSON.stringify({ ...base, replaces: undefined })) {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      console.log(`${id}: không có gì chuyển sang shader (giữ nguyên sprite), bỏ qua`);
      continue;
    }
    fs.writeFileSync(fp, JSON.stringify(out, null, 2) + '\n');
    console.log(`${id}__sh (auto): ${out.events.length} sự kiện`);
    continue;
  }
  const out = { ...base, skill: `${id}__sh`, events: [...base.events.filter((e) => !isHand(e)), ...add.events] };
  delete out.replaces; // bản thử chỉ phát qua `?fxsh=1` (skillFx) hoặc labFx; không tranh chỗ `replaces` của bản chính
  if (base.variants) out.variants = Object.fromEntries(Object.entries(base.variants).map(([k, v]) => [k, [...v.filter((e) => !isHand(e)), ...(add.variants?.[k] ?? [])]]));
  fs.writeFileSync(`packages/content/data/fx/${id}__sh.json`, JSON.stringify(out, null, 2) + '\n');
  console.log(`${id}__sh: ${out.events.length} sự kiện`);
}
