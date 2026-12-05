'use client';

import { useEffect, useState } from 'react';

export type StickerSizePreset = '50x25' | '60x30' | '75x50' | '38x25' | 'custom';

const STORAGE_KEY = 'mahendra-thermal-size-v1';

const PRESET_DIMENSIONS: Record<Exclude<StickerSizePreset, 'custom'>, { w: number; h: number; label: string }> = {
  '50x25': { w: 50, h: 25, label: '50 × 25 mm (Standard Argox / TSC)' },
  '60x30': { w: 60, h: 30, label: '60 × 30 mm' },
  '75x50': { w: 75, h: 50, label: '75 × 50 mm (3" × 2")' },
  '38x25': { w: 38, h: 25, label: '38 × 25 mm (Compact)' },
};

function clampWidth(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 50;
  return Math.min(150, Math.max(15, Math.round(val)));
}

function clampHeight(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 25;
  return Math.min(150, Math.max(10, Math.round(val)));
}

export type StickerSizeState = {
  preset: StickerSizePreset;
  setPreset: (preset: StickerSizePreset) => void;
  rawW: string;
  rawH: string;
  setRawW: (val: string) => void;
  setRawH: (val: string) => void;
  commitCustomInputs: () => void;
  widthMM: number;
  heightMM: number;
};

/**
 * Shared thermal sticker dimension selector state with safe localStorage persistence.
 * Starts at 50x25mm during SSR to prevent hydration mismatches, then restores saved choice.
 */
export function useStickerSize(): StickerSizeState {
  const [preset, setPresetState] = useState<StickerSizePreset>('50x25');
  const [rawW, setRawWState] = useState('50');
  const [rawH, setRawHState] = useState('25');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          preset?: string;
          w?: number;
          h?: number;
        };
        if (
          parsed.preset === '50x25' ||
          parsed.preset === '60x30' ||
          parsed.preset === '75x50' ||
          parsed.preset === '38x25' ||
          parsed.preset === 'custom'
        ) {
          setPresetState(parsed.preset);
        }
        if (typeof parsed.w === 'number') setRawWState(String(clampWidth(parsed.w)));
        if (typeof parsed.h === 'number') setRawHState(String(clampHeight(parsed.h)));
      }
    } catch {
      // Ignore storage errors (private browsing / SSR)
    }
    setHydrated(true);
  }, []);

  const widthMM =
    preset === 'custom' ? clampWidth(Number(rawW)) : PRESET_DIMENSIONS[preset].w;
  const heightMM =
    preset === 'custom' ? clampHeight(Number(rawH)) : PRESET_DIMENSIONS[preset].h;

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ preset, w: clampWidth(Number(rawW)), h: clampHeight(Number(rawH)) })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, preset, rawW, rawH]);

  function setPreset(next: StickerSizePreset) {
    setPresetState(next);
  }

  function setRawW(val: string) {
    setRawWState(val);
  }

  function setRawH(val: string) {
    setRawHState(val);
  }

  function commitCustomInputs() {
    setRawWState(String(clampWidth(Number(rawW))));
    setRawHState(String(clampHeight(Number(rawH))));
  }

  return {
    preset,
    setPreset,
    rawW,
    rawH,
    setRawW,
    setRawH,
    commitCustomInputs,
    widthMM,
    heightMM,
  };
}

export function StickerSizeSelector({ state }: { state: StickerSizeState }) {
  const { preset, setPreset, rawW, rawH, setRawW, setRawH, commitCustomInputs } = state;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-medium text-muted-foreground">Sticker size:</span>
      <select
        aria-label="Sticker size preset"
        value={preset}
        onChange={(e) => setPreset(e.target.value as StickerSizePreset)}
        className="rounded border bg-white px-2 py-1 text-xs font-medium text-foreground"
      >
        {(Object.keys(PRESET_DIMENSIONS) as Exclude<StickerSizePreset, 'custom'>[]).map((key) => (
          <option key={key} value={key}>
            {PRESET_DIMENSIONS[key].label}
          </option>
        ))}
        <option value="custom">Custom size…</option>
      </select>

      {preset === 'custom' && (
        <div className="flex items-center gap-1 font-mono">
          <input
            aria-label="Sticker width in mm"
            type="number"
            min={15}
            max={150}
            value={rawW}
            onChange={(e) => setRawW(e.target.value)}
            onBlur={commitCustomInputs}
            className="w-14 rounded border bg-white px-1.5 py-0.5 text-center text-xs"
            placeholder="W"
          />
          <span>×</span>
          <input
            aria-label="Sticker height in mm"
            type="number"
            min={10}
            max={150}
            value={rawH}
            onChange={(e) => setRawH(e.target.value)}
            onBlur={commitCustomInputs}
            className="w-14 rounded border bg-white px-1.5 py-0.5 text-center text-xs"
            placeholder="H"
          />
          <span>mm</span>
        </div>
      )}
    </div>
  );
}
