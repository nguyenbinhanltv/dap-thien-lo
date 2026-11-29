import type * as THREE from 'three/webgpu';

/**
 * Phông núi vẽ tay của Sandbox v2 (Codex vẽ → `tools/sbx-tiles/make_backdrop.py` khử nền → KTX2 ở `assets/sbx/<id>.ktx2`).
 * `render/` không được import `game/`, nên việc nạp file nằm ở `game/world/sbxBackdropLoad.ts`; ở đây chỉ giữ sổ texture đã nạp và
 * báo cho `ThuyMacBackdrop` (envPaper.ts) đổi lớp núi thủ tục sang ảnh vẽ. Chưa nạp được thì giữ núi thủ tục.
 */
export const SBX_BACKDROP_IDS = ['sbx_backdrop_xa_v01', 'sbx_backdrop_giua_v01', 'sbx_backdrop_gan_v01'] as const;
export type SbxBackdropId = (typeof SBX_BACKDROP_IDS)[number];
/** Tỉ lệ cạnh của ảnh phông (4096×768). */
export const SBX_BACKDROP_ASPECT = 4096 / 768;

const loaded = new Map<SbxBackdropId, THREE.Texture>();
const listeners = new Set<(id: SbxBackdropId, tex: THREE.Texture) => void>();

/** Gắn texture đã nạp (KTX2 màu sRGB, kẹp mép) và báo cho các phông đang dựng. */
export function setSbxBackdropTexture(id: SbxBackdropId, tex: THREE.Texture): void {
  loaded.set(id, tex);
  for (const l of listeners) l(id, tex);
}

/** Đăng ký nhận texture phông (phát lại ngay các texture đã có). Trả hàm hủy đăng ký. */
export function onSbxBackdropTexture(cb: (id: SbxBackdropId, tex: THREE.Texture) => void): () => void {
  listeners.add(cb);
  for (const [id, tex] of loaded) cb(id, tex);
  return () => listeners.delete(cb);
}

export const sbxBackdropLoaded = (id: SbxBackdropId): boolean => loaded.has(id);
