'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { getBillStickers, markBillPrinted, unmarkBillsPrinted } from '@/app/actions/bills';
import { renderBillPDF, renderLabelRollPDF, DEFAULT_LABEL_LAYOUT } from '@/lib/pdf';
import type { BillStickerBundle } from '@/lib/pdf/types';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { PdfPrintTools } from '@/components/pdf/pdf-print-tools';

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

  // Dynamic sticker dimensions
  const [sizePreset, setSizePreset] = useState<'50x25' | '60x30' | '75x50' | 'custom'>('50x25');
  const [customW, setCustomW] = useState(50);
  const [customH, setCustomH] = useState(25);

  const activeWidthMM =
    sizePreset === '50x25'
      ? 50
      : sizePreset === '60x30'
      ? 60
      : sizePreset === '75x50'
      ? 75
      : customW || 50;

  const activeHeightMM =
    sizePreset === '50x25'
      ? 25
      : sizePreset === '60x30'
      ? 30
      : sizePreset === '75x50'
      ? 50
      : customH || 25;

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

                  {rollMode && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground font-medium">Sticker size:</span>
                      <select
                        value={sizePreset}
                        onChange={(e) => setSizePreset(e.target.value as never)}
                        className="rounded border bg-white px-2 py-1 text-xs font-medium text-foreground"
                      >
                        <option value="50x25">50 × 25 mm (Standard Argox / TSC)</option>
                        <option value="60x30">60 × 30 mm</option>
                        <option value="75x50">75 × 50 mm (2" × 3")</option>
                        <option value="custom">Custom size…</option>
                      </select>

                      {sizePreset === 'custom' && (
                        <div className="flex items-center gap-1 font-mono">
                          <input
                            type="number"
                            min="20"
                            max="150"
                            value={customW}
                            onChange={(e) => setCustomW(Math.max(10, Number(e.target.value)))}
                            className="w-14 rounded border bg-white px-1.5 py-0.5 text-xs text-center"
                            placeholder="W"
                          />
                          <span>×</span>
                          <input
                            type="number"
                            min="15"
                            max="150"
                            value={customH}
                            onChange={(e) => setCustomH(Math.max(10, Number(e.target.value)))}
                            className="w-14 rounded border bg-white px-1.5 py-0.5 text-xs text-center"
                            placeholder="H"
                          />
                          <span>mm</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <span className="text-xs text-muted-foreground">
                  {rollMode
                    ? `Auto-fits to ${activeWidthMM}×${activeHeightMM}mm. Direct Print pre-configures paper size on any machine.`
                    : 'A4 sheet with multiple labels — for standard desktop printers.'}
                </span>
              </div>

              <PdfPrintTools
                doc={doc}
                fileName={fileName}
                onMarkPrinted={handleMarkPrinted}
                marked={marked}
                bundles={rollMode ? bundles : undefined}
                widthMM={activeWidthMM}
                heightMM={activeHeightMM}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
