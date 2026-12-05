import { describe, expect, it } from 'vitest';
import { Probe, Ring, attachMeterChannels, downsample, fmtNum, stats, type FrameClock } from './probe';

/** Đồng hồ khung giả: `frame(dt)` chạy callback rAF đang chờ ở thời điểm now + dt. */
function fakeClock() {
  let now = 1000;
  let cb: ((t: number) => void) | null = null;
  const clock: FrameClock = {
    request: (f) => {
      cb = f;
      return 1;
    },
    cancel: () => {
      cb = null;
    },
    now: () => now,
  };
  const frame = (dt: number) => {
    now += dt;
    const f = cb;
    cb = null;
    f?.(now);
  };
  return { clock, frame, pending: () => !!cb };
}

describe('bộ đo Diễn Võ (DV2-1b): tóm tắt', () => {
  it('p95 hạng gần nhất đúng trên dữ liệu biết trước (1..100 → 95; 1..20 → 19)', () => {
    const a = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(stats(a)).toEqual({ n: 100, mean: 50.5, p95: 95, max: 100, min: 1 });
    // thứ tự vào không ảnh hưởng
    expect(stats([...a].reverse()).p95).toBe(95);
    expect(stats(Array.from({ length: 20 }, (_, i) => i + 1)).p95).toBe(19);
    expect(stats([7])).toEqual({ n: 1, mean: 7, p95: 7, max: 7, min: 7 });
    expect(stats([])).toEqual({ n: 0, mean: 0, p95: 0, max: 0, min: 0 });
  });

  it('vòng đệm tràn: giữ cap mẫu MỚI nhất theo đúng thứ tự thời gian', () => {
    const r = new Ring(4);
    for (let i = 1; i <= 10; i++) r.push(i);
    expect(r.size).toBe(4);
    expect(Array.from(r.toArray())).toEqual([7, 8, 9, 10]);
    expect(r.at(0)).toBe(7);
    r.clear();
    r.push(3);
    expect(Array.from(r.toArray())).toEqual([3]);
  });

  it('bộ đệm là Float32Array cấp một lần, lấy mẫu không đổi bộ đệm', () => {
    const p = new Probe(fakeClock().clock, 8);
    p.channel('x', () => 1);
    const buf = p.channels()[0]!.ring.buf;
    expect(buf).toBeInstanceOf(Float32Array);
    for (let i = 0; i < 50; i++) p.sample(16);
    expect(p.channels()[0]!.ring.buf).toBe(buf);
    expect(p.frames).toBe(8);
  });
});

describe('bộ đo Diễn Võ (DV2-1b): chạy, A/B, xuất', () => {
  it('khung đầu chỉ lấy mốc; tự dừng sau ms; B = lần mới nhất, A = lần trước', async () => {
    const c = fakeClock();
    const p = new Probe(c.clock);
    let draw = 10;
    attachMeterChannels(p, () => draw);
    const done = p.run(100);
    for (let i = 0; i < 20 && c.pending(); i++) c.frame(16);
    const r1 = await done;
    expect(p.running).toBe(false);
    // 7 khung trong 112 ms, khung đầu không lấy mẫu → 6 mẫu
    expect(r1.data.frame!.length).toBe(6);
    expect(Array.from(r1.data.frame!)).toEqual([16, 16, 16, 16, 16, 16]);
    expect(p.b).toBe(r1);
    expect(p.a).toBeNull();
    draw = 30;
    p.start();
    c.frame(10);
    c.frame(20);
    c.frame(20);
    const r2 = p.stop()!;
    expect(p.a).toBe(r1);
    expect(p.b).toBe(r2);
    const s = p.summary();
    expect(s.map((x) => x.name)).toEqual(['frame', 'draw']);
    expect(s[1]!.a!.mean).toBe(10);
    expect(s[1]!.b!.mean).toBe(30);
    expect(s[0]!.b!.max).toBe(20);
  });

  it('ghim A: lần chạy mới chỉ thay B', () => {
    const c = fakeClock();
    const p = new Probe(c.clock);
    let v = 1;
    p.channel('v', () => v);
    const once = () => {
      p.start();
      c.frame(16);
      c.frame(16);
      return p.stop()!;
    };
    const r1 = once();
    p.pinA(true);
    expect(p.a).toBe(r1);
    v = 2;
    once();
    v = 3;
    const r3 = once();
    expect(p.a).toBe(r1);
    expect(p.b).toBe(r3);
  });

  it('CSV có cột A:/B: theo kênh, ô trống khi lần chạy ngắn hơn; markdown có tb/p95/max và Δ p95', () => {
    const c = fakeClock();
    const p = new Probe(c.clock);
    let v = 1;
    p.channel('ms', () => v, 'ms');
    p.start();
    c.frame(16);
    c.frame(16);
    c.frame(16);
    p.stop();
    v = 2.5;
    p.start();
    c.frame(16);
    c.frame(16);
    p.stop();
    const csv = p.csv().trim().split('\n');
    expect(csv[0]).toBe('frame,A:ms,B:ms');
    expect(csv[1]).toBe('0,1,2.5');
    expect(csv[2]).toBe('1,1,');
    expect(csv.length).toBe(3);
    const md = p.markdown();
    expect(md).toContain('| Kênh | A tb | A p95 | A max | B tb | B p95 | B max | Δ p95 |');
    expect(md).toContain('| ms (ms) | 1 | 1 | 1 | 2.5 | 2.5 | 2.5 | +1.5 |');
  });

  it('kênh trả NaN/∞ ghi 0; gỡ kênh; start lại giữa chừng xóa mẫu dở', () => {
    const c = fakeClock();
    const p = new Probe(c.clock);
    const off = p.channel('bad', () => NaN);
    p.sample(16);
    expect(p.channels()[0]!.ring.at(0)).toBe(0);
    p.start();
    c.frame(16);
    c.frame(16);
    p.start();
    expect(p.frames).toBe(0);
    off();
    expect(p.channels().length).toBe(0);
    p.dispose();
  });

  it('thu điểm đồ thị giữ đỉnh; số gọn', () => {
    const xs = new Array(100).fill(1);
    xs[57] = 9;
    const d = downsample(xs, 10);
    expect(d.length).toBe(10);
    expect(Math.max(...d)).toBe(9);
    expect(downsample([1, 2], 10)).toEqual([1, 2]);
    expect(fmtNum(1 / 3)).toBe('0.333');
    expect(fmtNum(2, true)).toBe('+2');
    expect(fmtNum(-2, true)).toBe('-2');
  });
});

describe('bộ đo: kênh thưa + nạp lần chạy (DV2-2c)', () => {
  it('kênh thưa giữ NaN (không vẽ, không tính tb/p95/max); CSV để ô trống; downsample bỏ NaN', () => {
    const { clock, frame } = fakeClock();
    const p = new Probe(clock, 16);
    let i = 0;
    const xs = [NaN, 2, NaN, 4, 6];
    p.channel('s', () => xs[i++] ?? NaN, 'mm', { sparse: true });
    p.start();
    for (let k = 0; k <= xs.length; k++) frame(16);
    const r = p.stop()!;
    expect(Array.from(r.data.s!).map((v) => (Number.isNaN(v) ? 'n' : v))).toEqual(['n', 2, 'n', 4, 6]);
    expect(stats(r.data.s!)).toEqual({ n: 3, mean: 4, p95: 6, max: 6, min: 2 });
    expect(p.csv().split(/\n/)[1]).toBe('0,');
    expect(downsample([NaN, NaN, 1, 3], 2)).toEqual([NaN, 3]);
  });

  it('put: lần chạy đo ở nơi khác thành B (A = B cũ, giữ khi ghim); không đánh thức lần đo đang chờ', () => {
    const { clock } = fakeClock();
    const p = new Probe(clock, 16);
    p.channel('loco.slip', () => NaN, 'mm', { sparse: true });
    const a = p.put({ 'loco.slip': Float32Array.from([1, 2]) }, 10);
    expect(p.b).toBe(a);
    expect(p.a).toBeNull();
    p.pinA(true);
    expect(p.a).toBe(a);
    const b = p.put({ 'loco.slip': Float32Array.from([3]) }, 5);
    const c = p.put({ 'loco.slip': Float32Array.from([4]) }, 5);
    expect(p.a).toBe(a);
    expect(p.b).toBe(c);
    expect(b.id).toBeLessThan(c.id);
    expect(p.summary()[0]!.a!.mean).toBe(1.5);
    expect(p.summary()[0]!.b!.mean).toBe(4);
  });
});
