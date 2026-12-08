import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { type ClipsFile, GROUPS, type GroupKey, KT_EXTRA_CLIPS, clipPlan, clipSetErrors } from './chr-build.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clipsFile = JSON.parse(fs.readFileSync(path.join(here, '../data/chr-v4-clips.json'), 'utf8')) as ClipsFile;
const names = (g: GroupKey): string[] => clipPlan(g, clipsFile).map(([k]) => k);
// clip đã gỡ (08/12): bốn clip đòn cũ và tuyệt chiêu riêng cũ của Lâm Thồn
const REMOVED = ['atk_old_1', 'atk_old_2', 'atk_old_3', 'ult_old', 'ult_co_chi'];

describe('danh sách clip mỗi thư viện (clipPlan)', () => {
  const groups = Object.keys(GROUPS) as GroupKey[];
  it('ba thư viện (Kiếm tu nam/nữ, Lâm Thồn) có CÙNG một bộ clip', () => {
    expect([...groups].sort()).toEqual(['lp', 'ltlp', 'nulp']);
    expect(Object.fromEntries(groups.map((g) => [g, GROUPS[g].lib]))).toEqual({ lp: 'anim_kiem_tu_nam', ltlp: 'anim_lam_thon', nulp: 'anim_kiem_tu_nu' });
    const ref = [...names('lp')].sort();
    for (const g of groups) expect([...names(g)].sort(), g).toEqual(ref);
    expect(clipSetErrors(Object.fromEntries(groups.map((g) => [g, names(g)])))).toEqual([]);
  });
  it('Lâm Thồn nhận đủ clip riêng Kiếm tu (retarget từ KT_RIG, nguồn -3), không còn clip riêng cũ', () => {
    for (const g of ['ltlp'] as const) {
      const plan = new Map(clipPlan(g, clipsFile));
      for (const k of Object.keys(KT_EXTRA_CLIPS)) expect(plan.get(k), `${g}:${k}`).toBe(-3);
      for (const k of ['atk_1', 'atk_2', 'atk_3', 'ult_van_kiem', 'base_idle', 'react_death', 'cue_enter', 'move_run_back'])
        expect(plan.has(k), `${g}:${k}`).toBe(true);
    }
  });
  it('không thư viện nào còn clip đã gỡ', () => {
    for (const g of groups) for (const k of REMOVED) expect(names(g), `${g}:${k}`).not.toContain(k);
    for (const k of REMOVED) expect(Object.keys(clipsFile.clips)).not.toContain(k);
  });
  it('clipSetErrors báo thư viện thiếu / thừa clip so với lp', () => {
    const lp = names('lp');
    const errs = clipSetErrors({ lp, ltlp: [...lp.filter((k) => k !== 'ult_van_kiem'), 'ult_co_chi'] });
    expect(errs).toEqual(['ltlp: thiếu [ult_van_kiem], thừa [ult_co_chi] so với lp']);
  });
});
