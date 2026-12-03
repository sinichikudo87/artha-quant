'use client';

import React, { useMemo, useState } from 'react';
import { FlaskConical, TrendingDown, TrendingUp } from 'lucide-react';
import type { BacktestStrategyId, Candle } from '@/lib/market-types';
import { runTechnicalBacktest } from '@/lib/backtest';
import { formatPrice } from '@/lib/formatters';

interface BacktestPanelProps {
  symbol: string;
  currency: string;
  candles: Candle[];
}

const STRATEGIES: Array<{ id: BacktestStrategyId; label: string; desc: string }> = [
  {
    id: 'ema_cross',
    label: 'EMA 20/50 Cross',
    desc: 'Beli saat EMA20 menembus ke atas EMA50; jual saat Death Cross.',
  },
  {
    id: 'rsi_reversion',
    label: 'RSI Oversold Bounce',
    desc: 'Beli saat RSI(14) memantul keluar dari zona <= 35; jual saat RSI >= 68.',
  },
  {
    id: 'bollinger_reversion',
    label: 'Bollinger Reversal',
    desc: 'Beli saat harga menyentuh Lower Band; jual saat mencapai Upper Band.',
  },
  {
    id: 'macd_cross',
    label: 'MACD Crossover',
    desc: 'Beli saat garis MACD memotong ke atas Signal; jual saat memotong ke bawah.',
  },
];

export function BacktestPanel({ symbol, currency, candles }: BacktestPanelProps) {
  const isIDR = currency.toUpperCase() === 'IDR' || symbol.endsWith('.JK');
  const defaultCapital = isIDR ? 100_000_000 : 10_000;

  const [strategyId, setStrategyId] = useState<BacktestStrategyId>('ema_cross');
  const [feePct, setFeePct] = useState<number>(isIDR ? 0.15 : 0.05);

  const result = useMemo(
    () => runTechnicalBacktest(candles, strategyId, defaultCapital, feePct),
    [candles, strategyId, defaultCapital, feePct]
  );

  const chartSvg = useMemo(() => {
    if (!result || result.equityCurve.length < 2) return null;
    const width = 680;
    const height = 160;
    const padX = 8;
    const padY = 12;

    const allVals = result.equityCurve.flatMap((p) => [
      p.strategyEquity,
      p.buyHoldEquity,
    ]);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = Math.max(1, maxVal - minVal);

    const toX = (idx: number) =>
      padX + (idx / (result.equityCurve.length - 1)) * (width - padX * 2);
    const toY = (val: number) =>
      height - padY - ((val - minVal) / span) * (height - padY * 2);

    const stratPath = result.equityCurve
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.strategyEquity).toFixed(1)}`)
      .join(' ');
    const bhPath = result.equityCurve
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.buyHoldEquity).toFixed(1)}`)
      .join(' ');

    return { width, height, stratPath, bhPath };
  }, [result]);

  const activeDesc = STRATEGIES.find((s) => s.id === strategyId)?.desc ?? '';

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-sky-500" />
            <span>Backtester Strategi Historis — {symbol}</span>
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            {activeDesc}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Fee:
          </label>
          <select
            aria-label="Biaya transaksi simulasi"
            value={feePct}
            onChange={(e) => setFeePct(Number(e.target.value))}
            className="h-8 px-2 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg sm:rounded-md text-slate-900 dark:text-white focus:outline-none cursor-pointer"
          >
            <option value={0}>0% (Tanpa Fee)</option>
            <option value={0.05}>0.05% (Global)</option>
            <option value={0.15}>0.15% (IDX Broker)</option>
            <option value={0.25}>0.25% (Konservatif)</option>
          </select>
        </div>
      </div>

      {/* Strategy Switcher Bar */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0D1321] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {STRATEGIES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStrategyId(s.id)}
            className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-medium rounded-md sm:rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              strategyId === s.id
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {!result ? (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Data historis membutuhkan minimal 30 candle. Pilih rentang grafik 3B, 6B, atau 1T untuk menjalankan backtest.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800/80">
          {/* KPI Metrics */}
          <div className="p-3.5 sm:p-4 lg:p-5 grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-4 text-xs">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Return Strategi
              </div>
              <div
                className={`mt-0.5 text-sm sm:text-base font-mono font-bold tabular-nums inline-flex items-center gap-1 ${
                  result.totalReturnPct >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {result.totalReturnPct >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                <span>
                  {result.totalReturnPct >= 0 ? '+' : ''}
                  {result.totalReturnPct.toFixed(2)}%
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Akhir: {formatPrice(result.finalCapital, isIDR ? 'IDR' : 'USD')}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Buy &amp; Hold
              </div>
              <div
                className={`mt-0.5 text-sm sm:text-base font-mono font-bold tabular-nums ${
                  result.buyHoldReturnPct >= 0
                    ? 'text-slate-900 dark:text-white'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {result.buyHoldReturnPct >= 0 ? '+' : ''}
                {result.buyHoldReturnPct.toFixed(2)}%
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {result.totalReturnPct >= result.buyHoldReturnPct
                  ? 'Mengungguli pasar'
                  : 'Di bawah Buy & Hold'}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Win Rate
              </div>
              <div className="mt-0.5 text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {result.winRatePct.toFixed(1)}%
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {result.totalTrades} transaksi
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Profit Factor
              </div>
              <div
                className={`mt-0.5 text-sm sm:text-base font-mono font-bold tabular-nums ${
                  result.profitFactor >= 1.5
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : result.profitFactor >= 1
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {result.profitFactor.toFixed(2)}x
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Laba kotor / Rugi kotor
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Max Drawdown
              </div>
              <div className="mt-0.5 text-sm sm:text-base font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                -{result.maxDrawdownPct.toFixed(2)}%
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Penurunan puncak terdalam
              </div>
            </div>
          </div>

          {/* Equity Curve SVG */}
          {chartSvg && (
            <div className="p-3.5 sm:p-4 lg:p-5 bg-slate-50/40 dark:bg-[#0D1321]/70 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Kurva Ekuitas Simulasi ({candles.length} bar)
                </span>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 font-medium">
                    <span className="w-3 h-0.5 bg-sky-500 inline-block" />
                    Strategi
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span className="w-3 h-0.5 border-t border-dashed border-slate-400 inline-block" />
                    Buy &amp; Hold
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${chartSvg.width} ${chartSvg.height}`}
                className="w-full h-36 sm:h-40 overflow-visible"
                preserveAspectRatio="none"
              >
                <path
                  d={chartSvg.bhPath}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <path
                  d={chartSvg.stratPath}
                  fill="none"
                  stroke="#0EA5E9"
                  strokeWidth="2.2"
                />
              </svg>
            </div>
          )}

          {/* Simulated Trade Log */}
          {result.trades.length > 0 && (
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {result.trades.slice(0, 12).map((t, idx) => {
                const isWin = t.returnPct >= 0;
                const dIn = new Intl.DateTimeFormat('id-ID', {
                  day: '2-digit',
                  month: 'short',
                }).format(new Date(t.entryTime * 1000));
                const dOut = new Intl.DateTimeFormat('id-ID', {
                  day: '2-digit',
                  month: 'short',
                }).format(new Date(t.exitTime * 1000));

                return (
                  <div
                    key={`${t.entryTime}-${idx}`}
                    className="px-3.5 sm:px-4 lg:px-5 py-2 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                  >
                    <div className="min-w-0 truncate text-slate-700 dark:text-slate-300">
                      <span className="text-slate-400">
                        {dIn} → {dOut}
                      </span>{' '}
                      · {formatPrice(t.entryPrice, isIDR ? 'IDR' : 'USD')} →{' '}
                      {formatPrice(t.exitPrice, isIDR ? 'IDR' : 'USD')}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-sans text-[10px] text-slate-500 dark:text-slate-400">
                        {t.exitSignal}
                      </span>
                      <span
                        className={`font-semibold ${
                          isWin
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isWin ? '+' : ''}
                        {t.returnPct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
