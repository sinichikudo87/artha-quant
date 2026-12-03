'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BarChart3,
  Filter,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { ScreenerPayload, ScreenerStockItem } from '@/lib/market-types';
import {
  formatCompactVolume,
  formatPrice,
  formatTimeShort,
} from '@/lib/formatters';

interface StockScreenerPanelProps {
  onSelectSymbol: (symbol: string) => void;
  autoRefreshSec?: number;
}

type ScreenerPreset =
  | 'all'
  | 'rsi_oversold'
  | 'rsi_overbought'
  | 'golden_cross'
  | 'volume_spike'
  | 'top_gainer'
  | 'top_loser';

type UniverseFilter = 'ALL' | 'IDX' | 'GLOBAL';
type SortKey = 'code' | 'changePercent' | 'rsi14' | 'volumeRatio';

export function StockScreenerPanel({
  onSelectSymbol,
  autoRefreshSec = 15,
}: StockScreenerPanelProps) {
  const [data, setData] = useState<ScreenerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [universe, setUniverse] = useState<UniverseFilter>('ALL');
  const [preset, setPreset] = useState<ScreenerPreset>('all');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('changePercent');
  const [sortAsc, setSortAsc] = useState(false);

  const inFlightRef = useRef(false);
  const lastFetchAtRef = useRef(0);

  const loadScreener = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }

    try {
      const res = await fetch('/api/market/screener');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal menjalankan screener.');
      }
      setData(json as ScreenerPayload);
      setError(null);
      lastFetchAtRef.current = Date.now();
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error ? err.message : 'Gagal menghubungi server screener.'
        );
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (!cancelled) await loadScreener(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadScreener]);

  useEffect(() => {
    if (autoRefreshSec <= 0) return;
    const intervalMs = Math.max(20, autoRefreshSec) * 1000;

    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadScreener(true);
      }
    }, intervalMs);

    const handleVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine !== false &&
        Date.now() - lastFetchAtRef.current >= 15_000
      ) {
        void loadScreener(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [autoRefreshSec, loadScreener]);

  const handlePresetChange = (next: ScreenerPreset) => {
    setPreset(next);
    if (next === 'top_gainer') {
      setSortKey('changePercent');
      setSortAsc(false);
    } else if (next === 'top_loser') {
      setSortKey('changePercent');
      setSortAsc(true);
    } else if (next === 'rsi_oversold') {
      setSortKey('rsi14');
      setSortAsc(true);
    } else if (next === 'rsi_overbought') {
      setSortKey('rsi14');
      setSortAsc(false);
    } else if (next === 'volume_spike') {
      setSortKey('volumeRatio');
      setSortAsc(false);
    }
  };

  const filteredItems = useMemo<ScreenerStockItem[]>(() => {
    if (!data?.items) return [];
    const q = query.trim().toLowerCase();

    const filtered = data.items.filter((item) => {
      if (universe !== 'ALL' && item.marketType !== universe) return false;

      if (q) {
        const hit =
          item.code.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q);
        if (!hit) return false;
      }

      switch (preset) {
        case 'rsi_oversold':
          return item.rsi14 !== null && item.rsi14 <= 38;
        case 'rsi_overbought':
          return item.rsi14 !== null && item.rsi14 >= 68;
        case 'golden_cross':
          return item.goldenCross && item.aboveEma20;
        case 'volume_spike':
          return item.volumeRatio >= 1.4;
        case 'top_gainer':
          return item.changePercent > 0;
        case 'top_loser':
          return item.changePercent < 0;
        default:
          return true;
      }
    });

    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'code') {
        diff = a.code.localeCompare(b.code);
      } else if (sortKey === 'rsi14') {
        diff = (a.rsi14 ?? 50) - (b.rsi14 ?? 50);
      } else {
        diff = a[sortKey] - b[sortKey];
      }
      return sortAsc ? diff : -diff;
    });
  }, [data, universe, preset, query, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(key === 'code');
    }
  };

  const presetOptions: Array<{ id: ScreenerPreset; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'rsi_oversold', label: 'RSI Oversold' },
    { id: 'rsi_overbought', label: 'RSI Overbought' },
    { id: 'golden_cross', label: 'Golden Cross MA' },
    { id: 'volume_spike', label: 'Lonjakan Volume' },
    { id: 'top_gainer', label: 'Top Gainer' },
    { id: 'top_loser', label: 'Top Loser' },
  ];

  const signalLabel = (item: ScreenerStockItem) => {
    const tags: string[] = [];
    if (item.rsi14 !== null && item.rsi14 <= 35) tags.push('Oversold');
    else if (item.rsi14 !== null && item.rsi14 >= 70) tags.push('Overbought');
    if (item.goldenCross) tags.push('EMA20>50');
    if (item.volumeRatio >= 1.5) tags.push('Vol Tinggi');
    if (tags.length === 0) return item.aboveEma20 ? 'Di atas EMA20' : 'Konsolidasi';
    return tags.join(' · ');
  };

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Filter className="w-4 h-4 text-sky-500" />
            <span>Screener Teknikal Otomatis</span>
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Pemindaian RSI(14), EMA(20/50), MACD &amp; rasio volume di {data?.items.length ?? 0} emiten
            {data?.fetchedAt ? ` · ${formatTimeShort(data.fetchedAt)}` : ''}
            {autoRefreshSec > 0
              ? ` · Auto ${Math.max(20, autoRefreshSec)}d`
              : ' · Jeda'}
          </p>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter kode / sektor..."
            aria-label="Filter hasil screener"
            className="h-8 flex-1 sm:w-44 px-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg sm:rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
          />
          <button
            type="button"
            onClick={() => {
              void loadScreener(Boolean(data));
            }}
            disabled={loading || refreshing}
            className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">Pindai Ulang</span>
          </button>
        </div>
      </div>

      {/* Universe + Strategy Filter Strip */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0D1321] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {presetOptions.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePresetChange(p.id)}
              className={`px-2.5 py-1 text-[11px] sm:text-xs font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                preset === p.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center p-0.5 rounded-lg sm:rounded-md bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start sm:self-auto shrink-0">
          {(['ALL', 'IDX', 'GLOBAL'] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUniverse(u)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                universe === u
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {u === 'ALL' ? 'Semua' : u === 'IDX' ? 'IDX (.JK)' : 'Global'}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="p-6 text-center text-xs text-rose-500">{error}</div>
      ) : (
        <>
          {/* Compact Mobile List View */}
          <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
            {loading && filteredItems.length === 0 ? (
              <div className="p-3 space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Tidak ada saham yang memenuhi kriteria filter saat ini.
              </div>
            ) : (
              filteredItems.map((item) => {
                const isUp = item.changePercent >= 0;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => onSelectSymbol(item.symbol)}
                    className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                          {item.code}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {item.marketType} · RSI {item.rsi14?.toFixed(0) ?? '—'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                        {signalLabel(item)}
                      </div>
                    </div>

                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {formatPrice(item.price, item.currency)}
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          isUp
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isUp ? '+' : ''}
                        {item.changePercent.toFixed(2)}% · {item.volumeRatio.toFixed(1)}x
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Desktop & Tablet Table View */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/40 dark:bg-[#0E1524] text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort('code')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>Emiten</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">Harga</th>
                  <th className="py-2.5 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('changePercent')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>Perubahan</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('rsi14')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>RSI(14)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('volumeRatio')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>Vol (Rasio)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium">Sinyal Teknikal</th>
                  <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading && filteredItems.length === 0 ? (
                  Array.from({ length: 7 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={7} className="py-2.5 px-4">
                        <div className="h-6 rounded bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-slate-500 dark:text-slate-400"
                    >
                      Tidak ada saham yang memenuhi filter screener ini.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isUp = item.changePercent >= 0;
                    return (
                      <tr
                        key={item.symbol}
                        onClick={() => onSelectSymbol(item.symbol)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {item.code}{' '}
                            <span className="text-[10px] font-normal text-slate-400">
                              · {item.marketType}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                            {item.name}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatPrice(item.price, item.currency)}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                            isUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          <span className="inline-flex items-center justify-end gap-1">
                            {isUp ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isUp ? '+' : ''}
                              {item.changePercent.toFixed(2)}%
                            </span>
                          </span>
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                            item.rsi14 !== null && item.rsi14 <= 35
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.rsi14 !== null && item.rsi14 >= 70
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {item.rsi14 !== null ? item.rsi14.toFixed(1) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="text-slate-700 dark:text-slate-300">
                            {formatCompactVolume(item.volume)}
                          </span>{' '}
                          <span
                            className={
                              item.volumeRatio >= 1.5
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : 'text-slate-400'
                            }
                          >
                            ({item.volumeRatio.toFixed(2)}x)
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                          {signalLabel(item)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectSymbol(item.symbol);
                            }}
                            className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer"
                          >
                            <BarChart3 className="w-3 h-3" />
                            <span>Buka</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
