import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { t } from '@dtl/content';
import { AssetCache, type Manifest } from '../core/assets';
import { nodeGltfLoader } from '../core/gltfTestLoader';
import { V4_LIBS, V4_MODELS, clipsOf, templateOf, v4KeyOf } from '../character/tripoV4';
import { CLIP_CATS, CLIP_OWNER, clipCatalog, entrySub, expectedClipNames, liveCatalog, modelOfOwner, useText } from './clipCatalog';
import { LAB_MODELS } from './clipLab';

const by = (g: 'm' | 'f' | 'lt') => new Map(clipCatalog(g).map((e) => [e.name, e]));

describe('danh mục clip (dữ liệu)', () => {
  it('đủ mọi clip: đúng thư viện Tripo của model, không còn pose IK; mỗi mục có nhóm, nguồn, chữ hiển thị', () => {
    for (const g of LAB_MODELS) {
      const names = new Set(expectedClipNames(g));
      expect([...names].sort(), g).toEqual(Object.keys(clipsOf(v4KeyOf(g))).sort());
      for (const n of names) expect(n, `${g}:${n}`).not.toMatch(/^pose_/);
      const cat = clipCatalog(g);
      expect(cat.length).toBe(names.size);
      for (const e of cat) {
        expect(CLIP_CATS).toContain(e.cat);
        expect(entrySub(e)).not.toMatch(/dienvo\./);
        for (const u of e.uses) expect(useText(u), `${g}:${e.name}:${u.k}`).not.toMatch(/dienvo\./);
      }
    }
  });

  it('vai trò khớp đường game: ba model cùng bộ clip (08/12); đứng nghỉ base_idle, đòn thường atk_*, tuyệt chiêu ult_van_kiem', () => {
    const m = by('m');
    const lt = by('lt');
    for (const x of [m, lt, by('f')]) {
      expect(x.get('base_guard')).toMatchObject({ cat: 'base', unused: false });
      expect(x.get('base_idle')).toMatchObject({ cat: 'base', src: 'tripo_own', loop: true, unused: false });
      for (const c of ['idle', 'kt_idle', 'atk_old_1', 'atk_old_2', 'atk_old_3', 'ult_old', 'ult_co_chi']) expect(x.get(c), c).toBeUndefined();
      for (const c of ['atk_1', 'atk_2', 'atk_3']) {
        expect(x.get(c), c).toMatchObject({ cat: 'basic', src: 'tripo_own', unused: false });
        expect(x.get(c)!.uses.some((u) => u.k === 'basic'), c).toBe(true);
      }
      expect(x.get('ult_van_kiem')).toMatchObject({ cat: 'ult', src: 'tripo_own', unused: false });
      expect(x.get('move_dodge')).toMatchObject({ cat: 'react' });
      for (const c of ['cue_enter', 'cue_win', 'react_stun', 'react_knockdown', 'react_getup']) expect(x.get(c), c).toMatchObject({ unused: false });
      expect(x.get('cue_enter')).toMatchObject({ cat: 'stage', src: 'tripo_own' });
    }
    expect(m.get('base_walk')).toMatchObject({ cat: 'base', src: 'tripo' });
    expect(m.get('base_run')).toMatchObject({ cat: 'base', src: 'tripo', unused: false });
    for (const c of ['skill_kiem_khi_tram', 'skill_thien_kiem_vu', 'skill_phi_kiem_truy_hon', 'skill_hoanh_kiem', 'skill_loi_dinh']) expect(m.get(c), c).toMatchObject({ cat: 'skill', unused: false });
    // chiêu Tuyệt Thức Quyết dùng clip Kiếm tu gần nhất: chỗ dùng ghi tên chiêu Lâm Thồn
    const use = (clip: string, skill: string) => lt.get(clip)!.uses.some((u) => u.k === 'skill' && u.a?.s === t(`skill.${skill}.name`));
    expect(use('skill_thuan_di', 'skl_mai_hoa_phong_an')).toBe(true);
    expect(use('skill_tran_kiem', 'skl_ngung_than_an')).toBe(true);
    expect(use('skill_ngu_kiem_tran', 'skl_ho_phong_hoan_vu')).toBe(true);
  });

  it('Kiếm tu nữ (T2 08/12): base_walk, base_guard, base_run chung như nam; cue_enter, cue_win, react_hit, react_death là clip riêng Kiếm tu; base_idle riêng nữ', () => {
    const f = by('f');
    expect(f.get('cue_enter')).toMatchObject({ src: 'tripo_own', cat: 'stage', unused: false });
    expect(f.get('cue_win')).toMatchObject({ src: 'tripo_own', cat: 'stage', unused: false });
    expect(f.get('base_guard')).toMatchObject({ src: 'tripo', cat: 'base', unused: false });
    expect(f.get('base_idle')).toMatchObject({ src: 'tripo_own', cat: 'base', unused: false });
    expect(f.get('base_walk')).toMatchObject({ src: 'tripo', cat: 'base' });
    expect(f.get('react_hit')).toMatchObject({ src: 'tripo_own', cat: 'react', unused: false });
    expect(f.get('react_death')).toMatchObject({ src: 'tripo_own', cat: 'react', unused: false });
    expect(f.get('base_run')).toMatchObject({ src: 'tripo', cat: 'base' });
    expect(f.get('atk_2')).toMatchObject({ src: 'tripo_own', cat: 'basic' });
  });

  it('clip Tripo game không phát vẫn vào đúng nhóm theo tên (xoay 90° ở Di chuyển)', () => {
    for (const g of LAB_MODELS) expect(by(g).get('move_turn_l'), g).toMatchObject({ cat: 'react', unused: true });
  });

  it('chủ mục ↔ model, danh mục sống dùng tên thật', () => {
    for (const g of LAB_MODELS) expect(modelOfOwner(CLIP_OWNER[g])).toBe(g);
    expect(modelOfOwner(undefined)).toBe('m');
    const live = liveCatalog('lt', [
      { name: 'base_guard', dur: 9 },
      { name: 'clip_la', dur: 1 },
    ]);
    expect(live.map((e) => e.name).sort()).toEqual(['base_guard', 'clip_la']);
    expect(live.find((e) => e.name === 'base_guard')!.dur).toBe(9);
    expect(live.find((e) => e.name === 'clip_la')).toMatchObject({ unused: true, cat: 'base' });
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
    it('tên clip dựng lại từ dữ liệu = bảng clip của template (Kiếm tu nam, nữ, Lâm Thồn)', async () => {
      for (const g of LAB_MODELS) {
        const key = v4KeyOf(g);
        const [h, lib] = await Promise.all([cache.acquire(V4_MODELS[key]), cache.acquire(V4_LIBS[key])]);
        const tpl = templateOf(h, lib, key);
        const real = new Set(tpl.clips.map((c) => c.name));
        expect([...real].sort(), g).toEqual([...expectedClipNames(g)].sort());
        h.release();
        lib.release();
      }
    });
  },
);
