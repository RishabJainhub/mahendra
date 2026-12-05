import { buildStickersPrintHtml, printStickersDirect } from '@/lib/pdf/html-print';
import type { BillStickerBundle } from '@/lib/pdf/types';

function makeBundle(
  overrides: Partial<BillStickerBundle['items'][number]> = {}
): BillStickerBundle {
  return {
    id: 'bill-1',
    bill: {
      bill_number: 'B-101',
      bill_date: '2026-12-01',
      total_amount: 5000,
      supplier_name: 'Sample Supplier',
      supplier_code: 'DNX',
      tenant_name: 'Mahendra Distributors',
    },
    items: [
      {
        description: 'SILK SAREE BORDER DNX',
        hsn: '540752',
        qty: 2,
        ma_price: 2630,
        dna_price: 2180,
        ...overrides,
      },
    ],
  };
}

describe('buildStickersPrintHtml', () => {
  it('injects exact @page dimensions and zero margins for 50x25mm', () => {
    const { html, stickerCount, widthMM, heightMM } = buildStickersPrintHtml({
      bundles: [makeBundle({ qty: 2 })],
      widthMM: 50,
      heightMM: 25,
    });

    expect(stickerCount).toBe(2);
    expect(widthMM).toBe(50);
    expect(heightMM).toBe(25);
    expect(html).toContain('size: 50mm 25mm;');
    expect(html).toContain('margin: 0mm !important;');
    expect(html.match(/class="sticker-page"/g)).toHaveLength(2);
  });

  it('supports custom roll sizes such as 75x50mm and falls back cleanly on invalid inputs', () => {
    const custom = buildStickersPrintHtml({
      bundles: [makeBundle({ qty: 1 })],
      widthMM: 75,
      heightMM: 50,
    });
    expect(custom.widthMM).toBe(75);
    expect(custom.heightMM).toBe(50);
    expect(custom.html).toContain('size: 75mm 50mm;');

    const fallback = buildStickersPrintHtml({
      bundles: [makeBundle({ qty: 1 })],
      widthMM: Number.NaN,
      heightMM: 0,
    });
    expect(fallback.widthMM).toBe(50);
    expect(fallback.heightMM).toBe(25);
    expect(fallback.html).toContain('size: 50mm 25mm;');
  });

  it('prevents trailing blank stickers and multi-page clipping in CSS', () => {
    const { html } = buildStickersPrintHtml({
      bundles: [makeBundle({ qty: 3 })],
    });

    expect(html).toContain('.sticker-page:not(:last-child)');
    expect(html).toContain('break-after: page;');
    expect(html).toContain('break-inside: avoid;');
    // html, body must not pin height to a single sticker height across multi-sticker jobs
    expect(html).toMatch(/html,\s*body\s*\{\s*width:\s*50mm;\s*margin:/);
    expect(html).not.toMatch(/html,\s*body\s*\{[^}]*height:\s*25mm/);
  });

  it('shrinks long item names below 6.5pt instead of clipping and scales wider labels up', () => {
    const longDesc = 'BANARASI PURE KATAN SILK BROCADE SAREE WITH HEAVY ZARI PALLU';
    const narrow = buildStickersPrintHtml({
      bundles: [makeBundle({ description: longDesc, qty: 1 })],
      widthMM: 50,
      heightMM: 25,
    });
    const wide = buildStickersPrintHtml({
      bundles: [makeBundle({ description: longDesc, qty: 1 })],
      widthMM: 75,
      heightMM: 25,
    });

    const narrowSizeMatch = narrow.html.match(/class="line-name" style="font-size:\s*([\d.]+)pt;"/);
    const wideSizeMatch = wide.html.match(/class="line-name" style="font-size:\s*([\d.]+)pt;"/);
    expect(narrowSizeMatch).not.toBeNull();
    expect(wideSizeMatch).not.toBeNull();

    const narrowPt = Number(narrowSizeMatch![1]);
    const widePt = Number(wideSizeMatch![1]);
    expect(narrowPt).toBeLessThan(6.5);
    expect(narrowPt).toBeGreaterThanOrEqual(3.5);
    expect(widePt).toBeGreaterThan(narrowPt);
  });

  it('escapes HTML entities in sticker text and returns 0 for empty bundles', () => {
    const empty = buildStickersPrintHtml({ bundles: [] });
    expect(empty.stickerCount).toBe(0);
    expect(empty.html).toBe('');

    const escaped = buildStickersPrintHtml({
      bundles: [makeBundle({ description: 'SILK <A&B> "SAREE"', qty: 1 })],
    });
    expect(escaped.html).toContain('SILK &lt;A&amp;B&gt; &quot;SAREE&quot;');
    expect(escaped.html).not.toContain('<A&B>');
  });
});

describe('printStickersDirect', () => {
  afterEach(() => {
    jest.useRealTimers();
    delete (globalThis as { document?: unknown }).document;
  });

  it('triggers contentWindow.print() strictly once even when onload and fallback timers overlap', async () => {
    jest.useFakeTimers();

    const printMock = jest.fn();
    const focusMock = jest.fn();
    const addEventListenerMock = jest.fn();
    const docMock = {
      open: jest.fn(),
      write: jest.fn(),
      close: jest.fn(),
    };

    const fakeIframe: {
      id: string;
      style: Record<string, string>;
      parentNode: { removeChild: jest.Mock } | null;
      onload: (() => void) | null;
      contentWindow: {
        document: typeof docMock;
        focus: typeof focusMock;
        print: typeof printMock;
        addEventListener: typeof addEventListenerMock;
      };
    } = {
      id: '',
      style: {},
      parentNode: { removeChild: jest.fn() },
      onload: null,
      contentWindow: {
        document: docMock,
        focus: focusMock,
        print: printMock,
        addEventListener: addEventListenerMock,
      },
    };

    const appendChildMock = jest.fn(() => {
      // Simulate synchronous/immediate iframe load once appended
      fakeIframe.onload?.();
    });

    (globalThis as unknown as { document: unknown }).document = {
      getElementById: jest.fn(() => null),
      createElement: jest.fn(() => fakeIframe),
      body: { appendChild: appendChildMock },
    };

    const promise = printStickersDirect({
      bundles: [makeBundle({ qty: 1 })],
      widthMM: 60,
      heightMM: 30,
    });

    // Advance timers beyond both onload delay (120ms) and fallback timeout (600ms)
    jest.advanceTimersByTime(1000);
    await promise;

    expect(focusMock).toHaveBeenCalledTimes(1);
    expect(printMock).toHaveBeenCalledTimes(1);
    expect(docMock.write).toHaveBeenCalledWith(expect.stringContaining('size: 60mm 30mm;'));
  });
});
