import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { POSES } from '@dtl/content';
import { AssetCache, type Manifest } from '../core/assets';
import { nodeGltfLoader } from '../core/gltfTestLoader';
import { V4_LIBS, V4_MODELS, clipsOf, templateOf, v4KeyOf } from '../character/tripoV4';
import { CLIP_CATS, CLIP_OWNER, clipCatalog, entrySub, expectedClipNames, liveCatalog, modelOfOwner, useText } from './clipCatalog';
import { LAB_MODELS } from './clipLab';

const by = (g: 'm' | 'f' | 'lt') => new Map(clipCatalog(g).map((e) => [e.name, e]));

describe('danh mục clip (dữ liệu)', () => {
  it('đủ mọi clip: thư viện Tripo + mọi pose IK + tên gọi riêng của bộ kt; mỗi mục có nhóm, nguồn, chữ hiển thị', () => {
    for (const g of LAB_MODELS) {
      const names = new Set(expectedClipNames(g));
      for (const n of Object.keys(clipsOf(v4KeyOf(g)))) expect(names.has(n), `${g}:${n}`).toBe(true);
      for (const p of POSES) expect(names.has(`pose_${p.id}`), `${g}:${p.id}`).toBe(true);
      expect(names.has('getup'), g).toBe(g !== 'lt');
      const cat = clipCatalog(g);
      expect(cat.length).toBe(names.size);
      for (const e of cat) {
        expect(CLIP_CATS).toContain(e.cat);
        expect(entrySub(e)).not.toMatch(/dienvo\./);
        for (const u of e.uses) expect(useText(u), `${g}:${e.name}:${u.k}`).not.toMatch(/dienvo\./);
      }
    }
  });

  it('vai trò khớp đường game: Kiếm tu đứng nghỉ bằng kt_idle (idle Tripo chỉ dự phòng ?animx=0), Lâm Thồn bằng idle Tripo', () => {
    const m = by('m');
    const lt = by('lt');
    expect(m.get('kt_idle')).toMatchObject({ cat: 'base', fallbackOnly: false, unused: false });
    expect(m.get('idle')).toMatchObject({ cat: 'base', fallbackOnly: true });
    expect(lt.get('idle')).toMatchObject({ cat: 'base', fallbackOnly: false, unused: false });
    expect(m.get('pose_kt_atk1')).toMatchObject({ cat: 'basic', unused: false });
    // `attack` vẫn là clip của trạng thái đòn một lần (`attack()`, nhánh dự phòng của nhịp vung Biển Quái), ba đòn thường cắt từ nó chỉ dự phòng
    expect(m.get('attack')).toMatchObject({ cat: 'basic', fallbackOnly: false });
    expect(m.get('attack_2')).toMatchObject({ cat: 'basic', fallbackOnly: true });
    expect(lt.get('attack')).toMatchObject({ cat: 'basic', fallbackOnly: false });
    expect(m.get('pose_kt_ult')).toMatchObject({ cat: 'ult', unused: false });
    expect(m.get('ult_kiem')).toMatchObject({ cat: 'ult', fallbackOnly: true });
    expect(m.get('pose_kt_cast_phi_kiem')).toMatchObject({ cat: 'skill', src: 'pose_kt', unused: false });
    // pose kt có trong bảng clip của Lâm Thồn nhưng `playClip` chặn
    expect(lt.get('pose_kt_ult')).toMatchObject({ unused: true, src: 'pose_kt' });
    expect(lt.get('pose_kt_ult')!.uses.map((u) => u.k)).toEqual(['kt_only']);
    // sân khấu chưa phát tuyệt chiêu Lâm Thồn (castClipOf chỉ nhận Kiếm tu)
    expect(lt.get('ult_co_chi')).toMatchObject({ src: 'tripo_own', unused: true });
  });

  it('Kiếm tu nữ: pose kt mang clip Tripo riêng nữ, tên gọi vào sân trỏ sang kt_enter; hất ngã nối `getup`', () => {
    const f = by('f');
    expect(f.get('pose_kt_win')).toMatchObject({ src: 'pose_kt_tripo', of: 'kt_win', cat: 'stage', unused: false });
    expect(f.get('enter_arena')).toMatchObject({ src: 'alias', of: 'kt_enter', cat: 'stage', unused: false });
    expect(f.get('kt_enter')).toMatchObject({ src: 'tripo_own', unused: false });
    expect(f.get('getup')).toMatchObject({ src: 'alias', of: 'kt_getup', cat: 'react', unused: false });
    expect(by('m').get('pose_kt_win')).toMatchObject({ src: 'pose_kt' });
  });

  it('đòn thường: pose_phi_kiem* (đường FxMsg → perform) dựng từ kt_atk1..3 (bộ kt) hoặc attack* (Lâm Thồn), game phát', () => {
    const m = by('m');
    const lt = by('lt');
    expect(m.get('pose_phi_kiem_2')).toMatchObject({
      cat: 'basic',
      src: 'pose_basic',
      of: 'pose_kt_atk2',
      unused: false,
      fallbackOnly: false,
    });
    expect(lt.get('pose_phi_kiem_3')).toMatchObject({ cat: 'basic', src: 'pose_basic', of: 'attack_3', unused: false });
    expect(lt.get('attack_2')).toMatchObject({ cat: 'basic', unused: false, fallbackOnly: false });
  });

  it('chiêu: Lâm Thồn ra chiêu bằng pose IK của chiêu (sân khấu không có clip chiêu thay); pose IK chiêu của Kiếm tu bị clip chiêu ghi đè', () => {
    const lt = by('lt').get('pose_kiem_khi_tram')!;
    expect(lt).toMatchObject({ cat: 'skill', src: 'pose_ik', unused: false });
    expect(lt.uses.map((u) => u.k)).toContain('ik_skill');
    const m = by('m').get('pose_kiem_khi_tram')!;
    expect(m).toMatchObject({ cat: 'ik', unused: true });
    expect(m.uses.every((u) => u.ref)).toBe(true);
  });

  it('clip Tripo game không phát vẫn vào đúng nhóm theo tên (Lâm Thồn: ult_kiem / ult_co_chi ở Tuyệt chiêu, enter_arena ở Vào sân)', () => {
    const lt = by('lt');
    expect(lt.get('ult_kiem')).toMatchObject({ cat: 'ult', unused: true });
    expect(lt.get('ult_co_chi')).toMatchObject({ cat: 'ult', unused: true });
    expect(lt.get('enter_arena')).toMatchObject({ cat: 'stage', unused: true });
  });

  it('chủ mục ↔ model, danh mục sống dùng tên thật', () => {
    for (const g of LAB_MODELS) expect(modelOfOwner(CLIP_OWNER[g])).toBe(g);
    expect(modelOfOwner(undefined)).toBe('m');
    const live = liveCatalog('lt', [
      { name: 'idle', dur: 9 },
      { name: 'pose_la_hoan', dur: 1 },
    ]);
    expect(live.map((e) => e.name).sort()).toEqual(['idle', 'pose_la_hoan']);
    expect(live.find((e) => e.name === 'idle')!.dur).toBe(9);
    expect(live.find((e) => e.name === 'pose_la_hoan')).toMatchObject({ unused: true, cat: 'ik' });
  });
});

const PUBLIC_ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/assets');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(PUBLIC_ASSETS, 'manifest.json'), 'utf8')) as Manifest;
const haveAsset = (id: string): boolean => !!MANIFEST.assets[id] && fs.existsSync(path.join(PUBLIC_ASSETS, MANIFEST.assets[id]!.file));
const cache = new AssetCache({
  base: '',
  fetchManifest: async () => MANIFEST,
  load: async (url) => {
    const buf = fs.readFileSync(path.join(PUBLIC_ASSETS, url));
    return nodeGltfLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  },
});

describe.skipIf(![V4_MODELS.lp, V4_LIBS.lp, V4_MODELS.flp, V4_LIBS.flp, V4_MODELS.ltlp, V4_LIBS.ltlp].every(haveAsset))(
  'danh mục clip khớp model thật (không trôi khỏi templateOf)',
  () => {
    it('tên clip dựng lại từ dữ liệu = bảng clip của template + pose có trong thư viện pose (Kiếm tu nam, nữ, Lâm Thồn)', async () => {
      for (const g of LAB_MODELS) {
        const key = v4KeyOf(g);
        const [h, lib] = await Promise.all([cache.acquire(V4_MODELS[key]), cache.acquire(V4_LIBS[key])]);
        const tpl = templateOf(h, lib, key);
        const real = new Set(tpl.clips.map((c) => c.name));
        for (const p of POSES) if (tpl.poses?.has(p.id)) real.add(`pose_${p.id}`);
        expect([...real].sort(), g).toEqual([...expectedClipNames(g)].sort());
        h.release();
        lib.release();
      }
    });
  },
);
