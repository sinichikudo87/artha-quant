'use client';

import React, { useMemo } from 'react';
import {
  Calculator,
  Eye,
  EyeOff,
  ShoppingBag,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  AIAnalysisResult,
  Candle,
  TradePlanOverlay,
} from '@/lib/market-types';
import { calcATR } from '@/lib/indicators';
import { formatPrice } from '@/lib/formatters';

interface RiskCalculatorPanelProps {
  symbol: string;
  name: string;
  currency: string;
  currentPrice: number;
  candles: Candle[];
  aiAnalysis: AIAnalysisResult | null;
  tradePlan: TradePlanOverlay;
  onChangeTradePlan: React.Dispatch<React.SetStateAction<TradePlanOverlay>>;
  onExecutePaperOrder: (order: {
    symbol: string;
    name: string;
    currency: 'IDR' | 'USD';
    quantity: number;
    price: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => void;
}

export function RiskCalculatorPanel({
  symbol,
  name,
  currency,
  currentPrice,
  candles,
  aiAnalysis,
  tradePlan,
  onChangeTradePlan,
  onExecutePaperOrder,
}: RiskCalculatorPanelProps) {
  const isIDR = currency.toUpperCase() === 'IDR' || symbol.endsWith('.JK');
  const atr = useMemo(() => calcATR(candles, 14), [candles]);

  const metrics = useMemo(() => {
    const entry = tradePlan.entry > 0 ? tradePlan.entry : currentPrice;
    const sl = tradePlan.stopLoss;
    const tp = tradePlan.takeProfit;
    const capital = Math.max(0, tradePlan.capital);
    const riskPct = Math.max(0.1, Math.min(20, tradePlan.riskPct));

    const maxRiskAmount = (capital * riskPct) / 100;
    const riskPerUnit = Math.abs(entry - sl);
    const rewardPerUnit = Math.abs(tp - entry);

    const riskRewardRatio = riskPerUnit > 0 ? rewardPerUnit / riskPerUnit : 0;
    const slPct = entry > 0 ? ((sl - entry) / entry) * 100 : 0;
    const tpPct = entry > 0 ? ((tp - entry) / entry) * 100 : 0;

    let rawUnits = riskPerUnit > 0 ? maxRiskAmount / riskPerUnit : 0;
    const maxAffordableUnits = entry > 0 ? capital / entry : 0;
    rawUnits = Math.min(rawUnits, maxAffordableUnits);

    let lots = 0;
    let shares = 0;
    if (isIDR) {
      lots = Math.max(0, Math.floor(rawUnits / 100));
      shares = lots * 100;
    } else {
      shares = Math.max(0, Math.floor(rawUnits));
    }

    const positionValue = shares * entry;
    const estimatedRisk = shares * riskPerUnit;
    const estimatedReward = shares * rewardPerUnit;

    return {
      entry,
      sl,
      tp,
      maxRiskAmount,
      riskPerUnit,
      rewardPerUnit,
      riskRewardRatio,
      slPct,
      tpPct,
      lots,
      shares,
      positionValue,
      estimatedRisk,
      estimatedReward,
    };
  }, [tradePlan, currentPrice, isIDR]);

  const handleUseLivePrice = () => {
    if (currentPrice <= 0) return;
    const step = atr > 0 ? atr : currentPrice * 0.02;
    const roundVal = (n: number) =>
      isIDR ? Math.round(n) : Number(n.toFixed(2));
    onChangeTradePlan((prev) => ({
      ...prev,
      symbol,
      entry: roundVal(currentPrice),
      stopLoss: roundVal(Math.max(1, currentPrice - step * 1.5)),
      takeProfit: roundVal(currentPrice + step * 3),
    }));
  };

  const handleUseAIPlan = () => {
    if (!aiAnalysis || aiAnalysis.symbol !== symbol) return;
    const entryMatch = aiAnalysis.tradingPlan.entryZone.match(/[\d.,]+/);
    const parsedEntry = entryMatch
      ? parseFloat(entryMatch[0].replace(/,/g, ''))
      : currentPrice;
    const entry =
      Number.isFinite(parsedEntry) && parsedEntry > 0 ? parsedEntry : currentPrice;

    onChangeTradePlan((prev) => ({
      ...prev,
      enabled: true,
      symbol,
      side: aiAnalysis.tradingPlan.bias === 'SELL' ? 'SELL' : 'BUY',
      entry,
      stopLoss:
        aiAnalysis.tradingPlan.stopLoss > 0
          ? aiAnalysis.tradingPlan.stopLoss
          : prev.stopLoss,
      takeProfit:
        aiAnalysis.tradingPlan.takeProfit1 > 0
          ? aiAnalysis.tradingPlan.takeProfit1
          : prev.takeProfit,
    }));
  };

  const canExecuteOrder =
    !symbol.startsWith('^') && metrics.shares > 0 && metrics.entry > 0;

  return (
    <section className="bg-white dark:bg-[#0B101B] border border-slate-200 dark:border-slate-800/80 rounded-xl lg:rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-3.5 sm:px-4 lg:px-5 py-3 sm:py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm sm:text-base font-display font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Calculator className="w-4 h-4 text-sky-500" />
            <span>Kalkulator Lot &amp; Risk/Reward — {symbol}</span>
          </h2>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Hitung {isIDR ? 'lot IDX (100 lbr/lot)' : 'jumlah lembar saham'} sesuai batas risiko &amp; tampilkan garis target di grafik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUseLivePrice}
            className="h-7 sm:h-8 px-2.5 inline-flex items-center gap-1 rounded-lg sm:rounded-md border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wand2 className="w-3 h-3 text-sky-500" />
            <span>Auto ATR</span>
          </button>

          {aiAnalysis?.symbol === symbol && (
            <button
              type="button"
              onClick={handleUseAIPlan}
              className="h-7 sm:h-8 px-2.5 inline-flex items-center gap-1 rounded-lg sm:rounded-md border border-sky-500/40 bg-sky-500/10 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Pakai Plan AI</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onChangeTradePlan((prev) => ({
                ...prev,
                symbol,
                enabled: !prev.enabled,
              }))
            }
            className={`h-7 sm:h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg sm:rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tradePlan.enabled && tradePlan.symbol === symbol
                ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tradePlan.enabled && tradePlan.symbol === symbol ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>
              {tradePlan.enabled && tradePlan.symbol === symbol
                ? 'Garis Aktif'
                : 'Tampilkan di Grafik'}
            </span>
          </button>
        </div>
      </div>

      {/* Inputs + Results Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800/80">
        {/* Left Inputs */}
        <div className="lg:col-span-7 p-3.5 sm:p-4 lg:p-5 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Modal Trading ({isIDR ? 'IDR' : 'USD'})
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={tradePlan.capital}
                onChange={(e) =>
                  onChangeTradePlan((prev) => ({
                    ...prev,
                    symbol,
                    capital: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full h-8 px-2.5 font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Batas Risiko / Trade (%)
              </label>
              <div className="flex items-center gap-1">
                {[0.5, 1, 2].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() =>
                      onChangeTradePlan((prev) => ({
                        ...prev,
                        symbol,
                        riskPct: pct,
                      }))
                    }
                    className={`h-8 px-2 text-[11px] font-mono rounded border transition-colors cursor-pointer ${
                      tradePlan.riskPct === pct
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
                <input
                  type="number"
                  min={0.1}
                  max={20}
                  step={0.1}
                  aria-label="Persentase risiko custom"
                  value={tradePlan.riskPct}
                  onChange={(e) =>
                    onChangeTradePlan((prev) => ({
                      ...prev,
                      symbol,
                      riskPct: Math.max(0.1, Math.min(20, Number(e.target.value) || 1)),
                    }))
                  }
                  className="w-full h-8 px-2 text-right font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Harga Entry
              </label>
              <input
                type="number"
                step="any"
                value={tradePlan.entry}
                onChange={(e) =>
                  onChangeTradePlan((prev) => ({
                    ...prev,
                    symbol,
                    entry: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full h-8 px-2 font-mono bg-slate-50 dark:bg-slate-900 border border-sky-500/40 rounded text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-rose-600 dark:text-rose-400 mb-1">
                Stop Loss ({metrics.slPct.toFixed(1)}%)
              </label>
              <input
                type="number"
                step="any"
                value={tradePlan.stopLoss}
                onChange={(e) =>
                  onChangeTradePlan((prev) => ({
                    ...prev,
                    symbol,
                    stopLoss: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full h-8 px-2 font-mono bg-slate-50 dark:bg-slate-900 border border-rose-500/40 rounded text-slate-900 dark:text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-emerald-600 dark:text-emerald-400 mb-1">
                Take Profit (+{Math.abs(metrics.tpPct).toFixed(1)}%)
              </label>
              <input
                type="number"
                step="any"
                value={tradePlan.takeProfit}
                onChange={(e) =>
                  onChangeTradePlan((prev) => ({
                    ...prev,
                    symbol,
                    takeProfit: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full h-8 px-2 font-mono bg-slate-50 dark:bg-slate-900 border border-emerald-500/40 rounded text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Right Computed Sizing */}
        <div className="lg:col-span-5 p-3.5 sm:p-4 lg:p-5 bg-slate-50/50 dark:bg-[#0D1321] flex flex-col justify-between gap-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isIDR ? 'Ukuran Beli Optimal' : 'Jumlah Saham Optimal'}
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {isIDR ? `${metrics.lots} Lot` : `${metrics.shares} Lbr`}
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {metrics.shares.toLocaleString('id-ID')} lbr ·{' '}
                {formatPrice(metrics.positionValue, isIDR ? 'IDR' : 'USD')}
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Rasio Risk : Reward
              </div>
              <div
                className={`mt-0.5 text-base sm:text-lg font-mono font-bold tabular-nums ${
                  metrics.riskRewardRatio >= 2
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : metrics.riskRewardRatio >= 1.2
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                1 : {metrics.riskRewardRatio.toFixed(2)}
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Rugi: -{formatPrice(metrics.estimatedRisk, isIDR ? 'IDR' : 'USD')} · Profit: +
                {formatPrice(metrics.estimatedReward, isIDR ? 'IDR' : 'USD')}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!canExecuteOrder}
            onClick={() =>
              onExecutePaperOrder({
                symbol,
                name,
                currency: isIDR ? 'IDR' : 'USD',
                quantity: metrics.shares,
                price: metrics.entry,
                stopLoss: metrics.sl > 0 ? metrics.sl : undefined,
                takeProfit: metrics.tp > 0 ? metrics.tp : undefined,
              })
            }
            className="w-full h-8 sm:h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-lg sm:rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>
              {symbol.startsWith('^')
                ? 'Indeks tidak bisa ditransaksikan'
                : `Beli ${isIDR ? `${metrics.lots} Lot` : `${metrics.shares} Lbr`} di Paper Trading`}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
