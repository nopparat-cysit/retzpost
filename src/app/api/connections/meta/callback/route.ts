import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { TokenVaultService } from '@/modules/security/token-vault';
import { canConnectMetaAccount, getMetaConnectionUser, metaConnectionState } from '@/providers/meta/connection-session';
import {
  META_CALLBACK_PATH,
  META_FACEBOOK_SCOPES,
  META_INSTAGRAM_SCOPES,
  META_STATE_COOKIE,
  MetaApiError,
  MetaResponseError,
  metaOAuth,
} from '@/providers/meta/oauth';

export const dynamic = 'force-dynamic';

interface MetaChannel {
  platform: 'FACEBOOK' | 'INSTAGRAM';
  id: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  accessToken: string;
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const redirect = new URL('/accounts', req.url);

  function finish(reason?: string) {
    if (reason) redirect.searchParams.set('metaError', reason);
    const response = NextResponse.redirect(redirect);
    response.headers.set('Cache-Control', 'no-store');
    response.cookies.set(META_STATE_COOKIE, '', { path: META_CALLBACK_PATH, maxAge: 0 });
    return response;
  }

  let parsedState;
  try {
    parsedState = metaConnectionState.safeParse(JSON.parse(req.cookies.get(META_STATE_COOKIE)?.value ?? 'null'));
  } catch {
    return finish('expired');
  }
  if (!parsedState.success || params.get('state') !== parsedState.data.nonce) {
    redirect.searchParams.set('metaError', 'expired');
    return NextResponse.redirect(redirect);
  }
  const { workspaceId, userId } = parsedState.data;
  const code = params.get('code');

  const oauthError = params.get('error');
  if (oauthError) return finish(oauthError === 'access_denied' ? 'denied' : 'failed');
  if (!code) return finish('expired');
  if (!metaOAuth.isConfigured || !process.env.ENCRYPTION_KEYS_JSON) return finish('configuration');

  let stage = 'workspaceAccess';
  try {
    if (await getMetaConnectionUser(req) !== userId) return finish('session');
    if (!await canConnectMetaAccount({ workspaceId, userId })) return finish('workspace');

    stage = 'tokenExchange';
    const { accessToken, expiresIn } = await metaOAuth.exchangeCode(code);
    stage = 'permissions';
    const scopes = await metaOAuth.getGrantedScopes(accessToken);
    const facebookGranted = META_FACEBOOK_SCOPES.every((scope) => scopes.has(scope));
    const instagramGranted = META_INSTAGRAM_SCOPES.every((scope) => scopes.has(scope));
    if (!facebookGranted && !instagramGranted) return finish('denied');

    stage = 'pageDiscovery';
    const pages = await metaOAuth.getManagedPagesAndInstagram(accessToken, instagramGranted);
    if (pages.length === 0) return finish('noPages');

    const channels = new Map<string, MetaChannel>();
    for (const page of pages) {
      if (facebookGranted) {
        channels.set(`FACEBOOK:${page.id}`, {
          platform: 'FACEBOOK',
          id: page.id,
          handle: page.name,
          displayName: page.name,
          accessToken: page.access_token,
        });
      }
      const instagram = page.instagram_business_account;
      if (instagramGranted && instagram) {
        channels.set(`INSTAGRAM:${instagram.id}`, {
          platform: 'INSTAGRAM',
          id: instagram.id,
          handle: `@${instagram.username}`,
          displayName: instagram.name || instagram.username,
          avatarUrl: instagram.profile_picture_url,
          accessToken: page.access_token,
        });
      }
    }
    if (channels.size === 0) return finish('noInstagram');
    const connectedChannels = Array.from(channels.values());

    stage = 'tokenVault';
    const vault = new TokenVaultService();
    const connectedAt = new Date();
    const expiresAt = expiresIn ? new Date(connectedAt.getTime() + expiresIn * 1000) : null;
    stage = 'saveChannels';
    await prisma.$transaction(async (tx) => {
      for (const channel of connectedChannels) {
        const { id, platform, handle, displayName, avatarUrl } = channel;
        const encrypted = vault.encrypt(channel.accessToken);
        const connectionData = {
          encryptedAccessToken: encrypted.ciphertext,
          keyVersion: encrypted.keyVersion,
          accessTokenExpiresAt: expiresAt,
          grantedScopes: [...(platform === 'FACEBOOK' ? META_FACEBOOK_SCOPES : META_INSTAGRAM_SCOPES)],
          status: 'ACTIVE' as const,
          lastError: null,
        };
        const connection = await tx.socialConnection.upsert({
          where: { workspaceId_platform_providerUserId: { workspaceId, platform, providerUserId: id } },
          create: { ...connectionData, workspaceId, platform, providerUserId: id },
          update: connectionData,
        });
        const accountData = {
          connectionId: connection.id,
          handle,
          displayName,
          avatarUrl: avatarUrl ?? null,
          isActive: true,
          capabilitiesCache: platform === 'FACEBOOK'
            ? { canPostFeedPhotos: true, canPostFeedAlbums: true, canPostFeedStatus: true, canPostStories: true }
            : { canPostSinglePhoto: true, canPostCarousels: true, canPostStories: true, canPostReels: true },
          capabilitiesFetchedAt: connectedAt,
        };
        await tx.platformAccount.upsert({
          where: { workspaceId_platform_providerAccountId: { workspaceId, platform, providerAccountId: id } },
          create: { ...accountData, workspaceId, platform, providerAccountId: id },
          update: accountData,
        });
      }
    });

    const facebookCount = connectedChannels.filter(({ platform }) => platform === 'FACEBOOK').length;
    const instagramCount = channels.size - facebookCount;
    redirect.searchParams.set('metaFacebook', String(facebookCount));
    redirect.searchParams.set('metaInstagram', String(instagramCount));
    if (!facebookGranted || !instagramGranted) return finish('denied');
    return finish(instagramCount === 0 ? 'noInstagram' : undefined);
  } catch (err) {
    const providerError = err instanceof MetaApiError
      ? { operation: err.operation, status: err.status, code: err.code, subcode: err.subcode }
      : undefined;
    console.error('[Meta OAuth] Connection failed', {
      stage,
      errorType: err instanceof Error ? err.name : typeof err,
      ...providerError,
      reason: err instanceof MetaResponseError ? err.reason : undefined,
    });
    return finish(stage === 'tokenVault' ? 'configuration' : 'failed');
  }
}
