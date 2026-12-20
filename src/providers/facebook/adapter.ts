import { z } from 'zod';
import { META_GRAPH_VERSION, MetaPublishError, metaGraphRequest } from '@/providers/meta/graph';

const photoResult = z.object({ id: z.string().min(1), post_id: z.string().optional() });
const feedResult = z.object({ id: z.string().min(1) });

export interface FacebookPublishResult {
  postId: string;
  permalink: string;
}

export class FacebookProvider {
  public async publishReel(pageId: string, token: string, videoUrl: string, description: string) {
    const endpoint = pageId + '/video_reels';
    const { video_id: id } = await metaGraphRequest(
      endpoint, token, z.object({ video_id: z.string().regex(/^\d+$/) }),
      new URLSearchParams({ upload_phase: 'start' }),
    );
    // Pin the upload origin so credentials never follow an arbitrary upload URL.
    const upload = await fetch('https://rupload.facebook.com/video-upload/' + META_GRAPH_VERSION + '/' + id, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: 'OAuth ' + token, file_url: videoUrl },
    }).catch(() => { throw new MetaPublishError('META_NETWORK'); });
    const success = z.object({ success: z.literal(true) });
    if (!upload.ok || !success.safeParse(await upload.json().catch(() => null)).success) {
      throw new MetaPublishError('META_VIDEO_UPLOAD_FAILED');
    }
    await metaGraphRequest(endpoint, token, success, new URLSearchParams({
      upload_phase: 'finish', video_id: id, video_state: 'PUBLISHED', description,
    }), true);

    // Finish starts asynchronous encoding. Never retry a possibly published video.
    const video = z.object({ status: z.object({
      video_status: z.string(),
      publishing_phase: z.object({ status: z.string() }).optional(),
    }) });
    const deadline = Date.now() + 55_000;
    while (Date.now() < deadline) {
      const { status } = await metaGraphRequest(id + '?fields=status', token, video)
        .catch(() => { throw new MetaPublishError('META_VIDEO_STATUS_UNKNOWN', true); });
      if (status.video_status === 'error' || status.publishing_phase?.status === 'error') {
        throw new MetaPublishError('META_MEDIA_PROCESSING_FAILED');
      }
      if (status.publishing_phase?.status === 'complete') {
        return { postId: id, permalink: 'https://www.facebook.com/reel/' + id };
      }
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
    throw new MetaPublishError('META_VIDEO_STATUS_UNKNOWN', true);
  }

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
