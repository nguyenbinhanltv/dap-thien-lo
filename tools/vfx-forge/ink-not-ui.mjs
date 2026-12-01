#!/usr/bin/env node
// Bỏ hình học "trông như UI" khỏi hai chiêu: vòng phù văn + trận đồ lục mang tinh vàng của Đan sư (Đan Hỏa Phong Trận) và vòng phù văn + khung lồng dây
// của Cổ Thần (Hóa Hình). Thay bằng loang/vệt cọ mực CÙNG nhịp (cùng t, dur, neo), sắc nguyên tố nhạt (tone body/rim), không nét thẳng đều.
// Chạy lại an toàn (chỉ đụng sự kiện còn hình cũ). Áp lên bản gốc, `__sh` và `__aaa` để `aaa-pilot.mjs` sinh lại không đem hình cũ về.
// Dùng: node tools/vfx-forge/ink-not-ui.mjs
import fs from 'node:fs';

const DIR = 'packages/content/data/fx/';
const sprite = (name, o) => ({ type: 'mesh', shape: 'sprite', sprite: name, billboard: false, sweep: 0, erodeFrom: 0.55, ragged: 0.55, tier: 0, ...o });
const flat = (yaw) => [-90, 0, yaw];

/** Mỗi quy tắc: khớp sự kiện cũ → danh sách sự kiện thay (giữ t/dur/neo của sự kiện cũ). */
const RULES = {
  skl_dan_hoa_phong_tran: [
    // vòng phù văn dưới chân vùng chiêu → loang mực + hai vệt cọ quét ngang
    (e) => e.type === 'decal' && e.tex === 'rune' && [
      { type: 'decal', tex: 'strike', ink: true, t: e.t, at: e.at, offset: e.offset, r: 3.6, grow: 0.25, dur: e.dur, tone: 'body', alpha: 0.45, tier: 0 },
      sprite('tm_brush_5', { seed: 5101, t: e.t, dur: e.dur * 0.75, at: e.at, offset: [0, 0.1, 0], rot: flat(25), scale: 4.2, tone: 'body', alpha: 0.4 }),
      sprite('tm_brush_4', { seed: 5102, t: e.t + 0.08, dur: e.dur * 0.7, at: e.at, offset: [0, 0.12, 0], rot: flat(-70), scale: 3.6, tone: 'rim', alpha: 0.35 }),
    ],
    // trận đồ `sh_array` (lục mang tinh) → loang mực lớn / nhỏ ở mục tiêu
    (e) => e.type === 'mesh' && e.shape === 'sh_array' && [
      sprite(e.at === 'target' ? 'tm_tear' : 'tm_bloom', { seed: e.seed, t: e.t, dur: e.dur, at: e.at, offset: e.offset, rot: flat(e.at === 'target' ? 40 : 0), scale: e.at === 'target' ? 2.4 : 5, tone: 'body', alpha: e.at === 'target' ? 0.4 : 0.3 }),
    ],
  ],
  skl_hoa_hinh: [
    (e) => e.type === 'decal' && e.tex === 'rune' && [
      { type: 'decal', tex: 'strike', ink: true, t: e.t, at: e.at, offset: e.offset, r: 3.2, grow: 0.2, dur: e.dur, tone: 'body', alpha: 0.6, tier: 0 },
      sprite('tm_brush_5', { seed: 5201, t: e.t, dur: 1.5, at: e.at, offset: [0, e.offset[1] + 0.1, 0], rot: flat(15), scale: 4, tone: 'body', alpha: 0.4 }),
    ],
    (e) => e.type === 'mesh' && e.shape === 'rune_ring2' && [
      sprite('tm_tear', { seed: 5202, t: e.t, dur: e.dur, at: e.at, offset: e.offset, rot: flat(60), scale: 3.2, tone: 'rim', alpha: 0.45 }),
    ],
    // khung lồng `tm_poly` (đa giác dây vàng) → vệt cọ đứng
    (e) => e.type === 'mesh' && e.sprite === 'tm_poly' && [
      sprite('tm_brush_6', { seed: e.seed, billboard: true, t: e.t, dur: e.dur, at: e.at, offset: e.offset, scale: 2.4, tone: 'body', alpha: 0.5 }),
    ],
  ],
};

for (const [id, rules] of Object.entries(RULES)) {
  for (const suffix of ['', '__sh', '__aaa']) {
    const f = `${DIR}${id}${suffix}.json`;
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    let n = 0;
    j.events = j.events.flatMap((e) => {
      for (const r of rules) {
        const out = r(e);
        if (out) {
          n++;
          return out;
        }
      }
      return [e];
    });
    fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
    console.log(`${id}${suffix}: thay ${n} sự kiện`);
  }
}
