import { z } from 'zod';
import { metaGraphRequest } from '@/providers/meta/graph';

const photoResult = z.object({ id: z.string().min(1), post_id: z.string().optional() });
const feedResult = z.object({ id: z.string().min(1) });

export interface FacebookPublishResult {
  postId: string;
  permalink: string;
}

export class FacebookProvider {
  public async publishPagePhoto(pageId: string, token: string, imageUrl: string, caption = '') {
    const photo = await metaGraphRequest(
      `${pageId}/photos`, token, photoResult,
      new URLSearchParams({ url: imageUrl, caption, published: 'true' }), true,
    );
    const postId = photo.post_id || photo.id;
    return { postId, permalink: `https://www.facebook.com/${postId}` };
  }

  public async publishPageAlbum(pageId: string, token: string, imageUrls: string[], message = '') {
    const body = new URLSearchParams({ message });
    for (let index = 0; index < imageUrls.length; index++) {
      const url = imageUrls[index];
      const photo = await metaGraphRequest(
        `${pageId}/photos`, token, photoResult, new URLSearchParams({ url, published: 'false' }),
      );
      body.set(`attached_media[${index}]`, JSON.stringify({ media_fbid: photo.id }));
    }
    return this.publishFeed(pageId, token, body);
  }

  public async publishPageTextPost(pageId: string, token: string, message: string) {
    return this.publishFeed(pageId, token, new URLSearchParams({ message }));
  }

  private async publishFeed(pageId: string, token: string, body: URLSearchParams): Promise<FacebookPublishResult> {
    const { id } = await metaGraphRequest(`${pageId}/feed`, token, feedResult, body, true);
    return { postId: id, permalink: `https://www.facebook.com/${id}` };
  }
}

export const facebookProvider = new FacebookProvider();
