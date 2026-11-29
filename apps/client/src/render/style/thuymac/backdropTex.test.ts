import { describe, expect, it, vi } from 'vitest';
import type * as THREE from 'three/webgpu';
import { onSbxBackdropTexture, SBX_BACKDROP_IDS, sbxBackdropLoaded, setSbxBackdropTexture } from './backdropTex';

describe('sổ texture phông Sandbox v2', () => {
  it('phát lại texture đã nạp cho người đăng ký sau, và báo khi có texture mới', () => {
    const a = {} as THREE.Texture;
    const b = {} as THREE.Texture;
    setSbxBackdropTexture(SBX_BACKDROP_IDS[0], a);
    const cb = vi.fn();
    const off = onSbxBackdropTexture(cb);
    expect(cb).toHaveBeenCalledWith(SBX_BACKDROP_IDS[0], a);
    setSbxBackdropTexture(SBX_BACKDROP_IDS[2], b);
    expect(cb).toHaveBeenLastCalledWith(SBX_BACKDROP_IDS[2], b);
    expect(sbxBackdropLoaded(SBX_BACKDROP_IDS[1])).toBe(false);
    off();
    setSbxBackdropTexture(SBX_BACKDROP_IDS[1], a);
    expect(cb).toHaveBeenCalledTimes(2);
  });
});
