import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { tiktokOAuth } from '@/providers/tiktok/oauth';
import {
  canConnectWorkspaceAccount, getConnectionUser, TIKTOK_CALLBACK, TIKTOK_STATE_COOKIE, workspaceIdSchema,
} from '@/providers/tiktok/connection-session';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const redirect = new URL('/accounts', req.url);
  function fail(reason: string) {
    redirect.searchParams.set('tiktokError', reason);
    return NextResponse.redirect(redirect);
  }

  const workspaceId = workspaceIdSchema.safeParse(req.nextUrl.searchParams.get('workspaceId'));
  if (!workspaceId.success) return fail('workspace');
  if (!tiktokOAuth.isConfigured || !process.env.NEXTAUTH_SECRET || !process.env.ENCRYPTION_KEYS_JSON) {
    return fail('configuration');
  }

  try {
    const userId = await getConnectionUser(req);
    if (!userId) return fail('session');
    if (!await canConnectWorkspaceAccount({ workspaceId: workspaceId.data, userId })) return fail('workspace');

    const nonce = randomBytes(32).toString('hex');
    const response = NextResponse.redirect(tiktokOAuth.generateAuthUrl(nonce));
    response.headers.set('Cache-Control', 'no-store');
    response.cookies.set(TIKTOK_STATE_COOKIE, JSON.stringify({ nonce, workspaceId: workspaceId.data, userId }), {
      path: TIKTOK_CALLBACK, httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', maxAge: 600,
    });
    return response;
  } catch {
    return fail('failed');
  }
}
