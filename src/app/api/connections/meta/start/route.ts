import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { canConnectMetaAccount, getMetaConnectionUser, workspaceIdSchema } from '@/providers/meta/connection-session';
import { META_CALLBACK_PATH, META_STATE_COOKIE, metaOAuth } from '@/providers/meta/oauth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  function fail(reason: string) {
    const redirect = new URL('/accounts', req.url);
    redirect.searchParams.set('metaError', reason);
    return NextResponse.redirect(redirect);
  }

  if (!metaOAuth.isConfigured || !process.env.NEXTAUTH_SECRET || !process.env.ENCRYPTION_KEYS_JSON) {
    return fail('configuration');
  }

  const workspaceId = workspaceIdSchema.safeParse(req.nextUrl.searchParams.get('workspaceId'));
  if (!workspaceId.success) return fail('workspace');

  try {
    const userId = await getMetaConnectionUser(req);
    if (!userId) return fail('session');
    if (!await canConnectMetaAccount({ workspaceId: workspaceId.data, userId })) return fail('workspace');

    const nonce = randomBytes(32).toString('hex');
    const response = NextResponse.redirect(metaOAuth.generateAuthUrl(nonce));
    response.headers.set('Cache-Control', 'no-store');
    response.cookies.set(META_STATE_COOKIE, JSON.stringify({ nonce, workspaceId: workspaceId.data, userId }), {
      path: META_CALLBACK_PATH,
      httpOnly: true,
      sameSite: 'lax',
      secure: req.nextUrl.protocol === 'https:',
      maxAge: 600,
    });
    return response;
  } catch (err) {
    console.error('[Meta OAuth] Start failed', { errorType: err instanceof Error ? err.name : typeof err });
    return fail('failed');
  }
}
