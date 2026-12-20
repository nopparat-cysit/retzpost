import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as listContents, POST as createContent } from './route';
import { GET as getContent } from './[id]/route';
import { GET as listBatches, POST as createBatch } from '../publish-batches/route';

const database = vi.hoisted(() => ({
  content: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
  platformAccount: { findMany: vi.fn() },
  publishBatch: { findMany: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn() },
  mediaAsset: { findFirst: vi.fn(), findMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: database }));
vi.mock('@/modules/publishing/session', () => ({
  getPublishingUser: vi.fn(async () => ({ userId: 'authenticated-user' })),
}));

const workspaceId = 'b7e66874-dd62-4091-931a-8e850d404dc7';
const assetId = '8772ab1e-d3f0-47fd-8a6a-02e73175a66e';
const contentId = '37d778eb-2365-4df4-bcd8-eba2041c0916';
const accountId = 'aea90499-d6e6-4d3b-8731-67d57c70865b';
const asset = { id: assetId, sizeBytes: BigInt(2_100_000) };

function post(path: string, body: object) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('publishing API JSON responses', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.mediaAsset.findFirst.mockResolvedValue(asset);
  });

  it('returns 201 and a content ID when the composer attaches an uploaded file', async () => {
    database.content.create.mockResolvedValue({ id: contentId, primaryAsset: asset });

    const response = await createContent(post('/api/contents', {
      workspaceId,
      primaryAssetId: assetId,
      workingTitle: 'Photo draft',
    }));

    expect(response.status).toBe(201);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual({
      content: { id: contentId, primaryAsset: { id: assetId, sizeBytes: 2_100_000 } },
    });
    expect(Object.hasOwn(BigInt.prototype, 'toJSON')).toBe(false);
  });

  it('returns files and large publication metrics in content lists and details', async () => {
    const viewsCount = '9007199254740993';
    const content = {
      id: contentId,
      primaryAsset: asset,
      publishBatches: [{ jobs: [{ publication: { viewsCount: BigInt(viewsCount) } }] }],
    };
    database.content.findMany.mockResolvedValue([content]);
    database.content.findUnique.mockResolvedValue(content);
    const list = await listContents(new NextRequest(`http://localhost:3000/api/contents?workspaceId=${workspaceId}`));
    const detail = await getContent(new NextRequest(`http://localhost:3000/api/contents/${contentId}`), {
      params: { id: contentId },
    });
    const expected = {
      id: contentId,
      primaryAsset: { id: assetId, sizeBytes: 2_100_000 },
      publishBatches: [{ jobs: [{ publication: { viewsCount } }] }],
    };

    expect(list.status).toBe(200);
    expect(detail.status).toBe(200);
    expect(await list.json()).toEqual({ contents: [expected] });
    expect(await detail.json()).toEqual({ content: expected });
  });

  it('keeps ordinary view counts numeric when returning an existing publish batch', async () => {
    const batchId = '83566c61-ee6a-4f49-ad30-ecee6e9f6265';
    database.publishBatch.findUnique.mockResolvedValue({
      id: batchId,
      jobs: [{ publication: { viewsCount: BigInt(15) } }],
    });

    const response = await createBatch(post('/api/publish-batches', {
      workspaceId,
      contentId,
      targetPlacements: [{ accountId, format: 'feed' }],
      photoAssetIds: [assetId],
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      batch: { id: batchId, jobs: [{ publication: { viewsCount: 15 } }] },
      idempotentReplay: true,
    });
  });

  it('marks legacy simulation as unsent without removing a real publication from the same batch', async () => {
    const legacy = {
      status: 'PUBLISHED',
      publication: {
        remotePostId: 'instagram_post_1796444487148_f7p8w4',
        remotePermalink: 'https://instagram.com/post/instagram_post_1796444487148_f7p8w4',
      },
    };
    const legacyImmediate = {
      status: 'PUBLISHED',
      publication: {
        remotePostId: '61c39be7-438d-4009-b8cb-4d40e18fb635',
        remotePermalink: 'https://facebook.com/test-page/status/1796444487219',
      },
    };
    const delivered = {
      status: 'PUBLISHED',
      publication: { remotePostId: '123_456', remotePermalink: 'https://www.facebook.com/123_456' },
    };
    const fakeBatch = { id: 'simulated', aggregateStatus: 'PUBLISHED', jobs: [legacy, legacyImmediate] };
    const mixedBatch = { id: 'mixed', aggregateStatus: 'PUBLISHED', jobs: [legacy, delivered] };
    database.publishBatch.findMany.mockResolvedValue([fakeBatch, mixedBatch]);
    database.content.findMany.mockResolvedValue([{ id: contentId, publishBatches: [fakeBatch] }]);

    const response = await listBatches(new NextRequest('http://localhost:3000/api/publish-batches'));
    expect(response.status).toBe(200);
    const { batches } = await response.json();
    const unsent = { status: 'FAILED_FINAL', publication: null, lastErrorCode: 'LEGACY_SIMULATION' };
    expect(batches[0]).toMatchObject({ aggregateStatus: 'FAILED', jobs: [unsent, unsent] });
    expect(batches[1]).toMatchObject({ aggregateStatus: 'PARTIALLY_PUBLISHED', jobs: [unsent, delivered] });

    const published = await listBatches(new NextRequest('http://localhost:3000/api/publish-batches?status=PUBLISHED'));
    expect(await published.json()).toEqual({ batches: [] });

    const contentList = await listContents(new NextRequest(`http://localhost:3000/api/contents?workspaceId=${workspaceId}`));
    expect(await contentList.json()).toMatchObject({ contents: [{ publishBatches: [{
      aggregateStatus: 'FAILED', jobs: [unsent, unsent],
    }] }] });
  });

  it('schedules a vertical Reel but rejects mixed placements and landscape video', async () => {
    const storageKey = 'workspaces/' + workspaceId + '/assets/' + assetId + '/source.mp4';
    database.publishBatch.findUnique.mockResolvedValue(null);
    database.publishBatch.findUniqueOrThrow.mockResolvedValue({ id: 'batch', jobs: [{ status: 'SCHEDULED' }] });
    database.publishBatch.create.mockResolvedValue({ id: 'batch' });
    database.content.findFirst.mockResolvedValue({ workingTitle: 'Clip' });
    database.platformAccount.findMany.mockResolvedValue([{ id: accountId, platform: 'INSTAGRAM' }]);
    const video = { ...asset, mimeType: 'video/mp4', storageKey, width: 1080, height: 1920, durationSec: 15 };
    database.mediaAsset.findMany.mockResolvedValueOnce([{ ...video, width: 1920, height: 1080 }]).mockResolvedValue([video]);
    const body = { workspaceId, contentId, targetPlacements: [{ accountId, format: 'reel' }],
      videoAssetId: assetId, mode: 'SCHEDULED', scheduledForUtc: new Date(Date.now() + 600_000).toISOString() };
    expect((await createBatch(post('/api/publish-batches', { ...body, photoAssetIds: [assetId] }))).status).toBe(400);
    expect((await createBatch(post('/api/publish-batches', body))).status).toBe(400);
    expect((await createBatch(post('/api/publish-batches', body))).status).toBe(201);
    expect(database.publishBatch.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ jobs: { create: [expect.objectContaining({
        targetFormat: 'VIDEO_REEL', frozenPayload: expect.objectContaining({ kind: 'meta-reel', videoKey: storageKey }),
      })] } }),
    }));
  });

  it('saves an authenticated scheduled job with the validated photo key and original caption', async () => {
    const batchId = '8c22c32f-c660-4512-83e8-19bcfa0ab44e';
    const storageKey = `workspaces/${workspaceId}/assets/${assetId}/source.png`;
    database.publishBatch.findUnique.mockResolvedValue(null);
    database.publishBatch.findUniqueOrThrow.mockResolvedValue({ id: batchId, jobs: [{ status: 'SCHEDULED' }] });
    database.publishBatch.create.mockResolvedValue({ id: batchId });
    database.content.findFirst.mockResolvedValue({
      id: contentId, workingTitle: 'Photo draft', sharedCaption: 'First\nSecond', sharedTags: ['#Test'],
    });
    database.platformAccount.findMany.mockResolvedValue([{ id: accountId, platform: 'FACEBOOK' }]);
    database.mediaAsset.findMany.mockResolvedValue([{ ...asset, mimeType: 'image/png', storageKey }]);

    const response = await createBatch(post('/api/publish-batches', {
      workspaceId,
      contentId,
      targetPlacements: [{ accountId, format: 'feed' }],
      photoAssetIds: [assetId],
      mode: 'SCHEDULED',
      scheduledForUtc: new Date(Date.now() + 600_000).toISOString(),
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ batch: { id: batchId, jobs: [{ status: 'SCHEDULED' }] } });
    expect(database.publishBatch.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        requestedByUserId: 'authenticated-user',
        jobs: { create: [expect.objectContaining({
          status: 'SCHEDULED',
          frozenPayload: expect.objectContaining({
            kind: 'meta-photo-feed', imageKeys: [storageKey], message: 'Photo draft\n\nFirst\nSecond\n\n#Test',
          }),
        })] },
      }),
      select: { id: true },
    });
  });
});
