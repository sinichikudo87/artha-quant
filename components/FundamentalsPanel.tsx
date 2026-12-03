'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type { FundamentalsPayload } from '@/lib/market-types';
import { formatPrice, formatTimeShort } from '@/lib/formatters';

interface FundamentalsPanelProps {
  symbol: string;
  autoRefreshSec?: number;
}

function formatMarketCap(val: number | null, currency: string): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const prefix = currency.toUpperCase() === 'IDR' ? 'Rp ' : '$';
  if (val >= 1_000_000_000_000) {
    return `${prefix}${(val / 1_000_000_000_000).toFixed(2)} T`;
  }
  if (val >= 1_000_000_000) {
    return `${prefix}${(val / 1_000_000_000).toFixed(2)} M`;
  }
  if (val >= 1_000_000) {
    return `${prefix}${(val / 1_000_000).toFixed(1)} Jt`;
  }
  return formatPrice(val, currency);
}

function formatDateId(ms: number | null): string {
  if (!ms) return 'Belum dijadwalkan';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

export function FundamentalsPanel({
  symbol,
  autoRefreshSec = 15,
}: FundamentalsPanelProps) {
  const [data, setData] = useState<FundamentalsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFullSummary, setShowFullSummary] = useState(false);

  const loadFundamentals = useCallback(async (sym: string, silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetch(
        `/api/market/fundamentals?symbol=${encodeURIComponent(sym)}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal memuat fundamental.');
      }
      setData(json as FundamentalsPayload);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : 'Gagal mengambil data fundamental emiten.'
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (!cancelled) await loadFundamentals(symbol, false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [symbol, loadFundamentals]);

  useEffect(() => {
    if (autoRefreshSec <= 0) return;
    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadFundamentals(symbol, true);
      }
    }, 180_000);
    return () => clearInterval(timer);
  }, [symbol, autoRefreshSec, loadFundamentals]);

  const week52Progress =
    data?.fiftyTwoWeekLow != null &&
    data?.fiftyTwoWeekHigh != null &&
    data?.currentPrice != null &&
    data.fiftyTwoWeekHigh > data.fiftyTwoWeekLow
      ? Math.max(
          0,
          Math.min(
            100,
            ((data.currentPrice - data.fiftyTwoWeekLow) /
              (data.fiftyTwoWeekHigh - data.fiftyTwoWeekLow)) *
              100
          )
        )
      : null;

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Building2 className="w-4 h-4 text-sky-500" />
            <span>Fundamental &amp; Kalender Korporasi — {symbol}</span>
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            {data?.sector ? `${data.sector} · ` : ''}
            {data?.industry ? `${data.industry} · ` : ''}
            Rasio valuasi, rentang 52 minggu &amp; jadwal dividen/kinerja
            {data?.fetchedAt ? ` · ${formatTimeShort(data.fetchedAt)}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadFundamentals(symbol, Boolean(data));
          }}
          disabled={loading || refreshing}
          className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`}
          />
          <span className="hidden sm:inline">Perbarui</span>
        </button>
      </div>

      {loading && !data ? (
        <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div
              key={i}
              className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 text-center text-xs text-rose-500">{error}</div>
      ) : data ? (
        <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
          {data.isIndex ? (
            <div className="p-4 sm:p-5 text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>
                <strong>{data.name}</strong> adalah indeks acuan pasar sehingga tidak
                memiliki rasio laporan keuangan korporasi individual (PER/PBV/Dividen).
              </p>
            </div>
          ) : (
            /* Valuation & Profitability Grid */
            <div className="p-3.5 sm:p-4 lg:p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-xs">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Kapitalisasi Pasar
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatMarketCap(data.marketCap, data.currency)}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  PER (Trailing / Fwd)
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {data.trailingPE !== null ? `${data.trailingPE.toFixed(2)}x` : '—'}
                  {data.forwardPE !== null ? (
                    <span className="text-[11px] text-slate-400 font-normal ml-1">
                      / {data.forwardPE.toFixed(1)}x
                    </span>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  PBV (Price / Book)
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {data.priceToBook !== null ? `${data.priceToBook.toFixed(2)}x` : '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dividend Yield
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {data.dividendYieldPct !== null
                    ? `${data.dividendYieldPct.toFixed(2)}%`
                    : '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  ROE (Return on Equity)
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {data.roePct !== null ? `${data.roePct.toFixed(2)}%` : '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Margin Laba Bersih
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {data.profitMarginPct !== null
                    ? `${data.profitMarginPct.toFixed(2)}%`
                    : '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  EPS (Laba per Saham)
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {data.epsTrailing !== null
                    ? formatPrice(data.epsTrailing, data.currency)
                    : '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Debt / Equity
                </div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {data.debtToEquity !== null ? `${data.debtToEquity.toFixed(1)}%` : '—'}
                </div>
              </div>
            </div>
          )}

          {/* 52W Price Range & Corporate Calendar */}
          <div className="p-3.5 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* 52-Week Range Gauge */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Rentang Harga 52 Minggu
                </span>
                {data.analystTargetPrice !== null && (
                  <span className="text-[11px] font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                    Target Konsensus: {formatPrice(data.analystTargetPrice, data.currency)}
                  </span>
                )}
              </div>

              <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-800">
                {week52Progress !== null && (
                  <div
                    className="absolute -top-1 w-3 h-4 rounded-xs bg-sky-500 border-2 border-white dark:border-slate-950 shadow-sm"
                    style={{ left: `calc(${week52Progress}% - 6px)` }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  Low: {formatPrice(data.fiftyTwoWeekLow, data.currency)}
                </span>
                <span>
                  High: {formatPrice(data.fiftyTwoWeekHigh, data.currency)}
                </span>
              </div>
            </div>

            {/* Corporate Events & Calendar */}
            {!data.isIndex && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Calendar className="w-3.5 h-3.5 text-sky-500" />
                  <span>Kalender Dividen &amp; Laporan Keuangan</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ex-Dividend Date
                    </div>
                    <div className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatDateId(data.exDividendDate)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Dividen / Saham
                    </div>
                    <div className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {data.dividendRate !== null
                        ? formatPrice(data.dividendRate, data.currency)
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Jadwal Earnings
                    </div>
                    <div className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatDateId(data.earningsDate)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Company Profile Summary */}
          {data.summary && (
            <div className="px-3.5 sm:px-4 lg:px-5 py-3 text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Profil Emiten
                </span>
                {data.website && (
                  <a
                    href={data.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    <span>Situs Resmi</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <p className={showFullSummary ? 'leading-relaxed' : 'line-clamp-2 leading-relaxed'}>
                {data.summary}
              </p>
              <button
                type="button"
                onClick={() => setShowFullSummary((v) => !v)}
                className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {showFullSummary ? 'Tutup ringkasan' : 'Baca selengkapnya'}
              </button>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
