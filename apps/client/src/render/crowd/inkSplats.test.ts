import { describe, expect, it } from 'vitest';
import { INK_SPLAT, InkSplats } from './inkSplats';

const flat = () => 0;
let s = 1;
const rng = () => {
  s = (Math.imul(s, 1664525) + 1013904223) | 0;
  return (s >>> 0) / 4294967296;
};
const make = (low = false) => new InkSplats({ low, ink: '#262A29', paper: '#F0EADF', rng });
const count = (k: InkSplats) => (k.mesh as unknown as { count: number }).count;

function wave(k: InkSplats, n: number, x0 = 0): void {
  k.begin();
  for (let i = 0; i < n; i++) k.death(x0 + i, 0, 1, 0, flat);
  k.end(flat);
}

describe('InkSplats (tóe mực khi quái lính chết, #C21)', () => {
  it('ẩn khi chưa có vết, hiện khi có con chết, ẩn lại khi vết cuối hết đời', () => {
    const k = make();
    expect(k.mesh.visible).toBe(false);
    expect(k.live).toBe(0);
    wave(k, 1);
    expect(k.mesh.visible).toBe(true);
    expect(k.live).toBe(1);
    // r178 vẽ instanced khi count > 1
    expect(count(k)).toBe(2);
    k.update(INK_SPLAT.delay + INK_SPLAT.life + 0.2);
    expect(k.mesh.visible).toBe(false);
    expect(k.live).toBe(0);
  });

  it('vết dời theo hướng bật lùi, nằm sát mặt đất, hiện trễ lúc xác đổ', () => {
    const k = make();
    k.begin();
    k.death(10, 5, 0, 1, () => 2);
    k.end(() => 2);
    expect(k.pos[0]).toBeCloseTo(10);
    expect(k.pos[2]).toBeCloseTo(5 + INK_SPLAT.slide);
    expect(k.pos[1]).toBeCloseTo(2 + INK_SPLAT.lift);
    expect(k.meta[0]).toBeGreaterThanOrEqual(INK_SPLAT.delay);
    // vết loang: độ dẹt < 1,5 (không phải sợi), trục dài theo hướng bật lùi
    expect(k.meta[2]).toBeLessThan(1.5);
    expect(k.meta[3]).toBeCloseTo(Math.PI / 2);
  });

  it('tấm nghiêng theo dốc sân (không chìm nửa dưới đất)', () => {
    const k = make();
    const slope = (x: number, z: number) => 0.03 * x - 0.05 * z;
    k.begin();
    k.death(4, 4, 1, 0, slope);
    k.end(slope);
    expect(k.tilt[0]).toBeCloseTo(0.03);
    expect(k.tilt[1]).toBeCloseTo(-0.05);
    expect(k.pos[1]).toBeCloseTo(slope(k.pos[0]!, k.pos[2]!) + INK_SPLAT.lift);
  });

  it('trần vết mỗi bước; loạt ≥ waveMin văng sợi mực, loạt nhỏ thì không', () => {
    const k = make();
    wave(k, 9);
    expect(k.splats).toBe(9);
    expect(k.strands).toBe(0);
    wave(k, 60);
    expect(k.splats).toBe(9 + INK_SPLAT.perStep);
    expect(k.strands).toBe(INK_SPLAT.strands);
    // sợi mực: độ dẹt ≥ 1,5, dài trong khoảng đặt
    const last = ((9 + INK_SPLAT.perStep + INK_SPLAT.strands - 1) % k.capacity) * 4;
    expect(k.meta[last + 2]).toBeGreaterThanOrEqual(1.5);
    expect(k.pos[last + 3]).toBeGreaterThanOrEqual(INK_SPLAT.strandLen);
    expect(k.pos[last + 3]).toBeLessThanOrEqual(INK_SPLAT.strandLen + INK_SPLAT.strandLenJit);
  });

  it('bộ đệm vòng: không vượt sức chứa, ghi đè chỗ cũ nhất, không cấp phát mảng mới', () => {
    const k = make();
    const pos = k.pos;
    for (let i = 0; i < 20; i++) wave(k, INK_SPLAT.perStep, i * 100);
    expect(k.live).toBe(k.capacity);
    expect(count(k)).toBe(k.capacity);
    expect(k.pos).toBe(pos);
    expect(k.pos.length).toBe(k.capacity * 4);
  });

  it('bộ đệm đầy: không ghi đè vết còn non, ghi đè khi vết cũ nhất đã vào pha rã', () => {
    const k = make();
    while (k.live < k.capacity) wave(k, INK_SPLAT.perStep, k.splats * 3);
    const made = k.splats;
    wave(k, 5);
    expect(k.splats).toBe(made);
    k.update(INK_SPLAT.minAge + INK_SPLAT.delay + 0.1);
    wave(k, 5);
    expect(k.splats).toBe(made + 5);
  });

  it('máy yếu: bộ đệm nhỏ hơn, ít vết mỗi bước, ít sợi', () => {
    const k = make(true);
    expect(k.capacity).toBe(INK_SPLAT.capLow);
    wave(k, 40);
    expect(k.splats).toBe(INK_SPLAT.perStepLow);
    expect(k.strands).toBe(INK_SPLAT.strandsLow);
  });

  it('clear() bỏ hết, sẵn sàng cho trận mới', () => {
    const k = make();
    wave(k, 30);
    k.clear();
    expect(k.live).toBe(0);
    expect(k.mesh.visible).toBe(false);
    wave(k, 1);
    expect(k.live).toBe(1);
  });

  it('stamp (kiếm cắm của Thiên Kiếm Vũ, #C25): vết nhỏ đúng chỗ, hiện ngay, không văng sợi mực, không tính vào loạt chết', () => {
    const k = make();
    k.stamp(4, -3, () => 1);
    expect(k.mesh.visible).toBe(true);
    expect(k.live).toBe(1);
    expect(k.stamps).toBe(1);
    expect(k.splats).toBe(0);
    expect(k.strands).toBe(0);
    expect(k.pos[0]).toBe(4);
    expect(k.pos[1]).toBeCloseTo(1 + INK_SPLAT.lift, 5);
    expect(k.pos[2]).toBe(-3);
    expect(k.pos[3]).toBeLessThanOrEqual(INK_SPLAT.stampR * (1 + INK_SPLAT.stampJit) + 1e-6);
    expect(k.pos[3]).toBeGreaterThanOrEqual(INK_SPLAT.stampR * (1 - INK_SPLAT.stampJit) - 1e-6);
    // nhỏ hơn vết quái chết (vết kiếm cắm là chấm phụ, không lấp sân)
    expect(INK_SPLAT.stampR).toBeLessThan(INK_SPLAT.r);
    // hiện ngay (không trễ như xác đổ), là vết loang (không phải sợi)
    expect(k.meta[0]).toBe(0);
    expect(k.meta[2]).toBeLessThan(1.5);
    k.update(INK_SPLAT.life + 0.1);
    expect(k.mesh.visible).toBe(false);
  });

  it('stamp nhường vết quái chết: bộ đệm đầy vết còn sống thì bỏ vết kiếm cắm, vết chết vẫn theo quy tắc cũ', () => {
    const k = make(true);
    for (let i = 0; i < k.capacity; i++) k.stamp(i, 0, flat);
    expect(k.live).toBe(k.capacity);
    k.update(INK_SPLAT.minAge + 0.05);
    const st = k.stamps;
    // chỗ cũ nhất còn trong đời: vết kiếm cắm mới bị bỏ
    k.stamp(99, 0, flat);
    expect(k.stamps).toBe(st);
    // vết chết thì được ghi đè chỗ đã qua minAge
    wave(k, 1, 500);
    expect(k.splats).toBe(1);
    // sau một đời: vết kiếm cắm ghi được lại
    k.update(INK_SPLAT.life);
    k.stamp(99, 0, flat);
    expect(k.stamps).toBe(st + 1);
  });

  it('chỉ mực trộn thường: không cộng, không ghi độ sâu, vẽ dưới bóng bầy', () => {
    const k = make();
    const m = k.mesh.material as { blending: number; depthWrite: boolean; transparent: boolean };
    expect(m.blending).toBe(1); // NormalBlending
    expect(m.depthWrite).toBe(false);
    expect(m.transparent).toBe(true);
    expect(k.mesh.renderOrder).toBeLessThan(-5);
    expect(k.mesh.renderOrder).toBeGreaterThan(-6);
  });
});
