import {
  actionTone,
  buildDailyLogCsv,
  formatAuditActionLabel,
  isValidIsoDate,
  istDayBounds,
  matchesLogCategory,
  parseLogCategory,
  shiftIsoDate,
  type DailyLogEntry,
} from '@/lib/daily-log';

describe('daily-log helpers', () => {
  it('validates strict YYYY-MM-DD calendar dates', () => {
    expect(isValidIsoDate('2026-12-28')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-02-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('28-12-2026')).toBe(false);
    expect(isValidIsoDate(undefined)).toBe(false);
  });

  it('builds exact IST day bounds', () => {
    expect(istDayBounds('2026-12-28')).toEqual({
      startIso: '2026-12-28T00:00:00+05:30',
      endIso: '2026-12-28T23:59:59.999+05:30',
    });
  });

  it('shifts dates cleanly across month and year boundaries', () => {
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftIsoDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftIsoDate('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('maps audit actions to readable labels and tones', () => {
    expect(formatAuditActionLabel('manual_import', 'bill')).toBe('Bill imported');
    expect(formatAuditActionLabel('print', 'bill')).toBe('Printed');
    expect(formatAuditActionLabel('create', 'supplier')).toBe('Supplier added');
    expect(formatAuditActionLabel('upsert', 'pricing_rule')).toBe('Pricing updated');
    expect(formatAuditActionLabel('hide', 'bill')).toBe('Removed from view');
    expect(actionTone('print')).toBe('success');
    expect(actionTone('delete')).toBe('destructive');
    expect(actionTone('manual_edit')).toBe('warning');
  });

  it('filters log entries accurately by category', () => {
    expect(parseLogCategory('prints')).toBe('prints');
    expect(parseLogCategory('bogus')).toBe('all');

    expect(matchesLogCategory('manual_import', 'bill', 'imports')).toBe(true);
    expect(matchesLogCategory('replace', 'bill', 'imports')).toBe(true);
    expect(matchesLogCategory('print', 'bill', 'imports')).toBe(false);

    expect(matchesLogCategory('print', 'bill', 'prints')).toBe(true);
    expect(matchesLogCategory('upsert', 'pricing_rule', 'edits')).toBe(true);
    expect(matchesLogCategory('create', 'supplier', 'suppliers')).toBe(true);
    expect(matchesLogCategory('hide', 'bill', 'removals')).toBe(true);
  });

  it('escapes commas/quotes and neutralizes CSV formula injection', () => {
    const entries: DailyLogEntry[] = [
      {
        id: '1',
        createdAt: '2026-12-28T08:47:21.901Z',
        action: 'manual_import',
        entity: 'bill',
        label: 'Bill imported',
        tone: 'default',
        reference: 'Bill 11009',
        referenceHref: '/admin/bills/1',
        detail: '=SUM(A1:A2), "Alpha"',
        actor: 'Admin',
      },
    ];

    const csv = buildDailyLogCsv(entries);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Time (IST),Action,Entity,Reference,Details,User');
    expect(lines[1]).toContain('"\'=SUM(A1:A2), ""Alpha"""');
    expect(lines[1]).toContain('Bill imported,bill,Bill 11009');
    expect(lines[1]).toContain(',Admin');
  });
});
