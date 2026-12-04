import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { MONSTER } from '@dtl/content';
import { AssetCache, type Manifest } from '../core/assets';
import { nodeGltfLoader } from '../core/gltfTestLoader';
import { MONSTER_SKINS, MonsterSkins, STRIKE_IMPACT } from './monsterSkins';
import { moveTiming, SkinnedMonster } from './skinned';

const PUBLIC_ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/assets');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(PUBLIC_ASSETS, 'manifest.json'), 'utf8')) as Manifest;
/** Ải Chủ / tinh anh có đặc chiêu của chế độ chơi tay (bosses.json + stages.json, #C47) mà đòn thường / đặc chiêu được hẹn `strike`. */
const IDS = [
  'elite_huyet_nha_lang',
  'elite_xich_dien_ho',
  'elite_cu_nham_vien',
  'elite_xich_sa_ngo_cong',
  'elite_van_hac_vuong',
  'elite_thach_tuong_dai_tuong',
  'elite_da_minh_loc_vuong',
  'elite_loi_van_su_vuong',
  'boss_kiem_khoi',
  'boss_huyet_lang_vuong',
  'boss_thu_mo_tuong',
  'boss_dia_mach_long',
  'boss_thach_tam_khoi_vuong',
  'boss_kinh_nguyet_chan_quan',
  'boss_vo_dien_than_quan',
  'boss_thien_khuyet_thu_linh',
  'boss_tam_thu_nguc_khuyen',
  'boss_dao_linh',
  'boss_phu_chu',
  'boss_tu_nhan_ma_tuong',
];
const glbReady = IDS.every((id) => {
  const a = (MANIFEST.assets[MONSTER_SKINS[id]?.asset ?? ''] as { file?: string } | undefined)?.file;
  return !!a && fs.existsSync(path.join(PUBLIC_ASSETS, a));
});

/**
 * Cửa sổ khung chạm của clip đòn thường đo trên GLB: đỉnh tốc độ đầu / tay (đang lao tới) → lúc tốc độ rơi dưới 30% đỉnh (tới đích). Khung chạm
 * ghi trong bảng (khóa "tới đích" của script dựng, hoặc đo) phải nằm trong cửa sổ đó: sớm nhất 1 khung 30 Hz trước đỉnh, muộn nhất 2 khung sau lúc dừng (khóa có ease nên tốc độ rơi dưới 30% trước khóa).
 */
function strikeWindow(rig: THREE.Object3D, clip: THREE.AnimationClip): { peak: number; stop: number } {
  const bones: THREE.Object3D[] = [];
  rig.traverse((o) => {
    if (/(^|_)(hand_[lr]|head|jaw)$|(right|left)hand$/i.test(o.name)) bones.push(o);
  });
  const mixer = new THREE.AnimationMixer(rig);
  mixer.clipAction(clip).play();
  const dt = 1 / 240;
  const n = Math.floor((clip.duration * 0.8) / dt);
  const prev = bones.map(() => new THREE.Vector3());
  const cur = new THREE.Vector3();
  const speed: number[][] = bones.map(() => []);
  for (let f = 0; f <= n; f++) {
    mixer.setTime(f * dt);
    rig.updateMatrixWorld(true);
    bones.forEach((b, i) => {
      cur.setFromMatrixPosition(b.matrixWorld);
      speed[i]!.push(f === 0 ? 0 : cur.distanceTo(prev[i]!) / dt);
      prev[i]!.copy(cur);
    });
  }
  let bi = 0;
  let pf = 0;
  speed.forEach((s, i) =>
    s.forEach((v, f) => {
      if (v > speed[bi]![pf]!) {
        bi = i;
        pf = f;
      }
    }),
  );
  const s = speed[bi]!;
  let sf = pf;
  while (sf < s.length - 1 && s[sf]! >= s[pf]! * 0.3) sf++;
  return { peak: pf * dt, stop: sf * dt };
}

describe('khung chạm đòn thường của Ải Chủ / tinh anh chơi tay (#C47)', () => {
  it('moveTiming: nhanh nhất vẫn không kịp thì vào clip muộn, khung chạm vẫn đúng lúc', () => {
    const late = moveTiming(1.17, 0.3);
    expect(late.rate).toBe(1.5);
    expect(late.wait).toBe(0);
    expect((1.17 - late.from) / late.rate).toBeCloseTo(0.3, 6);
    const slow = moveTiming(0.4, 0.8); // đặc chiêu của tinh anh: cú đớp 0,4 s kéo dài thành gồng 0,8 s
    expect(slow.from).toBe(0);
    expect(slow.wait + 0.4 / slow.rate).toBeCloseTo(0.8, 6);
  });

  it('mọi Ải Chủ / tinh anh có đặc chiêu mang `strike` (bảng hoặc bộ Giao)', () => {
    for (const id of IDS) {
      const s = MONSTER_SKINS[id]!;
      expect(s, id).toBeDefined();
      const key = s.mannequin ? s.clips.attack! : s.asset;
      expect(s.moves?.strike ?? STRIKE_IMPACT[key], id).toBeDefined();
    }
  });

  it.skipIf(!glbReady)('khung chạm trong bảng nằm trong cửa sổ lao tới → tới đích đo trên GLB', async () => {
    const cache = new AssetCache({
      base: '',
      fetchManifest: async () => MANIFEST,
      load: async (url) => {
        const buf = fs.readFileSync(path.join(PUBLIC_ASSETS, url));
        return nodeGltfLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
      },
    });
    const skins = new MonsterSkins(cache, false);
    for (const id of IDS) {
      const def = MONSTER.get(id)!;
      for (let i = 0; i < 400 && skins.pending(def); i++) await new Promise((r) => setTimeout(r, 10));
      const m = skins.create(def);
      expect(m, id).toBeInstanceOf(SkinnedMonster);
      const sm = m as SkinnedMonster;
      const strike = (sm as unknown as { moves: Record<string, { clip: string; impact: number }> }).moves.strike!;
      expect(strike, id).toBeDefined();
      const clip = (sm as unknown as { clips: Map<string, THREE.AnimationClip> }).clips.get(strike.clip)!;
      expect(clip, id).toBeDefined();
      if (!MONSTER_SKINS[id]!.mannequin) {
        const w = strikeWindow((sm as unknown as { rig: THREE.Object3D }).rig, clip);
        expect(strike.impact, `${id} ${JSON.stringify(w)}`).toBeGreaterThanOrEqual(w.peak - 1 / 30);
        expect(strike.impact, `${id} ${JSON.stringify(w)}`).toBeLessThanOrEqual(w.stop + 2 / 30);
      }
      sm.dispose();
    }
    skins.dispose();
  }, 120_000);

  it.skipIf(!glbReady)('đặc chiêu cắt cú đòn thường đã hẹn: nện vẫn chạm đúng lúc vạch nổ; đòn thường không cắt đòn thường', async () => {
    const cache = new AssetCache({
      base: '',
      fetchManifest: async () => MANIFEST,
      load: async (url) => {
        const buf = fs.readFileSync(path.join(PUBLIC_ASSETS, url));
        return nodeGltfLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
      },
    });
    const skins = new MonsterSkins(cache, false);
    const def = MONSTER.get('boss_huyet_lang_vuong')!;
    for (let i = 0; i < 400 && skins.pending(def); i++) await new Promise((r) => setTimeout(r, 10));
    const m = skins.create(def) as SkinnedMonster;
    const anim = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false, combat: true, clockLag: 0 };
    const dt = 1 / 60;
    expect(m.bossMove('strike', 0.3)).toBe(true);
    for (let i = 0; i < 6; i++) m.update(dt, anim);
    expect(m.bossMove('strike', 0.3)).toBe(true); // đòn thường thứ hai giữa lúc vung: bỏ qua
    expect(m.actionOf('slam')).toBeNull();
    expect(m.bossMove('slam', 0.8)).toBe(true);
    let at = -1;
    for (let f = 1; f <= 70 && at < 0; f++) {
      m.update(dt, anim);
      const act = m.actionOf('slam');
      if (act && act.time >= MONSTER_SKINS[def.id]!.moves!.slam!.impact - 1e-6) at = f * dt;
    }
    expect(Math.abs(at - 0.8)).toBeLessThanOrEqual(dt + 1e-6);
    m.dispose();
    skins.dispose();
  }, 60_000);

  it.skipIf(!glbReady)('đặc chiêu tinh anh theo đồng hồ trận: khựng đòn 2 × 90 ms + khựng trúng đòn riêng không làm khung đớp lệch khung sát thương', async () => {
    const cache = new AssetCache({
      base: '',
      fetchManifest: async () => MANIFEST,
      load: async (url) => {
        const buf = fs.readFileSync(path.join(PUBLIC_ASSETS, url));
        return nodeGltfLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
      },
    });
    const skins = new MonsterSkins(cache, false);
    const def = MONSTER.get('elite_huyet_nha_lang')!;
    for (let i = 0; i < 400 && skins.pending(def); i++) await new Promise((r) => setTimeout(r, 10));
    const anim = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false, combat: true };
    // lệch (giây trận) giữa khung đớp và khung sát thương 0,8 s, theo cách sân khấu trình bày: `clockLag` > 0 lúc khựng đòn
    const drift = (clocked: boolean): number => {
      const m = skins.create(def) as SkinnedMonster;
      const dt = 1 / 60;
      let sim = 0;
      let hitAt = -1;
      expect(m.bossMove('strike', 0.8)).toBe(true);
      for (let f = 0; f < 120 && hitAt < 0; f++) {
        const frozen = (f >= 20 && f < 26) || (f >= 35 && f < 41);
        if (f === 20) m.hitReact({ crit: true, heavy: true }); // trúng đòn nặng giữa lúc gồng: khựng riêng của con quái
        const lag = frozen ? dt : 0;
        m.update(dt, clocked ? { ...anim, clockLag: lag } : anim);
        sim += dt - lag;
        const act = m.actionOf('attack');
        if (act && act.time >= STRIKE_IMPACT.elite_huyet_nha_lang! - 1e-6) hitAt = sim;
      }
      m.dispose();
      return hitAt - 0.8;
    };
    const wall = drift(false);
    const clock = drift(true);
    expect(Math.abs(clock)).toBeLessThanOrEqual(1 / 60 + 1e-6);
    expect(wall).toBeLessThan(-0.1); // giờ thật (trước #C47): đớp sớm gần bằng tổng khựng (trừ phần khựng riêng trùng)
    skins.dispose();
  }, 60_000);
});
