import type { BatchAggregateStatus, JobStatus, PlatformPublication } from '@prisma/client';

type Publication = Pick<PlatformPublication, 'remotePostId' | 'remotePermalink'>;

export const LEGACY_SIMULATION = 'LEGACY_SIMULATION';

export function isSimulatedPublication(publication: Publication | null | undefined) {
  if (!publication) return false;
  // Both forms were emitted by the retired dispatcher without a provider request.
  return /^(facebook|instagram|youtube|tiktok)_post_\d+_[a-z0-9]+$/i.test(publication.remotePostId) ||
    (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(publication.remotePostId) &&
      /^https:\/\/(facebook|instagram|youtube|tiktok)\.com\/[^/]*\/status\/\d+$/i.test(publication.remotePermalink));
}

export function presentPublishBatch<Batch extends {
  aggregateStatus: BatchAggregateStatus;
  jobs: { status: JobStatus; publication: Publication | null }[];
}>(
  batch: Batch,
) {
  let simulated = false;
  const jobs = batch.jobs.map((job) => {
    if (!isSimulatedPublication(job.publication)) return job;
    simulated = true;
    return {
      ...job,
      status: 'FAILED_FINAL' satisfies JobStatus,
      publication: null,
      lastErrorCode: LEGACY_SIMULATION,
      lastErrorSafeMessage: 'Legacy simulation. Create a new post to publish to the destination.',
    };
  });

  if (!simulated) return batch;

  const aggregateStatus: BatchAggregateStatus = jobs.some((job) =>
    ['SCHEDULED', 'QUEUED', 'UPLOADING', 'PROCESSING', 'FAILED_RETRYABLE', 'UNKNOWN_RECONCILE'].includes(job.status))
    ? 'IN_PROGRESS'
    : jobs.some((job) => job.status === 'PUBLISHED') ? 'PARTIALLY_PUBLISHED' : 'FAILED';

  return { ...batch, aggregateStatus, jobs };
}
