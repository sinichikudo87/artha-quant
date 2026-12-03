'use client';

import React from 'react';
import { CheckCircle2, Clock, Database, RefreshCw, XCircle } from 'lucide-react';
import type { MarketAnalysisPayload } from '@/lib/market-types';
import { formatCompactVolume, formatPrice } from '@/lib/formatters';

interface MultiProviderPanelProps {
  data: MarketAnalysisPayload | null;
  loading: boolean;
  onRefresh: () => void;
  autoRefreshSec?: number;
}

export function MultiProviderPanel({
  data,
  loading,
  onRefresh,
  autoRefreshSec = 15,
}: MultiProviderPanelProps) {
  if (!data) {
    return (
      <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-lg p-6">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Memuat telemetri penyedia data pasar...
        </div>
      </section>
    );
  }

  const activeCount = data.providers.filter((p) => p.status === 'active').length;

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Database className="w-4 h-4 text-sky-500" />
            <span>Agregasi Multi-Provider Gratis</span>
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            100% Gratis (Tanpa API Key) · {activeCount}/{data.providers.length} provider aktif · Deviasi{' '}
            {data.spreadPercent.toFixed(3)}% ·{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatPrice(data.consensusPrice, data.currency)}
            </span>{' '}
            · {autoRefreshSec > 0 ? `Auto ${autoRefreshSec}d` : 'Jeda'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sinkronkan</span>
        </button>
      </div>

      {/* Compact Mobile Provider List */}
      <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/60">
        {data.providers.map((p) => (
          <div key={p.providerId} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                {p.providerName}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                {p.status === 'active' ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">Aktif</span>
                ) : p.status === 'standby' ? (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">Standby</span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400 font-medium">Gangguan</span>
                )}
                <span className="text-slate-400">·</span>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {p.latencyMs > 0 ? `${p.latencyMs} ms` : '—'}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0 font-mono tabular-nums">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {p.price != null ? formatPrice(p.price, data.currency) : '—'}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Bobot {p.weight > 0 ? `${Math.round(p.weight * 100)}%` : '0%'}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0E1524] text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4 font-medium">Provider API</th>
              <th className="py-2.5 px-4 font-medium">Status</th>
              <th className="py-2.5 px-4 font-medium text-right">Harga Terakhir</th>
              <th className="py-2.5 px-4 font-medium text-right">Selisih vs Konsensus</th>
              <th className="py-2.5 px-4 font-medium text-right">Perubahan</th>
              <th className="py-2.5 px-4 font-medium text-right">Volume</th>
              <th className="py-2.5 px-4 font-medium text-right">Latensi</th>
              <th className="py-2.5 px-4 font-medium text-right">Bobot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {data.providers.map((p) => {
              const diffPct =
                p.price != null && data.consensusPrice > 0
                  ? ((p.price - data.consensusPrice) / data.consensusPrice) * 100
                  : null;

              return (
                <tr
                  key={p.providerId}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {p.providerName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.tier}
                      {p.note ? ` · ${p.note}` : ''}
                    </div>
                  </td>

                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {p.status === 'active' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aktif</span>
                      </span>
                    ) : p.status === 'standby' ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Standby</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Gangguan</span>
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {p.price != null ? formatPrice(p.price, data.currency) : '—'}
                  </td>

                  <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    {diffPct != null
                      ? `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(4)}%`
                      : '—'}
                  </td>

                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      (p.changePercent ?? 0) >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {p.changePercent != null
                      ? `${p.changePercent >= 0 ? '+' : ''}${p.changePercent.toFixed(2)}%`
                      : '—'}
                  </td>

                  <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatCompactVolume(p.volume)}
                  </td>

                  <td className="py-2.5 px-4 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {p.latencyMs > 0 ? `${p.latencyMs} ms` : '—'}
                  </td>

                  <td className="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                    {p.weight > 0 ? `${Math.round(p.weight * 100)}%` : '0%'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
