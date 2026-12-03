// Bộ dựng bầy quái một loại cho Biển Quái: nạp skin quái (dùng chung AssetCache với model thật), nướng VAT ba clip (chạy / cắn / chết) của một mức LOD
// và dựng `CrowdMesh` (render/crowd: một draw call cho cả bầy). Dùng chung cho sân khấu Biển Quái (`hordeView.ts`) và spike H0 ở Diễn Võ (`game/dienvo/crowd.ts`).
import type * as THREE from 'three/webgpu';
import { MONSTER } from '@dtl/content';
import { FLAGS } from '../../base/flags';
import { assets, type AssetHandle } from '../core/assets';
import { MONSTER_SKINS } from '../character/monsterSkins';
import { MQ_LIB, pelvisScaledClips } from '../character/mannequinMonster';
import { CrowdMesh } from '../../render/crowd/crowdMesh';
import { bakeVat, type Vat } from '../../render/crowd/vatBake';
import { tmBodyHex, tmPaletteOf } from '../../render/style/thuymac/monsterInk';
import { pickLod } from './crowdLod';

/** Chỉ số clip trong VAT của bầy. */
export const CROWD_RUN = 0;
export const CROWD_BITE = 1;
export const CROWD_DEATH = 2;

export interface CrowdKit {
  mon: string;
  /** Mức LOD thật đã nướng. */
  lod: number;
  mesh: CrowdMesh;
  vat: Vat;
  /** Thời lượng clip chạy / cắn / chết (giây). */
  clipDur: [number, number, number];
  /** Cỡ model của loại quái (`MONSTER.scale`). */
  scale: number;
  /** Tốc độ chạy (m/s) mà clip chạy phát đúng nhịp ở cỡ 1. */
  refSpeed: number;
  /** Nạp asset + nướng (ms). */
  loadMs: number;
  dispose(): void;
}

/** Loại quái có model có xương để nướng VAT không. */
export function crowdCapable(mon: string): boolean {
  return !!MONSTER_SKINS[mon] && !!MONSTER.get(mon);
}

/**
 * Nạp + nướng + dựng bầy. `alive()` trả false (chủ đã bỏ / đổi yêu cầu trong lúc nạp) thì nhả asset và trả null.
 * Lưới CHƯA nằm trong cảnh: người gọi tự `scene.add(kit.mesh.mesh)` (sau khi biên dịch trước nếu cần).
 */
export async function loadCrowdKit(mon: string, lod: number, capacity: number, alive: () => boolean = () => true): Promise<CrowdKit | null> {
  const t0 = performance.now();
  const skin = MONSTER_SKINS[mon];
  const def = MONSTER.get(mon);
  if (!skin || !def) throw new Error(`crowd: "${mon}" không có model có xương`);
  const [handle, lib]: [AssetHandle, AssetHandle | null] = await Promise.all([assets.acquire(skin.asset, { priority: 0 }), skin.mannequin ? assets.acquire(MQ_LIB, { priority: 0 }) : null]);
  const release = (): void => {
    handle.release();
    lib?.release();
  };
  if (!alive()) {
    release();
    return null;
  }
  try {
    const all = lib ? pelvisScaledClips(handle.scene, lib.scene, lib.animations) : handle.animations;
    const find = (name: string | undefined): THREE.AnimationClip | undefined => all.find((c) => c.name === name);
    const run = find(skin.clips.run);
    if (!run) throw new Error(`crowd: "${mon}" thiếu clip chạy`);
    const bite = find(skin.clips.attack) ?? run;
    const death = find(skin.clips.death) ?? run;
    const levels: number[] = [];
    let srcMat: THREE.Material | null = null;
    handle.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      levels.push(typeof m.userData.lod === 'number' ? m.userData.lod : 0);
      srcMat ??= (Array.isArray(m.material) ? m.material[0] : m.material) ?? null;
    });
    const use = pickLod(levels, lod);
    const vat = bakeVat({
      root: handle.scene,
      pick: (m) => (typeof m.userData.lod === 'number' ? m.userData.lod : 0) === use,
      clips: [
        { name: 'run', clip: run, loop: true },
        { name: 'bite', clip: bite, loop: false },
        { name: 'death', clip: death, loop: false },
      ],
      fps: 30,
    });
    const tm = FLAGS.thuymac;
    const mesh = new CrowdMesh({
      vat,
      map: (srcMat as THREE.MeshStandardMaterial | null)?.map ?? null,
      capacity,
      tint: tm ? (skin.tmTint ?? tmBodyHex(skin.tint)) : skin.tint,
      // biến thể đổi bảng màu (gói R, Kiếm Linh…): cùng quy tắc với model thật (`MonsterSkins.material`), không thì bầy vẽ màu texture gốc
      palette: tm ? (skin.tmPalette ?? (skin.palette && tmPaletteOf(skin.palette))) : skin.palette,
      thuymac: tm,
      vfxMask: FLAGS.da,
    });
    return {
      mon,
      lod: use,
      mesh,
      vat,
      clipDur: [run.duration, bite.duration, death.duration],
      scale: def.scale,
      refSpeed: skin.refSpeed,
      loadMs: performance.now() - t0,
      dispose: () => {
        mesh.dispose();
        vat.dispose();
        release();
      },
    };
  } catch (e) {
    release();
    throw e;
  }
}
