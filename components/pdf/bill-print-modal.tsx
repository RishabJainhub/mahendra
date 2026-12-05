'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { getBillStickers, markBillPrinted, unmarkBillsPrinted } from '@/app/actions/bills';
import { renderBillPDF, renderLabelRollPDF, DEFAULT_LABEL_LAYOUT } from '@/lib/pdf';
import type { BillStickerBundle } from '@/lib/pdf/types';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { PdfPrintTools } from '@/components/pdf/pdf-print-tools';
import { StickerSizeSelector, useStickerSize } from '@/components/pdf/sticker-size-selector';

type Sticker = Awaited<ReturnType<typeof getBillStickers>>;

type Props = {
  billId: string;
  onClose: () => void;
  /** Called after the bill is marked printed (auto or manual). */
  onMarked?: () => void;
};

/**
 * Shared print modal for a single bill:
 * - Direct thermal sticker print (auto-fits 50x25mm or any custom dimensions with zero printer dialog settings needed)
 * - Standard Argox roll mode PDF
 * - A4 grid preview & download
 */
export function BillPrintModal({ billId, onClose, onMarked }: Props) {
  const { toast } = useToast();
  const [sticker, setSticker] = useState<Sticker>(null);
  const [rollMode, setRollMode] = useState(true);
  const [marked, setMarked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stickerSize = useStickerSize();

  useEffect(() => {
    setMarked(false);
  }, [billId]);

  useEffect(() => {
    let cancelled = false;
    void getBillStickers(billId).then((s) => {
      if (cancelled) return;
      if (s) setSticker(s);
      else setError('Could not load this bill for printing.');
    });
    return () => {
      cancelled = true;
    };
  }, [billId]);

  async function handleMarkPrinted(): Promise<boolean> {
    const result = await markBillPrinted(billId);
    if (result.ok) {
      setMarked(true);
      onMarked?.();
      toast({
        title: 'Marked as printed',
        description: sticker ? `Bill ${sticker.bill.bill_number}` : undefined,
        variant: 'success',
        action: {
          label: 'Undo',
          onClick: async () => {
            const undo = await unmarkBillsPrinted([billId]);
            if (undo.ok) {
              setMarked(false);
              onMarked?.();
            }
          },
        },
      });
      return true;
    }
    toast({
      title: 'Could not mark as printed',
      description: result.error,
      variant: 'destructive',
    });
    return false;
  }

  const bundles = useMemo<BillStickerBundle[]>(() => {
    if (!sticker) return [];
    return [{ id: billId, bill: sticker.bill, items: sticker.items }];
  }, [sticker, billId]);

  // Stable doc reference so the preview iframe doesn't regenerate every render.
  const doc = useMemo<ReactElement | null>(() => {
    if (!sticker) return null;
    return rollMode
      ? renderLabelRollPDF(bundles)
      : renderBillPDF(sticker.bill, sticker.items, DEFAULT_LABEL_LAYOUT);
  }, [sticker, rollMode, bundles]);

  const fileName = sticker ? `labels-${sticker.bill.bill_number}.pdf` : 'labels.pdf';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[95vh] w-full max-w-5xl flex-col rounded-lg bg-white">
        <div className="flex items-center justify-between border-b p-4">
          <h3 className="font-semibold">
            Print labels{sticker ? ` — Bill ${sticker.bill.bill_number}` : ''}
          </h3>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">
          {error && <p className="text-sm text-destructive">{error}</p>}
          {!sticker && !error && (
            <p className="text-sm text-muted-foreground">Loading labels…</p>
          )}
          {sticker && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/20 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={rollMode}
                      onChange={(e) => setRollMode(e.target.checked)}
                      className="h-4 w-4 rounded"
                    />
                    Thermal Roll Mode
                  </label>

                  {rollMode && <StickerSizeSelector state={stickerSize} />}
                </div>

                <span className="text-xs text-muted-foreground">
                  {rollMode
                    ? `Auto-fits to ${stickerSize.widthMM}×${stickerSize.heightMM}mm. Direct Print pre-configures paper size on any machine.`
                    : 'A4 sheet with multiple labels — for standard desktop printers.'}
                </span>
              </div>

              <PdfPrintTools
                doc={doc}
                fileName={fileName}
                onMarkPrinted={handleMarkPrinted}
                marked={marked}
                bundles={rollMode ? bundles : undefined}
                widthMM={stickerSize.widthMM}
                heightMM={stickerSize.heightMM}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
