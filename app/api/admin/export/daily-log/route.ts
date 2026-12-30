import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getDailyLog } from '@/app/actions/daily-log';
import { buildDailyLogCsv, isValidIsoDate } from '@/lib/daily-log';
import { todayIst } from '@/lib/tally/dates';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.app_metadata?.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const rawDate = request.nextUrl.searchParams.get('date');
  const date = isValidIsoDate(rawDate) ? rawDate : todayIst();

  try {
    const log = await getDailyLog(date, 'all');
    const csv = buildDailyLogCsv(log.entries);

    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="daily-log-${date}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    return new Response(
      `Export failed: ${err instanceof Error ? err.message : 'unknown'}`,
      { status: 500 }
    );
  }
}
