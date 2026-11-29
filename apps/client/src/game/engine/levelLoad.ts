// R-8: tách từ game/engine.ts (hàm nhận `g: Game`, trước là phương thức private của lớp Game).
import { paintedProp } from '../../render/painted/props';
import * as THREE from 'three/webgpu';
import { DIEN_VO_V2_LEVEL, isPracticeRoom, terrainOf, propsOf, SECT } from '@dtl/shared';
import { heightAt, levelAssets, levelId } from '../../base/levelCtx';
import { LEVELS, t } from '@dtl/content';
import { get } from '../../ui/store';
import { Butterflies, BUTTERFLY_LEVELS } from '../world/butterflies';
import { Breakables, BREAKABLES_BY_LEVEL } from '../world/breakables';
import { Grass } from '../world/grass';
import { PaintedGameField } from '../world/paintedField';
import { FarBackdrop } from '../../render/painted/farBackdrop';
import { PAINTED_THEMES, paintedFarOn } from '../../render/painted/theme';
import { isoYawFor } from '../camera/iso';
import { applyAtmosphere, createLanternHalos, setHeightFog } from '../../render/atmosphere';
import { Beacons } from '../../render/beacons';
import { GodRays } from '../../render/godRays';
import { CARD_TREE_IDS, CardForest } from '../world/cardForest';
import { loadSkyTextures } from '../world/skyAssets';
import { LacKiemGarden } from '../world/lacKiemGarden';
import { LacKiemBirds } from '../world/lacKiemBirds';
import { LacKiemGround } from '../world/lacKiemGround';
import { LacKiemScenes } from '../world/lacKiemScenes';
import { bakeDungeonCells, planDungeonBake, type DungeonBakeInput } from '../world/dungeonBake';
import { DoKiepArt, dkMaterialFor } from '../world/doKiepArt';
import { LacKiemFar } from '../world/lacKiemFar';
import { LacKiemSkyScene } from '../world/lacKiemSky';
import { applyGrading, markBloom, markVfxMask } from '../../render/post';
import { adoptGltfMaterials } from '../../render/materials/world';
import { GRADING, GRADING_DEFAULT, moodVariant, URL_MOOD, type GradingName } from '../../render/grading';
import { archWrap, withOccluderFade } from '../world/occlusion';
import { LanternLights } from '../../render/lanternLights';
import { buildPortalDisc, buildSect, SECT_LANTERNS } from '../world/sect';
import { ISO_GATE_OPACITY, ISO_GATE_SCALE, gateFlat, gatesToDraw } from '../world/gates';
import {
  buildCaveShell,
  buildCrystalGlow,
  buildMirrorFloor,
  buildPalaceHall,
} from '../world/caveShell';
import { PropLayer } from '../world/props';
import { allProps } from '../world/propScatter';
import { assets } from '../core/assets';
import { Terrain } from '../world/terrain';
import { loadGroundTextures, resolveGroundSet } from '../../base/groundTextures';
import { FLAGS } from '../../base/flags';
import { THUYMAC_STYLE } from '../../render/style/thuymac/env';
import { DienVoRoom } from '../world/dienVoRoom';
import { DienVoRoomV2 } from '../world/dienVoRoomV2';
import { resetDv2Light } from '../world/dv2Light';
import { LANTERN_LIGHT, QUALITY, isWebGPU, isWorldRoom } from './common';
import { DA_FLAME, DA_LAMP_K } from './daMood';
import type { Game } from '../engine';
import { logger } from '../../base/log';
import { addSectSigns } from '../world/sectSigns';
import { splitMeshesUnder } from '../world/meshCells';
import { ASSET_BASE } from '../../base/assetBase';

const groundLog = logger('ground');
const assetLog = logger('asset');
const loadLog = logger('load');

/** Nạp texture mặt đất ngoài đường găng: terrain dùng màu đỉnh tới khi xong rồi mới đổi sang shader PBR. */
export async function loadGround(eng: Game): Promise<void> {
  const t0 = performance.now();
  try {
    const self = eng;
    const g0 = levelAssets(levelId()).ground;
    // Level không dùng texture mặt đất (phòng tập v2: sàn canvas phủ kín) thì khỏi nạp, đỡ ~90 MB VRAM.
    if (!g0) return;
    const tex = await loadGroundTextures(
      ASSET_BASE,
      {
        get aborted() {
          return self.disposed;
        },
      },
      g0 ? g0.mask : 'manifest',
      g0 ? resolveGroundSet(g0.set, get().quality) : 'terrain',
    );
    if (eng.disposed) {
      tex.dispose();
      return;
    }
    eng.ground = tex;
    eng.loadStats.groundLoad = Math.round(performance.now() - t0);
    eng.loadStats.groundAt = Math.round(performance.now());
    applyGround(eng);
  } catch (e) {
    groundLog.warn('không nạp được texture mặt đất, dùng màu đỉnh:', e);
  }
}

export function disposeLevelWonders(eng: Game): void {
  if (eng.vdWonders) {
    eng.scene.remove(eng.vdWonders.group);
    eng.vdWonders.dispose();
    eng.vdWonders = null;
  }
}

/** Mood của level; `?mood=` trên URL thắng (chụp ảnh so sánh). */
function moodOf(_eng: Game, id: string): GradingName {
  const m = levelAssets(id).mood;
  if (m === 'default' || !(m in GRADING)) return GRADING_DEFAULT;
  // `?mood=dawn|day|night` thắng; level có bộ mood riêng (ochre) lấy biến thể cùng thời điểm.
  if (URL_MOOD) return moodVariant(m as GradingName, URL_MOOD);
  // Dạ Cảnh (`FLAGS.da` (dahoa/thuymac)): mọi level lấy biến thể ĐÊM của bộ mood riêng (level mood cố định như bí cảnh giữ nguyên).
  // Sandbox ?style=thuymac: phòng tập ban ngày (giấy trắng), không nhuộm lam ánh trăng.
  if (FLAGS.thuymac && isPracticeRoom(id)) return moodVariant(m as GradingName, 'day');
  if (FLAGS.da) return moodVariant(m as GradingName, 'night');
  return m as GradingName;
}

/** Dựng phần level cần có trước hậu kỳ: địa hình, kiến trúc tông môn, cổng, đèn lồng, môi trường, bầu không khí. */
export function buildLevelA(eng: Game, id: string, q: (typeof QUALITY)[string]): void {
  const F = levelAssets(id).features;
  eng.terrain = new Terrain();
  eng.terrain.shadows = q.shadows;
  eng.scene.add(eng.terrain.group);
  applyGround(eng);
  if (F.sect) {
    eng.sectMesh = new THREE.Mesh(buildSect(), eng.sectMat);
    eng.sectMesh.castShadow = q.shadows;
    eng.sectMesh.receiveShadow = q.shadows;
    eng.sectMesh.frustumCulled = false;
    eng.scene.add(eng.sectMesh);
  }
  eng.envGates = [];
  if (F.portals || (LEVELS[id]?.portals?.length ?? 0) > 0) {
    eng.gateDiscs = gatesToDraw(id).map((g) => {
      const flat = gateFlat(g, true);
      const d = buildPortalDisc(g.x, g.z, g.color, flat);
      d.userData.op = g.opacity ?? 0.55;
      if (flat && !g.flat) {
        // Iso: đĩa dựng đứng đổi sang nằm phẳng thì mờ và nhỏ (như vòng cổng phẳng trong hang), không thành mảng sáng chói phủ góc màn hình.
        // Họa Cảnh: nền sáng pastel làm vòng mờ mất, nâng độ đậm (không bloom nên không có quầng bù)
        d.userData.op = Math.min(d.userData.op as number, FLAGS.painted ? ISO_GATE_OPACITY * 1.7 : ISO_GATE_OPACITY);
        d.scale.multiplyScalar(ISO_GATE_SCALE);
        d.userData.isoFlat = true; // không đánh dấu bloom: bloom làm đĩa chói thành mảng trắng
      }
      return d;
    });
    if (eng.gateDiscs.length) eng.scene.add(...eng.gateDiscs);
    for (const disc of eng.gateDiscs)
      if (!disc.userData.isoFlat) markBloom(disc.material as THREE.Material, 0.8);
      // Họa Cảnh: đĩa trận phẳng (camera chéo) không bloom nhưng phải vào mặt nạ VFX, nếu không Kuwahara làm nhòe rune (ban ngày gần như mất)
      else if (disc.userData.isoFlat) markVfxMask(disc.material as THREE.Material);
    // Cung gương: vòng ra nằm trên sàn gương (cao hơn 0,08 m của sàn), không bị sàn cắt thành bán nguyệt.
    if (levelAssets(id).palace) for (const disc of eng.gateDiscs) disc.position.y += 0.2;
    // Hình môi trường của cổng (xoáy nước/khe nứt hoặc gợn nước nền): chỉ lớp vẽ thêm, đĩa cổng cũ giữ làm nền đọc được.
    eng.envGates = gatesToDraw(id).map((g) => {
      return { id: `${g.id}@${g.x},${g.z}`, x: g.x, y: heightAt(g.x, g.z), z: g.z, flat: gateFlat(g, true), center: 3.6 };
    });
  }
  const mood = moodOf(eng, id);
  eng.levelMood = mood;
  eng.env.setLevel(terrainOf(id).id, { clouds: F.clouds, lake: F.lake });
  eng.env.setQuality(get().quality);
  applyAtmosphere(eng.scene, eng.env, GRADING[mood], mood);
  applyGrading(GRADING[mood]);
  setHeightFog(q.heightFog);
  if (F.lanterns) {
    // Vân Lam: đèn lồng tông môn; level khác: đèn đá bày trong `propsOf` (E2-C).
    const pts =
      id === 'van_lam'
        ? SECT_LANTERNS
        : propsOf(id)
            .filter((p) => p.id === 'prop_den_da')
            .map((p) => ({ x: p.x, y: heightAt(p.x, p.z) + 2.1 * p.s, z: p.z }));
    // Cung gương: quầng đèn nhỏ, màu lạnh, không vào bloom (đèn đá không cháy trắng).
    const halos = levelAssets(id).palace
      ? createLanternHalos(
          pts,
          levelAssets(id).kinhNguyetArt ? 3.6 : 1.3,
          levelAssets(id).palace === 'gilt' ? 0xd8a64a : levelAssets(id).kinhNguyetArt ? 0xffc47a : 0xb8cdee,
        )
      : // Dạ Cảnh: đèn đá thành "lửa lạnh" (lam bạc), quầng nhỏ hơn: là điểm sáng dẫn đường chứ không rọi ấm cả sân.
          FLAGS.da
          ? createLanternHalos(pts, 1.9, DA_FLAME)
          : createLanternHalos(pts);
    eng.scene.add(halos);
    eng.levelObjs.push(halos);
    const daLamps = FLAGS.da && !levelAssets(id).palace;
    eng.lanterns = new LanternLights(eng.scene, daLamps ? pts.map((p) => ({ ...p, color: DA_FLAME })) : pts);
    eng.lanterns.setEnabled(q.lights && isWebGPU(eng.renderer)); // T6: đèn lồng point light thật chỉ ở WebGPU
    eng.lanterns.setIntensityScale(
      (LANTERN_LIGHT[mood] ?? 1) * (levelAssets(id).palace ? (levelAssets(id).kinhNguyetArt ? 0.9 : 0.35) : 1) * (daLamps ? DA_LAMP_K : 1),
    );
  }
  const cave = levelAssets(id).cave;
  if (cave) {
    // Phó bản hang (E2-C): vách + trần tối che chân trời, tinh thể mạch phát sáng lam lục (hai draw call).
    const palaceAsset = levelAssets(id).palace;
    const palace: false | 'moon' | 'gilt' = palaceAsset ? (palaceAsset === 'gilt' ? 'gilt' : 'moon') : false;
    const shell = buildCaveShell(cave, heightAt(cave.x, cave.z), palace);
    const glow = buildCrystalGlow(
      propsOf(id)
        .filter((p) => p.id === 'prop_mach_tinh_tru')
        .map((p) => ({ x: p.x, y: heightAt(p.x, p.z) + 1.8, z: p.z })),
    );
    eng.scene.add(shell, glow);
    eng.levelObjs.push(shell, glow);
    if (palace) {
      // Cung gương (E3-M): sàn gương giả phủ lòng chảo (một draw call, không phản chiếu thật).
      const floor = buildMirrorFloor({ ...cave, r: cave.r - 2 }, heightAt, palace);
      const hall = buildPalaceHall(cave, heightAt, palace);
      eng.scene.add(floor, hall);
      eng.levelObjs.push(floor, hall);
    }
  }
  if (id === DIEN_VO_V2_LEVEL) {
    // Sandbox v2 (`?room=v2`, vào bằng `/gm dvt v2`): sàn 56 × 56 m, dốc/bậc/tường, khối tạm cho vật cần Tripo (dùng chung ô `vdWonders` để dọn).
    eng.vdWonders = new DienVoRoomV2({
      heightAt: (x, z) => heightAt(x, z),
      zoneName: (z) => t('dienvo.zone.' + z),
      rulerLabel: (m) => t('dienvo.ruler.m', { n: m }),
      font: getComputedStyle(document.documentElement).getPropertyValue('--u-font-head').trim() || 'serif',
      loadAsset: async (assetId) => {
        await assets.attach(eng.renderer);
        return assets.acquire(assetId, { priority: 0 });
      },
    });
    eng.scene.add(eng.vdWonders.group);
    resetDv2Light();
    if (FLAGS.thuymac) eng.labStylePreset(THUYMAC_STYLE);
  }
  if (id === 'dien_vo') {
    // Diễn Võ Trường (phòng tập GM): sàn đá đều màu có ranh và tên sáu khu (dùng chung ô `vdWonders` để dọn).
    eng.vdWonders = new DienVoRoom({
      heightAt: (x, z) => heightAt(x, z),
      zoneName: (z) => t('dienvo.zone.' + z),
      font: getComputedStyle(document.documentElement).getPropertyValue('--u-font-head').trim() || 'serif',
    });
    eng.scene.add(eng.vdWonders.group);
    if (FLAGS.thuymac) eng.labStylePreset(THUYMAC_STYLE); // ?style=thuymac: nền phòng là Thủy Mặc (mood ban ngày ở `moodOf`), kèm preset hậu kỳ của nó
  }
  if (F.sect) void loadSectModel(eng, q.shadows);
}

/** Phần dựng sau VFX: cây/prop, cột linh quang, cỏ. */
export function buildLevelB(eng: Game, id: string, q: (typeof QUALITY)[string]): void {
  const F = levelAssets(id).features;
  // P2-A4: prop Tripo (đèn đá, cổ thụ, đá, trúc…), nạp lười theo khoảng cách.
  if (F.trees === 'scatter') {
    const all = allProps(levelId());
    // Lạc Kiếm (MAP-1 bản B): cây Tripo (tán đĩa phẳng) thay bằng cây thẻ alpha (cardForest.ts); PropLayer giữ phần còn lại (đèn, bia, đá…).
    const cardTrees = !!levelAssets(id).lacKiemSky;
    const shown = all;
    eng.props = new PropLayer(undefined, cardTrees ? shown.filter((p) => !CARD_TREE_IDS.has(p.id)) : shown);
    if (cardTrees) {
      void loadSkyTextures().then((tex) => {
        if (!tex || eng.disposed || eng.cardForest || levelId() !== id) return;
        eng.cardForest = new CardForest(
          all.filter((p) => CARD_TREE_IDS.has(p.id)),
          tex,
        );
        eng.scene.add(eng.cardForest.group);
      });
    }
    eng.props.setQuality(get().quality, q.shadows);
    eng.scene.add(eng.props.group);
  }
  const pois = LEVELS[id]?.pois ?? [];
  // Cổng vào phó bản ở bản đồ rộng (Vấn Đỉnh...) có cột linh quang như điểm tham quan: đĩa cổng nhỏ, từ xa khó thấy (chơi thử ch6).
  const portalBeams =
    id === 'van_lam' ? [] : (LEVELS[id]?.portals ?? []).filter((q) => LEVELS[q.to]?.dungeon).map((q) => ({ x: q.x, z: q.z, h: 30 }));
  if (F.beacons && (pois.length || portalBeams.length)) {
    // Giới Khích (Bắc Hoang) tự có vệt sáng riêng (render/riftVeil.ts), không thêm cột linh quang nón.
    eng.beacons = new Beacons(
      [
        ...pois.filter((p) => p.beamH && !false).map((p) => ({ x: p.x, z: p.z, h: p.beamH ?? 0 })),
        ...portalBeams,
      ],
      true,
    );
    eng.beacons.mesh.visible = isWorldRoom(get().room);
    eng.scene.add(eng.beacons.mesh);
  }
  const sky = levelAssets(id).lacKiemSky;
  if (sky) {
    eng.lacKiemSky = new LacKiemSkyScene(sky);
    eng.scene.add(eng.lacKiemSky.group);
    eng.lacKiemGarden = new LacKiemGarden();
    eng.scene.add(eng.lacKiemGarden.group);
    if (FLAGS.birds) {
      eng.lacKiemBirds = new LacKiemBirds();
      eng.scene.add(eng.lacKiemBirds.mesh);
    }
    if (FLAGS.ground) {
      eng.lacKiemGround = new LacKiemGround();
      eng.scene.add(eng.lacKiemGround.group);
    }
    if (FLAGS.scenes) {
      eng.lacKiemScenes = new LacKiemScenes();
      eng.scene.add(eng.lacKiemScenes.group);
    }
  }
  if (levelAssets(id).lacKiemFar) {
    eng.lacKiemFar = new LacKiemFar(() => (eng.scene.fog as THREE.Fog | null)?.color ?? null);
    eng.scene.add(eng.lacKiemFar.group);
  }
  if (levelAssets(id).doKiepArt) {
    eng.doKiepArt = new DoKiepArt({ lights: q.lights && isWebGPU(eng.renderer), hazardActive: () => eng.vfx.hazards.length > 0 });
    eng.scene.add(eng.doKiepArt.group);
    void loadDkModel(eng, q.shadows);
  }
  const gr = levelAssets(id).godRays;
  if (gr) {
    eng.godRays = new GodRays(gr);
    eng.scene.add(eng.godRays.mesh);
  }
  // Họa Cảnh: cỏ lá mảnh thay bụi cỏ thường ở level dùng bụi lá thủ tục (level dùng thẻ cỏ khô/đảo giữ nguyên)
  // Thiên Khuyết (Họa Cảnh): thẻ `grass-night` xanh lam sẫm lạc tông với đất ocher (đêm thành xanh hoàng gia): dùng thẻ cỏ khô `grass-ochre` của Đoạn Mạch
  const cards = FLAGS.painted && id === 'thien_khuyet' ? 'grass-ochre' : levelAssets(id).grassCards;
  eng.grass = FLAGS.painted && !cards ? new PaintedGameField() : new Grass(cards);
  eng.grass.setQuality(get().quality, q.shadows);
  eng.grass.setEnabled(F.grass);
  eng.grass.mesh.visible = F.grass;
  eng.scene.add(eng.grass.mesh);
  // Họa Cảnh P3: vùng xa nướng một lần (núi, đồi rừng, dải mây chân núi) vẽ lên bầu trời; chỉ khi `?far=1` (chân trời Vân Lam hiện bị địa hình che: nướng mà không thấy thì phí 2,3 s CPU + bộ nhớ)
  if (paintedFarOn(levelId()) && isWebGPU(eng.renderer)) {
    // hướng thung lũng = hướng camera chéo nhìn (núi lớn nằm phía trước); nắng chiều theo LIGHT.sunDir (xz)
    const yaw = isoYawFor(levelId());
    const far = new FarBackdrop(eng.renderer as THREE.WebGPURenderer, {
      hero: [Math.sin(yaw), -Math.cos(yaw)],
      side: [0.7168, -0.1073],
      tone: PAINTED_THEMES[levelId()]?.far,
    });
    far.mesh.onBeforeRender = (_r, _s, camera) => far.follow(camera);
    eng.farBackdrop = far;
    eng.scene.add(far.mesh);
    void far.bake();
  }
  const bf = BUTTERFLY_LEVELS[id];
  if (bf && FLAGS.butterflies) {
    eng.butterflies = new Butterflies(bf);
    eng.butterflies.setQuality(get().quality);
    eng.scene.add(eng.butterflies.mesh);
  }
  const brk = BREAKABLES_BY_LEVEL[id];
  if (brk && FLAGS.breakables) {
    eng.breakables = new Breakables(brk);
    eng.scene.add(eng.breakables.group);
    eng.lacKiemScenes?.bindBreakables(eng.breakables);
  }
}

/** Gắn bộ texture mặt đất (nếu đã nạp) vào địa hình hiện tại theo khai báo của level. */
export function applyGround(eng: Game): void {
  if (!eng.ground || !eng.terrain) return;
  const g = levelAssets(levelId()).ground;
  eng.terrain.setGround(g ? eng.ground : null, (QUALITY[get().quality] ?? QUALITY.medium!).ground);
}

/** Gỡ và giải phóng mọi thứ gắn với level hiện tại (địa hình, kiến trúc + GLB, cổng, đèn, cây, cột sáng, cỏ). Không để rò sau nhiều lần đổi. */
export function unloadLevel(eng: Game): void {
  eng.cloneVis?.clear();
  disposeLevelWonders(eng);
  const drop = (o: THREE.Object3D | null | undefined) => o && eng.scene.remove(o);
  if (eng.terrain) {
    drop(eng.terrain.group);
    eng.terrain.dispose();
  }
  if (eng.sectMesh) {
    drop(eng.sectMesh);
    eng.sectMesh.geometry.dispose();
    eng.sectMesh = null;
  }
  if (eng.sectAsset) {
    drop(eng.sectAsset.handle.scene);
    eng.sectAsset.handle.release();
    for (const m of eng.sectAsset.mats) m.dispose();
    eng.sectAsset = null;
  }
  for (const d of eng.gateDiscs) {
    drop(d);
    d.geometry.dispose();
    (d.userData.mirrorTex as THREE.Texture | undefined)?.dispose();
    (d.material as THREE.Material).dispose();
  }
  eng.gateDiscs = [];
  for (const o of eng.levelObjs) {
    drop(o);
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.MeshBasicMaterial | undefined)?.map?.dispose();
    (m.material as THREE.Material | undefined)?.dispose();
  }
  eng.levelObjs.length = 0;
  eng.lanterns?.dispose();
  eng.lanterns = null;
  if (eng.props) {
    drop(eng.props.group);
    eng.props.dispose();
    eng.props = null;
  }
  if (eng.beacons) {
    drop(eng.beacons.mesh);
    eng.beacons.dispose();
    eng.beacons = null;
  }
  if (eng.lacKiemFar) {
    drop(eng.lacKiemFar.group);
    eng.lacKiemFar.dispose();
    eng.lacKiemFar = null;
  }
  if (eng.doKiepArt) {
    drop(eng.doKiepArt.group);
    eng.doKiepArt.dispose();
    eng.doKiepArt = null;
  }
  if (eng.cardForest) {
    drop(eng.cardForest.group);
    eng.cardForest.dispose();
    eng.cardForest = null;
  }
  if (eng.lacKiemBirds) {
    drop(eng.lacKiemBirds.mesh);
    eng.lacKiemBirds.dispose();
    eng.lacKiemBirds = null;
  }
  if (eng.lacKiemGround) {
    drop(eng.lacKiemGround.group);
    eng.lacKiemGround.dispose();
    eng.lacKiemGround = null;
  }
  if (eng.lacKiemScenes) {
    drop(eng.lacKiemScenes.group);
    eng.lacKiemScenes.dispose();
    eng.lacKiemScenes = null;
  }
  if (eng.lacKiemGarden) {
    drop(eng.lacKiemGarden.group);
    eng.lacKiemGarden.dispose();
    eng.lacKiemGarden = null;
  }
  if (eng.lacKiemSky) {
    drop(eng.lacKiemSky.group);
    eng.lacKiemSky.dispose();
    eng.lacKiemSky = null;
  }
  if (eng.godRays) {
    drop(eng.godRays.mesh);
    eng.godRays.dispose();
    eng.godRays = null;
  }
  if (eng.breakables) {
    drop(eng.breakables.group);
    eng.breakables.dispose();
    eng.breakables = null;
  }
  if (eng.butterflies) {
    drop(eng.butterflies.mesh);
    eng.butterflies.dispose();
    eng.butterflies = null;
  }
  if (eng.grass) {
    drop(eng.grass.mesh);
    eng.grass.dispose();
  }
  if (eng.farBackdrop) {
    drop(eng.farBackdrop.mesh);
    eng.farBackdrop.dispose();
    eng.farBackdrop = null;
  }
}

/** Nạp kiến trúc tông môn dựng bằng Blender (asset `arch_sect` qua AssetCache); lỗi thì giữ bản dựng bằng code. */
async function loadSectModel(eng: Game, shadows: boolean): Promise<void> {
  try {
    await assets.attach(eng.renderer);
    const handle = await assets.acquire('arch_sect', archOpts({ x: SECT.x, z: SECT.z }));
    if (eng.disposed || !levelAssets(levelId()).features.sect || eng.sectAsset) {
      handle.release();
      return;
    }
    const root = handle.scene;
    // Giữ vật liệu PBR của GLB (mỗi chất liệu một material), chỉ gắn thêm làm mờ vật che.
    eng.sectAsset = { handle, mats: adoptGltfMaterials(root, (m) => paintedProp(archWrap(m))) };
    root.position.set(SECT.x, SECT.y, SECT.z);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = shadows;
      m.receiveShadow = shadows;
      m.frustumCulled = false;
    });
    // Kiến trúc là vài lưới lớn trải cả tông môn: chia theo ô 32 m để lượt cảnh và lượt bóng cắt được phần ngoài khung (28/11, giữ Vân Lam dưới 80% trần tam giác).
    const cells = splitMeshesUnder(root);
    assetLog.info(`arch_sect: chia ${cells.split} lưới thành ${cells.made} ô`);
    eng.sectAsset.mats.push(...addSectSigns(root, withOccluderFade)); // biển hiệu thư pháp (sau traverse: tấm biển không cần đổ bóng)
    eng.scene.add(root);
    if (eng.sectMesh) {
      const old = eng.sectMesh.geometry;
      eng.sectMesh.geometry = buildSect(false);
      old.dispose();
    }
    // Còn ở màn tải, WebGL2 (M6-1): biên dịch song song thay vì biên dịch + link đồng bộ trong một khung vẽ
    // (xem `start`). Đã vào game thì dừng vẽ để chờ cũng là khựng, để renderer tự làm.
    if (!eng.started && !isWebGPU(eng.renderer)) await precompile(eng);
  } catch (e) {
    assetLog.warn('không tải được arch_sect, dùng kiến trúc dựng bằng code:', e);
  }
}

/**
 * Nạp cảnh Độ Kiếp dựng bằng Blender (asset `arch_do_kiep`): đài lát đá khảm bát quái, tám lôi trụ, đỉnh đồng, vết sét cháy, tảng đá nung, tùng cháy.
 * Mỗi vật đặt theo `heightAt` tại chỗ (sân phẳng tới r 78, xa hơn là sườn núi).
 */
async function loadDkModel(eng: Game, shadows: boolean): Promise<void> {
  const c = LEVELS.do_kiep!.dungeon!.center;
  await loadDungeonModel(eng, shadows, {
    asset: 'arch_do_kiep',
    enabled: () => !!levelAssets(levelId()).doKiepArt,
    origin: { x: c.x, y: heightAt(c.x, c.z), z: c.z },
    prefix: 'dk',
    material: dkMaterialFor,
  });
}

/**
 * Chân Cảnh O-tex: GLB kiến trúc có pháp tuyến 2K (UASTC), trên WebGPU giải ra RGBA8 ≈ 21 MB mỗi tấm. Camera chéo cách 20 m nên mức mip 1K vẫn nhỏ hơn
 * một điểm ảnh màn hình; `capTextures` bỏ mức 2K ngay sau khi parse (không lên GPU). `?fullnormal=1` để đối chứng.
 */
const ARCH_NORMAL_MAX = 1024;
const archOpts = (pos: { x: number; z: number }): { pos: { x: number; z: number }; maxNormal?: number } => ({
  pos,
  ...(FLAGS.fullNormal ? {} : { maxNormal: ARCH_NORMAL_MAX }),
});

interface DungeonModelOpts {
  asset: string;
  enabled: () => boolean;
  /** Gốc GLB trong thế giới (tâm bí cảnh). */
  origin: { x: number; y: number; z: number };
  /** Tiền tố tên object (`<prefix>_...`). */
  prefix: string;
  /** Vòm hang: object `<prefix>_ceil_*` treo trần (y = cao độ vòm tại chỗ). */
  ceiling?: { r: number; h: number };
  /** Tiền tố tên object đặt ở mặt bằng tâm (y = gốc − 4 m, chân vách chìm dưới địa hình dốc), không theo `heightAt` tại chỗ. */
  flat?: string[];
  /** Độ dời y của vật `flat` so với gốc GLB (mặc định −4 m cho vách chìm; ~0 cho vật đặt trên sàn phẳng). */
  flatDy?: number;
  /** Tên lưới không đổ bóng (vách/trần hang chặn nắng của đèn trời: nếu đổ bóng thì cả sàn tối đen). */
  noShadow?: RegExp;
  /** Thay vật liệu glTF theo tên (trả null = giữ nguyên). Vật liệu mới được giải phóng cùng asset. */
  material?: (name: string, meshName: string) => THREE.Material | null;
  /** Bọc mọi vật liệu glTF còn lại (vd. làm mờ khi che người ở camera chéo). */
  wrap?: (m: THREE.MeshStandardNodeMaterial) => THREE.MeshStandardNodeMaterial;
}

/**
 * Nạp GLB cảnh bí cảnh (mỗi vật một object có gốc ở chân): hạ y theo `heightAt` (hoặc treo trần), rồi gộp mọi vật dùng chung lưới + vật liệu thành một
 * `InstancedMesh` (hàng trăm object × vài primitive sẽ là hàng nghìn draw call nếu để nguyên). Lỗi thì chỉ thiếu phần trang trí.
 */
async function loadDungeonModel(eng: Game, shadows: boolean, o: DungeonModelOpts): Promise<void> {
  try {
    await assets.attach(eng.renderer);
    const handle = await assets.acquire(o.asset, archOpts({ x: o.origin.x, z: o.origin.z }));
    if (eng.disposed || !o.enabled() || eng.ktAsset) {
      handle.release();
      return;
    }
    const root = handle.scene;
    eng.ktAsset = { handle, mats: adoptGltfMaterials(root, o.wrap), geos: [] };
    root.position.set(o.origin.x, o.origin.y, o.origin.z);
    if (o.material) {
      const made = new Map<string, THREE.Material>();
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (!m.isMesh) return;
        const src = m.material as THREE.Material;
        const meshName = m.name || m.parent?.name || '';
        const key = `${src.uuid}|${meshName.replace(/_\d+$/, '')}`;
        let rep = made.get(key);
        if (!rep) {
          const r = o.material!(src.name, meshName);
          if (!r) return;
          rep = r;
          made.set(key, r);
          eng.ktAsset!.mats.push(r);
        }
        m.material = rep;
      });
    }
    // Object nằm trực tiếp dưới gốc; GLTF đổi hệ trục (x, -z → z) nên lấy toạ độ thế giới từ vị trí đã nạp.
    for (const ch of root.children) {
      const wx = o.origin.x + ch.position.x;
      const wz = o.origin.z + ch.position.z;
      if (o.flat?.some((f) => ch.name.startsWith(f))) {
        ch.position.y += o.flatDy ?? -4;
      } else if (o.ceiling && ch.name.startsWith(`${o.prefix}_ceil_`)) {
        const r = Math.hypot(ch.position.x, ch.position.z);
        const dome = o.ceiling.h * Math.sqrt(Math.max(0, 1 - (r / o.ceiling.r) ** 2));
        ch.position.y += dome - 1.5;
      } else {
        ch.position.y += heightAt(wx, wz) - o.origin.y - 0.15;
      }
    }
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const groups = new Map<string, { mesh: THREE.Mesh; mats: THREE.Matrix4[] }>();
    root.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const key = `${m.geometry.uuid}|${(m.material as THREE.Material).uuid}`;
      const g = groups.get(key) ?? { mesh: m, mats: [] };
      g.mats.push(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      groups.set(key, g);
    });
    root.clear();
    const bake = !FLAGS.noBake && planDungeonBake([...groups.values()].map((g) => ({ geo: g.mesh.geometry, count: g.mats.length })));
    const baked: DungeonBakeInput[] = [];
    const rest: { mesh: THREE.Mesh; mats: THREE.Matrix4[] }[] = [];
    for (const g of groups.values()) {
      if (bake) baked.push({ mesh: g.mesh, mats: g.mats, cast: shadows && !o.noShadow?.test(g.mesh.name) });
      else rest.push(g);
    }
    if (bake) {
      // O2: vật trang trí bí cảnh đứng yên → nướng ma trận vào đỉnh, gộp theo (vật liệu, đổ bóng, ô 32 m). Một InstancedMesh cho mỗi lưới × vật liệu
      // (hàng trăm) thành vài chục lưới theo ô; frustumCulled bật nên ô ngoài khung nhìn (và ngoài khung bóng) không tốn lượt vẽ.
      for (const b of bakeDungeonCells(baked)) {
        const mesh = new THREE.Mesh(b.geometry, b.material);
        mesh.castShadow = b.cast;
        mesh.receiveShadow = shadows;
        mesh.name = `${o.prefix}-${b.name}`;
        root.add(mesh);
        eng.ktAsset!.geos.push(b.geometry);
      }
    }
    for (const { mesh, mats } of rest) {
      const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, mats.length);
      mats.forEach((mt, i) => im.setMatrixAt(i, mt));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = shadows && !o.noShadow?.test(mesh.name);
      im.receiveShadow = shadows;
      im.frustumCulled = false;
      im.name = `${o.prefix}-${mesh.name || 'part'}`;
      root.add(im);
    }
    eng.scene.add(root);
  } catch (e) {
    assetLog.warn(`không tải được ${o.asset}:`, e);
  }
}

/** Biên dịch trước mọi material trong cảnh theo đích của pass cảnh; lỗi thì để renderer biên dịch khi vẽ. */
export async function precompile(eng: Game): Promise<void> {
  if (!eng.post || eng.disposed) return;
  eng.compiling++;
  try {
    await eng.post.compileScene();
  } catch (e) {
    loadLog.warn('biên dịch trước lỗi, biên dịch khi vẽ:', e);
  } finally {
    eng.compiling--;
  }
}
