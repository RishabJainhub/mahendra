import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { getDailyLog } from '@/app/actions/daily-log';
import {
  LOG_CATEGORY_OPTIONS,
  formatIstDateLabel,
  formatIstTime,
  shiftIsoDate,
  type ActionTone,
  type LogCategory,
} from '@/lib/daily-log';
import { formatINR } from '@/lib/pricing';
import { PageHeader, PageShell } from '@/components/layout/page-header';
import { EmptyState } from '@/components/layout/empty-state';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { BillStatusBadge } from '@/components/bills/bill-status-badge';
import { cn } from '@/lib/utils';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileDown,
  Filter,
  Printer,
  Receipt,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

type Props = {
  searchParams: Promise<{ date?: string; category?: string }>;
};

const TONE_CLASSES: Record<ActionTone, string> = {
  default: 'border-primary/20 bg-primary/10 text-primary',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  destructive: 'border-destructive/25 bg-destructive/10 text-destructive',
  muted: 'border-border bg-muted text-muted-foreground',
};

function logHref(date: string, category: LogCategory): string {
  const q = new URLSearchParams();
  q.set('date', date);
  if (category !== 'all') q.set('category', category);
  return `/admin/log?${q.toString()}`;
}

export default async function AdminDailyLogPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const log = await getDailyLog(params.date, params.category);

  const prevDate = shiftIsoDate(log.date, -1);
  const nextDate = shiftIsoDate(log.date, 1);
  const isToday = log.date === log.today;
  const dateLabel = formatIstDateLabel(log.date);

  return (
    <PageShell>
      <PageHeader
        title="Daily log"
        description={`${dateLabel} (IST) — bills received, stickers printed, and every account action.`}
      >
        <ButtonLink
          href={`/api/admin/export/daily-log?date=${encodeURIComponent(log.date)}`}
          variant="outline"
          prefetch={false}
        >
          <FileDown className="mr-1.5 h-4 w-4" />
          Download CSV
        </ButtonLink>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={logHref(prevDate, log.category)} variant="outline" size="sm">
            <ChevronLeft className="mr-1 h-4 w-4" />
            Prev day
          </ButtonLink>
          {!isToday && (
            <ButtonLink href={logHref(log.today, log.category)} variant="outline" size="sm">
              Today
            </ButtonLink>
          )}
          <ButtonLink
            href={logHref(nextDate, log.category)}
            variant="outline"
            size="sm"
            aria-disabled={log.date >= log.today}
            className={log.date >= log.today ? 'pointer-events-none opacity-50' : undefined}
          >
            Next day
            <ChevronRight className="ml-1 h-4 w-4" />
          </ButtonLink>
        </div>

        <form method="get" action="/admin/log" className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label htmlFor="date" className="block text-xs font-medium text-muted-foreground">
              Date
            </label>
            <Input id="date" type="date" name="date" defaultValue={log.date} max={log.today} className="w-40" />
          </div>
          <div className="space-y-1">
            <label htmlFor="category" className="block text-xs font-medium text-muted-foreground">
              Activity
            </label>
            <Select id="category" name="category" defaultValue={log.category} className="w-44">
              {LOG_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit">
            <Filter className="mr-1.5 h-4 w-4" />
            View
          </Button>
        </form>
      </div>

      <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Receipt className="h-4 w-4" />
              Bills added
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{log.summary.billsAdded}</div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {formatINR(log.summary.billsValue)} value
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Printer className="h-4 w-4" />
              Print actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{log.summary.printEvents}</div>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {log.summary.uniqueBillsPrinted} bill{log.summary.uniqueBillsPrinted === 1 ? '' : 's'} printed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Activity className="h-4 w-4" />
              Total events
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{log.summary.totalEvents}</div>
            <p className="mt-1 text-xs text-muted-foreground">Recorded on {log.date}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Clock className="h-4 w-4" />
              Pending unprinted
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className={cn(
                'text-2xl font-bold tabular-nums',
                log.summary.pendingUnprinted > 0 ? 'text-amber-700' : 'text-emerald-700'
              )}
            >
              {log.summary.pendingUnprinted}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {log.summary.pendingUnprinted > 0
                ? 'Still waiting to be printed'
                : 'All bills from this day printed'}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-8">
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4 text-muted-foreground" />
            Bills added ({log.bills.length})
          </CardTitle>
          <CardDescription>Bills imported or entered on {dateLabel}.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {log.bills.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">No bills were added on this day.</p>
          ) : (
            <div className="overflow-x-auto border-t">
              <Table>
                <THead>
                  <TR>
                    <TH>Time (IST)</TH>
                    <TH>Bill #</TH>
                    <TH>Bill date</TH>
                    <TH>Supplier</TH>
                    <TH align="right">Total</TH>
                    <TH>Status</TH>
                  </TR>
                </THead>
                <TBody>
                  {log.bills.map((bill) => (
                    <TR key={bill.id}>
                      <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                        {formatIstTime(bill.createdAt)}
                      </TD>
                      <TD>
                        <Link href={`/admin/bills/${bill.id}`} className="font-medium text-primary hover:underline">
                          {bill.billNumber}
                        </Link>
                      </TD>
                      <TD className="whitespace-nowrap text-muted-foreground">{bill.billDate}</TD>
                      <TD>{bill.supplierName}</TD>
                      <TD align="right" className="tabular-nums">
                        {formatINR(bill.totalAmount)}
                      </TD>
                      <TD>
                        <BillStatusBadge status={bill.status} />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
            Activity timeline ({log.entries.length})
          </CardTitle>
          <CardDescription>
            Every recorded action on {dateLabel}
            {log.truncated ? ' (showing the latest 500 events).' : '.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {log.entries.length === 0 ? (
            <div className="px-6 pb-6">
              <EmptyState
                icon={<ClipboardList className="h-10 w-10" />}
                title="No activity recorded"
                description={
                  log.category === 'all'
                    ? 'Nothing was imported, printed, or changed on this day.'
                    : 'No events match the selected activity filter for this day.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto border-t">
              <Table>
                <THead>
                  <TR>
                    <TH>Time (IST)</TH>
                    <TH>Action</TH>
                    <TH>Reference</TH>
                    <TH>Details</TH>
                    <TH>User</TH>
                  </TR>
                </THead>
                <TBody>
                  {log.entries.map((entry) => (
                    <TR key={entry.id}>
                      <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground tabular-nums">
                        {formatIstTime(entry.createdAt)}
                      </TD>
                      <TD>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
                            TONE_CLASSES[entry.tone]
                          )}
                        >
                          {entry.label}
                        </span>
                      </TD>
                      <TD className="whitespace-nowrap">
                        {entry.referenceHref ? (
                          <Link href={entry.referenceHref} className="font-medium text-primary hover:underline">
                            {entry.reference}
                          </Link>
                        ) : (
                          <span>{entry.reference}</span>
                        )}
                      </TD>
                      <TD className="text-muted-foreground">{entry.detail}</TD>
                      <TD className="whitespace-nowrap text-xs text-muted-foreground">{entry.actor}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
