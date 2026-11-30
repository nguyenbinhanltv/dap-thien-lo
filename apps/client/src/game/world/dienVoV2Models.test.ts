import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STAGE_PROPS, SBX_PROP_ASSET, SBX_PROP_DEFS } from '@dtl/shared';

interface Entry {
  class: string;
  triangles: number;
  dims: { build: { width: number; height: number; depth: number; minY: number } };
}
const manifest = JSON.parse(
  fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/assets/manifest.json'), 'utf8'),
) as { assets: Record<string, Entry> };

/** Vật chỉ co theo chiều cao (cọc tập có chốt nhô ra, tùng có tán rộng hơn khối va chạm thân): rộng/sâu theo tỉ lệ mẫu Tripo, không theo `SBX_PROP_DEFS`. */
const HEIGHT_ONLY = new Set(['sbx_prop_coc_tap_v01', 'sbx_prop_tung_v01']);

describe('model GLB của Sandbox v2 (SBX_PROP_ASSET)', () => {
  it('id phòng có model đều là vật đã khai kích thước và có mặt trong phòng', () => {
    const placed = new Set(STAGE_PROPS.map((p) => p.id));
    for (const id of Object.keys(SBX_PROP_ASSET)) {
      expect(SBX_PROP_DEFS[id], id).toBeDefined();
      expect(placed.has(id), id).toBe(true);
    }
  });

  for (const [id, { asset }] of Object.entries(SBX_PROP_ASSET)) {
    it(`${asset} (${id}): có trong manifest, kích thước thật khớp SBX_PROP_DEFS, gốc ở đáy`, () => {
      const e = manifest.assets[asset];
      expect(e, `thiếu ${asset} trong manifest`).toBeDefined();
      const d = SBX_PROP_DEFS[id]!;
      const b = e!.dims.build;
      const near = (got: number, want: number) => expect(Math.abs(got - want) / want, `${got} vs ${want}`).toBeLessThan(0.02);
      near(b.height, d.h);
      if (!HEIGHT_ONLY.has(id)) {
        near(b.width, d.w);
        near(b.depth, d.d);
      }
      expect(Math.abs(b.minY)).toBeLessThan(0.01);
      expect(e!.triangles).toBeGreaterThan(0);
    });
  }
});
