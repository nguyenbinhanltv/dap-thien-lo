// /health công khai chỉ trả ok; chi tiết cần token hoặc loopback thật (không qua proxy).
import { describe, expect, it } from 'vitest';
import { healthDetailAllowed } from './health';

const req = (o: { ra?: string; headers?: Record<string, string>; url?: string }) => ({ headers: o.headers ?? {}, url: o.url ?? '/health', socket: { remoteAddress: o.ra ?? '' } }) as never;

describe('healthDetailAllowed', () => {
  it('loopback không qua proxy: được', () => {
    expect(healthDetailAllowed(req({ ra: '127.0.0.1' }), '')).toBe(true);
    expect(healthDetailAllowed(req({ ra: '::1' }), '')).toBe(true);
  });
  it('loopback nhưng có X-Forwarded-For (reverse proxy): không', () => {
    expect(healthDetailAllowed(req({ ra: '127.0.0.1', headers: { 'x-forwarded-for': '1.2.3.4' } }), '')).toBe(false);
  });
  it('IP ngoài: không, trừ khi đúng token (header hoặc query)', () => {
    expect(healthDetailAllowed(req({ ra: '8.8.8.8' }), 'tok')).toBe(false);
    expect(healthDetailAllowed(req({ ra: '8.8.8.8', headers: { 'x-health-token': 'tok' } }), 'tok')).toBe(true);
    expect(healthDetailAllowed(req({ ra: '8.8.8.8', url: '/health?token=tok' }), 'tok')).toBe(true);
    expect(healthDetailAllowed(req({ ra: '8.8.8.8', url: '/health?token=sai' }), 'tok')).toBe(false);
  });
  it('không đặt token thì token rỗng không bao giờ khớp', () => {
    expect(healthDetailAllowed(req({ ra: '8.8.8.8' }), '')).toBe(false);
  });
});
