import { describe, expect, it } from 'vitest';
import { findUnusedKeys } from './unused.js';

const lock = {
  version: 1 as const,
  files: {
    'hoa-truc/vfx_sprites_dp.aaaaaaaaaa.webp': { sha256: 'x', bytes: 700 },
    'hoa-truc/vfx_sprites_dp.bbbbbbbbbb.ktx2': { sha256: 'y', bytes: 500 },
    'assets/anim_old.cccccccccc.glb': { sha256: 'z', bytes: 900 },
  },
};

describe('findUnusedKeys', () => {
  it('chỉ báo khóa không còn được nhắc, sắp theo kích thước giảm dần', () => {
    const corpus = "file: 'hoa-truc/vfx_sprites_dp.bbbbbbbbbb.ktx2', web: 'vfx_sprites_dp.aaaaaaaaaa.webp'";
    expect(findUnusedKeys(lock, corpus).map((u) => u.key)).toEqual(['assets/anim_old.cccccccccc.glb']);
    expect(findUnusedKeys(lock, '').map((u) => u.bytes)).toEqual([900, 700, 500]);
  });
});
