import { metaJobFilter } from '@/modules/publishing/meta-feed';
import type { BatchAggregateStatus, Platform, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { isMetaFeedPlatform, metaFeedPayload, publishMetaFeed } from '@/modules/publishing/meta-feed';
import { MetaPublishError } from '@/providers/meta/graph';

const eligibleJob: Prisma.PublishJobWhereInput = {
  batch: { requestedByUserId: { not: null }, aggregateStatus: { not: 'CANCELLED' } },
  ...metaJobFilter,
};

const connectionSelect = {
  platform: true,
  workspaceId: true,
  providerAccountId: true,
  isActive: true,
  connection: {
    select: { workspaceId: true, platform: true, status: true, encryptedAccessToken: true },
  },
} satisfies Prisma.PlatformAccountSelect;

export async function refreshBatchStatus(tx: Prisma.TransactionClient, batchId: string) {
  const jobs = await tx.publishJob.findMany({ where: { batchId }, select: { status: true } });
  const statuses = jobs.map(({ status }) => status);
  let aggregateStatus: BatchAggregateStatus;
  if (statuses.every((status) => status === 'PUBLISHED')) aggregateStatus = 'PUBLISHED';
  else if (statuses.every((status) => status === 'SCHEDULED')) aggregateStatus = 'PENDING';
  else if (statuses.some((status) => status === 'SCHEDULED' || status === 'QUEUED' || status === 'PROCESSING')) {
    aggregateStatus = 'IN_PROGRESS';
  } else if (statuses.some((status) => status === 'PUBLISHED')) aggregateStatus = 'PARTIALLY_PUBLISHED';
  else if (statuses.every((status) => status === 'CANCELLED')) aggregateStatus = 'CANCELLED';
  else aggregateStatus = 'FAILED';
  await tx.publishBatch.update({ where: { id: batchId }, data: { aggregateStatus } });
}

type Outcome =
  | { status: 'PUBLISHED'; remotePostId: string; remotePermalink: string }
  | { status: 'FAILED_FINAL' | 'FAILED_RETRYABLE' | 'UNKNOWN_RECONCILE'; code: string; message: string };

function failure(error: unknown, canRetry: boolean): Outcome {
  const code = error instanceof MetaPublishError ? error.code : 'PUBLISH_PREPARATION_FAILED';
  const uncertain = error instanceof MetaPublishError && error.outcomeUncertain;
  const retryable = canRetry && ['META_NETWORK', 'META_MEDIA_PROCESSING_TIMEOUT', 'META_4', 'META_17', 'META_32', 'META_613'].includes(code);
  return {
    status: uncertain ? 'UNKNOWN_RECONCILE' : retryable ? 'FAILED_RETRYABLE' : 'FAILED_FINAL',
    code,
    message: uncertain
      ? 'Meta did not confirm the result. Check the destination before publishing again.'
      : code === 'META_190' || code === 'META_10' || code === 'META_200' || code === 'META_CONNECTION_CONFIGURATION'
        ? 'Check publishing permissions or reconnect the Meta account.'
        : 'The post could not be published. Check the media and the connected account.',
  };
}

async function saveOutcome(
  job: { id: string; batchId: string; workspaceId: string; platformAccountId: string; platform: Platform },
  outcome: Outcome,
) {
  return prisma.$transaction(async (tx) => {
    // Serialize parent status updates when two destinations finish at the same time.
    await tx.publishBatch.update({ where: { id: job.batchId }, data: { updatedAt: new Date() } });
    const settled = await tx.publishJob.updateMany({
      where: { id: job.id, status: 'PROCESSING' },
      data: {
        status: outcome.status,
        lockedUntil: null,
        lastErrorCode: outcome.status === 'PUBLISHED' ? null : outcome.code,
        lastErrorSafeMessage: outcome.status === 'PUBLISHED' ? null : outcome.message,
      },
    });
    if (settled.count === 0) return false;

    if (outcome.status === 'PUBLISHED') {
      await tx.platformPublication.create({
        data: {
          workspaceId: job.workspaceId,
          jobId: job.id,
          platformAccountId: job.platformAccountId,
          platform: job.platform,
          remotePostId: outcome.remotePostId,
          remotePermalink: outcome.remotePermalink,
        },
      });
      const workspace = await tx.workspace.update({
        where: { id: job.workspaceId },
        data: { tokenBalance: { decrement: 1 } },
        select: { tokenBalance: true },
      });
      await tx.tokenTransaction.create({
        data: {
          workspaceId: job.workspaceId,
          actorName: 'System / Publishing Engine',
          actionKey: 'PUBLISH_DISPATCH',
          amount: -1,
          type: 'CONSUMPTION',
          description: 'Published one Meta post',
          balanceAfter: workspace.tokenBalance,
        },
      });
    }
    await refreshBatchStatus(tx, job.batchId);
    return true;
  });
}

export async function runScheduledPublishCycle({ batchId }: { batchId?: string } = {}) {
  const now = new Date();
  const ready: Prisma.PublishJobWhereInput = {
    OR: [{ status: 'QUEUED' }, { status: 'SCHEDULED', scheduledForUtc: { lte: now } }],
  };
  const jobs = await prisma.publishJob.findMany({
    where: {
      ...eligibleJob,
      ...(batchId ? { batchId } : {}),
      OR: [ready, { status: 'PROCESSING', lockedUntil: { lte: now } }],
    },
    take: 6,
    orderBy: [{ scheduledForUtc: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
    include: { platformAccount: { select: connectionSelect } },
  });

  const results = await Promise.allSettled(jobs.map(async (job) => {
    if (job.status === 'PROCESSING') {
      await saveOutcome(job, {
        status: 'UNKNOWN_RECONCILE',
        code: 'PUBLISH_INTERRUPTED',
        message: 'The previous attempt was interrupted. Check the destination before publishing again.',
      });
      return null;
    }

    const claimed = await prisma.publishJob.updateMany({
      where: { id: job.id, ...eligibleJob, ...ready, attemptCount: { lt: job.maxAttempts } },
      data: {
        status: 'PROCESSING',
        attemptCount: { increment: 1 },
        lockedUntil: new Date(now.getTime() + 5 * 60_000),
      },
    });
    if (claimed.count === 0) return null;

    let outcome: Outcome;
    try {
      const account = job.platformAccount;
      const connection = account.connection;
      const payload = metaFeedPayload.safeParse(job.frozenPayload);
      if (
        !payload.success || !isMetaFeedPlatform(job.platform) || job.targetFormat !== (payload.data.kind === 'meta-reel' ? 'VIDEO_REEL' : 'FEED_POST') ||
        account.workspaceId !== job.workspaceId || account.platform !== job.platform || !account.isActive ||
        connection.workspaceId !== job.workspaceId || connection.platform !== job.platform ||
        (connection.status !== 'ACTIVE' && connection.status !== 'EXPIRING')
      ) throw new MetaPublishError('META_CONNECTION_CONFIGURATION');

      const publication = await publishMetaFeed({
        platform: job.platform,
        destinationId: account.providerAccountId,
        ciphertext: connection.encryptedAccessToken,
        payload: payload.data,
      });
      outcome = { status: 'PUBLISHED', ...publication };
    } catch (error) {
      outcome = failure(error, job.attemptCount + 1 < job.maxAttempts);
    }

    const saved = await saveOutcome(job, outcome);
    return saved ? outcome.status : null;
  }));

  const counts = { published: 0, failed: 0, needsReview: 0, persistenceErrors: 0 };
  for (const result of results) {
    if (result.status === 'rejected') counts.persistenceErrors++;
    else if (result.value === 'PUBLISHED') counts.published++;
    else if (result.value === 'FAILED_FINAL' || result.value === 'FAILED_RETRYABLE') counts.failed++;
    else if (result.value === 'UNKNOWN_RECONCILE') counts.needsReview++;
  }
  return counts;
}
