'use client';

import { fitLabelDescriptionLine } from '@/lib/pdf/fit-label-line';
import { expandBillLabels } from '@/lib/pdf/layout';
import { buildStickerLines } from '@/lib/pdf/sticker-lines';
import type { BillStickerBundle } from '@/lib/pdf/types';

export type DirectPrintOptions = {
  bundles: BillStickerBundle[];
  /** Sticker width in mm (defaults to 50 for standard roll) */
  widthMM?: number;
  /** Sticker height in mm (defaults to 25 for standard roll) */
  heightMM?: number;
};

export type BuiltPrintHtml = {
  html: string;
  stickerCount: number;
  widthMM: number;
  heightMM: number;
};

const DIRECT_PRINT_IFRAME_ID = 'tallybill-direct-print-frame';
const PT_PER_MM = 72 / 25.4;

function clampDimension(val: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return fallback;
  return Math.min(max, Math.max(min, val));
}

function roundHalfPt(pt: number): number {
  return Math.round(pt * 2) / 2;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Build an isolated HTML/CSS document locked to exact physical sticker dimensions
 * via `@page { size: Wmm Hmm; margin: 0; }`. Pure & deterministic so it can be unit-tested.
 */
export function buildStickersPrintHtml({
  bundles,
  widthMM = 50,
  heightMM = 25,
}: DirectPrintOptions): BuiltPrintHtml {
  const safeW = clampDimension(widthMM, 50, 15, 150);
  const safeH = clampDimension(heightMM, 25, 10, 150);

  const allStickers = bundles.flatMap((bundle) =>
    expandBillLabels(bundle.items).map((label) => {
      const lines = buildStickerLines(label.item, bundle.bill.supplier_code, 'roll');
      return {
        bill: bundle.bill,
        item: label.item,
        lines,
      };
    })
  );

  if (allStickers.length === 0) {
    return { html: '', stickerCount: 0, widthMM: safeW, heightMM: safeH };
  }

  // Proportional scaling relative to 50x25mm base roll sticker
  const scaleFactor = Math.min(safeW / 50, safeH / 25);
  const heightScale = safeH / 25;

  const padYmm = Math.round(Math.max(0.8, Math.min(2.0, 1.2 * scaleFactor)) * 10) / 10;
  const padXmm = Math.round(Math.max(1.0, Math.min(3.0, 1.8 * scaleFactor)) * 10) / 10;
  const marginBottomMM = Math.round(Math.max(0.25, Math.min(1.0, 0.5 * scaleFactor)) * 100) / 100;

  // Usable horizontal width in PDF points so line 1 fits on ONE line for any sticker width
  const usableWidthPt = Math.max(36, (safeW - padXmm * 2) * PT_PER_MM * 0.95);
  const line1MaxFontPt = Math.min(18, Math.max(7.5, 12.5 * heightScale));
  const line1MinFontPt = Math.max(3.5, Math.min(5.0, 4.0 * scaleFactor));

  const line2FontPt = roundHalfPt(Math.max(5.5, 8.5 * scaleFactor));
  const priceFontPt = roundHalfPt(Math.max(7.0, 13.0 * scaleFactor));

  const pagesHtml = allStickers
    .map(({ lines }) => {
      const fittedLine1 = fitLabelDescriptionLine(lines.line1.text, {
        maxWidthPt: usableWidthPt,
        maxFontSize: line1MaxFontPt,
        minFontSize: line1MinFontPt,
      });

      return `<div class="sticker-page">
  <div class="line-name" style="font-size: ${fittedLine1.fontSize}pt;">${escapeHtml(fittedLine1.text)}</div>
  ${lines.line2 ? `<div class="line-code">${escapeHtml(lines.line2)}</div>` : ''}
  <div class="line-price">${escapeHtml(lines.line3)}</div>
  <div class="line-price">${escapeHtml(lines.line4)}</div>
</div>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Stickers (${allStickers.length})</title>
  <style>
    @page {
      size: ${safeW}mm ${safeH}mm;
      margin: 0mm !important;
    }
    @media print {
      html, body {
        margin: 0 !important;
        padding: 0 !important;
      }
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: ${safeW}mm;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sticker-page {
      width: ${safeW}mm;
      height: ${safeH}mm;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      padding: ${padYmm}mm ${padXmm}mm;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sticker-page:not(:last-child) {
      page-break-after: always;
      break-after: page;
    }
    .line-name {
      font-weight: 700;
      text-transform: uppercase;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: clip;
      max-width: 100%;
      margin-bottom: ${marginBottomMM}mm;
    }
    .line-code {
      font-weight: 700;
      font-size: ${line2FontPt}pt;
      line-height: 1.1;
      white-space: nowrap;
      margin-bottom: ${marginBottomMM}mm;
      max-width: 100%;
      overflow: hidden;
    }
    .line-price {
      font-weight: 800;
      font-size: ${priceFontPt}pt;
      line-height: 1.12;
      white-space: nowrap;
      max-width: 100%;
    }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`;

  return { html, stickerCount: allStickers.length, widthMM: safeW, heightMM: safeH };
}

function removeExistingPrintIframe(): void {
  const existing = document.getElementById(DIRECT_PRINT_IFRAME_ID);
  if (existing?.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

/**
 * Universal dynamic thermal sticker printer.
 *
 * Injects `@page { size: Wmm Hmm; margin: 0; }` into an isolated print iframe,
 * allowing Chrome, Edge, and Safari on ANY machine to automatically snap to the
 * physical sticker roll dimensions without requiring manual printer settings changes.
 *
 * Works across all thermal barcode printer brands (Argox, TSC, Zebra, TVS, Citizen, etc.).
 */
export function printStickersDirect({
  bundles,
  widthMM = 50,
  heightMM = 25,
}: DirectPrintOptions): Promise<void> {
  return new Promise((resolve) => {
    removeExistingPrintIframe();

    const { html, stickerCount } = buildStickersPrintHtml({
      bundles,
      widthMM,
      heightMM,
    });

    if (stickerCount === 0 || !html) {
      resolve();
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.id = DIRECT_PRINT_IFRAME_ID;
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';

    let triggered = false;
    let loadTimer: ReturnType<typeof setTimeout> | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerPrint = () => {
      if (triggered) return;
      triggered = true;
      if (loadTimer) clearTimeout(loadTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);

      try {
        const win = iframe.contentWindow;
        if (win) {
          win.addEventListener(
            'afterprint',
            () => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            },
            { once: true }
          );
          win.focus();
          win.print();
        }
      } catch {
        // Fallback if browser restricts iframe focus
      }
      resolve();
    };

    iframe.onload = () => {
      loadTimer = setTimeout(triggerPrint, 120);
    };

    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      removeExistingPrintIframe();
      resolve();
      return;
    }

    // Safety fallback if onload does not fire synchronously after doc.close()
    fallbackTimer = setTimeout(triggerPrint, 600);

    doc.open();
    doc.write(html);
    doc.close();
  });
}
