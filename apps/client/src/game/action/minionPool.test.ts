import { describe, expect, it } from 'vitest';
import { MINION_FX, MinionPool, POOL_BITE, POOL_DYING, POOL_RISE, POOL_RUN, capCorpses, type CrowdSink, type FieldView } from './minionPool';

/** Bầy giả: ba mảng 4 float/bản thể như `CrowdMesh`, ghi lại lần đổi clip. */
function sink(capacity: number): CrowdSink & { clips: number[]; anim: Float32Array } {
  const s = {
    capacity,
    pose: new Float32Array(capacity * 4),
    fx: new Float32Array(capacity * 4),
    anim: new Float32Array(capacity * 4),
    clips: new Array<number>(capacity).fill(-1),
    count: 0,
    setClip(i: number, clip: number) {
      s.clips[i] = clip;
    },
    move(from: number, to: number) {
      for (let k = 0; k < 4; k++) {
        s.pose[to * 4 + k] = s.pose[from * 4 + k]!;
        s.fx[to * 4 + k] = s.fx[from * 4 + k]!;
      }
      s.clips[to] = s.clips[from]!;
    },
  };
  return s;
}

function field(n: number): FieldView & { alive: Uint8Array; x: Float32Array; z: Float32Array; yaw: Float32Array } {
  return { alive: new Uint8Array(n), x: new Float32Array(n), z: new Float32Array(n), yaw: new Float32Array(n) };
}

function make(capacity = 8, slots = 16) {
  const mesh = sink(capacity);
  const slotInst = new Int16Array(slots).fill(-1);
  let r = 0;
  const pool = new MinionPool(mesh, slotInst, { clips: { run: 0, bite: 1, death: 2 }, clipDur: [0.6, 0.5, 1.2], scale: 1, runRate: 1, rng: () => (r = (r + 0.37) % 1) });
  return { mesh, slotInst, pool, f: field(slots) };
}

const DT = 1 / 60;

describe('MinionPool: bể bản thể quái lính', () => {
  it('sinh: nối ô nhớ ↔ bản thể, hiện dần từ mực rồi chạy; số bản thể vẽ = số con', () => {
    const { mesh, slotInst, pool, f } = make();
    f.alive[3] = 1;
    f.x[3] = 5;
    f.z[3] = -2;
    const k = pool.spawn(3, 5, 0.5, -2, 1);
    expect(k).toBe(0);
    expect([slotInst[3], pool.n, mesh.count, pool.state[0], mesh.clips[0]]).toEqual([0, 1, 1, POOL_RISE, 0]);
    expect(mesh.fx[1]).toBe(1);
    for (let t = 0; t < MINION_FX.riseSec + 0.05; t += DT) pool.update(DT, f, 0.5);
    expect(pool.state[0]).toBe(POOL_RUN);
    expect(mesh.fx[1]).toBe(0);
    expect(mesh.pose[1]).toBeCloseTo(0.5, 5);
  });

  it('bám vị trí mô phỏng có làm mượt và quay mặt theo đường ngắn nhất', () => {
    const { mesh, pool, f } = make();
    f.alive[0] = 1;
    pool.spawn(0, 0, 0, 0, 3.0);
    f.x[0] = 2;
    f.z[0] = 1;
    f.yaw[0] = -3.0;
    pool.update(DT, f, 0);
    expect(mesh.pose[0]).toBeGreaterThan(0);
    expect(mesh.pose[0]).toBeLessThan(2);
    // 3,0 → −3,0 rad qua mốc π (0,28 rad), không quay ngược cả vòng
    expect(mesh.pose[3]).toBeGreaterThan(3.0);
    for (let i = 0; i < 60; i++) pool.update(DT, f, 0);
    expect(mesh.pose[0]).toBeCloseTo(2, 2);
    expect(mesh.pose[2]).toBeCloseTo(1, 2);
  });

  it('trúng đòn chớp rồi tắt dần; cắn phát clip cắn rồi về chạy', () => {
    const { mesh, pool, f } = make();
    f.alive[0] = 1;
    pool.spawn(0, 0, 0, 0, 0);
    pool.hit(0, false, 1, 0);
    expect(mesh.fx[0]).toBe(1);
    pool.update(MINION_FX.flashSec / 2, f, 0);
    expect(mesh.fx[0]).toBeCloseTo(0.5, 5);
    pool.bite(0);
    expect([pool.state[0], mesh.clips[0]]).toEqual([POOL_BITE, 1]);
    for (let t = 0; t < 0.6; t += DT) pool.update(DT, f, 0);
    expect([pool.state[0], mesh.clips[0], mesh.fx[0]]).toEqual([POOL_RUN, 0, 0]);
  });

  it('chết: tách khỏi ô nhớ ngay, bật lùi theo hướng đòn, tan mực rồi trả ô', () => {
    const { mesh, slotInst, pool, f } = make();
    f.alive[2] = 1;
    pool.spawn(2, 0, 0, 0, 0);
    for (let i = 0; i < 30; i++) pool.update(DT, f, 0);
    f.alive[2] = 0;
    pool.hit(0, true, 1, 0);
    expect([slotInst[2], pool.slot[0], pool.state[0], pool.dying, mesh.clips[0]]).toEqual([-1, -1, POOL_DYING, 1, 2]);
    pool.update(MINION_FX.dieSec * 0.2, f, 0);
    expect(mesh.pose[0]).toBeGreaterThan(0.3);
    expect(mesh.fx[1]).toBe(0);
    pool.update(MINION_FX.dieSec * 0.5, f, 0);
    expect(mesh.fx[1]).toBeGreaterThan(0.3);
    expect(mesh.fx[1]).toBeLessThan(1);
    pool.update(MINION_FX.dieSec * 0.4, f, 0);
    expect([pool.n, pool.dying, mesh.count]).toEqual([0, 0, 0]);
  });

  it('trả ô giữa chừng: bản thể cuối dồn vào chỗ trống, bảng ô nhớ trỏ đúng', () => {
    const { mesh, slotInst, pool, f } = make();
    for (const s of [4, 5, 6]) {
      f.alive[s] = 1;
      f.x[s] = s;
      pool.spawn(s, s, 0, 0, 0);
    }
    f.alive[4] = 0;
    pool.hit(slotInst[4]!, true, 0, 1);
    for (let t = 0; t < MINION_FX.dieSec + 0.05; t += DT) pool.update(DT, f, 0);
    expect(pool.n).toBe(2);
    expect(slotInst[4]).toBe(-1);
    expect(pool.slot[slotInst[5]!]).toBe(5);
    expect(pool.slot[slotInst[6]!]).toBe(6);
    expect(mesh.pose[slotInst[6]! * 4]).toBeCloseTo(6, 2);
    expect(mesh.pose[slotInst[5]! * 4]).toBeCloseTo(5, 2);
  });

  it('ô nhớ dùng lại trong cùng bước: con cũ thành xác, con mới nhận ô; chết không có sự kiện vẫn tan', () => {
    const { slotInst, pool, f } = make();
    f.alive[1] = 1;
    pool.spawn(1, 0, 0, 0, 0);
    pool.orphan(1);
    expect([slotInst[1], pool.dying]).toEqual([-1, 1]);
    const k = pool.spawn(1, 3, 0, 3, 0);
    expect([k, slotInst[1], pool.n]).toEqual([1, 1, 2]);
    // con ở ô 1 chết mà không có HEV_HIT (núm dev / tràn sự kiện)
    f.alive[1] = 0;
    pool.update(DT, f, 0);
    expect([slotInst[1], pool.dying]).toEqual([-1, 2]);
    for (let t = 0; t < MINION_FX.dieSec + 0.05; t += DT) pool.update(DT, f, 0);
    expect(pool.n).toBe(0);
  });

  it('bể đầy: cướp chỗ một xác đang tan; không còn xác thì bỏ con mới (−1)', () => {
    const { slotInst, pool, f } = make(3);
    for (const s of [0, 1, 2]) {
      f.alive[s] = 1;
      pool.spawn(s, 0, 0, 0, 0);
    }
    f.alive[9] = 1;
    expect(pool.spawn(9, 0, 0, 0, 0)).toBe(-1);
    expect(slotInst[9]).toBe(-1);
    f.alive[1] = 0;
    pool.hit(slotInst[1]!, true, 0, 0);
    expect(pool.spawn(9, 0, 0, 0, 0)).toBeGreaterThanOrEqual(0);
    expect([pool.n, pool.dying]).toEqual([3, 0]);
    expect(pool.slot[slotInst[9]!]).toBe(9);
    expect(pool.slot[slotInst[0]!]).toBe(0);
    expect(pool.slot[slotInst[2]!]).toBe(2);
  });

  it('clear bỏ hết bản thể và bảng ô nhớ', () => {
    const { mesh, slotInst, pool, f } = make();
    f.alive[0] = f.alive[1] = 1;
    pool.spawn(0, 0, 0, 0, 0);
    pool.spawn(1, 0, 0, 0, 0);
    pool.hit(0, true, 0, 0);
    pool.clear();
    expect([pool.n, pool.dying, mesh.count, slotInst[0], slotInst[1]]).toEqual([0, 0, 0, -1, -1]);
  });
});

describe('capCorpses: trần xác chung mọi loại quái (H5)', () => {
  it('tổng xác vượt trần thì bỏ xác cũ nhất của MỌI bể, con sống giữ nguyên, bộ đếm và nối ô nhớ đúng', () => {
    const slotInst = new Int16Array(64).fill(-1);
    const f = field(64);
    let r = 0;
    const mk = () => new MinionPool(sink(32), slotInst, { clips: { run: 0, bite: 1, death: 2 }, clipDur: [0.6, 0.5, 1.2], scale: 1, runRate: 1, rng: () => (r = (r + 0.37) % 1) });
    const a = mk();
    const b = mk();
    // bể a: 6 con chết sớm (xác cũ), bể b: 6 con chết muộn hơn; mỗi bể còn 2 con sống
    for (let s = 0; s < 8; s++) {
      f.alive[s] = 1;
      a.spawn(s, 0, 0, 0, 0);
      f.alive[s + 8] = 1;
      b.spawn(s + 8, 0, 0, 0, 0);
    }
    for (let s = 0; s < 6; s++) {
      f.alive[s] = 0;
      a.hit(slotInst[s]!, true, 1, 0);
    }
    a.update(0.1, f, 0);
    b.update(0.1, f, 0);
    for (let s = 8; s < 14; s++) {
      f.alive[s] = 0;
      b.hit(slotInst[s]!, true, 1, 0);
    }
    expect(a.dying + b.dying).toBe(12);
    const scratch = new Float32Array(64);
    expect(capCorpses([a, b], 12, scratch)).toBe(0);
    // trần 8: bỏ 4 xác, đều là xác cũ của bể a
    expect(capCorpses([a, b], 8, scratch)).toBe(4);
    expect([a.dying, b.dying, a.n, b.n]).toEqual([2, 6, 4, 8]);
    // trần 3: bỏ thêm 5 (2 của a rồi 3 xác cũ nhất còn lại của b)
    expect(capCorpses([a, b], 3, scratch)).toBe(5);
    expect([a.dying, b.dying]).toEqual([0, 3]);
    // con sống vẫn nối đúng ô nhớ
    for (const [pool, s] of [[a, 6], [a, 7], [b, 14], [b, 15]] as const) {
      const k = slotInst[s]!;
      expect(k).toBeGreaterThanOrEqual(0);
      expect(pool.slot[k]).toBe(s);
      expect(pool.state[k]).not.toBe(POOL_DYING);
    }
  });
});
