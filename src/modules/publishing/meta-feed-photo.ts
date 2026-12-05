import sharp from 'sharp';
import { MAX_IMAGE_SIZE_BYTES, metaFeedJpegKey, storageService } from '@/modules/media/storage';
import { MetaPublishError } from '@/providers/meta/graph';

const background = '#ffffff';

export async function signMetaFeedPhoto(key: string, platform: 'FACEBOOK' | 'INSTAGRAM') {
  const source = await storageService.getPresignedDownloadUrl(key, 900);
  if (key.endsWith('.jpg') || (platform === 'FACEBOOK' && key.endsWith('.png'))) return source;

  const outputKey = metaFeedJpegKey(key);
  try {
    const response = await fetch(source, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
    });
    const length = Number(response.headers.get('content-length'));
    if (!response.ok || length <= 0 || length > MAX_IMAGE_SIZE_BYTES || outputKey === key) {
      throw new Error('Invalid source image');
    }

    const input = Buffer.from(await response.arrayBuffer());
    const { data, info } = await sharp(input, { limitInputPixels: 24_000_000 })
      .autoOrient()
      .flatten({ background })
      .toColourspace('srgb')
      .resize({ width: 1080, height: 1350, fit: 'inside', withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    let photo = sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
    if (platform === 'INSTAGRAM') {
      const horizontal = Math.max(0, Math.ceil(info.height * 0.8) - info.width);
      const vertical = Math.max(0, Math.ceil(info.width / 1.91) - info.height);
      if (horizontal || vertical) {
        photo = photo.extend({
          left: Math.floor(horizontal / 2), right: Math.ceil(horizontal / 2),
          top: Math.floor(vertical / 2), bottom: Math.ceil(vertical / 2),
          background,
        });
      }
    }
    const converted = await photo.jpeg({ quality: 88 }).toBuffer();
    await storageService.uploadBuffer(outputKey, converted, 'image/jpeg');
    return await storageService.getPresignedDownloadUrl(outputKey, 900);
  } catch {
    throw new MetaPublishError('META_IMAGE_PREPARATION');
  }
}
