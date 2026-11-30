import * as THREE from 'three/webgpu';
import { assetBaseUrl, createKtx2Loader, detectKtx2Support } from '../core/assets';
import { SBX_BACKDROP_IDS, setSbxBackdropTexture } from '../../render/style/thuymac/backdropTex';
import { logger } from '../../base/log';

const log = logger('sbx-backdrop');

/**
 * Nạp ba phông núi vẽ tay của Sandbox v2 (KTX2 ở `assets/sbx/<id>.ktx2`) ở nền sau khi có renderer; chỉ gọi khi `?room=v2`.
 * Không chặn vào game: texture về lúc nào lớp núi đổi sang ảnh lúc đó; lỗi từng file chỉ ghi cảnh báo và giữ núi thủ tục.
 */
export async function loadSbxBackdrops(renderer: THREE.WebGPURenderer): Promise<void> {
  const ktx2 = createKtx2Loader();
  try {
    await detectKtx2Support(ktx2, renderer);
    await Promise.all(
      SBX_BACKDROP_IDS.map(async (id) => {
        try {
          const tex = await ktx2.loadAsync(`${assetBaseUrl()}sbx/${id}.ktx2`);
          tex.colorSpace = THREE.SRGBColorSpace;
          // Lặp gương theo chiều ngang: phòng tập lấy mẫu u trong 0..1 (không đổi gì), sân khấu trận lặp ảnh vài lần mà mép vẫn khớp.
          tex.wrapS = THREE.MirroredRepeatWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.minFilter = tex.mipmaps?.length ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          setSbxBackdropTexture(id, tex);
        } catch (e) {
          log.warn(`không nạp được phông ${id}`, e);
        }
      }),
    );
  } finally {
    ktx2.dispose();
  }
}
