import { z } from 'zod';

export const META_GRAPH_VERSION = 'v25.0';
export const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

const graphError = z.object({ error: z.object({ code: z.number() }) });

export class MetaPublishError extends Error {
  constructor(readonly code: string, readonly outcomeUncertain = false) {
    super(code);
  }
}

export async function metaGraphRequest<T>(
  path: string,
  accessToken: string,
  shape: z.ZodType<T>,
  body?: URLSearchParams,
  publishes = false,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${META_GRAPH_BASE}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new MetaPublishError('META_NETWORK', publishes);
  }

  const json: unknown = await response.json().catch(() => null);
  const error = graphError.safeParse(json);
  if (error.success) {
    throw new MetaPublishError(`META_${error.data.error.code}`, publishes && response.status >= 500);
  }
  const parsed = shape.safeParse(json);
  if (!response.ok || !parsed.success) {
    throw new MetaPublishError(`META_HTTP_${response.status}`, publishes);
  }
  return parsed.data;
}
