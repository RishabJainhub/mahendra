'use client';

import { buildStickerLines } from '@/lib/pdf/sticker-lines';
import { expandBillLabels } from '@/lib/pdf/layout';
import type { BillStickerBundle } from '@/lib/pdf/types';

export type DirectPrintOptions = {
  bundles: BillStickerBundle[];
  /** Sticker width in mm (defaults to 50 for standard roll) */
  widthMM?: number;
  /** Sticker height in mm (defaults to 25 for standard roll) */
  heightMM?: number;
};

const DIRECT_PRINT_IFRAME_ID = 'tallybill-direct-print-frame';

/**
 * Universal dynamic thermal sticker printer.
 *
 * Injects `@page { size: ${w}mm ${h}mm; margin: 0; }` into an isolated print iframe,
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
    // Clean up any existing print iframe
    const existing = document.getElementById(DIRECT_PRINT_IFRAME_ID);
    if (existing) {
      existing.parentNode?.removeChild(existing);
    }

    // Expand all items by their quantities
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
      resolve();
      return;
    }

    // Build the isolated HTML document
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

    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      resolve();
      return;
    }

    // Calculate dynamic font scaling based on label height/width
    // Standard 50x25mm base: Line1 ~8-11pt, Line2 ~9pt, Line3/4 ~12-14pt
    const scaleFactor = Math.min(widthMM / 50, heightMM / 25);
    const line2FontPt = Math.max(7, Math.round(8.5 * scaleFactor));
    const priceFontPt = Math.max(9, Math.round(13 * scaleFactor));

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Stickers (${allStickers.length})</title>
  <style>
    @page {
      size: ${widthMM}mm ${heightMM}mm;
      margin: 0mm !important;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: ${widthMM}mm;
      height: ${heightMM}mm;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sticker-page {
      width: ${widthMM}mm;
      height: ${heightMM}mm;
      page-break-after: always;
      break-after: page;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
      padding: 1.5mm 2mm;
      overflow: hidden;
    }
    .line-name {
      font-weight: 700;
      text-transform: uppercase;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: clip;
      max-width: 100%;
      margin-bottom: 0.6mm;
    }
    .line-code {
      font-weight: 700;
      font-size: ${line2FontPt}pt;
      line-height: 1.1;
      white-space: nowrap;
      margin-bottom: 0.6mm;
      max-width: 100%;
      overflow: hidden;
    }
    .line-price {
      font-weight: 800;
      font-size: ${priceFontPt}pt;
      line-height: 1.15;
      white-space: nowrap;
      max-width: 100%;
    }
  </style>
</head>
<body>
  ${allStickers
    .map(({ lines }) => {
      // Dynamic fontSize for line1 from the fitting algorithm
      const line1FontPt = Math.max(6.5, Math.round(lines.line1.fontSize * scaleFactor));
      return `
    <div class="sticker-page">
      <div class="line-name" style="font-size: ${line1FontPt}pt;">
        ${escapeHtml(lines.line1.text)}
      </div>
      ${
        lines.line2
          ? `<div class="line-code">${escapeHtml(lines.line2)}</div>`
          : ''
      }
      <div class="line-price">${escapeHtml(lines.line3)}</div>
      <div class="line-price">${escapeHtml(lines.line4)}</div>
    </div>`;
    })
    .join('')}
</body>
</html>
`;

    doc.open();
    doc.write(htmlContent);
    doc.close();

    // Trigger printing once DOM resources load
    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // Fallback if browser blocks iframe focus
        }
        resolve();
      }, 250);
    };

    // Safety timeout in case onload event doesn't fire synchronously
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Fallback
      }
      resolve();
    }, 600);
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
