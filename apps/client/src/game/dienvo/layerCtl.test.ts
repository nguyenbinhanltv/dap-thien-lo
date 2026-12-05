import { describe, expect, it } from 'vitest';
import { ANIM_LAYER_IDS } from '../character/animLayers';
import { FOOT_PIN } from '../character/ikpose';
import { ANIM_BODY, ANIM_CHEST, ANIM_LUNGE, ULT_BODY } from '../character/ktBody';
import { KT_SPRING, LT_SPRING, OVERLAP_TUNE } from '../character/overlap';
import { LAYER_DIFF_MIN, LAYER_KNOBS, layerDiffMin, poseDiff } from './layerCtl';
import { TUNE_SOURCES } from './tuneSources';

// Ngoài phòng tập `tunables()` trả object thường: khóa của object = khóa núm của nhóm.
const GROUPS: Record<string, object> = {
  'anim.footPin': FOOT_PIN,
  'anim.spring': OVERLAP_TUNE,
  'anim.springKt': KT_SPRING,
  'anim.springLt': LT_SPRING,
  'anim.ult': ULT_BODY,
  'anim.lunge': ANIM_LUNGE,
  'anim.body': ANIM_BODY,
  'anim.chest': ANIM_CHEST,
};

describe('Lớp xử lý (layerCtl, DV2-2b)', () => {
  it('mỗi lớp trỏ tới nhóm/khóa núm có thật, nhóm có dòng nguồn', () => {
    const src = new Set(Object.keys(TUNE_SOURCES));
    for (const id of ANIM_LAYER_IDS) {
      for (const f of LAYER_KNOBS[id]) {
        const g = GROUPS[f.group];
        expect(g, `${id} → ${f.group}`).toBeDefined();
        expect(src.has(f.group), `nguồn ${f.group}`).toBe(true);
        for (const k of f.keys ?? []) expect(k in g!, `${f.group}.${k}`).toBe(true);
      }
    }
  });

  it('khóa chân + hạ hông chia hết nhóm anim.footPin, không trùng', () => {
    const a = LAYER_KNOBS.footPin[0]!.keys!;
    const b = LAYER_KNOBS.hipDrop[0]!.keys!;
    expect(a.filter((k) => b.includes(k))).toEqual([]);
    expect([...a, ...b].sort()).toEqual(Object.keys(FOOT_PIN).sort());
  });

  it('độ dời tối thiểu khi tắt lớp: lớp cm đang dời ít chỉ cần nửa số đọc, lớp góc giữ 2 mm', () => {
    expect(layerDiffMin('cm', 0.2)).toBeCloseTo(0.001, 9);
    expect(layerDiffMin('cm', 3)).toBe(LAYER_DIFF_MIN);
    expect(layerDiffMin('°', 0.1)).toBe(LAYER_DIFF_MIN);
  });

  it('poseDiff: lệch lớn nhất theo xương, khác độ dài = Infinity', () => {
    const a = new Float32Array([0, 0, 0, 1, 1, 1]);
    const b = new Float32Array([0, 0.003, 0, 1, 1, 1.0004]);
    expect(poseDiff(a, b)).toBeCloseTo(0.003, 6);
    expect(poseDiff(a, a)).toBe(0);
    expect(poseDiff(a, new Float32Array(3))).toBe(Infinity);
    expect(poseDiff(new Float32Array(0), new Float32Array(0))).toBe(Infinity);
  });
});
