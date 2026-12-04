import { createHmac } from 'node:crypto';
import { z } from 'zod';

export const META_CALLBACK_PATH = '/api/connections/meta/callback';
export const META_STATE_COOKIE = 'retzpost_meta_oauth';
export const META_PAGE_SCOPES = ['pages_show_list', 'pages_read_engagement'] as const;
export const META_FACEBOOK_SCOPES = [...META_PAGE_SCOPES, 'pages_manage_posts'] as const;
export const META_INSTAGRAM_SCOPES = [...META_PAGE_SCOPES, 'instagram_basic', 'instagram_content_publish'] as const;
export const META_OAUTH_SCOPES = Array.from(new Set([...META_FACEBOOK_SCOPES, ...META_INSTAGRAM_SCOPES]));

const graphVersion = 'v25.0';
const graphBase = `https://graph.facebook.com/${graphVersion}`;
const pageIdSchema = z.string().regex(/^\d+$/);
const accountSchema = z.object({
  id: pageIdSchema,
  name: z.string(),
  access_token: z.string().min(1),
  instagram_business_account: z.object({
    id: z.string().regex(/^\d+$/),
    username: z.string().min(1),
    name: z.string().nullish(),
    profile_picture_url: z.string().url().nullish(),
  }).nullish(),
});
const accountsResponse = z.object({
  data: z.array(accountSchema),
  paging: z.object({
    next: z.string().optional(),
    cursors: z.object({ after: z.string().min(1).optional() }).optional(),
  }).optional(),
});
const permissionsResponse = z.object({
  data: z.array(z.object({ permission: z.string(), status: z.string() })),
});
const tokenResponse = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive().optional(),
});
const debugTokenResponse = z.object({
  data: z.object({
    app_id: z.string(),
    is_valid: z.boolean(),
    granular_scopes: z.array(z.object({
      scope: z.string(),
      target_ids: z.array(pageIdSchema).nullish(),
    })).default([]),
  }),
});
const graphErrorResponse = z.object({
  error: z.object({ code: z.number(), error_subcode: z.number().optional() }),
});

type MetaPageAccount = z.infer<typeof accountSchema>;
type MetaOperation = 'exchangeCode' | 'extendToken' | 'permissions' | 'listPages' | 'debugToken' | 'readPage';

export class MetaResponseError extends Error {
  constructor(public readonly reason: 'invalidPagination' | 'invalidUserToken' | 'appMismatch' | 'pageMismatch') {
    super(reason);
    this.name = 'MetaResponseError';
  }
}

export class MetaApiError extends Error {
  constructor(
    public readonly operation: MetaOperation,
    public readonly status: number,
    public readonly code?: number,
    public readonly subcode?: number,
  ) {
    super('Meta Graph API request failed');
    this.name = 'MetaApiError';
  }
}

export class MetaOAuthHelper {
  private readonly appId = process.env.META_APP_ID?.trim() ?? '';
  private readonly appSecret = process.env.META_APP_SECRET?.trim() ?? '';
  private readonly redirectUri = process.env.META_REDIRECT_URI?.trim()
    || `${(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '')}${META_CALLBACK_PATH}`;

  public get isConfigured(): boolean {
    return Boolean(this.appId && this.appSecret);
  }

  public generateAuthUrl(state: string): URL {
    const url = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
    url.search = new URLSearchParams({
      client_id: this.appId,
      redirect_uri: this.redirectUri,
      state,
      scope: META_OAUTH_SCOPES.join(','),
      auth_type: 'rerequest',
      response_type: 'code',
    }).toString();
    return url;
  }

  public async exchangeCode(code: string) {
    const url = new URL(`${graphBase}/oauth/access_token`);
    url.search = new URLSearchParams({
      client_id: this.appId,
      client_secret: this.appSecret,
      redirect_uri: this.redirectUri,
      code,
    }).toString();
    const shortLived = tokenResponse.parse(await this.request('exchangeCode', url));

    url.search = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: this.appId,
      client_secret: this.appSecret,
      fb_exchange_token: shortLived.access_token,
    }).toString();
    const token = tokenResponse.parse(await this.request('extendToken', url));
    return { accessToken: token.access_token, expiresIn: token.expires_in };
  }

  public async getGrantedScopes(accessToken: string): Promise<Set<string>> {
    const url = new URL(`${graphBase}/me/permissions?limit=100`);
    const result = permissionsResponse.parse(await this.request('permissions', url, accessToken));
    return new Set(result.data.filter(({ status }) => status === 'granted').map(({ permission }) => permission));
  }

  public async getManagedPagesAndInstagram(accessToken: string, includeInstagram: boolean): Promise<MetaPageAccount[]> {
    const url = new URL(`${graphBase}/me/accounts`);
    const fields = includeInstagram
      ? 'id,name,access_token,instagram_business_account{id,username,name,profile_picture_url}'
      : 'id,name,access_token';
    url.searchParams.set('fields', fields);
    const pages = new Map<string, MetaPageAccount>();
    const cursors = new Set<string>();

    for (;;) {
      const result = accountsResponse.parse(await this.request('listPages', url, accessToken));
      for (const page of result.data) pages.set(page.id, page);
      if (!result.paging?.next) break;

      const cursor = result.paging.cursors?.after;
      if (!cursor || cursors.has(cursor)) throw new MetaResponseError('invalidPagination');
      cursors.add(cursor);
      url.searchParams.set('after', cursor);
    }
    if (pages.size > 0) return Array.from(pages.values());
    return this.getExplicitlyGrantedPages(accessToken, fields);
  }

  private async getExplicitlyGrantedPages(accessToken: string, fields: string): Promise<MetaPageAccount[]> {
    const debugUrl = new URL(`${graphBase}/debug_token`);
    debugUrl.searchParams.set('input_token', accessToken);
    const { data } = debugTokenResponse.parse(await this.request('debugToken', debugUrl, `${this.appId}|${this.appSecret}`));
    if (!data.is_valid) throw new MetaResponseError('invalidUserToken');
    if (data.app_id !== this.appId) throw new MetaResponseError('appMismatch');

    // A granular grant can name selected Pages even when the aggregate Page list is empty.
    const pageIds = new Set(data.granular_scopes.flatMap(({ scope, target_ids }) =>
      scope === 'pages_show_list' ? target_ids ?? [] : [],
    ));
    const pages: MetaPageAccount[] = [];
    for (const id of Array.from(pageIds)) {
      const pageUrl = new URL(`${graphBase}/${id}`);
      pageUrl.searchParams.set('fields', fields);
      try {
        const page = accountSchema.parse(await this.request('readPage', pageUrl, accessToken));
        if (page.id !== id) throw new MetaResponseError('pageMismatch');
        pages.push(page);
      } catch (error) {
        // Meta may list a grant for a Page the user can no longer access.
        const unavailable = error instanceof MetaApiError
          && (error.code === 10 || error.code === 200 || (error.code === 100 && error.subcode === 33));
        if (!unavailable) throw error;
      }
    }
    return pages;
  }

  private async request(operation: MetaOperation, url: URL, accessToken?: string): Promise<unknown> {
    if (accessToken) {
      url.searchParams.set('appsecret_proof', createHmac('sha256', this.appSecret).update(accessToken).digest('hex'));
    }
    const response = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const parsed = graphErrorResponse.safeParse(body);
      const providerError = parsed.success ? parsed.data.error : undefined;
      throw new MetaApiError(operation, response.status, providerError?.code, providerError?.error_subcode);
    }
    return response.json();
  }
}

export const metaOAuth = new MetaOAuthHelper();
