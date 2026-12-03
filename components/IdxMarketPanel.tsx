'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BarChart3,
  Building2,
  Filter,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { IdxBoardItem, IdxMarketOverviewPayload } from '@/lib/market-types';
import { StockScreenerPanel } from './StockScreenerPanel';
import {
  formatCompactVolume,
  formatPrice,
  formatRawNumber,
  formatTimeShort,
} from '@/lib/formatters';

interface IdxMarketPanelProps {
  onSelectSymbol: (symbol: string) => void;
  autoRefreshSec?: number;
}

type SortKey = 'code' | 'price' | 'changePercent' | 'volume';

export function IdxMarketPanel({
  onSelectSymbol,
  autoRefreshSec = 15,
}: IdxMarketPanelProps) {
  const [subView, setSubView] = useState<'board' | 'screener'>('board');
  const [data, setData] = useState<IdxMarketOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSector, setSelectedSector] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('changePercent');
  const [sortAsc, setSortAsc] = useState(false);

  const inFlightRef = useRef(false);
  const lastFetchAtRef = useRef(0);

  const loadIdxData = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError(null);
    }

    try {
      const res = await fetch('/api/market/idx');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal memuat papan pasar IDX.');
      }
      setData(json as IdxMarketOverviewPayload);
      setError(null);
      lastFetchAtRef.current = Date.now();
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error ? err.message : 'Gagal menghubungi endpoint IDX.'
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
      if (cancelled) return;
      await loadIdxData(false);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadIdxData]);

  useEffect(() => {
    if (subView !== 'board' || autoRefreshSec <= 0) return;
    const intervalMs = Math.max(20, autoRefreshSec) * 1000;

    const timer = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine !== false
      ) {
        void loadIdxData(true);
      }
    }, intervalMs);

    const handleVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine !== false &&
        Date.now() - lastFetchAtRef.current >= 15_000
      ) {
        void loadIdxData(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [subView, autoRefreshSec, loadIdxData]);

  const sectors = useMemo(() => {
    const list = ['Semua'];
    if (data?.stocks) {
      const unique = Array.from(new Set(data.stocks.map((s) => s.sector)));
      list.push(...unique);
    }
    return list;
  }, [data]);

  const filteredStocks = useMemo(() => {
    if (!data?.stocks) return [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = data.stocks.filter((item) => {
      const sectorMatch =
        selectedSector === 'Semua' || item.sector === selectedSector;
      const textMatch =
        !q ||
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q);
      return sectorMatch && textMatch;
    });

    return [...filtered].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'code') {
        diff = a.code.localeCompare(b.code);
      } else {
        diff = a[sortKey] - b[sortKey];
      }
      return sortAsc ? diff : -diff;
    });
  }, [data, selectedSector, searchQuery, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'code');
    }
  };

  const renderIdxCard = (item: IdxBoardItem) => {
    const isUp = item.changePercent >= 0;
    return (
      <button
        key={item.symbol}
        type="button"
        onClick={() => onSelectSymbol(item.symbol)}
        className="text-left p-3 sm:p-4 rounded-xl lg:rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B101B] hover:border-sky-500/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400">
              {item.code}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 truncate max-w-[200px] sm:max-w-[260px]">
              {item.name}
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-mono font-semibold tabular-nums shrink-0 ${
              isUp
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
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
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-base sm:text-xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
            {formatRawNumber(item.price, 'IDR')}
          </span>
          <span className="text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {isUp ? '+' : ''}
            {formatRawNumber(item.change, 'IDR')} pts
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Sub-View Switcher: Papan Bursa IDX vs Screener Teknikal */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-1 rounded-xl lg:rounded-lg bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubView('board')}
            className={`px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'board'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Papan Bursa IDX</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('screener')}
            className={`px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-lg lg:rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subView === 'screener'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Screener Otomatis</span>
          </button>
        </div>
      </div>

      {subView === 'screener' ? (
        <StockScreenerPanel
          onSelectSymbol={onSelectSymbol}
          autoRefreshSec={autoRefreshSec}
        />
      ) : (
        <>
          {/* IDX Indices Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
            {loading && !data ? (
              <>
                <div className="h-20 sm:h-24 rounded-xl lg:rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] animate-pulse" />
                <div className="h-20 sm:h-24 rounded-xl lg:rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B101B] animate-pulse" />
              </>
            ) : (
              data?.indices.map(renderIdxCard)
            )}
          </div>

          {/* Main IDX Equities Table */}
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
        <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-500" />
              <span>Papan Saham IDX (BEI)</span>
            </h2>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Data live emiten unggulan (.JK) dalam IDR
              {data?.fetchedAt ? ` · ${formatTimeShort(data.fetchedAt)}` : ''}
              {autoRefreshSec > 0
                ? ` · Auto ${Math.max(20, autoRefreshSec)}d`
                : ' · Jeda'}
            </p>
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode / emiten..."
              aria-label="Cari saham IDX"
              className="h-8 flex-1 sm:w-44 md:w-48 px-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg sm:rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => {
                void loadIdxData(Boolean(data));
              }}
              disabled={loading || refreshing}
              className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Segarkan IDX</span>
            </button>
          </div>
        </div>

        {/* Sector Filter Bar */}
        <div className="px-3.5 sm:px-4 lg:px-5 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0D1321] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {sectors.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSelectedSector(sec)}
              className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedSector === sec
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>

        {error ? (
          <div className="p-6 text-center text-xs text-rose-500">{error}</div>
        ) : (
          <>
            {/* Compact Mobile List View */}
            <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
              {loading && filteredStocks.length === 0 ? (
                <div className="p-3 space-y-2">
                  {[1, 2, 3, 4, 5].map((idx) => (
                    <div
                      key={idx}
                      className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredStocks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Tidak ada saham IDX yang sesuai dengan filter.
                </div>
              ) : (
                filteredStocks.map((item) => {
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
                          <span className="text-[10px] text-slate-400 truncate">
                            {item.sector}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[175px]">
                          {item.name}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {formatPrice(item.price, 'IDR')}
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            isUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isUp ? '+' : ''}
                          {item.changePercent.toFixed(2)}%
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
                  <th className="py-2.5 px-4 font-medium">Sektor</th>
                  <th className="py-2.5 px-4 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('price')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>Harga (IDR)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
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
                      onClick={() => handleSort('volume')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <span>Volume</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">Rasio Vol 20H</th>
                  <th className="py-2.5 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading && filteredStocks.length === 0 ? (
                  Array.from({ length: 8 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={7} className="py-2.5 px-4">
                        <div className="h-6 rounded bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : filteredStocks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-slate-500 dark:text-slate-400"
                    >
                      Tidak ada saham IDX yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredStocks.map((item) => {
                    const isUp = item.changePercent >= 0;
                    const volRatio =
                      item.avgVolume > 0 ? item.volume / item.avgVolume : 1;

                    return (
                      <tr
                        key={item.symbol}
                        onClick={() => onSelectSymbol(item.symbol)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">
                            {item.code}
                            <span className="text-[11px] font-normal text-slate-400 ml-1">
                              .JK
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {item.name}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {item.sector}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatPrice(item.price, 'IDR')}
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
                              {formatRawNumber(item.change, 'IDR')} ({isUp ? '+' : ''}
                              {item.changePercent.toFixed(2)}%)
                            </span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                          {formatCompactVolume(item.volume)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          <span
                            className={
                              volRatio >= 1.5
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {volRatio.toFixed(2)}x
                          </span>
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
                            <span>Analisa</span>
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
        </>
      )}
    </div>
  );
}
