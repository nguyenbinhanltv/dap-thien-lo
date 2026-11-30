#!/usr/bin/env node
// Pilot VFX shader-first (`?fxsh=1`, render/vfx/shaderFx.ts): sinh timeline `<chiêu>__sh` từ timeline Thủy Mặc hiện có.
// Giữ MỌI sự kiện không phải nét cọ/sprite vẽ tay (âm, hitstop, rung, hạt, lõi ngà `burst`...), bỏ mesh `brush`/`brush_arc`/`sprite tm_*`
// rồi thêm hình do shader sinh (`sh_arc`, `sh_ring`, `sh_bolt`). Chạy lại an toàn. Dùng: node tools/vfx-forge/shader-pilot.mjs [id...]
import fs from 'node:fs';

const isHand = (e) => e.type === 'mesh' && (e.shape === 'brush' || e.shape === 'brush_arc' || (e.shape === 'sprite' && /^tm_/.test(e.sprite ?? '')));
let seed = 3000;
const sh = (shape, o) => ({ type: 'mesh', shape, sweep: 0, erodeFrom: 0.55, ragged: 0.55, tone: 'body', alpha: 0.9, tier: 0, seed: seed++, ...o });
const arc = (o) => sh('sh_arc', o);
const ring = (o) => sh('sh_ring', { billboard: false, rot: [0, 0, 0], offset: [0, 0.3, 0], at: 'target', ...o });
const bolt = (o) => sh('sh_bolt', { billboard: true, at: 'target', ...o });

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
      arc({ t: -0.25, dur: 0.55, at: 'self', offset: [0, 0.9, 0], rot: [0, 0, 0], scale: 1.7, scaleTo: 1.9, alpha: 0.75, tier: 1 }),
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

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  seed = 3000;
  const base = JSON.parse(fs.readFileSync(`packages/content/data/fx/${id}.json`, 'utf8'));
  const add = SPEC[id]();
  const out = { ...base, skill: `${id}__sh`, events: [...base.events.filter((e) => !isHand(e)), ...add.events] };
  delete out.replaces; // bản thử chỉ phát qua `?fxsh=1` (skillFx) hoặc labFx; không tranh chỗ `replaces` của bản chính
  if (base.variants) out.variants = Object.fromEntries(Object.entries(base.variants).map(([k, v]) => [k, [...v.filter((e) => !isHand(e)), ...(add.variants?.[k] ?? [])]]));
  fs.writeFileSync(`packages/content/data/fx/${id}__sh.json`, JSON.stringify(out, null, 2) + '\n');
  console.log(`${id}__sh: ${out.events.length} sự kiện`);
}
