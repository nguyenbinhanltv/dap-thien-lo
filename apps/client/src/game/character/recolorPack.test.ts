import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MONSTER } from '@dtl/content';
import { crowdCapable } from '../action/crowdKit';
import { MONSTER_SKINS } from './monsterSkins';

const MANIFEST = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/assets/manifest.json'), 'utf8')) as {
  assets: Record<string, { skinned: boolean; class: string }>;
};

/** Gói R (ENEMY_PIPELINE_PLAN.md tầng R) + Tâm Ma Ảnh: loại → GLB mượn. */
const PACK: Record<string, string> = {
  mon_anh_hac: 'mon_van_hac',
  elite_anh_hac_vuong: 'elite_van_hac_vuong',
  mon_hoa_dieu: 'mon_van_hac',
  mon_quy_ho: 'mon_hoa_van_ho',
  mon_may_ho: 'mon_hoa_van_ho',
  mon_may_lang: 'mon_soi_xam',
  elite_may_lang_vuong: 'elite_huyet_nha_lang',
  mon_lo_thach_ve: 'mon_thach_tuong_vo_si',
  elite_lo_thach_tuong: 'elite_thach_tuong_dai_tuong',
  mon_lo_anh: 'mon_kinh_linh',
  mon_tam_ma: 'mon_cot_ve_kiem_thu',
};

describe('gói R: biến thể đổi bảng màu trên GLB sẵn có', () => {
  it('mỗi loại có skin mượn đúng GLB có xương, đổi hẳn bảng màu, nạp lười', () => {
    for (const [id, asset] of Object.entries(PACK)) {
      const s = MONSTER_SKINS[id];
      expect(s, id).toBeDefined();
      expect(s!.asset, id).toBe(asset);
      expect(MANIFEST.assets[asset]?.skinned, `${id} → ${asset}`).toBe(true);
      expect(s!.palette, id).toBeDefined();
      expect(s!.lazy, id).toBe(true);
    }
  });

  it('quái lính trong gói vẽ bằng model của chính nó ở Biển Quái (không còn lùi về sói xám)', () => {
    for (const id of Object.keys(PACK)) {
      if (MONSTER.get(id)?.elite) continue;
      expect(crowdCapable(id), id).toBe(true);
    }
  });
});
