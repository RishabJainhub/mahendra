'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { todayIst } from '@/lib/tally/dates';
import {
  actionTone,
  formatAuditActionLabel,
  isValidIsoDate,
  istDayBounds,
  matchesLogCategory,
  parseLogCategory,
  type DailyLogEntry,
  type LogCategory,
} from '@/lib/daily-log';

const MAX_LOG_ROWS = 500;

export type DailyBillRow = {
  id: string;
  billNumber: string;
  billDate: string;
  supplierName: string;
  totalAmount: number;
  status: string;
  createdAt: string;
};

export type DailyLogData = {
  date: string;
  today: string;
  category: LogCategory;
  summary: {
    billsAdded: number;
    billsValue: number;
    pendingUnprinted: number;
    printEvents: number;
    uniqueBillsPrinted: number;
    totalEvents: number;
  };
  bills: DailyBillRow[];
  entries: DailyLogEntry[];
  truncated: boolean;
};

type RawAuditRow = {
  id: string;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  diff: Record<string, unknown> | null;
  created_at: string;
};

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export async function getDailyLog(
  dateInput?: string,
  categoryInput?: string
): Promise<DailyLogData> {
  await requireAdmin();
  const today = todayIst();
  const date = isValidIsoDate(dateInput) ? dateInput : today;
  const category = parseLogCategory(categoryInput);
  const { startIso, endIso } = istDayBounds(date);

  const supabase = await createClient();

  const [billsRes, auditRes, auditCountRes, usersRes] = await Promise.all([
    supabase
      .from('bills')
      .select('id, bill_number, bill_date, total_amount, status, created_at, supplier:suppliers(name)')
      .is('admin_hidden_at', null)
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false }),
    supabase
      .from('audit_log')
      .select('id, actor_id, action, entity, entity_id, diff, created_at')
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      .order('created_at', { ascending: false })
      .limit(MAX_LOG_ROWS),
    supabase
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', startIso)
      .lte('created_at', endIso),
    supabase
      .from('users')
      .select('id, role, email, supplier:suppliers(name)'),
  ]);

  const rawBills = billsRes.data ?? [];
  const bills: DailyBillRow[] = rawBills.map((b) => {
    const supplier = b.supplier as unknown as { name?: string } | null;
    return {
      id: b.id,
      billNumber: b.bill_number,
      billDate: b.bill_date,
      supplierName: supplier?.name ?? '—',
      totalAmount: Number(b.total_amount ?? 0),
      status: b.status,
      createdAt: b.created_at,
    };
  });

  const actorMap = new Map<string, string>();
  for (const u of usersRes.data ?? []) {
    const supplier = u.supplier as unknown as { name?: string } | null;
    if (u.role === 'admin') {
      actorMap.set(u.id, 'Admin');
    } else if (supplier?.name) {
      actorMap.set(u.id, supplier.name);
    } else {
      actorMap.set(u.id, u.email ?? 'Supplier');
    }
  }

  const rawLogs = (auditRes.data ?? []) as RawAuditRow[];
  const totalEvents = auditCountRes.count ?? rawLogs.length;

  // Batch-resolve bill and supplier references without N+1 queries.
  const billIds = new Set<string>();
  const supplierIds = new Set<string>();
  for (const row of rawLogs) {
    if (row.entity === 'bill' && row.entity_id) billIds.add(row.entity_id);
    if (row.entity === 'supplier' && row.entity_id) supplierIds.add(row.entity_id);
    const diffSupplierId = asString(row.diff?.supplier_id);
    if (diffSupplierId) supplierIds.add(diffSupplierId);
  }

  const [billRefsRes, supplierRefsRes] = await Promise.all([
    billIds.size > 0
      ? supabase
          .from('bills')
          .select('id, bill_number, supplier:suppliers(name)')
          .in('id', Array.from(billIds))
          .is('admin_hidden_at', null)
      : Promise.resolve({ data: [] }),
    supplierIds.size > 0
      ? supabase
          .from('suppliers')
          .select('id, name')
          .in('id', Array.from(supplierIds))
      : Promise.resolve({ data: [] }),
  ]);

  const billMap = new Map<string, { billNumber: string; supplierName: string }>();
  for (const b of billRefsRes.data ?? []) {
    const supplier = b.supplier as unknown as { name?: string } | null;
    billMap.set(b.id, {
      billNumber: b.bill_number,
      supplierName: supplier?.name ?? '',
    });
  }

  const supplierMap = new Map<string, string>();
  for (const s of supplierRefsRes.data ?? []) {
    supplierMap.set(s.id, s.name);
  }

  let printEvents = 0;
  const printedBillIds = new Set<string>();
  for (const row of rawLogs) {
    if (row.action === 'print') {
      printEvents += 1;
      if (row.entity_id) printedBillIds.add(row.entity_id);
    }
  }

  const entries: DailyLogEntry[] = rawLogs
    .filter((row) => matchesLogCategory(row.action, row.entity, category))
    .map((row) => {
      const diff = row.diff ?? {};
      let reference = '—';
      let referenceHref: string | null = null;
      const detailParts: string[] = [];

      if (row.entity === 'bill') {
        const resolved = row.entity_id ? billMap.get(row.entity_id) : undefined;
        const diffBillNo = asString(diff.billNumber) ?? asString(diff.bill_number);
        const billNo = resolved?.billNumber ?? diffBillNo;
        reference = billNo ? `Bill ${billNo}` : 'Bill';
        if (resolved && row.entity_id) {
          referenceHref = `/admin/bills/${row.entity_id}`;
        }
        if (resolved?.supplierName) {
          detailParts.push(resolved.supplierName);
        } else if (!resolved && row.entity_id && row.action !== 'delete') {
          detailParts.push('Hidden or deleted');
        }
        const itemCount = asNumber(diff.itemCount);
        if (itemCount !== null) {
          detailParts.push(`${itemCount} item${itemCount === 1 ? '' : 's'}`);
        }
        const updated = asNumber(diff.updated);
        if (updated !== null) {
          detailParts.push(`${updated} line${updated === 1 ? '' : 's'} updated`);
        }
        const scope = asString(diff.scope);
        if (scope === 'admin') detailParts.push('admin view');
        if (scope === 'supplier') detailParts.push('supplier view');
      } else if (row.entity === 'supplier') {
        const resolvedName = row.entity_id ? supplierMap.get(row.entity_id) : undefined;
        reference = resolvedName ?? asString(diff.name) ?? asString(diff.email) ?? 'Supplier';
        const email = asString(diff.email);
        if (email && email !== reference) detailParts.push(email);
      } else if (row.entity === 'pricing_rule') {
        const sid = asString(diff.supplier_id);
        reference = (sid && supplierMap.get(sid)) || 'Pricing formula';
        const ma1 = asNumber(diff.ma_markup1_pct);
        const dna1 = asNumber(diff.dna_markup1_pct);
        if (ma1 !== null && dna1 !== null) {
          detailParts.push(`MA ${ma1}% · DNA ${dna1}%`);
        }
      } else if (row.entity === 'month') {
        reference = asString(diff.month) ?? 'Month';
      }

      return {
        id: row.id,
        createdAt: row.created_at,
        action: row.action,
        entity: row.entity,
        label: formatAuditActionLabel(row.action, row.entity),
        tone: actionTone(row.action),
        reference,
        referenceHref,
        detail: detailParts.join(' · ') || '—',
        actor: row.actor_id ? actorMap.get(row.actor_id) ?? 'Unknown' : 'System',
      };
    });

  const billsValue = bills
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const pendingUnprinted = bills.filter((b) => b.status === 'imported').length;

  return {
    date,
    today,
    category,
    summary: {
      billsAdded: bills.length,
      billsValue,
      pendingUnprinted,
      printEvents,
      uniqueBillsPrinted: printedBillIds.size,
      totalEvents,
    },
    bills,
    entries,
    truncated: totalEvents > rawLogs.length,
  };
}
