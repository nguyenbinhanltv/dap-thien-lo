import { describe, expect, it } from 'vitest';
import { checkIdlePerf, findBaseline, mergeBaseline, type IdlePerfRow } from './idleGate';

const row = (o: Partial<IdlePerfRow> = {}): IdlePerfRow => ({
  scenario: 'thi-luyen',
  speed: 1,
  renderer: 'webgpu',
  viewport: '1280x720',
  style: 'thuymac',
  frames: 6000,
  cpuAvgMs: 1.6,
  cpuP95Ms: 2.3,
  cpuMaxMs: 9,
  drawMax: 68,
  trisMax: 279_284,
  textures: 71,
  geometries: 169,
  heapMB: 190,
  ...o,
});

describe('cổng hiệu năng sân khấu idle', () => {
  it('bằng baseline thì đạt, không cảnh báo', () => {
    expect(checkIdlePerf(row(), row())).toEqual({ fail: [], warn: [] });
  });
  it('không có baseline: chỉ áp ngân sách và cảnh báo', () => {
    const r = checkIdlePerf(row());
    expect(r.fail).toEqual([]);
    expect(r.warn).toHaveLength(1);
    expect(checkIdlePerf(row({ drawMax: 301 })).fail).toHaveLength(1);
    expect(checkIdlePerf(row({ trisMax: 2_000_001 })).fail).toHaveLength(1);
    expect(checkIdlePerf(row({ cpuP95Ms: 8.1 })).fail).toHaveLength(1);
  });
  it('số đếm tệ hơn baseline quá 10% (cộng khoảng tuyệt đối) thì chặn', () => {
    // 68 × 1,1 + 4 = 78,8
    expect(checkIdlePerf(row({ drawMax: 78 }), row()).fail).toEqual([]);
    expect(checkIdlePerf(row({ drawMax: 79 }), row()).fail).toHaveLength(1);
    expect(checkIdlePerf(row({ trisMax: 330_000 }), row()).fail).toHaveLength(1);
    // 71 × 1,1 + 3 = 81,1
    expect(checkIdlePerf(row({ textures: 81 }), row()).fail).toEqual([]);
    expect(checkIdlePerf(row({ textures: 82 }), row()).fail).toHaveLength(1);
  });
  it('tốt hơn baseline thì đạt', () => {
    expect(checkIdlePerf(row({ drawMax: 40, trisMax: 100_000, textures: 50 }), row())).toEqual({ fail: [], warn: [] });
  });
  it('ms và heap chỉ cảnh báo khi còn trong ngân sách', () => {
    const r = checkIdlePerf(row({ cpuP95Ms: 5, heapMB: 300 }), row());
    expect(r.fail).toEqual([]);
    expect(r.warn).toHaveLength(2);
  });
  it('khác backend, viewport hoặc style thì chặn, không so chéo', () => {
    expect(checkIdlePerf(row({ renderer: 'webgl2' }), row()).fail).toHaveLength(1);
    expect(checkIdlePerf(row({ viewport: '1920x1080' }), row()).fail).toHaveLength(1);
    expect(checkIdlePerf(row({ style: 'goc' }), row()).fail).toHaveLength(1);
  });
  it('lần đo quá ít khung là không hợp lệ', () => {
    expect(checkIdlePerf(row({ frames: 10 }), row()).fail).toHaveLength(1);
  });
  it('gộp baseline: thay dòng cùng cảnh, giữ cảnh khác', () => {
    let b = mergeBaseline(null, row(), 'a');
    b = mergeBaseline(b, row({ scenario: 'boss' }), 'b');
    b = mergeBaseline(b, row({ drawMax: 50 }), 'c');
    expect(b.rows).toHaveLength(2);
    expect(b.note).toBe('c');
    expect(findBaseline(b, row())?.drawMax).toBe(50);
    expect(findBaseline(b, row({ scenario: 'boss' }))?.drawMax).toBe(68);
    expect(findBaseline(b, row({ speed: 4 }))).toBeUndefined();
  });
});
