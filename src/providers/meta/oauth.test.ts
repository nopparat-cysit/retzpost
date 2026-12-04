import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as startConnection } from '@/app/api/connections/meta/start/route';
import { GET as finishConnection } from '@/app/api/connections/meta/callback/route';
import { TokenVaultService } from '@/modules/security/token-vault';
import { META_FACEBOOK_SCOPES, META_OAUTH_SCOPES, META_STATE_COOKIE } from './oauth';

const database = vi.hoisted(() => {
  vi.stubEnv('META_APP_ID', 'test-meta-app');
  vi.stubEnv('META_APP_SECRET', 'test-meta-secret');
  vi.stubEnv('META_REDIRECT_URI', 'http://localhost:3000/api/connections/meta/callback');
  vi.stubEnv('NEXTAUTH_SECRET', 'test-retzpost-session-secret');
  vi.stubEnv('NEXTAUTH_URL', 'http://localhost:3000');
  vi.stubEnv('ENCRYPTION_PRIMARY_VERSION', 'test');
  vi.stubEnv('ENCRYPTION_KEYS_JSON', JSON.stringify({ test: 'a1'.repeat(32) }));

  const writes = {
    socialConnection: { upsert: vi.fn() },
    platformAccount: { upsert: vi.fn() },
  };
  return {
    writes,
    prisma: {
      membership: { findFirst: vi.fn() },
      $transaction: vi.fn((run: (tx: typeof writes) => Promise<void>) => run(writes)),
    },
  };
});

vi.mock('@/lib/prisma', () => ({ prisma: database.prisma }));

const workspaceId = 'b7e66874-dd62-4091-931a-8e850d404dc7';
const userId = '8772ab1e-d3f0-47fd-8a6a-02e73175a66e';
const otherUserId = '37d778eb-2365-4df4-bcd8-eba2041c0916';
const api = 'http://localhost:3000/api/connections/meta';
const graphFetch = vi.fn<typeof fetch>();

async function sessionCookie(id = userId) {
  const session = await encode({ secret: 'test-retzpost-session-secret', token: { id } });
  return `next-auth.session-token=${session}`;
}

async function begin() {
  const session = await sessionCookie();
  const response = await startConnection(new NextRequest(`${api}/start?workspaceId=${workspaceId}`, {
    headers: { cookie: session },
  }));
  const approvalUrl = new URL(response.headers.get('location') ?? '');
  const state = approvalUrl.searchParams.get('state');
  const stateCookie = response.cookies.get(META_STATE_COOKIE);
  expect(approvalUrl.origin).toBe('https://www.facebook.com');
  expect(approvalUrl.pathname).toBe('/v25.0/dialog/oauth');
  expect(stateCookie).toMatchObject({ httpOnly: true, sameSite: 'lax' });
  const cookie = `${META_STATE_COOKIE}=${encodeURIComponent(stateCookie?.value ?? '')}`;
  const callback = new URL(`${api}/callback`);
  callback.searchParams.set('state', state ?? '');
  callback.searchParams.set('code', 'test-code');
  return { callback, cookie, session };
}

function mockTokenAndPermissions(scopes: readonly string[]) {
  graphFetch
    .mockResolvedValueOnce(Response.json({ access_token: 'short-token' }))
    .mockResolvedValueOnce(Response.json({ access_token: 'long-token', expires_in: 3600 }))
    .mockResolvedValueOnce(Response.json({ data: scopes.map((permission) => ({ permission, status: 'granted' })) }));
}

describe('Meta account connection routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    graphFetch.mockReset();
    vi.stubGlobal('fetch', graphFetch);
    database.prisma.membership.findFirst.mockResolvedValue({ id: 'membership' });
    database.writes.socialConnection.upsert.mockResolvedValue({ id: 'connection' });
  });

  afterEach(() => vi.unstubAllGlobals());
  afterAll(() => vi.unstubAllEnvs());

  it('requires a verified RetzPost session and an owner or admin membership', async () => {
    const startUrl = `${api}/start?workspaceId=${workspaceId}`;
    const guest = await startConnection(new NextRequest(startUrl));
    expect(guest.headers.get('location')).toContain('metaError=session');
    expect(database.prisma.membership.findFirst).not.toHaveBeenCalled();

    database.prisma.membership.findFirst.mockResolvedValueOnce(null);
    const response = await startConnection(new NextRequest(startUrl, {
      headers: { cookie: await sessionCookie() },
    }));
    expect(response.headers.get('location')).toContain('metaError=workspace');
    expect(database.prisma.membership.findFirst).toHaveBeenCalledWith({
      where: { workspaceId, userId, role: { in: ['OWNER', 'ADMIN'] }, user: { status: 'ACTIVE' } },
      select: { id: true },
    });
  });

  it('imports a Page and the linked Instagram account even when Meta returns a second page of results', async () => {
    const { callback, cookie, session } = await begin();
    mockTokenAndPermissions(META_OAUTH_SCOPES);
    graphFetch
      .mockResolvedValueOnce(Response.json({
        data: [{ id: '123', name: 'Coffee Page', access_token: 'page-one-token' }],
        paging: { next: 'https://graph.facebook.com/next', cursors: { after: 'next-cursor' } },
      }))
      .mockResolvedValueOnce(Response.json({
        data: [{
          id: '456',
          name: 'Bakery Page',
          access_token: 'page-two-token',
          instagram_business_account: { id: '789', username: 'bakery' },
        }],
      }));

    const response = await finishConnection(new NextRequest(callback, { headers: { cookie: `${session}; ${cookie}` } }));
    const outcome = new URL(response.headers.get('location') ?? '');
    expect(outcome.searchParams.get('metaFacebook')).toBe('2');
    expect(outcome.searchParams.get('metaInstagram')).toBe('1');
    expect(outcome.searchParams.get('metaError')).toBeNull();
    expect(response.cookies.get(META_STATE_COOKIE)?.maxAge).toBe(0);
    const pageRequest = graphFetch.mock.calls[4]?.[0];
    expect(pageRequest instanceof URL && pageRequest.searchParams.get('after')).toBe('next-cursor');
    expect(database.writes.platformAccount.upsert).toHaveBeenCalledTimes(3);
    expect(database.writes.platformAccount.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ workspaceId, platform: 'INSTAGRAM', providerAccountId: '789', handle: '@bakery' }),
    }));
    const instagramConnection = database.writes.socialConnection.upsert.mock.calls[2]?.[0].create;
    expect(instagramConnection.workspaceId).toBe(workspaceId);
    expect(new TokenVaultService().decrypt(instagramConnection.encryptedAccessToken)).toBe('page-two-token');
  });

  it('saves Facebook and reports a partial result if Instagram permissions were declined', async () => {
    const { callback, cookie, session } = await begin();
    mockTokenAndPermissions(META_FACEBOOK_SCOPES);
    graphFetch.mockResolvedValueOnce(Response.json({
      data: [{ id: '123', name: 'Coffee Page', access_token: 'page-token' }],
    }));

    const response = await finishConnection(new NextRequest(callback, { headers: { cookie: `${session}; ${cookie}` } }));
    const outcome = new URL(response.headers.get('location') ?? '');
    expect(outcome.searchParams.get('metaFacebook')).toBe('1');
    expect(outcome.searchParams.get('metaInstagram')).toBe('0');
    expect(outcome.searchParams.get('metaError')).toBe('denied');
    expect(database.writes.platformAccount.upsert).toHaveBeenCalledTimes(1);
  });

  it('imports explicitly authorized Pages when the aggregate Page list is empty', async () => {
    const { callback, cookie, session } = await begin();
    mockTokenAndPermissions(META_OAUTH_SCOPES);
    graphFetch
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({
        data: {
          app_id: 'test-meta-app',
          is_valid: true,
          granular_scopes: [
            { scope: 'pages_show_list', target_ids: ['123', '456', '456'] },
            { scope: 'instagram_basic', target_ids: ['789'] },
          ],
        },
      }))
      .mockResolvedValueOnce(Response.json({ error: { code: 100, error_subcode: 33 } }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({
        id: '456',
        name: 'Bakery Page',
        access_token: 'page-token',
        instagram_business_account: { id: '789', username: 'bakery' },
      }));

    const response = await finishConnection(new NextRequest(callback, { headers: { cookie: `${session}; ${cookie}` } }));
    const outcome = new URL(response.headers.get('location') ?? '');
    expect(outcome.searchParams.get('metaFacebook')).toBe('1');
    expect(outcome.searchParams.get('metaInstagram')).toBe('1');
    expect(outcome.searchParams.get('metaError')).toBeNull();
    expect(graphFetch.mock.calls.map(([url]) => new URL(String(url)).pathname).slice(4)).toEqual([
      '/v25.0/debug_token', '/v25.0/123', '/v25.0/456',
    ]);
    expect(graphFetch.mock.calls[5]?.[1]?.headers).toEqual({ Authorization: 'Bearer long-token' });
    expect(database.writes.platformAccount.upsert).toHaveBeenCalledTimes(2);
  });

  it('reports no Pages when Meta returns an empty list and no explicit Page grants', async () => {
    const { callback, cookie, session } = await begin();
    mockTokenAndPermissions(META_FACEBOOK_SCOPES);
    graphFetch
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({
        data: { app_id: 'test-meta-app', is_valid: true, granular_scopes: [{ scope: 'pages_show_list' }] },
      }));

    const response = await finishConnection(new NextRequest(callback, { headers: { cookie: `${session}; ${cookie}` } }));
    expect(response.headers.get('location')).toContain('metaError=noPages');
    expect(graphFetch).toHaveBeenCalledTimes(5);
    expect(database.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('logs the failing Meta operation and code without logging the provider message or token', async () => {
    const { callback, cookie, session } = await begin();
    mockTokenAndPermissions(META_FACEBOOK_SCOPES);
    graphFetch
      .mockResolvedValueOnce(Response.json({ data: [] }))
      .mockResolvedValueOnce(Response.json({
        error: { code: 190, error_subcode: 467, message: 'Private provider details' },
      }, { status: 400 }));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const response = await finishConnection(new NextRequest(callback, { headers: { cookie: `${session}; ${cookie}` } }));

      expect(response.headers.get('location')).toContain('metaError=failed');
      expect(log).toHaveBeenCalledWith('[Meta OAuth] Connection failed', {
        stage: 'pageDiscovery',
        errorType: 'MetaApiError',
        operation: 'debugToken',
        status: 400,
        code: 190,
        subcode: 467,
        reason: undefined,
      });
      expect(database.prisma.$transaction).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it('rejects callbacks after a RetzPost account switch', async () => {
    const { callback, cookie } = await begin();
    const response = await finishConnection(new NextRequest(callback, {
      headers: { cookie: `${await sessionCookie(otherUserId)}; ${cookie}` },
    }));

    expect(response.headers.get('location')).toContain('metaError=session');
    expect(graphFetch).not.toHaveBeenCalled();
    expect(database.prisma.$transaction).not.toHaveBeenCalled();
  });
});
