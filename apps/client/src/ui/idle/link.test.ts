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

  it('hết 3 lần thử thì lost', async () => {
    const a = new FakeRoom();
    const rejoin = vi.fn(async () => {
      throw new Error('down');
    });
    const link = createRoomLink(a as never, rejoin, [1, 1, 1]);
    a.drop();
    await tick(40);
    expect(rejoin).toHaveBeenCalledTimes(3);
    expect(link.status()).toBe('lost');
  });

  it('mặc định kiên nhẫn ≥ 60 s: đủ để server khởi động lại trước khi báo lost (QA V4)', () => {
    expect(LINK_RETRY_MS.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(60_000);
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
