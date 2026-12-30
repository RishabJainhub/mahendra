export type LogCategory = 'all' | 'imports' | 'prints' | 'edits' | 'suppliers' | 'removals';

export type ActionTone = 'default' | 'success' | 'warning' | 'destructive' | 'muted';

export type DailyLogEntry = {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  label: string;
  tone: ActionTone;
  reference: string;
  referenceHref: string | null;
  detail: string;
  actor: string;
};

export const LOG_CATEGORY_OPTIONS: { value: LogCategory; label: string }[] = [
  { value: 'all', label: 'All activity' },
  { value: 'imports', label: 'Imports' },
  { value: 'prints', label: 'Prints' },
  { value: 'edits', label: 'Edits & pricing' },
  { value: 'suppliers', label: 'Suppliers' },
  { value: 'removals', label: 'Removes & cancels' },
];

export function isValidIsoDate(raw: string | undefined | null): raw is string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

/**
 * Exact UTC-offset window for a calendar day in IST (Asia/Kolkata, UTC+05:30).
 * India does not observe DST, so +05:30 is exact year-round.
 */
export function istDayBounds(dateStr: string): { startIso: string; endIso: string } {
  return {
    startIso: `${dateStr}T00:00:00+05:30`,
    endIso: `${dateStr}T23:59:59.999+05:30`,
  };
}

/** Shift a YYYY-MM-DD date string by deltaDays using pure UTC calendar math. */
export function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatIstTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatIstDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 6, 0, 0)).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function parseLogCategory(raw: string | undefined): LogCategory {
  switch (raw) {
    case 'imports':
    case 'prints':
    case 'edits':
    case 'suppliers':
    case 'removals':
      return raw;
    default:
      return 'all';
  }
}

export function formatAuditActionLabel(action: string, entity: string): string {
  const pair = `${action}:${entity}`;
  const exact: Record<string, string> = {
    'import:bill': 'Bill imported',
    'manual_import:bill': 'Bill imported',
    'replace:bill': 'Bill replaced',
    'print:bill': 'Printed',
    'manual_edit:bill': 'Bill edited',
    'recompute_pricing:bill': 'Pricing recomputed',
    'cancel:bill': 'Bill cancelled',
    'delete:bill': 'Bill deleted',
    'hide:bill': 'Removed from view',
    'create:supplier': 'Supplier added',
    'invite:supplier': 'Supplier invited',
    'regenerate_password:supplier': 'Password reset',
    'activate:supplier': 'Supplier activated',
    'deactivate:supplier': 'Supplier deactivated',
    'delete:supplier': 'Supplier deleted',
    'upsert:pricing_rule': 'Pricing updated',
    'export:month': 'Month exported',
    'close_month:month': 'Month closed',
  };
  if (exact[pair]) return exact[pair];

  const fallback: Record<string, string> = {
    import: 'Imported',
    manual_import: 'Imported',
    replace: 'Replaced',
    print: 'Printed',
    manual_edit: 'Edited',
    recompute_pricing: 'Pricing recomputed',
    cancel: 'Cancelled',
    delete: 'Deleted',
    hide: 'Removed',
    create: 'Created',
    invite: 'Invited',
    regenerate_password: 'Password reset',
    activate: 'Activated',
    deactivate: 'Deactivated',
    upsert: 'Updated',
    export: 'Exported',
    close_month: 'Month closed',
  };
  return fallback[action] ?? action.replace(/_/g, ' ');
}

export function actionTone(action: string): ActionTone {
  switch (action) {
    case 'print':
    case 'activate':
      return 'success';
    case 'import':
    case 'manual_import':
    case 'create':
    case 'invite':
    case 'export':
      return 'default';
    case 'replace':
    case 'manual_edit':
    case 'recompute_pricing':
    case 'upsert':
    case 'regenerate_password':
      return 'warning';
    case 'cancel':
    case 'delete':
    case 'hide':
    case 'deactivate':
    case 'close_month':
      return 'destructive';
    default:
      return 'muted';
  }
}

export function matchesLogCategory(action: string, entity: string, category: LogCategory): boolean {
  if (category === 'all') return true;
  if (category === 'imports') {
    return action === 'import' || action === 'manual_import' || action === 'replace';
  }
  if (category === 'prints') {
    return action === 'print';
  }
  if (category === 'edits') {
    return (
      action === 'manual_edit' ||
      action === 'recompute_pricing' ||
      entity === 'pricing_rule' ||
      action === 'export' ||
      action === 'close_month'
    );
  }
  if (category === 'suppliers') {
    return entity === 'supplier';
  }
  if (category === 'removals') {
    return (
      action === 'cancel' ||
      action === 'delete' ||
      action === 'hide' ||
      action === 'deactivate'
    );
  }
  return true;
}

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildDailyLogCsv(entries: DailyLogEntry[]): string {
  const header = ['Time (IST)', 'Action', 'Entity', 'Reference', 'Details', 'User'];
  const rows = [header.join(',')];
  for (const entry of entries) {
    rows.push(
      [
        csvCell(formatIstTime(entry.createdAt)),
        csvCell(entry.label),
        csvCell(entry.entity),
        csvCell(entry.reference),
        csvCell(entry.detail),
        csvCell(entry.actor),
      ].join(',')
    );
  }
  return rows.join('\n');
}
