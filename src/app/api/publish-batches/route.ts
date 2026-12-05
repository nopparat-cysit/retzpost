import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { presentPublishBatch } from '@/modules/publishing/publish-history';
import { jsonWithBigInt } from '@/lib/json-with-bigint';
import { Prisma } from '@prisma/client';
import { getPublishingUser } from '@/modules/publishing/session';
import { isMetaFeedPlatform, metaFeedPayload } from '@/modules/publishing/meta-feed';
import { runScheduledPublishCycle } from '@/modules/scheduler/dispatcher';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const DEFAULT_WORKSPACE_ID = 'dfec755f-256c-4182-813f-a69266c7b6f0';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const workspaceId = searchParams.get('workspaceId') || DEFAULT_WORKSPACE_ID;
    const status = searchParams.get('status');

    const whereClause: Record<string, unknown> = {
      workspaceId,
    };

    if (status && status !== 'ALL') {
      whereClause.aggregateStatus = ['FAILED', 'PARTIALLY_PUBLISHED', 'IN_PROGRESS'].includes(status)
        ? { in: [status, 'PUBLISHED', 'PARTIALLY_PUBLISHED'] }
        : status;
    }

    const batches = await prisma.publishBatch.findMany({
      where: whereClause,
      include: {
        content: {
          include: {
            primaryAsset: true,
          },
        },
        jobs: {
          include: {
            platformAccount: true,
            publication: true,
          },
          orderBy: {
            createdAt: 'asc',
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const presented = batches.map(presentPublishBatch);
    return jsonWithBigInt({ batches: status && status !== 'ALL'
      ? presented.filter((batch) => batch.aggregateStatus === status)
      : presented });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'Failed to fetch publish batches', message }, { status: 500 });
  }
}

const createBatchSchema = z.object({
  workspaceId: z.string().uuid(),
  contentId: z.string().uuid(),
  idempotencyKey: z.string().uuid().default(() => crypto.randomUUID()),
  mode: z.enum(['PUBLISH_NOW', 'SCHEDULED']).default('PUBLISH_NOW'),
  requestedTimezone: z.string().default('Asia/Bangkok'),
  requestedLocalWallTime: z.string().optional(),
  scheduledForUtc: z.string().datetime().nullish(),
  targetPlacements: z.array(z.object({ accountId: z.string().uuid(), format: z.literal('feed') })).min(1).max(6),
  photoAssetIds: z.array(z.string().uuid()).min(1).max(10),
});

const batchDetails = {
  jobs: { include: { platformAccount: true, publication: true } },
} satisfies Prisma.PublishBatchInclude;

export async function POST(req: NextRequest) {
  try {
    const parsed = createBatchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Select Facebook or Instagram Feed and 1 to 10 uploaded photos.' }, { status: 400 });
    }
    const { workspaceId, contentId, idempotencyKey, mode, requestedTimezone, requestedLocalWallTime, scheduledForUtc,
      targetPlacements, photoAssetIds } = parsed.data;

    const user = await getPublishingUser(req, workspaceId);
    if (!user) return NextResponse.json({ error: 'Publishing permission required.' }, { status: 403 });

    const lookup = { workspaceId_idempotencyKey: { workspaceId, idempotencyKey } };
    const existing = await prisma.publishBatch.findUnique({ where: lookup, include: batchDetails });
    if (existing) return jsonWithBigInt({ batch: presentPublishBatch(existing), idempotentReplay: true });

    const isScheduled = mode === 'SCHEDULED';
    const scheduledDate = isScheduled && scheduledForUtc ? new Date(scheduledForUtc) : null;
    if (isScheduled && (!scheduledDate || scheduledDate.getTime() <= Date.now())) {
      return NextResponse.json({ error: 'Choose a future publishing time.' }, { status: 400 });
    }

    const targetAccountIds = Array.from(new Set(targetPlacements.map(({ accountId }) => accountId)));
    const [content, accounts, photos] = await Promise.all([
      prisma.content.findFirst({
        where: { id: contentId, workspaceId },
        select: { workingTitle: true, sharedCaption: true, sharedTags: true },
      }),
      prisma.platformAccount.findMany({
        where: {
          id: { in: targetAccountIds }, workspaceId, isActive: true,
          connection: { workspaceId, status: { in: ['ACTIVE', 'EXPIRING'] } },
        },
        select: { id: true, platform: true },
      }),
      prisma.mediaAsset.findMany({
        where: { id: { in: photoAssetIds }, workspaceId, mimeType: { startsWith: 'image/' }, status: 'READY' },
        select: { id: true, storageKey: true, mimeType: true, sizeBytes: true },
      }),
    ]);
    if (!content) return NextResponse.json({ error: 'Content not found.' }, { status: 404 });
    if (accounts.length !== targetAccountIds.length || accounts.some(({ platform }) => !isMetaFeedPlatform(platform))) {
      return NextResponse.json({ error: 'Choose active Facebook or Instagram Feed destinations.' }, { status: 400 });
    }
    const hasInstagram = accounts.some(({ platform }) => platform === 'INSTAGRAM');
    const photosById = new Map(photos.map((photo) => [photo.id, photo]));
    const imageKeys: string[] = [];
    for (const assetId of photoAssetIds) {
      const photo = photosById.get(assetId);
      if (!photo || !photo.storageKey.startsWith(`workspaces/${workspaceId}/assets/${assetId}/`)) {
        return NextResponse.json({ error: 'Wait for all photos to finish uploading.' }, { status: 400 });
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimeType)) {
        return NextResponse.json({ error: 'Use JPEG, PNG, or WebP photos.' }, { status: 400 });
      }
      const sendsOriginal = photo.mimeType === 'image/jpeg' || (!hasInstagram && photo.mimeType === 'image/png');
      const sizeLimitMb = sendsOriginal ? (hasInstagram ? 8 : 10) : 25;
      if (photo.sizeBytes > BigInt(sizeLimitMb * 1024 * 1024)) {
        return NextResponse.json({ error: `Each photo must be at most ${sizeLimitMb} MB.` }, { status: 400 });
      }
      imageKeys.push(photo.storageKey);
    }

    const tags = z.array(z.string()).safeParse(content.sharedTags);
    const message = [
      content.workingTitle.trim(),
      content.sharedCaption?.trim(),
      tags.success ? tags.data.join(' ') : '',
    ].filter(Boolean).join('\n\n');
    if (hasInstagram && Array.from(message).length > 2200) {
      return NextResponse.json({ error: 'Instagram captions can have up to 2,200 characters.' }, { status: 400 });
    }

    const frozenPayload = metaFeedPayload.parse({
      kind: 'meta-photo-feed',
      imageKeys,
      message,
      resolvedMetadata: { title: content.workingTitle },
    });
    const batch = await prisma.publishBatch.create({
      data: {
        workspaceId,
        contentId,
        requestedByUserId: user.userId,
        idempotencyKey,
        mode,
        requestedTimezone,
        requestedLocalWallTime,
        scheduledForUtc: scheduledDate,
        aggregateStatus: isScheduled ? 'PENDING' : 'IN_PROGRESS',
        jobs: {
          create: accounts.map((account) => ({
            workspaceId,
            contentId,
            platformAccountId: account.id,
            platform: account.platform,
            targetFormat: 'FEED_POST',
            frozenPayload,
            scheduledForUtc: scheduledDate,
            status: isScheduled ? 'SCHEDULED' : 'QUEUED',
          })),
        },
      },
      select: { id: true },
    }).catch(async (error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return prisma.publishBatch.findUniqueOrThrow({ where: lookup, select: { id: true } });
      }
      throw error;
    });

    if (!isScheduled) {
      await runScheduledPublishCycle({ batchId: batch.id }).catch(() => {
        // The saved jobs are still available to the scheduler.
        console.error('[Publish Batch] Immediate execution could not complete', { batchId: batch.id });
      });
    }
    return jsonWithBigInt({ batch: await prisma.publishBatch.findUniqueOrThrow({
      where: { id: batch.id },
      include: batchDetails,
    }) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create publish batch' }, { status: 500 });
  }
}
