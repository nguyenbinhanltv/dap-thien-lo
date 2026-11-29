// Phân nhóm VRAM texture từ `textures.json` của `roomperf` (G5/G2): RGBA8 không nén theo loại, atlas VFX, KTX2 nén, render target/bóng, mảng mặt đất, canvas, DataTexture.
//   node tools/perf/vramgroups.mjs <textures.json> [--json <ra.json>]
import fs from 'node:fs';

export function groupOf(line) {
  if (/ RT\b|ShadowMap|DEPTH|Depth/.test(line)) return 'rt_bong_depth';
  if (/DataArrayTexture/.test(line)) return 'mang_mat_dat';
  if (/hoa-truc\/vfx_sprites/.test(line)) return / NÉN/.test(line) || /\.ktx2/.test(line) ? 'atlas_vfx_nen' : 'atlas_vfx_rgba8';
  if (/ NÉN/.test(line)) return 'ktx2_nen';
  if (/CanvasTexture/.test(line)) return 'canvas';
  if (/NormalGL|normal/i.test(line)) return 'normal_rgba8';
  if (/DataTexture/.test(line)) return 'data_nho';
  return 'rgba8_khac';
}

export function groupVram(list) {
  const g = {};
  for (const l of list) {
    const mb = parseFloat(l);
    const k = groupOf(l);
    g[k] ??= { mb: 0, n: 0 };
    g[k].mb = Math.round((g[k].mb + mb) * 10) / 10;
    g[k].n++;
  }
  return g;
}

if (process.argv[2] && import.meta.url.endsWith('vramgroups.mjs')) {
  const f = process.argv[2];
  const t = JSON.parse(fs.readFileSync(f, 'utf8'));
  const g = groupVram(t.list);
  console.log(`tổng ${t.totalMB} MB, ${t.list.length} texture`);
  for (const [k, v] of Object.entries(g).sort((a, b) => b[1].mb - a[1].mb)) console.log(`${k.padEnd(18)} ${String(v.mb).padStart(7)} MB  ${v.n} texture`);
  const j = process.argv.indexOf('--json');
  if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify({ totalMB: t.totalMB, groups: g }, null, 2));
}
