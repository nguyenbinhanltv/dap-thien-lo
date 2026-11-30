import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rateLimitFromEnv } from './ratelimit';
import { log } from './log';

import { at } from '@dtl/shared';
const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(here, '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..', '..');

/** Nạp file .env đơn giản (KEY=VALUE mỗi dòng). Biến môi trường thật được ưu tiên. */
function loadEnvFile(file: string): void {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    if (process.env[at(m, 1)] === undefined) process.env[at(m, 1)] = at(m, 2).replace(/^["']|["']$/g, '');
  }
}

loadEnvFile(path.join(SERVER_ROOT, '.env.local'));
loadEnvFile(path.join(SERVER_ROOT, '.env'));

const googleClientId = process.env.GOOGLE_CLIENT_ID ?? '';
const wantDevBypass = process.env.AUTH_DEV_BYPASS === '1';
// Chốt chặn: đăng nhập thử (ai cũng vào được, có lệnh GM) không bao giờ bật ở production
// hoặc khi đã cấu hình đăng nhập Google, kể cả khi lỡ mang theo file .env.local.
const devBypassBlocked = process.env.NODE_ENV === 'production' || googleClientId !== '';
const wantIdleGm = process.env.IDLE_DEV_GM === '1';
if (wantIdleGm && devBypassBlocked) {
  log.warn('[config] IDLE_DEV_GM=1 bị bỏ qua vì đang ở production hoặc đã cấu hình GOOGLE_CLIENT_ID.');
}
if (wantDevBypass && devBypassBlocked) {
  log.warn('[config] AUTH_DEV_BYPASS=1 bị bỏ qua vì đang ở production hoặc đã cấu hình GOOGLE_CLIENT_ID.');
}

export const config = {
  port: Number(process.env.PORT ?? 2567),
  dbFile: process.env.DB_FILE ?? path.join(SERVER_ROOT, 'data', 'game.db'),
  /** Cho đăng nhập bằng tài khoản giả khi phát triển. KHÔNG bật trên VPS. */
  devBypass: wantDevBypass && !devBypassBlocked,
  googleClientId,
  /** Bỏ qua danh sách mời (mọi tài khoản Google đều vào được). Mặc định tắt. */
  openInvite: process.env.OPEN_INVITE === '1',
  clientDist: path.join(REPO_ROOT, 'apps', 'client', 'dist'),
  /** Số người tối đa mỗi kênh của bản đồ thế giới. Đầy thì tự mở kênh mới. */
  maxClients: Math.max(1, Number(process.env.MAX_CLIENTS ?? 50)),
  /** Lệnh GM của game idle (`idle.gm`: level, gold, ore, tower, pvp) cho dev/QA. Cùng chốt chặn với `devBypass`: không bao giờ bật ở production. */
  idleDevGm: wantIdleGm && !devBypassBlocked,
  /** Bật room hub idle (`idle`). IDLE_ENABLED=0 để tắt. */
  idle: process.env.IDLE_ENABLED !== '0',
  /**
   * Giới hạn tần suất theo IP cho POST /matchmake và bắt tay WebSocket (mỗi loại một xô).
   * RATE_LIMIT_BURST (mặc định 40), RATE_LIMIT_PER_MIN (20), TRUST_PROXY=1 để đọc X-Forwarded-For,
   * RATE_LIMIT_EXEMPT=loopback|ip,... miễn giới hạn cho bot ở máy dev (bị bỏ qua khi production).
   */
  rateLimit: rateLimitFromEnv(process.env),
};

/**
 * Kiểm cấu hình khi khởi động production (Q5): trả danh sách lỗi chặn (server không được lên) và cảnh báo.
 * Chỉ áp khi `NODE_ENV=production`; dev/test luôn trả rỗng.
 */
export function productionIssues(env: NodeJS.ProcessEnv): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (env.NODE_ENV !== 'production') return { errors, warnings };
  if (env.IDLE_ENABLED !== '0' && !(env.IDLE_PVP_SECRET ?? '').trim()) {
    errors.push('thiếu IDLE_PVP_SECRET: không có nó seed trận Luận Đạo/Tông Môn đổi sau mỗi lần khởi động lại (đặt chuỗi ngẫu nhiên dài, giữ bí mật)');
  } else if (env.IDLE_ENABLED !== '0' && (env.IDLE_PVP_SECRET ?? '').trim().length < 16) {
    errors.push('IDLE_PVP_SECRET quá ngắn (cần ≥ 16 ký tự)');
  }
  if (!(env.GOOGLE_CLIENT_ID ?? '').trim()) errors.push('thiếu GOOGLE_CLIENT_ID: production không có đăng nhập thử nên không ai vào được');
  if (env.OPEN_INVITE === '1') warnings.push('OPEN_INVITE=1: mọi tài khoản Google đều vào được (bỏ qua danh sách mời)');
  if (env.AUTH_DEV_BYPASS === '1') warnings.push('AUTH_DEV_BYPASS=1 bị bỏ qua ở production');
  if (env.IDLE_DEV_GM === '1') warnings.push('IDLE_DEV_GM=1 bị bỏ qua ở production');
  if (env.RATE_LIMIT_EXEMPT) warnings.push('RATE_LIMIT_EXEMPT bị bỏ qua ở production');
  if (env.TRUST_PROXY !== '1') warnings.push('TRUST_PROXY chưa bật: sau reverse proxy mọi người dùng chung một IP giới hạn tần suất');
  return { errors, warnings };
}
