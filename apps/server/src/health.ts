import crypto from 'node:crypto';
import type http from 'node:http';

/**
 * /health công khai chỉ trả `{ok:true}` (uptime check). Chi tiết (số người, tick, RSS) cần `HEALTH_TOKEN` (header `x-health-token` hoặc `?token=`)
 * hoặc kết nối loopback thật (không có X-Forwarded-For, tức không đi qua reverse proxy).
 */
export function healthDetailAllowed(req: Pick<http.IncomingMessage, 'headers' | 'socket' | 'url'>, token = process.env.HEALTH_TOKEN ?? ''): boolean {
  const given = String(req.headers['x-health-token'] ?? new URL(req.url ?? '/', 'http://localhost').searchParams.get('token') ?? '');
  if (token && given.length === token.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(token))) return true;
  const ra = req.socket.remoteAddress ?? '';
  const loop = ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1';
  return loop && !req.headers['x-forwarded-for'];
}
