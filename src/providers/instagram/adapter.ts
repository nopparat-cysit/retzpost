import { z } from 'zod';
import { META_GRAPH_BASE, MetaPublishError, metaGraphRequest } from '@/providers/meta/graph';

const mediaResult = z.object({ id: z.string().min(1) });
const statusResult = z.object({ status_code: z.string() });
const permalinkResult = z.object({ permalink: z.string().url() });

export interface InstagramPublishResult {
  mediaId: string;
  permalink: string | null;
}

export class InstagramProvider {
  public async publishSinglePhoto(igUserId: string, token: string, imageUrl: string, caption = '') {
    const container = await this.createContainer(igUserId, token, { image_url: imageUrl, caption });
    return this.publishPhotoContainer(igUserId, token, container);
  }

  public async publishCarousel(igUserId: string, token: string, imageUrls: string[], caption = '') {
    if (imageUrls.length < 2 || imageUrls.length > 10) throw new MetaPublishError('META_CAROUSEL_IMAGE_COUNT');
    const children: string[] = [];
    for (const imageUrl of imageUrls) {
      children.push(await this.createContainer(igUserId, token, { image_url: imageUrl, is_carousel_item: 'true' }));
    }
    const container = await this.createContainer(igUserId, token, {
      media_type: 'CAROUSEL', children: children.join(','), caption,
    });
    return this.publishPhotoContainer(igUserId, token, container);
  }

  private async createContainer(igUserId: string, token: string, params: Record<string, string>) {
    const { id } = await metaGraphRequest(`${igUserId}/media`, token, mediaResult, new URLSearchParams(params));
    return id;
  }

  private async publishPhotoContainer(igUserId: string, token: string, containerId: string) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { status_code: status } = await metaGraphRequest(`${containerId}?fields=status_code`, token, statusResult);
      if (status === 'FINISHED') return this.publishContainer(igUserId, token, containerId);
      if (status !== 'IN_PROGRESS') throw new MetaPublishError('META_MEDIA_PROCESSING_FAILED');
      if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
    throw new MetaPublishError('META_MEDIA_PROCESSING_TIMEOUT');
  }

  /**
   * Publishes an Instagram Story (24-hour ephemeral content).
   * Supports photo or 9:16 video.
   */
  public async publishStory(
    igUserId: string,
    accessToken: string,
    mediaUrl: string,
    isVideo: boolean = false
  ): Promise<InstagramPublishResult> {
    const params = new URLSearchParams({
      media_type: 'STORIES',
      access_token: accessToken,
      ...(isVideo ? { video_url: mediaUrl } : { image_url: mediaUrl }),
    });

    // 1. Create Story Container
    const res = await fetch(`${META_GRAPH_BASE}/${igUserId}/media?${params.toString()}`, {
      method: 'POST',
    });
    const data = await res.json();

    if (data.error) {
      throw new Error(`Instagram Story container failed: ${data.error.message}`);
    }

    // 2. Wait for story media transcode if video
    if (isVideo) {
      await this.waitForContainerReady(data.id, accessToken);
    }

    // 3. Publish Story
    return this.publishContainer(igUserId, accessToken, data.id);
  }

  /**
   * Publishes an Instagram Reel (9:16 vertical video).
   */
  public async publishReel(
    igUserId: string,
    accessToken: string,
    videoUrl: string,
    caption?: string
  ): Promise<InstagramPublishResult> {
    const params = new URLSearchParams({
      media_type: 'REELS',
      video_url: videoUrl,
      caption: caption || '',
      access_token: accessToken,
    });

    const res = await fetch(`${META_GRAPH_BASE}/${igUserId}/media?${params.toString()}`, {
      method: 'POST',
    });
    const data = await res.json();

    if (data.error) {
      throw new Error(`IG Reel container creation failed: ${data.error.message}`);
    }

    await this.waitForContainerReady(data.id, accessToken);
    return this.publishContainer(igUserId, accessToken, data.id);
  }

  private async publishContainer(
    igUserId: string,
    accessToken: string,
    containerId: string
  ): Promise<InstagramPublishResult> {
    const { id } = await metaGraphRequest(
      `${igUserId}/media_publish`, accessToken, mediaResult,
      new URLSearchParams({ creation_id: containerId }), true,
    );
    const details = await metaGraphRequest(`${id}?fields=permalink`, accessToken, permalinkResult).catch(() => null);
    return { mediaId: id, permalink: details?.permalink ?? null };
  }
  private async waitForContainerReady(
    containerId: string,
    accessToken: string,
    maxWaitSec: number = 60
  ): Promise<void> {
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitSec * 1000) {
      const res = await fetch(
        `${META_GRAPH_BASE}/${containerId}?fields=status_code&access_token=${accessToken}`
      );
      const data = await res.json();

      if (data.status_code === 'FINISHED') {
        return;
      }
      if (data.status_code === 'ERROR') {
        throw new Error('Instagram media processing container encountered an error');
      }

      // Wait 3 seconds before next check
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    throw new Error('Timeout waiting for Instagram media container to finish processing');
  }
}

export const instagramProvider = new InstagramProvider();
