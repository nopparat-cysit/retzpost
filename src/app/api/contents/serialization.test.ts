import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as listContents, POST as createContent } from './route';
import { GET as getContent } from './[id]/route';
import { POST as createBatch } from '../publish-batches/route';

const database = vi.hoisted(() => ({
  content: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  platformAccount: { findMany: vi.fn() },
  publishBatch: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ prisma: database }));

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
  beforeEach(() => vi.resetAllMocks());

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
      targetAccountIds: [accountId],
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      batch: { id: batchId, jobs: [{ publication: { viewsCount: 15 } }] },
      idempotentReplay: true,
    });
  });

  it('returns a new publish batch with the attached media and its publication metrics', async () => {
    const batchId = '8c22c32f-c660-4512-83e8-19bcfa0ab44e';
    const transaction = {
      publishBatch: {
        create: vi.fn().mockResolvedValue({ id: batchId }),
        findUnique: vi.fn().mockResolvedValue({
          id: batchId,
          jobs: [{ publication: { viewsCount: BigInt(15) } }],
        }),
      },
      publishJob: { create: vi.fn().mockResolvedValue({ id: 'publish-job' }) },
      platformPublication: { create: vi.fn() },
      workspace: { update: vi.fn().mockResolvedValue({ tokenBalance: 49 }) },
      tokenTransaction: { create: vi.fn() },
      content: { update: vi.fn() },
    };
    database.$transaction.mockImplementation((run: (tx: typeof transaction) => Promise<unknown>) => run(transaction));
    database.publishBatch.findUnique.mockResolvedValue(null);
    database.content.findUnique.mockResolvedValue({
      id: contentId,
      workingTitle: 'Photo draft',
      sharedTags: [],
      editions: [],
      primaryAsset: { ...asset, storageKey: 'photo.png', originalFilename: 'photo.png' },
    });
    database.platformAccount.findMany.mockResolvedValue([{
      id: accountId,
      platform: 'FACEBOOK',
      handle: 'test-page',
      displayName: 'Test Page',
    }]);

    const response = await createBatch(post('/api/publish-batches', {
      workspaceId,
      contentId,
      targetAccountIds: [accountId],
    }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      batch: { id: batchId, jobs: [{ publication: { viewsCount: 15 } }] },
    });
    expect(transaction.publishJob.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        contentId,
        frozenPayload: expect.objectContaining({ asset: expect.objectContaining({ sizeBytes: '2100000' }) }),
      }),
    });
  });
});
