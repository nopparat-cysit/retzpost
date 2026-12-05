'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { getCurrentUser, subscribeToAuthChange } from '@/modules/auth/auth-service';
import { BANGKOK_TIME_ZONE } from '@/modules/scheduler/timezone';
import { 
  Play, 
  ExternalLink, 
  RefreshCw, 
  AlertTriangle, 
  Clock, 
  CheckCircle2, 
  UploadCloud, 
  Filter, 
  Search,
  Download,
  FileSpreadsheet,
  Copy,
  Check,
  X,
  Eye,
  ShieldAlert,
  ArrowRight,
  Lightbulb,
  Sparkles
} from 'lucide-react';
import { Masthead } from '@/components/ui/masthead';
import { useTranslation } from '@/modules/i18n/i18n-context';
import { Sticker } from '@/components/ui/sticker';
import { StatusTag } from '@/components/ui/status-tag';
import { 
  SocialPlatformIcon, 
  SocialMediaLiveButton, 
  FacebookLogo, 
  InstagramLogo, 
  YouTubeLogo, 
  TikTokLogo 
} from '@/components/ui/social-icons';
import { JobStatus } from '@/modules/publishing/state-machine';
import { 
  generateErrorLogCsv, 
  generateAllDispatchesCsv, 
  downloadCsvFile,
  ExportableJob 
} from '@/modules/publishing/export-csv';
import { 
  isMockDataCleared, 
  clearAllMockData, 
  loadSampleMockData, 
  subscribeToMockDataChange 
} from '@/modules/data/mock-data-manager';
import { EditorialEmptyState } from '@/components/ui/editorial-empty-state';

interface QueueJobItem extends ExportableJob {
  id: string;
  batchId?: string;
  platform: 'YOUTUBE' | 'TIKTOK' | 'INSTAGRAM' | 'FACEBOOK';
  format: 'FEED_POST' | 'STORY' | 'VIDEO_REEL';
  handle: string;
  storyTitle: string;
  durationOrFormatText: string;
  status: JobStatus | 'PENDING_REVIEW' | 'NEEDS_REVISION' | 'CANCELLED';
  attemptCount: number;
  maxAttempts: number;
  scheduledOrExecutedAt: string;
  liveUrl?: string;
  legacySchedule?: boolean;
  errorSafeMessage?: string;
  errorCode?: string;
  submittedBy?: string;
  stickyFeedback?: string;
}

const INITIAL_QUEUE_JOBS: QueueJobItem[] = [
  {
    id: 'MP-JOB-1060',
    platform: 'TIKTOK',
    format: 'VIDEO_REEL',
    handle: '@creator_official',
    storyTitle: 'Behind The Scenes: Ultra-Wide Studio Renovation Tour',
    durationOrFormatText: '9:16 Video (00:48)',
    status: 'PENDING_REVIEW',
    attemptCount: 0,
    maxAttempts: 3,
    scheduledOrExecutedAt: 'Today 07:30 PM (Peak)',
    submittedBy: 'Nicha (Content Intern)',
  },
  {
    id: 'MP-JOB-1061',
    platform: 'INSTAGRAM',
    format: 'STORY',
    handle: '@brand.official',
    storyTitle: 'Weekend Open House VIP Registration Promo',
    durationOrFormatText: '24h Story + Link',
    status: 'NEEDS_REVISION',
    attemptCount: 0,
    maxAttempts: 3,
    scheduledOrExecutedAt: 'Tomorrow 12:15 PM',
    submittedBy: 'Pete (Junior Creator)',
    stickyFeedback: 'ภาพสไลด์แรกตัวหนังสือกลืนกับพื้นหลัง โปรดใส่แถบสีทึบหรือขยายขนาดฟอนต์ให้อ่านง่ายบนมือถือ',
  },
  {
    id: 'MP-JOB-1055',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    handle: 'Media Partner Page',
    storyTitle: 'Bangkok Gazette: Studio Suite Showcase',
    durationOrFormatText: 'Photo Album (6)',
    status: 'FAILED_FINAL',
    attemptCount: 4,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 08:30 AM',
    errorCode: 'OAUTH_190_463',
    errorSafeMessage: 'Facebook Graph API OAuthException: Session has expired or user changed password (Code: 190, Subcode: 463). Re-authentication required for Media Partner Page.',
  },
  {
    id: 'MP-JOB-1056',
    platform: 'INSTAGRAM',
    format: 'STORY',
    handle: 'brand.showcase',
    storyTitle: 'Bangkok Gazette: Studio Suite Showcase',
    durationOrFormatText: '24h Story + Link',
    status: 'FAILED_RETRYABLE',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 08:30 AM',
    errorCode: 'META_ASPECT_RATIO_INVALID',
    errorSafeMessage: 'Meta Media Upload API: Invalid aspect ratio for Story sticker. Media was delivered in 1:1 square instead of vertical 9:16.',
  },
  {
    id: 'MP-JOB-1057',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    handle: 'Official Brand Facebook Page',
    storyTitle: 'Bangkok Gazette: Studio Suite Showcase',
    durationOrFormatText: 'Photo Album (6)',
    status: 'PUBLISHED',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 08:30 AM',
    liveUrl: 'https://facebook.com/officialbrand/posts/991283',
  },
  {
    id: 'MP-JOB-1058',
    platform: 'INSTAGRAM',
    format: 'FEED_POST',
    handle: 'brand.official',
    storyTitle: 'Bangkok Gazette: Studio Suite Showcase',
    durationOrFormatText: 'Carousel (6)',
    status: 'PUBLISHED',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 08:30 AM',
    liveUrl: 'https://instagram.com/p/C1StudioDesk',
  },
  {
    id: 'MP-JOB-1053',
    platform: 'INSTAGRAM',
    format: 'FEED_POST',
    handle: '@creator_official',
    storyTitle: 'Omni-Format Publishing: Simultaneous Feed & Story',
    durationOrFormatText: 'Carousel (2 Photos)',
    status: 'PUBLISHED',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 09:00 AM',
    liveUrl: 'https://instagram.com/p/example-carousel',
  },
  {
    id: 'MP-JOB-1054',
    platform: 'INSTAGRAM',
    format: 'STORY',
    handle: '@creator_official',
    storyTitle: 'Omni-Format Publishing: Simultaneous Feed & Story',
    durationOrFormatText: '24h Ephemeral + Link Sticker',
    status: 'PUBLISHED',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 09:00 AM',
    liveUrl: 'https://instagram.com/stories/creator_official',
  },
  {
    id: 'MP-JOB-1049',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    handle: '@CreatorStudioOfficial',
    storyTitle: 'Behind the Scenes: Studio Redesign Tour',
    durationOrFormatText: 'Shorts • 00:58',
    status: 'PUBLISHED',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 09:15 AM',
    liveUrl: 'https://youtu.be/dQw4w9WgXcQ',
  },
  {
    id: 'MP-JOB-1050',
    platform: 'TIKTOK',
    format: 'VIDEO_REEL',
    handle: '@creator_official',
    storyTitle: 'Behind the Scenes: Studio Redesign Tour',
    durationOrFormatText: 'Direct Post • 00:58',
    status: 'FAILED_RETRYABLE',
    attemptCount: 2,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Today 09:16 AM',
    errorCode: 'TIKTOK_RATE_LIMIT_429',
    errorSafeMessage: 'TikTok returned rate limit. Scheduled auto-retry in 5 minutes.',
  },
  {
    id: 'MP-JOB-1051',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    handle: 'Creator Studio Media',
    storyTitle: 'The Modern Creator Ledger: How We Produce 83 Dispatches',
    durationOrFormatText: 'Photo Album (4)',
    status: 'PROCESSING',
    attemptCount: 1,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Just now',
  },
  {
    id: 'MP-JOB-1052',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    handle: '@AlexClips',
    storyTitle: '3 Hooks That Stop the Scroll in 2026',
    durationOrFormatText: 'Shorts • 00:45',
    status: 'SCHEDULED',
    attemptCount: 0,
    maxAttempts: 4,
    scheduledOrExecutedAt: 'Tomorrow 09:00 AM (UTC+7)',
  },
];

export default function PublishingQueuePage() {
  const { t, locale } = useTranslation();
  const [filterTab, setFilterTab] = useState<'ALL' | 'REVIEW' | 'IN_FLIGHT' | 'COMPLETED' | 'FAILED'>('ALL');
  const [isMockCleared, setIsMockCleared] = useState<boolean>(true);
  const [jobs, setJobs] = useState<QueueJobItem[]>([]);
  const [selectedErrorJob, setSelectedErrorJob] = useState<QueueJobItem | null>(null);
  const [selectedReviewJob, setSelectedReviewJob] = useState<QueueJobItem | null>(null);
  const [managerNoteInput, setManagerNoteInput] = useState<string>('');
  const [managerActionNotice, setManagerActionNotice] = useState<string | null>(null);
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const [activeWorkspaceId, setActiveWorkspaceId] = useState('');
  useEffect(() => {
    const requestedWorkspace = new URLSearchParams(window.location.search).get('workspaceId');
    const sync = (user: ReturnType<typeof getCurrentUser>) => {
      setActiveWorkspaceId(requestedWorkspace || user?.activeWorkspaceId || '');
    };
    sync(getCurrentUser());
    return subscribeToAuthChange(sync);
  }, []);

  const fetchBatches = useCallback(async (signal?: AbortSignal) => {
    if (!activeWorkspaceId) return;
    try {
      const res = await fetch(`/api/publish-batches?workspaceId=${encodeURIComponent(activeWorkspaceId)}`, { signal });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.batches)) {
          const mappedJobs: QueueJobItem[] = [];
          for (const batch of data.batches) {
            if (Array.isArray(batch.jobs)) {
              for (const job of batch.jobs) {
                const publishedAt = job.publication?.publishedAt;
                const scheduledAt = job.scheduledForUtc || batch.scheduledForUtc;
                const timeDisplay = publishedAt
                  ? new Date(publishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: BANGKOK_TIME_ZONE })
                  : scheduledAt
                  ? `Scheduled ${new Date(scheduledAt).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: BANGKOK_TIME_ZONE })} ${new Date(scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: BANGKOK_TIME_ZONE })}`
                  : new Date(job.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: BANGKOK_TIME_ZONE });

                mappedJobs.push({
                  id: job.id,
                  batchId: batch.id,
                  platform: job.platform,
                  format: job.targetFormat || 'FEED_POST',
                  handle: job.platformAccount?.handle || job.platform,
                  storyTitle: batch.content?.workingTitle || 'Untitled Story',
                  durationOrFormatText:
                    job.targetFormat === 'VIDEO_REEL'
                      ? 'Reels / Shorts (9:16)'
                      : job.targetFormat === 'STORY'
                      ? '24h Ephemeral Story'
                      : 'Feed Post',
                  status: job.status,
                  attemptCount: job.attemptCount || 0,
                  maxAttempts: job.maxAttempts || 4,
                  scheduledOrExecutedAt: timeDisplay,
                  liveUrl: batch.requestedByUserId ? job.publication?.remotePermalink : undefined,
                  legacySchedule: !batch.requestedByUserId,
                  errorCode: job.lastErrorCode || undefined,
                  errorSafeMessage: job.lastErrorCode === 'LEGACY_SIMULATION'
                    ? t('queue.legacySchedule')
                    : job.lastErrorSafeMessage || undefined,
                  submittedBy: 'Studio Member',
                });
              }
            }
          }
          setJobs(mappedJobs);
        }
      }
    } catch (err) {
      if (!signal?.aborted) console.error('Failed to fetch publish batches:', err);
    }
  }, [activeWorkspaceId, t]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchBatches(controller.signal);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void fetchBatches(controller.signal);
    }, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [fetchBatches]);

  const handleRetry = async (jobId: string, batchId?: string) => {
    if (!batchId) return;
    const response = await fetch(`/api/publish-batches/${batchId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId }),
    }).catch(() => null);
    if (!response?.ok) {
      const error = await response?.json().catch(() => null);
      alert(error?.error || t('queue.statusFailed'));
    }
    await fetchBatches();
  };

  const handleRetryAllFailed = async () => {
    for (const job of jobs) {
      if (job.status === 'FAILED_RETRYABLE' && !job.legacySchedule) await handleRetry(job.id, job.batchId);
    }
  };

  const handleEmergencyRevoke = async (batchId: string) => {
    if (
      !confirm(
        locale === 'th'
          ? 'คุณแน่ใจหรือไม่ว่าต้องการยกเลิกการเผยแพร่คิวนี้ทันที?'
          : 'Are you sure you want to emergency revoke this publish batch?'
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/publish-batches/${batchId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await fetchBatches();
        setManagerActionNotice(
          locale === 'th'
            ? '✓ ดำเนินการระงับคิวเผยแพร่ด่วนเรียบร้อยแล้ว'
            : '✓ Emergency Revoke successfully executed for batch'
        );
        setTimeout(() => setManagerActionNotice(null), 4000);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`Error: ${err.message || err.error || 'Failed to revoke batch'}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(`Error: ${msg}`);
    }
  };

  const handleApproveJob = (jobId: string) => {
    const target = jobs.find((j) => j.id === jobId);
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status: 'SCHEDULED', stickyFeedback: undefined } : j))
    );
    setSelectedReviewJob(null);
    setManagerActionNotice(`✓ อนุมัติโพสต์ "${target?.storyTitle || jobId}" และจัดคิวเผยแพร่เรียบร้อยแล้ว`);
    setTimeout(() => setManagerActionNotice(null), 4000);
  };

  const handleRequestChanges = (jobId: string) => {
    const target = jobs.find((j) => j.id === jobId);
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status: 'NEEDS_REVISION', stickyFeedback: managerNoteInput } : j))
    );
    setSelectedReviewJob(null);
    setManagerActionNotice(`↩ ส่งโพสต์ "${target?.storyTitle || jobId}" กลับให้ครีเอเตอร์แก้ไขพร้อมแนบโน้ตแล้ว`);
    setTimeout(() => setManagerActionNotice(null), 4000);
  };

  const reviewCount = jobs.filter((j) => ['PENDING_REVIEW', 'NEEDS_REVISION'].includes(j.status)).length;
  const failedJobsCount = jobs.filter((j) =>
    ['FAILED_RETRYABLE', 'FAILED_FINAL', 'UNKNOWN_RECONCILE', 'REVOKED'].includes(j.status) || Boolean(j.errorSafeMessage)
  ).length;

  const inFlightCount = jobs.filter((j) => ['QUEUED', 'UPLOADING', 'PROCESSING', 'SCHEDULED'].includes(j.status)).length;
  const completedCount = jobs.filter((j) => ['PUBLISHED', 'SENT_TO_INBOX'].includes(j.status)).length;

  const filteredJobs = jobs.filter((j) => {
    if (filterTab === 'REVIEW') return ['PENDING_REVIEW', 'NEEDS_REVISION'].includes(j.status);
    if (filterTab === 'IN_FLIGHT') return ['QUEUED', 'UPLOADING', 'PROCESSING', 'SCHEDULED'].includes(j.status);
    if (filterTab === 'COMPLETED') return ['PUBLISHED', 'SENT_TO_INBOX'].includes(j.status);
    if (filterTab === 'FAILED') return ['FAILED_RETRYABLE', 'FAILED_FINAL', 'UNKNOWN_RECONCILE', 'REVOKED'].includes(j.status);
    return true;
  });

  const handleExportErrorCsv = () => {
    const csvContent = generateErrorLogCsv(jobs);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `RetzPost_Error_Log_${dateStr}.csv`;
    downloadCsvFile(csvContent, filename);
    setDownloadNotice(`Exported ${failedJobsCount} error records to ${filename}`);
    setTimeout(() => setDownloadNotice(null), 4000);
  };

  const handleExportAllCsv = () => {
    const csvContent = generateAllDispatchesCsv(jobs);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `RetzPost_All_Dispatches_${dateStr}.csv`;
    downloadCsvFile(csvContent, filename);
    setDownloadNotice(`Exported all ${jobs.length} dispatch jobs to ${filename}`);
    setTimeout(() => setDownloadNotice(null), 4000);
  };

  const handleCopyErrorDetails = (job: QueueJobItem) => {
    const text = `[RetzPost Dispatch Error Diagnostic]\nJob ID: ${job.id}\nPlatform: ${job.platform} (${job.format})\nHandle: ${job.handle}\nTitle: ${job.storyTitle}\nStatus: ${job.status}\nError Code: ${job.errorCode || 'N/A'}\nMessage: ${job.errorSafeMessage}\nAttempts: ${job.attemptCount}/${job.maxAttempts}\nTimestamp: ${job.scheduledOrExecutedAt}`;
    navigator.clipboard.writeText(text);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <Masthead
        folio={locale === 'th' ? 'สายพานคิวเผยแพร่ / ศูนย์ตรวจจับสถานะ' : 'OPERATIONAL QUEUE / TELEMETRY DESK'}
        editionDate={locale === 'th' ? 'ฟีดงานส่งออกสด' : 'DISPATCH FEED'}
        title={t('queue.pageTitle')}
        subtitle={t('queue.pageSubtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isMockCleared && failedJobsCount > 0 && (
              <button
                onClick={handleExportErrorCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-accent-terracotta/10 hover:bg-accent-terracotta/20 text-accent-terracotta border border-accent-terracotta/30 text-xs font-sans font-medium rounded-editorial transition-colors shadow-2xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Error Log (CSV)</span>
                <span className="w-4 h-4 rounded-full bg-accent-terracotta text-white flex items-center justify-center text-[9px] font-bold">
                  {failedJobsCount}
                </span>
              </button>
            )}
            <button
              onClick={handleExportAllCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-paper-subtle hover:bg-paper-canvas text-ink-primary border border-border-rule text-xs font-sans font-medium rounded-editorial transition-colors shadow-2xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-ink-secondary" />
              <span>Export All Jobs</span>
            </button>
          </div>
        }
      />

      {/* MANAGER ACTION NOTICE */}
      {managerActionNotice && (
        <div className="bg-brand-indigo/10 border border-brand-indigo/30 text-brand-indigo px-4 py-2.5 rounded-editorial flex items-center justify-between text-xs font-mono animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-brand-indigo" />
            <span>{managerActionNotice}</span>
          </div>
          <button onClick={() => setManagerActionNotice(null)} className="hover:opacity-75 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* DOWNLOAD TOAST / NOTIFICATION */}
      {downloadNotice && (
        <div className="bg-semantic-success/10 border border-semantic-success/30 text-semantic-success px-4 py-2.5 rounded-editorial flex items-center justify-between text-xs font-mono animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{downloadNotice}</span>
          </div>
          <button onClick={() => setDownloadNotice(null)} className="hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* OPERATIONAL ATTENTION BANNER */}
      {!isMockCleared && failedJobsCount > 0 && (
        <div className="bg-paper-raised border-l-4 border-accent-terracotta p-4 rounded-card border-r border-t border-b border-border-rule shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-accent-terracotta/10 text-accent-terracotta flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-serif font-medium text-sm text-ink-primary">
                  {failedJobsCount} Dispatches Require Operational Attention
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-accent-terracotta/15 text-accent-terracotta font-semibold">
                  Action Required
                </span>
              </div>
              <p className="text-xs text-ink-secondary mt-0.5 font-sans leading-relaxed">
                Token revokation on Facebook (<span className="font-mono text-ink-primary font-medium">Media Partner FB</span>) & aspect ratio mismatch on Instagram Story (<span className="font-mono text-ink-primary font-medium">brand.showcase</span>).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            <button
              onClick={handleExportErrorCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-paper-canvas hover:bg-paper-subtle text-accent-terracotta border border-accent-terracotta/40 rounded-editorial text-xs font-mono font-medium transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Error CSV</span>
            </button>
            <button
              onClick={handleRetryAllFailed}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-accent-terracotta text-white hover:bg-accent-terracotta/90 rounded-editorial text-xs font-mono font-semibold transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry All Failed</span>
            </button>
          </div>
        </div>
      )}

      {/* FILTER TABS & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border-rule text-xs">
        <div className="flex items-center gap-1 bg-paper-subtle p-1 rounded-editorial border border-border-rule overflow-x-auto">
          {[
            { id: 'ALL', label: 'All Jobs', count: jobs.length },
            { id: 'REVIEW', label: 'Needs Review', count: reviewCount },
            { id: 'IN_FLIGHT', label: 'In-Flight', count: inFlightCount },
            { id: 'COMPLETED', label: 'Completed', count: completedCount },
            { id: 'FAILED', label: 'Failed / Needs Attention', count: failedJobsCount },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono font-medium transition-colors shrink-0 cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-paper-canvas text-brand-indigo shadow-xs font-semibold'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] ${
                  filterTab === tab.id
                    ? tab.id === 'FAILED'
                      ? 'bg-accent-terracotta text-white'
                      : tab.id === 'REVIEW'
                      ? 'bg-accent-terracotta text-white'
                      : 'bg-brand-indigo text-white'
                    : 'bg-border-rule text-ink-secondary'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-ink-secondary">
          <span>Showing {filteredJobs.length} of {jobs.length} Monitored Dispatches</span>
        </div>
      </div>

      {/* QUEUE TABLE */}
      <div className="bg-paper-raised border border-border-rule rounded-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs table-auto">
            <thead className="bg-paper-subtle border-b border-border-rule font-mono text-[10px] text-ink-secondary uppercase">
              <tr>
                <th className="py-3 px-4 w-[110px]">Job ID</th>
                <th className="py-3 px-4 w-[220px]">Destination & Format</th>
                <th className="py-3 px-4 min-w-[220px]">Payload Story</th>
                <th className="py-3 px-4 w-[240px]">Status & Diagnostics</th>
                <th className="py-3 px-4 w-[90px] text-center">Attempts</th>
                <th className="py-3 px-4 w-[200px] text-right">Result & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-rule">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8">
                    <EditorialEmptyState
                      stickerName="approved-seal"
                      badgeText="Publishing Queue • Active Workspace"
                      title={locale === 'th' ? 'คิวการส่งโพสต์ว่างเปล่า' : 'Publishing Queue is Empty'}
                      description={locale === 'th' ? 'ไม่มีรายการงานค้างท่อ ทุกชิ้นงานได้รับการประมวลผลและส่งขึ้นแพลตฟอร์มปลายทางเรียบร้อยแล้ว หรือยังไม่มีการจัดคิวใหม่' : 'No jobs in queue. All dispatches have been processed and published or no new queue has been scheduled.'}
                      tipText={locale === 'th' ? 'คุณสามารถสร้างโพสต์และตั้งเวลาเผยแพร่ล่วงหน้าได้จากหน้า Universal Composer ชิ้นงานจะมาจัดเรียงในคิวนี้โดยอัตโนมัติ' : 'Create new posts or schedule dispatches from Universal Composer to see live jobs here.'}
                      actionLabel={locale === 'th' ? 'สร้างโพสต์ใหม่' : 'Create New Post'}
                      actionHref="/create"
                    />
                  </td>
                </tr>
              ) : (
                filteredJobs.map((job) => {
                  let badgeBg = 'bg-brand-indigo';
                  let badgeText = 'Feed';
                  if (job.format === 'STORY') {
                    badgeBg = 'bg-accent-terracotta';
                    badgeText = '24h Story';
                  } else if (job.format === 'VIDEO_REEL') {
                    badgeBg = 'bg-semantic-info';
                    badgeText = 'Reel/Shorts';
                  }

                  const isFailed = ['FAILED_RETRYABLE', 'FAILED_FINAL', 'UNKNOWN_RECONCILE', 'REVOKED'].includes(job.status);

                  return (
                    <tr 
                      key={job.id} 
                      className={`hover:bg-paper-subtle/50 transition-colors ${isFailed ? 'bg-accent-terracotta/[0.02]' : ''}`}
                    >
                      {/* Job ID */}
                      <td className="py-3.5 px-4 font-mono font-medium text-ink-secondary text-[11px] align-top">
                        <span>{job.id}</span>
                        {job.errorCode && (
                          <span className="block text-[9px] text-accent-terracotta font-mono mt-0.5">
                            {job.errorCode}
                          </span>
                        )}
                      </td>

                      {/* Destination & Format */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-start gap-2.5">
                          <SocialPlatformIcon platform={job.platform} format={job.format} size={24} className="mt-0.5 shrink-0" />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-ink-primary text-xs truncate max-w-[150px] font-semibold">
                                {job.handle}
                              </span>
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono text-white font-medium ${badgeBg}`}>
                                {badgeText}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-ink-secondary block mt-0.5">
                              {job.durationOrFormatText}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Master Story Title */}
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-serif font-medium text-ink-primary text-xs truncate">
                          {job.storyTitle}
                        </p>
                        <span className="text-[10px] font-mono text-ink-secondary block mt-0.5">
                          {job.scheduledOrExecutedAt}
                        </span>
                        {job.stickyFeedback && (
                          <div className="mt-2 p-2.5 bg-[#FFFDE7] border border-[#FBC02D]/70 rounded-editorial text-[10px] text-[#4A4000] font-sans flex items-start gap-1.5 shadow-2xs">
                            <Sticker name="sticky-pushpin" size="xs" inline className="shrink-0 mt-0.5" />
                            <span className="leading-relaxed"><strong>โน้ตแก้ไข:</strong> {job.stickyFeedback}</span>
                          </div>
                        )}
                      </td>

                      {/* Status & Error Diagnostics */}
                      <td className="py-3.5 px-4 align-top">
                        <StatusTag status={job.status} />
                        {job.errorSafeMessage && (
                          <div className="mt-1.5 p-2 bg-paper-canvas border border-accent-terracotta/20 rounded text-[10px] text-ink-primary leading-tight font-sans">
                            <p className="text-accent-terracotta font-medium line-clamp-2">
                              {job.errorSafeMessage}
                            </p>
                            <button
                              onClick={() => setSelectedErrorJob(job)}
                              className="inline-flex items-center gap-1 mt-1 font-mono text-[9px] text-brand-indigo hover:underline font-semibold cursor-pointer"
                            >
                              <Eye className="w-2.5 h-2.5" />
                              <span>Inspect Details</span>
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Attempts */}
                      <td className="py-3.5 px-4 font-mono text-ink-secondary text-xs align-top text-center">
                        {job.attemptCount} / {job.maxAttempts}
                      </td>

                      {/* Actions / Live Links */}
                      <td className="py-3.5 px-4 text-right align-top w-[200px]">
                        {(job.status === 'PENDING_REVIEW' || job.status === 'NEEDS_REVISION') && (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              onClick={() => {
                                setSelectedReviewJob(job);
                                setManagerNoteInput(job.stickyFeedback || '');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold bg-brand-indigo hover:bg-brand-indigo-hover text-white rounded-editorial transition-all shadow-2xs cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>ตรวจงาน</span>
                            </button>
                            {job.submittedBy && (
                              <span className="text-[9px] font-mono text-ink-secondary whitespace-nowrap">
                                By {job.submittedBy}
                              </span>
                            )}
                          </div>
                        )}

                        {job.status === 'PUBLISHED' && job.liveUrl && (
                          <div className="flex flex-col items-end gap-1">
                            <a
                              href={job.liveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold text-brand-indigo hover:text-white hover:bg-brand-indigo bg-paper-canvas border border-brand-indigo/30 rounded-editorial transition-all shadow-2xs group cursor-pointer whitespace-nowrap"
                              title={`เปิดดูโพสต์จริงบน ${job.platform}`}
                            >
                              <SocialPlatformIcon platform={job.platform} format={job.format} size={15} />
                              <span>ดูบน {job.platform === 'FACEBOOK' ? 'Facebook' : job.platform === 'INSTAGRAM' ? 'Instagram' : job.platform === 'YOUTUBE' ? 'YouTube' : 'TikTok'}</span>
                              <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                            </a>
                            <span className="text-[9px] font-mono text-semantic-success flex items-center gap-1 font-medium whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-semantic-success" />
                              <span>Live on Web</span>
                            </span>
                          </div>
                        )}

                        {job.status === 'FAILED_RETRYABLE' && !job.legacySchedule && (
                          <button
                            onClick={() => handleRetry(job.id, job.batchId)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-medium text-accent-terracotta hover:bg-accent-terracotta/10 rounded border border-accent-terracotta/30 transition-colors shadow-2xs cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}

                        {job.status === 'UNKNOWN_RECONCILE' && (
                          <span className="text-xs font-sans text-accent-terracotta">{t('queue.reviewOutcome')}</span>
                        )}

                        {job.status === 'FAILED_FINAL' && (
                          <button
                            onClick={() => setSelectedErrorJob(job)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-medium text-ink-secondary hover:text-ink-primary hover:bg-paper-subtle rounded border border-border-rule transition-colors cursor-pointer"
                          >
                            <AlertTriangle className="w-3 h-3 text-accent-terracotta" />
                            <span>Remediate</span>
                          </button>
                        )}

                        {job.status === 'SCHEDULED' && (
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-mono text-ink-secondary text-[11px]">
                              {job.legacySchedule ? t('queue.legacySchedule') : t('queue.statusScheduled')}
                            </span>
                            {job.batchId && (
                              <button
                                onClick={() => handleEmergencyRevoke(job.batchId!)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono text-accent-terracotta hover:bg-accent-terracotta/10 rounded border border-accent-terracotta/30 transition-colors cursor-pointer"
                                title="Emergency Revoke Batch"
                              >
                                <ShieldAlert className="w-3 h-3" />
                                <span>{locale === 'th' ? 'ยกเลิกด่วน' : 'Revoke'}</span>
                              </button>
                            )}
                          </div>
                        )}

                        {job.status === 'CANCELLED' && (
                          <span className="font-mono text-accent-terracotta text-[11px] font-semibold">
                            {locale === 'th' ? 'ยกเลิกแล้ว' : 'Cancelled'}
                          </span>
                        )}

                        {job.status === 'PROCESSING' && (
                          <span className="inline-flex items-center gap-1 font-mono text-semantic-info text-[11px]">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Streaming</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ERROR DIAGNOSTIC MODAL */}
      {selectedErrorJob && (
        <div className="fixed inset-0 z-50 bg-ink-primary/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-paper-raised border border-border-rule rounded-card max-w-lg w-full p-6 shadow-xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-border-rule">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-accent-terracotta/10 text-accent-terracotta flex items-center justify-center font-bold text-xs">
                  !
                </div>
                <div>
                  <h3 className="font-serif font-medium text-base text-ink-primary">
                    Dispatch Fault Inspector
                  </h3>
                  <span className="text-[10px] font-mono text-ink-secondary block">
                    {selectedErrorJob.id} • {selectedErrorJob.platform} ({selectedErrorJob.format})
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedErrorJob(null)}
                className="p-1 rounded text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[10px] font-mono uppercase text-ink-secondary block">
                  Account Destination
                </span>
                <p className="font-mono font-semibold text-ink-primary mt-0.5">
                  {selectedErrorJob.handle}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-mono uppercase text-ink-secondary block">
                  Post Story Title
                </span>
                <p className="font-serif text-ink-primary mt-0.5">
                  {selectedErrorJob.storyTitle}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-mono uppercase text-ink-secondary block">
                  Raw API Error & Diagnostics
                </span>
                <div className="mt-1 p-3 bg-paper-canvas border border-accent-terracotta/30 rounded-editorial font-mono text-[11px] text-accent-terracotta whitespace-pre-wrap break-all leading-relaxed">
                  {selectedErrorJob.errorSafeMessage}
                </div>
              </div>

              <div className="p-3 bg-paper-subtle border border-border-rule rounded-editorial text-[11px] space-y-1">
                <span className="font-mono uppercase font-bold text-ink-primary text-[10px] flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5 text-accent-warm inline" />
                  <span>Recommended Remediation</span>
                </span>
                <p className="text-ink-secondary font-sans leading-relaxed">
                  {selectedErrorJob.errorSafeMessage?.includes('OAuth')
                    ? 'Go to Accounts Settings (/accounts) and click "Re-connect Meta Account" to refresh the access token with full page permissions.'
                    : selectedErrorJob.errorSafeMessage?.includes('aspect ratio')
                    ? 'Re-render or upload a vertical 9:16 asset (1080x1920) before republishing to Instagram Stories.'
                    : 'Check rate limit quotas or platform API status.'}
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-2 flex items-center justify-between gap-2 border-t border-border-rule">
              <button
                onClick={() => handleCopyErrorDetails(selectedErrorJob)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-paper-subtle hover:bg-paper-canvas text-ink-primary border border-border-rule rounded-editorial text-xs font-mono font-medium transition-colors cursor-pointer"
              >
                {copiedNotification ? <Check className="w-3.5 h-3.5 text-semantic-success" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedNotification ? 'Copied Diagnostic!' : 'Copy for IT / Developer'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedErrorJob(null)}
                  className="px-3 py-1.5 text-ink-secondary hover:text-ink-primary text-xs font-mono cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    handleRetry(selectedErrorJob.id);
                    setSelectedErrorJob(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-brand-indigo hover:bg-brand-indigo-hover text-white rounded-editorial text-xs font-mono font-semibold transition-colors shadow-2xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Dispatch</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANAGER APPROVAL & STICKY FEEDBACK MODAL */}
      {selectedReviewJob && (
        <div 
          onClick={() => setSelectedReviewJob(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-paper-canvas border border-border-rule rounded-card p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-border-rule">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-brand-indigo/10 text-brand-indigo flex items-center justify-center font-bold">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif font-medium text-base text-ink-primary">
                    Manager Review & Approval Desk
                  </h3>
                  <span className="text-[10px] font-mono text-ink-secondary block">
                    {selectedReviewJob.id} • {selectedReviewJob.platform} ({selectedReviewJob.format})
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedReviewJob(null)}
                className="p-1 rounded text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Post Specs */}
            <div className="p-3.5 bg-paper-subtle border border-border-rule rounded-editorial space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-ink-secondary">
                  Account Destination
                </span>
                <StatusTag status={selectedReviewJob.status} />
              </div>
              <p className="font-mono font-bold text-ink-primary">
                {selectedReviewJob.handle}
              </p>

              <div>
                <span className="text-[10px] font-mono uppercase text-ink-secondary block mt-1">
                  Story Title
                </span>
                <p className="font-serif text-sm font-semibold text-ink-primary">
                  {selectedReviewJob.storyTitle}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border-rule/60 text-[11px] font-mono">
                <div>
                  <span className="text-ink-secondary block text-[10px]">Submitted By</span>
                  <span className="font-semibold text-ink-primary">
                    {selectedReviewJob.submittedBy || 'Team Contributor'}
                  </span>
                </div>
                <div>
                  <span className="text-ink-secondary block text-[10px]">Target Time</span>
                  <span className="font-semibold text-ink-primary">
                    {selectedReviewJob.scheduledOrExecutedAt}
                  </span>
                </div>
              </div>
            </div>

            {/* Sticky Feedback Note (Yellow Post-It Memo) */}
            <div className="p-4 bg-[#FFF9C4] border border-[#FBC02D] rounded-editorial shadow-xs text-xs space-y-2 text-[#4A4A20]">
              <div className="flex items-center justify-between font-mono font-bold text-[11px] uppercase tracking-wider text-[#F57F17]">
                <span className="flex items-center gap-1.5">
                  <Sticker name="sticky-pushpin" size="xs" inline />
                  <span>Sticky Feedback Memo (ข้อเสนอแนะสั่งแก้ไข)</span>
                </span>
                <span className="text-[9px] font-normal lowercase opacity-80">
                  ทีมครีเอเตอร์จะเห็นโน้ตนี้ทันที
                </span>
              </div>
              <textarea
                rows={3}
                value={managerNoteInput}
                onChange={(e) => setManagerNoteInput(e.target.value)}
                placeholder="พิมพ์ข้อเสนอแนะ เช่น โปรดปรับขนาดตัวหนังสือในรูป หรือเพิ่มแฮชแท็กแคมเปญ..."
                className="w-full p-2.5 bg-white/80 border border-[#FBC02D]/60 rounded font-sans text-xs text-ink-primary placeholder:text-ink-muted/80 focus:outline-none focus:border-[#F57F17] focus:bg-white"
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-border-rule flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedReviewJob(null)}
                className="px-4 py-2 border border-border-rule rounded-editorial text-xs font-mono text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                ยกเลิก
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRequestChanges(selectedReviewJob.id)}
                  className="px-4 py-2 bg-paper-canvas hover:bg-semantic-warning/10 text-semantic-warning border border-semantic-warning/40 rounded-editorial text-xs font-mono font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Sticker name="needs-revision-stamp" size="xs" inline />
                  <span>ส่งกลับแก้ไข</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleApproveJob(selectedReviewJob.id)}
                  className="px-5 py-2 bg-semantic-success hover:bg-semantic-success/90 text-white rounded-editorial text-xs font-mono font-semibold transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Sticker name="approved-seal" size="xs" inline />
                  <span>อนุมัติ & จัดคิว</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
