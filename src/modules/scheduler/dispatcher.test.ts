import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenVaultService } from '@/modules/security/token-vault';
import { runScheduledPublishCycle } from './dispatcher';

const database = vi.hoisted(() => ({
  publishJob: { findMany: vi.fn(), updateMany: vi.fn() },
  publishBatch: { update: vi.fn() },
  platformPublication: { create: vi.fn() },
  workspace: { update: vi.fn() },
  tokenTransaction: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: database }));
const uploadBuffer = vi.hoisted(() => vi.fn());
vi.mock('@/modules/media/storage', async (importOriginal) => {
  const storage = await importOriginal<typeof import('@/modules/media/storage')>();
  return {
    ...storage,
    storageService: {
      getPresignedDownloadUrl: async (key: string) => `https://storage.test/${key}`,
      uploadBuffer,
    },
  };
});

const caption = 'หัวข้อ\n\nบรรทัดหนึ่ง\nบรรทัดสอง\n\n#RetzPost';
const fetchGraph = vi.fn<typeof fetch>();

function photoJob(platform: 'FACEBOOK' | 'INSTAGRAM', keys = ['first.jpg']) {
  return {
    id: 'photo-job', batchId: 'batch', workspaceId: 'workspace', platformAccountId: 'account',
    status: 'SCHEDULED', platform, attemptCount: 0, maxAttempts: 4, targetFormat: 'FEED_POST',
    frozenPayload: {
      kind: 'meta-photo-feed', imageKeys: keys, message: caption, resolvedMetadata: { title: 'หัวข้อ' },
    },
    platformAccount: {
      platform, workspaceId: 'workspace', isActive: true, providerAccountId: '123',
      connection: {
        platform, workspaceId: 'workspace', status: 'ACTIVE',
        encryptedAccessToken: new TokenVaultService().encrypt('test-token').ciphertext,
      },
    },
  };
}

describe('scheduled Meta photo publishing', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('ENCRYPTION_KEYS_JSON', JSON.stringify({ v1: 'a'.repeat(64) }));
    vi.stubGlobal('fetch', fetchGraph);
    database.publishJob.updateMany.mockResolvedValue({ count: 1 });
    database.workspace.update.mockResolvedValue({ tokenBalance: 49 });
    database.$transaction.mockImplementation((execute) => execute(database));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('selects only authenticated live jobs and keeps legacy scheduled records out of the runner', async () => {
    database.publishJob.findMany.mockResolvedValueOnce([]);
    await runScheduledPublishCycle();
    const query = database.publishJob.findMany.mock.calls[0][0];
    expect(query.where.batch.requestedByUserId).toEqual({ not: null });
    expect(query.where.AND[0].OR).toEqual(['meta-photo-feed', 'meta-reel'].map(equals => ({
      frozenPayload: { path: ['kind'], equals },
    })));
    expect(query.where.OR[0].OR[1]).toEqual({
      status: 'SCHEDULED', scheduledForUtc: { lte: expect.any(Date) },
    });
    expect(fetchGraph).not.toHaveBeenCalled();
    expect(database.platformPublication.create).not.toHaveBeenCalled();
  });

  function setupReel(platform: 'FACEBOOK' | 'INSTAGRAM') {
    const job = { ...photoJob(platform), targetFormat: 'VIDEO_REEL',
      frozenPayload: { kind: 'meta-reel', videoKey: 'source.mp4', message: caption, resolvedMetadata: { title: 'Test' } } };
    database.publishJob.findMany.mockResolvedValueOnce([job]).mockResolvedValueOnce([{ status: 'PUBLISHED' }]);
  }

  it('uploads a hosted Facebook Reel and waits for the publication phase', async () => {
    setupReel('FACEBOOK');
    for (const data of [{ video_id: '555' }, { success: true }, { success: true },
      { status: { video_status: 'ready', publishing_phase: { status: 'complete' } } }]) {
      fetchGraph.mockResolvedValueOnce(Response.json(data));
    }
    expect(await runScheduledPublishCycle()).toMatchObject({ published: 1 });
    expect(fetchGraph.mock.calls[1][1]?.headers).toMatchObject({ file_url: 'https://storage.test/source.mp4' });
    expect((fetchGraph.mock.calls[2][1]?.body as URLSearchParams).get('description')).toBe(caption);
    expect(database.platformPublication.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ remotePostId: '555', remotePermalink: 'https://www.facebook.com/reel/555' }),
    });
  });

  it('does not record or bill an unconfirmed Facebook Reel', async () => {
    setupReel('FACEBOOK');
    for (const data of [{ video_id: '555' }, { success: true }, { success: true }, { error: { code: 10 } }]) {
      fetchGraph.mockResolvedValueOnce(Response.json(data));
    }
    expect(await runScheduledPublishCycle()).toMatchObject({ needsReview: 1 });
    expect(database.platformPublication.create).not.toHaveBeenCalled();
    expect(database.tokenTransaction.create).not.toHaveBeenCalled();
  });

  it('publishes a processed IG Reel with the signed video and original caption', async () => {
    setupReel('INSTAGRAM');
    for (const data of [{ id: '22' }, { status_code: 'FINISHED' }, { id: '33' }, { permalink: 'https://www.instagram.com/reel/abc/' }]) {
      fetchGraph.mockResolvedValueOnce(Response.json(data));
    }
    expect(await runScheduledPublishCycle()).toMatchObject({ published: 1 });
    const body = fetchGraph.mock.calls[0][1]?.body as URLSearchParams;
    expect(body.get('media_type')).toBe('REELS');
    expect(body.get('video_url')).toBe('https://storage.test/source.mp4');
    expect(body.get('caption')).toBe(caption);
    expect((fetchGraph.mock.calls[2][1]?.body as URLSearchParams).get('creation_id')).toBe('22');
  });

  it('sends the photo and line breaks to Facebook and records its post ID', async () => {
    database.publishJob.findMany.mockResolvedValueOnce([photoJob('FACEBOOK')]).mockResolvedValueOnce([{ status: 'PUBLISHED' }]);
    fetchGraph.mockResolvedValueOnce(Response.json({ id: '34', post_id: '123_56' }));

    expect(await runScheduledPublishCycle()).toMatchObject({ published: 1 });
    expect(fetchGraph).toHaveBeenCalledWith('https://graph.facebook.com/v25.0/123/photos', expect.objectContaining({
      method: 'POST', headers: { Authorization: 'Bearer test-token' },
    }));
    const body = fetchGraph.mock.calls[0][1]?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    expect(String(body)).toBe(new URLSearchParams({
      url: 'https://storage.test/first.jpg', caption, published: 'true',
    }).toString());
    expect(database.platformPublication.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        remotePostId: '123_56', remotePermalink: 'https://www.facebook.com/123_56',
      }),
    });
    expect(database.tokenTransaction.create).toHaveBeenCalledTimes(1);
  });

  it('publishes an Instagram carousel in photo order and records the returned permalink', async () => {
    database.publishJob.findMany.mockResolvedValueOnce([photoJob('INSTAGRAM', ['first.jpg', 'second.jpg'])])
      .mockResolvedValueOnce([{ status: 'PUBLISHED' }]);
    for (const data of [
      { id: '11' }, { id: '22' }, { id: '33' }, { status_code: 'FINISHED' },
      { id: '44' }, { permalink: 'https://www.instagram.com/p/xyz/' },
    ]) fetchGraph.mockResolvedValueOnce(Response.json(data));

    expect(await runScheduledPublishCycle()).toMatchObject({ published: 1 });
    const bodies = fetchGraph.mock.calls.map(([, init]) => new URLSearchParams(String(init?.body ?? '')));
    expect(bodies[0].get('image_url')).toBe('https://storage.test/first.jpg');
    expect(bodies[1].get('image_url')).toBe('https://storage.test/second.jpg');
    expect(bodies[2].get('children')).toBe('11,22');
    expect(bodies[2].get('caption')).toBe(caption);
    expect(bodies[4].get('creation_id')).toBe('33');
    expect(database.platformPublication.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ remotePostId: '44', remotePermalink: 'https://www.instagram.com/p/xyz/' }),
    });
  });

  it('converts a PNG to JPEG before creating an Instagram container', async () => {
    database.publishJob.findMany.mockResolvedValueOnce([photoJob('INSTAGRAM', ['photo/source.png'])])
      .mockResolvedValueOnce([{ status: 'PUBLISHED' }]);
    const original = await sharp({
      create: { width: 30, height: 50, channels: 4, background: { r: 40, g: 80, b: 80, alpha: 0.5 } },
    }).png().toBuffer();
    fetchGraph.mockResolvedValueOnce(new Response(new Uint8Array(original), {
      headers: { 'content-length': String(original.length) },
    }));
    for (const data of [
      { id: '33' }, { status_code: 'FINISHED' }, { id: '44' }, { permalink: 'https://www.instagram.com/p/xyz/' },
    ]) fetchGraph.mockResolvedValueOnce(Response.json(data));

    expect(await runScheduledPublishCycle()).toMatchObject({ published: 1 });
    expect(uploadBuffer).toHaveBeenCalledWith('photo/meta-feed.jpg', expect.any(Buffer), 'image/jpeg');
    const converted = await sharp(uploadBuffer.mock.calls[0][1]).metadata();
    expect(converted).toMatchObject({ format: 'jpeg', width: 40, height: 50 });
    const container = new URLSearchParams(String(fetchGraph.mock.calls[1][1]?.body));
    expect(container.get('image_url')).toBe('https://storage.test/photo/meta-feed.jpg');
  });

  it('asks for review after losing a publish response and does not create or charge for a publication', async () => {
    database.publishJob.findMany.mockResolvedValueOnce([photoJob('FACEBOOK')])
      .mockResolvedValueOnce([{ status: 'UNKNOWN_RECONCILE' }]);
    fetchGraph.mockRejectedValueOnce(new Error('test timeout'));

    expect(await runScheduledPublishCycle()).toMatchObject({ needsReview: 1, published: 0 });
    expect(fetchGraph).toHaveBeenCalledTimes(1);
    expect(database.publishJob.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'UNKNOWN_RECONCILE', lastErrorCode: 'META_NETWORK' }),
    }));
    expect(database.platformPublication.create).not.toHaveBeenCalled();
    expect(database.tokenTransaction.create).not.toHaveBeenCalled();
  });

  it('does not send when another runner or cancellation wins the claim', async () => {
    database.publishJob.findMany.mockResolvedValueOnce([photoJob('FACEBOOK')]);
    database.publishJob.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await runScheduledPublishCycle()).toMatchObject({ published: 0, failed: 0 });
    expect(fetchGraph).not.toHaveBeenCalled();
  });
});
