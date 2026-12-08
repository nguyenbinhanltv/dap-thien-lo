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

  it('vai trò khớp đường game: Kiếm tu nam đứng nghỉ bằng kt_idle (idle chung không phát), Lâm Thồn bằng idle; đòn thường kt_atk_* (Lâm Thồn attack*)', () => {
    const m = by('m');
    const lt = by('lt');
    expect(m.get('kt_idle')).toMatchObject({ cat: 'base', src: 'tripo_own', unused: false });
    expect(m.get('idle')).toMatchObject({ cat: 'base', unused: true });
    expect(lt.get('idle')).toMatchObject({ cat: 'base', unused: false });
    for (const c of ['kt_atk_1', 'kt_atk_2', 'kt_atk_3']) {
      expect(m.get(c), c).toMatchObject({ cat: 'basic', src: 'tripo_own', unused: false });
      expect(m.get(c)!.uses.some((u) => u.k === 'basic'), c).toBe(true);
      expect(lt.get(c), c).toBeUndefined();
    }
    // Kiếm tu: clip đòn chung chỉ còn chiêu mượn tạm, vẫn ở nhóm Đòn thường; Lâm Thồn vẫn đánh thường bằng chúng
    for (const c of ['attack', 'attack_2', 'attack_3']) {
      expect(m.get(c), c).toMatchObject({ cat: 'basic' });
      expect(lt.get(c), c).toMatchObject({ cat: 'basic', unused: false });
      expect(lt.get(c)!.uses.some((u) => u.k === 'basic'), c).toBe(true);
    }
    // tuyệt chiêu Kiếm tu = clip riêng; `ult_kiem` chung không còn phát trên model có clip riêng
    expect(m.get('kt_ult_van_kiem')).toMatchObject({ cat: 'ult', src: 'tripo_own', unused: false });
    expect(m.get('ult_kiem')).toMatchObject({ cat: 'ult', unused: true });
    // chiêu có clip riêng: nhóm Chiêu, KHÔNG ghi "mượn tạm"
    for (const c of ['kt_kiem_khi_tram', 'kt_thien_kiem_vu', 'kt_phi_kiem_truy_hon', 'kt_hoanh_kiem', 'kt_loi_dinh']) {
      expect(m.get(c), c).toMatchObject({ cat: 'skill', unused: false });
      expect(m.get(c)!.uses.some((u) => u.borrow), c).toBe(false);
    }
    expect(m.get('dodge')).toMatchObject({ cat: 'react', unused: false });
    for (const c of ['enter_arena', 'victory', 'stunned_loop', 'knockdown', 'get_up']) expect(m.get(c), c).toMatchObject({ unused: false });
  });

  it('chiêu chưa có clip riêng: chỗ dùng ghi "mượn tạm", clip vẫn ở nhóm vai chính (attack ở Đòn thường)', () => {
    for (const g of LAB_MODELS) {
      const e = by(g).get('attack')!;
      const borrowed = e.uses.filter((u) => u.borrow);
      expect(borrowed.length, g).toBeGreaterThan(0);
      expect(borrowed.every((u) => u.k === 'skill'), g).toBe(true);
      expect(useText(borrowed[0]!)).toContain(t('dienvo.clipcat.borrow'));
      expect(e.cat).toBe('basic');
    }
  });

  it('Kiếm tu nữ: clip Tripo riêng kt_* thay clip chung cùng vai (vào sân kt_enter, thắng kt_win, trúng đòn kt_hit_l, chết kt_death)', () => {
    const f = by('f');
    expect(f.get('kt_enter')).toMatchObject({ src: 'tripo_own', cat: 'stage', unused: false });
    expect(f.get('kt_win')).toMatchObject({ src: 'tripo_own', cat: 'stage', unused: false });
    expect(f.get('kt_idle_combat')).toMatchObject({ cat: 'base', unused: false });
    expect(f.get('kt_hit_l')).toMatchObject({ unused: false });
    expect(f.get('kt_death')).toMatchObject({ unused: false });
    expect(f.get('enter_arena')).toMatchObject({ cat: 'stage', unused: true });
    expect(f.get('victory')).toMatchObject({ cat: 'stage', unused: true });
  });

  it('clip Tripo game không phát vẫn vào đúng nhóm theo tên (Lâm Thồn: ult_kiem / ult_co_chi ở Tuyệt chiêu, enter_arena ở Vào sân)', () => {
    const lt = by('lt');
    expect(lt.get('ult_kiem')).toMatchObject({ cat: 'ult', unused: true });
    expect(lt.get('ult_co_chi')).toMatchObject({ cat: 'ult', src: 'tripo_own', unused: true });
    expect(lt.get('enter_arena')).toMatchObject({ cat: 'stage', unused: true });
  });

  it('chủ mục ↔ model, danh mục sống dùng tên thật', () => {
    for (const g of LAB_MODELS) expect(modelOfOwner(CLIP_OWNER[g])).toBe(g);
    expect(modelOfOwner(undefined)).toBe('m');
    const live = liveCatalog('lt', [
      { name: 'idle', dur: 9 },
      { name: 'clip_la', dur: 1 },
    ]);
    expect(live.map((e) => e.name).sort()).toEqual(['clip_la', 'idle']);
    expect(live.find((e) => e.name === 'idle')!.dur).toBe(9);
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
