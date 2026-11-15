'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { createPdfPreviewUrl, downloadPdfDocument, printPdfDocument } from '@/lib/pdf/download';
import { printStickersDirect } from '@/lib/pdf/html-print';
import type { BillStickerBundle } from '@/lib/pdf/types';
import { Button } from '@/components/ui/button';
import { Printer, FileDown, Zap } from 'lucide-react';

type Props = {
  doc: ReactElement | null;
  fileName: string;
  /** Return false when the status update failed so we can show an error. */
  onMarkPrinted?: () => Promise<boolean | void>;
  marked?: boolean;
  markLabel?: string;
  /** Optional bundles for direct HTML thermal sticker printing */
  bundles?: BillStickerBundle[];
  widthMM?: number;
  heightMM?: number;
};

export function PdfPrintTools({
  doc,
  fileName,
  onMarkPrinted,
  marked = false,
  markLabel = 'Mark as Printed',
  bundles,
  widthMM = 50,
  heightMM = 25,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [marking, setMarking] = useState(false);
  const [locallyMarked, setLocallyMarked] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMarked = marked || locallyMarked;

  useEffect(() => {
    setLocallyMarked(false);
  }, [doc, fileName]);

  useEffect(() => {
    if (!doc || !showPreview) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      return;
    }

    let cancelled = false;
    void createPdfPreviewUrl(doc).then((url) => {
      if (!cancelled) setPreviewUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, [doc, showPreview]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const tryAutoMark = useCallback(async () => {
    if (!onMarkPrinted || isMarked) return;
    setMarking(true);
    try {
      const success = await onMarkPrinted();
      if (success !== false) {
        setLocallyMarked(true);
      } else {
        setError('Could not mark as printed. Click "Mark as Printed" or try again.');
      }
    } catch {
      setError('Could not mark as printed. Click "Mark as Printed" or try again.');
    } finally {
      setMarking(false);
    }
  }, [onMarkPrinted, isMarked]);

  const handleDownload = useCallback(async () => {
    if (!doc) return;
    setDownloading(true);
    setError(null);
    try {
      await downloadPdfDocument(doc, fileName);
      // Argox / label-printer workflow usually downloads then prints externally.
      await tryAutoMark();
    } catch {
      setError('PDF download failed. Try again or use a smaller batch.');
    } finally {
      setDownloading(false);
    }
  }, [doc, fileName, tryAutoMark]);

  const handlePrint = useCallback(async () => {
    if (!doc) return;
    setBusy(true);
    setError(null);
    try {
      await printPdfDocument(doc);
      await tryAutoMark();
    } catch {
      setError('Direct print failed. Use Download PDF and print from your PDF viewer.');
    } finally {
      setBusy(false);
    }
  }, [doc, tryAutoMark]);

  const handleDirectThermalPrint = useCallback(async () => {
    if (!bundles || bundles.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await printStickersDirect({
        bundles,
        widthMM,
        heightMM,
      });
      await tryAutoMark();
    } catch {
      setError('Direct sticker print failed. Try PDF Print or Download instead.');
    } finally {
      setBusy(false);
    }
  }, [bundles, widthMM, heightMM, tryAutoMark]);

  const handleTogglePreview = useCallback(async () => {
    const next = !showPreview;
    setShowPreview(next);
    // Shop often prints from the preview pane — mark printed when opening it.
    if (next) {
      await tryAutoMark();
    }
  }, [showPreview, tryAutoMark]);

  const handleManualMark = useCallback(async () => {
    if (!onMarkPrinted || isMarked) return;
    setMarking(true);
    setError(null);
    try {
      const success = await onMarkPrinted();
      if (success !== false) {
        setLocallyMarked(true);
      } else {
        setError('Could not mark as printed. Refresh the page and try again.');
      }
    } catch {
      setError('Could not mark as printed. Refresh the page and try again.');
    } finally {
      setMarking(false);
    }
  }, [onMarkPrinted, isMarked]);

  if (!doc) return null;

  const hasDirectPrint = Boolean(bundles && bundles.length > 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {hasDirectPrint && (
          <Button
            type="button"
            onClick={() => void handleDirectThermalPrint()}
            disabled={busy}
            className="bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 font-medium"
            title={`Directly prints stickers auto-fitted to ${widthMM}×${heightMM}mm on any thermal roll printer`}
          >
            <Zap className="mr-1.5 h-4 w-4 fill-current" />
            {busy ? 'Printing…' : `Direct Print (${widthMM}×${heightMM}mm Auto-Fit)`}
          </Button>
        )}

        <Button
          type="button"
          variant={hasDirectPrint ? 'outline' : 'default'}
          onClick={() => void handlePrint()}
          disabled={busy}
          title="Print using standard browser PDF preview"
        >
          <Printer className="mr-1.5 h-4 w-4" />
          {hasDirectPrint ? 'PDF Print' : busy ? 'Opening print…' : 'Print'}
        </Button>

        <Button type="button" variant="outline" onClick={() => void handleDownload()} disabled={downloading}>
          <FileDown className="mr-1.5 h-4 w-4" />
          {downloading ? 'Preparing PDF…' : 'Download PDF'}
        </Button>

        <Button type="button" variant="outline" onClick={() => void handleTogglePreview()}>
          {showPreview ? 'Hide Preview' : 'Show Preview'}
        </Button>

        {onMarkPrinted && (
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleManualMark()}
            disabled={isMarked || marking}
          >
            {isMarked ? 'Marked as Printed' : marking ? 'Marking…' : markLabel}
          </Button>
        )}
      </div>

      {hasDirectPrint && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Tip:</span> Direct Print dynamically locks the paper size to {widthMM}×{heightMM}mm and zero margins. Works on Argox, TSC, Zebra, TVS, and all thermal printers.
        </p>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {showPreview && previewUrl && (
        <div className="h-[75vh] overflow-hidden rounded-lg border">
          <iframe src={previewUrl} title="Label PDF preview" className="h-full w-full" />
        </div>
      )}
    </div>
  );
}
