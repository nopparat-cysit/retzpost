import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { TokenVaultService } from '@/modules/security/token-vault';
import { tiktokOAuth, TikTokOAuthError } from '@/providers/tiktok/oauth';
import {
  canConnectWorkspaceAccount, getConnectionUser, readTikTokState, TIKTOK_CALLBACK, TIKTOK_STATE_COOKIE,
} from '@/providers/tiktok/connection-session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const redirect = new URL('/accounts', req.url);
  function finish(reason?: string) {
    if (reason) redirect.searchParams.set('tiktokError', reason);
    else redirect.searchParams.set('tiktokConnected', '1');
    const response = NextResponse.redirect(redirect);
    response.headers.set('Cache-Control', 'no-store');
    response.cookies.set(TIKTOK_STATE_COOKIE, '', { path: TIKTOK_CALLBACK, maxAge: 0 });
    return response;
  }

  const state = readTikTokState(req.cookies.get(TIKTOK_STATE_COOKIE)?.value, params.get('state'));
  if (!state) return finish('expired');
  const { userId, workspaceId } = state;
  const code = params.get('code');
  if (params.has('error')) return finish(params.get('error') === 'access_denied' ? 'denied' : 'failed');
  if (!code) return finish('expired');
  if (!tiktokOAuth.isConfigured || !process.env.ENCRYPTION_KEYS_JSON) return finish('configuration');

  try {
    if (await getConnectionUser(req) !== userId) return finish('session');
    if (!await canConnectWorkspaceAccount({ workspaceId, userId })) return finish('workspace');

    const tokens = await tiktokOAuth.exchangeCode(code);
    const grantedScopes = tokens.scope.split(',').map((scope) => scope.trim()).filter(Boolean);
    if (!grantedScopes.includes('user.info.basic')) return finish('denied');
    const profile = await tiktokOAuth.getBasicProfile(tokens.access_token);
    if (profile.open_id !== tokens.open_id) return finish('failed');

    const vault = new TokenVaultService();
    const access = vault.encrypt(tokens.access_token);
    const refresh = vault.encrypt(tokens.refresh_token);
    const credentials = {
      encryptedAccessToken: access.ciphertext,
      encryptedRefreshToken: refresh.ciphertext,
      keyVersion: access.keyVersion,
      accessTokenExpiresAt: new Date(Date.now() + tokens.expires_in * 1_000),
      refreshTokenExpiresAt: new Date(Date.now() + tokens.refresh_expires_in * 1_000),
      grantedScopes,
      status: 'ACTIVE' as const,
    };
    const identity = { workspaceId, platform: 'TIKTOK' as const };

    await prisma.$transaction(async (tx) => {
      const connection = await tx.socialConnection.upsert({
        where: { workspaceId_platform_providerUserId: { ...identity, providerUserId: tokens.open_id } },
        update: { ...credentials, lastError: null },
        create: { ...identity, providerUserId: tokens.open_id, ...credentials },
      });

      const account = {
        connectionId: connection.id,
        handle: profile.display_name,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url ?? null,
        isActive: true,
      };
      await tx.platformAccount.upsert({
        where: { workspaceId_platform_providerAccountId: { ...identity, providerAccountId: tokens.open_id } },
        update: account,
        create: { ...identity, providerAccountId: tokens.open_id, ...account },
      });
    });
    return finish();
  } catch (err) {
    console.error('[TikTok OAuth] Connection failed', {
      code: err instanceof TikTokOAuthError ? err.code : undefined,
    });
    return finish('failed');
  }
}
