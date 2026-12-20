import { metaJobFilter } from '@/modules/publishing/meta-feed';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPublishingUser } from '@/modules/publishing/session';
import { refreshBatchStatus, runScheduledPublishCycle } from '@/modules/scheduler/dispatcher';
import { z } from 'zod';
import { isSimulatedPublication, presentPublishBatch } from '@/modules/publishing/publish-history';
import { jsonWithBigInt } from '@/lib/json-with-bigint';
import { resolveEmergencyDeleteAction } from '@/modules/publishing/platform-capabilities';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const batchId = params.id;

  try {
    const batch = await prisma.publishBatch.findUnique({
      where: { id: batchId },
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
            attempts: {
              orderBy: { attemptNumber: 'desc' },
              take: 3,
            },
          },
        },
      },
    });

    if (!batch) {
      return NextResponse.json({ error: 'Publish batch not found' }, { status: 404 });
    }

    return jsonWithBigInt({ batch: presentPublishBatch(batch) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'Failed to retrieve batch', message }, { status: 500 });
  }
}

/**
 * DELETE: Emergency Revoke
 * Cancels non-published jobs, resolves emergency delete actions (API vs deep links)
 * for already published jobs, updates batch status, and logs an audit event.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const batchId = params.id;

  try {
    const batch = await prisma.publishBatch.findUnique({
      where: { id: batchId },
      include: {
        jobs: {
          include: {
            platformAccount: true,
            publication: true,
          },
        },
      },
    });

    if (!batch) {
      return NextResponse.json({ error: 'Publish batch not found' }, { status: 404 });
    }

    if (!await getPublishingUser(req, batch.workspaceId)) {
      return NextResponse.json({ error: 'Publishing permission required.' }, { status: 403 });
    }

    // 1. Identify jobs that have already been published
    const publishedJobs = batch.jobs.filter(
      (job) => job.status === 'PUBLISHED' && job.publication && !isSimulatedPublication(job.publication)
    );

    // 2. Resolve emergency delete actions for published jobs
    const emergencyActions = publishedJobs.map((job) => {
      const externalPostId = job.publication?.remotePostId || '';
      const handle = job.platformAccount?.handle;
      const resolution = resolveEmergencyDeleteAction(
        job.platformAccount.platform,
        externalPostId,
        handle
      );

      return {
        jobId: job.id,
        platform: job.platformAccount.platform,
        accountHandle: handle,
        externalPostId,
        ...resolution,
      };
    });

    const cancelledJobsCount = await prisma.$transaction(async (tx) => {
        await tx.publishBatch.update({ where: { id: batchId }, data: { updatedAt: new Date() } });
        const cancelled = await tx.publishJob.updateMany({
          where: { batchId, status: { in: ['SCHEDULED', 'QUEUED', 'FAILED_RETRYABLE'] } },
          data: { status: 'CANCELLED' },
        });
        await refreshBatchStatus(tx, batchId);

        // Log audit event with revocation forensics
        await tx.auditEvent.create({
          data: {
            workspaceId: batch.workspaceId,
            action: 'EMERGENCY_API_REVOKE',
            resource: `publish_batch:${batch.id}`,
            details: {
              revokedAt: new Date().toISOString(),
              batchId: batch.id,
              cancelledJobsCount: cancelled.count,
              publishedJobsCount: publishedJobs.length,
              emergencyActions,
              reason: 'Emergency dispatch revocation by operator',
            },
          },
        });
        return cancelled.count;
      },
      { maxWait: 15000, timeout: 30000 }
    );

    return NextResponse.json({
      success: true,
      message: 'Batch successfully revoked',
      cancelledJobsCount,
      publishedJobsCount: publishedJobs.length,
      emergencyActions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'Failed to revoke publish batch', message }, { status: 500 });
  }
}

export const maxDuration = 120;

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const input = z.object({ jobId: z.string().uuid() }).safeParse(await req.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'Select a publish job.' }, { status: 400 });

    const job = await prisma.publishJob.findFirst({
      where: { id: input.data.jobId, batchId: params.id },
      include: { batch: { select: { workspaceId: true, requestedByUserId: true } } },
    });
    if (!job) return NextResponse.json({ error: 'Publish job not found.' }, { status: 404 });
    if (!await getPublishingUser(req, job.batch.workspaceId)) {
      return NextResponse.json({ error: 'Publishing permission required.' }, { status: 403 });
    }
    const reset = await prisma.publishJob.updateMany({
      where: {
        id: job.id, status: 'FAILED_RETRYABLE', attemptCount: { lt: job.maxAttempts },
        batch: { requestedByUserId: { not: null }, aggregateStatus: { not: 'CANCELLED' } },
        ...metaJobFilter,
      },
      data: { status: 'QUEUED', lastErrorCode: null, lastErrorSafeMessage: null },
    });
    if (!reset.count) return NextResponse.json({ error: 'This job cannot be retried.' }, { status: 409 });
    await runScheduledPublishCycle({ batchId: job.batchId });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to retry publish job.' }, { status: 500 });
  }
}
