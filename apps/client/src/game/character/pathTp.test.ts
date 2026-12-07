import { describe, expect, it } from 'vitest';
import { PATHS } from '@dtl/content';
import { PATH_TP, tpPathOf } from './pathTp';

describe('PATH_TP: bảng Thân Pháp theo hướng tu', () => {
  it('Kiếm tu giữ nguyên hành vi TP-1 (khóa): nét kéo, lướt thấp, cut-in', () => {
    expect(PATH_TP.kiem_tu).toEqual({ smear: true, glide: true, cutin: true });
  });
  it('tpPathOf: công pháp của hướng có dòng thì ra khóa hướng, hướng chưa có / khóa trống / lạ thì undefined', () => {
    for (const p of PATHS) for (const m of p.methods) expect(tpPathOf(m)).toBe(PATH_TP[p.id] ? p.id : undefined);
    expect(tpPathOf(undefined)).toBeUndefined();
    expect(tpPathOf('')).toBeUndefined();
    expect(tpPathOf('khong_co_cong_phap')).toBeUndefined();
  });
  it('mọi khóa PATH_TP là hướng thật', () => {
    const ids = new Set(PATHS.map((p) => p.id));
    for (const path of Object.keys(PATH_TP)) expect(ids.has(path), path).toBe(true);
  });
});
