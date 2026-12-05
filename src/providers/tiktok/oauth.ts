import { z } from 'zod';

export const TIKTOK_OAUTH_SCOPES = ['user.info.basic'] as const;

const tokenResponse = z.object({
  open_id: z.string().min(1),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_expires_in: z.number().int().positive(),
  scope: z.string(),
  token_type: z.string(),
});
const basicProfileResponse = z.object({
  error: z.object({ code: z.literal('ok') }),
  data: z.object({ user: z.object({
    open_id: z.string().min(1),
    display_name: z.string().min(1),
    avatar_url: z.string().url().optional(),
  }) }),
});

export type TikTokTokenResponse = z.infer<typeof tokenResponse>;

export class TikTokOAuthError extends Error {
  constructor(readonly code: string) {
    super('TikTok OAuth request failed');
  }
}

export interface TikTokCreatorInfo {
  creator_nickname: string;
  creator_avatar_url?: string;
  creator_username?: string;
  privacy_level_options: string[]; // e.g. ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"]
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
}

export class TikTokOAuthHelper {
  private clientKey = process.env.TIKTOK_CLIENT_KEY?.trim() ?? '';
  private clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim() ?? '';
  private redirectUri = process.env.TIKTOK_REDIRECT_URI?.trim() ?? '';

  get isConfigured() {
    if (!this.clientKey || !this.clientSecret) return false;
    try {
      const route = new URL(this.redirectUri);
      return route.protocol === 'https:' && route.pathname === '/api/connections/tiktok/callback' && !route.search && !route.hash;
    } catch {
      return false;
    }
  }

  public generateAuthUrl(state: string) {
    const url = new URL('https://www.tiktok.com/v2/auth/authorize/');
    url.search = new URLSearchParams({
      client_key: this.clientKey,
      response_type: 'code',
      scope: TIKTOK_OAUTH_SCOPES.join(','),
      redirect_uri: this.redirectUri,
      state,
    }).toString();
    return url.toString();
  }

  public exchangeCode(code: string) {
    return this.requestToken({ code, grant_type: 'authorization_code', redirect_uri: this.redirectUri });
  }

  public refreshAccessToken(refreshToken: string) {
    return this.requestToken({ refresh_token: refreshToken, grant_type: 'refresh_token' });
  }

  private async requestToken(fields: Record<string, string>) {
    const response = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...fields, client_key: this.clientKey, client_secret: this.clientSecret }),
    });
    const data: unknown = await response.json().catch(() => null);
    const parsed = tokenResponse.safeParse(data);
    if (!response.ok || !parsed.success) {
      const failure = z.object({ error: z.string().regex(/^[a-z0-9_]{1,64}$/) }).safeParse(data);
      throw new TikTokOAuthError(failure.success ? failure.data.error : 'token_response_invalid');
    }
    return parsed.data;
  }

  public async getBasicProfile(accessToken: string) {
    const response = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    const data: unknown = await response.json().catch(() => null);
    const parsed = basicProfileResponse.safeParse(data);
    if (!response.ok || !parsed.success) throw new TikTokOAuthError('profile_response_invalid');
    return parsed.data.data.user;
  }

  /**
   * Queries real-time creator capabilities and constraints.
   * Crucial API gate required before creating TikTok posts.
   */
  public async queryCreatorInfo(accessToken: string): Promise<TikTokCreatorInfo> {
    const url = 'https://open.tiktokapis.com/v2/post/publish/creator_info/query/';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
    });

    const data = await response.json();
    if (data.error?.code !== 'ok' && !data.data) {
      throw new Error(`Failed to query TikTok creator_info: ${data.error?.message || JSON.stringify(data)}`);
    }

    const c = data.data;
    return {
      creator_nickname: c.creator_nickname || 'TikTok Creator',
      creator_avatar_url: c.creator_avatar_url,
      creator_username: c.creator_username,
      privacy_level_options: c.privacy_level_options || ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'],
      comment_disabled: Boolean(c.comment_disabled),
      duet_disabled: Boolean(c.duet_disabled),
      stitch_disabled: Boolean(c.stitch_disabled),
      max_video_post_duration_sec: c.max_video_post_duration_sec || 600, // 10 minutes default
    };
  }
}

export const tiktokOAuth = new TikTokOAuthHelper();
