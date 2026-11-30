// Chốt chặn trước phát hành (P8): đăng nhập thử và GM idle không bao giờ bật ở production / khi đã có Google Client ID;
// đường Google chỉ cho email đã xác minh và có trong danh sách mời.
import { afterEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = ['NODE_ENV', 'GOOGLE_CLIENT_ID', 'AUTH_DEV_BYPASS', 'IDLE_DEV_GM', 'OPEN_INVITE', 'DB_FILE'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.resetModules();
  vi.doUnmock('google-auth-library');
});

async function loadConfig(env: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return (await import('./config')).config;
}

describe('config: chốt chặn dev', () => {
  it('production tắt devBypass và idleDevGm dù cờ bật', async () => {
    const c = await loadConfig({ NODE_ENV: 'production', GOOGLE_CLIENT_ID: '', AUTH_DEV_BYPASS: '1', IDLE_DEV_GM: '1' });
    expect(c.devBypass).toBe(false);
    expect(c.idleDevGm).toBe(false);
  });
  it('đã có GOOGLE_CLIENT_ID thì tắt devBypass và idleDevGm', async () => {
    const c = await loadConfig({ NODE_ENV: 'development', GOOGLE_CLIENT_ID: 'x.apps.googleusercontent.com', AUTH_DEV_BYPASS: '1', IDLE_DEV_GM: '1' });
    expect(c.devBypass).toBe(false);
    expect(c.idleDevGm).toBe(false);
  });
  it('dev thuần: cờ bật thì bật', async () => {
    const c = await loadConfig({ NODE_ENV: 'development', GOOGLE_CLIENT_ID: '', AUTH_DEV_BYPASS: '1', IDLE_DEV_GM: '1' });
    expect(c.devBypass).toBe(true);
    expect(c.idleDevGm).toBe(true);
  });
  it('mặc định mọi cờ nguy hiểm tắt', async () => {
    const c = await loadConfig({ NODE_ENV: 'production', GOOGLE_CLIENT_ID: undefined, AUTH_DEV_BYPASS: undefined, IDLE_DEV_GM: undefined, OPEN_INVITE: undefined });
    expect(c.devBypass).toBe(false);
    expect(c.idleDevGm).toBe(false);
    expect(c.openInvite).toBe(false);
  });
});

describe('authenticate: Google + danh sách mời', () => {
  async function setup(payload: Record<string, unknown> | 'throw') {
    vi.resetModules();
    process.env.DB_FILE = ':memory:';
    process.env.NODE_ENV = 'production';
    process.env.GOOGLE_CLIENT_ID = 'test.apps.googleusercontent.com';
    delete process.env.AUTH_DEV_BYPASS;
    delete process.env.OPEN_INVITE;
    vi.doMock('google-auth-library', () => ({
      OAuth2Client: class {
        async verifyIdToken() {
          if (payload === 'throw') throw new Error('bad token');
          return { getPayload: () => payload };
        }
      },
    }));
    const auth = await import('./auth');
    const { db, invites } = await import('./db');
    return { auth, db, invites };
  }

  it('đăng nhập thử bị từ chối khi production', { timeout: 120_000 }, async () => {
    const { auth } = await setup({});
    await expect(auth.authenticate({ dev: 'kẻ_gian' })).rejects.toMatchObject({ code: 4013 });
  });
  it('token hỏng → auth_failed', async () => {
    const { auth } = await setup('throw');
    await expect(auth.authenticate({ token: 'rác' })).rejects.toMatchObject({ code: 4013 });
  });
  it('email chưa xác minh → auth_failed', async () => {
    const { auth } = await setup({ sub: '1', email: 'a@x.com', email_verified: false });
    await expect(auth.authenticate({ token: 't' })).rejects.toMatchObject({ code: 4013 });
  });
  it('email không có trong danh sách mời → not_invited', async () => {
    const { auth } = await setup({ sub: '1', email: 'lạ@x.com', email_verified: true });
    await expect(auth.authenticate({ token: 't' })).rejects.toMatchObject({ code: 4012 });
  });
  it('email được mời (không phân biệt hoa thường) vào được, tài khoản không phải dev', async () => {
    const { auth, db, invites } = await setup({ sub: '42', email: 'Ban@X.com', email_verified: true });
    db.insert(invites).values({ email: 'ban@x.com' }).run();
    const r = await auth.authenticate({ token: 't' });
    expect(r.dev).toBe(false);
    expect(r.email).toBe('ban@x.com');
    expect(r.accountId).toBeGreaterThan(0);
  });
});

describe('productionIssues (Q5)', () => {
  it('dev/test không có lỗi', async () => {
    const { productionIssues } = await import('./config');
    expect(productionIssues({ NODE_ENV: 'development' })).toEqual({ errors: [], warnings: [] });
    expect(productionIssues({}).errors).toEqual([]);
  });
  it('production thiếu IDLE_PVP_SECRET hoặc GOOGLE_CLIENT_ID → lỗi chặn', async () => {
    const { productionIssues } = await import('./config');
    const r = productionIssues({ NODE_ENV: 'production' });
    expect(r.errors.some((e) => e.includes('IDLE_PVP_SECRET'))).toBe(true);
    expect(r.errors.some((e) => e.includes('GOOGLE_CLIENT_ID'))).toBe(true);
  });
  it('secret ngắn bị từ chối; đủ dài + Google thì sạch', async () => {
    const { productionIssues } = await import('./config');
    expect(productionIssues({ NODE_ENV: 'production', GOOGLE_CLIENT_ID: 'x', IDLE_PVP_SECRET: 'abc' }).errors).toHaveLength(1);
    const ok = productionIssues({ NODE_ENV: 'production', GOOGLE_CLIENT_ID: 'x', IDLE_PVP_SECRET: 'a'.repeat(32), TRUST_PROXY: '1' });
    expect(ok).toEqual({ errors: [], warnings: [] });
  });
  it('IDLE_ENABLED=0 không cần secret; cờ nguy hiểm sinh cảnh báo', async () => {
    const { productionIssues } = await import('./config');
    const r = productionIssues({ NODE_ENV: 'production', GOOGLE_CLIENT_ID: 'x', IDLE_ENABLED: '0', OPEN_INVITE: '1', AUTH_DEV_BYPASS: '1', TRUST_PROXY: '1' });
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBe(2);
  });
});
