#!/usr/bin/env node
// VFX Thủy Mặc — hiệu ứng KÉO DÀI (tư thế, hiện thân) của họ cận chiến, một lượt ~1,6 s; sân khấu (`stage.ts` tickHeld) tự lặp hết lượt tới hết thời gian chiêu (8–12 s).
//   fx_stance_kiem_tu (Ngự Kiếm Trận), fx_stance_dao_tu (Đao Thế), fx_stance_the_tu (Kim Thân), fx_stance_co_than (Hóa Hình), fx_summon_kiem_dan_ban_menh (phi kiếm bản mệnh).
// Phát tại actor cao hơn đất 1 m (mặt đất = offset y −1). Mỗi lượt mờ vào/mờ ra nên các lượt nối nhau không lộ mối. Dùng: node tools/vfx-forge/hold-thuymac.mjs [id...]
import fs from 'node:fs';
import { brushStroke, goldFleck, groundSprite, inkBloom, resetSeed, standSprite } from './recipes-thuymac.mjs';

const r2 = (x) => Math.round(x * 100) / 100;
const G = -0.7;
const DUR = 1.7;
/** Cung cọ xoay quanh thân (orbit): quay `spin` độ/giây, mờ vào đầu lượt, tan cuối lượt. */
const orbit = ({ n = 3, r = 3.6, y = 0, spin = 160, alpha = 0.7, texs = ['tm_brush_4', 'tm_brush_5', 'tm_brush_1'], tones = ['body', 'shadow'], t = 0 } = {}) =>
  Array.from({ length: n }, (_, i) =>
    brushStroke({ arc: true, sprite: texs[i % texs.length], t: t + i * 0.05, dur: DUR - i * 0.05, at: 'self', offset: [0, y + (i % 2) * 0.4, 0], rot: [0, (i / n) * 360, 0], spin: i % 2 ? -spin : spin, scale: r, alpha, sweep: 0.18, erodeFrom: 0.7, tone: tones[i % tones.length], tier: i < 2 ? 0 : 1 }),
  );
/** Loang chân thân (nhạt) cả lượt. */
const base = ({ r = 1.6, alpha = 0.28, tone = 'body', t = 0 } = {}) => inkBloom({ t, dur: DUR, at: 'self', offset: [0, G + 1.0, 0], r, alpha, tone });
const tear = ({ size = 4, alpha = 0.4, tone = 'body', yaw = 0, t = 0 } = {}) => groundSprite('tm_tear', { t, dur: DUR, at: 'self', offset: [0, G + 1.04, 0], size, alpha, tone, yaw, erodeFrom: 0.6 });

const SPEC = {
  // Ngự Kiếm Trận: ba cung phi kiếm xoay quanh thân + loang nhạt + kim tuyến.
  fx_stance_kiem_tu: () => [
    ...orbit({ n: 3, r: 3.4, spin: 170, alpha: 0.72, texs: ['tm_brush_1', 'tm_brush_4', 'tm_brush_1'] }),
    base({ r: 1.5, alpha: 0.25 }),
    goldFleck({ t: 0.1, at: 'self', offset: [0, 0.3, 0], n: 5, speed: 1.8, life: 1.1 }),
  ],
  // Đao Thế: mực thép đậm — hai cung nặng ngược chiều + vòng giấy xé chậm trên đất.
  fx_stance_dao_tu: () => [
    ...orbit({ n: 2, r: 3.6, spin: 110, alpha: 0.82, texs: ['tm_brush_2', 'tm_brush_4'], tones: ['shadow', 'body'] }),
    tear({ size: 4.2, alpha: 0.4, tone: 'shadow', yaw: 20 }),
    base({ r: 1.6, alpha: 0.3, tone: 'shadow' }),
    goldFleck({ t: 0.1, at: 'self', offset: [0, 0.2, 0], n: 4, speed: 1.6, life: 1.1 }),
  ],
  // Kim Thân: quả cầu xoáy mực ocher quanh người + đốm kim tuyến.
  fx_stance_the_tu: () => [
    ...orbit({ n: 4, r: 3, spin: 190, alpha: 0.7, texs: ['tm_brush_4', 'tm_brush_5', 'tm_brush_1', 'tm_brush_4'], tones: ['body', 'shadow'] }),
    base({ r: 1.7, alpha: 0.32 }),
    goldFleck({ t: 0.05, at: 'self', offset: [0, 0.4, 0], n: 8, speed: 2, life: 1.2, size: 0.045 }),
  ],
  // Hóa Hình: bụi đá cuộn xoáy lớn quanh thân, nứt mảnh dưới chân, kim tuyến chạy trên thân.
  fx_stance_co_than: () => [
    ...orbit({ n: 3, r: 4.4, spin: 130, alpha: 0.78, texs: ['tm_brush_4', 'tm_brush_5', 'tm_brush_4'], tones: ['body', 'shadow'] }),
    groundSprite('tm_crack_net', { t: 0, dur: DUR, at: 'self', offset: [0, G + 1.05, 0], size: 4.4, alpha: 0.45, tone: 'shadow', yaw: 15, erodeFrom: 0.6 }),
    groundSprite('tm_crack_net', { t: 0.02, dur: DUR, at: 'self', offset: [0, G + 1.1, 0], size: 2.8, alpha: 0.4, tone: 'accent', yaw: 15, erodeFrom: 0.65 }),
    base({ r: 1.9, alpha: 0.32 }),
    goldFleck({ t: 0.05, at: 'self', offset: [0, 0.6, 0], n: 8, speed: 2.2, life: 1.2, size: 0.045 }),
  ],
  // Phi kiếm bản mệnh (một hiện thân, xoay quanh chủ): thanh phi kiếm mực + vệt khô theo sau + chấm loang dưới.
  fx_summon_kiem_dan_ban_menh: () => [
    standSprite('tm_fly', { t: 0, dur: DUR, at: 'self', offset: [0, 0.4, 0], size: 2.4, alpha: 0.95, erodeFrom: 0.8, tone: 'body' }),
    brushStroke({ sprite: 'tm_brush_6', rev: true, scale: [r2(0.8 / 0.5), 1, 2.4], t: 0, dur: DUR, at: 'self', offset: [0, 0.3, -1.6], sweep: 0.2, erodeFrom: 0.7, alpha: 0.6, tier: 1 }),
    inkBloom({ t: 0, dur: DUR, at: 'self', offset: [0, G + 1.0, 0], r: 0.6, alpha: 0.22 }),
    goldFleck({ t: 0.1, at: 'self', offset: [0, 0.4, 0], n: 2, speed: 1, life: 0.9, size: 0.035 }),
  ],
};

const PAL = { fx_stance_kiem_tu: 'lac_kiem_quyet', fx_stance_dao_tu: 'liet_nhan_dao_kinh', fx_stance_the_tu: 'bat_dong_kim_than', fx_stance_co_than: 'co_than_quyet', fx_summon_kiem_dan_ban_menh: 'lac_kiem_quyet' };

const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SPEC);
for (const id of ids) {
  if (!SPEC[id]) throw new Error(`chưa có công thức cho ${id}`);
  resetSeed(1000);
  const t = { skill: id, trigger: 'fx', fxKind: `~${id.replace(/^fx_/, '')}`, palette: PAL[id], events: SPEC[id]().flat() };
  for (const e of t.events) e.t = Math.max(0, e.t);
  fs.writeFileSync(`packages/content/data/fx/${id}.json`, JSON.stringify(t, null, 2) + '\n');
  console.log(`${id}: ${t.events.length} sự kiện`);
}
