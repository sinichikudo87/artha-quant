'use client';

import React, { useState } from 'react';
import {
  ListFilter,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { WatchlistQuote } from '@/lib/market-types';
import { formatCompactVolume, formatPrice } from '@/lib/formatters';

interface WatchlistSidebarProps {
  quotes: WatchlistQuote[];
  activeSymbol: string;
  loading: boolean;
  onSelectSymbol: (symbol: string) => void;
  onAddSymbol: (symbol: string) => void;
  onRemoveSymbol: (symbol: string) => void;
  onRefresh: () => void;
}

export function WatchlistSidebar({
  quotes,
  activeSymbol,
  loading,
  onSelectSymbol,
  onAddSymbol,
  onRemoveSymbol,
  onRefresh,
}: WatchlistSidebarProps) {
  const [newTicker, setNewTicker] = useState('');
  const [filterText, setFilterText] = useState('');
  const [marketFilter, setMarketFilter] = useState<'all' | 'idx' | 'global'>('all');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTicker.trim().toUpperCase();
    if (!cleaned) return;
    onAddSymbol(cleaned);
    setNewTicker('');
  };

  const filtered = quotes.filter((q) => {
    const isIdx =
      q.symbol.endsWith('.JK') ||
      q.symbol === '^JKSE' ||
      q.symbol === '^JKLQ45' ||
      q.exchange === 'IDX' ||
      q.currency === 'IDR';

    if (marketFilter === 'idx' && !isIdx) return false;
    if (marketFilter === 'global' && isIdx) return false;

    return (
      q.symbol.toLowerCase().includes(filterText.toLowerCase()) ||
      q.name.toLowerCase().includes(filterText.toLowerCase())
    );
  });

  const renderControls = () => (
    <div className="p-3 space-y-2 border-b border-slate-200 dark:border-slate-800/80">
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg lg:rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
        {(
          [
            { id: 'all', label: 'Semua' },
            { id: 'idx', label: 'IDX' },
            { id: 'global', label: 'Global' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMarketFilter(tab.id)}
            className={`py-1 font-medium rounded-md lg:rounded transition-colors cursor-pointer ${
              marketFilter === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <input
        type="text"
        value={filterText}
        onChange={(e) => setFilterText(e.target.value)}
        placeholder="Filter daftar..."
        aria-label="Filter watchlist"
        className="w-full h-8 px-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg lg:rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
      />

      <form onSubmit={handleAdd} className="flex items-center gap-1.5">
        <input
          type="text"
          value={newTicker}
          onChange={(e) => setNewTicker(e.target.value)}
          placeholder="Tambah (BBCA, GOTO, IHSG)"
          aria-label="Tambah simbol ke watchlist"
          className="flex-1 min-w-0 h-8 px-2.5 text-xs font-mono uppercase bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg lg:rounded text-slate-900 dark:text-slate-100 placeholder:normal-case placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          aria-label="Tambah saham"
          className="h-8 px-2.5 inline-flex items-center justify-center rounded-lg lg:rounded bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );

  const renderRows = (onPicked?: () => void) => (
    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
      {filtered.length === 0 && quotes.length === 0 && loading ? (
        <div className="p-3 space-y-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Tidak ada emiten yang cocok dengan filter.
        </div>
      ) : (
        filtered.map((q) => {
          const isSelected = q.symbol === activeSymbol;
          const isUp = q.changePercent >= 0;
          return (
            <div
              key={q.symbol}
              className={`group flex items-center justify-between px-3.5 py-2.5 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-sky-50 dark:bg-sky-950/35'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
              onClick={() => {
                onSelectSymbol(q.symbol);
                onPicked?.();
              }}
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-mono font-semibold truncate ${
                      isSelected
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {q.symbol}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {q.exchange}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                  {q.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                  Vol {formatCompactVolume(q.volume)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatPrice(q.price, q.currency)}
                  </div>
                  <div
                    className={`inline-flex items-center justify-end gap-0.5 text-[11px] font-mono font-medium tabular-nums ${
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
                      {q.changePercent.toFixed(2)}%
                    </span>
                  </div>
                </div>

                {quotes.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveSymbol(q.symbol);
                    }}
                    aria-label={`Hapus ${q.symbol}`}
                    className="lg:opacity-0 lg:group-hover:opacity-100 p-1.5 rounded text-slate-400 hover:text-rose-500 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <>
      {/* Mobile & Tablet (< lg): Compact Horizontal Quick-Ticker Strip + Drawer Trigger */}
      <div className="lg:hidden border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D121E]/95 px-2.5 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          aria-label="Kelola daftar watchlist"
          className="h-10 px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ListFilter className="w-3.5 h-3.5 text-sky-500" />
          <span>Watchlist</span>
        </button>

        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {quotes.length === 0 && loading ? (
            [1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-10 w-24 rounded-xl bg-slate-100 dark:bg-slate-800/60 animate-pulse shrink-0"
              />
            ))
          ) : (
            quotes.map((q) => {
              const isSelected = q.symbol === activeSymbol;
              const isUp = q.changePercent >= 0;
              return (
                <button
                  key={q.symbol}
                  type="button"
                  onClick={() => onSelectSymbol(q.symbol)}
                  className={`h-10 px-2.5 rounded-xl border text-left transition-colors shrink-0 cursor-pointer flex flex-col justify-center ${
                    isSelected
                      ? 'border-sky-500/70 bg-sky-500/10'
                      : 'border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0B101B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono leading-tight">
                    <span
                      className={`font-bold ${
                        isSelected
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {q.symbol.replace('.JK', '')}
                    </span>
                    <span
                      className={`tabular-nums font-medium ${
                        isUp
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isUp ? '+' : ''}
                      {q.changePercent.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums leading-tight mt-0.5">
                    {formatPrice(q.price, q.currency)}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Mobile Watchlist Bottom Sheet */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/55 backdrop-blur-xs"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full max-h-[80vh] rounded-t-3xl bg-white dark:bg-[#0D121E] border-t border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-2.5" />
            <div className="px-4 pb-2.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
                  Watchlist Pasar
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ketuk saham untuk membuka grafik
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  aria-label="Segarkan watchlist"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Tutup watchlist"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {renderControls()}
            {renderRows(() => setMobileSheetOpen(false))}
          </div>
        </div>
      )}

      {/* Desktop (lg+): Full Left Sidebar */}
      <aside className="hidden lg:flex lg:w-[272px] shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D121E] flex-col">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-display font-semibold text-slate-900 dark:text-slate-100">
              Watchlist Pasar
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              IDX &amp; Ekuitas Global
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Segarkan kuotasi watchlist"
            className="h-8 w-8 inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {renderControls()}

        <div className="flex-1 flex flex-col max-h-[calc(100vh-180px)] overflow-hidden">
          {renderRows()}
        </div>
      </aside>
    </>
  );
}
