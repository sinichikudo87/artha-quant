'use client';

import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  AlertConditionType,
  AlertRule,
  TriggeredNotification,
} from '@/lib/market-types';
import { formatPrice, formatTimeShort } from '@/lib/formatters';

interface AlertsNotificationPanelProps {
  activeSymbol: string;
  activeCurrency: string;
  activePrice: number;
  rules: AlertRule[];
  notifications: TriggeredNotification[];
  streamConnected: boolean;
  soundEnabled: boolean;
  desktopNotifyEnabled: boolean;
  onToggleSound: () => void;
  onRequestDesktopNotify: () => void;
  onAddRule: (rule: Omit<AlertRule, 'id' | 'createdAt'>) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearNotifications: () => void;
  onSelectSymbol: (symbol: string) => void;
  onTriggerTestAlert: () => void;
  desktopNotifyStatus?: string | null;
}

export function AlertsNotificationPanel({
  activeSymbol,
  activeCurrency,
  activePrice,
  rules,
  notifications,
  streamConnected,
  soundEnabled,
  desktopNotifyEnabled,
  onToggleSound,
  onRequestDesktopNotify,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onMarkAllRead,
  onMarkRead,
  onClearNotifications,
  onSelectSymbol,
  onTriggerTestAlert,
  desktopNotifyStatus,
}: AlertsNotificationPanelProps) {
  const [ruleSymbol, setRuleSymbol] = useState(activeSymbol);
  const [condition, setCondition] = useState<AlertConditionType>('pct_change_spike');
  const [threshold, setThreshold] = useState<string>('1.5');

  const handleConditionChange = (next: AlertConditionType) => {
    setCondition(next);
    if (next === 'price_above') {
      setThreshold(activePrice > 0 ? String(Number((activePrice * 1.02).toFixed(2))) : '100');
    } else if (next === 'price_below') {
      setThreshold(activePrice > 0 ? String(Number((activePrice * 0.98).toFixed(2))) : '90');
    } else if (next === 'pct_change_spike') {
      setThreshold('1.5');
    } else {
      setThreshold('1.8');
    }
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(threshold);
    if (!Number.isFinite(num) || num <= 0) return;

    onAddRule({
      symbol: (ruleSymbol || activeSymbol).trim().toUpperCase(),
      condition,
      threshold: num,
      enabled: true,
    });
  };

  const conditionLabel = (c: AlertConditionType) => {
    switch (c) {
      case 'price_above':
        return 'Harga >= Target';
      case 'price_below':
        return 'Harga <= Target';
      case 'pct_change_spike':
        return 'Perubahan Signifikan >= %';
      case 'volume_spike':
        return 'Lonjakan Volume >= Rasio';
    }
  };

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <BellRing className="w-4 h-4 text-sky-500" />
            <span>Monitor Notifikasi &amp; Aturan Alert</span>
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            SSE Server:{' '}
            <span
              className={
                streamConnected
                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                  : 'text-amber-600 dark:text-amber-400 font-medium'
              }
            >
              {streamConnected ? 'Terhubung' : 'Menghubungkan...'}
            </span>{' '}
            · Deteksi lonjakan harga &amp; volume otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            className={`h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              soundEnabled
                ? 'border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>Suara {soundEnabled ? 'Aktif' : 'Nonaktif'}</span>
          </button>

          <button
            type="button"
            onClick={onRequestDesktopNotify}
            className={`h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              desktopNotifyEnabled
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="sm:hidden">{desktopNotifyEnabled ? 'Push Aktif' : 'Push'}</span>
            <span className="hidden sm:inline">
              {desktopNotifyEnabled ? 'Push Browser Aktif' : 'Aktifkan Push Browser'}
            </span>
          </button>

          <button
            type="button"
            onClick={onTriggerTestAlert}
            className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Uji Notifikasi</span>
          </button>
        </div>
        {desktopNotifyStatus && (
          <p className="w-full text-[11px] text-amber-600 dark:text-amber-400">
            {desktopNotifyStatus}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800/80">
        {/* Left: Rule Creator + Active Rules */}
        <div className="lg:col-span-5 p-3.5 sm:p-4 lg:p-5 space-y-3.5 sm:space-y-4">
          <h3 className="text-xs font-display font-semibold text-slate-900 dark:text-white">
            Buat Aturan Pemicu Harga
          </h3>

          <form onSubmit={handleCreateRule} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Kode Saham
                </label>
                <input
                  type="text"
                  value={ruleSymbol}
                  onChange={(e) => setRuleSymbol(e.target.value.toUpperCase())}
                  placeholder={activeSymbol}
                  className="w-full h-8 px-2.5 font-mono uppercase bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Nilai Ambang
                </label>
                <input
                  type="number"
                  step="any"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="w-full h-8 px-2.5 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Kondisi Pemicu
              </label>
              <select
                value={condition}
                onChange={(e) =>
                  handleConditionChange(e.target.value as AlertConditionType)
                }
                className="w-full h-8 px-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              >
                <option value="pct_change_spike">
                  Perubahan Harga Harian Signifikan (&gt;= %)
                </option>
                <option value="price_above">Harga Tembus di Atas (&gt;=)</option>
                <option value="price_below">Harga Turun di Bawah (&lt;=)</option>
                <option value="volume_spike">Lonjakan Volume (&gt;= x Rata-rata)</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full h-8 inline-flex items-center justify-center gap-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambahkan Aturan Alert</span>
            </button>
          </form>

          {/* Active Rules List */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70 space-y-2">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Aturan Terdaftar ({rules.length})
            </div>

            {rules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                Belum ada aturan alert aktif.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E1524] text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {rule.symbol}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {conditionLabel(rule.condition)}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                        Ambang:{' '}
                        {rule.condition === 'pct_change_spike'
                          ? `±${rule.threshold}%`
                          : rule.condition === 'volume_spike'
                            ? `${rule.threshold}x Avg Vol`
                            : formatPrice(
                                rule.threshold,
                                rule.symbol.endsWith('.JK') ? 'IDR' : 'USD'
                              )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={() => onToggleRule(rule.id)}
                        aria-label={`Aktifkan aturan ${rule.symbol}`}
                        className="accent-sky-500 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => onDeleteRule(rule.id)}
                        aria-label="Hapus aturan"
                        className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Triggered Real-Time Notifications Log */}
        <div className="lg:col-span-7 p-3.5 sm:p-4 lg:p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-display font-semibold text-slate-900 dark:text-white">
              Log Peringatan Real-Time ({notifications.length})
            </h3>
            <div className="flex items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai Dibaca</span>
              </button>
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearNotifications}
                  className="text-slate-500 hover:text-rose-500 cursor-pointer"
                >
                  Bersihkan
                </button>
              )}
            </div>
          </div>

          {notifications.length === 0 ? (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-md">
              <Bell className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Belum ada peringatan yang terpicu
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 max-w-sm">
                Pemantau real-time aktif memeriksa pergerakan signifikan pada seluruh
                watchlist Anda. Klik &quot;Uji Notifikasi&quot; untuk memverifikasi
                peringatan instan.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => onMarkRead(n.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onMarkRead(n.id);
                    }
                  }}
                  className={`p-3 rounded-md border transition-colors cursor-pointer ${
                    n.read
                      ? 'border-slate-200 dark:border-slate-800/70 bg-slate-50/40 dark:bg-[#0D1321]'
                      : 'border-sky-500/40 bg-sky-50/60 dark:bg-sky-950/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {n.symbol}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          n.severity === 'high'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {n.title}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatTimeShort(n.timestamp)}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-4">
                      <span>
                        Harga:{' '}
                        <strong className="text-slate-900 dark:text-slate-200">
                          {formatPrice(
                            n.price,
                            n.symbol.endsWith('.JK') || n.symbol.startsWith('^JK')
                              ? 'IDR'
                              : 'USD'
                          )}
                        </strong>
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

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMarkRead(n.id);
                        onSelectSymbol(n.symbol);
                      }}
                      className="font-sans font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Buka Grafik
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
