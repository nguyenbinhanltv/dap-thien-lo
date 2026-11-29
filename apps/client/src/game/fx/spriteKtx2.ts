import type * as THREE from 'three/webgpu';
import { createKtx2Loader, detectKtx2Support } from '../core/assets';
import { setSpriteKtx2Loader } from '../../render/vfx/art';

/**
 * G2 (VRAM): cắm bộ nạp KTX2 cho atlas sprite VFX (`render/vfx/art.ts`). Gọi một lần khi đã có renderer. Atlas nén ETC1S: WebGPU → BC3 (1 byte/điểm ảnh),
 * WebGL2 → BC7; máy không có định dạng nén nào thì three giải RGBA8 (vẫn đúng, chỉ tốn VRAM như webp cũ). Dò hỗ trợ hỏng thì trả null → art.ts lùi về webp.
 * Bộ nạp giữ suốt phiên (nhóm nạp lười/giải phóng nhiều lần); `dispose` ở `disposeSpriteKtx2`.
 */
let loader: ReturnType<typeof createKtx2Loader> | null = null;

export function installSpriteKtx2(renderer: THREE.WebGPURenderer): void {
  loader?.dispose();
  const ktx2 = (loader = createKtx2Loader());
  setSpriteKtx2Loader(
    detectKtx2Support(ktx2, renderer).then(
      () => (url: string) => ktx2.loadAsync(url),
      () => null,
    ),
  );
}

export function disposeSpriteKtx2(): void {
  setSpriteKtx2Loader(null);
  loader?.dispose();
  loader = null;
}
