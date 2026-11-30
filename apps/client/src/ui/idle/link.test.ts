import { describe, expect, it, vi } from 'vitest';
import { createRoomLink, LINK_RETRY_MS } from './link';

class FakeRoom {
  handlers = new Map<string, ((m: never) => void)[]>();
  sent: string[] = [];
  leaveCbs: ((code: number) => void)[] = [];
  onMessage(type: string, cb: (m: never) => void): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), cb]);
  }
  onLeave(cb: (code: number) => void): void {
    this.leaveCbs.push(cb);
  }
  send(type: string): void {
    this.sent.push(type);
  }
  async leave(): Promise<void> {}
  drop(code = 1006): void {
    this.leaveCbs.forEach((f) => f(code));
  }
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

describe('createRoomLink', () => {
  it('báo retrying ngay khi socket đóng, dừng gửi, rồi nối lại và gắn lại handler', async () => {
    const a = new FakeRoom();
    const b = new FakeRoom();
    const link = createRoomLink(a as never, async () => b as never, [1]);
    const got = vi.fn();
    link.onMessage('x', got);
    a.drop();
    expect(link.status()).toBe('retrying');
    expect(link.trySend('t')).toBe(false);
    expect(a.sent).toEqual([]);
    await tick(20);
    expect(link.status()).toBe('ok');
    expect(b.handlers.get('x')).toHaveLength(1);
    expect(link.trySend('t')).toBe(true);
    expect(b.sent).toEqual(['t']);
  });

  it('server chết 60 s: thử mãi với backoff trần, nối lại được khi server sống lại (đồng hồ giả)', async () => {
    vi.useFakeTimers();
    try {
      const a = new FakeRoom();
      const b = new FakeRoom();
      let up = false;
      const rejoin = vi.fn(async () => {
        if (!up) throw new Error('down');
        return b as never;
      });
      const link = createRoomLink(a as never, rejoin, [1000, 2000, 5000]);
      a.drop(1006);
      expect(link.status()).toBe('retrying');
      await vi.advanceTimersByTimeAsync(60_000);
      expect(link.status()).toBe('retrying'); // không bỏ cuộc
      // 1 + 2 + 5 s rồi cứ 5 s một lần (trần): ≥ 12 lần thử trong 60 s
      expect(rejoin.mock.calls.length).toBeGreaterThanOrEqual(12);
      up = true;
      await vi.advanceTimersByTimeAsync(5_000);
      expect(link.status()).toBe('ok');
      expect(link.nextRetryAt()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('nextRetryAt báo mốc kế tiếp; retryNow() thử ngay không chờ', async () => {
    vi.useFakeTimers();
    try {
      const a = new FakeRoom();
      const rejoin = vi.fn(async () => new FakeRoom() as never);
      const link = createRoomLink(a as never, rejoin, [30_000]);
      a.drop(1001);
      expect(link.nextRetryAt()).toBe(Date.now() + 30_000);
      expect(rejoin).not.toHaveBeenCalled();
      link.retryNow();
      await vi.advanceTimersByTimeAsync(0);
      expect(rejoin).toHaveBeenCalledTimes(1);
      expect(link.status()).toBe('ok');
    } finally {
      vi.useRealTimers();
    }
  });

  it('nối lại xong thì gọi onRestored (remote.ts xin lại STATE ở đó)', async () => {
    const a = new FakeRoom();
    const link = createRoomLink(a as never, async () => new FakeRoom() as never, [1]);
    const restored = vi.fn();
    link.onRestored(restored);
    a.drop(1006);
    await tick(20);
    expect(restored).toHaveBeenCalledTimes(1);
  });

  it('bảng backoff mặc định: ≥ 60 s tới trần và trần ≤ 30 s', () => {
    expect(LINK_RETRY_MS.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(60_000);
    expect(Math.max(...LINK_RETRY_MS)).toBeLessThanOrEqual(30_000); // trần backoff
  });

  it('mã 4002 (phiên bị thay) không thử nối lại', async () => {
    const a = new FakeRoom();
    const rejoin = vi.fn(async () => new FakeRoom() as never);
    const link = createRoomLink(a as never, rejoin, [1]);
    a.drop(4002);
    await tick(10);
    expect(link.status()).toBe('lost');
    expect(rejoin).not.toHaveBeenCalled();
  });

  it('close() không kích hoạt nối lại', async () => {
    const a = new FakeRoom();
    const rejoin = vi.fn(async () => new FakeRoom() as never);
    const link = createRoomLink(a as never, rejoin, [1]);
    link.close();
    a.drop(1000);
    await tick(10);
    expect(rejoin).not.toHaveBeenCalled();
    expect(link.status()).toBe('ok');
  });
});
