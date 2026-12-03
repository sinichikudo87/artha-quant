'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Loader2,
  Moon,
  Search,
  Sparkles,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import type {
  SearchTickerResult,
  TriggeredNotification,
} from '@/lib/market-types';
import { formatPrice, formatTimeShort } from '@/lib/formatters';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveWorkspaceTab = 'chart' | 'idx' | 'ai' | 'portfolio' | 'alerts';

interface TopHeaderProps {
  activeTab: ActiveWorkspaceTab;
  onTabChange: (tab: ActiveWorkspaceTab) => void;
  onSelectSymbol: (symbol: string, name?: string) => void;
  onRunAI: () => void;
  aiLoading: boolean;
  notifications: TriggeredNotification[];
  unreadAlertsCount: number;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onTriggerTestAlert: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function TopHeader({
  activeTab,
  onTabChange,
  onSelectSymbol,
  onRunAI,
  aiLoading,
  notifications,
  unreadAlertsCount,
  onMarkAllRead,
  onMarkRead,
  onTriggerTestAlert,
  isDark,
  onToggleTheme,
}: TopHeaderProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchTickerResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(false);
  const [openMobileSearch, setOpenMobileSearch] = useState(false);
  const [openNotifMenu, setOpenNotifMenu] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!mobileSearchRef.current || !mobileSearchRef.current.contains(target))
      ) {
        setOpenDropdown(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setOpenNotifMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdown(false);
        setOpenNotifMenu(false);
        setOpenMobileSearch(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 1) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        if (!cancelled && Array.isArray(data.results)) {
          setResults(data.results);
          setOpenDropdown(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim().length < 1) {
      setResults([]);
      setOpenDropdown(false);
    }
  };

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().toUpperCase();
    if (!cleaned) return;
    onSelectSymbol(cleaned);
    setQuery('');
    setResults([]);
    setOpenDropdown(false);
    setOpenMobileSearch(false);
  };

  const navItems: { id: ActiveWorkspaceTab; label: string }[] = [
    { id: 'chart', label: 'Grafik Pro' },
    { id: 'idx', label: 'IDX & Screener' },
    { id: 'ai', label: 'Sentimen & AI' },
    { id: 'portfolio', label: 'Portofolio' },
    { id: 'alerts', label: 'Notifikasi' },
  ];

  const renderResultsDropdown = () => {
    if (!openDropdown || results.length === 0) return null;
    return (
      <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl lg:rounded-md shadow-xl overflow-hidden z-50 max-h-72 overflow-y-auto">
        {results.map((item) => (
          <button
            key={item.symbol}
            type="button"
            onClick={() => {
              onSelectSymbol(item.symbol, item.name);
              setQuery('');
              setOpenDropdown(false);
              setOpenMobileSearch(false);
            }}
            className="w-full px-3 py-2 text-left flex items-center justify-between gap-3 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors border-b last:border-b-0 border-slate-100 dark:border-slate-800/60 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100">
                {item.symbol}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {item.name}
              </div>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              {item.exchange}
            </span>
          </button>
        ))}
      </div>
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0B101B]/95 backdrop-blur-md">
      <div className="h-12 sm:h-14 px-3 lg:px-5 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
        {/* Zone 1: Brand Wordmark + Desktop/Tablet Search */}
        <div className="flex items-center gap-3 lg:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('chart')}
            className="text-sm sm:text-base lg:text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
          >
            Wita horee
          </button>

          {/* Global Ticker Search (Tablet/Desktop) */}
          <div
            ref={containerRef}
            className="relative hidden md:block w-44 lg:w-52 xl:w-64 shrink-0"
          >
            <form onSubmit={handleSubmitSearch} className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onFocus={() => results.length > 0 && setOpenDropdown(true)}
                placeholder="Cari emiten (BBCA, NVDA)"
                aria-label="Cari simbol saham"
                className="w-full h-8 pl-8 pr-7 text-xs bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition-colors"
              />
              {searching && (
                <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin absolute right-2" />
              )}
            </form>
            {renderResultsDropdown()}
          </div>
        </div>

        {/* Zone 2: Clean Single-Line Navigation (Desktop lg+) */}
        <nav
          className="hidden lg:flex items-center gap-4 xl:gap-6 shrink-0"
          aria-label="Navigasi Terminal"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setOpenNotifMenu(false);
                  onTabChange(item.id);
                }}
                className={`relative py-4 text-xs lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-sky-500 ${
                  isActive
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'alerts' && unreadAlertsCount > 0 && (
                  <span className="ml-1 font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    ({unreadAlertsCount})
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Mobile Search Trigger, PWA Install, Theme, Bell & AI CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOpenMobileSearch((v) => !v)}
            aria-label="Cari saham"
            aria-expanded={openMobileSearch}
            className={`md:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              openMobileSearch
                ? 'border-sky-500/60 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {openMobileSearch ? <X className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
          </button>

          <PWAInstallButton />

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          {/* Interactive Bell Button with Quick Notification Popover (Desktop lg+ only; mobile uses bottom nav Notif tab) */}
          <div ref={notifMenuRef} className="relative hidden lg:block">
            <button
              type="button"
              onClick={() => setOpenNotifMenu((v) => !v)}
              aria-expanded={openNotifMenu}
              aria-haspopup="dialog"
              aria-label="Buka notifikasi harga"
              className={`relative h-8 w-8 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-lg sm:rounded-md border transition-colors cursor-pointer ${
                openNotifMenu || activeTab === 'alerts'
                  ? 'border-sky-500/60 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums pointer-events-none">
                  {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                </span>
              )}
            </button>

            {openNotifMenu && (
              <div
                role="dialog"
                aria-label="Daftar notifikasi real-time"
                className="fixed left-3 right-3 top-14 sm:left-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-lg shadow-2xl overflow-hidden z-50"
              >
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-display font-semibold text-slate-900 dark:text-white">
                    <BellRing className="w-3.5 h-3.5 text-sky-500" />
                    <span>Notifikasi ({notifications.length})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadAlertsCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>Tandai dibaca</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onTriggerTestAlert}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Zap className="w-3 h-3 text-amber-500" />
                      <span>Uji</span>
                    </button>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {notifications.length === 0 ? (
                    <div className="p-5 text-center space-y-2">
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                        Belum ada notifikasi yang terpicu.
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pemantau real-time aktif di latar belakang. Klik Uji untuk simulasi atau atur ambang harga.
                      </p>
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onMarkRead(n.id);
                          onSelectSymbol(n.symbol);
                          setOpenNotifMenu(false);
                          onTabChange('chart');
                        }}
                        className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer ${
                          n.read ? 'opacity-80' : 'bg-sky-50/50 dark:bg-sky-950/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {n.symbol} ·{' '}
                            <span
                              className={`font-sans font-medium ${
                                n.severity === 'high'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {n.title}
                            </span>
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                            {formatTimeShort(n.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                          {n.message}
                        </p>
                        <div className="mt-1 flex items-center gap-3 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          <span>
                            {formatPrice(
                              n.price,
                              n.symbol.endsWith('.JK') || n.symbol.startsWith('^JK')
                                ? 'IDR'
                                : 'USD'
                            )}
                          </span>
                          <span
                            className={
                              n.changePercent >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            {n.changePercent >= 0 ? '+' : ''}
                            {n.changePercent.toFixed(2)}%
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1321] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenNotifMenu(false);
                      onTabChange('alerts');
                    }}
                    className="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Buka Pengaturan &amp; Log Notifikasi
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRunAI}
            disabled={aiLoading}
            className="h-8 sm:h-9 px-2.5 sm:px-3.5 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span className="sm:hidden">{aiLoading ? 'AI...' : 'AI'}</span>
            <span className="hidden sm:inline">
              {aiLoading ? 'Menganalisa...' : 'Prediksi AI'}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Compact Mobile Search Strip */}
      {openMobileSearch && (
        <div
          ref={mobileSearchRef}
          className="md:hidden px-3 pb-2.5 pt-0.5 border-t border-slate-100 dark:border-slate-800/70 bg-white dark:bg-[#0B101B]"
        >
          <div className="relative">
            <form onSubmit={handleSubmitSearch} className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onFocus={() => results.length > 0 && setOpenDropdown(true)}
                placeholder="Cari saham IDX / Global (BBCA, NVDA)..."
                aria-label="Cari saham mobile"
                className="w-full h-9 pl-8 pr-8 text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
              {searching && (
                <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin absolute right-3" />
              )}
            </form>
            {renderResultsDropdown()}
          </div>
        </div>
      )}
    </header>
  );
}
