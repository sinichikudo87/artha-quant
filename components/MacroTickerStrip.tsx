'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Globe2, TrendingDown, TrendingUp } from 'lucide-react';
import type { MacroTickerItem } from '@/lib/market-types';
import { formatRawNumber } from '@/lib/formatters';

interface MacroTickerStripProps {
  autoRefreshSec: number;
  onSelectSymbol: (symbol: string) => void;
}

export function MacroTickerStrip({
  autoRefreshSec,
  onSelectSymbol,
}: MacroTickerStripProps) {
  const [items, setItems] = useState<MacroTickerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const inFlightRef = useRef(false);

  const loadMacro = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch('/api/market/macro');
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json?.items)) {
        setItems(json.items);
      }
    } catch {
      // Silent retry on next auto-refresh
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (!cancelled) await loadMacro(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadMacro]);

  useEffect(() => {
    if (autoRefreshSec <= 0) return;
    const intervalMs = Math.max(20, autoRefreshSec) * 1000;

    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadMacro(true);
      }
    }, intervalMs);

    const handleVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void loadMacro(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [autoRefreshSec, loadMacro]);

  if (loading && items.length === 0) {
    return (
      <div className="h-9 rounded-xl lg:rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B101B] px-3 flex items-center gap-4 overflow-hidden">
        <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
          Memuat indikator makro global...
        </span>
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="rounded-xl lg:rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B101B] px-3 py-1.5 flex items-center gap-3 overflow-x-auto no-scrollbar">
      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
        <Globe2 className="w-3.5 h-3.5 text-sky-500" />
        <span className="hidden sm:inline">Makro Global</span>
      </div>

      <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />

      <div className="flex items-center gap-4 sm:gap-5">
        {items.map((item) => {
          const isUp = item.changePercent >= 0;
          const formattedPrice =
            item.unit === 'IDR'
              ? `Rp${formatRawNumber(item.price, 'IDR')}`
              : item.unit === 'USD'
                ? `$${formatRawNumber(item.price, 'USD')}`
                : formatRawNumber(item.price, 'USD');

          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => onSelectSymbol(item.symbol)}
              title={`Buka grafik ${item.label} (${item.symbol})`}
              className="inline-flex items-center gap-2 text-[11px] whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity cursor-pointer"
            >
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {item.label}
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {formattedPrice}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono font-medium tabular-nums ${
                  isUp
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isUp ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                <span>
                  {isUp ? '+' : ''}
                  {item.changePercent.toFixed(2)}%
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
