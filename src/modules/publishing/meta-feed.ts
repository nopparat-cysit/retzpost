import type { Platform } from '@prisma/client';
import { z } from 'zod';
import { signMetaFeedPhoto } from './meta-feed-photo';
import { TokenVaultService } from '@/modules/security/token-vault';
import { facebookProvider } from '@/providers/facebook/adapter';
import { instagramProvider } from '@/providers/instagram/adapter';
import { MetaPublishError } from '@/providers/meta/graph';

export const metaFeedPayload = z.object({
  kind: z.literal('meta-photo-feed'),
  imageKeys: z.array(z.string().min(1)).min(1).max(10),
  message: z.string(),
  resolvedMetadata: z.object({ title: z.string() }),
});

export function isMetaFeedPlatform(platform: Platform): platform is 'FACEBOOK' | 'INSTAGRAM' {
  return platform === 'FACEBOOK' || platform === 'INSTAGRAM';
}

export async function publishMetaFeed({ platform, destinationId, ciphertext, payload }: {
  platform: 'FACEBOOK' | 'INSTAGRAM';
  destinationId: string;
  ciphertext: string;
  payload: z.infer<typeof metaFeedPayload>;
}) {
  if (!/^\d+$/.test(destinationId) || !process.env.ENCRYPTION_KEYS_JSON) {
    throw new MetaPublishError('META_CONNECTION_CONFIGURATION');
  }
  let token: string;
  try {
    token = new TokenVaultService().decrypt(ciphertext);
  } catch {
    throw new MetaPublishError('META_CONNECTION_CONFIGURATION');
  }
  const urls: string[] = [];
  for (const key of payload.imageKeys) urls.push(await signMetaFeedPhoto(key, platform));
  const [first, ...rest] = urls;
  if (!first) throw new MetaPublishError('META_PHOTO_REQUIRED');

  if (platform === 'FACEBOOK') {
    const result = rest.length
      ? await facebookProvider.publishPageAlbum(destinationId, token, urls, payload.message)
      : await facebookProvider.publishPagePhoto(destinationId, token, first, payload.message);
    return { remotePostId: result.postId, remotePermalink: result.permalink };
  }

  const result = rest.length
    ? await instagramProvider.publishCarousel(destinationId, token, urls, payload.message)
    : await instagramProvider.publishSinglePhoto(destinationId, token, first, payload.message);
  return { remotePostId: result.mediaId, remotePermalink: result.permalink ?? '' };
}
