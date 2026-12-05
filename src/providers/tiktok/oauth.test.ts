import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { TikTokOAuthHelper } from './oauth';
import { readTikTokState } from './connection-session';
import { GET as callback } from '@/app/api/connections/tiktok/callback/route';

const callbackPath = 'https://retzpost.vercel.app/api/connections/tiktok/callback';
const tokenFixture = {
  open_id: 'creator-id', access_token: 'access-fixture', refresh_token: 'refresh-fixture',
  expires_in: 7200, refresh_expires_in: 86400, scope: 'user.info.basic', token_type: 'Bearer',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('TikTok Login Kit for Web', () => {
  it('requests the profile scope and reads tokens returned at the top level', async () => {
    vi.stubEnv('TIKTOK_CLIENT_KEY', 'test-client');
    vi.stubEnv('TIKTOK_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('TIKTOK_REDIRECT_URI', callbackPath);
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json(tokenFixture));
    vi.stubGlobal('fetch', fetcher);

    const oauth = new TikTokOAuthHelper();
    expect(oauth.isConfigured).toBe(true);
    const url = new URL(oauth.generateAuthUrl('test-state'));
    expect(url.searchParams.get('scope')).toBe('user.info.basic');
    expect(url.searchParams.get('redirect_uri')).toBe(callbackPath);

    expect(await oauth.exchangeCode('test-code')).toEqual(tokenFixture);
    const [endpoint, request] = fetcher.mock.calls[0];
    expect(endpoint).toBe('https://open.tiktokapis.com/v2/oauth/token/');
    expect(request.body.get('redirect_uri')).toBe(callbackPath);
    expect(request.body.get('code')).toBe('test-code');
  });

  it('rejects an unbound callback before requesting a TikTok access token', async () => {
    const nonce = 'a'.repeat(64);
    const workspaceId = 'b7e66874-dd62-4091-931a-8e850d404dc7';
    const userId = '37d778eb-2365-4df4-bcd8-eba2041c0916';
    const cookie = JSON.stringify({ nonce, workspaceId, userId });
    expect(readTikTokState(cookie, nonce)).toEqual({ nonce, workspaceId, userId });
    expect(readTikTokState(cookie, 'b'.repeat(64))).toBeNull();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const result = await callback(new NextRequest(callbackPath + '?code=test-code&state=invalid'));
    expect(new URL(result.headers.get('location') ?? '').searchParams.get('tiktokError')).toBe('expired');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
