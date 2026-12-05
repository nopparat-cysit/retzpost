import { NextRequest, NextResponse } from 'next/server';
import { runScheduledPublishCycle } from '@/modules/scheduler/dispatcher';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || req.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: 'Invalid cron authorization' }, { status: 401 });
  }

  try {
    const result = await runScheduledPublishCycle();
    return NextResponse.json(
      { success: result.persistenceErrors === 0, ...result },
      { status: result.persistenceErrors ? 500 : 200 },
    );
  } catch {
    console.error('[Cron Publish] Failed to run scheduled cycle');
    return NextResponse.json({ success: false, error: 'Scheduled publishing unavailable' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
